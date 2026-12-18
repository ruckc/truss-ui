/**
 * The text edits of `MarkdownEditor`: pure functions from a text and a selection to the smallest set of replacements, so they can be applied
 * as one native edit (undo stays the browser's). What is formatted already is read from `parse.ts` (`inlineSpans`), and bold, italic and link
 * are parsed again before they are returned: an edit that would change what the text says is never made.
 */
import { inlineSpans, parseInline, parseMarkdown, type BlockNode, type InlineNode, type InlineSpan, type ParseOptions } from './parse.js';

/** What a toolbar button or a shortcut does. Every one is a toggle: run again on the same text it removes the formatting. */
export type MarkdownCommand = 'bold' | 'italic' | 'heading' | 'link' | 'list' | 'code' | 'quote';

/** The editor's keys: GitHub's, plus one for headings (`mod` is Cmd on Apple platforms and Ctrl elsewhere). */
export const SHORTCUTS: Record<MarkdownCommand, string> = { bold: 'mod+b', italic: 'mod+i', heading: 'mod+shift+h', link: 'mod+k', list: 'mod+shift+8', code: 'mod+e', quote: 'mod+shift+.' };

/** One replacement of `text` between `from` and `to` (in the old text), and the selection in the new text. */
export type TextEdit = { from: number; to: number; text: string; start: number; end: number };

type Change = { from: number; to: number; text: string };
type Line = { from: number; to: number; text: string };
/** What the text is read with: `math` when the preview renders TeX, so a formula is formatted whole or not at all. */
type Read = Pick<ParseOptions, 'math'>;
/** A stretch of inline text: a line without its block markers, or a table cell. */
type Piece = Line & { cell: boolean };

/** The block markers before a line's own text: quotes, then a heading or a list marker with its task box. */
const QUOTES = /^(?: {0,3}>[ \t]?)+/;
const BULLET = /^(\s*)(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?/;
const UNORDERED = /^\s*[-*+]\s/;
const HEADING = /^(\s*)#{1,6}\s+/;
const HR = /^\s*([-*_])(?: *\1){2,} *$/;
const FENCE = /^\s*(`{3,}|~{3,})[^`]*$/;
const DELIMITER = /^(?=.*\|)(?=.*-)[\s|:-]+$/;

const quotes = (l: string) => QUOTES.exec(l)?.[0].length ?? 0;
/** How much of a line is block markers. */
function markers(l: string): number {
	const q = quotes(l);
	const rest = l.slice(q);
	return q + ((HEADING.exec(rest) ?? BULLET.exec(rest) ?? /^\s*/.exec(rest)!)[0].length);
}

/** The lines the selection touches. A selection that ends at the start of a line does not include that line. */
function linesOf(text: string, start: number, end: number): Line[] {
	if (end > start && text[end - 1] === '\n') end--;
	const out: Line[] = [];
	let from = start ? text.lastIndexOf('\n', start - 1) + 1 : 0;
	for (;;) {
		const nl = text.indexOf('\n', from);
		const to = nl < 0 ? text.length : nl;
		out.push({ from, to, text: text.slice(from, to) });
		if (nl < 0 || to >= end) return out;
		from = to + 1;
	}
}

/** A fenced block or a table, from its first line to its last. `closed`: a fence with its closing line. */
type Region = { type: 'fence' | 'table'; first: Line; last: Line; closed: boolean };
/** The fenced blocks and tables the selection touches, in quotes and lists too. */
function regions(text: string, start: number, end: number, read: Read): Region[] {
	const lines = linesOf(text, 0, text.length);
	const out: Region[] = [];
	const depth = (l: string) => l.slice(0, quotes(l)).split('>').length - 1;
	/** The line without its first `n` quote markers. */
	const strip = (l: string, n: number) => {
		const one = / {0,3}>[ \t]?/y;
		let at = 0;
		for (; n && one.test(l); n--) at = one.lastIndex;
		return l.slice(at);
	};
	for (let i = 0; i < lines.length && lines[i].from <= end; i++) {
		const n = depth(lines[i].text);
		const line = strip(lines[i].text, n);
		const open = FENCE.exec(line)?.[1];
		let k = i;
		let closed = false;
		if (open) {
			while (!closed && k + 1 < lines.length && depth(lines[k + 1].text) >= n) {
				const l = strip(lines[++k].text, n).trim();
				closed = l.startsWith(open) && /^[`~]+$/.test(l);
			}
		} else if (line.includes('|') && i + 1 < lines.length && depth(lines[i + 1].text) === n && DELIMITER.test(strip(lines[i + 1].text, n)) && cells(line, read).length === cells(strip(lines[i + 1].text, n), read).length) {
			k = i + 1;
			while (k + 1 < lines.length && depth(lines[k + 1].text) === n && strip(lines[k + 1].text, n).trim() && !/^\s*(?:#{1,6}\s|[-*+]\s|\d{1,9}[.)]\s)/.test(strip(lines[k + 1].text, n)) && !FENCE.test(strip(lines[k + 1].text, n))) k++;
		} else continue;
		if (lines[k].to >= start) out.push({ type: open ? 'fence' : 'table', first: lines[i], last: lines[k], closed });
		i = k;
	}
	return out;
}
/** Finds the region a line is in. Ask in the order of the lines. */
function regionOf(all: Region[]): (line: Line) => Region | undefined {
	let k = 0;
	return (line) => {
		while (k < all.length && all[k].last.to < line.from) k++;
		return all[k]?.first.from <= line.from ? all[k] : undefined;
	};
}
/** The selection with the blocks it cuts through taken whole. */
function whole(text: string, start: number, end: number, read: Read): [number, number] {
	for (const r of regions(text, start, end, read)) [start, end] = [Math.min(start, r.first.from), Math.max(end, r.last.to)];
	return [start, end];
}

/** Where the cells of a table row start and end. `\|` is a literal pipe, and one in a formula is part of it. */
function cells(row: string, read: Read): [number, number][] {
	const out: [number, number][] = [];
	const formulas = new Map(read.math ? inlineSpans(row, read).filter((s) => s.type === 'math').map((s) => [s.open, s.close]) : []);
	let from = 0;
	for (let i = 0; i <= row.length; i++) {
		const past = formulas.get(i);
		if (past) i = past - 1;
		else if (row[i] === '\\') i++;
		else if (i === row.length || row[i] === '|') {
			out.push([from, i]);
			from = i + 1;
		}
	}
	// the outer pipes are optional: what is before the first and after the last is no cell
	if (out.length > 1 && !row.slice(...out[0]).trim()) out.shift();
	if (out.length > 1 && !row.slice(...out[out.length - 1]).trim()) out.pop();
	return out;
}

/** The inline text the selection touches, line by line and cell by cell; nothing in a fenced block, a rule (an empty `****` is none) or under a table's head. */
function pieces(text: string, start: number, end: number, read: Read): Piece[] {
	const at = regionOf(regions(text, start, end, read));
	const piece = (line: Line, a: number, b: number, cell = false): Piece => ({ from: line.from + a, to: line.from + b, text: line.text.slice(a, b), cell });
	return linesOf(text, start, end).flatMap((line) => {
		const region = at(line);
		const q = quotes(line.text);
		const own = line.text.slice(q);
		if (region?.type === 'fence' || (HR.test(own) && own !== '****') || (region && DELIMITER.test(own) && line.from !== region.first.from)) return [];
		if (region) return cells(own, read).map(([a, b]) => piece(line, q + a, q + b, true)).filter((p) => (start === end ? p.from <= start && start <= p.to : p.from < end && start < p.to));
		// the closing `#`s of a heading are not its text
		const tail = HEADING.test(own) ? /\s*#*\s*$/.exec(line.text)!.index : line.text.length;
		const m = markers(line.text);
		return [piece(line, m, Math.max(m, tail))];
	});
}

/** The text after `changes` (sorted), and where a position goes: after what is inserted there, or before it. */
function apply(text: string, changes: Change[]): { text: string; map: (pos: number, after: boolean) => number } {
	let out = '';
	let at = 0;
	for (const c of changes) {
		out += text.slice(at, c.from) + c.text;
		at = Math.max(at, c.to);
	}
	const map = (pos: number, after: boolean) => {
		let shift = 0;
		for (const c of changes) {
			if (c.from > pos || (c.from === pos && !after)) break;
			shift += c.to <= pos ? c.text.length - (c.to - c.from) : c.text.length - (pos - c.from);
		}
		return pos + shift;
	};
	return { text: out + text.slice(at), map };
}
const sorted = (changes: Change[]) => changes.filter((c) => c.to > c.from || c.text).sort((a, b) => a.from - b.from || a.to - b.to);

/**
 * The changes merged into one replacement, and where the selection goes: its start stays after text inserted there and its end before it
 * (the selected words stay selected inside their new markers). A caret counts as a start. `to` overrides it.
 */
function finish(text: string, start: number, end: number, all: Change[], to?: [number, number]): TextEdit | null {
	const changes = sorted(all);
	if (!changes.length) return null;
	const from = changes[0].from;
	const until = Math.max(...changes.map((c) => c.to));
	const { text: next, map } = apply(text, changes);
	const s = to ? to[0] : map(start, true);
	return { from, to: until, text: next.slice(from, next.length - (text.length - until)), start: s, end: to ? to[1] : start === end ? s : Math.max(s, map(end, false)) };
}

// ───────────── what a text says

type Mark = 'strong' | 'em' | 'code' | 'link';
/** The characters a reader sees with the formatting of each, without `but` (what a command changes); for `code`, without what code spans hold. */
function flat(nodes: InlineNode[], but: Mark): string {
	const runs: [string, string][] = [];
	const walk = (list: InlineNode[], marks: string[]) => {
		for (const n of list) {
			if (n.type === 'strong' || n.type === 'em' || n.type === 'del') walk(n.children, n.type === but || marks.includes(n.type) ? marks : [...marks, n.type].sort());
			else if (n.type === 'link') walk(n.children, but === 'link' ? marks : [...marks, `href=${n.href}`].sort());
			else {
				// a line break is a paragraph's, between its lines: `parseInline` reads one line and has none
				const leaf = n as Extract<InlineNode, { type: 'text' | 'code' | 'math' }>;
				const key = [...marks, ...(leaf.type === 'code' ? ['code'] : [])].join(' ');
				const value = leaf.type === 'math' ? leaf.tex : leaf.type === 'code' && but === 'code' ? '\0' : leaf.value;
				if (runs.length && runs[runs.length - 1][0] === key) runs[runs.length - 1][1] += value;
				else if (value) runs.push([key, value]);
			}
		}
	};
	walk(nodes, []);
	return JSON.stringify(runs);
}
/** The visible text of a document in its blocks, whatever its formatting. */
function outline(nodes: BlockNode[]): string {
	const words = (list: InlineNode[]): string => list.map((n) => ('children' in n ? words(n.children) : n.type === 'br' ? '\n' : n.type === 'math' ? n.tex : n.value)).join('');
	return JSON.stringify(nodes, (_, v) => (Array.isArray(v) && v.length && typeof v[0]?.type === 'string' && /^(?:text|strong|em|del|code|link|math|br)$/.test(v[0].type) && !('lang' in v[0]) && !(v[0].type === 'math' && !('display' in v[0])) ? words(v) : v));
}
/** `edit`, unless it changes what the text says. */
function same(text: string, edit: TextEdit | null, read: Read): TextEdit | null {
	if (!edit) return null;
	const says = (s: string) => outline(parseMarkdown(s, read));
	return says(text) === says(text.slice(0, edit.from) + edit.text + text.slice(edit.to)) ? edit : null;
}

/** Whether a word typed between `a` and `b` at `at` reads as that word, without them. */
function writes(text: string, at: number, a: string, b: string, read: Read): boolean {
	const says = (s: string) => outline(parseMarkdown(text.slice(0, at) + s + text.slice(at), read));
	return says('x') === says(`${a}x${b}`);
}

// ───────────── inline: bold, italic, code and links

const strip = (s: InlineSpan): Change[] => [{ from: s.open, to: s.from, text: '' }, { from: s.to, to: s.close, text: '' }];

/** The part of a piece the selection covers (in the piece), without outer spaces; the word under a caret; or null for nothing. */
function target(piece: Piece, start: number, end: number): [number, number] | null {
	let a = Math.max(start - piece.from, 0);
	let b = Math.min(end - piece.from, piece.text.length);
	const at = (i: number) => piece.text[i] ?? '';
	if (start === end) {
		const word = /[\p{L}\p{M}\p{N}_'’-]/u;
		while (a > 0 && word.test(at(a - 1))) a--;
		while (b < piece.text.length && word.test(at(b))) b++;
	}
	while (a < b && /\s/.test(at(a))) a++;
	while (b > a && /\s/.test(at(b - 1))) b--;
	return a < b ? [a, b] : null;
}

/** The target grown over every span it cuts through, so markers never cross: code, addresses, images and escapes are whole or not at all. */
function snap([a, b]: [number, number], spans: InlineSpan[]): [number, number] {
	for (let again = true; again; ) {
		again = false;
		for (const s of spans) {
			const inside = s.from <= a && b <= s.to && /^(?:strong|em|del|link)$/.test(s.type);
			if (inside || b <= s.open || s.close <= a || (a <= s.open && s.close <= b)) continue;
			[a, b] = [Math.min(a, s.open), Math.max(b, s.close)];
			again = true;
		}
	}
	return [a, b];
}

/** A line whose markers went can start like a block now (`**1. Intro**`): a backslash keeps it text. */
function keepText(piece: Piece, changes: Change[]): Change[] {
	const m = piece.cell ? null : /^(?:[-+*](?=\s)|#{1,6}(?=\s)|>|\d{1,9}[.)](?=\s))/.exec(apply(piece.text, sorted(changes)).text);
	if (!m) return changes;
	let at = /^\d/.test(m[0]) ? m[0].length - 1 : 0;
	for (const c of sorted(changes)) if (c.from <= at) at += c.to - c.from;
	return [...changes, { from: at, to: at, text: '\\' }];
}

/** What a command does to one piece: the changes (none when it has the formatting already, or when there is no way to write it) and what is formatted then. */
type Plan = { changes: Change[]; t: [number, number] };
/** The innermost span of `type` the target is in (its markers may be selected or not). */
const around = (spans: InlineSpan[], type: InlineSpan['type'], t: [number, number]) => spans.filter((s) => s.type === type && s.open <= t[0] && t[1] <= s.close).sort((a, b) => b.open - a.open)[0];
/** The target without the emphasis markers at its ends: in `***x***` it does not matter which of them is the bold. */
function core(text: string, [a, b]: [number, number]): [number, number] {
	const s = text.slice(a, b);
	const lead = /^[*_]*/.exec(s)![0].length;
	return lead === s.length ? [a, b] : [a + lead, b - /[*_]*$/.exec(s)![0].length];
}

/** Bold or italic on: the first marker the parser reads back as that, around the target or else around the formatting it is in. */
function emphasize(piece: Piece, t: [number, number], spans: InlineSpan[], type: 'strong' | 'em', read: Read): Plan {
	const before = flat(parseInline(piece.text, read), type);
	for (;;) {
		t = snap(t, spans);
		const own = spans.filter((s) => s.type === type && s.open >= t[0] && s.close <= t[1]).flatMap(strip);
		for (const m of type === 'strong' ? ['**', '__'] : ['*', '_']) {
			const changes = [{ from: t[0], to: t[0], text: m }, ...own, { from: t[1], to: t[1], text: m }];
			const { text, map } = apply(piece.text, sorted(changes));
			if (around(inlineSpans(text, read), type, core(text, [map(t[0], true), map(t[1], false)])) && flat(parseInline(text, read), type) === before) return { changes, t };
		}
		const outer = spans.filter((s) => s.open <= t[0] && t[1] <= s.close && s.close - s.open > t[1] - t[0]).sort((a, b) => b.open - a.open)[0];
		if (!outer) return { changes: [], t };
		t = [outer.open, outer.close];
	}
}

/** The longest run of `char` in `s`. */
const longest = (s: string, char: string) => Math.max(0, ...[...s.matchAll(new RegExp(`${char}+`, 'g'))].map((m) => m[0].length));

/** A code span's markers. What is in it is literal, so formatting it covers is shown as written. */
function codeMarks(s: string): [string, string] {
	const run = longest(s, '`');
	const mark = run === 1 ? '``' : '`'.repeat(run + 1);
	const pad = s.startsWith('`') || s.endsWith('`') ? ' ' : '';
	return [mark + pad, pad + mark];
}
function codify(piece: Piece, t: [number, number], spans: InlineSpan[], read: Read): Plan {
	t = snap(t, spans.filter((s) => s.type !== 'escape'));
	const raw = piece.text.slice(...t);
	const [a, b] = codeMarks(raw);
	const next = piece.text.slice(0, t[0]) + a + raw + b + piece.text.slice(t[1]);
	// the rest of the line still reads the same: as if the code were a plain word
	const ok = inlineSpans(next, read).some((s) => s.type === 'code' && s.open === t[0] && s.close === t[1] + a.length + b.length)
		&& flat(parseInline(next, read), 'code') === flat(parseInline(`${piece.text.slice(0, t[0])}\`x\`${piece.text.slice(t[1])}`, read), 'code');
	return { changes: ok ? [{ from: t[0], to: t[0], text: a }, { from: t[1], to: t[1], text: b }] : [], t };
}

/** Toggles `type` on every piece the selection touches: off when all have it, otherwise on where it is missing. */
function inline(text: string, start: number, end: number, read: Read, type: 'strong' | 'em' | 'code', pair: [string, string], on: (piece: Piece, t: [number, number], spans: InlineSpan[], read: Read) => Plan): TextEdit | null {
	const all = pieces(text, start, end, read);
	const parts = all.flatMap((piece) => {
		const t = target(piece, start, end);
		if (!t) return [];
		const spans = inlineSpans(piece.text, read);
		return [{ piece, t, spans, own: around(spans, type, type === 'code' ? t : core(piece.text, t)) }];
	});
	if (!parts.length) {
		// nothing to format: an empty pair with the caret inside, or the empty pair around the caret goes
		if (!all.length || start !== end) return null;
		const [a, b] = pair;
		if (text.slice(start - a.length, start) === a && text.slice(start, start + b.length) === b && text[start - a.length - 1] !== a[0] && text[start + b.length] !== b[0])
			return finish(text, start, start, [{ from: start - a.length, to: start + b.length, text: '' }], [start - a.length, start - a.length]);
		const at = Math.min(Math.max(start, all[0].from), all[0].to);
		// in a code span, the caret between two words is in it like in any other
		const own = type === 'code' && inlineSpans(all[0].text, read).find((s) => s.type === 'code' && s.open + all[0].from < at && at < s.close + all[0].from);
		if (own) return finish(text, at, at, strip(own).map((c) => ({ from: c.from + all[0].from, to: c.to + all[0].from, text: '' })));
		// not where what is typed there would not be formatted: in code or in a formula
		if (!writes(text, at, a, b, read)) return null;
		return finish(text, at, at, [{ from: at, to: at, text: a + b }], [at + a.length, at + a.length]);
	}
	const act = (p: (typeof parts)[number], off: boolean): Plan & { piece: Piece } =>
		({ piece: p.piece, ...(off !== !!p.own ? { changes: [], t: p.t } : off ? { changes: keepText(p.piece, strip(p.own!)), t: p.t } : on(p.piece, p.t, p.spans, read)) });
	const off = parts.every((p) => p.own);
	let done = parts.map((p) => act(p, off));
	// the parts without it cannot have it: the others give it up, so the command still toggles
	if (!done.some((p) => p.changes.length)) done = parts.map((p) => act(p, true));
	const changes = done.flatMap((p) => p.changes.map((c) => ({ from: c.from + p.piece.from, to: c.to + p.piece.from, text: c.text })));
	const last = done[done.length - 1];
	const [a, b] = [done[0].piece.from + done[0].t[0], last.piece.from + last.t[1]];
	if (start !== end) return finish(text, a, b, changes);
	// a caret at the end of its word stays inside the new markers; anywhere else it keeps its place in the word
	const e = finish(text, start, start, changes);
	if (!e || start !== b) return e;
	const { end: at } = finish(text, a, b, changes)!;
	return { ...e, start: at, end: at };
}

const emphasis = (type: 'strong' | 'em', mark: string) => (text: string, start: number, end: number, read: Read) => {
	const e = inline(text, start, end, read, type, [mark, mark], (piece, t, spans) => emphasize(piece, t, spans, type, read));
	// an empty pair (the caret is in no word) says nothing yet
	return e && start === end && !pieces(text, start, end, read).some((p) => target(p, start, end)) ? e : same(text, e, read);
};
const bold = emphasis('strong', '**');
const italic = emphasis('em', '*');

/** One line: a code span. Several lines: a fenced block. */
function code(text: string, start: number, end: number, read: Read): TextEdit | null {
	const fence = regions(text, start, end, read).find((r) => r.type === 'fence' && start >= r.first.from && end <= r.last.to + 1);
	if (fence) {
		const { first: a, last: b, closed } = fence;
		const body = text.slice(Math.min(a.to + 1, b.to), closed ? Math.max(a.to + 1, b.from - 1) : b.to);
		const clamp = (n: number) => Math.min(Math.max(n - (a.to + 1 - a.from), a.from), a.from + body.length);
		return finish(text, start, end, [{ from: a.from, to: b.to, text: body }], [clamp(start), clamp(end)]);
	}
	const lines = linesOf(text, start, end);
	if (start !== end && lines.length > 1) {
		const [from, to] = whole(text, lines[0].from, lines[lines.length - 1].to, read);
		const body = text.slice(from, to);
		const mark = '`'.repeat(Math.max(3, longest(body, '`') + 1));
		return finish(text, start, end, [{ from, to: from, text: `${mark}\n` }, { from: to, to, text: `\n${mark}` }], [from + mark.length + 1, from + mark.length + 1 + body.length]);
	}
	return inline(text, start, end, read, 'code', ['`', '`'], codify);
}

const URLISH = /^<?((?:https?:\/\/|mailto:)[^\s()<>]+)>?$/i;
/** A link on the (first) line or cell the selection touches: a link cannot run over a line break. */
function link(text: string, start: number, end: number, read: Read, address: string): TextEdit | null {
	const all = pieces(text, start, end, read);
	const piece = all.find((p) => target(p, start, end)) ?? all[0];
	if (!piece) return null;
	const spans = inlineSpans(piece.text, read);
	const caret = Math.min(Math.max(start - piece.from, 0), piece.text.length);
	const t = target(piece, start, end);
	const make = (changes: Change[], to: [number, number]) => finish(text, start, end, changes.map((c) => ({ from: c.from + piece.from, to: c.to + piece.from, text: c.text })), [piece.from + to[0], piece.from + to[1]]);

	// in a link already: back to its text
	const own = around(spans, 'link', t ?? [caret, caret]);
	if (own) {
		const label = piece.text.slice(own.from, own.to);
		for (const plain of [label.replace(/\\([[\]])/g, '$1'), label]) {
			const [change, escape] = keepText(piece, [{ from: own.open, to: own.close, text: plain }]).map((c) => c.text);
			// the backslash `keepText` asks for goes into the label itself
			const put = escape ? plain.replace(/^(\d*)/, '$1\\') : change;
			const e = same(text, make([{ from: own.open, to: own.close, text: put }], [own.open, own.open + put.length]), read);
			if (e) return e;
		}
		return null;
	}
	if (!t) return !writes(text, piece.from + caret, '[', '](u)', read) ? null : make([{ from: caret, to: caret, text: `[](${address})` }], [caret + 1, caret + 1]);

	const [a, b] = snap(t, spans);
	const within = spans.filter((s) => s.type === 'link' && s.open >= a && s.close <= b);
	const url = URLISH.exec(piece.text.slice(a, b))?.[1];
	const put = (label: string, href: string, x: number, y: number) => make([{ from: a, to: b, text: `[${label}](${href})` }], [a + x, a + y]);
	// an address becomes the target (type the text); any other text becomes the link text (type the address)
	if (url) return put('', url, 1, 1);
	// links cannot nest: one in the selection becomes part of the text, and its address (when it is the only one) the new link's
	const href = within.length === 1 ? piece.text.slice(within[0].to + 2, within[0].close - 1).trim() || address : address;
	const bare = apply(piece.text, sorted(within.flatMap(strip)));
	const raw = bare.text.slice(bare.map(a, true), bare.map(b, false));
	const label = raw.replace(/\\.|[[\]]/g, (s) => (s.length > 1 ? s : `\\${s}`));
	const next = `${piece.text.slice(0, a)}[${label}](${href})${piece.text.slice(b)}`;
	const ok = inlineSpans(next, read).some((s) => s.type === 'link' && s.open === a && s.to === a + 1 + label.length) && flat(parseInline(next, read), 'link') === flat(parseInline(piece.text, read), 'link');
	return ok ? same(text, put(label, href, label.length + 3, label.length + 3 + href.length), read) : null;
}

// ───────────── blocks: heading, list, quote

/**
 * Toggles a line marker on every line with text: `has` is the marker's length on a line (0 when it has none), read after its quotes.
 * All lines have it: it goes. Otherwise `put` is set on each line that lacks it, in place of `drop` (a marker it cannot go with).
 * The lines of a fenced block or a table are left alone.
 */
function block(text: string, start: number, end: number, read: Read, has: (rest: string) => number, drop: (rest: string) => number, put: string): TextEdit | null {
	const at = regionOf(regions(text, start, end, read));
	const all = linesOf(text, start, end);
	const lines = all.filter((l) => !at(l) && (all.length === 1 || l.text.slice(quotes(l.text)).trim()));
	const marks = lines.map((l) => {
		const q = quotes(l.text);
		const rest = l.text.slice(q);
		const indent = /^\s*/.exec(rest)![0].length;
		return { from: l.from + q + indent, n: Math.max(0, has(rest) - indent), other: Math.max(0, drop(rest) - indent) };
	});
	const off = marks.every((x) => x.n);
	return finish(text, start, end, marks.filter((x) => off || !x.n).map((x) => ({ from: x.from, to: x.from + (off ? x.n : x.other), text: off ? '' : put })));
}
const len = (re: RegExp) => (s: string) => re.exec(s)?.[0].length ?? 0;
const heading = (text: string, start: number, end: number, read: Read) => block(text, start, end, read, len(HEADING), len(BULLET), '## ');
const list = (text: string, start: number, end: number, read: Read) =>
	block(text, start, end, read, (s) => (UNORDERED.test(s) ? len(BULLET)(s) : 0), (s) => len(BULLET)(s) || len(HEADING)(s), '- ');

/** Every line of the selection, blank ones too: a gap would split the quote. A fenced block or a table goes in whole. */
function quote(text: string, start: number, end: number, read: Read): TextEdit | null {
	const lines = linesOf(text, ...whole(text, start, end, read));
	const one = /^ {0,3}>[ \t]?/;
	const off = lines.every((l) => one.test(l.text));
	return finish(text, start, end, lines.map((l) => (off ? { from: l.from, to: l.from + one.exec(l.text)![0].length, text: '' } : { from: l.from, to: l.from, text: l.text || lines.length === 1 ? '> ' : '>' })));
}

/**
 * The edit a command makes, or null when it changes nothing: also when the formatting cannot be written there (bold in a fenced block).
 * `address` is what a new link starts with (default `url`). Pass `math: true` when the text is rendered with TeX math: a formula is then
 * formatted whole or not at all.
 */
export function editMarkdown(command: MarkdownCommand, text: string, start: number, end: number, { address = 'url', math = false }: { address?: string; math?: boolean } = {}): TextEdit | null {
	const run = { bold, italic, heading, list, code, quote };
	return command === 'link' ? link(text, start, end, { math }, address.replace(/[\s()]+/g, '-')) : run[command](text, start, end, { math });
}
