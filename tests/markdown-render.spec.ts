import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from './fixtures';

/** Shrinks the stage so even a tiny table or code block scrolls sideways: the region role, name and tab stop appear only then (#284). */
const squeeze = (h: any) => h.stage.evaluate((el: HTMLElement) => { el.style.width = '24px'; });
const md = (h: any, text: string, extra: Record<string, unknown> = {}) => h.mount('Markdown', { sample: 'plain', offset: 2 }, { props: { text, ...extra } });

test.describe('Markdown component · structure', () => {
	test('renders every block and inline node as elements', async ({ h }) => {
		await h.mount('Markdown', { sample: 'rich', offset: 2 });
		const root = h.stage.locator('.md');
		await expect(root.locator('h3')).toHaveText('Title');
		await expect(root.locator('p').first().locator('strong')).toHaveText('bold');
		await expect(root.locator('p').first().locator('em')).toHaveText('italic');
		await expect(root.locator('p').first().locator('code')).toHaveText('code');
		await expect(root.locator('p').first().locator('br')).toHaveCount(1);
		const link = root.locator('a');
		await expect(link).toHaveAttribute('href', 'https://example.com');
		await expect(link).toHaveAttribute('target', '_blank');
		await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
		await expect(root.locator('ul > li')).toHaveCount(2 + 1); // two items plus the nested one
		await expect(root.locator('ul ul li')).toHaveText('nested');
		await expect(root.locator('ol > li')).toHaveCount(2);
		await expect(root.locator('blockquote p')).toHaveText('quoted');
		await expect(root.locator('hr')).toHaveCount(1);
		await expect(root.locator('figure.code')).toHaveCount(1);
	});

	test('only inline code has the chip: a fenced block, and a code snippet with its own <pre>, do not (#363)', async ({ h }) => {
		const look = (sel: string) => h.stage.locator(sel).evaluate((el: Element) => { const c = getComputedStyle(el); return [c.backgroundColor, c.paddingLeft, c.borderTopLeftRadius, c.fontSize]; });
		await md(h, 'a `b`\n\n```ts\nconst a = 1;\n```\n\n- `c`');
		for (const sel of ['p code', 'li code']) {
			const [bg, pad, radius] = await look(sel);
			expect(bg).not.toBe('rgba(0, 0, 0, 0)');
			expect(parseFloat(pad)).toBeGreaterThan(0);
			expect(parseFloat(radius)).toBeGreaterThan(0);
		}
		const size = await h.stage.locator('pre').evaluate((el: Element) => getComputedStyle(el).fontSize);
		expect(await look('pre code')).toEqual(['rgba(0, 0, 0, 0)', '0px', '0px', size]);
		await h.mount('MarkdownOverrides', { via: 'codeblock' });
		expect((await look('pre.cb code')).slice(0, 2)).toEqual(['rgba(0, 0, 0, 0)', '0px']);
		// a snippet's plain <pre><code> keeps the code font of the theme
		await md(h, 'a `b`');
		const [chip, own] = await h.stage.locator('.md').evaluate((root: Element) => {
			const pre = root.appendChild(document.createElement('pre'));
			pre.append(document.createElement('code'));
			return [root.querySelector('p code')!, pre.firstElementChild!].map((el) => getComputedStyle(el).fontFamily);
		});
		expect(own).toBe(chip);
	});

	test('inline pieces sit next to each other without stray spaces', async ({ h }) => {
		await md(h, 'a**b**c *d*e `f`g [h](https://x.io)i');
		expect(await h.stage.locator('p').textContent()).toBe('abc de fg hi');
	});

	test('headingOffset shifts levels and caps at h6; offset 0 keeps them', async ({ h }) => {
		await md(h, '# a\n## b\n###### c', { headingOffset: 0 });
		expect(await h.stage.locator('h1, h2, h6').allTextContents()).toEqual(['a', 'b', 'c']);
		await md(h, '# a\n#### d\n###### c', { headingOffset: 2 });
		expect(await h.stage.locator('.md > *').evaluateAll((els) => els.map((e) => e.tagName))).toEqual(['H3', 'H6', 'H6']);
	});

	test('an ordered list keeps its start number', async ({ h }) => {
		await md(h, '5. a\n6. b');
		await expect(h.stage.locator('ol')).toHaveAttribute('start', '5');
		await md(h, '1. a');
		expect(await h.stage.locator('ol').getAttribute('start')).toBeNull();
	});

	test('rest attributes and class reach the root', async ({ h }) => {
		await md(h, 'x', { class: 'extra', 'data-testid': 'root' });
		await expect(h.stage.getByTestId('root')).toHaveClass(/md.*extra|extra.*md/);
	});

	test('empty text renders an empty root', async ({ h }) => {
		await h.mount('Markdown', { sample: 'empty', offset: 2 });
		expect(await h.stage.locator('.md').innerHTML()).not.toContain('<p');
	});
});

test.describe('Markdown component · safety', () => {
	test('script, img onerror and javascript: links come out as literal text', async ({ h }) => {
		await h.mount('Markdown', { sample: 'xss', offset: 2 });
		await h.settle();
		expect(await h.stage.locator('script, img, iframe').count()).toBe(0);
		expect(await h.page.evaluate(() => (window as any).__pwned)).toBeUndefined();
		const text = await h.stage.locator('.md').textContent();
		expect(text).toContain('<script>window.__pwned = 1</script>');
		expect(text).toContain('<img src=x onerror="window.__pwned = 1">');
		expect(await h.stage.locator('a').count()).toBe(1);
		await expect(h.stage.locator('a')).toHaveAttribute('href', 'https://example.com');
		expect(text).toContain('[bad](javascript:alert(1))'); // a link that is refused is shown as the literal source
		expect(await h.stage.locator('a[href^="javascript"]').count()).toBe(0);
	});

	test('no element carries an event handler or a script URL', async ({ h }) => {
		await md(h, '<div onclick="x()">a</div> [b](javascript:alert(1)) [c](https://x.io/"onmouseover="alert1) <a href="javascript:x">d</a>');
		const bad = await h.stage.evaluate((el) => [...el.querySelectorAll('*')].flatMap((e) => [...e.attributes].filter((a) => /^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)).map((a) => `${e.tagName}[${a.name}]`)));
		expect(bad).toEqual([]);
		const a = h.stage.locator('a');
		await expect(a).toHaveCount(1);
		expect(await a.getAttribute('href')).toBe('https://x.io/"onmouseover="alert1');
		expect(await a.evaluate((el) => el.attributes.length)).toBe(3); // href, target, rel
	});

	test('code block content is text, even when it looks like markup', async ({ h }) => {
		await md(h, '```html\n<script>window.__pwned = 1</script><img src=x onerror=alert(1)>\n```');
		expect(await h.stage.locator('script, img').count()).toBe(0);
		expect(await h.stage.locator('pre').textContent()).toContain('<script>window.__pwned = 1</script>');
	});

	test('no source file of this work uses {@html', async () => {
		const roots = ['packages/markdown/src', 'packages/chat/src', 'src/harness'];
		const files: string[] = [];
		const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
		for (const r of roots) walk(r);
		expect(files.length).toBeGreaterThan(10);
		const offenders = files.filter((f) => /\{@html/.test(readFileSync(f, 'utf8')));
		expect(offenders).toEqual([]);
	});
});

test.describe('Markdown component · tables', () => {
	test('a real table with header cells scoped to their column, in a labelled, focusable scroll region', async ({ h }) => {
		await h.mount('Markdown', { sample: 'table', offset: 2 }, { width: 200 }); // narrow enough to scroll sideways, which is what makes it a region (#284)
		const region = h.stage.locator('.table');
		await expect(region).toHaveAttribute('role', 'region');
		await expect(region).toHaveAttribute('aria-label', 'Table, 3 columns, 3 rows');
		await expect(region).toHaveAttribute('tabindex', '0');
		await region.focus();
		expect(await region.evaluate((el) => document.activeElement === el)).toBe(true);
		await expect(region.locator('table > thead > tr > th')).toHaveCount(3);
		await expect(region.locator('th[scope="col"]')).toHaveCount(3);
		await expect(region.locator('th').first()).toHaveText('Package');
		await expect(region.locator('tbody > tr')).toHaveCount(3);
		await expect(region.locator('tbody tr').first().locator('strong')).toHaveText('ok');
		await expect(region.locator('tbody tr').nth(1).locator('code')).toHaveText('warn');
		expect(await region.locator('tbody tr').nth(2).locator('td').allTextContents()).toEqual(['escaped | pipe', '1 kB', '']);
	});

	test('alignment reaches the cells', async ({ h }) => {
		await h.mount('Markdown', { sample: 'table', offset: 2 });
		const align = await h.stage.locator('tbody tr').first().locator('td').evaluateAll((els) => els.map((e) => getComputedStyle(e).textAlign));
		expect(align).toEqual(['left', 'right', 'center']);
		expect(await h.stage.locator('th').evaluateAll((els) => els.map((e) => getComputedStyle(e).textAlign))).toEqual(['left', 'right', 'center']);
		await md(h, '| a |\n|---|\n| b |');
		expect(await h.stage.locator('td').getAttribute('data-align')).toBeNull();
	});

	test('a wide table scrolls inside its region, not the page', async ({ h }) => {
		await h.mount('Markdown', { sample: 'table', offset: 2 }, { width: 280 });
		const m = await h.stage.locator('.table').evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX }));
		expect(m.sw).toBeGreaterThan(m.cw);
		expect(m.ox).toBe('auto');
		expect(await h.stage.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});

	test('singular labels, header-only tables and no tbody', async ({ h }) => {
		await md(h, '| only |\n|--|');
		await squeeze(h);
		await expect(h.stage.locator('.table')).toHaveAttribute('aria-label', 'Table, 1 column, 0 rows');
		expect(await h.stage.locator('tbody').count()).toBe(0);
		await md(h, '| a |\n|--|\n| 1 |');
		await squeeze(h);
		await expect(h.stage.locator('.table')).toHaveAttribute('aria-label', 'Table, 1 column, 1 row');
	});

	test('script and handlers in cells are text; autolinks in cells are links', async ({ h }) => {
		await md(h, '| x |\n|--|\n| <script>window.__pwned = 1</script> |\n| <img src=x onerror=alert(1)> |\n| https://a.io/p |');
		expect(await h.stage.locator('script, img').count()).toBe(0);
		expect(await h.page.evaluate(() => (window as any).__pwned)).toBeUndefined();
		expect(await h.stage.locator('td').first().textContent()).toBe('<script>window.__pwned = 1</script>');
		await expect(h.stage.locator('td a')).toHaveAttribute('href', 'https://a.io/p');
	});

	test('the link override applies inside cells', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' }, { props: { text: '| a |\n|--|\n| [x](https://x.io) www.y.io |' } });
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(2);
	});

	test('cell borders, header surface and focus ring use design tokens', async ({ h }) => {
		await md(h, '| a |\n|--|\n| 1 |\n| 2 |');
		await squeeze(h);
		const m = await h.stage.evaluate((el) => {
			const cs = (s: string) => getComputedStyle(el.querySelector(s)!);
			return { thBg: cs('th').backgroundColor, tdBg: cs('td').backgroundColor, thBorder: cs('th').borderBottomColor, last: cs('tbody tr:last-child td').borderBottomWidth, first: cs('tbody tr:first-child td').borderBottomWidth, bg: cs('.table').backgroundColor };
		});
		expect(m.thBg).not.toBe(m.bg);
		expect(m.thBorder).not.toBe('rgba(0, 0, 0, 0)');
		expect(m.first).toBe('1px');
		expect(m.last).toBe('0px');
		// the ring is :focus-visible, which the browser grants to keyboard focus: reach the table with Tab, since an
		// earlier mouse click in this worker's shared page would hide the ring on a programmatic focus()
		await h.stage.evaluate((el) => {
			const b = document.createElement('button');
			b.textContent = 'before';
			b.id = 'before-table';
			el.prepend(b);
		});
		await h.page.locator('#before-table').focus();
		await h.page.keyboard.press('Tab');
		await expect(h.stage.locator('.table')).toBeFocused();
		expect(await h.stage.locator('.table').evaluate((el) => getComputedStyle(el).boxShadow)).not.toBe('none');
	});
});

test.describe('Markdown component · strikethrough, autolinks, tasks and images', () => {
	test('~~text~~ renders a del element', async ({ h }) => {
		await md(h, '~~old~~ and **~~bold gone~~**');
		await expect(h.stage.locator('del')).toHaveCount(2);
		await expect(h.stage.locator('del').first()).toHaveText('old');
		await expect(h.stage.locator('strong del')).toHaveText('bold gone');
		expect(await h.stage.locator('del').first().evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('line-through');
	});

	test('autolinks are real, safe links with the same attributes as markdown links', async ({ h }) => {
		await h.mount('Markdown', { sample: 'gfm', offset: 2 });
		const links = h.stage.locator('p a');
		await expect(links).toHaveCount(4); // three autolinks and the image
		expect(await links.evaluateAll((els) => els.slice(0, 3).map((a) => [a.getAttribute('href'), a.textContent, a.getAttribute('target'), a.getAttribute('rel')]))).toEqual([
			['https://example.com/docs', 'https://example.com/docs', '_blank', 'noopener noreferrer'],
			['https://www.example.org', 'www.example.org', '_blank', 'noopener noreferrer'],
			['https://example.net/a', 'https://example.net/a', '_blank', 'noopener noreferrer']
		]);
		expect(await h.stage.locator('p').first().textContent()).toBe('old text, see https://example.com/docs. Also www.example.org, or https://example.net/a.');
	});

	test('a bare javascript: URL is text and nothing gets an unsafe href', async ({ h }) => {
		await md(h, 'javascript:alert(1) <javascript:alert(1)> JAVASCRIPT:alert(1) www.a.io/"onmouseover="x');
		const bad = await h.stage.evaluate((el) => [...el.querySelectorAll('*')].flatMap((e) => [...e.attributes].filter((a) => /^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)).map((a) => a.name)));
		expect(bad).toEqual([]);
		expect(await h.stage.locator('.md').textContent()).toContain('javascript:alert(1) <javascript:alert(1)> JAVASCRIPT:alert(1)');
		await expect(h.stage.locator('a')).toHaveCount(1);
		await expect(h.stage.locator('a')).toHaveAttribute('href', 'https://www.a.io/"onmouseover="x');
	});

	test('autolinks use the link override, and code never autolinks', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' }, { props: { text: 'https://a.io <https://b.io> www.c.io `https://d.io`\n\n```\nhttps://e.io\n```' } });
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(3);
		await expect(h.stage.getByTestId('custom-link').nth(1)).toHaveAttribute('data-href', 'https://b.io');
		await expect(h.stage.locator('a[target]')).toHaveCount(0);
	});

	test('task items are disabled checkboxes named by their text', async ({ h }) => {
		await h.mount('Markdown', { sample: 'gfm', offset: 2 });
		const boxes = h.stage.locator('li.task input[type="checkbox"]');
		await expect(boxes).toHaveCount(2);
		await expect(boxes.first()).toBeDisabled();
		await expect(boxes.first()).toBeChecked();
		await expect(boxes.nth(1)).not.toBeChecked();
		await expect(h.stage.getByRole('checkbox', { name: 'shipped' })).toBeChecked();
		await expect(h.stage.getByRole('checkbox', { name: 'pending' })).not.toBeChecked();
		expect(await h.stage.locator('li.task').first().evaluate((el) => getComputedStyle(el).listStyleType)).toBe('none');
	});

	test('an image shows its alt text as a link and loads nothing', async ({ h }) => {
		await h.mount('Markdown', { sample: 'gfm', offset: 2 });
		expect(await h.stage.locator('img').count()).toBe(0);
		const a = h.stage.locator('a', { hasText: 'diagram' });
		await expect(a).toHaveAttribute('href', 'https://example.com/d.png');
		await md(h, '![x](javascript:alert(1)) ![y](data:image/png;base64,AAAA)');
		expect(await h.stage.locator('img, a').count()).toBe(0);
		expect(await h.stage.locator('p').textContent()).toBe('![x](javascript:alert(1)) y');
	});
});

test.describe('Markdown component · overrides', () => {
	test('a link snippet replaces the anchor', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' });
		const a = h.stage.getByTestId('custom-link');
		await expect(a).toHaveText('link');
		await expect(a).toHaveAttribute('data-href', 'https://example.com');
		await expect(h.stage.locator('a[target]')).toHaveCount(0);
	});

	test('a code snippet replaces the block, receiving language and text', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' });
		const c = h.stage.getByTestId('custom-code');
		await expect(c).toHaveAttribute('data-lang', 'ts');
		expect(await c.textContent()).toContain('const long =');
		await expect(h.stage.locator('figure.code, pre')).toHaveCount(0);
	});

	test('code snippets apply inside lists and quotes, and links inside emphasis and link labels', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' }, { props: { text: '- ```py\n  x = 1\n  ```\n\n> ```\n> y\n> ```\n\n*[a](https://x.io)* [*b*](https://y.io) [**c** `d`](https://z.io)' } });
		await expect(h.stage.getByTestId('custom-code')).toHaveCount(2);
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(3);
		await expect(h.stage.locator('pre')).toHaveCount(0);
	});

	test('links inside lists, emphasis and quotes use the override too', async ({ h }) => {
		await h.mount('MarkdownOverrides', { via: 'markdown' }, { props: { text: '- [a](https://x.io)\n\n**[b](https://y.io)**\n\n> [c](mailto:z@x.io)\n\n- x\n  - [d](https://d.io)' } });
		await expect(h.stage.getByTestId('custom-link')).toHaveCount(4);
	});
});

test.describe('Markdown component · code blocks', () => {
	test('highlighted tokens, language label and an accessible scroll region', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2 }, { width: 140 });
		const first = h.stage.locator('figure.code').first();
		await expect(first.locator('.lang')).toHaveText('ts');
		await expect(first.locator('code')).toHaveClass(/language-ts/);
		await expect(first.locator('.tok-keyword')).toHaveText('const');
		await expect(first.locator('.tok-comment')).toHaveText('// note');
		await expect(first.locator('.tok-number')).toHaveText('1');
		expect(await first.locator('code').textContent()).toBe('const a: number = 1; // note');
		const pre = first.locator('pre');
		await expect(pre).toHaveAttribute('role', 'region');
		await expect(pre).toHaveAttribute('aria-label', 'ts code');
		await expect(pre).toHaveAttribute('tabindex', '0');
		await pre.focus();
		expect(await pre.evaluate((el) => document.activeElement === el)).toBe(true);
		const py = h.stage.locator('figure.code').nth(1);
		await expect(py.locator('.lang')).toHaveText('python');
		expect(await py.locator('code').textContent()).toBe('def f(x):\n    return "s"');
		const plain = h.stage.locator('figure.code').nth(2);
		await expect(plain.locator('.lang')).toHaveText('text');
		await expect(plain).toHaveAttribute('data-lang', 'plain');
		expect(await plain.locator('[class^="tok-"]').count()).toBe(0);
		await expect(plain.locator('pre')).toHaveAttribute('aria-label', 'text code');
	});

	test('an empty code block renders an empty, still labelled, block', async ({ h }) => {
		await md(h, '```ts\n```');
		expect(await h.stage.locator('code').textContent()).toBe('');
		await expect(h.stage.locator('.lang')).toHaveText('ts');
	});

	test('blank lines inside code are kept', async ({ h }) => {
		await md(h, '```\na\n\n\nb\n```');
		expect(await h.stage.locator('code').textContent()).toBe('a\n\n\nb');
	});

	test('long lines scroll horizontally inside the block, not the page', async ({ h }) => {
		await h.mount('Markdown', { sample: 'rich', offset: 2 }, { width: 320 });
		const pre = h.stage.locator('pre');
		const m = await pre.evaluate((el) => ({ sw: el.scrollWidth, cw: el.clientWidth, ox: getComputedStyle(el).overflowX, font: getComputedStyle(el.querySelector('code')!).fontFamily }));
		expect(m.sw).toBeGreaterThan(m.cw);
		expect(m.ox).toBe('auto');
		expect(m.font.toLowerCase()).toMatch(/mono|menlo|ui-monospace/);
		expect(await h.stage.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
	});

	test('every highlighted token has a colour that differs from plain text', async ({ h }) => {
		await md(h, '```ts\nconst s = "x"; // c\n```');
		const c = await h.stage.evaluate((el) => {
			const col = (s: string) => getComputedStyle(el.querySelector(s)!).color;
			return { kw: col('.tok-keyword'), str: col('.tok-string'), com: col('.tok-comment'), plain: getComputedStyle(el.querySelector('pre')!).color };
		});
		expect(new Set([c.kw, c.str, c.com, c.plain]).size).toBe(4);
	});

	test('Copy puts the code on the clipboard and says "Copied" in a live region', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2 });
		await h.page.evaluate(() => {
			(window as any).__copied = [];
			(window as any).__realClip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
			Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => { (window as any).__copied.push(t); } } });
		});
		try {
			const block = h.stage.locator('figure.code').first();
			const btn = block.getByRole('button', { name: 'Copy code' });
			const status = block.locator('[role="status"]');
			await expect(status).toHaveText('');
			await expect(btn).toHaveAttribute('aria-label', 'Copy code');
			await btn.click();
			expect(await h.page.evaluate(() => (window as any).__copied)).toEqual(['const a: number = 1; // note']);
			await expect(status).toHaveText('Copied');
			await expect(status).toHaveAttribute('aria-live', 'polite');
			await expect(status).toHaveText('', { timeout: 4000 });
		} finally {
			await h.page.evaluate(() => {
				const real = (window as any).__realClip;
				if (real) Object.defineProperty(navigator, 'clipboard', real);
				else delete (navigator as any).clipboard;
			});
		}
	});

	test('a failed copy is reported, and a second click restarts the message timer', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2 });
		await h.page.evaluate(() => {
			(window as any).__realClip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
			Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } });
		});
		try {
			const block = h.stage.locator('figure.code').first();
			await block.getByRole('button', { name: 'Copy code' }).click();
			await expect(block.locator('[role="status"]')).toHaveText('Copy failed');
			await block.getByRole('button', { name: 'Copy code' }).click();
			await expect(block.locator('[role="status"]')).toHaveText('Copy failed');
		} finally {
			await h.page.evaluate(() => {
				const real = (window as any).__realClip;
				if (real) Object.defineProperty(navigator, 'clipboard', real);
				else delete (navigator as any).clipboard;
			});
		}
	});

	test('the Copy button has a tooltip on focus', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2 });
		await h.stage.locator('figure.code').first().getByRole('button', { name: 'Copy code' }).focus();
		await expect(h.page.getByRole('tooltip')).toHaveText('Copy code');
	});
});

test.describe('syntax colours', () => {
	const NAMES = ['keyword', 'string', 'number', 'comment', 'function', 'type', 'variable', 'constant', 'operator', 'punctuation', 'tag', 'attr', 'regexp'];
	for (const theme of ['light', 'dark'] as const)
		test(`every --tr-syntax-* token reaches 4.5:1 on the code surfaces (${theme})`, async ({ h }) => {
			await h.mount('Markdown', { sample: 'code', offset: 2 });
			await h.theme(theme);
			const vals = await h.stage.evaluate((el, names) => {
				const cs = getComputedStyle(el);
				const get = (n: string) => cs.getPropertyValue(n).trim();
				return { fg: names.map((n) => [n, get(`--tr-syntax-${n}`)]), bg: ['--tr-surface', '--tr-surface-container-low', '--tr-surface-container', '--tr-surface-container-high'].map((n) => get(n)) };
			}, NAMES);
			for (const [name, fg] of vals.fg) {
				expect(fg, `--tr-syntax-${name} is defined`).toMatch(/^#[0-9a-f]{6}$/i);
				for (const bg of vals.bg) {
					const ratio = await h.page.evaluate(([f, b]) => { const { parseHex, contrast } = (window as any).__h.lib.color; return contrast(parseHex(f), parseHex(b)); }, [fg, bg]);
					expect(ratio, `${name} ${fg} on ${bg} in ${theme}`).toBeGreaterThanOrEqual(4.5);
				}
			}
		});

	test('the dark values differ from the light ones', async ({ h }) => {
		await h.mount('Markdown', { sample: 'code', offset: 2 });
		const read = () => h.stage.evaluate((el, n) => getComputedStyle(el).getPropertyValue(`--tr-syntax-${n}`).trim(), 'keyword');
		await h.theme('light');
		const light = await read();
		await h.theme('dark');
		expect(await read()).not.toBe(light);
	});
});
