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
