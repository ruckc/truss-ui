import type { Browser, Locator, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #364: the hour / minute / AM-PM options of TimeList (TimePicker, DateTimePicker, TimeRangePicker, DateTimeRangePicker, RRuleInput) reach 44px with
// data-touch-targets on a coarse pointer and follow the density elsewhere. At the default density every size is what it was.
const box = async (l: Locator) => (await l.boundingBox())!;
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

const sizes = (page: Page) => page.locator('.time-cols').first().evaluate((cols) => {
	const col = cols.querySelector<HTMLElement>('.time-col')!;
	const r = (e: Element) => e.getBoundingClientRect();
	return {
		options: [...cols.querySelectorAll('[role=option]')].map((o) => ({ w: r(o).width, h: r(o).height })),
		col: { w: r(col).width, h: r(col).height },
		// how far the middle of each selected option is from the middle of its column (the short AM/PM column does not scroll)
		off: [...cols.querySelectorAll('.time-col:not(.short)')].map((c) => {
			const s = r(c.querySelector('[aria-selected=true]')!), b = r(c);
			return Math.abs(s.top + s.height / 2 - (b.top + b.height / 2));
		})
	};
});

async function touch(browser: Browser, viewport: { width: number; height: number }) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	await page.evaluate(() => { document.documentElement.dataset.touchTargets = ''; });
	const mount = (n: string, c: object) => page.evaluate(([a, b, width]) => (window as any).__h.mount(a, b, { width }), [n, c, viewport.width] as const);
	return { ctx, page, mount };
}
const inView = async (page: Page) => {
	const b = (await page.locator('.tr-popover').boundingBox())!, v = page.viewportSize()!;
	expect(b.x).toBeGreaterThanOrEqual(0);
	expect(b.y).toBeGreaterThanOrEqual(0);
	expect(b.x + b.width).toBeLessThanOrEqual(v.width);
	expect(b.y + b.height).toBeLessThanOrEqual(v.height);
};
const open = async (page: Page, name: RegExp) => {
	await page.getByRole('button', { name }).first().click();
	await page.locator('.time-cols').first().waitFor();
	await page.waitForTimeout(350); // the popover's enter animation scales it
};

test.describe('TimeList options (#364)', () => {
	test('follow the density; the default sizes are unchanged and the selected option is centred', async ({ h }) => {
		const density = (d?: string) => h.page.evaluate((x) => { if (x) document.documentElement.dataset.density = x; else delete document.documentElement.dataset.density; }, d);
		try {
			for (const [d, opt, w, colH] of [[undefined, 26, 56, 168], ['compact', 24, 56, 168], ['comfortable', 30, 56, 192]] as const) {
				await density(d);
				await h.mount('TimePicker', { label: true, value: '12:30' });
				await open(h.page, /choose time/i);
				await h.animations();
				const s = await sizes(h.page);
				for (const o of s.options) expect(o.h, String(d)).toBeCloseTo(opt, 1);
				expect(s.col.w).toBeCloseTo(w, 1);
				expect(s.col.h).toBeCloseTo(colH, 1);
				for (const off of s.off) expect(off).toBeLessThanOrEqual(1.5);
				await h.page.keyboard.press('Escape');
			}
		} finally {
			await density();
		}
	});

	test('are 44px on a touch screen with touch targets, centred, and the popup stays on screen', async ({ browser }) => {
		const { ctx, page, mount } = await touch(browser, { width: 390, height: 844 });
		expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
		for (const [name, combo, button] of [
			['TimePicker', { label: true, value: '18:30', hour12: true }, /choose time/i],
			['DateTimePicker', { label: true, value: '2026-03-10T12:30' }, /choose time/i],
			['DateTimeRangePicker', { label: true, presets: true, value: { start: '2026-03-10T12:30', end: '2026-03-11T13:25' } }, /choose/i]
		] as const) {
			await mount(name, combo);
			await open(page, button);
			const s = await sizes(page);
			expect(s.options.length, name).toBeGreaterThan(24);
			for (const o of s.options) { expect(o.h, name).toBeGreaterThanOrEqual(44); expect(o.w, name).toBeGreaterThanOrEqual(44); }
			for (const off of s.off) expect(off, name).toBeLessThanOrEqual(1.5);
			await inView(page);
			await page.keyboard.press('Escape');
		}
		// without the opt-in a touch screen keeps the dense list
		await page.evaluate(() => { delete document.documentElement.dataset.touchTargets; });
		await mount('TimePicker', { label: true, value: '12:30' });
		await open(page, /choose time/i);
		expect((await sizes(page)).options[0].h).toBeCloseTo(26, 1);
		await ctx.close();
	});

	test('DateTimeRangePicker on a phone: the pickers scroll, Apply stays in view and the time lists can be reached', async ({ browser }) => {
		const { ctx, page, mount } = await touch(browser, { width: 390, height: 640 });
		await mount('DateTimeRangePicker', { label: true, presets: true, value: { start: '2026-03-10T12:30', end: '2026-03-11T13:25' } });
		await open(page, /choose/i);
		await inView(page);
		const apply = page.getByRole('button', { name: 'Apply' });
		const v = page.viewportSize()!;
		const b = await box(apply);
		expect(b.y + b.height).toBeLessThanOrEqual(v.height);
		const last = page.getByRole('listbox', { name: /end time minutes/i }).getByRole('option').last();
		await last.click();
		await expect(last).toHaveAttribute('aria-selected', 'true');
		await expect(apply).toBeInViewport({ ratio: 1 });
		for (const p of await page.locator('.presets button').all()) expect((await box(p)).height).toBeGreaterThanOrEqual(44);
		await ctx.close();
	});

	test('a low screen (a phone on its side) shows a shorter column, not a clipped popup', async ({ browser }) => {
		const { ctx, page, mount } = await touch(browser, { width: 740, height: 360 });
		await mount('TimePicker', { label: true, value: '12:30' });
		await open(page, /choose time/i);
		const s = await sizes(page);
		expect(s.col.h).toBeCloseTo(180, 1);
		expect(s.options[0].h).toBeGreaterThanOrEqual(44);
		await inView(page);
		await ctx.close();
	});
});
