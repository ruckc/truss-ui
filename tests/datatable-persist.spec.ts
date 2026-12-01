import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable: `persist` (column widths in localStorage, #159)
// Columns in the harness: id(70) name(120, min 90, max 400) team(120) score(120) note(120) extra(120).
const ID = 0, NAME = 1, TEAM = 2;
const KEY = 'dt-persist-test';
const mount = (h: Harness, combo: Record<string, unknown> = {}) => h.mount('DataTableResize', { count: 20, pagination: true, persist: KEY, ...combo });
const colWidths = (T: Locator) => T.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));
const stored = (h: Harness, key = KEY) => h.page.evaluate((k) => localStorage.getItem(k), key);
const put = (h: Harness, v: string, key = KEY) => h.page.evaluate(([k, s]) => localStorage.setItem(k, s), [key, v] as const);

if (wanted('DataTableResize') || wanted('DataTable'))
	test.describe('DataTable persist', () => {
		test.beforeEach(async ({ h }) => {
			await h.page.evaluate(() => localStorage.clear());
		});
		test.afterEach(async ({ h }) => {
			await h.page.evaluate(() => localStorage.clear());
		});

		test('a resize is saved by column key and restored after a remount', async ({ h }) => {
			await mount(h);
			const T = h.stage;
			expect(await stored(h)).toBeNull(); // nothing resized yet: nothing written
			await T.getByRole('separator', { name: 'Resize Name column' }).focus();
			for (let i = 0; i < 3; i++) await h.page.keyboard.press('ArrowRight');
			const grown = (await colWidths(T))[NAME];
			expect(grown).toBeGreaterThan(120);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}').widths?.name).toBe(grown);
			expect(JSON.parse((await stored(h))!)).toEqual({ widths: { name: grown }, shown: [], hidden: [] });

			await h.reset();
			await mount(h);
			await expect.poll(async () => (await colWidths(h.stage))[NAME]).toBe(grown);
			expect((await colWidths(h.stage))[TEAM]).toBe(120);
		});

		test('stale keys and invalid values are ignored', async ({ h }) => {
			await put(h, JSON.stringify({ name: 200, gone: 300, team: 'wide', score: -5, note: null, extra: true, id: 0 }));
			await mount(h);
			await expect.poll(async () => (await colWidths(h.stage))[NAME]).toBe(200);
			expect(await colWidths(h.stage)).toEqual([70, 200, 120, 120, 120, 120]);
			// the next write drops the stale key
			await h.stage.getByRole('separator', { name: 'Resize Team column' }).focus();
			await h.page.keyboard.press('ArrowRight');
			await expect.poll(async () => Object.keys(JSON.parse((await stored(h)) ?? '{}').widths ?? {}).sort().join()).toBe('name,team');
		});

		for (const [label, raw] of [['not JSON', '{oops'], ['an array', '[1,2,3]'], ['a number', '42'], ['null', 'null'], ['a string', '"x"'], ['inherited keys', '{"__proto__":{"name":500},"toString":9}']] as const)
			test(`a stored value that is ${label} is ignored`, async ({ h }) => {
				await put(h, raw);
				await mount(h);
				await expect.poll(async () => (await colWidths(h.stage)).length).toBe(6);
				expect(await colWidths(h.stage)).toEqual([70, 120, 120, 120, 120, 120]);
				expect(h.errors).toEqual([]);
			});

		test('restored widths are clamped to minWidth and maxWidth', async ({ h }) => {
			await put(h, JSON.stringify({ id: 5, name: 9999, team: 10 }));
			await mount(h);
			await expect.poll(async () => (await colWidths(h.stage))[NAME]).toBe(400); // maxWidth
			const w = await colWidths(h.stage);
			expect(w[ID]).toBe(60); // default minWidth
			expect(w[TEAM]).toBe(60);
			await put(h, JSON.stringify({ name: 10 }), KEY + '-low');
			await mount(h, { persist: KEY + '-low' });
			await expect.poll(async () => (await colWidths(h.stage))[NAME]).toBe(90); // minWidth
		});

		test('a seeded widths binding wins over the stored value, per column', async ({ h }) => {
			await put(h, JSON.stringify({ name: 200, team: 250 }));
			await mount(h, { seed: { name: 333 } });
			await expect.poll(async () => (await colWidths(h.stage))[TEAM]).toBe(250);
			expect((await colWidths(h.stage))[NAME]).toBe(333);
			await expect.poll(async () => JSON.parse((await stored(h)) ?? '{}').widths?.name).toBe(333);
		});

		test('changing the key writes to the new key without re-restoring; removing it stops writing', async ({ h }) => {
			await put(h, JSON.stringify({ name: 150 }));
			await mount(h);
			const T = h.stage;
			await expect.poll(async () => (await colWidths(T))[NAME]).toBe(150);
			await put(h, JSON.stringify({ name: 300, team: 200 }), KEY + '-b');
			await T.getByTestId('key-b').click();
			await expect.poll(async () => (await colWidths(T))[TEAM]).toBe(200); // restored for the new key, name kept
			expect((await colWidths(T))[NAME]).toBe(150);
			await expect.poll(async () => JSON.parse((await stored(h, KEY + '-b')) ?? '{}').widths?.name).toBe(150);
			await T.getByTestId('key-off').click();
			const before = await stored(h, KEY + '-b');
			await T.getByRole('separator', { name: 'Resize Name column' }).focus();
			await h.page.keyboard.press('ArrowRight');
			await expect.poll(async () => (await colWidths(T))[NAME]).toBeGreaterThan(150);
			expect(await stored(h, KEY + '-b')).toBe(before);
		});

		test('unavailable or throwing storage is ignored', async ({ h }) => {
			await h.page.evaluate(() => {
				const boom = () => { throw new DOMException('denied', 'SecurityError'); };
				const w = window as any;
				w.__stor = { get: Storage.prototype.getItem, set: Storage.prototype.setItem };
				Storage.prototype.getItem = boom;
				Storage.prototype.setItem = boom;
			});
			try {
				await mount(h);
				const T = h.stage;
				await expect.poll(async () => (await colWidths(T)).length).toBe(6);
				await T.getByRole('separator', { name: 'Resize Name column' }).focus();
				await h.page.keyboard.press('ArrowRight');
				await expect.poll(async () => (await colWidths(T))[NAME]).toBeGreaterThan(120); // resizing still works
				expect(h.errors).toEqual([]);
			} finally {
				await h.page.evaluate(() => {
					const w = window as any;
					Storage.prototype.getItem = w.__stor.get;
					Storage.prototype.setItem = w.__stor.set;
				});
			}
		});
	});
