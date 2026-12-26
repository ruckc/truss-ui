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

	/** The spread of the children's vertical centres (under 2px: one row), and the controls' width against their parent's. */
	const rowsIn = (page: Page) =>
		page.evaluate(() => {
			const pc = document.querySelector<HTMLElement>('[data-testid="pc"]')!;
			const mids = [...pc.children].filter((k) => getComputedStyle(k).position !== 'absolute').map((k) => { const r = k.getBoundingClientRect(); return r.top + r.height / 2; });
			return { spread: Math.max(...mids) - Math.min(...mids), width: pc.getBoundingClientRect().width, parent: pc.parentElement!.getBoundingClientRect().width, scrub: pc.querySelector('.scrub')!.getBoundingClientRect().width };
		});

	// review of #422: inline-size containment pinned the intrinsic width, so a shrink-to-fit parent always got ~378px on two rows
	for (const [name, parent] of [['a flex row (no flex: 1)', 'display:flex'], ['inline-block', 'display:inline-block'], ['an absolutely positioned overlay', 'position:absolute']] as const)
		test(`in ${name} on a wide page: one row, as wide as its content`, async ({ h }) => {
			for (const combo of Object.values(COMBOS)) {
				await h.mount('PlaybackControls', { named: true, speeds: 'default', ...combo }, { width: 1000 });
				await h.page.evaluate((css) => {
					const pc = document.querySelector('[data-testid="pc"]')!, w = document.createElement('div');
					w.style.cssText = css;
					pc.before(w);
					w.append(pc);
				}, parent);
				await expect.poll(() => rowsIn(h.page).then((m) => m.spread)).toBeLessThan(2);
				const m = await rowsIn(h.page);
				// content width: well short of the 1000px stage, wider than the old pinned 378px, with the slider at its asked-for 300px
				expect(m.width).toBeGreaterThan(440);
				expect(m.width).toBeLessThan(800);
				expect(m.scrub).toBeGreaterThanOrEqual(299);
				await expect(h.stage.getByTestId('pc')).not.toHaveAttribute('data-wrapped');
			}
		});

	test('wrapped in a narrow column: the slider goes last, the speed menu stays on the first row', async ({ h }) => {
		await h.mount('PlaybackControls', { mode: 'labelled', ticks: 'marks', named: true, speeds: 'default' }, { width: 340 });
		await expect(h.stage.getByTestId('pc')).toHaveAttribute('data-wrapped', 'true');
		const m = await h.page.evaluate(() => {
			const pc = document.querySelector('[data-testid="pc"]')!, mid = (e: Element) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; };
			return { play: mid(pc.querySelector('button')!), speed: mid(pc.querySelector('.speed')!), scrub: mid(pc.querySelector('.scrub')!) };
		});
		expect(Math.abs(m.speed - m.play)).toBeLessThan(2);
		expect(m.scrub).toBeGreaterThan(m.play + 10);
		// widened, it goes back to one row
		await h.page.evaluate(() => { document.getElementById('stage')!.style.width = '900px'; });
		await expect(h.stage.getByTestId('pc')).not.toHaveAttribute('data-wrapped');
		await expect.poll(() => rowsIn(h.page).then((r) => r.spread)).toBeLessThan(2);
	});
});
