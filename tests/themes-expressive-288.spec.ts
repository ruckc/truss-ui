import { test, expect, type Harness } from './fixtures';

/**
 * #288 the Expressive theme and the hooks added for it. Each hook keeps the classic look when unset (the classic pixels are proved by
 * theme-pixels.spec.ts) and is honoured when the theme sets it: chart tick family, line width and glow, area gradient, StatTile
 * surfaces and the `featured` tile, the Badge dot glow and pulse (never under reduced motion), the Avatar image and ring. Then the
 * theme itself composes with dark, compact, reduced transparency, reduced motion and forced colours.
 */

const css = (h: Harness, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), prop);
const expressive = (h: Harness) => h.trussTheme('expressive');

test.describe('Expressive hooks', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light' }); });
	test.afterEach(async ({ h }) => {
		await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference' });
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
	});

	test('chart ticks take --tr-chart-tick-font (classic inherits the chart font) in every SVG chart', async ({ h }) => {
		for (const [name, combo] of [['LineChart', { series: 3 }], ['BarChart', { series: 1, cats: 5 }], ['Histogram', { data: 'many' }], ['ScatterChart', { points: 12, groups: 0 }]] as const) {
			await h.trussTheme(null);
			await h.mount(name, combo);
			const frame = await h.stage.locator('.tick').first().evaluate((el) => getComputedStyle(el.closest('svg')!).fontFamily);
			expect(await css(h, '.tick', 'font-family'), name).toBe(frame);
			await expressive(h);
			expect(await css(h, '.tick', 'font-family'), name).toContain('JetBrains Mono');
		}
	});

	test('LineChart: line width and glow hooks; an unstacked area takes an opacity and a fade mask, a stacked one stays flat', async ({ h }) => {
		await h.mount('LineChart', { area: true, stacked: false, series: 3 });
		expect(await css(h, 'path.area', 'fill-opacity')).toBe('0.14');
		expect(await css(h, 'path.area', 'mask-image')).toBe('none');
		expect(await css(h, 'path.line', 'filter')).toBe('none');
		expect(await css(h, 'path.line', 'stroke-width')).toBe('2px');
		// currentColor on the line is its series colour, so a glow can use it
		expect(await css(h, 'path.line', 'color')).toBe(await css(h, 'path.line', 'stroke'));
		await expressive(h);
		expect(await css(h, 'path.area', 'fill-opacity')).toBe('0.36');
		expect(await css(h, 'path.area', 'mask-image')).toContain('linear-gradient');
		expect(await css(h, 'path.line', 'filter')).toContain('drop-shadow');
		expect(await css(h, 'path.line', 'stroke-width')).toBe('2.25px');
		await h.mount('LineChart', { area: true, stacked: true, series: 3 });
		expect(await css(h, 'path.area', 'fill-opacity')).toBe('0.55');
		expect(await css(h, 'path.area', 'mask-image')).toBe('none');
	});

	test('StatTile: tile surface hooks, and a featured tile (primary container by default, the hero card under the theme)', async ({ h }) => {
		await h.mount('StatTile', { size: 'md', value: 'number', delta: 'up', good: 'up', spark: true });
		const tile = '.tile';
		const surf = await h.stage.evaluate((el) => { const p = document.createElement('i'); el.append(p); p.style.color = 'var(--tr-surface-container-low)'; const c = getComputedStyle(p).color; p.remove(); return c; });
		expect(await css(h, tile, 'background-color')).toBe(surf);
		await expressive(h);
		expect(await css(h, tile, 'border-top-color')).toBe('rgba(0, 0, 0, 0)');
		expect(await css(h, tile, 'border-top-left-radius')).toBe('22px');
		await h.trussTheme(null);
		await h.mount('StatTile', { size: 'md', value: 'number', delta: 'up', good: 'up', spark: true }, { props: { featured: true } });
		const pc = await h.stage.evaluate((el) => { const p = document.createElement('i'); el.append(p); p.style.color = 'var(--tr-primary-container)'; const c = getComputedStyle(p).color; p.remove(); return c; });
		expect(await css(h, tile, 'background-color')).toBe(pc);
		expect(await css(h, tile, 'background-image')).toBe('none');
		// the trend line and the delta follow the tile's text colour
		expect(await h.stage.locator('.tile svg[role=img] path').getAttribute('stroke')).toBe('currentColor');
		expect(await css(h, '.delta', 'color')).toBe(await css(h, tile, 'color'));
		await expressive(h);
		expect(await css(h, tile, 'background-image')).toContain('radial-gradient');
		expect(await css(h, tile, 'box-shadow')).not.toBe('none');
		expect(parseFloat(await css(h, '.value', 'font-size'))).toBeGreaterThan(32);
		await h.mount('StatTile', { size: 'sm', value: 'number' }, { props: { featured: true } });
		expect(parseFloat(await css(h, '.value', 'font-size'))).toBeLessThan(24);
		await h.mount('StatTile', { size: 'md', value: 'number' }, { props: { featured: true, size: 'auto' } });
		expect(parseFloat(await css(h, '.value', 'font-size'))).toBeGreaterThan(32);
	});

	test('Badge: the dot glows under the theme, a running status pulses, and reduced motion stops the pulse', async ({ h }) => {
		await h.mount('Badge', { intent: 'success', status: 'failed', dot: true });
		expect(await css(h, '.dot', 'box-shadow')).toBe('none');
		await expressive(h);
		expect(await css(h, '.dot', 'box-shadow')).toContain('6px');
		expect(await css(h, '.dot', 'animation-name')).toBe('none');
		await h.trussTheme(null);
		await h.mount('Badge', { intent: 'primary', status: 'Running', dot: true });
		expect(await css(h, '.dot', 'animation-name')).toBe('none');
		await expressive(h);
		expect(await css(h, '.dot', 'animation-name')).toBe('tr-expressive-live');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await css(h, '.dot', 'animation-name')).toBe('none');
		await h.mount('Badge', { intent: 'success', status: 'failed', dot: true });
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		expect(await css(h, '.dot', 'animation-name')).toBe('none');
	});

	test('Avatar: image and ring hooks (a large avatar is the brand gradient under the theme)', async ({ h }) => {
		await h.mount('Avatar', { size: 'lg', src: 'none', name: 'Ada Lovelace' });
		const av = '.tr-avatar';
		expect(await css(h, av, 'background-image')).toBe('none');
		expect(await css(h, av, 'box-shadow')).toBe('none');
		await expressive(h);
		expect(await css(h, av, 'background-image')).toContain('linear-gradient');
		expect(await css(h, av, 'box-shadow')).not.toBe('none');
		await h.mount('Avatar', { size: 'sm', src: 'none', name: 'Ada Lovelace' });
		expect(await css(h, av, 'background-image')).toBe('none');
	});

	test('DataTable: a sortable header label follows the header text-transform', async ({ h }) => {
		await h.mount('DataTable', { rows: 7 });
		expect(await css(h, 'button.head', 'text-transform')).toBe(await css(h, 'thead th:not(.chk)', 'text-transform'));
		await expressive(h);
		expect(await css(h, 'button.head', 'text-transform')).toBe('uppercase');
	});
});

test.describe('Expressive composes', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme('expressive'); await h.page.emulateMedia({ colorScheme: 'light' }); });
	test.afterEach(async ({ h }) => {
		await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference' });
		await h.page.evaluate(() => document.documentElement.removeAttribute('data-density'));
	});
	const btn = (h: Harness) => h.stage.locator('.tr-btn').first();

	test('light and dark from one light-dark() palette; the primary filled button is a sheen gradient with a coloured lift', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		await h.page.mouse.move(1, 1);
		await expect.poll(() => btn(h).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('oklch(0.544 0.225 352.6)');
		expect(await btn(h).evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('linear-gradient');
		expect(await btn(h).evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('999px');
		await h.theme('dark');
		await expect.poll(() => btn(h).evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('oklch(0.719 0.19 351.8)');
		await h.theme('light');
	});

	test('density: 36px controls and 52px rows by default, 30px / 38px compact', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		const height = () => btn(h).evaluate((el) => el.getBoundingClientRect().height);
		expect(await height()).toBe(36);
		expect(await h.stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-row-h').trim())).toBe('52px');
		await h.page.evaluate(() => document.documentElement.setAttribute('data-density', 'compact'));
		expect(await height()).toBe(30);
		expect(await h.stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-row-h').trim())).toBe('38px');
		await h.stage.evaluate((el) => el.setAttribute('data-density', 'comfortable'));
		expect(await height()).toBe(40);
		await h.stage.evaluate((el) => el.setAttribute('data-density', 'default'));
		expect(await height()).toBe(36);
		await h.stage.evaluate((el) => el.removeAttribute('data-density'));
	});

	test('the glass navbar turns opaque under reduced transparency', async ({ h }) => {
		await h.mount('Navbar', {});
		const nav = h.stage.locator('.nb').first();
		const bg = () => nav.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, blur: getComputedStyle(el).backdropFilter }));
		const glass = await bg();
		expect(glass?.blur).toContain('blur');
		// Playwright has no option for it: emulate the media feature through the DevTools protocol
		const cdp = await h.page.context().newCDPSession(h.page);
		await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
		await expect.poll(async () => (await bg())?.blur).toBe('none');
		await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: '' }] });
		await cdp.detach();
	});

	test('the focus ring keeps its band and adds a brand glow; forced colours fall back to system colours', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		const ring = () => btn(h).evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-focus-ring'));
		expect(await ring()).toContain('18px 4px');
		await h.page.emulateMedia({ forcedColors: 'active' });
		expect(await ring()).toContain('Highlight');
		expect(await ring()).not.toContain('18px');
	});

	test('reduced motion collapses the 420ms travel', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		const move = () => h.stage.evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-dur-move').trim());
		expect(await move()).toBe('420ms');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await move()).toBe('0.01ms');
	});

	test('the theme fonts load: Instrument Sans for the UI, Bricolage Grotesque for display', async ({ h }) => {
		await h.mount('PageHeader', {});
		expect(await h.stage.evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/^"Instrument Sans Variable"/);
		const loaded = await h.page.evaluate(async () => {
			await Promise.all([document.fonts.load('16px "Instrument Sans Variable"'), document.fonts.load('40px "Bricolage Grotesque Variable"')]);
			return ['Instrument Sans Variable', 'Bricolage Grotesque Variable'].map((f) => document.fonts.check(`16px "${f}"`));
		});
		expect(loaded).toEqual([true, true]);
	});
});

/**
 * #294 the inverse toast and the staggered entry. --tr-toast-color-scheme flips the toast's color-scheme, so every light-dark() colour
 * inside it (fill, text, glyph, both buttons, the focus ring) comes from the other scheme; classic keeps the page's. --tr-rise-dur and
 * --tr-stagger-step make StatTile siblings, Dashboard widgets and the PageHeader parts rise in one after the other; classic and reduced
 * motion have neither, and every one of them ends at rest.
 */
test.describe('Expressive inverse toast and staggered entry (#294)', () => {
	const clearToasts = (h: Harness) => h.page.evaluate(() => { const toasts = (window as any).__toast?.toasts; toasts?.items.map((t: { id: number }) => t.id).forEach((id: number) => toasts.dismiss(id)); });
	const settled = (h: Harness) => h.page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light' }); await h.theme('light'); });
	test.afterEach(async ({ h }) => {
		await clearToasts(h);
		await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference' });
		await h.theme('light');
	});

	/** One toast of each intent with an action; every pairing measured in sRGB (a canvas resolves oklch() and light-dark() results). */
	async function toastPairs(h: Harness) {
		await clearToasts(h);
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		await h.page.evaluate(() => {
			const { toasts } = (window as any).__toast;
			for (const intent of ['primary', 'success', 'warning', 'danger']) toasts.push(`A ${intent} toast`, { intent, timeout: 0, action: { label: 'Undo', run: () => {} } });
		});
		await expect(h.page.locator('.toast')).toHaveCount(4);
		await settled(h);
		return h.page.evaluate(() => {
			const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
			const rgb = (c: string) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
			const lum = (c: string) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
			const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
			// the ring is `<gap> 0 0 0 2px, <band> 0 0 0 4px, …`: read the two colours by their spread
			const ring = (s: string, w: string) => [...s.matchAll(/((?:oklch|rgba?|color)\([^)]*\))\s+0px 0px 0px (\d+)px/g)].find((m) => m[2] === w)?.[1];
			return [...document.querySelectorAll<HTMLElement>('.toast')].map((t) => {
				const cs = getComputedStyle(t);
				const bg = cs.backgroundColor;
				const [action, dismiss] = [...t.querySelectorAll('button')];
				const glyph = getComputedStyle(t.querySelector('.glyph')!);
				// the ring as the focused button would draw it, resolved in the toast's scheme
				const probe = document.createElement('i');
				action.append(probe);
				probe.style.boxShadow = 'var(--tr-focus-ring)';
				const focus = getComputedStyle(probe).boxShadow;
				probe.remove();
				const gap = ring(focus, '2')!;
				const band = ring(focus, '4')!;
				return {
					scheme: cs.colorScheme,
					text: ratio(cs.color, bg),
					action: ratio(getComputedStyle(action).color, bg),
					dismiss: ratio(getComputedStyle(dismiss).color, bg),
					glyphIcon: ratio(glyph.color, glyph.backgroundColor),
					glyphDisc: ratio(glyph.backgroundColor, bg),
					ringOnGap: ratio(band, gap),
					ringOnToast: ratio(band, bg)
				};
			});
		});
	}
	const meets = (pairs: Awaited<ReturnType<typeof toastPairs>>, label: string) => {
		for (const p of pairs) {
			for (const k of ['text', 'action', 'dismiss', 'glyphIcon'] as const) expect(p[k], `${label} ${k}`).toBeGreaterThanOrEqual(4.5);
			for (const k of ['glyphDisc', 'ringOnGap', 'ringOnToast'] as const) expect(p[k], `${label} ${k}`).toBeGreaterThanOrEqual(3);
		}
	};

	test('classic keeps the page scheme; Expressive draws the toast in the other scheme, light and dark, every pairing at 4.5:1 or 3:1', async ({ h }) => {
		for (const scheme of ['light', 'dark'] as const) {
			await h.trussTheme(null);
			await h.theme(scheme);
			expect((await toastPairs(h)).map((p) => p.scheme), `classic ${scheme}`).toEqual(Array(4).fill(scheme));
			await h.trussTheme('expressive');
			const pairs = await toastPairs(h);
			expect(pairs.map((p) => p.scheme), `expressive ${scheme}`).toEqual(Array(4).fill(scheme === 'light' ? 'dark' : 'light'));
			meets(pairs, `expressive ${scheme}`);
		}
		// the OS preference (no data-theme) flips it too
		await h.theme('system');
		await h.page.emulateMedia({ colorScheme: 'dark' });
		expect((await toastPairs(h)).map((p) => p.scheme)).toEqual(Array(4).fill('light'));
	});

	test('the inverse toast keeps its contrast under prefers-contrast: more; forced colours keep the page scheme', async ({ h }) => {
		await h.trussTheme('expressive');
		await h.page.emulateMedia({ contrast: 'more' });
		for (const scheme of ['light', 'dark'] as const) {
			await h.theme(scheme);
			meets(await toastPairs(h), `more ${scheme}`);
		}
		await h.page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' });
		await h.theme('light');
		// whatever the page's scheme computes to under forced colours, the toast inherits it rather than flipping
		const page = await h.page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
		expect((await toastPairs(h)).map((p) => p.scheme)).toEqual(Array(4).fill(page));
	});

	test('staggered entry: StatTile siblings, PageHeader parts and Dashboard widgets rise one after the other, never in classic or under reduced motion, and end at rest', async ({ h }) => {
		const timing = (sel: string) => h.stage.evaluate((el, s) => [...el.querySelectorAll(s)].map((x) => `${getComputedStyle(x).animationDuration} ${getComputedStyle(x).animationDelay}`), sel);
		// four sibling tiles (the clones carry the component's scoped classes, so they take its CSS)
		const tiles = async () => {
			await h.mount('StatTile', { size: 'md', value: 'number', delta: 'up', good: 'up', spark: true });
			await h.stage.evaluate((el) => { const host = el.querySelector('.host')!; for (let i = 0; i < 3; i++) host.parentElement!.append(host.cloneNode(true)); });
			return timing('.tile');
		};
		const header = async () => { await h.mount('PageHeader', { subtitle: true, actions: true, nav: 'prop', toolbar: true }); return timing('.nav, .line, .sub, .act, .tb'); };
		const widgets = async () => { await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false }); return (await timing('.cell')).slice(0, 3); };
		const off = ['0s 0s'];

		for (const get of [tiles, header, widgets]) expect([...new Set(await get())]).toEqual(off);
		await h.trussTheme('expressive');
		expect(await tiles()).toEqual(['0.7s 0s', '0.7s 0.07s', '0.7s 0.14s', '0.7s 0.21s']);
		expect(await header()).toEqual(['0.7s 0s', '0.7s 0.07s', '0.7s 0.14s', '0.7s 0.21s', '0.7s 0.28s']);
		expect(await widgets()).toEqual(['0.7s 0s', '0.7s 0.07s', '0.7s 0.14s']);
		// complete at rest: once the animations finish, every widget is opaque and in place
		await settled(h);
		expect(await h.stage.evaluate((el) => [...el.querySelectorAll('.cell')].map((c) => `${getComputedStyle(c).opacity} ${getComputedStyle(c).translate}`))).toEqual(Array(3).fill('1 none'));
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		for (const get of [tiles, header, widgets]) expect([...new Set(await get())]).toEqual(off);
	});

	test('a StatTile counts up after its own delay and lands on its value; inside a rising container it does not rise again', async ({ h }) => {
		await h.trussTheme('expressive');
		await h.mount('StatTile', { size: 'md', value: 'number', delta: 'up', good: 'up', spark: true });
		const clock = await h.stage.locator('.value').evaluate((el) => el.getAnimations().map((a) => (a.effect as KeyframeEffect).getTiming()));
		const delay = await h.stage.locator('.tile').evaluate((el) => parseFloat(getComputedStyle(el).animationDelay) * 1000);
		expect(clock).toEqual([expect.objectContaining({ duration: 1100, delay, fill: 'backwards' })]);
		await settled(h);
		const name = await h.stage.locator('[role="group"]').getAttribute('aria-label');
		expect(name).toContain(await h.stage.locator('.value').textContent());
		await h.stage.evaluate((el) => el.setAttribute('data-tr-rise', ''));
		expect(await h.stage.locator('.tile').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
		await h.stage.evaluate((el) => el.removeAttribute('data-tr-rise'));
		await h.mount('PageHeader', { subtitle: true });
		await h.stage.evaluate((el) => el.setAttribute('data-tr-rise', ''));
		expect(await h.stage.locator('.line').evaluate((el) => getComputedStyle(el).animationName)).toBe('none');
		await h.stage.evaluate((el) => el.removeAttribute('data-tr-rise'));
	});
});
