import { test, expect, type Harness } from './fixtures';

// Toasts are a page-wide singleton: each test starts with an empty Toaster and clears whatever it pushed.
const region = (h: Harness) => h.page.getByRole('region', { name: 'Notifications' });
const toastsIn = (h: Harness) => region(h).locator('.toast');
const log = (h: Harness) => h.page.evaluate(() => (window as any).__toast.log as string[]);

test.describe('Toasts: actions, undoable and pausing', () => {
	test.beforeEach(async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		await h.page.mouse.move(0, 0);
	});
	test.afterEach(async ({ h }) => {
		await h.page.evaluate(() => {
			const { toasts } = (window as any).__toast;
			toasts.items.map((t: { id: number }) => t.id).forEach((id: number) => toasts.dismiss(id));
		});
	});

	test('a plain toast has only the Dismiss button and no action', async ({ h }) => {
		await h.page.evaluate(() => (window as any).__toast.toasts.push('Saved', { timeout: 0 }));
		const toast = toastsIn(h);
		await expect(toast).toHaveCount(1);
		await expect(toast.getByRole('button')).toHaveCount(1);
		await toast.getByRole('button', { name: 'Dismiss' }).click();
		await expect(toast).toHaveCount(0);
	});

	test('action button runs its callback and dismisses the toast', async ({ h }) => {
		await h.page.evaluate(() => {
			const { toasts, log } = (window as any).__toast;
			toasts.push('Saved', { timeout: 0, action: { label: 'Retry', run: () => log.push('retry') } });
		});
		const toast = toastsIn(h);
		await expect(toast).toContainText('Saved');
		await toast.getByRole('button', { name: 'Retry' }).click();
		await expect(toast).toHaveCount(0);
		expect(await log(h)).toEqual(['retry']);
	});

	test('action button is keyboard reachable', async ({ h }) => {
		await h.page.evaluate(() => {
			const { toasts, log } = (window as any).__toast;
			toasts.push('Saved', { timeout: 0, action: { label: 'Retry', run: () => log.push('retry') } });
		});
		const toast = toastsIn(h);
		await toast.getByRole('button', { name: 'Retry' }).focus();
		await h.page.keyboard.press('Enter');
		await expect(toast).toHaveCount(0);
		expect(await log(h)).toEqual(['retry']);
	});

	test('undoable runs immediately and Undo calls undo', async ({ h }) => {
		await h.page.evaluate(() => {
			const { toasts, log } = (window as any).__toast;
			toasts.undoable({ message: 'Deleted 1 file', run: () => log.push('run'), undo: () => log.push('undo'), timeout: 0 });
		});
		// run() happened synchronously, before any click
		expect(await log(h)).toEqual(['run']);
		const toast = toastsIn(h);
		// the Undo action is part of the toast's content, so assistive tech announces it with the message
		await expect(toast).toContainText('Deleted 1 file');
		await expect(toast).toContainText('Undo');
		await toast.getByRole('button', { name: 'Undo' }).click();
		await expect(toast).toHaveCount(0);
		expect(await log(h)).toEqual(['run', 'undo']);
	});

	test('undoable without Undo lets the toast time out and keeps run()', async ({ h }) => {
		await h.page.evaluate(() => {
			const { toasts, log } = (window as any).__toast;
			toasts.undoable({ message: 'Archived', run: () => log.push('run'), undo: () => log.push('undo'), timeout: 300 });
		});
		await expect(toastsIn(h)).toHaveCount(0, { timeout: 2000 });
		expect(await log(h)).toEqual(['run']);
	});

	test('toasts slide in; with reduced motion they only fade (the distance is 0, see reduced-motion-287)', async ({ h }) => {
		const animating = () => h.page.evaluate(() => document.querySelector('.tr-toaster .toast:last-child')!.getAnimations().length);
		const id = await h.page.evaluate(() => (window as any).__toast.toasts.push('Moving', { timeout: 0 }));
		await expect(toastsIn(h)).toHaveCount(1);
		expect(await animating()).toBeGreaterThan(0);
		await h.page.evaluate((i) => (window as any).__toast.toasts.dismiss(i), id);
		await expect(toastsIn(h)).toHaveCount(0);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await h.page.evaluate(() => (window as any).__toast.toasts.push('Still', { timeout: 0 }));
			await expect(toastsIn(h)).toHaveCount(1);
			expect(await toastsIn(h).first().evaluate((el) => el.getAnimations().every((a) => Number(a.effect!.getComputedTiming().duration) > 0))).toBe(true);
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
	});

	test('hovering a toast pauses its auto-dismiss until the pointer leaves', async ({ h }) => {
		// no entrance animation: Playwright waits for a moving element to settle before hovering it, and on a busy
		// machine that wait could outlast the toast's timeout
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await h.page.evaluate(() => (window as any).__toast.toasts.push('Hover me', { timeout: 2000 }));
			const toast = toastsIn(h);
			await expect(toast).toHaveCount(1);
			await toast.hover();
			// well past the 2s timeout: still there because the timer is paused
			await h.page.waitForTimeout(3000);
			await expect(toast).toHaveCount(1);
			await h.page.mouse.move(0, 0);
			await expect(toast).toHaveCount(0, { timeout: 4000 });
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
	});

	test('focus inside a toast pauses its auto-dismiss until focus leaves', async ({ h }) => {
		await h.page.evaluate(() => (window as any).__toast.toasts.push('Focus me', { timeout: 600 }));
		const toast = toastsIn(h);
		await expect(toast).toHaveCount(1);
		await toast.getByRole('button', { name: 'Dismiss' }).focus();
		await h.page.waitForTimeout(1200);
		await expect(toast).toHaveCount(1);
		await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
		await expect(toast).toHaveCount(0, { timeout: 2000 });
	});
});
