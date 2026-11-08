/**
 * A small Markdown parser for chat messages. Pure and dependency-free: it turns text into a typed AST, which the
 * `Markdown` component renders with plain Svelte elements. No HTML string is ever produced, so every piece of text
 * reaches the DOM as a text node and raw HTML in the input is simply shown as text.
 *
 * Link targets must start with `http://`, `https://` or `mailto:`; any other link is kept as its plain label text.
 *
 * Supported: paragraphs, line breaks, headings, thematic breaks, `**bold**`, `*italic*`, `_italic_`, `` `code` ``,
 * fenced code blocks, ordered and unordered lists (nested by indentation), blockquotes, `[text](url)` links and
 * backslash escapes. Anything else is plain text.
 */

export type InlineNode =
	| { type: 'text'; value: string }
	| { type: 'strong'; children: InlineNode[] }
	| { type: 'em'; children: InlineNode[] }
	| { type: 'code'; value: string }
	| { type: 'link'; href: string; children: InlineNode[] }
	| { type: 'br' };

export type ListItemNode = {
	type: 'listItem';
	/** The item's own text. */
	children: InlineNode[];
	/** Nested lists and continuation blocks. */
	blocks: BlockNode[];
};

export type BlockNode =
	| { type: 'paragraph'; children: InlineNode[] }
	| { type: 'heading'; level: 1 | 2 | 3 | 4 | 5 | 6; children: InlineNode[] }
	| { type: 'list'; ordered: boolean; start: number; items: ListItemNode[] }
	| { type: 'code'; lang: string; text: string }
	| { type: 'blockquote'; children: BlockNode[] }
	| { type: 'hr' };

/** An allowed link target: http, https or mailto, with no whitespace or control characters. */
const SAFE_URL = /^(?:https?:\/\/|mailto:)[^\s\u0000-\u001f\u007f]+$/i;
/** True when `url` may be used as a link `href`. */
export const isSafeUrl = (url: string): boolean => SAFE_URL.test(url);

const ESCAPE = /\\([\\`*_[\]()#>+.!-])/y;
const CODE = /(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/y;
const LINK = /\[([^\]\n]*)\]\(\s*([^()\s]*)\s*\)/y;
const STRONG_EM = /\*\*\*(?=[^\s*])([^*]*?[^\s*])\*\*\*/y;
const STRONG = /\*\*(?=\S)([\s\S]*?\S)\*\*/y;
const EM = /\*(?=[^\s*])([^*]*?[^\s*])\*(?!\*)/y;
const STRONG_U = /__(?=\S)([\s\S]*?\S)__(?!\w)/y;
const EM_U = /_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/y;

/** Parses inline markdown. */
export function parseInline(src: string): InlineNode[] {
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
		if (c === '\\' && (m = at(ESCAPE))) {
			text += m[1];
			i += 2;
			continue;
		}
		if (c === '`' && (m = at(CODE))) {
			flush();
			out.push({ type: 'code', value: m[2].trim() });
		} else if (c === '[' && (m = at(LINK))) {
			flush();
			const children = parseInline(m[1]);
			if (isSafeUrl(m[2])) out.push({ type: 'link', href: m[2], children });
			else out.push(...children);
		} else if (c === '*' && (m = at(STRONG_EM))) {
			flush();
			out.push({ type: 'strong', children: [{ type: 'em', children: parseInline(m[1]) }] });
		} else if (c === '*' && (m = at(STRONG))) {
			flush();
			out.push({ type: 'strong', children: parseInline(m[1]) });
		} else if (c === '*' && (m = at(EM))) {
			flush();
			out.push({ type: 'em', children: parseInline(m[1]) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(STRONG_U))) {
			flush();
			out.push({ type: 'strong', children: parseInline(m[1]) });
		} else if (c === '_' && (i === 0 || !/\w/.test(src[i - 1])) && (m = at(EM_U))) {
			flush();
			out.push({ type: 'em', children: parseInline(m[1]) });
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

const indentOf = (l: string) => l.length - l.trimStart().length;
const startsBlock = (l: string) => FENCE.test(l) || HEADING.test(l) || QUOTE.test(l) || HR.test(l) || ITEM.test(l);

/** Parses markdown text into block nodes. */
export function parseMarkdown(text: string): BlockNode[] {
	return blocks(text.replace(/\r\n?/g, '\n').split('\n'));
}

function blocks(lines: string[]): BlockNode[] {
	const out: BlockNode[] = [];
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
			out.push({ type: 'code', lang: info.replace(/[^\w+#.-]/g, ''), text: body.join('\n') });
			continue;
		}

		const heading = HEADING.exec(line);
		if (heading) {
			out.push({ type: 'heading', level: heading[1].length as 1, children: parseInline(heading[2]) });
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
			out.push({ type: 'blockquote', children: blocks(inner) });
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
				items: raw.map((r) => ({ type: 'listItem', children: parseInline(r.first), blocks: r.rest.length ? blocks(dedent(r.rest)) : [] }))
			});
			continue;
		}

		// a paragraph runs until a blank line or the start of another block; each line break is kept
		const para: string[] = [line];
		i++;
		while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) para.push(lines[i++]);
		const children: InlineNode[] = [];
		para.forEach((l, k) => {
			if (k) children.push({ type: 'br' });
			children.push(...parseInline(l.trim()));
		});
		out.push({ type: 'paragraph', children });
	}
	return out;
}

function dedent(lines: string[]): string[] {
	const min = Math.min(...lines.map(indentOf));
	return lines.map((l) => l.slice(min));
}
