/**
 * A small Markdown parser for chat messages. Pure and dependency-free: it turns text into a typed AST, which the
 * `Markdown` component renders with plain Svelte elements. No HTML string is ever produced, so every piece of text
 * reaches the DOM as a text node and raw HTML in the input is simply shown as text.
 *
 * Link targets must start with `http://`, `https://` or `mailto:`; any other link is kept as its plain label text.
 *
 * Supported: paragraphs, line breaks, headings, thematic breaks, `**bold**`, `*italic*`, `_italic_`, `~~strike~~`,
 * `` `code` ``, fenced code blocks, ordered and unordered lists (nested by indentation, with `[ ]`/`[x]` task items),
 * blockquotes, GFM tables, `[text](url)` links, bare `https://`, `http://` and `www.` autolinks, `<https://...>`
 * autolinks, `![alt](url)` images (shown as the alt text and a link, never loaded) and backslash escapes.
 * Anything else is plain text.
 *
 * With `{ math: true }` (#376) also TeX math: `$…$` inline, `$$…$$` display (inline, or as a block of its own that may span lines),
 * ````math` fences, and `\$` for a literal dollar. Pandoc's rules keep prices plain text: an opening `$` is followed by a non-space,
 * a closing `$` follows a non-space and is not followed by a digit, so "$5 and $10" is not math. Off by default: without it nothing changes.
 */

/** Options of `parseMarkdown` and `parseInline`. */
export type ParseOptions = {
	/** Parse TeX math into `math` nodes: `$…$`, `$$…$$`, ````math` fences and the `\$` escape. Off by default. */
	math?: boolean;
};

export type InlineNode =
	| { type: 'text'; value: string }
	| { type: 'strong'; children: InlineNode[] }
	| { type: 'em'; children: InlineNode[] }
	| { type: 'del'; children: InlineNode[] }
	| { type: 'code'; value: string }
	| { type: 'link'; href: string; children: InlineNode[] }
	/** TeX math (only with `{ math: true }`): `$…$` (`display` false) or `$$…$$` (`display` true) within a line. */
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
	/** Display math (only with `{ math: true }`): a `$$…$$` block or a ````math` fence. */
	| { type: 'math'; tex: string };

/** An allowed link target: http, https or mailto, with no whitespace or control characters. */
const SAFE_URL = /^(?:https?:\/\/|mailto:)[^\s\u0000-\u001f\u007f]+$/i;
/** True when `url` may be used as a link `href`. */
export const isSafeUrl = (url: string): boolean => SAFE_URL.test(url);

const ESCAPE = /\\([\\`*_[\]()#>+.!~|<-])/y;
const CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/y;
const LINK = /\[([^\]\n]*)\]\(\s*([^()\s]*)\s*\)/y;
const IMAGE = /!\[([^\]\n]*)\]\(\s*([^()\s]*)\s*\)/y;
const STRONG_EM = /\*\*\*(?=[^\s*])([^*]*?[^\s*])\*\*\*/y;
const STRONG = /\*\*(?=\S)([\s\S]*?\S)\*\*/y;
const EM = /\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/y;
const DEL = /~~(?=[^\s~])([\s\S]*?[^\s~])~~(?!~)/y;
const STRONG_U = /__(?=\S)([\s\S]*?\S)__(?!\w)/y;
const EM_U = /_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/y;
const ANGLE = /<((?:https?:\/\/|mailto:)[^\s<>]+)>/iy;
const BARE = /(?:https?:\/\/|www\.)[^\s<]+/iy;
const BARE_HOST = /^(?:https?:\/\/|www\.)[\p{L}\p{N}]/iu;
const OPENER: Record<string, string> = { ')': '(', ']': '[', '}': '{' };

/** Applies the GFM rules for where a bare URL ends: trailing punctuation, unbalanced closers and `&entity;` are not part of it. */
function trimUrl(url: string): string {
	let prev: string;
	do {
		prev = url;
		url = url.replace(/[?!.,:*_~'"]+$/, '');
		const last = url[url.length - 1];
		const open = OPENER[last];
		if (open) {
			if (url.split(last).length > url.split(open).length) url = url.slice(0, -1);
		} else url = url.replace(/&[a-z0-9]+;$/i, '');
	} while (url !== prev);
	return url;
}

/** Parses inline markdown. */
export function parseInline(src: string, options: ParseOptions = {}): InlineNode[] {
	return inline(src, false, !!options.math);
}

/** `$…$` or `$$…$$` starting at `src[i]` (a `$`): its TeX and where it ends, or null when it is not math. A backslash escapes the next character. */
function dollars(src: string, i: number): { tex: string; display: boolean; end: number } | null {
	const display = src[i + 1] === '$';
	const from = i + (display ? 2 : 1);
	// an opening `$` is followed by a non-space ("$ 5" is not math)
	if (!display && !/\S/.test(src[from] ?? ' ')) return null;
	for (let j = from; j < src.length; j++) {
		if (src[j] === '\\') j++;
		else if (src[j] === '$' && display) {
			if (src[j + 1] !== '$') continue;
			const tex = src.slice(from, j).trim();
			return tex ? { tex, display, end: j + 2 } : null;
		} else if (src[j] === '$') {
			// the first closing `$` decides: it follows a non-space and is not followed by a digit ("$5 and $10" is not math)
			return /\s/.test(src[j - 1]) || /\d/.test(src[j + 1] ?? '') ? null : { tex: src.slice(from, j), display, end: j + 1 };
		}
	}
	return null;
}

/** `inLink` is set inside link text, where a nested link would be invalid; `math` turns on `$…$` and the `\$` escape. */
function inline(src: string, inLink: boolean, math: boolean): InlineNode[] {
	const out: InlineNode[] = [];
	let text = '';
	let i = 0;
	const flush = () => {
		if (text) out.push({ type: 'text', value: text });
		text = '';
	};
	const at = (re: RegExp) => {
		re.lastIndex = i;
		return re.exec(src);
	};
	while (i < src.length) {
		const c = src[i];
		let m: RegExpExecArray | null = null;
		if (c === '\\' && ((m = at(ESCAPE)) || (math && src[i + 1] === '$'))) {
			text += src[i + 1];
			i += 2;
			continue;
		}
		const tex = c === '$' && math ? dollars(src, i) : null;
		if (tex) {
			flush();
			out.push({ type: 'math', tex: tex.tex, display: tex.display });
			i = tex.end;
			continue;
		}
		if (c === '`' && (m = at(CODE))) {
			flush();
			out.push({ type: 'code', value: m[2].trim() });
		} else if (c === '[' && (m = at(LINK))) {
			flush();
			const children = inline(m[1], true, math);
			if (isSafeUrl(m[2])) out.push({ type: 'link', href: m[2], children });
			else out.push(...children);
		} else if (c === '!' && src[i + 1] === '[' && (m = at(IMAGE))) {
			// an image is never loaded: it becomes its alt text, linked when the address is safe
			flush();
			const label: InlineNode[] = [{ type: 'text', value: m[1] || 'image' }];
			if (isSafeUrl(m[2])) out.push({ type: 'link', href: m[2], children: label });
			else out.push(...label);
		} else if (c === '~' && (m = at(DEL))) {
			flush();
			out.push({ type: 'del', children: inline(m[1], inLink, math) });
		} else if (c === '<' && !inLink && (m = at(ANGLE))) {
			flush();
			out.push({ type: 'link', href: m[1], children: [{ type: 'text', value: m[1] }] });
		} else if (/[hHwW]/.test(c) && !inLink && (i === 0 || /[\s*_~(]/.test(src[i - 1])) && (m = at(BARE))) {
			const url = trimUrl(m[0]);
			if (BARE_HOST.test(url)) {
				flush();
				out.push({ type: 'link', href: /^www\./i.test(url) ? `https://${url}` : url, children: [{ type: 'text', value: url }] });
				i += url.length;
				continue;
			}
			m = null;
		} else if (c === '*' && (m = at(STRONG_EM))) {
			flush();
			out.push({ type: 'strong', children: [{ type: 'em', children: inline(m[1], inLink, math) }] });
		} else if (c === '*' && (m = at(STRONG))) {
			flush();
			out.push({ type: 'strong', children: inline(m[1], inLink, math) });
		} else if (c === '*' && (m = at(EM))) {
			flush();
			out.push({ type: 'em', children: inline(m[1], inLink, math) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(STRONG_U))) {
			flush();
			out.push({ type: 'strong', children: inline(m[1], inLink, math) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(EM_U))) {
			flush();
			out.push({ type: 'em', children: inline(m[1], inLink, math) });
		} else {
			m = null;
		}
		if (m) i += m[0].length;
		else text += src[i++];
	}
	flush();
	return out;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const HR = /^ {0,3}([-*_])(?: *\1){2,} *$/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TASK = /^\[([ xX])\](?:\s+(.*))?$/;
const DELIM_CELL = /^(:?)-+(:?)$/;

const indentOf = (l: string) => l.length - l.trimStart().length;
const MATH_OPEN = /^ {0,3}\$\$(.*)$/;
const MATH_CLOSE = /^(.*?)\$\$\s*$/;
const startsBlock = (l: string) => FENCE.test(l) || HEADING.test(l) || QUOTE.test(l) || HR.test(l) || ITEM.test(l);

/**
 * A display math block starting at `lines[i]` (which starts with `$$`): `$$ x $$` on one line, or `$$` up to a line that ends with `$$`,
 * with no blank line between. Null when there is no closing `$$`, it is empty, or the line holds more than one formula (`$$a$$ and $$b$$`
 * is a paragraph).
 */
function mathBlock(lines: string[], i: number): { tex: string; end: number } | null {
	const first = MATH_OPEN.exec(lines[i])![1];
	const body: string[] = [];
	for (let k = i, line = first; k < lines.length && (k === i || lines[k].trim()); line = lines[++k] ?? '') {
		const close = MATH_CLOSE.exec(line);
		if (!close) {
			if (line.includes('$$')) return null; // `$$a$$ text`: inline math in a paragraph
			body.push(line);
			continue;
		}
		const tex = [...body, close[1]].join('\n').trim();
		return tex && !close[1].includes('$$') ? { tex, end: k + 1 } : null;
	}
	return null;
}

/** Splits a table row into trimmed cells. The outer pipes are optional and `\|` is a literal pipe. */
function splitRow(line: string): string[] {
	const row = line.trim();
	const cells: string[] = [];
	let cur = '';
	for (let k = 0; k < row.length; k++) {
		const c = row[k];
		if (c === '\\' && k + 1 < row.length) {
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
	return blocks(text.replace(/\r\n?/g, '\n').split('\n'), !!options.math);
}

function blocks(lines: string[], math: boolean): BlockNode[] {
	const out: BlockNode[] = [];
	const il = (s: string) => inline(s, false, math);
	/** Whether another block starts at `lines[k]`, which ends a paragraph or a table: a display math block too, with `math`. */
	const interrupts = (k: number) => startsBlock(lines[k]) || (math && MATH_OPEN.test(lines[k]) && !!mathBlock(lines, k));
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

		const display = math && MATH_OPEN.test(line) && mathBlock(lines, i);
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

		if (QUOTE.test(line)) {
			const inner: string[] = [];
			while (i < lines.length && QUOTE.test(lines[i])) inner.push(QUOTE.exec(lines[i++])![1]);
			out.push({ type: 'blockquote', children: blocks(inner, math) });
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
					const node: ListItemNode = { type: 'listItem', children: il(task ? (task[2] ?? '') : r.first), blocks: r.rest.length ? blocks(dedent(r.rest), math) : [] };
					if (task) node.checked = task[1] !== ' ';
					return node;
				})
			});
			continue;
		}

		// a table is a header row and a delimiter row with as many cells, then rows until a blank line or another block
		const align = line.includes('|') && i + 1 < lines.length ? delimiter(lines[i + 1]) : null;
		const head = align ? splitRow(line) : [];
		if (align && head.length === align.length) {
			const rows: InlineNode[][][] = [];
			i += 2;
			while (i < lines.length && lines[i].trim() && !interrupts(i)) {
				const cells = splitRow(lines[i++]);
				rows.push(align.map((_, k) => il(cells[k] ?? ''))); // pad short rows, drop extra cells
			}
			out.push({ type: 'table', align, head: head.map((c) => il(c)), rows });
			continue;
		}

		// a paragraph runs until a blank line or the start of another block; each line break is kept
		const para: string[] = [line];
		i++;
		while (i < lines.length && lines[i].trim() && !interrupts(i)) para.push(lines[i++]);
		const children: InlineNode[] = [];
		para.forEach((l, k) => {
			if (k) children.push({ type: 'br' });
			children.push(...il(l.trim()));
		});
		out.push({ type: 'paragraph', children });
	}
	return out;
}

function dedent(lines: string[]): string[] {
	const min = Math.min(...lines.map(indentOf));
	return lines.map((l) => l.slice(min));
}
