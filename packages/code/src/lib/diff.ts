/**
 * Pure diff logic, no dependencies: line diff (Myers), intra-line word/character diff, hunks in `git diff`'s shape,
 * collapsed regions and split-view pairing. Nothing here touches the DOM, so all of it is unit-tested directly.
 */
import { labelFor } from './labels.js';

// ───── documents

/** One line of a document: its text without the line ending, and what the ending was. */
export interface Line {
	text: string;
	/** The line ended in CRLF. */
	cr: boolean;
	/** The last line of the document has no line ending ("\ No newline at end of file"). */
	noEol: boolean;
}

/** Splits text on LF, CRLF or a lone CR. `''` is no lines; a final line ending does not start another line. */
export function splitDocument(text: string): Line[] {
	if (text === '') return [];
	const out: Line[] = [];
	const re = /\r\n|\n|\r/g;
	let last = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		out.push({ text: text.slice(last, m.index), cr: m[0] === '\r\n', noEol: false });
		last = m.index + m[0].length;
	}
	if (last < text.length) out.push({ text: text.slice(last), cr: false, noEol: true });
	return out;
}

export interface DiffOptions {
	/** Compare lines with all white space removed (and ignore CRLF versus LF and a missing final newline). */
	ignoreWhitespace?: boolean;
	ignoreCase?: boolean;
	/**
	 * Give up on an exact minimal diff after this many edits and show the unmatched middle as one replaced block.
	 * Memory grows with its square, so keep it modest. Default 2000.
	 */
	maxCost?: number;
}

const DEFAULT_MAX_COST = 2000;

function keyOf(l: Line, o: DiffOptions): string {
	let t = l.text;
	if (o.ignoreCase) t = t.toLowerCase();
	if (o.ignoreWhitespace) return t.replace(/\s+/g, '');
	return t + (l.cr ? '\r' : '') + (l.noEol ? '\0' : '');
}

// ───── Myers

export type Op = { type: 'eq' | 'del' | 'add'; a: number; b: number };

/**
 * Myers' O(ND) shortest edit script between two sequences. Equal runs at both ends are trimmed first, so a large file with a few edits is
 * cheap. `a` is the index in the old sequence (`eq`, `del`), `b` in the new one (`eq`, `add`). Past `maxCost` edits the unmatched middle
 * becomes all deletions followed by all additions.
 */
export function diffSeq(a: string[], b: string[], maxCost = DEFAULT_MAX_COST): Op[] {
	let lo = 0;
	while (lo < a.length && lo < b.length && a[lo] === b[lo]) lo++;
	let ea = a.length, eb = b.length;
	while (ea > lo && eb > lo && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
	const ops: Op[] = [];
	for (let i = 0; i < lo; i++) ops.push({ type: 'eq', a: i, b: i });
	for (const op of middle(a.slice(lo, ea), b.slice(lo, eb), maxCost)) ops.push({ type: op.type, a: op.a + lo, b: op.b + lo });
	for (let i = 0; i < a.length - ea; i++) ops.push({ type: 'eq', a: ea + i, b: eb + i });
	return ops;
}

function middle(a: string[], b: string[], maxCost: number): Op[] {
	const n = a.length, m = b.length;
	if (!n || !m) return [...a.map((_, i): Op => ({ type: 'del', a: i, b: 0 })), ...b.map((_, i): Op => ({ type: 'add', a: 0, b: i }))];
	const max = Math.min(n + m, maxCost);
	const off = max + 1;
	const v = new Int32Array(2 * max + 3);
	const snaps: Int32Array[] = [];
	let found = -1;
	for (let d = 0; d <= max && found < 0; d++) {
		snaps.push(v.slice(off - d - 1, off + d + 2)); // the frontier of round d-1, which the backtrack reads
		for (let k = -d; k <= d; k += 2) {
			let x = k === -d || (k !== d && v[off + k - 1] < v[off + k + 1]) ? v[off + k + 1] : v[off + k - 1] + 1;
			let y = x - k;
			while (x < n && y < m && a[x] === b[y]) { x++; y++; }
			v[off + k] = x;
			if (x >= n && y >= m) { found = d; break; }
		}
	}
	if (found < 0) return [...a.map((_, i): Op => ({ type: 'del', a: i, b: 0 })), ...b.map((_, i): Op => ({ type: 'add', a: 0, b: i }))];
	const ops: Op[] = [];
	let x = n, y = m;
	for (let d = found; d > 0; d--) {
		const s = snaps[d];
		const at = (k: number) => s[k + d + 1];
		const k = x - y;
		const pk = k === -d || (k !== d && at(k - 1) < at(k + 1)) ? k + 1 : k - 1;
		const px = at(pk), py = px - pk;
		while (x > px && y > py) { x--; y--; ops.push({ type: 'eq', a: x, b: y }); }
		if (x === px) ops.push({ type: 'add', a: 0, b: --y });
		else ops.push({ type: 'del', a: --x, b: 0 });
	}
	while (x > 0) { x--; y--; ops.push({ type: 'eq', a: x, b: y }); } // round 0 is a pure diagonal, so x equals y here
	ops.reverse();
	// an `add` knows its new index only, a `del` its old one: fill in the other side from the running position
	let ai = 0, bi = 0;
	for (const op of ops) {
		if (op.type === 'add') op.a = ai; else if (op.type === 'del') op.b = bi;
		if (op.type !== 'add') ai++;
		if (op.type !== 'del') bi++;
	}
	return ops;
}

// ───── line diff

/** A word or character run inside a changed line. */
export interface IntraSeg { text: string; changed: boolean }

export interface DiffLine {
	/** `gap` stands for unchanged lines a patch did not include; its size is `count`. */
	type: 'ctx' | 'del' | 'add' | 'gap';
	oldNo?: number;
	newNo?: number;
	text: string;
	cr?: boolean;
	noEol?: boolean;
	count?: number;
	/** Intra-line changes; only on changed lines that were paired. */
	segs?: IntraSeg[];
}

/** The line-level diff of two texts. Unchanged lines show the new side's text and numbers on both sides. */
export function diffLines(oldText: string, newText: string, opts: DiffOptions = {}): DiffLine[] {
	const A = splitDocument(oldText), B = splitDocument(newText);
	const ops = diffSeq(A.map((l) => keyOf(l, opts)), B.map((l) => keyOf(l, opts)), opts.maxCost);
	return ops.map((op): DiffLine => {
		if (op.type === 'del') return { type: 'del', oldNo: op.a + 1, text: A[op.a].text, cr: A[op.a].cr, noEol: A[op.a].noEol };
		if (op.type === 'add') return { type: 'add', newNo: op.b + 1, text: B[op.b].text, cr: B[op.b].cr, noEol: B[op.b].noEol };
		return { type: 'ctx', oldNo: op.a + 1, newNo: op.b + 1, text: B[op.b].text, cr: B[op.b].cr, noEol: B[op.b].noEol };
	});
}

// ───── intra-line

/** Words (letters, digits, underscore), runs of white space, and single punctuation marks. Unicode-aware. */
export const wordTokens = (s: string): string[] => s.match(/[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu) ?? [];

/** One code point per token, so astral characters and combined emoji halves are never split in the middle of a surrogate pair. */
export const charTokens = (s: string): string[] => [...s];

const norm = (t: string, o: DiffOptions) => (o.ignoreCase ? t.toLowerCase() : t);

/** Below this share of unchanged text a pair of lines is treated as different lines, not an edit of one. */
export const MIN_SIMILARITY = 0.3;

/** Joins neighbouring runs that share a `changed` flag and drops empty ones. */
export const mergeSegs = (segs: IntraSeg[]): IntraSeg[] => {
	const out: IntraSeg[] = [];
	for (const s of segs) {
		if (!s.text) continue;
		const last = out[out.length - 1];
		if (last && last.changed === s.changed) last.text += s.text; else out.push({ ...s });
	}
	return out;
};

/**
 * Word- or character-level diff of one changed line against its counterpart. Returns `null` when the lines have too little in common
 * (under `MIN_SIMILARITY`), where marking every fragment would only add noise.
 */
export function intraline(oldText: string, newText: string, mode: 'word' | 'char' = 'word', opts: DiffOptions = {}): { old: IntraSeg[]; new: IntraSeg[] } | null {
	const tok = mode === 'char' ? charTokens : wordTokens;
	const A = tok(oldText), B = tok(newText);
	const ops = diffSeq(A.map((t) => norm(t, opts)), B.map((t) => norm(t, opts)), opts.maxCost);
	const o: IntraSeg[] = [], n: IntraSeg[] = [];
	let same = 0;
	for (const op of ops) {
		if (op.type === 'eq') { same += B[op.b].length; o.push({ text: A[op.a], changed: false }); n.push({ text: B[op.b], changed: false }); }
		else if (op.type === 'del') o.push({ text: A[op.a], changed: true });
		else n.push({ text: B[op.b], changed: true });
	}
	if (same / Math.max(oldText.length, newText.length, 1) < MIN_SIMILARITY) return null;
	return { old: mergeSegs(o), new: mergeSegs(n) };
}

/** Adds `segs` to the changed lines of every replaced block, pairing the i-th removed line with the i-th added one. Mutates and returns `lines`. */
export function annotateIntraline(lines: DiffLine[], mode: 'word' | 'char' = 'word', opts: DiffOptions = {}): DiffLine[] {
	for (let i = 0; i < lines.length; ) {
		if (lines[i].type !== 'del') { i++; continue; }
		let j = i;
		while (j < lines.length && lines[j].type === 'del') j++;
		let k = j;
		while (k < lines.length && lines[k].type === 'add') k++;
		for (let p = 0; p < Math.min(j - i, k - j); p++) {
			const r = intraline(lines[i + p].text, lines[j + p].text, mode, opts);
			if (r) { lines[i + p].segs = r.old; lines[j + p].segs = r.new; }
		}
		i = k;
	}
	return lines;
}

/**
 * For every line of a replaced block, the index of the line it is compared with (the i-th removal with the i-th addition), or -1.
 * Lines for which `skip` answers true (moved blocks) are left out of the pairing.
 */
export function pairLines(lines: DiffLine[], skip?: (i: number) => boolean): Int32Array {
	const out = new Int32Array(lines.length).fill(-1);
	for (let i = 0; i < lines.length; ) {
		if (lines[i].type !== 'del') { i++; continue; }
		let j = i;
		while (j < lines.length && lines[j].type === 'del') j++;
		let k = j;
		while (k < lines.length && lines[k].type === 'add') k++;
		const dels: number[] = [], adds: number[] = [];
		for (let x = i; x < j; x++) if (!skip?.(x)) dels.push(x);
		for (let x = j; x < k; x++) if (!skip?.(x)) adds.push(x);
		for (let p = 0; p < Math.min(dels.length, adds.length); p++) { out[dels[p]] = adds[p]; out[adds[p]] = dels[p]; }
		i = k;
	}
	return out;
}

/** A run of an inline word diff: shared text, text only in the old line, or text only in the new one. */
export interface WordPart { text: string; kind: 'eq' | 'del' | 'add' }

/** One merged word-level (or character-level) diff of two lines, for the `inline-word` layout: removals come before the additions that replace them. `null` when the lines have too little in common. */
export function inlineWords(oldText: string, newText: string, mode: 'word' | 'char' = 'word', opts: DiffOptions = {}): WordPart[] | null {
	const tok = mode === 'char' ? charTokens : wordTokens;
	const A = tok(oldText), B = tok(newText);
	const ops = diffSeq(A.map((t) => norm(t, opts)), B.map((t) => norm(t, opts)), opts.maxCost);
	const out: WordPart[] = [];
	const push = (kind: WordPart['kind'], text: string) => {
		const last = out[out.length - 1];
		if (last && last.kind === kind) last.text += text; else out.push({ kind, text });
	};
	let same = 0, dels = '', adds = '';
	const flush = () => { if (dels) push('del', dels); if (adds) push('add', adds); dels = adds = ''; };
	for (const op of ops) {
		if (op.type === 'del') dels += A[op.a];
		else if (op.type === 'add') adds += B[op.b];
		else { flush(); same += B[op.b].length; push('eq', B[op.b]); }
	}
	flush();
	return same / Math.max(oldText.length, newText.length, 1) < MIN_SIMILARITY ? null : out;
}

// ───── hunks (the shape `git diff` prints)

export interface Hunk {
	/** First old line of the hunk; for a hunk with no old lines, the line before (as git prints it). */
	oldStart: number;
	oldLines: number;
	newStart: number;
	newLines: number;
	/** Text after the second `@@`. */
	section?: string;
	lines: DiffLine[];
}

/** The `[from, to)` line ranges of the hunks `toHunks` makes: changes with `context` lines around them, joined when their gap is at most `2 * context`. */
export function hunkSpans(lines: DiffLine[], context = 3): [number, number][] {
	const spans: [number, number][] = [];
	let last: [number, number] | undefined;
	for (let i = 0; i < lines.length; i++) {
		if (lines[i].type === 'ctx' || lines[i].type === 'gap') continue;
		if (last && i - last[1] - 1 <= 2 * context) last[1] = i; else spans.push((last = [i, i]));
	}
	return spans.map(([s, e]) => [Math.max(0, s - context), Math.min(lines.length, e + context + 1)]);
}

/** The hunk for lines `[from, to)`. `before` is how many old and new lines come before `from`; counted when left out. */
export function hunkFromSpan(lines: DiffLine[], from: number, to: number, before?: { old: number; new: number }): Hunk {
	let oldBefore = before?.old ?? 0, newBefore = before?.new ?? 0;
	if (!before) for (let i = 0; i < from; i++) { if (lines[i].type !== 'add') oldBefore++; if (lines[i].type !== 'del') newBefore++; }
	const body = lines.slice(from, to);
	const oldLines = body.filter((l) => l.type !== 'add').length, newLines = body.filter((l) => l.type !== 'del').length;
	return { oldStart: oldLines ? oldBefore + 1 : oldBefore, oldLines, newStart: newLines ? newBefore + 1 : newBefore, newLines, lines: body };
}

/** Groups changes with `context` unchanged lines around them. Changes whose unchanged gap is at most `2 * context` lines share a hunk, like git. */
export function toHunks(lines: DiffLine[], context = 3): Hunk[] {
	const out: Hunk[] = [];
	let at = 0, ob = 0, nb = 0;
	for (const [from, to] of hunkSpans(lines, context)) {
		for (; at < from; at++) { if (lines[at].type !== 'add') ob++; if (lines[at].type !== 'del') nb++; }
		out.push(hunkFromSpan(lines, from, to, { old: ob, new: nb }));
	}
	return out;
}

const range = (start: number, n: number) => (n === 1 ? `${start}` : `${start},${n}`);

/** The `@@ -a,b +c,d @@` header of a hunk. */
export const hunkHeader = (h: Hunk) => `@@ -${range(h.oldStart, h.oldLines)} +${range(h.newStart, h.newLines)} @@${h.section ? ' ' + h.section : ''}`;

/** Hunks as unified-diff text: headers, prefixed lines, CRs kept and `\ No newline at end of file` markers. Every line ends in `\n`. */
export function formatHunks(hunks: Hunk[]): string {
	let out = '';
	for (const h of hunks) {
		out += hunkHeader(h) + '\n';
		for (const l of h.lines) {
			if (l.type === 'gap') continue;
			out += (l.type === 'add' ? '+' : l.type === 'del' ? '-' : ' ') + l.text + (l.cr ? '\r' : '') + '\n';
			if (l.noEol) out += '\\ No newline at end of file\n';
		}
	}
	return out;
}

/** A unified patch (with `---`/`+++` headers) for two texts, in the same shape `git diff` prints. Empty when they are equal. */
export function unifiedPatch(oldText: string, newText: string, oldName = 'a', newName = 'b', context = 3, opts: DiffOptions = {}): string {
	const hunks = toHunks(diffLines(oldText, newText, opts), context);
	return hunks.length ? `--- ${oldName}\n+++ ${newName}\n${formatHunks(hunks)}` : '';
}

// ───── stats and navigation

export const diffStats = (lines: DiffLine[]) => ({ additions: lines.filter((l) => l.type === 'add').length, deletions: lines.filter((l) => l.type === 'del').length });

/** Indexes of the first line of every block of changed lines. */
export const changeStarts = (lines: DiffLine[]): number[] =>
	lines.flatMap((l, i) => ((l.type === 'add' || l.type === 'del') && !(i > 0 && (lines[i - 1].type === 'add' || lines[i - 1].type === 'del')) ? [i] : []));

// ───── collapsed regions

/** Rows revealed so far from each end of a collapsed region, or `'all'`. Keyed by the region's `key`. */
export type Expansion = Record<number, { top: number; bottom: number } | 'all'>;

export type Item =
	| { type: 'row'; index: number }
	/** `from`..`to` (exclusive) are the hidden line indexes; `key` identifies the region across expansions; `fixed` regions (a patch's gaps) cannot be expanded. */
	| { type: 'fold'; key: number; from: number; to: number; count: number; fixed: boolean };

/** Regions shorter than this are shown instead of collapsed. */
export const MIN_FOLD = 3;

/**
 * Which lines to show: changed lines with `context` lines around them, and a fold for every longer run of unchanged lines.
 * `expansion` reveals more of a fold from its top or bottom edge. With `context` of `Infinity` nothing is hidden.
 */
export function foldItems(lines: DiffLine[], context = 3, expansion: Expansion = {}): Item[] {
	const items: Item[] = [];
	const n = lines.length;
	const hasChange = lines.some((l) => l.type === 'add' || l.type === 'del');
	for (let i = 0; i < n; ) {
		const l = lines[i];
		if (l.type === 'gap') { items.push({ type: 'fold', key: i, from: i, to: i + 1, count: l.count ?? 0, fixed: true }); i++; continue; }
		if (l.type !== 'ctx' || !hasChange) { items.push({ type: 'row', index: i }); i++; continue; }
		let e = i;
		while (e < n && lines[e].type === 'ctx') e++;
		// the run [i, e): keep `context` lines beside any change (not beside the start or end of the file)
		const hs = i === 0 ? i : i + context, he = e === n ? e : e - context;
		if (he - hs < MIN_FOLD) { for (let r = i; r < e; r++) items.push({ type: 'row', index: r }); i = e; continue; }
		for (let r = i; r < hs; r++) items.push({ type: 'row', index: r });
		const ex = expansion[hs];
		const top = ex === 'all' ? he - hs : Math.min(ex?.top ?? 0, he - hs);
		const bottom = ex === 'all' ? 0 : Math.min(ex?.bottom ?? 0, he - hs - top);
		for (let r = hs; r < hs + top; r++) items.push({ type: 'row', index: r });
		if (hs + top < he - bottom) items.push({ type: 'fold', key: hs, from: hs + top, to: he - bottom, count: he - bottom - hs - top, fixed: false });
		for (let r = he - bottom; r < he; r++) items.push({ type: 'row', index: r });
		for (let r = he; r < e; r++) items.push({ type: 'row', index: r });
		i = e;
	}
	return items;
}

/** Reveals up to `by` more lines of a fold from its top, its bottom, or all of it. Returns a new expansion. */
export function expandFold(expansion: Expansion, fold: { key: number; count: number }, how: 'top' | 'bottom' | 'all', by = 20): Expansion {
	const cur = expansion[fold.key];
	if (how === 'all' || cur === 'all') return { ...expansion, [fold.key]: 'all' };
	const c = cur ?? { top: 0, bottom: 0 };
	return { ...expansion, [fold.key]: how === 'top' ? { top: c.top + Math.min(by, fold.count), bottom: c.bottom } : { top: c.top, bottom: c.bottom + Math.min(by, fold.count) } };
}

// ───── split view

/** One row of the split view: indexes into the line list for the left (old) and right (new) cells; `null` is an aligned filler. */
export interface SplitRow { left: number | null; right: number | null }

/** Pairs a run of consecutive line indexes for side-by-side display: unchanged lines on both sides, the i-th removal beside the i-th addition. */
export function splitRows(lines: DiffLine[], indexes: number[]): SplitRow[] {
	const rows: SplitRow[] = [];
	for (let p = 0; p < indexes.length; ) {
		const i = indexes[p];
		const t = lines[i].type;
		if (t === 'ctx') { rows.push({ left: i, right: i }); p++; continue; }
		if (t === 'add') { rows.push({ left: null, right: i }); p++; continue; }
		const dels: number[] = [], adds: number[] = [];
		while (p < indexes.length && lines[indexes[p]].type === 'del') dels.push(indexes[p++]);
		while (p < indexes.length && lines[indexes[p]].type === 'add') adds.push(indexes[p++]);
		for (let r = 0; r < Math.max(dels.length, adds.length); r++) rows.push({ left: dels[r] ?? null, right: adds[r] ?? null });
	}
	return rows;
}

/** The texts of `describeChange`; `DiffView` carries them as keys of its own labels (the component name below is that of `DiffView`). */
export type ChangeLabels = {
	/** Screen-reader summary of a change: its number (from 1), how many there are, and what it holds (`removed` and `added` joined by a comma). */
	change: (n: number, total: number, parts: string) => string;
	/** The removed lines of a change, in that summary. */
	linesRemoved: (count: number) => string;
	/** The added lines of a change, in that summary. */
	linesAdded: (count: number) => string;
};
export const CHANGE_DEFAULTS: ChangeLabels = {
	change: (n, total, parts) => `Change ${n} of ${total}: ${parts}`,
	linesRemoved: (count) => `${count} ${count === 1 ? 'line' : 'lines'} removed`,
	linesAdded: (count) => `${count} ${count === 1 ? 'line' : 'lines'} added`
};

/** The screen-reader summary for a change: "Change 2 of 5: 3 lines removed, 4 lines added". `labels` are the component's resolved texts; without them the app-wide ones (`configureLabels`) and the English defaults apply. */
export function describeChange(lines: DiffLine[], starts: number[], n: number, labels?: Partial<ChangeLabels>): string {
	const L = <K extends keyof ChangeLabels>(k: K): ChangeLabels[K] => labels?.[k] ?? labelFor('DiffView', k, CHANGE_DEFAULTS[k]);
	const s = starts[n];
	let e = s, del = 0, add = 0;
	for (; e < lines.length && (lines[e].type === 'add' || lines[e].type === 'del'); e++) { if (lines[e].type === 'del') del++; else add++; }
	const parts = [del ? L('linesRemoved')(del) : '', add ? L('linesAdded')(add) : ''].filter(Boolean);
	return L('change')(n + 1, starts.length, parts.join(', '));
}

// ───── line selection

export type Side = 'old' | 'new';

/** A range of line numbers on one side of the diff, both ends included. */
export interface LineSelection { side: Side; start: number; end: number }

/** A line's number on a side (a removed line has no new number, an added line no old one). */
export const lineNo = (l: DiffLine, side: Side): number | undefined => (side === 'old' ? l.oldNo : l.newNo);

/** Indexes of the lines that have a number on `side`, in order; their numbers increase. */
export const sideIndex = (lines: DiffLine[], side: Side): number[] => lines.flatMap((l, i) => (lineNo(l, side) === undefined ? [] : [i]));

/** Position in `idx` (from `sideIndex`) of the first line numbered `n` or more; `idx.length` when there is none. */
export function firstAtLeast(lines: DiffLine[], idx: number[], side: Side, n: number): number {
	let lo = 0, hi = idx.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (lineNo(lines[idx[mid]], side)! < n) lo = mid + 1; else hi = mid;
	}
	return lo;
}

/** The lines a selection covers. */
export function selectedLines(lines: DiffLine[], idx: number[], sel: LineSelection): DiffLine[] {
	const out: DiffLine[] = [];
	for (let p = firstAtLeast(lines, idx, sel.side, sel.start); p < idx.length && lineNo(lines[idx[p]], sel.side)! <= sel.end; p++) out.push(lines[idx[p]]);
	return out;
}

/** Reads "42", "new 42", "n:42", "old 42" or "o42": the line, and the side when it was named. */
export function parseLineRef(text: string): { line: number; side?: Side } | null {
	const m = /^\s*(?:(old|o|new|n)\s*:?\s*)?(\d+)\s*$/i.exec(text);
	if (!m) return null;
	return { line: +m[2], side: m[1] ? (m[1][0].toLowerCase() === 'o' ? 'old' : 'new') : undefined };
}

/** Where a line number is: on the named side, or (unnamed) on the new side first and the old side after. Returns the side and the index into `lines`. */
export function locateLine(lines: DiffLine[], olds: number[], news: number[], line: number, side?: Side): { side: Side; index: number } | null {
	for (const s of side ? [side] : (['new', 'old'] as const)) {
		const idx = s === 'old' ? olds : news;
		const p = firstAtLeast(lines, idx, s, line);
		if (p < idx.length && lineNo(lines[idx[p]], s) === line) return { side: s, index: idx[p] };
	}
	return null;
}
