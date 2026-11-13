import { test, expect, type Harness } from './fixtures';

// Unmounting a form dialog while a `load` or an `onsubmit` is still pending must not touch reactive state afterwards:
// Svelte warns `derived_inert` when a derived of a destroyed effect (here the props of an imperative dialog, which come
// from DialogHost's derived request) is read late. The fixture fails any test that logs a console warning, and the
// assertions below also name the warning.

const BASE = { theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md' };
const F = `() => [{ name: 'a', type: 'text', label: 'A', default: 'x' }, { name: 'b', type: 'text', label: 'B', derive: (v) => v.a + '!' }]`;
const gates = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		w.__gate = {};
		w.gate = (k: string) => new Promise((resolve, reject) => { w.__gate[k] = { resolve, reject }; });
	});
const release = (h: Harness, key: string, how: 'ok' | 'fail', value?: unknown) =>
	h.page.evaluate(([k, w, v]) => (window as any).__gate[k][w === 'ok' ? 'resolve' : 'reject'](v), [key, how, value] as const);
const noInert = (h: Harness) => expect(h.warnings.filter((w) => w.includes('derived_inert'))).toEqual([]);

for (const mode of ['imperative', 'declarative']) {
	test.describe(`FormDialog unmounted mid-flight (${mode})`, () => {
		test('a load that resolves after the unmount reads nothing', async ({ h }) => {
			await gates(h);
			await h.mount('FormDialog', { ...BASE, mode }, { fns: { fields: F, load: `() => () => window.gate('l')` } });
			await expect(h.page.getByRole('dialog', { name: 'Create token' })).toBeVisible();
			await h.clear();
			await release(h, 'l', 'ok', { a: 'late' });
			await h.settle(100);
			await noInert(h);
		});

		test('a load that rejects after the unmount reads nothing', async ({ h }) => {
			await gates(h);
			await h.mount('FormDialog', { ...BASE, mode }, { fns: { fields: F, load: `() => () => window.gate('l')` } });
			await expect(h.page.getByRole('dialog', { name: 'Create token' })).toBeVisible();
			await h.clear();
			await release(h, 'l', 'fail', new Error('late'));
			await h.settle(100);
			await noInert(h);
		});

		test('a submit that settles after the unmount reads nothing', async ({ h }) => {
			await gates(h);
			await h.mount('FormDialog', { ...BASE, mode }, { fns: { fields: F, onsubmit: `() => () => window.gate('s')` } });
			await h.page.getByRole('dialog', { name: 'Create token' }).getByRole('button', { name: 'Save' }).click();
			await h.clear();
			await release(h, 's', 'ok', { error: 'late' });
			await h.settle(100);
			await noInert(h);
		});
	});
}
