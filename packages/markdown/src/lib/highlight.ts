/**
 * A small, dependency-free syntax tokenizer for code blocks. Each language is a short list of sticky regular expressions
 * tried in order at the current position, plus a word table for keywords, constants and types. The result is plain data,
 * `{ type, text }[]` per line, that a component renders as text in `<span>`s: no HTML string is ever built.
 *
 * It highlights by shape, not by parsing, so it is forgiving: an unterminated string or comment runs to the end of its
 * line (or the end of the code for block comments), and an unknown language is returned as plain text.
 */

export type TokenType =
	| 'keyword' | 'string' | 'number' | 'comment' | 'function' | 'type' | 'variable' | 'constant'
	| 'operator' | 'punctuation' | 'tag' | 'attr' | 'regexp' | 'plain';

export type Token = { type: TokenType; text: string };

type State = { inTag: boolean; depth: number };
type Rule = {
	type: TokenType;
	re: RegExp;
	/** Take the type from the grammar's word table (keywords, constants, types) and otherwise from the shape of the word. */
	word?: boolean;
	when?: (s: State, i: number, src: string) => boolean;
	on?: (s: State, text: string) => void;
};
type Grammar = { rules: Rule[]; words: Record<string, TokenType>; ci?: boolean; caps?: boolean };

const words = (type: TokenType, list: string) => Object.fromEntries(list.split(' ').map((w) => [w, type]));
const rule = (type: TokenType, source: string, extra: Partial<Rule> = {}): Rule => ({ type, re: new RegExp(source, 'y'), ...extra });

// shared pieces
const BLOCK = '/\\*[\\s\\S]*?(?:\\*/|$)';
const DQ = '"(?:[^"\\\\\\n]|\\\\.)*"?';
const SQ = "'(?:[^'\\\\\\n]|\\\\.)*'?";
const TPL = '`(?:[^`\\\\]|\\\\[\\s\\S])*`?';
const NUM = '(?:0[xX][\\da-fA-F_]+|\\d[\\d_]*(?:\\.\\d[\\d_]*)?(?:[eE][+-]?\\d+)?)[A-Za-z]*';
const OP = '[+\\-*/%=<>!&|^~?:@]+';
const PUNCT = '[{}()[\\];,.]';
const IDENT = '[A-Za-z_$][\\w$]*';

const comment = (source: string) => rule('comment', source);
const common = [rule('number', NUM), rule('operator', OP), rule('punctuation', PUNCT)];
const ident = rule('plain', IDENT, { word: true });

/** The character before the first non-blank one at or before `i`, to tell a regular expression from a division. */
const prevSignificant = (src: string, i: number) => src.slice(0, i).trimEnd().slice(-1);

const JS_WORDS = {
	...words('keyword', 'as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of package private protected public readonly return set static super switch throw try typeof var void while with yield abstract declare namespace type keyof satisfies'),
	...words('constant', 'true false null undefined NaN Infinity this'),
	...words('type', 'string number boolean any unknown never object symbol bigint void Array Promise Record Map Set')
};
const js: Grammar = {
	rules: [
		comment('//[^\\n]*'), comment(BLOCK), rule('string', DQ), rule('string', SQ), rule('string', TPL),
		rule('regexp', '/(?![*/])(?:[^/\\\\\\n[]|\\\\.|\\[(?:[^\\]\\\\\\n]|\\\\.)*\\])+/[dgimsuvy]*', { when: (_s, i, src) => src[i] === '/' && !/[\w$)\]]/.test(prevSignificant(src, i)) }),
		ident, ...common
	],
	words: JS_WORDS,
	caps: true
};
const jsx: Grammar = {
	...js,
	rules: [
		...js.rules.slice(0, 2),
		rule('tag', '</?[A-Za-z][\\w.]*', { when: (_s, i, src) => src[i] === '<' && !/[\w$)\]]/.test(prevSignificant(src, i)) }),
		rule('tag', '/>'),
		...js.rules.slice(2)
	]
};

const json: Grammar = {
	rules: [
		comment('//[^\\n]*'), comment(BLOCK),
		rule('attr', '"(?:[^"\\\\\\n]|\\\\.)*"(?=\\s*:)'), rule('string', DQ),
		ident, rule('number', '-?' + NUM), rule('punctuation', '[{}[\\]:,]')
	],
	words: words('constant', 'true false null')
};

const python: Grammar = {
	rules: [
		comment('#[^\\n]*'),
		rule('string', '(?:[rRbBfFuU]{1,2})?(?:"""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)|' + DQ + '|' + SQ + ')'),
		rule('function', '@[\\w.]+'), ident, ...common
	],
	words: {
		...words('keyword', 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case'),
		...words('constant', 'True False None self cls'),
		...words('type', 'int str float bool list dict set tuple bytes object type')
	},
	caps: true
};

const SQL_KEYWORDS = 'select from where and or not in is null like between join inner left right full outer cross on as group by order having limit offset union all distinct insert into values update set delete create alter drop table index view database primary key foreign references default unique check constraint case when then else end exists with returning asc desc begin commit rollback';
const sql: Grammar = {
	rules: [comment('--[^\\n]*'), comment(BLOCK), rule('string', SQ), rule('variable', '"(?:[^"\\\\\\n]|\\\\.)*"?|`[^`\\n]*`?'), ident, ...common],
	words: { ...words('keyword', SQL_KEYWORDS), ...words('constant', 'true false null'), ...words('type', 'int integer bigint smallint serial text varchar char boolean bool date time timestamp numeric decimal float real json jsonb uuid') },
	ci: true
};

const bash: Grammar = {
	rules: [
		rule('comment', '#[^\\n]*', { when: (_s, i, src) => i === 0 || /\s|[;|&(]/.test(src[i - 1]) }),
		rule('string', DQ), rule('string', "'[^']*'?"),
		rule('variable', '\\$(?:\\{[^}\\n]*\\}?|[A-Za-z_]\\w*|[0-9@*#?$!-])'),
		rule('attr', '--?[A-Za-z][\\w-]*(?:=)?', { when: (_s, i, src) => i === 0 || /\s/.test(src[i - 1]) }),
		ident, rule('number', '\\d+'), rule('operator', '[|&<>=!;]+|\\$\\(|`'), rule('punctuation', '[{}()[\\],]')
	],
	words: {
		...words('keyword', 'if then elif else fi for while until do done case esac in function select time return exit break continue local export readonly declare unset source alias'),
		...words('function', 'echo cd ls cat grep sed awk git npm npx node curl sudo mkdir rm cp mv chmod printf test read eval exec set trap')
	}
};

const markup = (svelte: boolean): Grammar => ({
	rules: [
		comment('<!--[\\s\\S]*?(?:-->|$)'),
		rule('tag', '</?[A-Za-z][\\w:.-]*', { on: (s) => { s.inTag = true; } }),
		rule('tag', '/?>', { when: (s) => s.inTag, on: (s) => { s.inTag = false; } }),
		rule('string', DQ, { when: (s) => s.inTag }), rule('string', SQ, { when: (s) => s.inTag }),
		rule('attr', '[A-Za-z_:@][\\w:.@-]*', { when: (s) => s.inTag }),
		rule('operator', '=', { when: (s) => s.inTag }),
		rule('constant', '&#?\\w+;'),
		...(svelte ? [rule('keyword', '\\{[#:/@](?:if|else|each|await|then|catch|key|snippet|render|html|const|debug)\\b'), rule('punctuation', '[{}]')] : [])
	],
	words: {}
});

const css: Grammar = {
	rules: [
		comment(BLOCK), rule('string', DQ), rule('string', SQ),
		rule('keyword', '@[\\w-]+'),
		rule('number', '#[\\da-fA-F]{3,8}\\b', { when: (s) => s.depth > 0 }),
		rule('variable', '--[\\w-]+'),
		rule('attr', '[A-Za-z-]+(?=\\s*:)', { when: (s) => s.depth > 0 }),
		rule('type', '[.#][\\w-]+(?=[^;{}]*\\{)'),
		rule('number', NUM + '%?'),
		rule('function', '[A-Za-z-]+(?=\\()'),
		rule('punctuation', '[{]', { on: (s) => { s.depth++; } }),
		rule('punctuation', '[}]', { on: (s) => { s.depth = Math.max(0, s.depth - 1); } }),
		rule('punctuation', '[();,:[\\]]'), rule('operator', '[>+~*=!]+')
	],
	words: {}
};

const yaml: Grammar = {
	rules: [
		comment('#[^\\n]*'), rule('string', DQ), rule('string', SQ),
		rule('attr', '[\\w.-]+(?=[ \\t]*:(?:\\s|$))'),
		rule('variable', '[&*][\\w-]+'),
		rule('punctuation', '---|\\.\\.\\.|[-:,[\\]{}|>?]'),
		ident, rule('number', '-?\\d[\\d_]*(?:\\.\\d+)?')
	],
	words: words('constant', 'true false null yes no on off True False Null')
};

const go: Grammar = {
	rules: [comment('//[^\\n]*'), comment(BLOCK), rule('string', DQ), rule('string', SQ), rule('string', '`[^`]*`?'), ident, ...common],
	words: {
		...words('keyword', 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var'),
		...words('constant', 'true false nil iota'),
		...words('type', 'int int8 int16 int32 int64 uint uint8 uint16 uint32 uint64 uintptr float32 float64 complex64 complex128 string bool byte rune error any')
	},
	caps: true
};

const rust: Grammar = {
	rules: [
		comment('//[^\\n]*'), comment(BLOCK), rule('string', DQ), rule('string', "'(?:[^'\\\\\\n]|\\\\.)'"),
		rule('variable', "'[A-Za-z_]\\w*"), rule('function', '[A-Za-z_]\\w*!(?=[(\\[{])'), ident, ...common
	],
	words: {
		...words('keyword', 'as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return static struct super trait type unsafe use where while'),
		...words('constant', 'true false None Some Ok Err self Self'),
		...words('type', 'i8 i16 i32 i64 i128 isize u8 u16 u32 u64 u128 usize f32 f64 bool char str String Vec Option Result Box')
	},
	caps: true
};

const ALIASES: Record<string, string> = {
	js: 'js', javascript: 'js', mjs: 'js', cjs: 'js', ts: 'js', typescript: 'js', mts: 'js', cts: 'js',
	jsx: 'jsx', tsx: 'jsx',
	json: 'json', jsonc: 'json', json5: 'json',
	py: 'python', python: 'python', python3: 'python',
	sql: 'sql', postgres: 'sql', postgresql: 'sql', mysql: 'sql', sqlite: 'sql',
	bash: 'bash', sh: 'bash', shell: 'bash', zsh: 'bash', console: 'bash',
	html: 'html', htm: 'html', xml: 'html', svg: 'html', svelte: 'svelte', vue: 'svelte',
	css: 'css',
	yaml: 'yaml', yml: 'yaml',
	diff: 'diff', patch: 'diff',
	go: 'go', golang: 'go',
	rust: 'rust', rs: 'rust'
};

const GRAMMARS: Record<string, Grammar> = { js, jsx, json, python, sql, bash, html: markup(false), svelte: markup(true), css, yaml, go, rust };

/** The canonical language name for a fence label (`ts`, `TypeScript`, `yml`, ...), or `undefined` when it is not highlighted. */
export function resolveLanguage(lang: string | undefined): string | undefined {
	return ALIASES[(lang ?? '').trim().toLowerCase()];
}

/** The language names that are highlighted. */
export const languages: string[] = [...new Set(Object.values(ALIASES))];

function classify(g: Grammar, word: string, after: string): TokenType {
	const known = g.words[g.ci ? word.toLowerCase() : word];
	if (known) return known;
	if (after === '(') return 'function';
	return g.caps && /^[A-Z]/.test(word) ? 'type' : 'plain';
}

function scan(src: string, g: Grammar): Token[] {
	const out: Token[] = [];
	const s: State = { inTag: false, depth: 0 };
	const add = (type: TokenType, text: string) => {
		const last = out[out.length - 1];
		if (last?.type === type) last.text += text;
		else out.push({ type, text });
	};
	let i = 0;
	outer: while (i < src.length) {
		for (const r of g.rules) {
			if (r.when && !r.when(s, i, src)) continue;
			r.re.lastIndex = i;
			const m = r.re.exec(src);
			if (!m) continue;
			r.on?.(s, m[0]);
			add(r.word ? classify(g, m[0], src[i + m[0].length]) : r.type, m[0]);
			i += m[0].length;
			continue outer;
		}
		add('plain', src[i++]);
	}
	return out;
}

/** Diffs are highlighted per line: additions, removals, hunk headers and file headers. */
function diff(src: string): Token[][] {
	return src.split('\n').map((line) => {
		const type: TokenType = /^(\+\+\+|---|diff |index )/.test(line) ? 'comment' : line.startsWith('+') ? 'string' : line.startsWith('-') ? 'tag' : line.startsWith('@@') ? 'function' : 'plain';
		return line ? [{ type, text: line }] : [];
	});
}

/**
 * Tokenizes `code` for `lang` (any alias, see `resolveLanguage`), one array of tokens per line. Joining every token's text with
 * the line breaks gives back the code exactly. An unknown or missing language yields `plain` tokens.
 */
export function highlight(code: string, lang?: string): Token[][] {
	const name = resolveLanguage(lang);
	if (name === 'diff') return diff(code);
	const tokens: Token[] = name ? scan(code, GRAMMARS[name]) : [{ type: 'plain', text: code }];
	const lines: Token[][] = [[]];
	for (const t of tokens)
		t.text.split('\n').forEach((part, k) => {
			if (k) lines.push([]);
			if (part) lines[lines.length - 1].push({ type: t.type, text: part });
		});
	return lines;
}
