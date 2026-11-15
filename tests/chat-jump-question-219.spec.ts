import { test, expect } from './fixtures';

// ───────────────────────────── the "Jump to latest" pill steps aside for a QuestionForm card (#219)
test.describe('ChatThread · jump pill vs QuestionForm', () => {
	const log = (h: any) => h.stage.locator('[role="log"]');
	const scrollTo = (h: any, top: number) => log(h).evaluate((el: HTMLElement, t: number) => { el.scrollTop = t; }, top);
	const jump = (h: any) => h.stage.getByRole('button', { name: 'Jump to latest' });
	const card = (h: any) => h.stage.locator('[data-tr-question-form]');
	// where the card sits relative to the log: top/bottom edges in log coordinates
	const edges = (h: any) => h.stage.evaluate((el: HTMLElement) => {
		const l = el.querySelector('[role="log"]')!.getBoundingClientRect();
		const c = el.querySelector('[data-tr-question-form]')!.getBoundingClientRect();
		return { top: c.top - l.top, bottom: c.bottom - l.top, log: l.height };
	});

	test.beforeEach(async ({ h }) => { await h.page.setViewportSize({ width: 390, height: 700 }); });
	test.afterEach(async ({ h }) => { await h.page.setViewportSize({ width: 1100, height: 900 }); });

	test('a card taller than the thread: the pill never covers it, and no option sits under the pill', async ({ h }) => {
		await h.mount('ChatQuestion', { height: 420, options: 14, before: 10, after: 6 }, { width: 342 });
		const e0 = await edges(h);
		expect(e0.bottom - e0.top).toBeGreaterThan(e0.log); // taller than the viewport of the log
		// the reader is above the card: the pill is there and nothing interactive is under it
		await scrollTo(h, 0);
		await expect(jump(h)).toBeVisible();
		// scroll until the card spans the whole log: the pill steps aside
		await scrollTo(h, await log(h).evaluate((el: HTMLElement) => { const c = el.querySelector('[data-tr-question-form]') as HTMLElement; return c.offsetTop - 40; }));
		const e1 = await edges(h);
		expect(e1.top).toBeLessThan(e1.log);
		expect(e1.bottom).toBeGreaterThan(e1.log);
		await expect(jump(h)).toHaveCount(0);
		// all of the options are still reachable
		await expect(card(h).getByRole('radio').first()).toBeVisible();
	});

	test('focus inside the card hides the pill; leaving it brings the pill back', async ({ h }) => {
		await h.mount('ChatQuestion', { height: 420, options: 14, before: 10, after: 6 }, { width: 342 });
		await scrollTo(h, 0);
		await expect(jump(h)).toBeVisible();
		await card(h).getByRole('radio').first().focus();
		await expect(jump(h)).toHaveCount(0);
		await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await scrollTo(h, 0);
		await expect(jump(h)).toBeVisible();
	});

	test('the pill is back once the card has been scrolled past, and it still jumps to the latest', async ({ h }) => {
		await h.mount('ChatQuestion', { height: 420, options: 14, before: 2, after: 14 }, { width: 342 });
		await log(h).evaluate((el: HTMLElement) => { el.scrollTop = el.scrollHeight - el.clientHeight - 200; });
		const past = await edges(h);
		expect(past.bottom).toBeLessThan(past.log - 64);
		await expect(jump(h)).toBeVisible();
		await jump(h).click();
		await expect(jump(h)).toHaveCount(0);
		expect(await h.val('follow')).toBe(true);
	});

	test('a form that is not near the bottom of the log does not hide the pill (it is above the strip)', async ({ h }) => {
		await h.mount('ChatQuestion', { height: 600, options: 1, before: 0, after: 20 }, { width: 342 });
		await scrollTo(h, 0);
		await expect(jump(h)).toBeVisible();
	});
});
