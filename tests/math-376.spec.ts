import type { Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';
/** The harness's invalid sample (src/harness/components.ts `TEX.invalid`). */
const INVALID = '\\frac{1}{';

// #376: Math (from @ruckc/truss-markdown/math) renders TeX as native MathML through Temml, inline or display, on the server and in the browser,
// with no style attribute in the markup (CSP-safe), an optional accessible name, an error state for bad TeX, LTR on RTL pages, and Markdown's
// opt-in `$…$` / `$$…$$` syntax through its `math` prop.

const MATH = { sample: 'kinematics', display: false, label: false, labels: false };
const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, width?: number) => h.mount('Math', { ...MATH, ...combo }, { props, width });
const md = (h: Harness, text: string, math = true) => h.mount('MarkdownMath', { sample: 'kinematics', math }, { props: { text } });
const parse = (h: Harness, src: string, math = true) => h.lib('markdown.parseMarkdown', src, { math });
const inline = (h: Harness, src: string, math = true) => h.lib('markdown.parseInline', src, { math });
const t = (value: string) => ({ type: 'text', value });
const m = (tex: string, display = false) => ({ type: 'math', tex, display });
/** parseMathML's result, or the message it threw. */
const mathml = (h: Harness, src: string) =>
	h.page.evaluate((s) => {
		try {
			return (window as any).__h.lib.mathml.parseMathML(s);
		} catch (e) {
			return `error: ${(e as Error).message}`;
		}
	}, src);
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';

test.describe('parseMathML · Temml markup to a safe tree', () => {
	test('elements, text and attributes, with entities decoded', async ({ h }) => {
		expect(await mathml(h, '<math display="block" class="tml-display"><mrow><mi mathvariant="normal">&lt;x&amp;&quot;&#x27;&#39;&gt;</mi><mo stretchy="false">&amp;</mo></mrow></math>')).toEqual({
			tag: 'math',
			attrs: { display: 'block', class: 'tml-display' },
			css: '',
			children: [{ tag: 'mrow', attrs: {}, css: '', children: [{ tag: 'mi', attrs: { mathvariant: 'normal' }, css: '', children: [`<x&"''>`] }, { tag: 'mo', attrs: { stretchy: 'false' }, css: '', children: ['&'] }] }]
		});
	});

	test('style: colours become MathML attributes, the root display is dropped, the rest is kept as CSS text', async ({ h }) => {
		const tree = await mathml(h, '<math style="display:block math;"><mi style="color:#ff0000;">x</mi><mrow mathbackground="#ff0000" style="padding:0.3em;"><mtext style="background-color: blue; ;junk; COLOR: green">a</mtext></mrow><mi mathcolor="blue" style="color:red">y</mi><mtd style="padding-left:0em;padding-right:0em;display:none"></mtd></math>');
		expect(tree.css).toBe('');
		expect(tree.children[0]).toEqual({ tag: 'mi', attrs: { mathcolor: '#ff0000' }, css: '', children: ['x'] });
		expect(tree.children[1].attrs).toEqual({ mathbackground: '#ff0000' });
		expect(tree.children[1].css).toBe('padding: 0.3em');
		expect(tree.children[1].children[0].attrs).toEqual({ mathbackground: 'blue', mathcolor: 'green' });
		// an attribute already written wins over the style
		expect(tree.children[2].attrs).toEqual({ mathcolor: 'blue' });
		// `display` is only dropped on the root
		expect(tree.children[3].css).toBe('padding-left: 0em; padding-right: 0em; display: none');
	});

	test('event handlers, links and namespaces are dropped; elements other than MathML are unwrapped', async ({ h }) => {
		const tree = await mathml(h, '<math xmlns="http://www.w3.org/1998/Math/MathML" onclick="alert(1)"><mi href="javascript:alert(1)" xlink:href="x" src="x" ONLOAD="x" data-x="1">a</mi><mtext><span class="tml-eqn">(1)</span></mtext><a href="https://x.io"><mi>b</mi></a></math>');
		expect(tree.attrs).toEqual({});
		expect(tree.children[0].attrs).toEqual({ 'data-x': '1' });
		expect(tree.children[1]).toEqual({ tag: 'mtext', attrs: {}, css: '', children: ['(1)'] });
		expect(tree.children[2]).toEqual({ tag: 'mi', attrs: {}, css: '', children: ['b'] });
	});

	test('anything but one well-formed <math> element throws', async ({ h }) => {
		for (const bad of ['', 'x', '<mrow></mrow>', '<math></math><math></math>', '<math>', '<math></mrow></math>', '</math>', '<math><</math>', '<math></math>tail', '<math><mi a=1></mi></math>'])
			expect(await mathml(h, bad), bad).toMatch(/^error: /);
	});
});

test.describe('texToMathML', () => {
	test('converts TeX, inline or display, and reports a parse error instead of throwing', async ({ h }) => {
		const ok = await h.lib('tex.texToMathML', 'v = v_0 + at');
		expect(ok.error).toBeUndefined();
		expect(ok.tree.tag).toBe('math');
		expect(ok.tree.attrs.display).toBeUndefined();
		expect((await h.lib('tex.texToMathML', 'v', true)).tree.attrs.display).toBe('block');
		expect(await h.lib('tex.texToMathML', '\\frac{1}{')).toEqual({ error: expect.stringMatching(/^Unexpected end of input/) });
		// trust stays off: links, classes, ids and styles from the TeX are refused
		for (const tex of ['\\href{https://x.io}{x}', '\\url{https://x.io}', '\\class{c}{x}', '\\style{color:red}{x}', '\\includegraphics{x.png}']) expect((await h.lib('tex.texToMathML', tex)).error, tex).toBeTruthy();
		// a macro loop ends in an error, not a hang
		expect((await h.lib('tex.texToMathML', '\\def\\a{\\a}\\a')).error).toMatch(/expansions/i);
	});
});

test.describe('Math · rendering', () => {
	test('inline: a MathML <math> inside a left-to-right span, with nothing but MathML inside', async ({ h }) => {
		await mount(h);
		const root = h.stage.locator('.math');
		await expect(root).toHaveAttribute('dir', 'ltr');
		await expect(root).not.toHaveClass(/block/);
		const info = await root.evaluate((el) => {
			const math = el.querySelector('math')!;
			return { ns: math.namespaceURI, display: math.getAttribute('display'), all: [...math.querySelectorAll('*')].every((e) => e.namespaceURI === 'http://www.w3.org/1998/Math/MathML'), styled: el.querySelectorAll('[style]').length, text: math.textContent, inline: getComputedStyle(el).display };
		});
		expect(info).toEqual({ ns: MATHML_NS, display: null, all: true, styled: 0, text: 'x=x0+v0t+12at2', inline: 'inline' });
		await expect(h.stage.getByRole('math')).toBeVisible();
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
		expect(h.errors).toEqual([]);
	});

	test('display: a block in display style; the root display attribute renders block math', async ({ h }) => {
		await mount(h, { display: true });
		const root = h.stage.locator('.math');
		await expect(root).toHaveClass(/block/);
		const m = await root.evaluate((el) => ({ display: getComputedStyle(el).display, math: el.querySelector('math')!.getAttribute('display'), mathDisplay: getComputedStyle(el.querySelector('math')!).display }));
		expect(m).toEqual({ display: 'block', math: 'block', mathDisplay: 'block math' });
		// it fits: no tab stop, no region
		await expect(root).not.toHaveAttribute('tabindex');
		await expect(root).not.toHaveAttribute('role');
		expect(await h.axe()).toEqual([]);
	});

	test('a display formula wider than its column scrolls and becomes a named, focusable region', async ({ h }) => {
		await mount(h, { sample: 'wide', display: true }, {}, 240);
		const region = h.stage.getByRole('region', { name: 'Equation' });
		await expect(region).toHaveAttribute('tabindex', '0');
		expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		expect(await h.axe()).toEqual([]);
		// the label prop names both the formula and the region
		await mount(h, { sample: 'wide', display: true, label: true }, {}, 240);
		await expect(h.stage.getByRole('region', { name: 'Position after t seconds' })).toBeVisible();
		// an inline formula never becomes a region
		await mount(h, { sample: 'wide' }, {}, 240);
		await expect(h.stage.getByRole('region')).toHaveCount(0);
	});

	test('label overrides the accessible name of the formula', async ({ h }) => {
		await mount(h, { label: true });
		await expect(h.stage.locator('math')).toHaveAttribute('aria-label', 'Position after t seconds');
		await expect(h.stage.getByRole('math', { name: 'Position after t seconds' })).toBeVisible();
		await mount(h);
		await expect(h.stage.locator('math')).not.toHaveAttribute('aria-label');
	});

	test('Temml styles arrive through the CSSOM: aligned columns lose their cell padding, \\boxed gets its frame', async ({ h }) => {
		await mount(h, { sample: 'aligned', display: true });
		const m = await h.stage.evaluate((el) => {
			const td = el.querySelector('mtd')!;
			const box = [...el.querySelectorAll('mrow')].find((r) => (r as MathMLElement).style.border)!;
			return { tdPad: getComputedStyle(td).paddingLeft, align: getComputedStyle(td).textAlign, border: getComputedStyle(box).borderTopStyle, borderColor: getComputedStyle(box).borderTopColor, color: getComputedStyle(box).color, rows: el.querySelectorAll('mtr').length };
		});
		expect(m.tdPad).toBe('0px');
		expect(m.align).toBe('right');
		expect(m.border).toBe('solid');
		expect(m.borderColor).toBe(m.color); // currentColor, so it follows the theme
		expect(m.rows).toBe(3);
		expect(await h.axe()).toEqual([]);
	});

	test('colours: the formula takes the text colour; \\color and \\rule work without inline styles', async ({ h }) => {
		await mount(h, {}, { tex: '{\\color{red} v} = a \\rule{1em}{1em}' });
		const m = await h.stage.evaluate((el) => {
			const [mi] = el.querySelectorAll('mi');
			const space = el.querySelector('mspace')!;
			return { parent: getComputedStyle(el).color, math: getComputedStyle(el.querySelector('math')!).color, red: getComputedStyle(mi).color, attr: mi.getAttribute('mathcolor') ?? mi.parentElement!.getAttribute('mathcolor'), rule: getComputedStyle(space).backgroundColor, styled: el.querySelectorAll('[style]').length };
		});
		expect(m.math).toBe(m.parent);
		expect(m.red).toBe('rgb(255, 0, 0)');
		expect(m.attr).toBe('#ff0000');
		expect(m.rule).toBe(m.parent);
		expect(m.styled).toBe(0);
		await h.theme('dark');
		expect(await h.stage.evaluate((el) => getComputedStyle(el.querySelector('mspace')!).backgroundColor === getComputedStyle(el).color)).toBe(true);
	});

	test('stays left to right on a right-to-left page', async ({ h }) => {
		await h.page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
		try {
			await mount(h, { display: true });
			const dir = await h.stage.evaluate((el) => ({ page: getComputedStyle(el).direction, math: getComputedStyle(el.querySelector('math')!).direction, mi: getComputedStyle(el.querySelector('mi')!).direction }));
			expect(dir).toEqual({ page: 'rtl', math: 'ltr', mi: 'ltr' });
			// the first symbol (x) is drawn left of the last one (the exponent)
			const [first, last] = await h.stage.evaluate((el) => [el.querySelector('mi')!.getBoundingClientRect().left, [...el.querySelectorAll('mn')].at(-1)!.getBoundingClientRect().left]);
			expect(first).toBeLessThan(last);
		} finally {
			await h.page.evaluate(() => document.documentElement.removeAttribute('dir'));
		}
	});

	test('class and rest attributes reach the root; a new tex re-renders', async ({ h }) => {
		await h.mount('Math', MATH, { props: { class: 'extra', id: 'eq', tex: 'a' }, bind: ['tex'] });
		await expect(h.stage.locator('#eq')).toHaveClass(/math.*extra/);
		await expect(h.stage.locator('mi')).toHaveText('a');
		await h.set('tex', 'b+c');
		await expect(h.stage.locator('mi')).toHaveText(['b', 'c']);
		await h.set('tex', '\\frac{');
		await expect(h.stage.locator('#eq')).toHaveClass(/error/);
		await h.set('tex', 'd');
		await expect(h.stage.locator('mi')).toHaveText('d');
	});
});

test.describe('Math · bad TeX', () => {
	test('shows the source in an error state, with the reason as a tooltip, and never throws', async ({ h }) => {
		await mount(h, { sample: 'invalid' });
		const root = h.stage.locator('.math');
		await expect(root).toHaveClass(/error/);
		await expect(root.locator('math')).toHaveCount(0);
		await expect(root.locator('code')).toHaveText(INVALID);
		await expect(root).toHaveText(`Invalid TeX ${INVALID}`);
		await expect(root).toHaveAttribute('title', /^Unexpected end of input/);
		await expect(root.locator('.tr-visually-hidden')).toHaveText('Invalid TeX ');
		const c = await root.evaluate((el) => {
			const code = el.querySelector('code')!;
			const probe = document.createElement('span');
			probe.style.color = 'var(--tr-danger)';
			el.append(probe);
			const danger = getComputedStyle(probe).color;
			probe.remove();
			return { color: getComputedStyle(code).color, danger, line: getComputedStyle(code).textDecorationLine, style: getComputedStyle(code).textDecorationStyle };
		});
		expect(c.color).toBe(c.danger);
		expect(c).toMatchObject({ line: 'underline', style: 'wavy' });
		expect(h.errors).toEqual([]);
		expect(await h.axe()).toEqual([]);
	});

	test('display: the error state is a centred block that wraps', async ({ h }) => {
		await mount(h, { sample: 'invalid', display: true });
		const root = h.stage.locator('.math');
		await expect(root).toHaveClass(/error/);
		expect(await root.evaluate((el) => [getComputedStyle(el).display, getComputedStyle(el).textAlign, getComputedStyle(el).overflowX])).toEqual(['block', 'center', 'visible']);
	});

	test('French labels for the error state and the region; configureLabels-style partial overrides', async ({ h }) => {
		await mount(h, { sample: 'invalid', labels: true });
		await expect(h.stage.locator('.tr-visually-hidden')).toHaveText(`${FR.Math.invalid} `);
		await mount(h, { sample: 'wide', display: true, labels: true }, {}, 240);
		await expect(h.stage.getByRole('region', { name: FR.Math.equation })).toBeVisible();
		await mount(h, { sample: 'invalid' }, { labels: { invalid: 'Bad' } });
		await expect(h.stage.locator('.tr-visually-hidden')).toHaveText('Bad ');
	});
});

test.describe('Markdown · math syntax', () => {
	test('off by default: dollars are text, \\$ stays as written', async ({ h }) => {
		await md(h, 'Speed $v$ and $$x$$, \\$5.\n\n$$\ny\n$$\n\n```math\nF\n```', false);
		await expect(h.stage.locator('.math')).toHaveCount(0);
		await expect(h.stage.locator('p').first()).toHaveText('Speed $v$ and $$x$$, \\$5.');
		await expect(h.stage.locator('figure.code')).toHaveCount(1);
		expect(await parse(h, '$x$', false)).toEqual([{ type: 'paragraph', children: [t('$x$')] }]);
		expect(await h.lib('markdown.parseMarkdown', '$x$ \\$')).toEqual([{ type: 'paragraph', children: [t('$x$ \\$')] }]);
	});

	test('with math: inline, display within a line, display blocks and math fences', async ({ h }) => {
		await h.mount('MarkdownMath', { sample: 'kinematics', math: true });
		const md = h.stage.locator('.md');
		await expect(md.locator('p .math:not(.block)')).toHaveCount(5);
		await expect(md.locator('p .math.block')).toHaveCount(1); // $$v = v_0 + a t$$ within the paragraph
		await expect(md.locator(':scope > .math.block.md-math')).toHaveCount(2); // the $$ block and the ```math fence
		await expect(md.locator(':scope > .md-math').first().locator('math')).toHaveAttribute('display', 'block');
		expect(await md.locator(':scope > .md-math').first().evaluate((el) => getComputedStyle(el).marginBottom)).not.toBe('0px');
		await expect(md.locator('figure.code')).toHaveCount(0);
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
	});

	test('prices are not math; \\$ is a literal dollar', async ({ h }) => {
		await h.mount('MarkdownMath', { sample: 'currency', math: true });
		await expect(h.stage.locator('.math')).toHaveCount(1);
		await expect(h.stage.locator('.math mi')).toHaveText('x');
		expect(await h.stage.locator('p').evaluate((p) => p.textContent!.replace(/x(?= is fine)/, '[x]'))).toBe('Parts cost $5 and $10, or $15 together; [x] is fine, $ 5 is not math, and neither is 5$.');
	});

	test('a bad formula in Markdown shows its source and the rest still renders', async ({ h }) => {
		await md(h, 'Before $\\frac{1}{$ after.\n\n$$\n\\begin{aligned}\n$$');
		await expect(h.stage.locator('.math.error')).toHaveCount(2);
		await expect(h.stage.locator('p')).toContainText('Before');
		await expect(h.stage.locator('p')).toContainText('after.');
		expect(h.errors).toEqual([]);
	});
});

test.describe('markdown parser · math', () => {
	test('inline: Pandoc rules for $', async ({ h }) => {
		expect(await inline(h, '$x$')).toEqual([m('x')]);
		expect(await inline(h, 'a $x^2$ b')).toEqual([t('a '), m('x^2'), t(' b')]);
		expect(await inline(h, '$5 and $10')).toEqual([t('$5 and $10')]);
		expect(await inline(h, '$5/$6')).toEqual([t('$5/$6')]); // a closing $ followed by a digit
		expect(await inline(h, '$ x$')).toEqual([t('$ x$')]); // an opening $ followed by a space
		expect(await inline(h, '$x $')).toEqual([t('$x $')]); // a closing $ after a space
		expect(await inline(h, 'cost: 5$')).toEqual([t('cost: 5$')]);
		expect(await inline(h, 'a $')).toEqual([t('a $')]);
		expect(await inline(h, '$x')).toEqual([t('$x')]);
		expect(await inline(h, '$a\\$b$')).toEqual([m('a\\$b')]); // an escaped dollar inside math
		expect(await inline(h, '$\\$')).toEqual([t('$$')]); // no closer: the escape still applies
		expect(await inline(h, '\\$x\\$')).toEqual([t('$x$')]);
		expect(await inline(h, '\\*a\\* \\$')).toEqual([t('*a* $')]);
	});

	test('inline: $$…$$ is display math within a line', async ({ h }) => {
		expect(await inline(h, 'so $$ v = at $$ ok')).toEqual([t('so '), m('v = at', true), t(' ok')]);
		expect(await inline(h, '$$a$b$$')).toEqual([m('a$b', true)]);
		expect(await inline(h, '$$a\\$$$')).toEqual([m('a\\$', true)]);
		expect(await inline(h, '$$ $$')).toEqual([t('$$ $$')]);
		expect(await inline(h, '$$$$')).toEqual([t('$$$$')]);
		expect(await inline(h, '$$x')).toEqual([t('$$x')]);
		expect(await inline(h, '$$x$')).toEqual([t('$'), m('x')]); // no closing $$: the second $ opens inline math
	});

	test('inline: code wins over math, and math works inside emphasis, links and other inline nodes', async ({ h }) => {
		expect(await inline(h, '`$x$` $y$')).toEqual([{ type: 'code', value: '$x$' }, t(' '), m('y')]);
		expect(await inline(h, '$`x`$')).toEqual([m('`x`')]);
		expect(await inline(h, '**$x$** *$y$* ~~$z$~~')).toEqual([{ type: 'strong', children: [m('x')] }, t(' '), { type: 'em', children: [m('y')] }, t(' '), { type: 'del', children: [m('z')] }]);
		expect(await inline(h, '[$a$](https://x.io)')).toEqual([{ type: 'link', href: 'https://x.io', children: [m('a')] }]);
	});

	test('blocks: $$ on one line, over several lines, and as a fence', async ({ h }) => {
		expect(await parse(h, '$$x = 1$$')).toEqual([{ type: 'math', tex: 'x = 1' }]);
		expect(await parse(h, '  $$ x $$  ')).toEqual([{ type: 'math', tex: 'x' }]);
		expect(await parse(h, '$$\nx = 1\ny = 2\n$$\nafter')).toEqual([{ type: 'math', tex: 'x = 1\ny = 2' }, { type: 'paragraph', children: [t('after')] }]);
		expect(await parse(h, '$$ a\nb $$')).toEqual([{ type: 'math', tex: 'a\nb' }]);
		expect(await parse(h, '```math\nF = ma\n```\n~~~Math\nx\n~~~')).toEqual([{ type: 'math', tex: 'F = ma' }, { type: 'math', tex: 'x' }]);
		expect(await parse(h, '```math\nF\n```', false)).toEqual([{ type: 'code', lang: 'math', text: 'F' }]);
	});

	test('blocks: what is not a display block', async ({ h }) => {
		const para = (...children: unknown[]) => [{ type: 'paragraph', children }];
		// unterminated: text, and the rest of the message is not swallowed
		expect(await parse(h, '$$\nx\n\ny')).toEqual([{ type: 'paragraph', children: [t('$$'), { type: 'br' }, t('x')] }, { type: 'paragraph', children: [t('y')] }]);
		expect(await parse(h, '$$\nx')).toEqual(para(t('$$'), { type: 'br' }, t('x')));
		// empty
		expect(await parse(h, '$$\n$$')).toEqual(para(t('$$'), { type: 'br' }, t('$$')));
		// two formulas, or text after the formula: a paragraph with inline display math
		expect(await parse(h, '$$a$$ and $$b$$')).toEqual(para(m('a', true), t(' and '), m('b', true)));
		expect(await parse(h, '$$a$$ text')).toEqual(para(m('a', true), t(' text')));
		expect(await parse(h, '$$\na $$ b\n$$')).toEqual(para(t('$$'), { type: 'br' }, t('a $$ b'), { type: 'br' }, t('$$')));
		expect(await parse(h, '    $$x$$')).toEqual(para(m('x', true)));
	});

	test('a display block interrupts a paragraph and a table; it works in lists and quotes', async ({ h }) => {
		expect(await parse(h, 'We have\n$$\nx\n$$\nso')).toEqual([{ type: 'paragraph', children: [t('We have')] }, { type: 'math', tex: 'x' }, { type: 'paragraph', children: [t('so')] }]);
		// a $$ line that is not a block stays in the paragraph
		expect(await parse(h, 'a\n$$b$$ c')).toEqual([{ type: 'paragraph', children: [t('a'), { type: 'br' }, m('b', true), t(' c')] }]);
		const table = await parse(h, '| v |\n|--|\n| $at$ |\n$$x$$');
		expect(table).toEqual([{ type: 'table', align: [null], head: [[t('v')]], rows: [[[m('at')]]] }, { type: 'math', tex: 'x' }]);
		expect(await parse(h, '- $a$\n  $$\n  b\n  $$')).toEqual([{ type: 'list', ordered: false, start: 1, items: [{ type: 'listItem', children: [m('a')], blocks: [{ type: 'math', tex: 'b' }] }] }]);
		expect(await parse(h, '> $$x$$\n> $y$')).toEqual([{ type: 'blockquote', children: [{ type: 'math', tex: 'x' }, { type: 'paragraph', children: [m('y')] }] }]);
		expect(await parse(h, '# $E = mc^2$')).toEqual([{ type: 'heading', level: 1, children: [m('E = mc^2')] }]);
	});
});

test.describe('Math · strict CSP (#251)', () => {
	type Violation = { directive: string; file: string; sample: string };
	const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
	const open = async (page: Page) => {
		await page.addInitScript(() => {
			(window as unknown as { __v: Violation[] }).__v = [];
			document.addEventListener('securitypolicyviolation', (e) => (window as unknown as { __v: Violation[] }).__v.push({ directive: e.effectiveDirective, file: e.sourceFile, sample: e.sample }));
		});
		const res = await page.goto(`${base}/__csp-math/`);
		expect((await res!.allHeaders())['content-security-policy']).toMatch(/style-src 'self' 'nonce-/);
		return res!;
	};

	test('server markup has no style attribute and renders MathML before any script runs', async ({ browser }) => {
		const ctx = await browser.newContext({ javaScriptEnabled: false });
		const page = await ctx.newPage();
		try {
			const res = await open(page);
			const html = await res.text();
			const root = html.slice(html.indexOf('data-testid="math-csp"'));
			expect(root).toContain('<math');
			expect(root).toContain('mathcolor="#ff0000"');
			expect(root).not.toMatch(/\sstyle=/);
			await expect(page.locator('math')).toHaveCount(6);
			await expect(page.locator('.math.error code')).toHaveText('\\frac{1}{');
			expect(await page.locator('[data-testid=aligned] math').evaluate((e) => getComputedStyle(e).display)).toBe('block math');
		} finally {
			await ctx.close();
		}
	});

	test('hydrated: no security-policy violation, and the Temml styles are applied through the CSSOM', async ({ browser }) => {
		const ctx = await browser.newContext();
		const page = await ctx.newPage();
		try {
			await open(page);
			await expect(page.locator('[data-testid=math-csp] math')).toHaveCount(6);
			await page.waitForFunction(() => !!document.querySelector('[data-testid=aligned] mtd[style]'));
			expect(await page.locator('[data-testid=aligned] mtd').first().evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('0px');
			expect(await page.locator('[data-testid=styled] mrow[mathbackground]').evaluate((e) => getComputedStyle(e).paddingTop)).not.toBe('0px');
			await page.waitForTimeout(300);
			const all: Violation[] = await page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);
			// SvelteKit's own #svelte-announcer is the one report allowed (see csp-251.spec.ts)
			expect(all.filter((v) => !(v.directive === 'style-src-attr' && (v.file === '' || /\.vite\/deps\//.test(v.file))))).toEqual([]);
			expect(all.length).toBeLessThanOrEqual(1);
		} finally {
			await ctx.close();
		}
	});
});
