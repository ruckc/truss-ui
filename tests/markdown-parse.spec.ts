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
		for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert`1`', 'data:text/html;base64,AAAA', 'vbscript:x', '//evil.test', '/relative', 'ftp://x.io', 'file:///etc/passwd', ' javascript:x', 'java\tscript:x', 'https://a b', 'https:', 'mailto:'])
			expect(await inline(h, `[x](${bad})`), bad).not.toContainEqual(expect.objectContaining({ type: 'link' }));
		expect(await inline(h, '[x](javascript:alert(1))')).toEqual([t('[x](javascript:alert(1))')]);
		expect(await inline(h, '[x](javascript:void)')).toEqual([t('x')]);
		expect(await inline(h, '[x]()')).toEqual([t('x')]);
		expect(await inline(h, '[no url]')).toEqual([t('[no url]')]);
	});

	test('attribute injection stays inside the href string', async ({ h }) => {
		expect(await inline(h, '[x](https://a.io/"onmouseover="alert1)')).toEqual([{ type: 'link', href: 'https://a.io/"onmouseover="alert1', children: [t('x')] }]);
		expect(await inline(h, '[x](https://a.io/"onmouseover="alert(1))')).toEqual([t('[x](https://a.io/"onmouseover="alert(1))')]);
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
		const known = new Set(['paragraph', 'heading', 'list', 'listItem', 'code', 'blockquote', 'hr', 'text', 'strong', 'em', 'link', 'br']);
		const bad = await h.page.evaluate(async (known) => {
			const { parseMarkdown } = (window as any).__h.lib.markdown;
			const src = ['<script>x</script> **a** [b](javascript:x) `c` > d\n- e\n  - f\n1. g\n```\n<i>\n```\n# h\n---\n*i* _j_ \\* ***k***', '[[a](b)](https://x.io)', '**[`x`](https://y.io)**', '> - > - x', '- - - a', '*'.repeat(50), '`'.repeat(50), '['.repeat(40) + ']('.repeat(40)];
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
