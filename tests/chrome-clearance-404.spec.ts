import { test, expect, type Harness } from './fixtures';

/**
 * #404 (from wtgc.us): `--tr-chrome-clearance`, the distance from the top of the viewport (or of a Shell) to the bottom of the top chrome.
 * Without a Shell: a floating bar's inset (`--tr-chrome-inset`) plus `--tr-navbar-h`, resolved on :root and the outermost theme element.
 * Inside a Shell with a header: the header's measured height (AppShell's nav row and its inset included). A nested theme inherits it.
 * Checked against the bar's measured bottom edge, from the top of the shell or of a box that stands in for the viewport.
 */

/**
 * The token's value resolved to px by a probe appended to `host` (inside `#stage`; `#stage` itself by default). With `theme`, the probe
 * sits in a `data-truss-theme` subtree of that name.
 */
const clearance = (h: Harness, host = '', theme?: string) =>
	h.page.evaluate(([host, theme]) => {
		const at = document.querySelector(`#stage ${host}`.trim())!;
		const wrap = document.createElement('div');
		if (theme) wrap.setAttribute('data-truss-theme', theme);
		const probe = document.createElement('div');
		probe.style.setProperty('height', 'var(--tr-chrome-clearance)');
		probe.style.setProperty('position', 'absolute');
		wrap.append(probe);
		at.append(wrap);
		const px = probe.getBoundingClientRect().height;
		wrap.remove();
		return px;
	}, [host, theme] as const);
/** px from the top of `from` to the bottom edge of `sel` inside it. */
const bottomOf = (h: Harness, sel: string, from = '.shell') =>
	h.stage.locator(from).first().evaluate((top, sel) => top.querySelector(sel)!.getBoundingClientRect().bottom - top.getBoundingClientRect().top, sel);
const MAIN = 'main#tr-main';

test.describe('#404 --tr-chrome-clearance, AppShell', () => {
	test('classic (no floating bar): the bar height, which is where the bar ends', async ({ h }) => {
		await h.trussTheme('classic');
		await h.mount('AppShell');
		expect(await bottomOf(h, '.tr-app-bar')).toBeCloseTo(48, 1);
		await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(48, 1);
		expect(await clearance(h)).toBe(48);
		// no theme at all is classic too
		await h.trussTheme(null);
		await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(48, 1);
	});

	test("tactile (floating bar): the inset plus the bar height, the bar's bottom edge", async ({ h }) => {
		await h.trussTheme('tactile');
		await h.mount('AppShell');
		const bar = await bottomOf(h, '.tr-app-bar');
		expect(bar).toBeCloseTo(58, 1); // 10px inset + 48px bar
		await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(bar, 1);
		// outside the shell: the token's own calc, the same here
		expect(await clearance(h)).toBeCloseTo(58, 1);
	});

	for (const theme of ['tactile', 'classic'] as const) {
		test(`${theme}: with the nav row shown it reaches the row's bottom edge, follows it, and drops back when the row goes`, async ({ h }) => {
			await h.trussTheme(theme);
			await h.mount('AppShell', {}, { props: { navRow: true }, bind: ['navRow'] });
			const bar = await bottomOf(h, '.tr-app-bar');
			const row = await bottomOf(h, '.nav-row');
			expect(row).toBeGreaterThan(bar + 20);
			await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(row, 1);
			// Shell sets it on its own root: outside the shell the bar-only calc applies
			expect(await clearance(h)).toBeCloseTo(theme === 'tactile' ? 58 : 48, 1);

			// the row grows (the app's content in it wraps, say): the clearance follows
			await h.stage.locator('.nav-row').evaluate((el) => (el as HTMLElement).style.setProperty('min-height', '100.5px'));
			const taller = await bottomOf(h, '.nav-row');
			expect(taller).toBeGreaterThan(row + 10);
			await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(taller, 1);

			// the row goes away: back to the bar
			await h.set('navRow', false);
			await expect(h.stage.locator('.nav-row')).toHaveCount(0);
			await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(await bottomOf(h, '.tr-app-bar'), 1);
			expect(h.errors).toEqual([]);
		});
	}

	test('a classic subtree inside a tactile AppShell with a nav row inherits the whole shell value', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.mount('AppShell', {}, { props: { navRow: true } });
		const row = await bottomOf(h, '.nav-row');
		await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(row, 1);
		expect(await clearance(h, MAIN, 'classic')).toBeCloseTo(row, 1);
		expect(await clearance(h, MAIN, 'tactile')).toBeCloseTo(row, 1);
	});

	test('on an unthemed page, a theme subtree inside an AppShell with a nav row still inherits the shell value (it is not the outermost chrome)', async ({ h }) => {
		await h.trussTheme(null);
		await h.mount('AppShell', {}, { props: { navRow: true } });
		const row = await bottomOf(h, '.nav-row');
		await expect.poll(() => clearance(h, MAIN)).toBeCloseTo(row, 1);
		expect(await clearance(h, MAIN, 'tactile')).toBeCloseTo(row, 1);
		expect(await clearance(h, MAIN, 'classic')).toBeCloseTo(row, 1);
	});
});

test.describe('#404 --tr-chrome-clearance, no Shell', () => {
	test('a classic subtree on a tactile page inherits the page value (58), not its own', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.mount('ChromeOverMap', {}, { props: { map: false } });
		expect(await clearance(h)).toBeCloseTo(58, 1);
		expect(await clearance(h, '', 'classic')).toBeCloseTo(58, 1);
		// classic page: 48, and a nested tactile subtree does not add its inset
		await h.trussTheme('classic');
		expect(await clearance(h)).toBeCloseTo(48, 1);
		expect(await clearance(h, '', 'tactile')).toBeCloseTo(48, 1);
	});

	test('end to end: a full-bleed Map with --trm-inset-top: var(--tr-chrome-clearance) keeps its toolbar below a floating tactile bar', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('ChromeOverMap', {}, { fns: { onready: '(ev) => (api) => { window.__api = api; }' } });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		const vp = '[data-testid="viewport"]';
		const bar = await bottomOf(h, '.bar > :first-child', vp);
		expect(bar).toBeCloseTo(58, 1);
		expect(await clearance(h, vp)).toBeCloseTo(bar, 1);
		const toolbarTop = await h.stage.locator(vp).evaluate((v) => v.querySelector('.trm .controls')!.getBoundingClientRect().top - v.getBoundingClientRect().top);
		expect(toolbarTop).toBeGreaterThanOrEqual(bar);
		expect(toolbarTop).toBeCloseTo(bar + 8, 1); // the classic 8px gap, now from the bar's bottom edge
		expect(h.errors).toEqual([]);
	});

	test('wtgc.us: --tr-navbar-h: 56px on the theme element makes the clearance 66px, the real Navbar\'s bottom edge', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-navbar-h', '56px'));
		try {
			await h.page.evaluate(() => { delete (window as any).__api; });
			await h.mount('ChromeOverMap', {}, { fns: { onready: '(ev) => (api) => { window.__api = api; }' } });
			await h.page.waitForFunction(() => !!(window as any).__api);
			await h.settle(300);
			const vp = '[data-testid="viewport"]';
			const bar = await bottomOf(h, '.bar > :first-child', vp);
			expect(bar).toBeCloseTo(66, 1);
			expect(await clearance(h, vp)).toBeCloseTo(66, 1);
			const toolbarTop = await h.stage.locator(vp).evaluate((v) => v.querySelector('.trm .controls')!.getBoundingClientRect().top - v.getBoundingClientRect().top);
			expect(toolbarTop).toBeGreaterThanOrEqual(bar);
		} finally {
			await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-navbar-h'));
		}
	});
});
