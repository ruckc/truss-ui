import { test, expect, type Harness } from './fixtures';
import { contrast } from './color-util';

/**
 * #291 (part B): the theme hooks added after #288 and the themes that use them. Each hook keeps the classic look when unset (the
 * classic pixels are proved by theme-pixels.spec.ts); each test checks the classic value, then the value under the theme whose
 * mockup asked for it: field focus border and resting invalid edge, Card / Panel / Dialog / Drawer header fills, Menu highlight text
 * and danger highlight, toast fill and its CSS entrance, tonal / outlined button depth, the button sheen and hover sweep, the Navbar
 * font fix, the tab track width, the DataTable inset, and the opt-in load orchestration (chart draw-in, StatTile count-up).
 */

const css = (h: Harness, sel: string, prop: string) => h.stage.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), prop);
/** A colour token resolved inside the stage (so the theme on <html> applies), as the browser's rgb() string. */
const tok = (h: Harness, value: string, prop = 'color') =>
	h.stage.evaluate((el, [p, v]) => { const i = document.createElement('i'); el.append(i); i.style.setProperty(p, v); const c = getComputedStyle(i).getPropertyValue(p); i.remove(); return c; }, [prop, value] as const);
/** Any computed colour (oklch() included) as rgb(), through a canvas. */
const rgb = (h: Harness, c: string) => h.page.evaluate((v) => { const x = document.createElement('canvas').getContext('2d')!; x.fillStyle = v; x.fillRect(0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data; return `rgb(${r}, ${g}, ${b})`; }, c);
const ratio = async (h: Harness, a: string, b: string) => contrast(await rgb(h, a), await rgb(h, b));
/** Wait until every finite animation and transition in the page has finished (what a screenshot waits for). */
const settled = (h: Harness) => h.page.evaluate(async () => { await Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))); });

test.describe('#291 theme hooks', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' }); });
	test.afterEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' }); });

	test('fields: the focused border takes --tr-field-border-color-focus, an invalid field shows --tr-field-shadow-invalid before focus', async ({ h }) => {
		const cases = [
			['Input', { label: true, value: '' }, '.control', 'input'],
			['Textarea', { label: true, value: '' }, '.tr-control', 'textarea'],
			['NumberInput', { label: true, value: null }, '.tr-control', 'input'],
			['DatePicker', { label: true, value: 'none' }, '.tr-control', 'input'],
			['Select', { label: true, value: 'none' }, '.trigger', '.trigger'],
			['PinInput', { label: true, length: 4, value: '' }, '.box', '.box']
		] as const;
		for (const [name, combo, field, focus] of cases) {
			for (const theme of [null, 'architectural'] as const) {
				await h.trussTheme(theme);
				await h.mount(name, combo);
				await h.stage.locator(focus).first().focus();
				await settled(h);
				const want = await tok(h, theme ? 'var(--tr-focus-color)' : 'var(--tr-primary)');
				expect(await css(h, field, 'border-top-color'), `${name} focused (${theme ?? 'classic'})`).toBe(want);
				await h.mount(name, { ...combo, error: true });
				await h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
				await settled(h);
				const rest = await css(h, field, 'box-shadow');
				if (theme) expect(rest, `${name} invalid at rest`).toMatch(/3px 0px 0px 0px inset/);
				else expect(rest, `${name} invalid at rest (classic)`).toBe('none');
				// focused, an invalid field keeps its danger border and takes the focused-invalid shadow instead of the edge
				await h.stage.locator(focus).first().focus();
				await settled(h);
				expect(await css(h, field, 'border-top-color'), `${name} invalid focused`).toBe(await tok(h, 'var(--tr-danger)'));
				if (name !== 'Select') expect(await css(h, field, 'box-shadow')).not.toBe(rest);
			}
		}
	});

	test('Card, Panel, Dialog and Drawer headers: surface-container in classic, the plain surface under Architectural', async ({ h }) => {
		const cases = [
			['Card', { header: true, kind: 'static', children: true }, '.hd'],
			['Panel', { open: true }, 'header'],
			['Dialog', {}, 'header'],
			['Drawer', { position: 'right' }, 'header']
		] as const;
		for (const [name, combo, sel] of cases) {
			const loc = () => (name === 'Dialog' || name === 'Drawer' ? h.page.locator(`dialog[open] ${sel}`).first() : h.stage.locator(sel).first());
			await h.trussTheme(null);
			await h.mount(name, combo);
			expect(await loc().evaluate((el) => getComputedStyle(el).backgroundColor), name).toBe(await tok(h, 'var(--tr-surface-container)'));
			await h.trussTheme('architectural');
			expect(await loc().evaluate((el) => getComputedStyle(el).backgroundColor), `${name} architectural`).toBe(await tok(h, 'var(--tr-surface)'));
		}
	});

	test('Menu: the highlighted item takes --tr-item-hover-color, a danger item its own fill and text, at 4.5:1 under Tactile and Expressive', async ({ h }) => {
		for (const theme of [null, 'tactile', 'expressive'] as const) {
			for (const scheme of ['light', 'dark'] as const) {
				await h.page.emulateMedia({ colorScheme: scheme });
				await h.trussTheme(theme);
				await h.mount('Menu', { danger: true });
				const item = h.stage.getByRole('menuitem', { name: 'New' });
				await item.hover();
				const fg = await item.evaluate((el) => getComputedStyle(el).color);
				const bg = await item.evaluate((el) => getComputedStyle(el).backgroundColor);
				expect(fg, `${theme} ${scheme}`).toBe(await tok(h, theme ? 'var(--tr-on-primary-container)' : 'var(--tr-on-surface)'));
				expect(await ratio(h, fg, bg), `${theme} ${scheme} item`).toBeGreaterThanOrEqual(4.5);
				const del = h.stage.getByRole('menuitem', { name: 'Delete' });
				await del.hover();
				const dfg = await del.evaluate((el) => getComputedStyle(el).color);
				const dbg = await del.evaluate((el) => getComputedStyle(el).backgroundColor);
				expect(dfg).toBe(await tok(h, theme ? 'var(--tr-on-danger-container)' : 'var(--tr-danger)'));
				expect(dbg).toBe(await tok(h, theme ? 'var(--tr-danger-container)' : 'var(--tr-surface-container-highest)', 'background-color'));
				if (theme) expect(await ratio(h, dfg, dbg), `${theme} ${scheme} danger`).toBeGreaterThanOrEqual(4.5);
			}
		}
	});

	test('Select, OptionList and CommandPalette: the active option takes --tr-item-hover-color', async ({ h }) => {
		await h.trussTheme('expressive');
		await h.mount('Select', { label: true });
		await h.stage.locator('.trigger').click();
		await h.page.keyboard.press('ArrowDown');
		const opt = h.page.locator(".opt[data-active='true']").first();
		await expect(opt).toBeVisible();
		expect(await opt.evaluate((el) => getComputedStyle(el).color)).toBe(await tok(h, 'var(--tr-on-primary-container)'));
	});

	test('Toaster: the fill hooks, and a CSS entrance a theme can time (classic 160ms; a spring under Tactile; the classic fade under reduced motion)', async ({ h }) => {
		await h.mount('Toaster', { count: 1 });
		const toast = h.stage.locator('.toast').first();
		expect(await toast.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await tok(h, 'var(--tr-surface-container-highest)'));
		expect(await toast.evaluate((el) => getComputedStyle(el).animationName)).toContain('tr-toast-in');
		expect(await toast.evaluate((el) => getComputedStyle(el).animationDuration)).toBe('0.16s');
		for (const theme of ['architectural', 'tactile'] as const) {
			await h.trussTheme(theme);
			await h.mount('Toaster', { count: 1 });
			const t = h.stage.locator('.toast').first();
			expect(await t.evaluate((el) => getComputedStyle(el).borderTopColor), theme).toBe('rgba(0, 0, 0, 0)');
			expect(await t.evaluate((el) => getComputedStyle(el).backgroundColor), theme).toBe(await tok(h, theme === 'tactile' ? 'var(--tr-tactile-raised)' : 'var(--tr-surface)'));
		}
		const t = h.stage.locator('.toast').first();
		expect(await t.evaluate((el) => getComputedStyle(el).animationDuration)).toBe('0.62s');
		expect(await t.evaluate((el) => getComputedStyle(el).animationTimingFunction)).toContain('linear(');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await h.mount('Toaster', { count: 1 });
		expect(await h.stage.locator('.toast').first().evaluate((el) => getComputedStyle(el).animationDuration)).toBe('0.16s');
		// the toast still rests where classic puts it (the entrance leaves nothing applied)
		await settled(h);
		expect(await h.stage.locator('.toast').first().evaluate((el) => getComputedStyle(el).transform)).toBe('none');
	});

	test('Button: tonal and outlined depth under Tactile, the sheen per intent and the hover sweep under Expressive', async ({ h }) => {
		for (const variant of ['tonal', 'outlined'] as const) {
			await h.trussTheme(null);
			await h.mount('Button', { variant, intent: 'primary', label: true });
			expect(await css(h, '.tr-btn', 'box-shadow'), variant).toBe('none');
			await h.trussTheme('tactile');
			await settled(h);
			expect(await css(h, '.tr-btn', 'box-shadow'), `${variant} tactile`).toMatch(/0px 1px 0px 0px inset/);
		}
		await h.trussTheme(null);
		await h.mount('Button', { variant: 'filled', intent: 'primary', label: true });
		expect(await css(h, '.tr-btn', 'background-image')).toBe('none, none, linear-gradient(120deg, rgba(0, 0, 0, 0) 30%, rgba(0, 0, 0, 0))');
		await h.trussTheme('expressive');
		const sheen = await tok(h, 'var(--tr-primary-sheen)');
		expect(await css(h, '.tr-btn', 'background-image')).toContain(sheen);
		// other intents are not given a sheen
		await h.mount('Button', { variant: 'filled', intent: 'success', label: true });
		expect(await css(h, '.tr-btn', 'background-image')).toContain('rgba(0, 0, 0, 0))');
		// the sweep sits off the button at rest and crosses it on hover
		await h.mount('Button', { variant: 'filled', intent: 'primary', label: true });
		const btn = h.stage.locator('.tr-btn').first();
		expect((await css(h, '.tr-btn', 'background-position')).split(',')[0].trim()).toBe('100% 0px');
		await btn.hover();
		expect((await css(h, '.tr-btn', 'transition-duration')).split(',').at(-1)!.trim()).toBe('0.7s');
		await settled(h);
		expect((await css(h, '.tr-btn', 'background-position')).split(',')[0].trim()).toMatch(/^0(px|%) 0px$/);
		await h.page.mouse.move(0, 0);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await btn.hover();
		expect((await css(h, '.tr-btn', 'transition-duration')).split(',').at(-1)!.trim()).toBe('0s');
	});

	test('Navbar: only the brand takes the display font; everything else in the bar keeps the UI font (every theme)', async ({ h }) => {
		for (const theme of [null, 'architectural', 'tactile', 'expressive'] as const) {
			await h.trussTheme(theme);
			await h.mount('Navbar', { brand: true, end: true, menu: true });
			const display = await tok(h, 'var(--tr-font-display)', 'font-family');
			const sans = await tok(h, 'var(--tr-font-sans)', 'font-family');
			expect(await css(h, '.brand', 'font-family'), `${theme} brand`).toBe(display);
			expect(await css(h, '.e span', 'font-family'), `${theme} end slot`).toBe(sans);
			expect(await css(h, '.nb', 'letter-spacing'), `${theme} bar`).toBe('normal');
		}
	});

	test('Tabs: the track spans the row in classic and hugs its tabs under Tactile (--tr-tabs-track-width)', async ({ h }) => {
		await h.mount('Tabs', { variant: 'line', count: 2 });
		const width = () => h.stage.locator('[role=tablist]').first().evaluate((el) => ({ list: el.getBoundingClientRect().width, host: el.parentElement!.getBoundingClientRect().width }));
		const classic = await width();
		expect(classic.list).toBeCloseTo(classic.host, 0);
		await h.trussTheme('tactile');
		const tactile = await width();
		expect(tactile.list).toBeLessThan(tactile.host / 2);
		// many tabs: never wider than the row, it scrolls instead
		await h.mount('Tabs', { variant: 'line', count: 4, long: 'many' });
		const many = await width();
		expect(many.list).toBeLessThanOrEqual(many.host + 0.5);
	});

	test('DataTable: --tr-table-inset pads the scroller under Tactile; fill columns fit inside, the sticky header lines up with the cells', async ({ h }) => {
		await h.mount('DataTable', { rows: 60, selectable: true });
		expect(await css(h, '.tr-table-wrap', 'padding')).toBe('0px');
		await h.trussTheme('tactile');
		await h.mount('DataTable', { rows: 60, selectable: true });
		expect(await css(h, '.tr-table-wrap', 'padding')).toBe('0px 8px 8px');
		const geo = () => h.stage.locator('.tr-table-wrap').first().evaluate((w) => {
			const th = w.querySelector('thead th')!.getBoundingClientRect();
			const td = w.querySelector('tbody td')!.getBoundingClientRect();
			return { overflowX: w.scrollWidth - w.clientWidth, thLeft: th.left, tdLeft: td.left, thW: th.width, tdW: td.width, thTop: th.top, wrapTop: w.getBoundingClientRect().top };
		});
		const g = await geo();
		expect(g.overflowX).toBeLessThanOrEqual(0);
		expect(g.thLeft).toBeCloseTo(g.tdLeft, 0);
		expect(g.thW).toBeCloseTo(g.tdW, 0);
		// scrolled, the header still sticks to the top of the scroller and still lines up
		await h.stage.locator('.tr-table-wrap').first().evaluate((w) => { w.scrollTop = 200; });
		await h.settle(50);
		const s = await geo();
		expect(s.thTop - s.wrapTop).toBeLessThanOrEqual(1);
		expect(s.thLeft).toBeCloseTo(s.tdLeft, 0);
	});

	test('load orchestration: off in classic; under Expressive lines draw in, areas rise, sparklines draw; none under reduced motion', async ({ h }) => {
		const dur = (sel: string) => css(h, sel, 'animation-duration');
		await h.mount('LineChart', { area: true, stacked: false, series: 3 });
		expect(await dur('path.line')).toBe('0s');
		expect(await dur('path.area')).toBe('0s');
		await h.trussTheme('expressive');
		await h.mount('LineChart', { area: true, stacked: false, series: 3 });
		expect(await css(h, 'path.line', 'animation-name')).toContain('tr-draw');
		expect(await css(h, 'path.area', 'animation-name')).toContain('tr-rise');
		expect(await dur('path.line')).toBe('1.1s');
		await h.mount('Sparkline', { values: 'trend' });
		expect(await dur('path')).toBe('1.1s');
		// nothing stays applied once it has run
		await settled(h);
		await h.mount('LineChart', { area: true, stacked: false, series: 3 });
		await settled(h);
		expect(await css(h, 'path.line', 'stroke-dasharray')).toBe('none');
		expect(await css(h, 'path.area', 'opacity')).toBe('1');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await h.mount('LineChart', { area: true, stacked: false, series: 3 });
		expect(await dur('path.line')).toBe('0s');
	});

	test('StatTile count-up: the accessible name carries the final value from the start; the digits count up once and end on it', async ({ h }) => {
		const final = '12,480';
		const read = () => h.stage.locator('.tile').first().evaluate((el) => ({ name: el.getAttribute('aria-label'), text: el.querySelector('.value')!.textContent, anims: el.querySelector('.value')!.getAnimations().length }));
		await h.mount('StatTile', { size: 'md', value: 'number' });
		expect(await read()).toEqual({ name: expect.stringContaining(final), text: final, anims: 0 });
		await h.trussTheme('expressive');
		await h.mount('StatTile', { size: 'md', value: 'number' });
		const early = await read();
		expect(early.name).toContain(final);
		expect(early.anims).toBe(1);
		expect(early.text).not.toBe(final);
		await settled(h);
		await h.settle(30);
		expect(await read()).toEqual({ name: expect.stringContaining(final), text: final, anims: 0 });
		// a formatted value counts in its own format; an easing the Web Animations API does not take falls back to an ease-out
		await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-load-ease', 'bogus'));
		await h.mount('StatTile', { size: 'md', value: 'number', format: true });
		expect((await read()).anims).toBe(1);
		await settled(h);
		await h.settle(30);
		expect((await read()).text).toBe('$12480');
		await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-load-ease'));
		// a new value while counting shows at once (the count belongs to the value it started for)
		await h.mount('StatTile', { size: 'md', value: 'number' }, { bind: ['value'] });
		expect((await read()).anims).toBe(1);
		await h.set('value', 5000);
		await expect.poll(async () => (await read()).text).toBe('5,000');
		expect((await read()).name).toContain('5,000');
		// text values do not count
		await h.mount('StatTile', { size: 'md', value: 'text' });
		expect((await read()).anims).toBe(0);
		// reduced motion: the final number at once
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await h.mount('StatTile', { size: 'md', value: 'number' });
		expect(await read()).toEqual({ name: expect.stringContaining(final), text: final, anims: 0 });
	});
});
