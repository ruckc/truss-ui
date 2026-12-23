/**
 * A small Markdown parser for chat messages. Pure and dependency-free: it turns text into a typed AST, which the
 * `Markdown` component renders with plain Svelte elements. No HTML string is ever produced, so every piece of text
 * reaches the DOM as a text node and raw HTML in the input is simply shown as text.
 *
 * Link targets must start with `http://`, `https://` or `mailto:`; any other link is kept as its plain label text. With
 * `{ allowRelative: true }` (#381) a path from the root of the site (`/records/1`) and a fragment (`#notes`) are links too.
 *
 * Supported: paragraphs, line breaks, headings, thematic breaks, `**bold**`, `*italic*`, `_italic_`, `~~strike~~`,
 * `` `code` ``, fenced code blocks, ordered and unordered lists (nested by indentation, with `[ ]`/`[x]` task items),
 * blockquotes, GFM tables, `[text](url)` links, bare `https://`, `http://` and `www.` autolinks, `<https://...>`
 * autolinks, `![alt](url)` images (shown as the alt text and a link, never loaded) and backslash escapes.
 * Anything else is plain text.
 *
 * With `{ math: true }` (#376) also TeX math: `$…$` and `\(…\)` inline, `$$…$$` and `\[…\]` display (inline, or as a block of its own
 * that may span lines), ````math` fences, and `\$` for a literal dollar. Pandoc's rules keep prices plain text: an opening `$` is followed
 * by a non-space, a closing `$` follows a non-space and is not followed by a digit, so "$5 and $10" is not math. Math is read before any
 * other inline syntax (`*the product $a*b$ is*` keeps its product), may run over a line break within a paragraph, and keeps its pipes in
 * a table cell (`$|x|$`). As in Pandoc, the first closing `$` ends a formula, even inside `\text{…}`: write `\text{costs \$5}` or use
 * `\(…\)`. Off by default: without it nothing changes.
 */

/** Options of `parseMarkdown` and `parseInline`. */
export type ParseOptions = {
	/** Parse TeX math into `math` nodes: `$…$`, `\(…\)`, `$$…$$`, `\[…\]`, ````math` fences and the `\$` escape. Off by default. */
	math?: boolean;
	/** Also accept links within the site: a path from its root (`/records/1`) or a fragment (`#notes`). Anything that could leave the origin (`//host`, `/\\host`) stays text. Off by default. */
	allowRelative?: boolean;
};

export type InlineNode =
	| { type: 'text'; value: string }
	| { type: 'strong'; children: InlineNode[] }
	| { type: 'em'; children: InlineNode[] }
	| { type: 'del'; children: InlineNode[] }
	| { type: 'code'; value: string }
	| { type: 'link'; href: string; children: InlineNode[] }
	/** TeX math (only with `{ math: true }`): `$…$` or `\(…\)` (`display` false), `$$…$$` or `\[…\]` (`display` true) within a line. */
	| { type: 'math'; tex: string; display: boolean }
	| { type: 'br' };

export type ListItemNode = {
	type: 'listItem';
	/** The item's own text. */
	children: InlineNode[];
	/** Nested lists and continuation blocks. */
	blocks: BlockNode[];
	/** Set on task list items (`- [ ] a`, `- [x] b`): whether the box is checked. */
	checked?: boolean;
};

/** Column alignment of a table: `:---` left, `:---:` center, `---:` right, `---` none. */
export type TableAlign = 'left' | 'center' | 'right' | null;

export type BlockNode =
	| { type: 'paragraph'; children: InlineNode[] }
	| { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
	| { type: 'list'; ordered: boolean; start: number; items: ListItemNode[] }
	| { type: 'code'; lang: string; text: string }
	| { type: 'blockquote'; children: BlockNode[] }
	/** A GFM table. `align`, `head` and every row have one entry per column. */
	| { type: 'table'; align: TableAlign[]; head: InlineNode[][]; rows: InlineNode[][][] }
	| { type: 'hr' }
	/** Display math (only with `{ math: true }`): a `$$…$$` or `\[…\]` block, or a ````math` fence. */
	| { type: 'math'; tex: string };

/** An allowed link target: http, https or mailto, with no whitespace or control characters. */
const SAFE_URL = /^(?:https?:\/\/|mailto:)[^\s\u0000-\u001f\u007f]+$/i;
/**
 * A link within the site: a fragment, or a path that starts with one `/`. Browsers read `\` as `/` and drop tabs and line breaks, so
 * neither may occur (`/\host`, `/<tab>/host`), nor may an encoded one that a router could decode into it (`/%2Fhost`, `/%09/host`).
 */
const RELATIVE_URL = /^(?:#|\/(?![/\\]|%2f|%5c))(?!.*%(?:[01][\da-f]|7f))[^\s\\\u0000-\u001f\u007f-\u009f]*$/i;
const SELF = 'http://relative.invalid';
function isRelativeUrl(url: string): boolean {
	if (!RELATIVE_URL.test(url)) return false;
	// the same parser the browser uses has the last word: same origin, and no path that reads as `//host`, or decodes to it,
	// once dot segments are resolved (`/./%2Fhost`)
	try {
		const u = new URL(url, SELF);
		return u.origin === SELF && !/^\/(?:[/\\]|%2f|%5c)/i.test(u.pathname);
	} catch {
		return false;
	}
}
/**
 * True when `url` may be used as a link `href`: http, https or mailto, and with `allowRelative` also a `/` path or a `#` fragment of this site.
 * A number as the second argument means nothing: it is the index in `urls.filter(isSafeUrl)`.
 */
export const isSafeUrl = (url: string, options?: Pick<ParseOptions, 'allowRelative'> | number): boolean =>
	SAFE_URL.test(url) || (typeof options !== 'number' && !!options?.allowRelative && isRelativeUrl(url));

const ESCAPE = /\\([\\`*_[\]()#>+.!~|<-])/y;
const CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/y;
/** The rest of a link or an image, from the `]` that ends its label. */
const TARGET = /\]\(\s*([^()\s]*)\s*\)/y;
const STRONG_EM = /\*\*\*(?=[^\s*])([^*]*?[^\s*])\*\*\*/y;
const STRONG = /\*\*(?=\S)([\s\S]*?\S)\*\*/y;
const EM = /\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/y;
const DEL = /~~(?=[^\s~])([\s\S]*?[^\s~])~~(?!~)/y;
const STRONG_U = /__(?=\S)([\s\S]*?\S)__(?!\w)/y;
const EM_U = /_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/y;
/**
 * Where each of these can close: `k` starts a closing marker that its expression accepts (the character before it ends the body). The
 * body is at least one character, so an opener at `i` matches only if such a `k` is at `i + 3` or later.
 */
const CLOSERS = new Map<RegExp, (s: string, k: number) => boolean>([
	[STRONG, (s, k) => s.startsWith('**', k) && /\S/.test(s[k - 1] ?? ' ')],
	[DEL, (s, k) => s.startsWith('~~', k) && s[k + 2] !== '~' && /[^\s~]/.test(s[k - 1] ?? ' ')],
	[STRONG_U, (s, k) => s.startsWith('__', k) && !/\w/.test(s[k + 2] ?? '') && /\S/.test(s[k - 1] ?? ' ')]
]);
const ANGLE = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/iy;
const BARE = /(?:https?:\/\/|www\.)[^\s<]+/iy;
/** The same with math on: an address ends at a held math span (`https://a.b/$x y$` links `https://a.b/`). */
const ANGLE_M = /<((?:https?:\/\/|mailto:)[^\s<>\uE000]+)>/iy;
const BARE_M = /(?:https?:\/\/|www\.)[^\s<\uE000]+/iy;
const BARE_HOST = /^(?:https?:\/\/|www\.)[\p{L}\p{N}]/iu;
const OPENER: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

const TRAIL = new Set('?!.,:*_~\'"');
const ALNUM = /[a-z0-9]/i;

/**
 * Applies the GFM rules for where a bare URL ends: trailing punctuation, unbalanced closers and `&entity;` are not part of it.
 * One pass from the end, with the brackets counted once: dropping a closer at a time and counting again was quadratic in the URL's
 * length (a line of 24,000 closing brackets after `www.` took 16 s).
 */
function trimUrl(url: string): string {
	const n: Record<string, number> = { '(': 0, ')': 0, '[': 0, ']': 0, '{': 0, '}': 0 };
	for (const ch of url) if (ch in n) n[ch]++;
	let end = url.length;
	for (;;) {
		const start = end;
		while (end > 0 && TRAIL.has(url[end - 1])) end--;
		const last = url[end - 1];
		const open = OPENER[last];
		if (open) {
			// a closer the URL has more of than its opener is the sentence's, not the URL's
			if (n[last] > n[open]) {
				n[last]--;
				end--;
			}
		} else if (last === ';') {
			let i = end - 1;
			while (i > 0 && ALNUM.test(url[i - 1])) i--;
			if (i < end - 1 && i > 0 && url[i - 1] === '&') end = i - 1;
		}
		if (end === start) return url.slice(0, end);
	}
}

/** Where a piece of inline syntax is in the source: all of it (`open` to `close`) and what is inside its markers (`from` to `to`). `auto` is a bare or `<…>` address. */
export type InlineSpan = { type: 'strong' | 'em' | 'del' | 'code' | 'link' | 'image' | 'auto' | 'escape' | 'math'; open: number; from: number; to: number; close: number };
/** The spans of one line as `parseInline` reads them, outer ones first (for the editor, so it can never disagree with the preview). */
export function inlineSpans(src: string, { math }: ParseOptions = {}): InlineSpan[] {
	const spans: InlineSpan[] = [];
	const p = math ? protect(src) : null;
	inline(p ? p.src : src, false, p && p.spans, { math }, { spans, at: 0 });
	if (!p) return spans;
	// back from the text with placeholders to the source, and the math itself
	const held: { at: number; raw: string; was: number }[] = [];
	for (const m of p.src.matchAll(new RegExp(HELD, 'g'))) held.push({ at: m.index, raw: p.spans[+m[1]].raw, was: m[0].length });
	const shifts = [0];
	for (const h of held) shifts.push(shifts[shifts.length - 1] + h.raw.length - h.was);
	const map = (pos: number) => {
		let [lo, hi] = [0, held.length];
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (held[mid].at < pos) lo = mid + 1;
			else hi = mid;
		}
		return pos + shifts[lo];
	};
	const formulas = held.filter((_, k) => p.spans[k].node).map((h): InlineSpan => ({ type: 'math', open: map(h.at), from: map(h.at), to: map(h.at) + h.raw.length, close: map(h.at) + h.raw.length }));
	return [...spans.map((s) => ({ type: s.type, open: map(s.open), from: map(s.from), to: map(s.to), close: map(s.close) })), ...formulas];
}

/** Parses inline markdown. */
export function parseInline(src: string, options: ParseOptions = {}): InlineNode[] {
	if (!options.math) return inline(src, false, null, options);
	const p = protect(src);
	return inline(p.src, false, p.spans, options);
}

/** Per closer, the last text scanned and the earliest position from which it has no such closer, so many openers without one stay linear. */
const MISS = new Map<string, { src: string; from: number }>();

/** The index of the first `close` in `src` at or after `from` that a backslash does not escape, or -1. */
function findClose(src: string, from: number, close: string): number {
	const miss = MISS.get(close);
	if (miss && miss.src === src && from >= miss.from) return -1;
	for (let j = from; j < src.length; j++) {
		if (src.startsWith(close, j)) return j;
		if (src[j] === '\\') j++;
	}
	MISS.set(close, { src, from });
	return -1;
}

type MathSpan = { tex: string; display: boolean; end: number };

/** `$…$` or `$$…$$` starting at `src[i]` (a `$`): its TeX and where it ends, or null when it is not math. A backslash escapes the next character. */
function dollars(src: string, i: number): MathSpan | null {
	const display = src[i + 1] === '$';
	const from = i + (display ? 2 : 1);
	if (display) {
		const j = findClose(src, from, '$$');
		const tex = j < 0 ? '' : src.slice(from, j).trim();
		return tex ? { tex, display, end: j + 2 } : null;
	}
	// an opening `$` is followed by a non-space ("$ 5" is not math); the first closing `$` decides: it follows a non-space and is not
	// followed by a digit ("$5 and $10" is not math)
	const j = /\S/.test(src[from] ?? ' ') ? findClose(src, from, '$') : -1;
	return j < 0 || /\s/.test(src[j - 1]) || /\d/.test(src[j + 1] ?? '') ? null : { tex: src.slice(from, j), display, end: j + 1 };
}

/** The math span starting at `src[i]`: `$…$`, `$$…$$`, `\(…\)` or `\[…\]`, or null. */
function mathSpan(src: string, i: number): MathSpan | null {
	if (src[i] === '$') return dollars(src, i);
	const close = src[i] === '\\' && (src[i + 1] === '(' ? '\\)' : src[i + 1] === '[' ? '\\]' : null);
	if (!close) return null;
	const j = findClose(src, i + 2, close);
	const tex = j < 0 ? '' : src.slice(i + 2, j).trim();
	return tex ? { tex, display: close === '\\]', end: j + 2 } : null;
}

/** What `protect` took out of the text: a math node with its source, or (`node` null) a private-use marker that was in the input. */
type Held = { raw: string; node: InlineNode | null };
const HELD = /\uE000(\d+)\uE001/;

/**
 * Replaces every math span in `src` with a placeholder (`\uE000n\uE001`) before any other inline syntax is read, so math takes
 * precedence over emphasis (`*the product $a*b$ is*`) and over a code span that starts inside it (`` $a `b$ c` ``), while a code span
 * that starts first keeps its dollars. Spans are found left to right, skipping escapes and code spans, as `inline` reads them.
 */
function protect(src: string): { src: string; spans: Held[] } {
	const spans: Held[] = [];
	let out = '';
	const hold = (raw: string, node: InlineNode | null) => {
		out += `\uE000${spans.length}\uE001`;
		spans.push({ raw, node });
	};
	for (let i = 0; i < src.length; ) {
		const c = src[i];
		const span = mathSpan(src, i);
		CODE.lastIndex = i;
		// a code span within one line, as `inline` reads them line by line
		const code = c === '`' && CODE.exec(src);
		const step = code && !code[0].includes('\n') ? code[0].length : c === '\\' ? 2 : 1;
		if (span) hold(src.slice(i, span.end), { type: 'math', tex: span.tex, display: span.display });
		// a marker already in the input is held too, so every placeholder in the result is one of ours
		else for (const part of src.slice(i, i + step).split(/(\uE000)/)) part === '\uE000' ? hold(part, null) : (out += part);
		i = span ? span.end : i + step;
	}
	return { src: out, spans };
}

/** Puts the source of held spans back: in link targets, image alt text and code. */
const restore = (s: string, spans: Held[] | null) => (spans ? s.replace(new RegExp(HELD, 'g'), (_, k: string) => spans[+k].raw) : s);

/** A text run, with its placeholders turned back into math nodes (and literal markers). */
function expand(value: string, spans: Held[] | null): InlineNode[] {
	if (!spans) return [{ type: 'text', value }];
	const out: InlineNode[] = [];
	let buf = '';
	value.split(new RegExp(HELD.source)).forEach((part, k) => {
		const held = k % 2 ? spans[+part] : null;
		if (!held?.node) buf += held ? held.raw : part;
		else {
			if (buf) out.push({ type: 'text', value: buf });
			buf = '';
			out.push(held.node);
		}
	});
	if (buf) out.push({ type: 'text', value: buf });
	return out;
}

/**
 * Reads the link (or image) whose `[` is at a position: the whole, its label and its address, or null. A label ends at its first `]`
 * (`[C:\dir\](url)`); where that makes no link, it may hold escaped brackets (`[a \[b\]](url)`), but no other `[` and no address, which can be
 * links themselves. Where labels and addresses end is looked up once, so many `[` without a link stay linear.
 */
function linkReader(src: string) {
	const found: Record<string, number> = {};
	/** The first bracket or line break at or after `i`; with `free`, the first that is not behind a backslash. */
	const next = (what: '[' | ']' | '\n', i: number, free = false): number => {
		const key = free ? `\\${what}` : what;
		if (found[key] >= i) return found[key];
		let j = free ? i : src.indexOf(what, i);
		if (free) while (j < src.length && src[j] !== what) j += src[j] === '\\' ? 2 : 1;
		return (found[key] = j < 0 ? src.length : j);
	};
	const targets = new Map<number, RegExpExecArray | null>();
	const target = (j: number) => {
		if (!targets.has(j)) {
			TARGET.lastIndex = j;
			targets.set(j, TARGET.exec(src));
		}
		return targets.get(j)!;
	};
	return (i: number): string[] | null => {
		const read = (j: number) => {
			const m = j < next('\n', i) && target(j);
			return m ? [src.slice(i, j + m[0].length), src.slice(i + 1, j), m[1]] : null;
		};
		const plain = read(next(']', i + 1));
		if (plain) return plain;
		const j = next(']', i + 1, true);
		const m = j < next('[', i + 1, true) ? read(j) : null;
		return m && !/:\/\/|www\.|<mailto:/i.test(m[1]) && !/^www\.|[[<]/i.test(m[2]) ? m : null;
	};
}

/**
 * `inLink` is set inside link text, where a nested link would be invalid; `spans` (math on) holds what `protect` took out of `src`; `trace`
 * collects the spans for `inlineSpans` (`at` is where `src` starts in the traced text).
 */
function inline(src: string, inLink: boolean, spans: Held[] | null, options: ParseOptions, trace?: { spans: InlineSpan[]; at: number }): InlineNode[] {
	const out: InlineNode[] = [];
	let text = '';
	let i = 0;
	const flush = () => {
		if (text) out.push(...expand(text, spans));
		text = '';
	};
	const at = (re: RegExp) => {
		const closer = CLOSERS.get(re);
		if (closer) {
			// the lazy body scans to the end of `src` when no closer follows, so many openers without one were quadratic; the last
			// place a closer could be is found once, and an opener after it is no match without running the expression
			let last = lastClose.get(re);
			if (last === undefined) {
				for (last = src.length - 2; last >= 0 && !closer(src, last); last--);
				lastClose.set(re, last);
			}
			if (last < i + 3) return null;
		}
		re.lastIndex = i;
		return re.exec(src);
	};
	const lastClose = new Map<RegExp, number>();
	/** Notes a span that starts at `i` (its markers `lead` long), and returns the trace for its content. */
	const mark = (type: InlineSpan['type'], all: string, lead: number, body: string) => {
		if (!trace) return undefined;
		const open = trace.at + i;
		trace.spans.push({ type, open, from: open + lead, to: open + lead + body.length, close: open + all.length });
		return { spans: trace.spans, at: open + lead };
	};
	const link = linkReader(src);
	while (i < src.length) {
		const c = src[i];
		let m: string[] | null = null;
		if (c === '\\' && ((m = at(ESCAPE)) || (spans && src[i + 1] === '$'))) {
			mark('escape', src.slice(i, i + 2), 1, src[i + 1]);
			text += src[i + 1];
			i += 2;
			continue;
		}
		if (c === '`' && (m = at(CODE))) {
			flush();
			mark('code', m[0], m[1].length, m[2]);
			out.push({ type: 'code', value: restore(m[2], spans).trim() });
		} else if (c === '[' && (m = link(i))) {
			flush();
			const children = inline(m[1], true, spans, options, mark('link', m[0], 1, m[1]));
			const href = restore(m[2], spans);
			if (isSafeUrl(href, options)) out.push({ type: 'link', href, children });
			else out.push(...children);
		} else if (c === '!' && src[i + 1] === '[' && (m = link(i + 1))) {
			// an image is never loaded: it becomes its alt text, linked when the address is safe
			flush();
			mark('image', `!${m[0]}`, 2, m[1]);
			i++; // the `!`
			// a `]` in it was escaped: so were its other brackets
			const alt = m[1].includes(']') ? m[1].replace(/\\([[\]])/g, '$1') : m[1];
			const label: InlineNode[] = [{ type: 'text', value: restore(alt, spans) || 'image' }];
			const href = restore(m[2], spans);
			if (isSafeUrl(href, options)) out.push({ type: 'link', href, children: label });
			else out.push(...label);
		} else if (c === '~' && (m = at(DEL))) {
			flush();
			out.push({ type: 'del', children: inline(m[1], inLink, spans, options, mark('del', m[0], 2, m[1])) });
		} else if (c === '<' && !inLink && (m = at(spans ? ANGLE_M : ANGLE))) {
			// with math on, the address is checked again (it cannot hold a math span); a bad one stays text
			if (!spans || isSafeUrl(m[1])) {
				flush();
				mark('auto', m[0], 1, m[1]);
				out.push({ type: 'link', href: m[1], children: [{ type: 'text', value: m[1] }] });
			} else m = null;
		} else if (/[hHwW]/.test(c) && !inLink && (i === 0 || /[\s*_~(]/.test(src[i - 1])) && (m = at(spans ? BARE_M : BARE))) {
			const url = trimUrl(m[0]);
			const href = /^www\./i.test(url) ? `https://${url}` : url;
			if (BARE_HOST.test(url) && (!spans || isSafeUrl(href))) {
				flush();
				mark('auto', url, 0, url);
				out.push({ type: 'link', href, children: [{ type: 'text', value: url }] });
				i += url.length;
				continue;
			}
			m = null;
		} else if (c === '*' && (m = at(STRONG_EM))) {
			flush();
			mark('strong', m[0], 2, m[0].slice(2, -2));
			const inner = trace && { spans: trace.spans, at: trace.at + i + 3 };
			trace?.spans.push({ type: 'em', open: inner!.at - 1, from: inner!.at, to: inner!.at + m[1].length, close: inner!.at + m[1].length + 1 });
			out.push({ type: 'strong', children: [{ type: 'em', children: inline(m[1], inLink, spans, options, inner) }] });
		} else if (c === '*' && (m = at(STRONG))) {
			flush();
			out.push({ type: 'strong', children: inline(m[1], inLink, spans, options, mark('strong', m[0], 2, m[1])) });
		} else if (c === '*' && (m = at(EM))) {
			flush();
			out.push({ type: 'em', children: inline(m[1], inLink, spans, options, mark('em', m[0], 1, m[1])) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(STRONG_U))) {
			flush();
			out.push({ type: 'strong', children: inline(m[1], inLink, spans, options, mark('strong', m[0], 2, m[1])) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(EM_U))) {
			flush();
			out.push({ type: 'em', children: inline(m[1], inLink, spans, options, mark('em', m[0], 1, m[1])) });
		} else {
			m = null;
		}
		if (m) i += m[0].length;
		else text += src[i++];
	}
	flush();
	return out;
}

// Each run of characters can be divided only one way among the parts (a lookahead keeps a quantifier from giving characters back to its
// neighbour), so a failing match is linear: the old forms let `\s*`, `#*` and the lazy text, or the fence and its info string, share a
// run, and a 3,000-character line took seconds (CWE-1333). They accept the same lines and capture the same groups.
const FENCE = /^ {0,3}(`{3,}(?!`)|~{3,}(?!~))\s*(?!\s)([^\s`]*)(?![^\s`])[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(?!\s)((?:.*?(?:[^\s#]|#(?!#)))??)(?:\s*#+)?\s*$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TASK = /^\[([ xX])\](?:\s+(.*))?$/;
const DELIM_CELL = /^(:?)-+(:?)$/;

const indentOf = (l: string) => l.length - l.trimStart().length;
/** The start of a display math block: `$$` or `\[` (with `math`), and what closes it. */
const MATH_OPEN = /^ {0,3}(\$\$|\\\[)(.*)$/;
const startsBlock = (l: string) => FENCE.test(l) || HEADING.test(l) || QUOTE.test(l) || HR.test(l) || ITEM.test(l);

/** Lines that end a search for `close`: for each line, the first line at or after it that is blank or holds `close` (`lines.length` when none). */
function stops(lines: string[], close: string): Int32Array {
	const at = new Int32Array(lines.length + 1).fill(lines.length);
	for (let k = lines.length - 1; k >= 0; k--) at[k] = !lines[k].trim() || findClose(lines[k], 0, close) >= 0 ? k : at[k + 1];
	return at;
}

/**
 * A display math block starting at `lines[i]` (which starts with `$$` or `\[`): `$$ x $$` on one line, or `$$` up to a line that ends
 * with `$$`, with no blank line between, and the same with `\[ … \]`. The closer is the first one a backslash does not escape. Null when
 * there is no closer, it is empty, or text follows the closer (`$$a$$ and $$b$$` is a paragraph). `stop` gives the {@link stops} of a
 * closer, computed once per list of lines, so a run of openers without closers stays linear.
 */
function mathBlock(lines: string[], i: number, stop: (close: string) => Int32Array): { tex: string; end: number } | null {
	const [, open, first] = MATH_OPEN.exec(lines[i])!;
	const close = open === '$$' ? '$$' : '\\]';
	let k = i;
	let line = first;
	let j = findClose(first, 0, close);
	if (j < 0) {
		k = stop(close)[i + 1];
		if (k >= lines.length || !lines[k].trim()) return null;
		line = lines[k];
		j = findClose(line, 0, close);
	}
	const tex = [...(k > i ? [first, ...lines.slice(i + 1, k)] : []), line.slice(0, j)].join('\n').trim();
	return tex && !line.slice(j + close.length).trim() ? { tex, end: k + 1 } : null;
}

/** Splits a table row into trimmed cells. The outer pipes are optional and `\|` is a literal pipe; with `math`, a math span is one piece (`$|x|$`). */
function splitRow(line: string, math = false): string[] {
	const row = line.trim();
	const cells: string[] = [];
	let cur = '';
	for (let k = 0; k < row.length; k++) {
		const c = row[k];
		const span = math ? mathSpan(row, k) : null;
		if (span) {
			cur += row.slice(k, span.end);
			k = span.end - 1;
		} else if (c === '\\' && k + 1 < row.length) {
			cur += row[k + 1] === '|' ? '|' : c + row[k + 1];
			k++;
		} else if (c === '|') {
			cells.push(cur);
			cur = '';
		} else cur += c;
	}
	cells.push(cur);
	// a leading pipe leaves an empty first cell; a trailing one leaves an empty last cell
	if (row.startsWith('|')) cells.shift();
	if (row.endsWith('|') && !row.endsWith('\\|')) cells.pop();
	return cells.map((c) => c.trim());
}

/** The column alignments when `line` is a table delimiter row (`| :--- | :---: | ---: |`), otherwise null. */
function delimiter(line: string): TableAlign[] | null {
	if (!line.includes('|') || !/^[\s|:-]+$/.test(line)) return null;
	const align: TableAlign[] = [];
	for (const cell of splitRow(line)) {
		const m = DELIM_CELL.exec(cell);
		if (!m) return null;
		align.push(m[1] && m[2] ? 'center' : m[2] ? 'right' : m[1] ? 'left' : null);
	}
	return align;
}

/** Parses markdown text into block nodes. */
export function parseMarkdown(text: string, options: ParseOptions = {}): BlockNode[] {
	return blocks(text.replace(/\r\n?/g, '\n').split('\n'), options);
}

/** Quotes nest this deep; further `>`s are text, so a line of thousands cannot overflow the stack. */
const MAX_DEPTH = 100;

function blocks(lines: string[], options: ParseOptions, depth = 0): BlockNode[] {
	const math = !!options.math;
	const out: BlockNode[] = [];
	const il = (s: string) => parseInline(s, options);
	/** Whether another block starts at `lines[k]`, which ends a paragraph or a table: a display math block too, with `math`. */
	const cache = new Map<string, Int32Array>();
	const stop = (close: string) => cache.get(close) ?? cache.set(close, stops(lines, close)).get(close)!;
	const block = (k: number) => (math && MATH_OPEN.test(lines[k]) ? mathBlock(lines, k, stop) : null);
	const interrupts = (k: number) => startsBlock(lines[k]) || !!block(k);
	let i = 0;
	while (i < lines.length) {
		const line = lines[i];
		if (!line.trim()) {
			i++;
			continue;
		}

		const fence = FENCE.exec(line);
		if (fence) {
			const [, marker, info] = fence;
			const body: string[] = [];
			i++;
			while (i < lines.length && !(lines[i].trim().startsWith(marker) && /^[`~]+$/.test(lines[i].trim()))) body.push(lines[i++]);
			i++; // the closing fence (an unterminated block runs to the end)
			const lang = info.replace(/[^\w+#.-]/g, '');
			out.push(math && lang.toLowerCase() === 'math' ? { type: 'math', tex: body.join('\n') } : { type: 'code', lang, text: body.join('\n') });
			continue;
		}

		const display = block(i);
		if (display) {
			out.push({ type: 'math', tex: display.tex });
			i = display.end;
			continue;
		}

		const heading = HEADING.exec(line);
		if (heading) {
			out.push({ type: 'heading', level: heading[1].length as 1, children: il(heading[2]) });
			i++;
			continue;
		}

		if (HR.test(line)) {
			out.push({ type: 'hr' });
			i++;
			continue;
		}

		if (depth < MAX_DEPTH && QUOTE.test(line)) {
			const inner: string[] = [];
			while (i < lines.length && QUOTE.test(lines[i])) inner.push(QUOTE.exec(lines[i++])![1]);
			out.push({ type: 'blockquote', children: blocks(inner, options, depth + 1) });
			continue;
		}

		const item = ITEM.exec(line);
		if (item) {
			const base = item[1].length;
			const ordered = /\d/.test(item[2]);
			const raw: { first: string; rest: string[] }[] = [];
			while (i < lines.length) {
				const m = ITEM.exec(lines[i]);
				if (m && m[1].length === base && /\d/.test(m[2]) === ordered) {
					raw.push({ first: m[3], rest: [] });
					i++;
				} else if (lines[i].trim() && indentOf(lines[i]) > base) {
					raw[raw.length - 1].rest.push(lines[i++]); // a nested list or continuation line
				} else break;
			}
			out.push({
				type: 'list',
				ordered,
				start: ordered ? parseInt(item[2], 10) : 1,
				items: raw.map((r) => {
					const task = TASK.exec(r.first);
					const node: ListItemNode = { type: 'listItem', children: il(task ? (task[2] ?? '') : r.first), blocks: r.rest.length ? blocks(dedent(r.rest), options, depth + 1) : [] };
					if (task) node.checked = task[1] !== ' ';
					return node;
				})
			});
			continue;
		}

		// a table is a header row and a delimiter row with as many cells, then rows until a blank line or another block
		const align = line.includes('|') && i + 1 < lines.length ? delimiter(lines[i + 1]) : null;
		const head = align ? splitRow(line, math) : [];
		if (align && head.length === align.length) {
			const rows: InlineNode[][][] = [];
			i += 2;
			while (i < lines.length && lines[i].trim() && !interrupts(i)) {
				const cells = splitRow(lines[i++], math);
				rows.push(align.map((_, k) => il(cells[k] ?? ''))); // pad short rows, drop extra cells
			}
			out.push({ type: 'table', align, head: head.map((c) => il(c)), rows });
			continue;
		}

		// a paragraph runs until a blank line or the start of another block; each line break is kept
		const para: string[] = [line];
		i++;
		while (i < lines.length && lines[i].trim() && !interrupts(i)) para.push(lines[i++]);
		// with `math`, a formula may run over a line break (`$a +` / `b$`): the paragraph is protected as a whole, then read line by line
		const held = math ? protect(para.map((l) => l.trim()).join('\n')) : null;
		const children: InlineNode[] = [];
		(held ? held.src.split('\n') : para).forEach((l, k) => {
			if (k) children.push({ type: 'br' });
			children.push(...inline(l.trim(), false, held && held.spans, options));
		});
		out.push({ type: 'paragraph', children });
	}
	return out;
}

function dedent(lines: string[]): string[] {
	const min = Math.min(...lines.map(indentOf));
	return lines.map((l) => l.slice(min));
}
