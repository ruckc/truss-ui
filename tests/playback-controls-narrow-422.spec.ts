import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

// #422: on a narrow touch phone (44px controls) the controls wrap instead of overflowing: the slider takes a row of its own under the buttons.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

const COMBOS = { continuous: { mode: 'time' }, discrete: { mode: 'labelled', ticks: 'marks' }, 'discrete with tick labels': { mode: 'labelled', ticks: 'labels' } } as const;

/** The controls' layout: how far anything sticks out past the right edge of the controls or of the page, and the rows the slider and buttons are on. */
const measure = (page: Page) =>
	page.evaluate(() => {
		const pc = document.querySelector<HTMLElement>('[data-testid="pc"]')!, box = pc.getBoundingClientRect();
		const kids = [...pc.children].filter((k) => getComputedStyle(k).position !== 'absolute');
		const right = Math.max(...kids.map((k) => k.getBoundingClientRect().right));
		const scrub = pc.querySelector('.scrub')!.getBoundingClientRect(), play = pc.querySelector('button')!.getBoundingClientRect();
		return {
			pcOverflow: pc.scrollWidth - pc.clientWidth,
			childOverflow: right - box.right,
			pageOverflow: document.documentElement.scrollWidth - window.innerWidth,
			scrubBelow: scrub.top >= play.bottom - 0.5,
			scrubWidth: scrub.width,
			buttonH: play.height
		};
	});

test.describe('PlaybackControls on a narrow touch phone (#422)', () => {
	for (const width of [320, 360])
		test(`${width}px, coarse pointer: no horizontal overflow, continuous and discrete`, async ({ browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width, height: 700 } });
			const page = await ctx.newPage();
			const errors: string[] = [];
			page.on('pageerror', (e) => { if (!/^ResizeObserver loop/.test(e.message)) errors.push(e.message); });
			await page.goto(`${base}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			for (const [name, combo] of Object.entries(COMBOS)) {
				// the stage as wide as the phone, less a page margin, as an app lays it out
				await page.evaluate(([c, w]) => (window as any).__h.mount('PlaybackControls', { named: true, speeds: 'default', ...c }, { width: w }), [combo, width - 16] as const);
				await page.locator('[data-testid="pc"]').waitFor();
				const m = await measure(page);
				expect(m.buttonH, name).toBeGreaterThanOrEqual(44);
				expect(m.pcOverflow, name).toBeLessThanOrEqual(0);
				expect(m.childOverflow, name).toBeLessThanOrEqual(0.5);
				expect(m.pageOverflow, name).toBeLessThanOrEqual(0);
				// the slider is on its own row, wide enough to scrub
				expect(m.scrubBelow, name).toBe(true);
				expect(m.scrubWidth, name).toBeGreaterThan(width / 2);
			}
			expect(errors).toEqual([]);
			await ctx.close();
		});

	test('a wide container keeps one row', async ({ h }) => {
		await h.mount('PlaybackControls', { mode: 'time', named: true, speeds: 'default' }, { width: 700 });
		const m = await h.page.evaluate(() => {
			const pc = document.querySelector('[data-testid="pc"]')!;
			const tops = [...pc.children].filter((k) => getComputedStyle(k).position !== 'absolute').map((k) => { const r = k.getBoundingClientRect(); return r.top + r.height / 2; });
			return Math.max(...tops) - Math.min(...tops);
		});
		expect(m).toBeLessThan(2);
	});
});
