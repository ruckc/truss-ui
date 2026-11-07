import { test, expect, type Harness } from './fixtures';

// Controllable promises live in the page: a test settles them explicitly, with no sleeps.
const region = (h: Harness) => h.page.getByRole('region', { name: 'Notifications' });
const dangerIn = (h: Harness) => region(h).locator('.toast[data-intent="danger"]'); // a replaced toast may still be fading out
const toastsIn = (h: Harness) => region(h).locator('.toast');
const settle = (h: Harness, key: string, how: 'ok' | 'fail', msg = 'boom') =>
	h.page.evaluate(([k, w, m]) => (window as any).__gate[k][w === 'ok' ? 'resolve' : 'reject'](w === 'ok' ? undefined : new Error(m)), [key, how, msg] as const);
const setupGates = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		w.__gate = {};
		w.__log = [];
		w.gate = (k: string) => new Promise((resolve, reject) => { w.__gate[k] = { resolve, reject }; });
	});

test.describe('Async undoable toasts', () => {
	test.beforeEach(async ({ h }) => {
		await h.mount('Toaster', { intent: 'primary', timeout: 0, count: 0 });
		await h.page.mouse.move(0, 0);
		await setupGates(h);
	});

	test('pending run: toast is busy with Undo disabled, then becomes normal and times out', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__id = w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('run'), undo: () => w.__log.push('undo'), timeout: 400 });
		});
		const toast = toastsIn(h);
		await expect(toast).toHaveAttribute('aria-busy', 'true');
		await expect(toast.getByRole('button', { name: 'Undo' })).toBeDisabled();
		expect(await h.page.evaluate(() => typeof (window as any).__id)).toBe('number');
		await settle(h, 'run', 'ok');
		await expect(toast).not.toHaveAttribute('aria-busy', 'true');
		await expect(toast.getByRole('button', { name: 'Undo' })).toBeEnabled();
		await expect(toast).toHaveCount(0, { timeout: 3000 }); // timeout started after run resolved
	});

	test('pending run with timeout 0 stays until dismissed', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('run'), undo: () => {}, timeout: 0 });
		});
		await settle(h, 'run', 'ok');
		await expect(toastsIn(h).getByRole('button', { name: 'Undo' })).toBeEnabled();
		await toastsIn(h).getByRole('button', { name: 'Dismiss' }).click();
		await expect(toastsIn(h)).toHaveCount(0);
		await expect(toastsIn(h)).toHaveCount(0);
	});

	test('rejected run replaces the toast with a danger toast; errorMessage and non-Error values', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('run'), undo: () => {}, timeout: 0 });
		});
		await settle(h, 'run', 'fail', 'disk full');
		await expect(toastsIn(h)).toHaveCount(1);
		await expect(dangerIn(h)).toHaveCount(1);
		await expect(dangerIn(h)).toHaveText(/disk full/);
		await expect(toastsIn(h).getByRole('button', { name: 'Undo' })).toHaveCount(0);
		await toastsIn(h).getByRole('button', { name: 'Dismiss' }).click();
		await expect(toastsIn(h)).toHaveCount(0);
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('run'), undo: () => {}, errorMessage: (e: Error) => `Custom: ${e.message}` });
		});
		await settle(h, 'run', 'fail', 'nope');
		await expect(dangerIn(h)).toHaveText(/Custom: nope/);
		await dangerIn(h).getByRole('button', { name: 'Dismiss' }).click();
		await expect(toastsIn(h)).toHaveCount(0);
		await h.page.evaluate(() => {
			(window as any).__toast.toasts.undoable({ message: 'Deleting', run: () => Promise.reject('plain string'), undo: () => {} });
		});
		await expect(dangerIn(h)).toHaveText(/plain string/);
	});

	test('dismissing a pending toast still reports a later failure', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('run'), undo: () => {}, timeout: 0 });
		});
		await toastsIn(h).getByRole('button', { name: 'Dismiss' }).click();
		await expect(toastsIn(h)).toHaveCount(0);
		await expect(toastsIn(h)).toHaveCount(0);
		await settle(h, 'run', 'fail', 'late');
		await expect(dangerIn(h)).toHaveText(/late/);
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleting', run: () => w.gate('ok2'), undo: () => {}, timeout: 0 });
		});
		await toastsIn(h).nth(1).getByRole('button', { name: 'Dismiss' }).click();
		await settle(h, 'ok2', 'ok'); // success after dismissal: nothing appears
		await expect(toastsIn(h)).toHaveCount(1);
	});

	test('async undo: toast is busy until it settles, then dismissed', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleted', run: () => {}, undo: () => w.gate('undo'), timeout: 0 });
		});
		const toast = toastsIn(h);
		await toast.getByRole('button', { name: 'Undo' }).click();
		await expect(toast).toHaveAttribute('aria-busy', 'true');
		await expect(toast.getByRole('button', { name: 'Undo' })).toBeDisabled();
		await settle(h, 'undo', 'ok');
		await expect(toast).toHaveCount(0);
	});

	test('async undo keeps the timer from firing while busy, even after hover leaves', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleted', run: () => {}, undo: () => w.gate('undo'), timeout: 500 });
		});
		const toast = toastsIn(h);
		await toast.getByRole('button', { name: 'Undo' }).click();
		await h.page.mouse.move(0, 0);
		await h.page.evaluate(() => { const t = (window as any).__toast.toasts; t.resume(t.items[0].id); });
		await h.page.waitForTimeout(900);
		await expect(toast).toHaveAttribute('aria-busy', 'true');
		await settle(h, 'undo', 'ok');
		await expect(toast).toHaveCount(0);
	});

	test('rejected undo shows an error toast (default and custom message)', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleted', run: () => {}, undo: () => w.gate('undo'), timeout: 0 });
		});
		await toastsIn(h).getByRole('button', { name: 'Undo' }).click();
		await settle(h, 'undo', 'fail', 'cannot restore');
		await expect(toastsIn(h)).toHaveCount(1);
		await expect(dangerIn(h)).toHaveCount(1);
		await expect(dangerIn(h)).toHaveText(/cannot restore/);
		await toastsIn(h).getByRole('button', { name: 'Dismiss' }).click();
		await expect(toastsIn(h)).toHaveCount(0);
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.undoable({ message: 'Deleted', run: () => {}, undo: () => w.gate('undo'), timeout: 0, errorMessage: () => 'Restore failed' });
		});
		await toastsIn(h).getByRole('button', { name: 'Undo' }).click();
		await settle(h, 'undo', 'fail');
		await expect(dangerIn(h)).toHaveText(/Restore failed/);
	});

	test('undoableAsync resolves true on success and false on failure; sync run errors still throw from undoable', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const t = (window as any).__toast.toasts;
			const ok = await t.undoableAsync({ message: 'a', run: async () => {}, undo: () => {}, timeout: 0 });
			const bad = await t.undoableAsync({ message: 'b', run: async () => { throw new Error('x'); }, undo: () => {} });
			let threw = false;
			try { t.undoable({ message: 'c', run: () => { throw new Error('sync'); }, undo: () => {} }); } catch { threw = true; }
			return { ok, bad, threw, count: t.items.length };
		});
		expect(r).toEqual({ ok: true, bad: false, threw: true, count: 2 }); // success toast + error toast; none for the sync throw
	});

	test('a plain toast action with a rejecting promise shows an error toast', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			w.__toast.toasts.push('Saved', { timeout: 0, action: { label: 'Retry', run: () => w.gate('act') } });
		});
		await toastsIn(h).getByRole('button', { name: 'Retry' }).click();
		await expect(toastsIn(h).getByRole('button', { name: 'Retry' })).toBeDisabled();
		await settle(h, 'act', 'fail', 'retry failed');
		await expect(toastsIn(h)).toHaveCount(1);
		await expect(dangerIn(h)).toHaveText(/retry failed/);
	});

	test('runAction on a missing toast is harmless', async ({ h }) => {
		await h.page.evaluate(() => (window as any).__toast.toasts.runAction(99999));
		await expect(toastsIn(h)).toHaveCount(0);
	});
});

test.describe('Async dialogs', () => {
	const dlg = (h: Harness) => h.stage.locator('dialog');
	test.beforeEach(async ({ h }) => {
		await h.mount('DialogHost', { kind: 'alert', intent: 'primary', multiline: false });
		await h.page.keyboard.press('Escape');
		await expect(dlg(h)).toHaveCount(0);
		await setupGates(h);
	});
	const ask = (h: Harness, src: string) =>
		h.page.evaluate((s) => {
			const w = window as any;
			w.__out = undefined;
			w.__done = false;
			new Function('w', s)(w).then((v: unknown) => { w.__out = v; w.__done = true; });
		}, src);
	const out = (h: Harness) => h.page.evaluate(() => ((window as any).__done ? { v: (window as any).__out } : null));

	test('confirm onconfirm keeps the dialog open and busy, blocks dismissal, then closes resolving true', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.confirm('Delete?', { okLabel: 'Delete', onconfirm: () => w.gate('c') })`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Delete' }).click();
		await expect(d.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-busy', 'true');
		await expect(d.getByRole('button', { name: 'Delete' })).toBeDisabled();
		await expect(d.getByRole('button', { name: 'Cancel' })).toBeDisabled();
		await h.page.keyboard.press('Escape');
		await d.getByRole('button', { name: 'Close dialog' }).click();
		const bb = (await d.boundingBox())!;
		await h.page.mouse.click(bb.x - 20, bb.y - 20);
		await expect(d).toHaveJSProperty('open', true);
		expect(await out(h)).toBeNull();
		await settle(h, 'c', 'ok');
		await expect(d).toHaveCount(0);
		await expect.poll(() => out(h)).toEqual({ v: true });
	});

	test('rejected onconfirm shows the error inline, allows retry, then cancel resolves false', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.confirm('Delete?', { okLabel: 'Delete', onconfirm: () => w.gate('c' + (w.__n = (w.__n || 0) + 1)) })`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'Delete' }).click();
		await settle(h, 'c1', 'fail', 'server said no');
		await expect(d.getByRole('alert')).toHaveText('server said no');
		await expect(d.getByRole('button', { name: 'Delete' })).toBeEnabled();
		await expect(d.getByRole('button', { name: 'Delete' })).toBeFocused();
		await d.getByRole('button', { name: 'Delete' }).click();
		await expect(d.getByRole('alert')).toHaveCount(0); // cleared while retrying
		await settle(h, 'c2', 'fail', 'again');
		await expect(d.getByRole('alert')).toHaveText('again');
		await d.getByRole('button', { name: 'Cancel' }).click();
		await expect(d).toHaveCount(0);
		await expect.poll(() => out(h)).toEqual({ v: false });
	});

	test('a synchronous throw and a non-Error rejection are shown too; a sync onconfirm closes', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.confirm('Go?', { onconfirm: () => { if (!w.__t) { w.__t = 1; throw new Error('sync boom'); } if (w.__t === 1) { w.__t = 2; return Promise.reject('text'); } } })`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'OK' }).click();
		await expect(d.getByRole('alert')).toHaveText('sync boom');
		await d.getByRole('button', { name: 'OK' }).click();
		await expect(d.getByRole('alert')).toHaveText('text');
		await d.getByRole('button', { name: 'OK' }).click();
		await expect(d).toHaveCount(0);
		await expect.poll(() => out(h)).toEqual({ v: true });
	});

	test('prompt onconfirm receives the value, is validated first, locks the field while busy and resolves the value', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.prompt('Name?', { label: 'Name', validate: (v) => v ? undefined : 'Required', onconfirm: (v) => { w.__log.push(v); return w.gate('p'); } })`);
		const d = dlg(h);
		await d.getByLabel('Name').fill('');
		await d.getByRole('button', { name: 'OK' }).click();
		await expect(d.getByText('Required')).toBeVisible();
		expect(await h.page.evaluate(() => (window as any).__log)).toEqual([]);
		await d.getByLabel('Name').fill('Ada');
		await h.page.keyboard.press('Enter');
		await expect(d.getByLabel('Name')).toHaveAttribute('readonly', '');
		await h.page.keyboard.press('Enter'); // a second submit while busy is ignored
		expect(await h.page.evaluate(() => (window as any).__log)).toEqual(['Ada']);
		await settle(h, 'p', 'ok');
		await expect(d).toHaveCount(0);
		await expect.poll(() => out(h)).toEqual({ v: 'Ada' });
	});

	test('multi-line prompt onconfirm failure shows the error and keeps the text', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.prompt('Notes?', { label: 'Notes', multiline: true, defaultValue: 'hi', onconfirm: () => w.gate('p') })`);
		const d = dlg(h);
		await d.getByRole('button', { name: 'OK' }).click();
		await expect(d.getByLabel('Notes')).toHaveAttribute('readonly', '');
		await settle(h, 'p', 'fail', 'nope');
		await expect(d.getByRole('alert')).toHaveText('nope');
		await expect(d.getByLabel('Notes')).toHaveValue('hi');
		await expect(d.getByLabel('Notes')).not.toHaveAttribute('readonly', '');
	});

	test('without onconfirm confirm and prompt behave as before', async ({ h }) => {
		await ask(h, `return w.__h.api.dialogs.confirm('Plain?')`);
		await dlg(h).getByRole('button', { name: 'OK' }).click();
		await expect.poll(() => out(h)).toEqual({ v: true });
		await ask(h, `return w.__h.api.dialogs.prompt('Plain?', { defaultValue: 'x' })`);
		await dlg(h).getByRole('button', { name: 'OK' }).click();
		await expect.poll(() => out(h)).toEqual({ v: 'x' });
	});
});
