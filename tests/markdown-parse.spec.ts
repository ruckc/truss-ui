import { test, expect } from './fixtures';

const t = (value: string) => ({ type: 'text', value });
const parse = (h: any, src: string) => h.lib('markdown.parseMarkdown', src);
const inline = (h: any, src: string) => h.lib('markdown.parseInline', src);

test.describe('markdown parser · blocks', () => {
	test('empty and blank input give no nodes', async ({ h }) => {
		expect(await parse(h, '')).toEqual([]);
		expect(await parse(h, '\n  \n\n')).toEqual([]);
	});

	test('paragraphs, line breaks and CRLF', async ({ h }) => {
		expect(await parse(h, 'a\n\nb')).toEqual([{ type: 'paragraph', children: [t('a')] }, { type: 'paragraph', children: [t('b')] }]);
		expect(await parse(h, 'a\nb')).toEqual([{ type: 'paragraph', children: [t('a'), { type: 'br' }, t('b')] }]);
		expect(await parse(h, 'a\r\nb\r\n\r\nc\rd')).toEqual([
			{ type: 'paragraph', children: [t('a'), { type: 'br' }, t('b')] },
			{ type: 'paragraph', children: [t('c'), { type: 'br' }, t('d')] }
		]);
	});

	test('headings keep their level, drop closing hashes, and need a space', async ({ h }) => {
		for (let n = 1; n <= 6; n++) expect(await parse(h, `${'#'.repeat(n)} Title ${n}`)).toEqual([{ type: 'heading', level: n, children: [t(`Title ${n}`)] }]);
		expect(await parse(h, '## Closed ##')).toEqual([{ type: 'heading', level: 2, children: [t('Closed')] }]);
		expect(await parse(h, '#nospace')).toEqual([{ type: 'paragraph', children: [t('#nospace')] }]);
		expect(await parse(h, '####### seven')).toEqual([{ type: 'paragraph', children: [t('####### seven')] }]);
		expect(await parse(h, '# a **b**')).toEqual([{ type: 'heading', level: 1, children: [t('a '), { type: 'strong', children: [t('b')] }] }]);
	});

	test('a heading, rule, quote, list or fence interrupts a paragraph', async ({ h }) => {
		const nodes = await parse(h, 'intro\n# H\ntext\n---\nmore\n> q\nafter\n- i\nend\n```\nc\n```');
		expect(nodes.map((n: any) => n.type)).toEqual(['paragraph', 'heading', 'paragraph', 'hr', 'paragraph', 'blockquote', 'paragraph', 'list', 'paragraph', 'code']);
	});

	test('thematic breaks', async ({ h }) => {
		for (const s of ['---', '***', '___', '- - -', '  ***  ']) expect(await parse(h, s)).toEqual([{ type: 'hr' }]);
		expect(await parse(h, '--')).toEqual([{ type: 'paragraph', children: [t('--')] }]);
	});

	test('fenced code: language, tilde, unterminated, longer fences and sanitised language', async ({ h }) => {
		expect(await parse(h, '```ts\nconst a = 1;\n\nb\n```')).toEqual([{ type: 'code', lang: 'ts', text: 'const a = 1;\n\nb' }]);
		expect(await parse(h, '```\nplain\n```')).toEqual([{ type: 'code', lang: '', text: 'plain' }]);
		expect(await parse(h, '~~~py\nx\n~~~')).toEqual([{ type: 'code', lang: 'py', text: 'x' }]);
		expect(await parse(h, '```js\nnever closed\nstill code')).toEqual([{ type: 'code', lang: 'js', text: 'never closed\nstill code' }]);
		expect(await parse(h, '````\n```\ninner\n```\n````')).toEqual([{ type: 'code', lang: '', text: '```\ninner\n```' }]);
		expect(await parse(h, '```ts"onmouseover=alert(1)\nx\n```')).toEqual([{ type: 'code', lang: 'tsonmouseoveralert1', text: 'x' }]);
		expect(await parse(h, '```<b>x</b>\nx\n```')).toEqual([{ type: 'code', lang: 'bxb', text: 'x' }]);
		expect(await parse(h, '```\n**not bold** <b>\n```')).toEqual([{ type: 'code', lang: '', text: '**not bold** <b>' }]);
	});

	test('lists: bullets, numbers, start, nesting and continuation', async ({ h }) => {
		const ul = await parse(h, '- a\n- b\n* c\n+ d');
		expect(ul).toHaveLength(1);
		expect(ul[0]).toMatchObject({ type: 'list', ordered: false, start: 1 });
		expect(ul[0].items.map((i: any) => i.children)).toEqual([[t('a')], [t('b')], [t('c')], [t('d')]]);
		const ol = await parse(h, '3. x\n4. y');
		expect(ol[0]).toMatchObject({ type: 'list', ordered: true, start: 3 });
		expect((await parse(h, '1) a\n2) b'))[0]).toMatchObject({ ordered: true, start: 1 });
		const nested = await parse(h, '- a\n  - b\n    - c\n- d');
		expect(nested[0].items).toHaveLength(2);
		expect(nested[0].items[0].blocks[0]).toMatchObject({ type: 'list', ordered: false });
		expect(nested[0].items[0].blocks[0].items[0].blocks[0].items[0].children).toEqual([t('c')]);
		const cont = await parse(h, '- a\n  more text\n- b');
		expect(cont[0].items[0].blocks).toEqual([{ type: 'paragraph', children: [t('more text')] }]);
		const mixed = await parse(h, '- a\n1. b');
		expect(mixed.map((n: any) => [n.type, n.ordered])).toEqual([['list', false], ['list', true]]);
		expect((await parse(h, '-not a list'))[0].type).toBe('paragraph');
	});

	test('blockquotes nest and hold blocks', async ({ h }) => {
		expect(await parse(h, '> a\n> b')).toEqual([{ type: 'blockquote', children: [{ type: 'paragraph', children: [t('a'), { type: 'br' }, t('b')] }] }]);
		const q = await parse(h, '> # T\n>\n> - x\n> > inner');
		expect(q[0].children.map((n: any) => n.type)).toEqual(['heading', 'list', 'blockquote']);
	});
});

test.describe('markdown parser · inline', () => {
	test('emphasis, strong and both', async ({ h }) => {
		expect(await inline(h, '**b** *i* _u_ __s__ ***x***')).toEqual([
			{ type: 'strong', children: [t('b')] }, t(' '), { type: 'em', children: [t('i')] }, t(' '), { type: 'em', children: [t('u')] }, t(' '),
			{ type: 'strong', children: [t('s')] }, t(' '), { type: 'strong', children: [{ type: 'em', children: [t('x')] }] }
		]);
	});

	test('snake_case, lone markers and spaced markers stay text', async ({ h }) => {
		expect(await inline(h, 'my_var_name and 2 * 3 * 4')).toEqual([t('my_var_name and 2 * 3 * 4')]);
		expect(await inline(h, '** not bold **')).toEqual([t('** not bold **')]);
		expect(await inline(h, 'a * b')).toEqual([t('a * b')]);
		expect(await inline(h, '_ spaced _')).toEqual([t('_ spaced _')]);
		expect(await inline(h, 'dangling **bold')).toEqual([t('dangling **bold')]);
	});

	test('emphasis nests and wraps links and code', async ({ h }) => {
		expect(await inline(h, '**a *b* c**')).toEqual([{ type: 'strong', children: [t('a '), { type: 'em', children: [t('b')] }, t(' c')] }]);
		expect(await inline(h, '*see `x`*')).toEqual([{ type: 'em', children: [t('see '), { type: 'code', value: 'x' }] }]);
		expect(await inline(h, '**[a](https://x.io)**')).toEqual([{ type: 'strong', children: [{ type: 'link', href: 'https://x.io', children: [t('a')] }] }]);
	});

	test('inline code: content is literal, double backticks, empty and unmatched', async ({ h }) => {
		expect(await inline(h, '`**x** <b>`')).toEqual([{ type: 'code', value: '**x** <b>' }]);
		expect(await inline(h, '`` a`b ``')).toEqual([{ type: 'code', value: 'a`b' }]);
		expect(await inline(h, 'a ` b')).toEqual([t('a ` b')]);
		expect(await inline(h, '``x`')).toEqual([t('`'), { type: 'code', value: 'x' }]);
	});

	test('backslash escapes', async ({ h }) => {
		expect(await inline(h, '\\*not em\\* \\[x\\](y) a\\b')).toEqual([t('*not em* [x](y) a\\b')]);
		expect(await inline(h, '\\`code\\`')).toEqual([t('`code`')]);
	});

	test('links: only http, https and mailto become links', async ({ h }) => {
		const link = (href: string, label: string) => [{ type: 'link', href, children: [t(label)] }];
		expect(await inline(h, '[a](https://example.com/p?q=1&r=2)')).toEqual(link('https://example.com/p?q=1&r=2', 'a'));
		expect(await inline(h, '[a](HTTP://EXAMPLE.com)')).toEqual(link('HTTP://EXAMPLE.com', 'a'));
		expect(await inline(h, '[mail](mailto:a@b.co)')).toEqual(link('mailto:a@b.co', 'mail'));
		expect(await inline(h, '[a]( https://x.io )')).toEqual(link('https://x.io', 'a'));
		expect(await inline(h, '[**b**](https://x.io)')).toEqual([{ type: 'link', href: 'https://x.io', children: [{ type: 'strong', children: [t('b')] }] }]);
		for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert`1`', 'data:text/html;base64,AAAA', 'vbscript:x', '//evil.test', '/relative', 'ftp://x.io', 'file:///etc/passwd', ' javascript:x', 'java\tscript:x', 'https:', 'mailto:'])
			expect(await inline(h, `[x](${bad})`), bad).not.toContainEqual(expect.objectContaining({ type: 'link' }));
		expect(await inline(h, '[x](https://a b)')).toEqual([t('[x]('), lnk('https://a'), t(' b)')]); // the text is autolinked, not the label
		expect(await inline(h, '[x](javascript:alert(1))')).toEqual([t('[x](javascript:alert(1))')]);
		expect(await inline(h, '[x](javascript:void)')).toEqual([t('x')]);
		expect(await inline(h, '[x]()')).toEqual([t('x')]);
		expect(await inline(h, '[no url]')).toEqual([t('[no url]')]);
	});

	test('attribute injection stays inside the href string', async ({ h }) => {
		expect(await inline(h, '[x](https://a.io/"onmouseover="alert1)')).toEqual([{ type: 'link', href: 'https://a.io/"onmouseover="alert1', children: [t('x')] }]);
		expect(await inline(h, '[x](https://a.io/"onmouseover="alert(1))')).toEqual([t('[x]('), lnk('https://a.io/"onmouseover="alert(1)'), t(')')]); // plain text autolinked; the href is still one string
	});

	test('HTML is never interpreted: it stays text', async ({ h }) => {
		const src = '<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:x">y</a> &amp; &lt;';
		expect(await inline(h, src)).toEqual([t(src)]);
		const blocks = await parse(h, '<div onclick="x">\n<iframe src="javascript:x"></iframe>\n</div>');
		expect(blocks).toHaveLength(1);
		expect(blocks[0].type).toBe('paragraph');
		expect(blocks[0].children.filter((c: any) => c.type === 'text').map((c: any) => c.value).join('')).toContain('<iframe src="javascript:x"></iframe>');
	});

	test('every node is one of the known types, whatever the input', async ({ h }) => {
		const known = new Set(['paragraph', 'heading', 'list', 'listItem', 'code', 'blockquote', 'hr', 'text', 'strong', 'em', 'del', 'link', 'br', 'table']);
		const bad = await h.page.evaluate(async (known) => {
			const { parseMarkdown } = (window as any).__h.lib.markdown;
			const src = ['<script>x</script> **a** [b](javascript:x) `c` > d\n- e\n  - f\n1. g\n```\n<i>\n```\n# h\n---\n*i* _j_ \\* ***k***', '[[a](b)](https://x.io)', '**[`x`](https://y.io)**', '> - > - x', '- - - a', '| a | b |\n|--|--|\n| ~~x~~ www.a.io | <https://y.io> |', '*'.repeat(50), '`'.repeat(50), '['.repeat(40) + ']('.repeat(40)];
			const seen: string[] = [];
			const walk = (n: any) => { if (Array.isArray(n)) return n.forEach(walk); if (n && typeof n === 'object') { if (n.type && !known.includes(n.type) && n.type !== 'code') seen.push(n.type); Object.values(n).forEach(walk); } };
			for (const s of src) walk(parseMarkdown(s));
			return seen;
		}, [...known]);
		expect(bad).toEqual([]);
	});

	test('isSafeUrl', async ({ h }) => {
		expect(await h.lib('markdown.isSafeUrl', 'https://x.io')).toBe(true);
		expect(await h.lib('markdown.isSafeUrl', 'javascript:alert(1)')).toBe(false);
	});
});

const cell = (s: string) => [t(s)];
const lnk = (href: string, label = href) => ({ type: 'link', href, children: [t(label)] });
const noLink = expect.not.arrayContaining([expect.objectContaining({ type: 'link' })]);

test.describe('markdown parser · tables', () => {
	test('header, delimiter alignment and body rows', async ({ h }) => {
		const nodes = await parse(h, '| A | B | C | D |\n|:--|:-:|--:|---|\n| 1 | 2 | 3 | 4 |\n| 5 | 6 | 7 | 8 |');
		expect(nodes).toEqual([{ type: 'table', align: ['left', 'center', 'right', null], head: ['A', 'B', 'C', 'D'].map(cell), rows: [['1', '2', '3', '4'].map(cell), ['5', '6', '7', '8'].map(cell)] }]);
	});

	test('outer pipes are optional and a header-only table has no rows', async ({ h }) => {
		expect(await parse(h, 'a | b\n--|--\nx | y')).toEqual([{ type: 'table', align: [null, null], head: [cell('a'), cell('b')], rows: [[cell('x'), cell('y')]] }]);
		expect(await parse(h, '| a |\n| - |')).toEqual([{ type: 'table', align: [null], head: [cell('a')], rows: [] }]);
	});

	test('inline markdown works in cells', async ({ h }) => {
		const [tbl] = await parse(h, '| **a** | `b` |\n|--|--|\n| [x](https://x.io) | ~~y~~ |');
		expect(tbl.head).toEqual([[{ type: 'strong', children: [t('a')] }], [{ type: 'code', value: 'b' }]]);
		expect(tbl.rows[0]).toEqual([[lnk('https://x.io', 'x')], [{ type: 'del', children: [t('y')] }]]);
	});

	test('\\| is a literal pipe, also at the end of a row', async ({ h }) => {
		const [tbl] = await parse(h, '| a \\| b | c |\n|--|--|\n| x \\| y | z \\|');
		expect(tbl.head).toEqual([cell('a | b'), cell('c')]);
		expect(tbl.rows[0]).toEqual([cell('x | y'), cell('z |')]);
		const [esc] = await parse(h, '| a \\\\ b |\n|--|\n| c |');
		expect(esc.head).toEqual([cell('a \\ b')]);
	});

	test('ragged rows are padded or truncated to the header width', async ({ h }) => {
		const [tbl] = await parse(h, '| a | b | c |\n|--|--|--|\n| 1 |\n| 1 | 2 | 3 | 4 | 5 |\n|');
		expect(tbl.rows.map((r: any) => r.length)).toEqual([3, 3, 3]);
		expect(tbl.rows[0]).toEqual([cell('1'), [], []]);
		expect(tbl.rows[1]).toEqual([cell('1'), cell('2'), cell('3')]);
	});

	test('a table needs a blank line before it, and ends at a blank line or another block', async ({ h }) => {
		expect((await parse(h, 'intro\n| a | b |\n|--|--|\n| 1 | 2 |')).map((n: any) => n.type)).toEqual(['paragraph']);
		expect((await parse(h, 'intro\n\n| a | b |\n|--|--|\n| 1 | 2 |\n\nafter\n| x | y |')).map((n: any) => n.type)).toEqual(['paragraph', 'table', 'paragraph']);
		expect((await parse(h, '| a |\n|--|\n| 1 |\n# H')).map((n: any) => n.type)).toEqual(['table', 'heading']);
	});

	test('not a table: a mismatched or invalid delimiter row, or no pipe', async ({ h }) => {
		for (const src of ['| a | b |\n|--|', '| a |\n|--|--|', '| a | b |\n| x | y |', '| a | b |\n|-x-|--|', 'a b\n---', 'a\n--|--', '| a | b |\n:-:']) expect((await parse(h, src))[0].type, src).not.toBe('table');
	});

	test('tables work inside list items and blockquotes', async ({ h }) => {
		const list = await parse(h, '- item\n  | a | b |\n  |--|--|\n  | 1 | 2 |');
		expect(list[0].items[0].blocks[0]).toMatchObject({ type: 'table', head: [cell('a'), cell('b')] });
		const quote = await parse(h, '> | a |\n> |--|\n> | 1 |');
		expect(quote[0].children[0]).toMatchObject({ type: 'table', rows: [[cell('1')]] });
	});

	test('HTML and script in a cell stay plain text', async ({ h }) => {
		const [tbl] = await parse(h, '| <script>alert(1)</script> |\n|--|\n| <img src=x onerror=alert(1)> |');
		expect(tbl.head).toEqual([cell('<script>alert(1)</script>')]);
		expect(tbl.rows[0]).toEqual([cell('<img src=x onerror=alert(1)>')]);
	});
});

test.describe('markdown parser · strikethrough', () => {
	test('~~text~~ becomes del and nests with other emphasis', async ({ h }) => {
		const del = (...children: any[]) => ({ type: 'del', children });
		expect(await inline(h, '~~gone~~')).toEqual([del(t('gone'))]);
		expect(await inline(h, '~~a **b** c~~')).toEqual([del(t('a '), { type: 'strong', children: [t('b')] }, t(' c'))]);
		expect(await inline(h, '**~~x~~** *~~y~~*')).toEqual([{ type: 'strong', children: [del(t('x'))] }, t(' '), { type: 'em', children: [del(t('y'))] }]);
		expect(await inline(h, '[~~l~~](https://x.io)')).toEqual([{ type: 'link', href: 'https://x.io', children: [del(t('l'))] }]);
	});

	test('lone, spaced, single and triple tildes stay text', async ({ h }) => {
		for (const s of ['~~ x ~~', '~one~', '~~~x~~~', 'a ~~ b', 'dangling ~~x', '~/path ~/other']) expect(await inline(h, s), s).toEqual([t(s)]);
		expect(await inline(h, '\\~~x~~')).toEqual([t('~~x~~')]);
	});
});

test.describe('markdown parser · autolinks', () => {
	test('bare http, https and www URLs', async ({ h }) => {
		expect(await inline(h, 'see https://example.com/a?b=1#c now')).toEqual([t('see '), lnk('https://example.com/a?b=1#c'), t(' now')]);
		expect(await inline(h, 'http://a.io')).toEqual([lnk('http://a.io')]);
		expect(await inline(h, 'HTTPS://A.IO/x')).toEqual([lnk('HTTPS://A.IO/x')]);
		expect(await inline(h, 'go to www.example.com/docs.')).toEqual([t('go to '), lnk('https://www.example.com/docs', 'www.example.com/docs'), t('.')]);
		expect(await inline(h, 'WWW.Example.com')).toEqual([lnk('https://WWW.Example.com', 'WWW.Example.com')]);
	});

	test('trailing punctuation is not part of the URL', async ({ h }) => {
		const cases: [string, string, string][] = [
			['https://a.io.', 'https://a.io', '.'], ['https://a.io,', 'https://a.io', ','], ['https://a.io?', 'https://a.io', '?'], ['https://a.io!', 'https://a.io', '!'],
			['https://a.io:', 'https://a.io', ':'], ['https://a.io"', 'https://a.io', '"'], ["https://a.io'", 'https://a.io', "'"], ['https://a.io/a_', 'https://a.io/a', '_'],
			['https://a.io/a*', 'https://a.io/a', '*'], ['https://a.io/x&hearts;', 'https://a.io/x', '&hearts;'], ['https://a.io/x.,;', 'https://a.io/x.,;', ''], ['https://a.io/x]', 'https://a.io/x', ']']
		];
		for (const [src, url, tail] of cases) expect(await inline(h, src), src).toEqual(tail ? [lnk(url), t(tail)] : [lnk(url)]);
	});

	test('a trailing ) is dropped only when unbalanced', async ({ h }) => {
		expect(await inline(h, '(see https://a.io/x)')).toEqual([t('(see '), lnk('https://a.io/x'), t(')')]);
		expect(await inline(h, 'https://en.wikipedia.org/wiki/Foo_(bar)')).toEqual([lnk('https://en.wikipedia.org/wiki/Foo_(bar)')]);
		expect(await inline(h, 'https://a.io/(x))')).toEqual([lnk('https://a.io/(x)'), t(')')]);
		expect(await inline(h, 'https://a.io/[x]')).toEqual([lnk('https://a.io/[x]')]);
	});

	test('a URL needs a boundary before it and a host after it', async ({ h }) => {
		expect(await inline(h, 'xhttps://a.io')).toEqual([t('xhttps://a.io')]);
		expect(await inline(h, 'awww.a.io')).toEqual([t('awww.a.io')]);
		for (const s of ['https://', 'https://.', 'http://!!', 'www.', 'www..', 'https://[::1]', 'where is http', 'hello world']) expect(await inline(h, s), s).toEqual(noLink);
		expect(await inline(h, '*https://a.io* _https://b.io_ ~~https://c.io~~')).toMatchObject([{ type: 'em' }, t(' '), { type: 'em' }, t(' '), { type: 'del' }]);
	});

	test('angle autolinks', async ({ h }) => {
		expect(await inline(h, '<https://a.io/x?y=1>')).toEqual([lnk('https://a.io/x?y=1')]);
		expect(await inline(h, '<mailto:a@b.co> <HTTP://A.IO>')).toEqual([lnk('mailto:a@b.co'), t(' '), lnk('HTTP://A.IO')]);
		for (const s of ['<javascript:alert(1)>', '<data:text/html;base64,AAAA>', '<ftp://a.io>', '<https://a b>', '<https://>', '<b>x</b>']) expect(await inline(h, s), s).toEqual(noLink);
		expect(await inline(h, '\\<https://a.io>')).toEqual([t('<https://a.io>')]);
	});

	test('no autolinks in code spans, code blocks, link text or link targets', async ({ h }) => {
		expect(await inline(h, '`https://a.io` and `www.a.io`')).toEqual([{ type: 'code', value: 'https://a.io' }, t(' and '), { type: 'code', value: 'www.a.io' }]);
		expect((await parse(h, '```\nhttps://a.io\n```'))[0]).toEqual({ type: 'code', lang: '', text: 'https://a.io' });
		expect(await inline(h, '[https://a.io](https://b.io)')).toEqual([{ type: 'link', href: 'https://b.io', children: [t('https://a.io')] }]);
		expect(await inline(h, '[see <https://a.io> or www.a.io](https://b.io)')).toEqual([{ type: 'link', href: 'https://b.io', children: [t('see <https://a.io> or www.a.io')] }]);
		expect(await inline(h, '[x](https://a.io/https://b.io)')).toEqual([{ type: 'link', href: 'https://a.io/https://b.io', children: [t('x')] }]);
	});

	test('non-http schemes as bare text never link', async ({ h }) => {
		for (const s of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'vbscript:x', 'ftp://a.io', 'file:///etc/passwd', 'see javascript:alert(1) now', 'mailto:a@b.co']) expect(await inline(h, s), s).toEqual([t(s)]);
	});

	test('autolinks inside a table cell', async ({ h }) => {
		const [tbl] = await parse(h, '| url |\n|--|\n| www.a.io |');
		expect(tbl.rows[0][0]).toEqual([lnk('https://www.a.io', 'www.a.io')]);
	});
});

test.describe('markdown parser · task lists and images', () => {
	test('task items carry their checked state', async ({ h }) => {
		const [list] = await parse(h, '- [ ] todo\n- [x] done\n- [X] DONE\n- plain\n- [ ]\n- [x]y');
		expect(list.items.map((i: any) => i.checked)).toEqual([false, true, true, undefined, false, undefined]);
		expect(list.items[0].children).toEqual([t('todo')]);
		expect(list.items[4].children).toEqual([]);
		expect(list.items[5].children).toEqual([t('[x]y')]);
		const [ol] = await parse(h, '1. [x] a\n   - [ ] b');
		expect(ol.items[0]).toMatchObject({ checked: true });
		expect(ol.items[0].blocks[0].items[0]).toMatchObject({ checked: false });
	});

	test('images become the alt text, linked only for safe URLs, and never an img', async ({ h }) => {
		expect(await inline(h, '![a cat](https://a.io/c.png)')).toEqual([lnk('https://a.io/c.png', 'a cat')]);
		expect(await inline(h, '![](https://a.io/c.png)')).toEqual([lnk('https://a.io/c.png', 'image')]);
		expect(await inline(h, '![x](javascript:alert(1))')).toEqual([t('![x](javascript:alert(1))')]);
		expect(await inline(h, '![x](data:image/png;base64,AAAA)')).toEqual([t('x')]);
		expect(await inline(h, '!not [an](https://a.io) image')).toEqual([t('!not '), lnk('https://a.io', 'an'), t(' image')]);
		expect(await inline(h, 'wow! done')).toEqual([t('wow! done')]);
	});
});

test.describe('markdown parser · long lines stay fast (CWE-1333)', () => {
	// Each of these took seconds before (the heading and fence patterns backtracked cubically, bare-URL trimming was quadratic); now each
	// parses in milliseconds, so a 2 s bound only fails on a real regression.
	const N = 20000;
	const cases: [string, string][] = [
		['heading of spaces and a trailing #', `#${' '.repeat(N)}x#`],
		['heading of tabs', `# a${'\t'.repeat(N)}\u0000`],
		['heading of #s', `# ${'#'.repeat(N)}x`],
		['fence of spaces', '```' + ' '.repeat(N) + '`'],
		['fence info of letters', '```' + 'a'.repeat(N) + ' `'],
		['bare URL of closing brackets', 'www.' + ')'.repeat(N)],
		['bare URL of closers and punctuation', 'http://a' + '].'.repeat(N)],
		['unclosed ** openers', '**a '.repeat(N / 2)],
		['unclosed ~~ openers', '~~a '.repeat(N / 2)],
		['unclosed __ openers', '__a '.repeat(N / 2)]
	];
	for (const [name, src] of cases)
		test(name, async ({ h }) => {
			const ms = await h.page.evaluate((s) => {
				const t = performance.now();
				(window as any).__h.lib.markdown.parseMarkdown(s);
				return performance.now() - t;
			}, src);
			expect(ms).toBeLessThan(2000);
		});

	test('the linear patterns give the same headings, fences and URLs', async ({ h }) => {
		expect(await parse(h, '##   Title  ###  ')).toEqual([{ type: 'heading', level: 2, children: [t('Title')] }]);
		expect(await parse(h, '# a #b ##')).toEqual([{ type: 'heading', level: 1, children: [t('a #b')] }]);
		expect(await parse(h, '# ##')).toEqual([{ type: 'heading', level: 1, children: [] }]);
		expect(await parse(h, '```ts  extra\nx\n```')).toEqual([{ type: 'code', lang: 'ts', text: 'x' }]);
		expect(await parse(h, '~~~~\ny\n~~~~')).toEqual([{ type: 'code', lang: '', text: 'y' }]);
		expect(await inline(h, 'see www.a.com/b_(c)).')).toEqual([t('see '), lnk('https://www.a.com/b_(c)', 'www.a.com/b_(c)'), t(').')]);
	});
});
