import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';

// Toast announcements go through two live regions that are mounted empty (#271): a region inserted together with its text is skipped by several screen readers.
const region = (h: Harness) => h.page.getByRole('region', { name: 'Notifications' });
const polite = (h: Harness) => region(h).locator('[data-toast-live="polite"]');
const assertive = (h: Harness) => region(h).locator('[data-toast-live="assertive"]');
const run = (h: Harness, fn: string) => h.page.evaluate(`(() => { const { toasts } = window.__toast; ${fn} })()`);
const clear = (h: Harness) => run(h, 'toasts.items.map((t) => t.id).forEach((id) => toasts.dismiss(id));');

test.describe('Toaster live regions (#271)', () => {
	test.beforeEach(async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
	});
	test.afterEach(async ({ h }) => {
		await clear(h);
	});

	test('both regions exist, empty, before any toast, and are not visible', async ({ h }) => {
		await expect(polite(h)).toHaveCount(1);
		await expect(assertive(h)).toHaveCount(1);
		await expect(polite(h)).toHaveText('');
		await expect(assertive(h)).toHaveText('');
		await expect(polite(h)).toHaveAttribute('aria-live', 'polite');
		await expect(assertive(h)).toHaveAttribute('aria-live', 'assertive');
		expect((await polite(h).boundingBox())!.width).toBeLessThanOrEqual(1);
	});

	test('info, success and warning go to the polite region; the toast itself has no live role', async ({ h }) => {
		for (const [fn, text] of [["toasts.push('Plain')", 'Plain'], ["toasts.success('Saved ok')", 'Saved ok'], ["toasts.warning('Careful')", 'Careful']]) {
			await run(h, fn);
			await expect(polite(h)).toHaveText(text);
			await expect(assertive(h)).toHaveText('');
		}
		const toast = region(h).locator('.toast');
		await expect(toast).toHaveCount(3);
		for (const t of await toast.all()) {
			for (const a of ['role', 'aria-live']) await expect(t).not.toHaveAttribute(a, /.+/);
		}
	});

	test('danger goes to the assertive region', async ({ h }) => {
		await run(h, "toasts.danger('Disk full')");
		await expect(assertive(h)).toHaveText('Disk full');
		await expect(polite(h)).toHaveText('');
		await expect(region(h).locator('.toast')).not.toHaveAttribute('role', /.+/);
	});

	test('an identical toast is announced again: the region is cleared, then set', async ({ h }) => {
		await run(h, `window.__seen = []; const el = document.querySelector('[data-toast-live=polite]'); new MutationObserver(() => window.__seen.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });`);
		await run(h, "toasts.push('Again')");
		await expect(polite(h)).toHaveText('Again');
		await run(h, "toasts.push('Again')");
		await expect.poll(() => h.page.evaluate(() => (window as any).__seen.join('|'))).toBe('Again||Again');
		await expect(polite(h)).toHaveText('Again');
	});

	test('an undoable toast is announced with its action, and Undo still works', async ({ h }) => {
		await run(h, "toasts.undoable({ message: 'Deleted 1 file', run: () => window.__toast.log.push('run'), undo: () => window.__toast.log.push('undo'), timeout: 0 })");
		await expect(polite(h)).toHaveText('Deleted 1 file. Undo available');
		await region(h).locator('.toast').getByRole('button', { name: 'Undo' }).click();
		await expect(region(h).locator('.toast')).toHaveCount(0);
		expect(await h.page.evaluate(() => (window as any).__toast.log)).toEqual(['run', 'undo']);
	});

	test('a failing undoable is announced assertively', async ({ h }) => {
		await run(h, "toasts.undoable({ message: 'Working', run: () => Promise.reject(new Error('nope')), undo: () => {}, timeout: 0 })");
		await expect(assertive(h)).toHaveText('nope');
	});

	test('axe finds nothing with toasts showing', async ({ h }) => {
		await run(h, "toasts.success('One'); toasts.danger('Two');");
		await expect(region(h).locator('.toast')).toHaveCount(2);
		await expectNoAxeViolations(h);
	});
});

test('French labels translate the action phrase', async ({ h }) => {
	await h.mount('Toaster', { labels: true, intent: 'primary', timeout: 0, count: 0 });
	await run(h, "toasts.push('Supprimé', { timeout: 0, action: { label: 'Annuler', run: () => {} } })");
	await expect(h.page.locator('[data-toast-live="polite"]')).toHaveText('Supprimé. Annuler disponible');
	await clear(h);
});
