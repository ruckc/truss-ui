import type { Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';
import { BLOCKS, INLINE, MATHML, OFF } from './math-376-cases';
/** The harness's invalid sample (src/harness/components.ts `TEX.invalid`). */
const INVALID = '\\frac{1}{';

// #376: TeX (also exported as Math, from @ruckc/truss-markdown/math) renders TeX as native MathML through Temml, inline or display, on the
// server and in the browser, with no style attribute in the markup (CSP-safe), an optional accessible name, an error state for bad TeX,
// LTR on RTL pages, and Markdown's opt-in math syntax through its `math` prop. The pure functions (the parser's math rules, parseMathML,
// texToMathML) are tested in tests-jsdom/math-376.test.ts; this spec covers the rendering, CSP and accessibility, and replays the case
// tables in the browser bundle so the merged coverage report counts them.

const MATH = { sample: 'kinematics', display: false, label: false, labels: false };
const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, width?: number) => h.mount('Math', { ...MATH, ...combo }, { props, width });
const md = (h: Harness, text: string, math = true) => h.mount('MarkdownMath', { sample: 'kinematics', math }, { props: { text } });
const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';

test.describe('pure math functions in the browser bundle', () => {
	test('the case tables of tests/math-376-cases.ts give the same results here', async ({ h }) => {
		for (const [src, nodes] of INLINE) expect(await h.lib('markdown.parseInline', src, { math: true }), src).toEqual(nodes);
		for (const [src, blocks] of BLOCKS) expect(await h.lib('markdown.parseMarkdown', src, { math: true }), src).toEqual(blocks);
		for (const [src, blocks] of OFF) expect(await h.lib('markdown.parseMarkdown', src), src).toEqual(blocks);
		for (const [markup, expected] of MATHML) {
			const got = await h.page.evaluate((s) => {
				try {
					return (window as any).__h.lib.mathml.parseMathML(s);
				} catch {
					return 'throws';
				}
			}, markup);
			expect(got, markup).toEqual(expected);
		}
		expect((await h.lib('tex.texToMathML', 'x^^')).error).toBe("Expected group after '^' at position 2");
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
			return { ns: math.namespaceURI, display: math.getAttribute('display'), all: [...math.querySelectorAll('*')].every((e) => e.namespaceURI === 'http://www.w3.org/1998/Math/MathML'), styled: el.querySelectorAll('[style]').length, text: math.textContent, box: getComputedStyle(el).display, overflow: getComputedStyle(el).overflow };
		});
		expect(info).toEqual({ ns: MATHML_NS, display: null, all: true, styled: 0, text: 'x=x0+v0t+12at2', box: 'inline-block', overflow: 'clip' });
		await expect(h.stage.getByRole('math')).toBeVisible();
		expect(await h.audit()).toEqual([]);
		expect(await h.axe()).toEqual([]);
		expect(h.errors).toEqual([]);
	});

	test('inline: the clipped box keeps the formula on the text baseline', async ({ h }) => {
		await md(h, 'Here $x$ sits on the line.');
		const [clipped, plain] = await h.stage.evaluate(async (el) => {
			const mi = el.querySelector('mi')!;
			const before = mi.getBoundingClientRect().top;
			// the same formula as a plain inline box, as it would be without the clip
			const style = document.createElement('style');
			style.textContent = '.math.math.math { display: inline; overflow: visible; }';
			document.head.append(style);
			const after = mi.getBoundingClientRect().top;
			style.remove();
			return [before, after];
		});
		expect(clipped).toBe(plain);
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

	test('a display formula wider than its column scrolls and becomes a focusable region named Equation', async ({ h }) => {
		await mount(h, { sample: 'wide', display: true }, {}, 240);
		const region = h.stage.getByRole('region', { name: 'Equation' });
		await expect(region).toHaveAttribute('tabindex', '0');
		expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
		expect(await h.axe()).toEqual([]);
		// with a label, the formula carries it and the region is still "Equation", so the name is not announced twice
		await mount(h, { sample: 'wide', display: true, label: true }, {}, 240);
		await expect(h.stage.getByRole('region', { name: 'Equation' })).toBeVisible();
		await expect(h.stage.getByRole('math', { name: 'Position after t seconds' })).toBeVisible();
		await expect(h.stage.getByRole('region', { name: 'Position after t seconds' })).toHaveCount(0);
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

	test('Temml fixed styles are scoped classes: aligned columns lose their padding and align on =, \\boxed gets its frame, with no CSSOM', async ({ h }) => {
		await mount(h, { sample: 'aligned', display: true });
		const m = await h.stage.evaluate((el) => {
			const [right, left] = el.querySelectorAll('mtd');
			const box = el.querySelector('[class*=tml-s-border-1px-solid]')!;
			const edge = (e: Element) => e.getBoundingClientRect();
			return {
				pad: getComputedStyle(right).paddingLeft,
				// the cell contents meet at the = sign: right-aligned, then left-aligned
				rightGap: Math.round(edge(right).right - edge(right.firstElementChild!).right),
				leftGap: Math.round(edge(left.firstElementChild!).left - edge(left).left),
				border: getComputedStyle(box).borderTopStyle,
				borderColor: getComputedStyle(box).borderTopColor,
				color: getComputedStyle(box).color,
				rows: el.querySelectorAll('mtr').length,
				styled: el.querySelectorAll('[style]').length
			};
		});
		expect(m).toMatchObject({ pad: '0px', rightGap: 0, leftGap: 0, border: 'solid', rows: 3, styled: 0 });
		expect(m.borderColor).toBe(m.color); // currentColor, so it follows the theme
		expect(await h.axe()).toEqual([]);
	});

	test('every fixed-declaration class computes as the declaration it replaces', async ({ h }) => {
		await mount(h);
		const diffs = await h.stage.evaluate((el) => {
			const { FIXED, fixedClass } = (window as any).__h.lib.mathml as { FIXED: string[]; fixedClass: (d: string) => string };
			const math = el.querySelector('math')!;
			const make = () => math.appendChild(document.createElementNS('http://www.w3.org/1998/Math/MathML', 'mrow')) as MathMLElement;
			const out: string[] = [];
			for (const decl of FIXED) {
				const byClass = make();
				byClass.setAttribute('class', fixedClass(decl));
				const byStyle = make();
				byStyle.style.cssText = decl;
				const longhands = [...byStyle.style];
				if (!longhands.length) out.push(`${decl}: not a declaration`);
				// text-align: left is also -webkit-left, which a MathML cell in Chromium follows
				const same = (p: string) => getComputedStyle(byClass).getPropertyValue(p).replace('-webkit-left', 'left') === getComputedStyle(byStyle).getPropertyValue(p);
				for (const p of longhands) if (!same(p)) out.push(`${decl} (${p})`);
				byClass.remove();
				byStyle.remove();
			}
			return out;
		});
		expect(diffs).toEqual([]);
	});

	test('automatic equation numbers count up; \\nonumber and \\tag are respected', async ({ h }) => {
		await mount(h, { display: true }, { tex: '\\begin{align} x &= x_0 + v_0 t \\\\ v &= v_0 + a t \\nonumber \\\\ a &= \\text{const} \\end{align}' });
		const numbers = await h.stage.evaluate((el) => [...el.querySelectorAll('mtext.tml-eqn')].map((e) => ({ content: getComputedStyle(e, '::before').content, width: e.getBoundingClientRect().width })));
		expect(numbers).toHaveLength(2);
		for (const n of numbers) {
			expect(n.content).toContain('counter(tr-math-eqn)');
			expect(n.width).toBeGreaterThan(8); // "(1)" and "(2)" take room
		}
		await mount(h, { display: true }, { tex: 'F = ma \\tag{N2}' });
		await expect(h.stage.locator('mtext.tml-eqn')).toHaveCount(0);
		await expect(h.stage.locator('math')).toContainText('(N2)');
	});

	test('\\cancel, \\sout, \\fbox and \\overline are drawn by CSS on plain MathML Core elements', async ({ h }) => {
		await mount(h, {}, { tex: '\\cancel{a} + \\sout{b} + \\fbox{c} + \\overline{d}' });
		const m = await h.stage.evaluate((el) => {
			const strikes = [...el.querySelectorAll('.tml-cancel')].map((s) => s.getBoundingClientRect()).map((r) => r.width * r.height);
			const over = el.querySelector('.tml-overline')!;
			return { menclose: el.querySelectorAll('menclose').length, strikes, fbox: getComputedStyle(el.querySelector('.tml-fbox')!).borderTopStyle, over: getComputedStyle(over).borderTopStyle, rule: getComputedStyle(over.lastElementChild!).color };
		});
		expect(m.menclose).toBe(0);
		expect(m.strikes).toHaveLength(2);
		for (const area of m.strikes) expect(area).toBeGreaterThan(0);
		expect(m).toMatchObject({ fbox: 'solid', over: 'solid', rule: 'rgba(0, 0, 0, 0)' });
	});

	test('nothing of an ordinary inline formula is clipped, however tall or wide', async ({ h }) => {
		for (const tex of ['\\frac{a+b}{c^2}', '\\int_0^\\infty e^{-x^2}\\,dx', '\\widehat{xyz} + \\hat{A}', '\\sum_{i=0}^{n} i^2', `x = ${Array.from({ length: 40 }, (_, k) => `a_{${k}}`).join(' + ')}`]) {
			await mount(h, {}, { tex }, 240);
			const m = await h.stage.evaluate((el) => {
				const box = el.querySelector('.math')!.getBoundingClientRect();
				const out = [...el.querySelectorAll('math, math *')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5));
				const math = el.querySelector('math')!.getBoundingClientRect();
				return { out: out.length, box: box.width, math: math.width, stage: el.getBoundingClientRect().width };
			});
			expect(m.out, tex).toBe(0);
			// the box is as wide as the formula: a long one runs past its column instead of being cut
			expect(m.box, tex).toBeGreaterThanOrEqual(m.math);
		}
		// the long one is wider than its 240px column, and all of it is there
		expect(await h.stage.evaluate((el) => el.querySelector('.math')!.getBoundingClientRect().width)).toBeGreaterThan(240);
	});

	test('an oversized or far-shifted formula stays inside its box', async ({ h }) => {
		for (const tex of ['\\rule{100000em}{100000em}', 'a \\raisebox{-1000em}{\\colorbox{red}{x}} b', 'a \\kern-500em \\colorbox{red}{b}', '\\colorbox{red}{\\rule{1000em}{1em}}']) {
			await mount(h, {}, { tex }, 400);
			const m = await h.stage.evaluate((el) => {
				const box = el.querySelector('.math')!.getBoundingClientRect();
				const stage = el.getBoundingClientRect();
				const fs = parseFloat(getComputedStyle(el.querySelector('math')!).fontSize);
				// points of the stage outside the box (beyond the 0.25em clip margin) show the page, not the formula
				const hits: string[] = [];
				for (const [x, y] of [[stage.left + 2, box.bottom + fs], [box.right + fs, box.top + 2], [stage.left + 2, box.top - fs], [box.left - fs, box.top + 2]]) {
					const at = document.elementFromPoint(x, y);
					if (at?.closest('.math')) hits.push(`${x},${y}`);
				}
				return { width: box.width, height: box.height, stage: stage.width, fs, hits };
			});
			expect(m.hits, tex).toEqual([]);
			// bounded: lengths stop at about 30em (the box is as wide as the formula, so it may be wider than its column)
			expect(m.width, tex).toBeLessThan(32 * m.fs);
			expect(m.height, tex).toBeLessThan(32 * m.fs);
		}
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

	test('a new tex leaves no stale styles: the CSSOM declarations and classes of the old formula go', async ({ h }) => {
		await h.mount('Math', MATH, { props: { tex: '\\boxed{a \\kern-0.5em b}' }, bind: ['tex'] });
		const styled = () => h.stage.evaluate((el) => [...el.querySelectorAll('[style], [class*=tml-s-]')].map((e) => `${e.tagName} ${e.getAttribute('style') ?? ''} ${e.getAttribute('class') ?? ''}`.trim()));
		await expect.poll(styled).toEqual([expect.stringMatching(/tml-s-border-1px-solid/), expect.stringMatching(/margin-left: -0\.5em/)]);
		await h.set('tex', 'x');
		await expect(h.stage.locator('mi')).toHaveText('x');
		expect(await styled()).toEqual([]);
		await h.set('tex', 'a \\kern-0.5em b');
		await expect.poll(styled).toEqual([expect.stringMatching(/margin-left: -0\.5em/)]);
		await h.set('tex', 'a b');
		await expect(h.stage.locator('mi')).toHaveText(['a', 'b']);
		expect(await styled()).toEqual([]);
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

	test('the tooltip is the first line of the reason, without the combining underline under the source', async ({ h }) => {
		await mount(h, {}, { tex: 'x^^' });
		await expect(h.stage.locator('.math.error')).toHaveAttribute('title', "Expected group after '^' at position 2");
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
	test('off by default: dollars and \\( are text, \\$ stays as written', async ({ h }) => {
		await md(h, 'Speed $v$ and $$x$$, \\$5, \\(y\\).\n\n$$\ny\n$$\n\n```math\nF\n```', false);
		await expect(h.stage.locator('.math')).toHaveCount(0);
		await expect(h.stage.locator('p').first()).toHaveText('Speed $v$ and $$x$$, \\$5, (y).');
		await expect(h.stage.locator('figure.code')).toHaveCount(1);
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

	test('math before emphasis and code, over a line break, in table cells, and with \\(…\\) and \\[…\\]', async ({ h }) => {
		await md(h, '*the product $a*b$ is* and $a `b$ c`\n\nSpeed $v_0 +\na t$ now, \\(x\\) and\n\\[\nE = mc^2\n\\]\n\n| norm | abs |\n|--|--|\n| $\\|v\\|$ | $|x|$ |');
		const root = h.stage.locator('.md');
		await expect(root.locator('em .math')).toHaveCount(1);
		await expect(root.locator('em')).toHaveText(/^the product a.b is$/);
		await expect(root.locator('p code')).toHaveCount(0);
		await expect(root.locator('p').nth(1).locator('.math')).toHaveCount(2);
		await expect(root.locator(':scope > .math.block')).toHaveCount(1);
		await expect(root.locator('td .math')).toHaveCount(2);
		await expect(root.locator('td').nth(1)).toHaveText('|x|');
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
	/** The <math> elements of the page: one inline (the other is bad TeX), aligned, styled, two numbered, live, three in the Markdown and one in each numbered Markdown. */
	const COUNT = 11;

	test('equation numbers start from (1) in each Markdown message and in each formula outside Markdown', async ({ browser }) => {
		const ctx = await browser.newContext();
		const page = await ctx.newPage();
		try {
			await open(page);
			// the counter is generated content, which no API reads: a probe style (with the page nonce) draws value n as n bars, and the
			// width of the number then gives its value
			await page.evaluate(() => {
				const style = document.createElement('style');
				style.nonce = document.querySelector<HTMLMetaElement>('meta[property=csp-nonce]')!.nonce ?? ''; // the attribute reads empty: browsers hide it
				style.textContent = '@counter-style tr-probe { system: additive; additive-symbols: 1 "|"; } .math mtext.tml-eqn::before { content: counter(tr-math-eqn, tr-probe) !important; }';
				document.head.append(style);
			});
			const widths = (testid: string) => page.locator(`[data-testid=${testid}] mtext.tml-eqn`).evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
			const [w1, w2] = await widths('numbered');
			const bar = w2 - w1;
			expect(bar).toBeGreaterThan(1);
			const values = async (testid: string) => (await widths(testid)).map((w) => Math.round(1 + (w - w1) / bar));
			expect(await values('numbered')).toEqual([1, 2]);
			expect(await values('numbered-2')).toEqual([1, 2]);
			expect(await values('md-a')).toEqual([1, 2]);
			expect(await values('md-b')).toEqual([1, 2]);
			// nothing on the page body: the counter lives on the Markdown root and on a formula outside Markdown
			expect(await page.evaluate(() => getComputedStyle(document.body).counterReset)).toBe('none');
			expect(await page.locator('[data-testid=md-a] .md').evaluate((e) => getComputedStyle(e).counterReset)).toBe('tr-math-eqn 0');
			expect(await page.locator('[data-testid=numbered]').evaluate((e) => getComputedStyle(e).counterReset)).toBe('tr-math-eqn 0');
			expect(await page.locator('[data-testid=md-a] .math').evaluate((e) => getComputedStyle(e).counterReset)).toBe('none');
		} finally {
			await ctx.close();
		}
	});

	test('server markup has no style attribute and renders MathML, with Temml layout and numbers, before any script runs', async ({ browser }) => {
		const ctx = await browser.newContext({ javaScriptEnabled: false });
		const page = await ctx.newPage();
		try {
			const res = await open(page);
			const html = await res.text();
			const root = html.slice(html.indexOf('data-testid="math-csp"'));
			expect(root).toContain('<math');
			expect(root).toContain('mathcolor="#ff0000"');
			expect(root).not.toMatch(/\sstyle=/);
			await expect(page.locator('math')).toHaveCount(COUNT);
			await expect(page.locator('.math.error code')).toHaveText('\\frac{1}{');
			const aligned = page.locator('[data-testid=aligned]');
			expect(await aligned.locator('math').evaluate((e) => getComputedStyle(e).display)).toBe('block math');
			// the first paint already has Temml's fixed layout: cells without padding, the \boxed frame, the equation numbers
			expect(await aligned.locator('mtd').first().evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('0px');
			expect(await aligned.locator('[class*=tml-s-border-1px-solid]').evaluate((e) => getComputedStyle(e).borderTopStyle)).toBe('solid');
			await expect(page.locator('[data-testid=numbered] mtext.tml-eqn')).toHaveCount(2);
		} finally {
			await ctx.close();
		}
	});

	test('hydrated: no policy violation, no hydration warning, MathML namespaces, author lengths through the CSSOM, a clean re-render', async ({ browser }) => {
		const ctx = await browser.newContext();
		const page = await ctx.newPage();
		const logs: string[] = [];
		page.on('console', (m) => logs.push(`${m.type()}: ${m.text()}`));
		try {
			await open(page);
			await expect(page.locator('[data-testid=math-csp] math')).toHaveCount(COUNT);
			await page.waitForFunction(() => !!document.querySelector('[data-testid=styled] mpadded[style]'), null, { timeout: 30_000 });
			expect(await page.locator('[data-testid=styled] mpadded').evaluate((e) => getComputedStyle(e).paddingTop)).not.toBe('0px');
			// the hydrated tree is the server's: every element under <math> is MathML
			expect(await page.evaluate(() => [...document.querySelectorAll('[data-testid=math-csp] math, [data-testid=math-csp] math *')].every((e) => e.namespaceURI === 'http://www.w3.org/1998/Math/MathML'))).toBe(true);
			// a re-render on the client: \boxed{a \kern-0.5em b} becomes x, still MathML, and the old declarations and classes go
			const live = page.locator('[data-testid=live]');
			expect(await live.locator('[style]').count()).toBe(1);
			await page.getByRole('button', { name: 'Plain x' }).click();
			await expect(live.locator('mi')).toHaveText('x');
			expect(await live.evaluate((el) => ({ styled: el.querySelectorAll('[style], [class*=tml-s-]').length, ns: [...el.querySelectorAll('math, math *')].map((e) => e.namespaceURI) }))).toEqual({ styled: 0, ns: [MATHML_NS, MATHML_NS] });
			await page.waitForTimeout(300);
			const all: Violation[] = await page.evaluate(() => (window as unknown as { __v: Violation[] }).__v);
			// SvelteKit's own #svelte-announcer is the one report allowed (see csp-251.spec.ts)
			expect(all.filter((v) => !(v.directive === 'style-src-attr' && (v.file === '' || /\.vite\/deps\//.test(v.file))))).toEqual([]);
			expect(all.length).toBeLessThanOrEqual(1);
			expect(logs.filter((c) => /hydrat|mismatch/i.test(c))).toEqual([]);
		} finally {
			await ctx.close();
		}
	});
});
