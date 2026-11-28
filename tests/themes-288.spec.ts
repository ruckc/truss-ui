import { test, expect, type Harness } from './fixtures';

/**
 * #288 the theme mechanism, proved with the throwaway test theme (tests/fixtures/themes/test.css): data-truss-theme selects it on
 * <html> or a subtree, and it composes with light/dark (forced and OS), density, reduced motion, forced colours and prefers-contrast.
 */

const BTN = { variant: 'filled', intent: 'primary', size: 'md', label: true };
const PURPLE = 'rgb(109, 40, 217)'; // the test theme's light primary
const LAVENDER = 'rgb(196, 181, 253)'; // its dark primary
const CLASSIC = 'rgb(31, 95, 191)';
const CLASSIC_DARK = 'rgb(168, 199, 255)';

const html = (h: Harness, attrs: Record<string, string | null>) =>
	h.page.evaluate((a) => { for (const [k, v] of Object.entries(a)) v == null ? document.documentElement.removeAttribute(k) : document.documentElement.setAttribute(k, v); }, attrs);
const stage = (h: Harness, attrs: Record<string, string | null>) =>
	h.stage.evaluate((el, a) => { for (const [k, v] of Object.entries(a)) v == null ? el.removeAttribute(k) : el.setAttribute(k, v); }, attrs);
const btn = (h: Harness) => h.stage.locator('.tr-btn').first();
const style = (h: Harness, prop: string) => btn(h).evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), prop);
const settled = async (h: Harness) => { await h.page.mouse.move(1, 1); await expect.poll(() => btn(h).evaluate((el) => el.getAnimations().length)).toBe(0); };

test.describe('data-truss-theme', () => {
	// every case starts from classic, also when the run itself is under a theme (TRUSS_THEME); the fixture restores it afterwards
	// the cases assert light values first: start from a light OS whatever the run's scheme (TRUSS_SCHEME)
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); await h.page.emulateMedia({ colorScheme: 'light' }); });
	test.afterEach(async ({ h }) => {
		await html(h, { 'data-density': null });
		await h.page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference', forcedColors: 'none', contrast: 'no-preference' });
	});

	test('selects the theme on <html>; no attribute and classic keep the default; h.trussTheme(null) clears it', async ({ h }) => {
		await h.mount('Button', BTN);
		await settled(h);
		expect(await style(h, 'border-top-left-radius')).toBe('4px');
		expect(await style(h, 'background-color')).toBe(CLASSIC);
		await h.trussTheme('test');
		expect(await style(h, 'border-top-left-radius')).toBe('999px');
		await settled(h);
		expect(await style(h, 'background-color')).toBe(PURPLE);
		await h.trussTheme('classic');
		await settled(h);
		expect(await style(h, 'border-top-left-radius')).toBe('4px');
		expect(await style(h, 'background-color')).toBe(CLASSIC);
		await h.trussTheme(null);
		expect(await h.page.evaluate(() => document.documentElement.hasAttribute('data-truss-theme'))).toBe(false);
	});

	test('wins over the dark palette, forced (data-theme) and from the OS, whatever the stylesheet order', async ({ h }) => {
		await h.mount('Button', BTN);
		await h.trussTheme('test');
		await h.theme('dark');
		await settled(h);
		expect(await style(h, 'background-color')).toBe(LAVENDER);
		await h.theme('system');
		await h.page.emulateMedia({ colorScheme: 'dark' });
		await settled(h);
		expect(await style(h, 'background-color')).toBe(LAVENDER);
		await h.trussTheme(null);
		await settled(h);
		expect(await style(h, 'background-color')).toBe(CLASSIC_DARK);
	});

	test('scopes to a subtree: inside the theme, outside the default; type and text colour re-base on the subtree', async ({ h }) => {
		await h.mount('Button', BTN);
		await stage(h, { 'data-truss-theme': 'test' });
		expect(await style(h, 'border-top-left-radius')).toBe('999px');
		await settled(h);
		expect(await style(h, 'background-color')).toBe(PURPLE);
		expect(await h.page.evaluate(() => getComputedStyle(document.body).getPropertyValue('--tr-radius-button'))).toBe('');
		// composed tokens are re-derived on the theme element: the focus ring uses the theme's focus colour
		await h.page.keyboard.press('Tab');
		await expect(btn(h)).toBeFocused();
		await expect.poll(() => style(h, 'box-shadow')).toContain('rgb(180, 83, 9)');
		expect(await h.stage.evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Inter');
		await stage(h, { 'data-truss-theme': null });
	});

	test('composes with density: the theme scale at default, its compact values inside, around or on a compact element', async ({ h }) => {
		await h.mount('Button', BTN);
		const height = () => btn(h).evaluate((el) => el.getBoundingClientRect().height);
		expect(await height()).toBe(32); // classic default
		await h.trussTheme('test');
		expect(await height()).toBe(36); // theme default
		await html(h, { 'data-density': 'compact' });
		expect(await height()).toBe(30); // theme + density on the same element
		await stage(h, { 'data-density': 'default' });
		expect(await height()).toBe(36); // an explicit default subtree gets the theme's default, not classic's
		await stage(h, { 'data-density': null });
		await h.trussTheme(null);
		expect(await height()).toBe(26); // classic compact
		await stage(h, { 'data-truss-theme': 'test' });
		expect(await height()).toBe(30); // a theme subtree inside a compact page
		await html(h, { 'data-density': null });
		await stage(h, { 'data-truss-theme': null });
		await h.trussTheme('test');
		await stage(h, { 'data-density': 'compact' });
		expect(await height()).toBe(30); // a compact subtree inside the theme
		await stage(h, { 'data-density': null });
	});

	test('reduced motion still collapses travel inside a theme that sets its own travel duration', async ({ h }) => {
		await h.mount('Button', BTN);
		const move = () => btn(h).evaluate((el) => getComputedStyle(el).getPropertyValue('--tr-dur-move').trim());
		await h.trussTheme('test');
		expect(await move()).toBe('400ms');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(await move()).toBe('0.01ms');
		await h.trussTheme(null);
		await stage(h, { 'data-truss-theme': 'test' });
		expect(await move()).toBe('0.01ms'); // on a subtree too
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		expect(await move()).toBe('400ms');
		await stage(h, { 'data-truss-theme': null });
	});

	test('forced colours: the focus ring falls back to system colours inside a theme', async ({ h }) => {
		await h.mount('Button', BTN);
		await stage(h, { 'data-truss-theme': 'test' });
		await h.page.emulateMedia({ forcedColors: 'active' });
		expect(await style(h, '--tr-focus-ring')).toContain('Highlight');
		await stage(h, { 'data-truss-theme': null });
	});

	test('prefers-contrast blocks in a theme apply', async ({ h }) => {
		await h.mount('Button', BTN);
		await h.trussTheme('test');
		const ov = () => h.stage.evaluate((el) => { const p = document.createElement('i'); p.style.color = 'var(--tr-outline-variant)'; el.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
		expect(await ov()).toBe('rgb(195, 199, 211)');
		await h.page.emulateMedia({ contrast: 'more' });
		expect(await ov()).toBe('rgb(95, 100, 113)');
	});

	test('a nested theme element starts from classic: the outer theme\'s hooks and colours do not inherit into it (#290)', async ({ h }) => {
		await h.mount('Button', BTN);
		await h.trussTheme('test');
		await stage(h, { 'data-truss-theme': 'classic' });
		expect(await style(h, 'border-top-left-radius')).toBe('4px');
		await settled(h);
		expect(await style(h, 'background-color')).toBe(CLASSIC);
		await h.theme('dark');
		await settled(h);
		expect(await style(h, 'background-color')).toBe(CLASSIC_DARK);
		await stage(h, { 'data-truss-theme': null });
	});

	test('setTrussTheme / trussTheme / isTrussThemeName helpers', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { themes } = (window as any).__h.lib;
			const r: unknown[] = [];
			themes.setTrussTheme('test');
			r.push(document.documentElement.getAttribute('data-truss-theme'), themes.trussTheme());
			themes.setTrussTheme('Not A Name');
			r.push(document.documentElement.getAttribute('data-truss-theme'));
			const div = document.createElement('div');
			document.getElementById('stage')!.append(div);
			themes.setTrussTheme('classic', div);
			r.push(themes.trussTheme(div), themes.trussTheme(document.body));
			themes.setTrussTheme('', div);
			r.push(div.hasAttribute('data-truss-theme'));
			themes.setTrussTheme(null);
			r.push(themes.trussTheme(), themes.isTrussThemeName('a-b2'), themes.isTrussThemeName('2a'), themes.isTrussThemeName(3), themes.TRUSS_THEMES.includes('classic'));
			div.remove();
			return r;
		});
		expect(out).toEqual(['test', 'test', 'test', 'classic', 'test', false, null, true, false, false, true]);
	});

	test('prefs persist and apply trussTheme, and the init script applies it before first paint', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { prefs } = (window as any).__h.lib;
			const r: unknown[] = [];
			localStorage.removeItem('t288');
			prefs.writePrefs({ trussTheme: 'test' }, 't288');
			r.push(prefs.readPrefs('t288'));
			localStorage.setItem('t288', JSON.stringify({ trussTheme: 'Bad Name' }));
			r.push(prefs.readPrefs('t288'));
			prefs.applyPrefs({ trussTheme: 'test' });
			r.push(document.documentElement.dataset.trussTheme);
			prefs.applyPrefs({ trussTheme: '' });
			r.push(document.documentElement.dataset.trussTheme ?? null);
			prefs.applyPrefs({ trussTheme: 'Bad Name' });
			r.push(document.documentElement.dataset.trussTheme ?? null);
			localStorage.setItem('t288', JSON.stringify({ trussTheme: 'test' }));
			new Function(prefs.prefsInitScript('t288'))();
			r.push(document.documentElement.dataset.trussTheme);
			delete document.documentElement.dataset.trussTheme;
			localStorage.removeItem('t288');
			return r;
		});
		expect(out).toEqual([{ trussTheme: 'test' }, {}, 'test', null, null, 'test']);
	});
});
