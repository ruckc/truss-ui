/**
 * Pure three-way merge (diff3), no dependencies besides the line diff: the common ancestor `base` is diffed against `ours` and against
 * `theirs`, the two sets of changes are walked together, and every stretch of the base becomes a region:
 *
 *  - `stable`   neither side touched it,
 *  - `ours`     only our side changed it (applied automatically),
 *  - `theirs`   only their side changed it (applied automatically),
 *  - `both`     both sides made the identical change (applied once),
 *  - `conflict` both sides changed it differently: somebody has to choose.
 *
 * It follows `git merge-file --diff3` (which the tests compare against): changes that overlap *or touch* are one conflict, a missing final
 * newline and CRLF are part of a line, and unresolved conflicts print as `<<<<<<<`, `|||||||`, `=======`, `>>>>>>>` blocks.
 */
import { diffSeq, splitDocument, type Line } from './diff.js';

export type RegionKind = 'stable' | 'ours' | 'theirs' | 'both' | 'conflict';

export interface MergeRegion {
	kind: RegionKind;
	/** The lines of each document that this region covers. For `stable` all three are the same lines. */
	base: Line[];
	ours: Line[];
	theirs: Line[];
	/** Index of the first line of the region in each document. */
	at: { base: number; ours: number; theirs: number };
}

export interface Merge {
	regions: MergeRegion[];
	/** The number of `conflict` regions. */
	conflicts: number;
	docs: { base: Line[]; ours: Line[]; theirs: Line[] };
}

const key = (l: Line) => l.text + (l.cr ? '\r' : '') + (l.noEol ? '\0' : '');
const same = (a: Line[], b: Line[]) => a.length === b.length && a.every((l, i) => key(l) === key(b[i]));

/** A changed stretch: base lines `[s, e)` became other lines `[os, oe)`. */
interface Change { s: number; e: number; os: number; oe: number }

function changes(a: Line[], b: Line[]): Change[] {
	const out: Change[] = [];
	let cur: Change | null = null;
	let ai = 0, bi = 0;
	for (const op of diffSeq(a.map(key), b.map(key))) {
		if (op.type === 'eq') { cur = null; ai++; bi++; continue; }
		if (!cur) out.push((cur = { s: ai, e: ai, os: bi, oe: bi }));
		if (op.type === 'del') cur.e = ++ai; else cur.oe = ++bi;
	}
	return out;
}

/** Three-way merge of three texts. Any line ending is understood; the lines keep theirs. */
export function diff3(base: string, ours: string, theirs: string): Merge {
	const B = splitDocument(base), O = splitDocument(ours), T = splitDocument(theirs);
	const co = changes(B, O), ct = changes(B, T);
	const regions: MergeRegion[] = [];
	let i = 0, j = 0, pos = 0, dO = 0, dT = 0, conflicts = 0;
	while (i < co.length || j < ct.length) {
		const fromOurs = j >= ct.length || (i < co.length && co[i].s <= ct[j].s);
		const s = fromOurs ? co[i].s : ct[j].s;
		if (s > pos) {
			const lines = B.slice(pos, s);
			regions.push({ kind: 'stable', base: lines, ours: lines, theirs: lines, at: { base: pos, ours: pos + dO, theirs: pos + dT } });
		}
		// every change that overlaps or touches the growing span belongs to the same region
		let e = s, usedO = false, usedT = false;
		const oStart = s + dO, tStart = s + dT;
		for (;;) {
			if (i < co.length && co[i].s <= e) { e = Math.max(e, co[i].e); dO = co[i].oe - co[i].e; usedO = true; i++; }
			else if (j < ct.length && ct[j].s <= e) { e = Math.max(e, ct[j].e); dT = ct[j].oe - ct[j].e; usedT = true; j++; }
			else break;
		}
		const r: MergeRegion = {
			kind: 'conflict',
			base: B.slice(s, e),
			ours: O.slice(oStart, e + dO),
			theirs: T.slice(tStart, e + dT),
			at: { base: s, ours: oStart, theirs: tStart }
		};
		if (!usedT) r.kind = 'ours';
		else if (!usedO) r.kind = 'theirs';
		else if (same(r.ours, r.theirs)) r.kind = 'both';
		else conflicts++;
		regions.push(r);
		pos = e;
	}
	if (pos < B.length) {
		const lines = B.slice(pos);
		regions.push({ kind: 'stable', base: lines, ours: lines, theirs: lines, at: { base: pos, ours: pos + dO, theirs: pos + dT } });
	}
	return { regions, conflicts, docs: { base: B, ours: O, theirs: T } };
}

// ───── resolutions and output

export type Choice = 'ours' | 'theirs' | 'ours-theirs' | 'theirs-ours' | 'base' | 'custom';

/** How one conflict was settled. `text` is the replacement for `custom`. */
export interface Resolution { choice: Choice; text?: string }

/**
 * What to do with the file as a whole: write `text`, delete it (a modify/delete conflict), or, for a binary file that cannot be merged,
 * keep one side's version.
 */
export type FileResolution = { kind: 'text'; text: string } | { kind: 'delete' } | { kind: 'keep'; side: 'ours' | 'theirs' };

/** The lines a resolution puts into the result. */
export function chosenLines(r: MergeRegion, res: Resolution): Line[] {
	switch (res.choice) {
		case 'ours': return r.ours;
		case 'theirs': return r.theirs;
		case 'ours-theirs': return [...r.ours, ...r.theirs];
		case 'theirs-ours': return [...r.theirs, ...r.ours];
		case 'base': return r.base;
		default: return splitDocument(res.text ?? '');
	}
}

/** The text a conflict is shown as when it is edited (the lines of its current choice, without the last line ending). */
export const linesText = (ls: Line[]): string => ls.map((l) => l.text).join('\n');

/**
 * A custom resolution from text typed in an editor: line endings follow the region (CRLF if it uses them) and a non-empty text always
 * ends in a line ending, so the line after it does not run on.
 */
export function customResolution(r: MergeRegion, text: string): Resolution {
	const eol = (r.ours[0] ?? r.base[0] ?? r.theirs[0]).cr ? '\r\n' : '\n';
	const t = text.replace(/\r\n|\r|\n/g, eol);
	return { choice: 'custom', text: t && !t.endsWith(eol) ? t + eol : t };
}

const eolOf = (l: Line, next: Line) => (l.cr ? '\r\n' : l.noEol ? (next.cr ? '\r\n' : '\n') : '\n');

/** The lines as text, each ended; a final line without ending gets one only because something follows it. */
function terminated(lines: Line[], tail = '\n'): string {
	let s = '';
	lines.forEach((l, i) => (s += l.text + (i === lines.length - 1 && l.noEol ? tail : eolOf(l, lines[i + 1]))));
	return s;
}

/** `git`'s `is_eol_crlf`: 1 if line `i` of the document ends in CRLF, 0 if in LF, -1 if the document cannot tell. */
function crlf(lines: Line[], i: number): number {
	// a lone line without an ending says nothing (a line without one that follows others cannot precede a conflict)
	if (!lines.length || (lines[i].noEol && i === 0)) return -1;
	return lines[i].cr ? 1 : 0;
}

export interface MergeLabels { base?: string; ours?: string; theirs?: string }

/** One piece of the output: the lines of region `region`, or one marker line of an unresolved conflict. */
export interface Part {
	region: number;
	text: string;
	marker: boolean;
	/** The line ending that was only added because something follows (removed again at the very end of the document). */
	added: string;
}

export interface Rendered {
	/** The merged document; unresolved conflicts are written as `diff3` conflict blocks. */
	text: string;
	parts: Part[];
	/** Conflicts that have a resolution. */
	resolved: number;
	conflicts: number;
}

/**
 * Assembles the merged document. `resolutions[n]` settles the n-th conflict (counting conflicts only); a missing one leaves the
 * `diff3` block in the text. Without any resolution this is `git merge-file -p --diff3`.
 */
export function render(m: Merge, resolutions: (Resolution | undefined)[] = [], labels: MergeLabels = {}): Rendered {
	const parts: Part[] = [];
	let n = 0, resolved = 0;
	const lines = (region: number, ls: Line[], tail = '\n') => {
		if (!ls.length) return;
		const text = terminated(ls, tail);
		const last = ls[ls.length - 1];
		parts.push({ region, text, marker: false, added: last.noEol ? tail : '' });
	};
	m.regions.forEach((r, ri) => {
		if (r.kind !== 'conflict') return lines(ri, r.kind === 'theirs' ? r.theirs : r.ours);
		const res = resolutions[n++];
		if (res) {
			resolved++;
			return lines(ri, chosenLines(r, res));
		}
		const { ours, base, theirs } = r.at;
		let cr = crlf(m.docs.ours, ours ? ours - 1 : 0);
		if (cr) cr = crlf(m.docs.theirs, theirs ? theirs - 1 : 0);
		if (cr) cr = crlf(m.docs.base, base ? base - 1 : 0);
		const eol = cr > 0 ? '\r\n' : '\n';
		const marker = (s: string) => parts.push({ region: ri, text: s + eol, marker: true, added: '' });
		marker('<<<<<<< ' + (labels.ours ?? 'ours'));
		lines(ri, r.ours, eol);
		marker('||||||| ' + (labels.base ?? 'base'));
		lines(ri, r.base, eol);
		marker('=======');
		lines(ri, r.theirs, eol);
		marker('>>>>>>> ' + (labels.theirs ?? 'theirs'));
	});
	let text = parts.map((p) => p.text).join('');
	const last = parts[parts.length - 1];
	if (last?.added) text = text.slice(0, text.length - last.added.length);
	return { text, parts, resolved, conflicts: m.conflicts };
}

/** `git merge-file -p --diff3` as a function: the merged text with the unresolved conflicts as blocks. */
export const mergeText = (base: string, ours: string, theirs: string, labels?: MergeLabels): Rendered => render(diff3(base, ours, theirs), [], labels);
