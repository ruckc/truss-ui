import { test, expect } from './fixtures';

type Tok = { type: string; text: string };
const hl = (h: any, code: string, lang?: string): Promise<Tok[][]> => h.lib('highlight.highlight', code, lang);
const flat = (lines: Tok[][]) => lines.flat();
const find = (lines: Tok[][], type: string, text: string) => flat(lines).some((t) => t.type === type && t.text === text);
const typesOf = (lines: Tok[][], text: string) => flat(lines).filter((t) => t.text === text).map((t) => t.type);
/** What the highlighter must preserve: the code itself, line for line. */
const rebuild = (lines: Tok[][]) => lines.map((l) => l.map((t) => t.text).join('')).join('\n');

test.describe('highlighter · languages and aliases', () => {
	test('aliases resolve to a grammar, unknown names do not', async ({ h }) => {
		const r = (l?: string) => h.lib('highlight.resolveLanguage', l);
		for (const [alias, name] of [['ts', 'js'], ['TypeScript', 'js'], ['javascript', 'js'], ['tsx', 'jsx'], ['py', 'python'], ['Python', 'python'], ['sh', 'bash'], ['shell', 'bash'], ['zsh', 'bash'], ['yml', 'yaml'], ['xml', 'html'], ['svelte', 'svelte'], ['rs', 'rust'], ['golang', 'go'], ['patch', 'diff'], [' json ', 'json']])
			expect(await r(alias), alias).toBe(name);
		for (const none of ['', 'cobol', 'text', 'plain', undefined]) expect(await r(none as any), String(none)).toBeUndefined();
		expect((await h.page.evaluate(() => (window as any).__h.lib.highlight.languages as string[])).sort()).toEqual(['bash', 'css', 'diff', 'go', 'html', 'js', 'json', 'jsx', 'python', 'rust', 'sql', 'svelte', 'yaml']);
	});

	test('an unknown or missing language is one plain token per line', async ({ h }) => {
		expect(await hl(h, 'const a = 1;\nb', 'cobol')).toEqual([[{ type: 'plain', text: 'const a = 1;' }], [{ type: 'plain', text: 'b' }]]);
		expect(await hl(h, 'x')).toEqual([[{ type: 'plain', text: 'x' }]]);
		expect(await hl(h, '', 'ts')).toEqual([[]]);
		expect(await hl(h, 'a\n\nb', 'nope')).toEqual([[{ type: 'plain', text: 'a' }], [], [{ type: 'plain', text: 'b' }]]);
	});

	test('the code is preserved exactly for every language, however odd', async ({ h }) => {
		const corpus = ['', 'x', '\n\n', 'if (a) {\n  return `x${y}`; // c\n}', '"unterminated\nnext', '/* open\ncomment', "'a\\'b' \"c\\\"d\" `e\\`f`", '<div a="1" b=\'2\' {x}>&amp;</div><!-- c -->', 'a { color: #fff; b: c(1) }', '--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y\n z', '$((1+2)) ${X:-y} $1 `echo`', '\u{1F600} é\t\r', 'a\\\nb'];
		const langs: string[] = await h.page.evaluate(() => (window as any).__h.lib.highlight.languages);
		for (const lang of langs) for (const code of corpus) expect(rebuild(await hl(h, code, lang)), `${lang}: ${JSON.stringify(code)}`).toBe(code);
	});
});

test.describe('highlighter · javascript and typescript', () => {
	test('keywords, constants, types, functions, numbers and operators', async ({ h }) => {
		const l = await hl(h, 'const total: number = add(1, 0x1F) + 2.5e3;\nclass Foo extends Bar { async run() { return this.x === null; } }', 'ts');
		expect(find(l, 'keyword', 'const')).toBe(true);
		expect(find(l, 'type', 'number')).toBe(true);
		expect(find(l, 'function', 'add')).toBe(true);
		expect(find(l, 'number', '1')).toBe(true);
		expect(find(l, 'number', '0x1F')).toBe(true);
		expect(find(l, 'number', '2.5e3')).toBe(true);
		expect(find(l, 'keyword', 'class')).toBe(true);
		expect(find(l, 'type', 'Foo')).toBe(true);
		expect(find(l, 'keyword', 'extends')).toBe(true);
		expect(find(l, 'keyword', 'async')).toBe(true);
		expect(find(l, 'function', 'run')).toBe(true);
		expect(find(l, 'constant', 'this')).toBe(true);
		expect(find(l, 'constant', 'null')).toBe(true);
		expect(find(l, 'operator', '===')).toBe(true);
		expect(find(l, 'operator', ':')).toBe(true);
		expect(find(l, 'punctuation', '{')).toBe(true);
	});

	test('strings: quotes, escapes, template literals', async ({ h }) => {
		const l = await hl(h, `const a = "he said \\"hi\\"", b = 'it\\'s', c = \`x \\\` \${y}\`;`, 'js');
		expect(find(l, 'string', '"he said \\"hi\\""')).toBe(true);
		expect(find(l, 'string', "'it\\'s'")).toBe(true);
		expect(find(l, 'string', '`x \\` ${y}`')).toBe(true);
		expect(typesOf(l, 'const')).toEqual(['keyword']);
	});

	test('comments: line and block, and keywords inside them stay comments', async ({ h }) => {
		const l = await hl(h, '// if else\nlet a; /* const\nx */ let b;', 'ts');
		expect(find(l, 'comment', '// if else')).toBe(true);
		expect(l[1].filter((t) => t.type === 'comment').map((t) => t.text)).toEqual(['/* const']);
		expect(find([l[2]], 'comment', 'x */')).toBe(true);
		expect(typesOf(l, 'if')).toEqual([]);
	});

	test('unterminated strings stop at the end of the line, unterminated comments at the end of the code', async ({ h }) => {
		const s = await hl(h, 'a = "open\nb = 1', 'js');
		expect(find(s, 'string', '"open')).toBe(true);
		expect(find(s, 'number', '1')).toBe(true);
		const c = await hl(h, 'x /* never\nclosed\n let', 'js');
		expect(c[1]).toEqual([{ type: 'comment', text: 'closed' }]);
		expect(c[2]).toEqual([{ type: 'comment', text: ' let' }]);
		const t = await hl(h, 'a = `open\nstill template', 'js');
		expect(t[1]).toEqual([{ type: 'string', text: 'still template' }]);
	});

	test('a template literal spanning lines is split per line', async ({ h }) => {
		const l = await hl(h, 'x = `a\nb`;', 'js');
		expect(l).toHaveLength(2);
		expect(l[1][0]).toEqual({ type: 'string', text: 'b`' });
	});

	test('regular expressions versus division', async ({ h }) => {
		expect(find(await hl(h, 'const r = /ab+c[/]\\/d/gi.test(s);', 'js'), 'regexp', '/ab+c[/]\\/d/gi')).toBe(true);
		expect(find(await hl(h, 'if (x) /re/.test(y)', 'js'), 'regexp', '/re/')).toBe(false); // `)` before: a division as far as we can tell
		const div = await hl(h, 'const q = a / b / c;', 'js');
		expect(flat(div).some((t) => t.type === 'regexp')).toBe(false);
		expect(find(await hl(h, '/start/.test(x)', 'js'), 'regexp', '/start/')).toBe(true);
		expect(flat(await hl(h, 'x = 8 / 2 // half', 'js')).some((t) => t.type === 'regexp')).toBe(false);
		expect(flat(await hl(h, 'a = /*c*/ 1', 'js')).some((t) => t.type === 'regexp')).toBe(false);
	});

	test('jsx tags', async ({ h }) => {
		const l = await hl(h, 'const el = <Button kind="a" />;\nconst z = a < b;\nreturn (<div><i/></div>);', 'tsx');
		expect(find(l, 'tag', '<Button')).toBe(true);
		expect(find(l, 'tag', '/>')).toBe(true);
		expect(find(l, 'tag', '<div')).toBe(true);
		expect(find(l, 'tag', '</div>')).toBe(false);
		expect(flat(l).some((t) => t.type === 'tag' && t.text.includes('</div'))).toBe(true);
		expect(find([l[1]], 'tag', '<')).toBe(false);
		expect(find(await hl(h, 'const a: Array<string> = [];', 'tsx'), 'tag', '<string')).toBe(false);
	});
});

test.describe('highlighter · other languages', () => {
	test('json: keys, strings, numbers, constants', async ({ h }) => {
		const l = await hl(h, '{\n  "name": "truss", "n": -1.5e2, "ok": true, "x": null, // c\n  "a": ["b\\"c"]\n}', 'json');
		expect(find(l, 'attr', '"name"')).toBe(true);
		expect(find(l, 'string', '"truss"')).toBe(true);
		expect(find(l, 'number', '-1.5e2')).toBe(true);
		expect(find(l, 'constant', 'true')).toBe(true);
		expect(find(l, 'constant', 'null')).toBe(true);
		expect(find(l, 'comment', '// c')).toBe(true);
		expect(find(l, 'string', '"b\\"c"')).toBe(true);
		expect(find(l, 'attr', '"truss"')).toBe(false);
	});

	test('python: keywords, strings, triple quotes, decorators, comments', async ({ h }) => {
		const l = await hl(h, '@app.route("/")\ndef main(self, n=1):  # entry\n    """doc\n    string"""\n    s = f"x{n}" + r\'raw\'\n    return None if n else True', 'py');
		expect(find(l, 'function', '@app.route')).toBe(true);
		expect(find(l, 'keyword', 'def')).toBe(true);
		expect(find(l, 'function', 'main')).toBe(true);
		expect(find(l, 'constant', 'self')).toBe(true);
		expect(find(l, 'comment', '# entry')).toBe(true);
		expect(find(l, 'string', '"""doc')).toBe(true);
		expect(l[3].some((t) => t.type === 'string' && t.text.endsWith('string"""'))).toBe(true);
		expect(find(l, 'string', 'f"x{n}"')).toBe(true);
		expect(find(l, 'string', "r'raw'")).toBe(true);
		expect(find(l, 'constant', 'None')).toBe(true);
		expect(find(l, 'keyword', 'return')).toBe(true);
		expect((await hl(h, 'x = """never closed\nstill', 'python'))[1]).toEqual([{ type: 'string', text: 'still' }]);
	});

	test('sql: case-insensitive keywords, strings, comments, functions and types', async ({ h }) => {
		const l = await hl(h, "SELECT count(*), name FROM users u -- who\nWHERE age >= 18 AND city = 'it''s' /* x */\nCreate table t (id INT, n varchar(10));", 'sql');
		expect(find(l, 'keyword', 'SELECT')).toBe(true);
		expect(find(l, 'function', 'count')).toBe(true);
		expect(find(l, 'keyword', 'FROM')).toBe(true);
		expect(find(l, 'comment', '-- who')).toBe(true);
		expect(find(l, 'keyword', 'AND')).toBe(true);
		expect(find(l, 'number', '18')).toBe(true);
		expect(find(l, 'string', "'it''s'")).toBe(true);
		expect(find(l, 'comment', '/* x */')).toBe(true);
		expect(find(l, 'keyword', 'Create')).toBe(true);
		expect(find(l, 'type', 'INT')).toBe(true);
		expect(find(l, 'type', 'varchar')).toBe(true); // the word table wins over the call shape
	});

	test('bash: comments only where a comment can start, variables, flags, strings, keywords', async ({ h }) => {
		const l = await hl(h, '#!/bin/sh\nfor f in *.txt; do # loop\n  echo "$HOME/${f}" --flag=1 -v | grep \'x\' # tail\ndone\nurl=a#b\nx=$(date) $1 $@', 'bash');
		expect(find(l, 'comment', '#!/bin/sh')).toBe(true);
		expect(find(l, 'keyword', 'for')).toBe(true);
		expect(find(l, 'keyword', 'do')).toBe(true);
		expect(find(l, 'comment', '# loop')).toBe(true);
		expect(find(l, 'function', 'echo')).toBe(true);
		expect(find(l, 'string', '"$HOME/${f}"')).toBe(true);
		expect(find(l, 'attr', '--flag=')).toBe(true);
		expect(find(l, 'attr', '-v')).toBe(true);
		expect(find(l, 'function', 'grep')).toBe(true);
		expect(find(l, 'string', "'x'")).toBe(true);
		expect(find(l, 'comment', '# tail')).toBe(true);
		expect(flat([l[4]]).some((t) => t.type === 'comment')).toBe(false);
		expect(find(l, 'variable', '$1')).toBe(true);
		expect(find(l, 'variable', '$@')).toBe(true);
		expect(find(l, 'variable', '${f}')).toBe(false);
	});

	test('html and xml: tags, attributes, strings, comments, entities', async ({ h }) => {
		const l = await hl(h, '<!-- note -->\n<a href="/x" data-id=\'1\' disabled>1 &amp; 2 < 3</a>\n<br/>', 'html');
		expect(find(l, 'comment', '<!-- note -->')).toBe(true);
		expect(find(l, 'tag', '<a')).toBe(true);
		expect(find(l, 'attr', 'href')).toBe(true);
		expect(find(l, 'operator', '=')).toBe(true);
		expect(find(l, 'string', '"/x"')).toBe(true);
		expect(find(l, 'string', "'1'")).toBe(true);
		expect(find(l, 'attr', 'disabled')).toBe(true);
		expect(find(l, 'constant', '&amp;')).toBe(true);
		expect(find(l, 'tag', '</a>')).toBe(true); // adjacent tag pieces are merged into one token
		expect(find(l, 'tag', '<br/>')).toBe(true);
		expect(find(l, 'attr', 'href')).toBe(true);
		expect(find([l[1]], 'attr', '1')).toBe(false);
		expect(find(await hl(h, '<p>unclosed <!-- c', 'xml'), 'comment', '<!-- c')).toBe(true);
	});

	test('svelte adds block syntax and braces', async ({ h }) => {
		const l = await hl(h, '{#if ok}<b on:click={go}>{name}</b>{:else}no{/if}', 'svelte');
		expect(find(l, 'keyword', '{#if')).toBe(true);
		expect(find(l, 'keyword', '{:else')).toBe(true);
		expect(find(l, 'keyword', '{/if')).toBe(true);
		expect(find(l, 'punctuation', '{')).toBe(true);
		expect(find(l, 'attr', 'on:click')).toBe(true);
	});

	test('css: at-rules, selectors, properties, values, variables, colours, functions', async ({ h }) => {
		const l = await hl(h, '@media (min-width: 10px) { .a > #b { color: #1f5fbf; margin: -2px 1.5em 0 50%; --x: calc(1px + 2px); background: var(--x) url("a.png"); } } /* c */\n.c:hover {}', 'css');
		expect(find(l, 'keyword', '@media')).toBe(true);
		expect(find(l, 'type', '.a')).toBe(true);
		expect(find(l, 'type', '#b')).toBe(true);
		expect(find(l, 'attr', 'color')).toBe(true);
		expect(find(l, 'number', '#1f5fbf')).toBe(true);
		expect(find(l, 'number', '1.5em')).toBe(true);
		expect(find(l, 'number', '50%')).toBe(true);
		expect(find(l, 'variable', '--x')).toBe(true);
		expect(find(l, 'function', 'calc')).toBe(true);
		expect(find(l, 'function', 'var')).toBe(true);
		expect(find(l, 'string', '"a.png"')).toBe(true);
		expect(find(l, 'comment', '/* c */')).toBe(true);
		expect(find(l, 'type', '.c')).toBe(true);
		expect(find(await hl(h, '} } a { b: c', 'css'), 'attr', 'b')).toBe(true); // stray closing braces never go below depth 0
	});

	test('yaml: keys, strings, comments, anchors, constants, numbers, list dashes', async ({ h }) => {
		const l = await hl(h, '---\nname: truss # c\nlist:\n  - a: "x"\n  - b: 3.5\n  - c: true\nref: &a *b\nurl: \'http://x\'', 'yml');
		expect(find(l, 'punctuation', '---')).toBe(true);
		expect(find(l, 'attr', 'name')).toBe(true);
		expect(find(l, 'comment', '# c')).toBe(true);
		expect(find(l, 'string', '"x"')).toBe(true);
		expect(find(l, 'number', '3.5')).toBe(true);
		expect(find(l, 'constant', 'true')).toBe(true);
		expect(find(l, 'variable', '&a')).toBe(true);
		expect(find(l, 'variable', '*b')).toBe(true);
		expect(find(l, 'string', "'http://x'")).toBe(true);
		expect(find(l, 'attr', 'http')).toBe(false);
	});

	test('diff: per-line colours', async ({ h }) => {
		const l = await hl(h, 'diff --git a/x b/x\nindex 1..2\n--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n context\n-old\n+new\n\n+', 'diff');
		const types = l.map((line) => line[0]?.type);
		expect(types).toEqual(['comment', 'comment', 'comment', 'comment', 'function', 'plain', 'tag', 'string', undefined, 'string']);
		expect(l[8]).toEqual([]);
	});

	test('go', async ({ h }) => {
		const l = await hl(h, 'package main\n// hi\nfunc (s *Server) Run(n int) error {\n\tif x != nil { return fmt.Errorf("e: %w", err) }\n\tr := `raw\n`\n\tc := \'x\'\n}', 'go');
		expect(find(l, 'keyword', 'package')).toBe(true);
		expect(find(l, 'comment', '// hi')).toBe(true);
		expect(find(l, 'keyword', 'func')).toBe(true);
		expect(find(l, 'type', 'Server')).toBe(true);
		expect(find(l, 'function', 'Run')).toBe(true);
		expect(find(l, 'type', 'int')).toBe(true);
		expect(find(l, 'type', 'error')).toBe(true);
		expect(find(l, 'constant', 'nil')).toBe(true);
		expect(find(l, 'string', '"e: %w"')).toBe(true);
		expect(find(l, 'string', '`raw')).toBe(true);
		expect(find(l, 'string', "'x'")).toBe(true);
	});

	test('rust: macros, lifetimes, chars, types, keywords', async ({ h }) => {
		const l = await hl(h, 'fn helper() {}\nfn main<\'a>(x: &\'a str) -> Option<u32> {\n    println!("hi {}", x); // c\n    let c = \'z\'; let n = 1_000u32;\n    vec![1]\n}', 'rust');
		expect(find(l, 'keyword', 'fn')).toBe(true);
		expect(find(l, 'function', 'helper')).toBe(true);
		expect(find(l, 'variable', "'a")).toBe(true);
		expect(find(l, 'type', 'str')).toBe(true);
		expect(find(l, 'type', 'Option')).toBe(true);
		expect(find(l, 'type', 'u32')).toBe(true);
		expect(find(l, 'function', 'println!')).toBe(true);
		expect(find(l, 'string', '"hi {}"')).toBe(true);
		expect(find(l, 'comment', '// c')).toBe(true);
		expect(find(l, 'string', "'z'")).toBe(true);
		expect(find(l, 'number', '1_000u32')).toBe(true);
		expect(find(l, 'function', 'vec!')).toBe(true);
		expect(find(l, 'keyword', 'let')).toBe(true);
	});
});
