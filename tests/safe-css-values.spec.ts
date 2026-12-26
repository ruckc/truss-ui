import { test, expect } from './fixtures';

// Values from app data that reach a generated stylesheet (#409 and its follow-ups): the validators in the browser build, and the components that
// fall back to their defaults when a value is refused. The same cases run on the server in tests-ssr/ssr.test.mjs.

const EVIL = ['red}body{display:none}x{', 'url(https://example.invalid/leak)', 'rgb(0,0,0);background:url(https://example.invalid/b)', 'var(--x, red}a{b)', 'expression(alert(1))', '#000</style><script>alert(1)</script>'];
const restyled = (h: any) => h.page.evaluate(() => [...document.querySelectorAll('style')].some((s) => /display:none|example\.invalid|alert\(1\)/.test(s.textContent ?? '')));

test.describe('safeColor and isSafeCssValue in the browser', () => {
	test('accepted and refused colours', async ({ h }) => {
		const ok = ['#abc', '#abcd', '#aabbcc', '#aabbcc80', 'rebeccapurple', 'currentColor', 'Canvas', 'rgb(1 2 3)', 'hsl(120deg 50% 50% / 0.4)', 'oklch(60% 0.1 200)',
			'color-mix(in oklch, var(--a) 40%, white)', 'var(--x)', 'var(--tr-primary, #06c)', 'var(--a, var(--b, red))', 'var(--x,)', 'var(--x, )', 'rgb(calc(255 * .5) 0 0)'];
		const refused = [...EVIL, '#ggg', 'notacolour', 'rgb(1) x(2)', 'rgb(1', 'rgb(1 2 3))', 'rgb(1 2 3]', 'rgb([1 2 3)]', 'var(--x, rgb(1 2 3]))', 'var(--x, nope)', 'var(--x, rgb(1)',
			'rgb(1 2 $)', 'red !important', '"red"', '@import x', 'image-set(a 1x)', 'var(x)', 'rgb(1/*x*/2 3)', `#${'a'.repeat(250)}`, '', '  ', null, 42, {}];
		const out = await h.page.evaluate(([ok, refused]) => {
			const C = (window as any).__h.lib.color;
			return { ok: ok.filter((c: string) => C.safeColor(c) !== c), refused: refused.filter((c: unknown) => C.safeColor(c) !== undefined), trim: C.safeColor('  #abc ') };
		}, [ok, refused] as const);
		expect(out).toEqual({ ok: [], refused: [], trim: '#abc' });
	});

	test('accepted and refused declaration values', async ({ h }) => {
		const ok = ['linear-gradient(to right, #fff, #06c)', 'repeat(2, [a] 1fr [b])', '[full-start] minmax(0, 1fr) [full-end]', 'calc(100% * 2 / 3)', ''];
		const refused = ['linear-gradient(red, blue)}a{', 'url(x)', 'linear-gradient(red, blue', 'a;b', 'repeat([a', 'repeat(2, [a b)]', 'a]', '[a)', 'a)', 'x'.repeat(1001), 42, null, undefined];
		const out = await h.page.evaluate(([ok, refused]) => {
			const C = (window as any).__h.lib.color;
			return { ok: ok.filter((v: string) => !C.isSafeCssValue(v)), refused: refused.filter((v: unknown) => C.isSafeCssValue(v)).map(String) };
		}, [ok, refused] as const);
		expect(out).toEqual({ ok: [], refused: [] });
	});
});

test.describe('ProviderButton: a custom provider from configuration', () => {
	const themes = (c: string) => ({ light: { bg: c, fg: c, border: c, logo: c }, dark: { bg: c, fg: c, border: c, logo: c } });
	const metrics = (v: unknown) => ({ font: v, radius: v, gap: v, padding: [v, v], height: v, logoSize: [v, v], iconLogoSize: v });

	test('hostile colours, metrics and font fall back to the defaults, and the page is not restyled', async ({ h }) => {
		await h.theme('light');
		const plain = await h.page.evaluate(() => {
			const el = document.createElement('div');
			el.style.background = 'var(--tr-surface)';
			el.style.color = 'var(--tr-on-surface)';
			document.body.append(el);
			const c = getComputedStyle(el), out = { bg: c.backgroundColor, fg: c.color };
			el.remove();
			return out;
		});
		for (const evil of EVIL) {
			for (const iconOnly of [false, true]) {
				await h.mount('ProviderButton', {}, { props: { provider: { name: 'Acme', label: 'Acme', logo: null, themes: themes(evil), ...metrics(evil) }, iconOnly } });
				const s = await h.stage.locator('.tr-pb').evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, fg: c.color, bw: c.borderTopWidth, h: c.height, r: c.borderTopLeftRadius, fs: c.fontSize }; });
				expect(s, evil).toEqual({ bg: plain.bg, fg: plain.fg, bw: '0px', h: '40px', r: '4px', fs: '14px' });
				expect(await restyled(h), evil).toBe(false);
			}
		}
		// numbers given as strings (JSON) and non-finite numbers count as not given
		for (const v of ['44', Number.NaN, Number.POSITIVE_INFINITY]) {
			await h.mount('ProviderButton', {}, { props: { provider: { name: 'Acme', label: 'Acme', themes: themes('#123456'), ...metrics(v), font: undefined } } });
			const s = await h.stage.locator('.tr-pb').evaluate((el) => { const c = getComputedStyle(el); return { h: c.height, r: c.borderTopLeftRadius, bw: c.borderTopWidth }; });
			expect(s, String(v)).toEqual({ h: '40px', r: '4px', bw: '1px' });
		}
	});

	test('valid values are kept, a link keeps its own rel, and a shape the provider does not offer falls back', async ({ h }) => {
		await h.mount('ProviderButton', {}, {
			props: {
				provider: { name: 'Acme', label: 'Acme', shapes: ['rectangular'], themes: themes('rgb(1, 2, 3)'), font: "700 16px/20px 'Segoe UI Web (West European)', serif", height: 44, radius: 6, gap: 8, padding: [10, 14], logoSize: [24, 30] },
				shape: 'pill', href: '#go', target: '_blank', rel: 'external'
			}
		});
		const pb = h.stage.locator('.tr-pb');
		await expect(pb).toHaveAttribute('rel', 'external');
		await expect(pb).toHaveAttribute('data-shape', 'rectangular');
		const s = await pb.evaluate((el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, h: c.height, r: c.borderTopLeftRadius, fs: c.fontSize, fw: c.fontWeight, ff: c.fontFamily }; });
		expect(s).toEqual({ bg: 'rgb(1, 2, 3)', h: '44px', r: '6px', fs: '16px', fw: '700', ff: expect.stringMatching(/^"Segoe UI Web \(West European\)"/) });
	});
});

test.describe('ChartFrame: its own check of legend colours', () => {
	test('a hostile item colour is left out of the first-paint rules, a valid one is kept, and the legend still lists every item', async ({ h }) => {
		await h.mount('ChartFrame', {});
		const legend = h.stage.getByRole('list', { name: 'Legend' });
		await expect(legend.getByRole('button')).toHaveText(['Hostile', 'Valid', 'Loader']);
		expect(await legend.locator('li:nth-child(2) .key').evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(1, 2, 3)');
		await legend.getByRole('button', { name: 'Hostile' }).click();
		expect((await h.events('toggle')).map((e) => e.args[0])).toEqual(['Hostile']);
		expect(await restyled(h)).toBe(false);
		await expect(h.page.locator('body')).toBeVisible();
	});
});
