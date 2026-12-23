import { test, expect, type Harness } from './fixtures';

/**
 * #404 (from wtgc.us): `--tr-chrome-clearance`, how far the top chrome reaches down from the top of the app: a floating bar's inset
 * (`--tr-chrome-inset`) plus its height, plus AppShell's nav row (and its inset) while AppShell shows one. In a theme without a floating
 * bar it is the bar's height. Checked against the bar's measured bottom edge, from the top of the shell (the harness box stands in for
 * the viewport).
 */

/** The token's value resolved to px where it is read: a probe in `main` (inside the shell) or in the stage (outside any AppShell). */
const clearance = (h: Harness, where: 'main' | 'stage' = 'main') =>
	h.page.evaluate((where) => {
		const host = where === 'main' ? document.querySelector('#stage main#tr-main')! : document.querySelector('#stage')!;
		const probe = document.createElement('div');
		probe.style.setProperty('height', 'var(--tr-chrome-clearance)');
		probe.style.setProperty('position', 'absolute');
		host.append(probe);
		const px = probe.getBoundingClientRect().height;
		probe.remove();
		return px;
	}, where);
/** px from the top of the shell to the bottom edge of `sel` (the bar, or the nav row). */
const bottomOf = (h: Harness, sel: string) =>
	h.stage.locator('.shell').evaluate((shell, sel) => shell.querySelector(sel)!.getBoundingClientRect().bottom - shell.getBoundingClientRect().top, sel);

test.describe('#404 --tr-chrome-clearance', () => {
	test('classic (no floating bar): the bar height, which is where the bar ends', async ({ h }) => {
		await h.trussTheme('classic');
		await h.mount('AppShell');
		expect(await clearance(h)).toBe(48);
		expect(await bottomOf(h, '.tr-app-bar')).toBeCloseTo(48, 1);
		expect(await clearance(h, 'stage')).toBe(48);
		// no theme at all is classic too
		await h.trussTheme(null);
		expect(await clearance(h)).toBe(48);
	});

	test('tactile (floating bar): the inset plus the bar height, the bar\'s bottom edge', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.mount('AppShell');
		const bar = await bottomOf(h, '.tr-app-bar');
		expect(bar).toBeCloseTo(58, 1); // 10px inset + 48px bar
		expect(await clearance(h)).toBeCloseTo(bar, 1);
		// outside any AppShell the token is the same (the bar is a theme matter, the nav row an AppShell one)
		expect(await clearance(h, 'stage')).toBeCloseTo(bar, 1);
	});

	for (const theme of ['tactile', 'classic'] as const) {
		test(`${theme}: with the nav row shown it reaches the row's bottom edge, and drops back when the row goes`, async ({ h }) => {
			await h.trussTheme(theme);
			await h.mount('AppShell', {}, { props: { navRow: true }, bind: ['navRow'] });
			const bar = await bottomOf(h, '.tr-app-bar');
			const row = await bottomOf(h, '.nav-row');
			expect(row).toBeGreaterThan(bar + 20);
			await expect.poll(() => clearance(h)).toBeCloseTo(row, 1);
			// the row's measured height lives on Shell's root, and nowhere outside the shell
			expect(await clearance(h, 'stage')).toBeCloseTo(bar, 1);

			// the row grows (the app's content in it wraps, say): the clearance follows
			await h.stage.locator('.nav-row').evaluate((el) => (el as HTMLElement).style.setProperty('min-height', '100.5px'));
			const taller = await bottomOf(h, '.nav-row');
			expect(taller).toBeGreaterThan(row + 10);
			await expect.poll(() => clearance(h)).toBeCloseTo(taller, 1);

			// the row goes away: back to the bar, and the measured height is cleared
			await h.set('navRow', false);
			await expect(h.stage.locator('.nav-row')).toHaveCount(0);
			expect(await clearance(h)).toBeCloseTo(await bottomOf(h, '.tr-app-bar'), 1);
			expect(await h.stage.locator('.shell').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--tr-nav-row-h'))).toBe('');
			expect(h.errors).toEqual([]);
		});
	}
});
