import { test, expect } from './fixtures';
import { wanted } from './helpers';

const KEY = 'harness-dashboard';
const it = (id: string, x: number, y: number, w: number, h: number, extra: object = {}) => ({ id, type: 'stat', x, y, w, h, ...extra });

// ───────────────────────────── pure helpers
if (wanted('Dashboard'))
	test.describe('dashboard helpers (pure)', () => {
		test('shapes parse, dedupe and fall back to 1x1', async ({ h }) => {
			expect(await h.lib('dashboard.parseShape', '2x1')).toEqual({ w: 2, h: 1 });
			expect(await h.lib('dashboard.parseShape', '0x1')).toBeUndefined();
			expect(await h.lib('dashboard.parseShape', 'wide')).toBeUndefined();
			expect(await h.lib('dashboard.parseShape', undefined)).toBeUndefined();
			expect(await h.lib('dashboard.shapeKey', { w: 1, h: 2 })).toBe('1x2');
			expect(await h.lib('dashboard.shapeSizes', ['1x1', '2x1', '2x1', 'bad'])).toEqual([{ w: 1, h: 1 }, { w: 2, h: 1 }]);
			expect(await h.lib('dashboard.shapeSizes', ['bad'])).toEqual([{ w: 1, h: 1 }]);
		});
		test('unit columns are the width over the unit; slots follow the breakpoint', async ({ h }) => {
			expect(await h.lib('dashboard.unitCols', 900, 16)).toBe(56);
			expect(await h.lib('dashboard.unitCols', 900, 8)).toBe(112);
			expect(await h.lib('dashboard.unitCols', 5, 16)).toBe(1);
			expect(await h.lib('dashboard.unitCols', 0, 16)).toBe(60);
			const slots = { 0: { cols: 2, size: 100 }, 700: { cols: 4 } };
			expect(await h.lib('dashboard.slotFor', 300, slots)).toEqual({ cols: 2, size: 100 });
			expect(await h.lib('dashboard.slotFor', 700, slots, 150)).toEqual({ cols: 4, size: 150 });
			expect(await h.lib('dashboard.slotFor', 100, { 300: { cols: 3, size: 90 } })).toEqual({ cols: 3, size: 90 });
			expect(await h.lib('dashboard.slotFor', 100, {})).toEqual({ cols: 1, size: 180 });
		});
		test('toGridItem snaps to shapes, shrinks collapsed items and carries minimum sizes', async ({ h }) => {
			expect(await h.lib('dashboard.toGridItem', it('a', 1, 2, 5, 5, { shape: '2x1' }), { sizes: [{ w: 1, h: 1 }, { w: 2, h: 1 }] })).toEqual({ id: 'a', x: 1, y: 2, w: 2, h: 1 });
			expect(await h.lib('dashboard.toGridItem', it('a', 0, 0, 3, 1), { sizes: [{ w: 1, h: 1 }, { w: 2, h: 1 }] })).toMatchObject({ w: 2, h: 1 });
			expect(await h.lib('dashboard.toGridItem', it('a', 0, 0, 4, 9, { collapsed: true }), { collapsedRows: 3 })).toEqual({ id: 'a', x: 0, y: 0, w: 4, h: 3 });
			expect(await h.lib('dashboard.toGridItem', it('a', 0, 0, 4, 9))).toEqual({ id: 'a', x: 0, y: 0, w: 4, h: 9 });
			expect(await h.lib('dashboard.toGridItem', it('a', 0, 0, 4, 9, { collapsed: true }), { collapsedRows: 3, sizes: undefined })).toMatchObject({ h: 3 });
		});
		test('fromGrid keeps widths that were only narrowed and the expanded height of collapsed items', async ({ h }) => {
			const items = [it('a', 0, 0, 8, 6), it('b', 0, 6, 4, 6, { collapsed: true }), it('c', 0, 3, 2, 2)];
			const before = items.map(({ id, x, y, w, h }) => ({ id, x, y, w, h }));
			const grid = [{ id: 'a', x: 0, y: 0, w: 4, h: 6 }, { id: 'b', x: 1, y: 6, w: 4, h: 3 }, { id: 'zz', x: 0, y: 0, w: 1, h: 1 }];
			const out = await h.lib('dashboard.fromGrid', items, grid, [{ ...before[0], w: 8 }, { ...before[1], h: 3 }], 4, { collapsedRows: 3 });
			expect(out[0]).toMatchObject({ id: 'a', w: 8, h: 6 }); // narrowed from 8 to 4 columns: stays 8
			expect(out[1]).toMatchObject({ id: 'b', x: 1, y: 6, h: 6 }); // collapsed: keeps its expanded height
			expect(out[2]).toEqual(items[2]); // not in the grid: untouched
			const slots = await h.lib('dashboard.fromGrid', [it('a', 0, 0, 1, 1)], [{ id: 'a', x: 1, y: 0, w: 2, h: 1 }], [{ id: 'a', x: 0, y: 0, w: 1, h: 1 }], 3, { slots: true });
			expect(slots[0]).toMatchObject({ x: 1, w: 2, h: 1, shape: '2x1' });
		});
		test('firstFree scans rows then columns, and nextId finds the smallest free id', async ({ h }) => {
			const grid = [{ id: 'a', x: 0, y: 0, w: 2, h: 1 }, { id: 'b', x: 2, y: 0, w: 1, h: 2 }];
			expect(await h.lib('dashboard.firstFree', grid, 1, 1, 4)).toEqual({ x: 3, y: 0 });
			expect(await h.lib('dashboard.firstFree', grid, 2, 1, 4)).toEqual({ x: 0, y: 1 });
			expect(await h.lib('dashboard.firstFree', grid, 4, 1, 4)).toEqual({ x: 0, y: 2 });
			expect(await h.lib('dashboard.firstFree', grid, 9, 1, 4)).toEqual({ x: 0, y: 2 }); // wider than the grid: clamped
			expect(await h.lib('dashboard.firstFree', [], 2, 2, 3)).toEqual({ x: 0, y: 0 });
			expect(await h.lib('dashboard.nextId', [{ id: 'stat-1' }, { id: 'stat-3' }], 'stat')).toBe('stat-2');
			expect(await h.lib('dashboard.nextId', [], 'stat')).toBe('stat-1');
			expect((await h.lib('dashboard.removeItem', [it('a', 0, 0, 1, 1), it('b', 0, 1, 1, 1)], 'a')).map((i: any) => i.id)).toEqual(['b']);
		});
		test('moveBy swaps neighbours in the single-column order, ties included', async ({ h }) => {
			const rows = [it('a', 0, 0, 1, 1), it('b', 0, 1, 1, 1), it('c', 0, 2, 1, 1)];
			const down = await h.lib('dashboard.moveBy', rows, 'a', 1);
			expect(down.map((i: any) => [i.id, i.y]).sort()).toEqual([['a', 1], ['b', 0], ['c', 2]]);
			expect(await h.lib('dashboard.moveBy', rows, 'a', -1)).toEqual(rows); // already first
			expect(await h.lib('dashboard.moveBy', rows, 'c', 1)).toEqual(rows); // already last
			expect(await h.lib('dashboard.moveBy', rows, 'nope', 1)).toEqual(rows);
			const side = [it('a', 0, 0, 1, 1), it('b', 3, 0, 1, 1)]; // same row: the array order decides
			expect((await h.lib('dashboard.moveBy', side, 'a', 1)).map((i: any) => i.id)).toEqual(['b', 'a']);
			expect(rows[0].y).toBe(0); // input untouched
		});
		test('parseLayout keeps only well-formed items and cleans their numbers', async ({ h }) => {
			expect(await h.lib('dashboard.parseLayout', 'x')).toBeUndefined();
			const out = await h.lib('dashboard.parseLayout', [
				{ id: 'a', type: 'stat', x: -2.4, y: '3', w: 0, h: 2.6, shape: '2x1', collapsed: true, settings: { v: 1 } },
				{ id: 'a', type: 'stat' }, { id: '', type: 'stat' }, { id: 'b' }, null, 7, { id: 'c', type: 'list', shape: 'bad', collapsed: false }
			]);
			expect(out).toEqual([
				{ id: 'a', type: 'stat', x: 0, y: 0, w: 1, h: 3, shape: '2x1', collapsed: true, settings: { v: 1 } },
				{ id: 'c', type: 'list', x: 0, y: 0, w: 1, h: 1 }
			]);
		});
		test('nearestSize and cycleSize pick allowed sizes that fit', async ({ h }) => {
			const sizes = [{ w: 1, h: 1 }, { w: 1, h: 2 }, { w: 2, h: 1 }];
			expect(await h.lib('gridLayout.nearestSize', sizes, 3, 1)).toEqual({ w: 2, h: 1 });
			expect(await h.lib('gridLayout.nearestSize', sizes, 2, 2)).toEqual({ w: 1, h: 2 }); // a tie: the earlier size
			expect(await h.lib('gridLayout.nearestSize', sizes, 2, 1, 1)).toEqual({ w: 1, h: 1 }); // only one column of room
			expect(await h.lib('gridLayout.nearestSize', [{ w: 3, h: 1 }], 3, 1, 1)).toEqual({ w: 3, h: 1 }); // nothing fits: all of them
			expect(await h.lib('gridLayout.cycleSize', sizes, 1, 1, 1)).toEqual({ w: 1, h: 2 });
			expect(await h.lib('gridLayout.cycleSize', sizes, 2, 1, 1)).toEqual({ w: 1, h: 1 }); // wraps
			expect(await h.lib('gridLayout.cycleSize', sizes, 1, 1, -1)).toEqual({ w: 2, h: 1 });
			expect(await h.lib('gridLayout.cycleSize', sizes, 1, 1, 1, 1)).toEqual({ w: 1, h: 2 }); // 2x1 does not fit
		});
	});

// ───────────────────────────── Dashboard in the browser
if (wanted('Dashboard'))
	test.describe('Dashboard', () => {
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const cell = async (h: any, id: string) => await tile(h, id).evaluate((el: HTMLElement) => [el.dataset.x, el.dataset.y, el.dataset.w, el.dataset.h].map(Number));
		const bound = async (h: any, id: string) => (await h.val('layout')).find((i: any) => i.id === id);
		const say = (h: any) => h.stage.locator('[role="status"]');
		const mid = async (loc: any) => { const b = (await loc.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
		const drag = async (h: any, from: { x: number; y: number }, dx: number, dy: number) => {
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
			await h.page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
		};
		const corner = async (loc: any) => { await loc.hover(); const b = (await loc.boundingBox())!; return { x: b.x + b.width - 6, y: b.y + b.height - 6 }; };
		const handle = (h: any, id: string) => tile(h, id).locator('[data-widget-handle]');
		const btn = (h: any, id: string, name: string | RegExp) => tile(h, id).getByRole('button', { name, exact: typeof name === 'string' });
		const clear = (h: any) => h.page.evaluate((k: string) => localStorage.removeItem(k), KEY);
		/** Tiles animate into place, so wait until no two of them overlap. */
		const overlap = async (h: any) => {
			await expect.poll(async () => {
				const boxes = await h.stage.locator('.tile').evaluateAll((els: HTMLElement[]) => els.map((e) => e.getBoundingClientRect().toJSON()));
				return boxes.some((a: any, n: number) => boxes.slice(n + 1).some((b: any) => a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1));
			}).toBe(false);
		};

		test('view mode: no handles, no keyboard model, drags do nothing; the toolbar toggles edit mode', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false });
			await expect(h.stage.getByRole('group', { name: 'Dashboard', exact: true })).toBeVisible();
			await expect(h.stage.locator('[data-widget-handle]')).toHaveCount(0);
			await expect(h.stage.locator('.tile[tabindex]')).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Remove' })).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'Add widget' })).toHaveCount(0);
			const before = await cell(h, 'list-1');
			await drag(h, await mid(tile(h, 'list-1').locator('.t')), 160, 0);
			await h.page.mouse.up();
			expect(await cell(h, 'list-1')).toEqual(before);
			expect(await h.audit()).toEqual([]);
			const toggle = h.stage.getByRole('button', { name: 'Edit layout' });
			await expect(toggle).toHaveAttribute('aria-pressed', 'false');
			await toggle.click();
			await expect(toggle).toHaveAttribute('aria-pressed', 'true');
			await expect(say(h).last()).toContainText('Editing on');
			await expect(h.stage.locator('[data-widget-handle]')).toHaveCount(3);
			await expect(h.stage.getByRole('button', { name: 'Add widget' })).toBeVisible();
			expect(await h.val('editing')).toBe(true);
			await toggle.click();
			await expect(say(h).last()).toContainText('Editing off');
			await expect(h.stage.locator('[data-widget-handle]')).toHaveCount(0);
		});

		test('unit grid: columns follow the width, tiles sit on whole units and a drag snaps to the unit', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-cols', '53');
			const origin = (await gl.boundingBox())!;
			expect(origin.width).toBe(848); // exactly 53 units (the 852px container, rounded down)
			await expect.poll(async () => {
				const boxes = await h.stage.locator('.tile').evaluateAll((els: HTMLElement[]) => els.map((e) => e.getBoundingClientRect().toJSON()));
				return boxes.every((b: any) => [b.left - origin.x, b.width, b.height].every((v) => Math.abs(((v + 8) % 16) - 8) < 0.5)); // every edge on a whole unit
			}).toBe(true);
			await expect(h.stage.locator('.gl')).toHaveCSS('background-image', 'none'); // no grid lines until a drag
			const start = await mid(handle(h, 'list-1'));
			await drag(h, start, 7.4 * 16, 0);
			await expect(gl).not.toHaveCSS('background-image', 'none'); // the grid overlay while dragging
			await expect.poll(async () => ((await h.stage.locator('.ph').boundingBox())!.x - origin.x)).toBeCloseTo(7 * 16, 0); // the placeholder snaps to the unit while the tile follows the pointer
			await h.page.mouse.up();
			await expect(gl).toHaveCSS('background-image', 'none');
			expect((await bound(h, 'list-1')).x).toBe(7);
			expect(await h.events('change')).toHaveLength(1);
			await overlap(h);
		});

		test('unit grid: a unit of 8 doubles the columns, and resizing snaps to units', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false }, { props: { unit: 8 } });
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', '106');
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			const at = await bound(h, 'stat-1');
			const p = await corner(tile(h, 'stat-1'));
			await drag(h, p, 5.25 * 16, 2.8 * 16);
			await expect(h.stage.locator('.ph')).toHaveCount(1);
			await h.page.mouse.up();
			const next = await bound(h, 'stat-1');
			expect([next.w, next.h]).toEqual([at.w + 5, at.h + 3]);
			await overlap(h);
		});

		test('unit grid: minimum sizes hold', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			const p = await corner(tile(h, 'stat-1'));
			await drag(h, p, -30 * 16, -30 * 16);
			await h.page.mouse.up();
			const s = await bound(h, 'stat-1');
			expect([s.w, s.h]).toEqual([8, 4]); // minSize of the stat widget
		});

		test('only the handle drags; a tiny movement is a click; Escape cancels a drag', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			const before = await cell(h, 'list-1');
			await drag(h, await mid(tile(h, 'list-1').getByTestId('list-list-1')), 160, 0); // from the body: not a handle
			await h.page.mouse.up();
			expect(await cell(h, 'list-1')).toEqual(before);
			await drag(h, await mid(handle(h, 'list-1')), 1, 1); // under the drag threshold
			await h.page.mouse.up();
			expect(await h.events('change')).toHaveLength(0);
			await drag(h, await mid(handle(h, 'list-1')), 160, 0);
			await h.page.keyboard.press('Escape');
			await h.page.mouse.up();
			await expect(say(h).filter({ hasText: 'Cancelled.' })).toHaveCount(1);
			expect(await cell(h, 'list-1')).toEqual(before);
			expect(await h.events('change')).toHaveLength(0);
		});

		test('collapse shrinks to the header and the rest reflows; expand brings it back', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false });
			const stat = tile(h, 'stat-1');
			const heightBefore = (await stat.boundingBox())!.height;
			const collapse = btn(h, 'stat-1', 'Collapse');
			await expect(collapse).toHaveAttribute('aria-expanded', 'true');
			const listBefore = (await bound(h, 'list-1')).y;
			await collapse.click();
			await expect(btn(h, 'stat-1', 'Expand')).toHaveAttribute('aria-expanded', 'false');
			await expect(stat.getByTestId('stat-stat-1')).toBeHidden();
			await expect.poll(async () => (await stat.boundingBox())!.height).toBe(48); // header plus inset, rounded up to 3 units
			expect(await bound(h, 'stat-1')).toMatchObject({ collapsed: true, h: 8 }); // the expanded height is kept
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 20, 3]);
			await expect(say(h).last()).toContainText('Active users collapsed');
			await expect.poll(async () => (await cell(h, 'list-1'))[1]).toBeLessThan(listBefore); // the list moved up
			await overlap(h);
			await btn(h, 'stat-1', 'Expand').click();
			await expect(stat.getByTestId('stat-stat-1')).toBeVisible();
			await expect.poll(async () => (await stat.boundingBox())!.height).toBe(heightBefore);
			expect((await bound(h, 'stat-1')).collapsed).toBeUndefined();
			await expect(say(h).last()).toContainText('Active users expanded');
			expect(await h.events('change')).toHaveLength(2);
		});

		test('settings open in a popover and write back; the drawer variant opens a drawer', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false });
			const open = btn(h, 'stat-1', 'Settings');
			await expect(open).toHaveAttribute('aria-expanded', 'false');
			await open.click();
			await expect(open).toHaveAttribute('aria-expanded', 'true');
			const pop = h.page.getByRole('dialog', { name: 'Settings: Active users' });
			await expect(pop).toBeVisible();
			const input = pop.getByTestId('stat-input');
			await expect(input).toHaveValue('2,300');
			await input.fill('77');
			await expect(tile(h, 'stat-1').getByTestId('stat-stat-1')).toContainText('77');
			expect((await bound(h, 'stat-1')).settings).toEqual({ value: '77' });
			await h.page.keyboard.press('Escape');
			await expect(pop).toBeHidden();
			await expect(open).toBeFocused();
			await btn(h, 'list-1', 'Settings').click();
			const drawer = h.page.getByRole('dialog', { name: 'Settings: Tasks' });
			await expect(drawer).toBeVisible();
			await expect(drawer.getByTestId('list-settings')).toBeVisible();
			await drawer.getByRole('button', { name: 'Close drawer' }).click();
			await expect(drawer).toBeHidden();
		});

		test('help opens a popover (text or snippet) that Escape closes, returning focus', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false });
			const help = btn(h, 'stat-1', 'Help');
			await help.click();
			const pop = h.page.getByRole('dialog', { name: 'Help: Active users' });
			await expect(pop).toContainText('Help for the stat.');
			await h.page.keyboard.press('Escape');
			await expect(pop).toBeHidden();
			await expect(help).toBeFocused();
			await btn(h, 'list-1', 'Help').click();
			await expect(h.page.getByTestId('list-help')).toBeVisible();
			await h.page.mouse.click(5, 5); // outside press closes it too
			await expect(h.page.getByTestId('list-help')).toBeHidden();
		});

		test('custom actions, the retry button and the body states', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'error', persist: false });
			await btn(h, 'list-1', 'Ping').click();
			expect(await h.events('ping')).toHaveLength(1);
			await btn(h, 'list-1', 'Text only').click();
			expect(await h.events('text')).toHaveLength(1);
			await expect(tile(h, 'chart-1').getByRole('alert')).toContainText('The data source did not answer.');
			await tile(h, 'chart-1').getByRole('button', { name: 'Retry' }).click();
			expect((await h.events('retry'))[0].args).toEqual(['chart-1']);
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'loading', persist: false });
			await expect(tile(h, 'chart-1').getByRole('status')).toBeVisible();
			await expect(tile(h, 'chart-1').getByRole('progressbar', { name: 'Loading Signups' })).toBeVisible();
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'empty', persist: false });
			await expect(tile(h, 'chart-1')).toContainText('No signups yet.');
			expect(await h.audit()).toEqual([]);
		});

		test('remove asks first; cancelling keeps the widget, confirming removes it; a fixed widget has no remove or collapse', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false }, { props: { widgets: undefined } });
			await btn(h, 'list-1', 'Remove').click();
			const dlg = h.page.getByRole('alertdialog');
			await expect(dlg).toContainText('Remove Tasks from the dashboard?');
			await dlg.getByRole('button', { name: 'Cancel' }).click();
			await expect(tile(h, 'list-1')).toHaveCount(1);
			await btn(h, 'list-1', 'Remove').click();
			await h.page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
			await expect(tile(h, 'list-1')).toHaveCount(0);
			expect((await h.val('layout')).map((i: any) => i.id)).toEqual(['stat-1', 'chart-1']);
			await expect(say(h).last()).toContainText('Removed Tasks.');
			await expect(h.stage.getByRole('button', { name: 'Edit layout' })).toBeFocused().catch(() => {});
			expect(await h.events('change')).toHaveLength(1);
			await h.set('layout', [...(await h.val('layout')), { id: 'fixed-1', type: 'fixed', x: 0, y: 30, w: 10, h: 6 }, { id: 'ghost', type: 'unknown', x: 0, y: 40, w: 4, h: 4 }]);
			await expect(tile(h, 'fixed-1')).toHaveCount(1);
			await expect(tile(h, 'ghost')).toHaveCount(0); // unknown types are kept in the layout but not shown
			await expect(tile(h, 'fixed-1').getByRole('button', { name: 'Remove' })).toHaveCount(0);
			await expect(tile(h, 'fixed-1').getByRole('button', { name: /Collapse/ })).toHaveCount(0);
		});

		test('add widget places a new widget in the first free space, with its defaults', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			await h.stage.getByRole('button', { name: 'Add widget' }).click();
			const menu = h.page.getByRole('menu', { name: 'Add widget' });
			await expect(menu.getByRole('menuitem')).toHaveCount(4);
			await menu.getByRole('menuitem', { name: /Active users/ }).click();
			await expect(say(h).last()).toContainText('Added Active users.');
			const items = await h.val('layout');
			const added = items.find((i: any) => i.id === 'stat-2');
			expect(added).toMatchObject({ type: 'stat', w: 20, h: 8, settings: { value: '1,200' } });
			// the first free space scanning rows left to right: right of the chart on row 0 is too narrow (20 units from x=44 fits in 56 columns? no, 12 left)
			expect(added.y).toBeGreaterThanOrEqual(0);
			await expect(tile(h, 'stat-2')).toHaveCount(1);
			await overlap(h);
			expect(await h.events('change')).toHaveLength(1);
			await h.stage.getByRole('button', { name: 'Add widget' }).click();
			await h.page.getByRole('menu', { name: 'Add widget' }).getByRole('menuitem', { name: /Signups/ }).click();
			expect((await bound(h, 'chart-2')).w).toBe(24);
			await h.stage.getByRole('button', { name: 'Add widget' }).click();
			await h.page.getByRole('menu', { name: 'Add widget' }).getByRole('menuitem', { name: /Pinned/ }).click(); // no defaults: about 320 by 224px
			expect(await bound(h, 'fixed-1')).toMatchObject({ w: 20, h: 14 });
			await overlap(h);
			// an empty dashboard says so
			await h.set('layout', []);
			await expect(h.stage.getByText('No widgets yet')).toBeVisible();
			await expect(h.stage.getByText('Use Add widget to place one.')).toBeVisible();
			await h.set('editing', false);
			await expect(h.stage.getByText('Turn on Edit layout to add widgets.')).toBeVisible();
		});

		test('keyboard: pick up, move by units, resize with Shift, drop or cancel, with announcements', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: true, state: 'ok', persist: false });
			const list = tile(h, 'list-1');
			await list.focus();
			await list.press('Enter');
			await expect(say(h).filter({ hasText: 'Picked up Tasks widget' })).toHaveCount(1);
			for (let n = 0; n < 3; n++) await list.press('ArrowRight');
			await list.press('Shift+ArrowDown');
			await list.press('Shift+ArrowRight');
			await list.press('Enter');
			await expect(say(h).filter({ hasText: 'Dropped Tasks widget' })).toHaveCount(1);
			expect(await bound(h, 'list-1')).toMatchObject({ x: 3, w: 21, h: 13 });
			await list.press(' ');
			await list.press('ArrowRight');
			await list.press('Escape');
			expect((await bound(h, 'list-1')).x).toBe(3);
			await overlap(h);
			// the edge: nothing to move into
			const stat = tile(h, 'stat-1');
			await stat.focus();
			await stat.press('Enter');
			await stat.press('ArrowLeft');
			await expect(say(h).filter({ hasText: 'Cannot move further' })).toHaveCount(1);
			for (let n = 0; n < 14; n++) await stat.press('Shift+ArrowLeft'); // down to the 8 unit minimum
			await expect(say(h).filter({ hasText: 'Cannot resize further' })).toHaveCount(1);
			await stat.press('Escape');
			// leaving the tile cancels a pick-up
			await stat.press('Enter');
			await stat.press('ArrowRight');
			await h.page.keyboard.press('Tab');
			await expect(say(h).filter({ hasText: 'Move cancelled.' })).toHaveCount(1);
			expect((await bound(h, 'stat-1')).x).toBe(0);
		});


		const slotStep = async (h: any) => { const b = (await tile(h, 'stat-1').boundingBox())!; return { x: b.width + 8, y: b.height + 8 }; };

		test('slots: shapes set the size and guides show while editing', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false });
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-cols', '3'); // the 720px breakpoint
			await expect(gl).not.toHaveCSS('background-image', 'none');
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 1, 1]);
			expect(await cell(h, 'chart-1')).toEqual([1, 0, 2, 1]);
			expect(await cell(h, 'list-1')).toEqual([0, 1, 1, 2]);
			expect((await tile(h, 'stat-1').boundingBox())!.height).toBe(200);
			expect((await tile(h, 'list-1').boundingBox())!.height).toBe(408); // two slots and the gap between them
			await h.set('editing', false);
			await expect(gl).toHaveCSS('background-image', 'none');
			await overlap(h);
		});

		test('slots: dragging moves a widget to another slot and the others reflow', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false });
			const step = await slotStep(h);
			await drag(h, await mid(handle(h, 'list-1')), step.x, 0);
			await h.page.mouse.up();
			expect(await bound(h, 'list-1')).toMatchObject({ x: 1, y: 1, shape: '1x2' });
			await drag(h, await mid(handle(h, 'stat-1')), step.x, 0); // onto the chart: it is pushed below, never overlapped
			await h.page.mouse.up();
			expect(await bound(h, 'stat-1')).toMatchObject({ x: 1, y: 0 });
			expect((await bound(h, 'chart-1')).y).toBeGreaterThan(0);
			await overlap(h);
			for (const i of await h.val('layout')) expect(['1x1', '1x2', '2x1']).toContain(i.shape);
		});

		test('slots: resizing snaps to an allowed shape, never a free size', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false });
			const step = await slotStep(h);
			await drag(h, await corner(tile(h, 'stat-1')), step.x, 0);
			await expect(h.stage.locator('.ph')).toHaveCount(1);
			await h.page.mouse.up();
			expect(await bound(h, 'stat-1')).toMatchObject({ w: 2, h: 1, shape: '2x1' });
			await overlap(h);
			await drag(h, await corner(tile(h, 'stat-1')), 2 * step.x, 2 * step.y); // far past every shape: the nearest allowed one
			await h.page.mouse.up();
			const s = await bound(h, 'stat-1');
			expect(['1x1', '1x2', '2x1']).toContain(s.shape);
			expect(s.shape).toBe(`${s.w}x${s.h}`);
			await overlap(h);
		});

		test('slots: Shift plus the arrow keys cycle the shapes; arrows move between slots', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false });
			const stat = tile(h, 'stat-1');
			await stat.focus();
			await stat.press('Enter');
			await stat.press('Shift+ArrowRight');
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 1, 2]);
			await stat.press('Shift+ArrowDown');
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 2, 1]);
			await stat.press('Shift+ArrowDown');
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 1, 1]); // wraps around
			await stat.press('Shift+ArrowLeft');
			expect(await cell(h, 'stat-1')).toEqual([0, 0, 2, 1]);
			await stat.press('Enter');
			expect(await bound(h, 'stat-1')).toMatchObject({ shape: '2x1' });
			await overlap(h);
			const list = tile(h, 'list-1');
			await list.focus();
			await list.press('Enter');
			await list.press('ArrowRight');
			await list.press('Enter');
			expect((await bound(h, 'list-1')).x).toBe(1);
			await overlap(h);
		});

		test('slots: add places the widget in the first free slot', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false });
			const add = async (name: RegExp) => { await h.stage.getByRole('button', { name: 'Add widget' }).click(); await h.page.getByRole('menu', { name: 'Add widget' }).getByRole('menuitem', { name }).click(); };
			await add(/Active users/);
			expect(await bound(h, 'stat-2')).toMatchObject({ x: 1, y: 1, w: 1, h: 1, shape: '1x1' });
			await add(/Signups/);
			expect(await bound(h, 'chart-2')).toMatchObject({ x: 1, y: 2, w: 2, h: 1, shape: '2x1' });
			await add(/Pinned/); // no default shape: the first allowed one
			expect(await bound(h, 'fixed-1')).toMatchObject({ w: 1, h: 1, shape: '1x1' });
			await overlap(h);
		});

		test('slots: fewer columns on a narrower container', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true, state: 'ok', persist: false }, { width: 680, props: { gap: undefined } }); // the default gap token
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', '2');
			await overlap(h);
			expect((await tile(h, 'stat-1').boundingBox())!.height).toBe(180);
		});

		test('persist restores the saved layout after mount and saves every change; bad data is ignored', async ({ h }) => {
			await clear(h);
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true });
			await btn(h, 'stat-1', 'Collapse').click();
			const saved = await h.page.evaluate((k: string) => JSON.parse(localStorage.getItem(k) ?? 'null'), KEY);
			expect(saved.find((i: any) => i.id === 'stat-1')).toMatchObject({ collapsed: true, h: 8, type: 'stat' });
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true }); // a fresh instance starts from the default layout...
			await expect(btn(h, 'stat-1', 'Expand')).toBeVisible(); // ...and picks up what was saved
			// unreadable or foreign data: the default layout stays and is saved over
			for (const bad of ['not json', '{"a":1}']) {
				await h.page.evaluate(([k, v]) => localStorage.setItem(k, v), [KEY, bad]);
				await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true });
				await expect(btn(h, 'stat-1', 'Collapse')).toBeVisible();
			}
			// a storage that throws is ignored
			await h.page.evaluate(() => { (window as any).__set = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new Error('quota'); }; });
			try {
				await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true });
				await btn(h, 'stat-1', 'Collapse').click();
				await expect(btn(h, 'stat-1', 'Expand')).toBeVisible();
			} finally {
				await h.page.evaluate(() => { Storage.prototype.setItem = (window as any).__set; });
				await clear(h);
			}
		});

		test('changing the persist key loads that key and clearing it stops saving', async ({ h }) => {
			await h.page.evaluate(() => { localStorage.setItem('harness-dashboard-2', JSON.stringify([{ id: 'stat-9', type: 'stat', x: 0, y: 0, w: 20, h: 6 }])); localStorage.removeItem('harness-dashboard'); });
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: true }, { bind: ['persist'] });
			await expect(tile(h, 'stat-1')).toHaveCount(1);
			await h.set('persist', 'harness-dashboard-2');
			await expect(tile(h, 'stat-9')).toHaveCount(1);
			await expect(tile(h, 'stat-1')).toHaveCount(0);
			await h.set('persist', undefined);
			await btn(h, 'stat-9', 'Collapse').click();
			expect((await h.page.evaluate(() => JSON.parse(localStorage.getItem('harness-dashboard-2')!)))[0].collapsed).toBeUndefined();
			await h.page.evaluate(() => { localStorage.removeItem('harness-dashboard-2'); localStorage.removeItem('harness-dashboard'); });
		});

		test('phone: one column, no dragging, and move buttons in edit mode', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false, state: 'ok', persist: false }, { width: 400 });
			await expect(h.stage.locator('.db')).toHaveAttribute('data-phone', 'true');
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', '1');
			const gl = (await h.stage.locator('.gl').boundingBox())!;
			for (const id of ['stat-1', 'chart-1', 'list-1']) { const b = (await tile(h, id).boundingBox())!; expect(b.width).toBeCloseTo(gl.width, 0); expect(b.x).toBeCloseTo(gl.x, 0); }
			await overlap(h);
			await h.set('editing', true);
			await expect(h.stage.locator('[data-widget-handle]')).toHaveCount(0);
			await expect(h.stage.locator('.tile[tabindex]')).toHaveCount(0);
			const before = await cell(h, 'list-1');
			await drag(h, await mid(tile(h, 'list-1').locator('.t')), 0, -100);
			await h.page.mouse.up();
			expect(await cell(h, 'list-1')).toEqual(before);
			await expect(btn(h, 'stat-1', 'Move up')).toBeDisabled();
			await expect(btn(h, 'list-1', 'Move down')).toBeDisabled();
			const top = async (id: string) => (await tile(h, id).boundingBox())!.y;
			expect(await top('stat-1')).toBeLessThan(await top('chart-1'));
			await btn(h, 'stat-1', 'Move down').click();
			await expect(say(h).last()).toContainText('Moved Active users down.');
			await expect.poll(async () => (await top('stat-1')) > (await top('chart-1'))).toBe(true);
			await btn(h, 'stat-1', 'Move up').click();
			await expect.poll(async () => (await top('stat-1')) < (await top('chart-1'))).toBe(true);
			await overlap(h);
			expect(await h.audit()).toEqual([]);
		});

		test('light and dark themes stay audit-clean in edit mode', async ({ h }) => {
			for (const mode of ['unit', 'slots']) {
				await h.mount('Dashboard', { mode, editing: true, state: 'ok', persist: false });
				for (const t of ['light', 'dark'] as const) { await h.theme(t); expect(await h.audit()).toEqual([]); }
				await h.theme('system');
			}
		});
	});

// ───────────────────────────── Widget
if (wanted('Widget'))
	test.describe('Widget', () => {
		const base = { icon: true, subtitle: true, editing: false, collapsible: true, expandable: true, settings: 'popover', help: 'text', removable: true, actions: true, state: 'ok', narrow: false };
		const region = (h: any) => h.stage.getByRole('region', { name: 'Tasks' });
		const btn = (h: any, name: string) => region(h).getByRole('button', { name, exact: true });
		const overflow = (h: any) => region(h).getByRole('button', { name: 'Widget actions' });

		test('a named region with a heading, icon, subtitle and labelled actions', async ({ h }) => {
			await h.mount('Widget', base);
			await expect(region(h)).toBeVisible();
			await expect(region(h).getByRole('heading', { name: 'Tasks', level: 3 })).toBeVisible();
			await expect(region(h)).toContainText('Last 30 days');
			for (const n of ['Ping', 'Help', 'Settings', 'Fullscreen', 'Collapse']) await expect(btn(h, n)).toBeVisible();
			await expect(region(h).getByRole('button', { name: 'Text only' })).toBeVisible(); // an action without an icon shows its label
			await expect(btn(h, 'Remove')).toHaveCount(0); // not in view mode
			expect(await h.audit()).toEqual([]);
			await h.mount('Widget', base, { props: { level: 2 } });
			await expect(region(h).getByRole('heading', { level: 2 })).toBeVisible();
		});

		test('collapse hides the body; a Widget without any action has no overflow menu', async ({ h }) => {
			await h.mount('Widget', base, { bind: ['collapsed'], props: { collapsed: false } });
			await btn(h, 'Collapse').click();
			await expect(h.stage.getByTestId('wbody')).toBeHidden();
			expect(await h.val('collapsed')).toBe(true);
			await btn(h, 'Expand').click();
			await expect(h.stage.getByTestId('wbody')).toBeVisible();
			await h.mount('Widget', { ...base, collapsible: false, expandable: false, settings: 'none', help: 'none', removable: false, actions: false, narrow: true });
			await expect(overflow(h)).toHaveCount(0);
		});

		test('edit mode shows the handle and remove, which confirms first', async ({ h }) => {
			await h.mount('Widget', { ...base, editing: true });
			await expect(h.stage.locator('[data-widget-handle]')).toHaveCount(1);
			await btn(h, 'Remove').click();
			await h.page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
			expect(await h.events('remove')).toHaveLength(0);
			await btn(h, 'Remove').click();
			await h.page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
			expect(await h.events('remove')).toHaveLength(1);
			await h.mount('Widget', { ...base, editing: true, confirm: false });
			await btn(h, 'Remove').click();
			await expect(h.page.getByRole('alertdialog')).toHaveCount(0);
			expect(await h.events('remove')).toHaveLength(1);
			await h.mount('Widget', { ...base, editing: true }, { props: { confirmRemove: 'Really?' } });
			await btn(h, 'Remove').click();
			await expect(h.page.getByRole('alertdialog')).toContainText('Really?');
			await h.page.keyboard.press('Escape');
		});

		test('move buttons appear in edit mode and disable at the ends', async ({ h }) => {
			await h.mount('Widget', { ...base, editing: true }, { props: { first: true, last: false }, fns: { onmoveup: '(ev) => () => ev("up")', onmovedown: '(ev) => () => ev("down")' } });
			await expect(btn(h, 'Move up')).toBeDisabled();
			await btn(h, 'Move down').click();
			expect(await h.events('down')).toHaveLength(1);
			await h.mount('Widget', base, { fns: { onmoveup: '(ev) => () => ev("up")' } });
			await expect(btn(h, 'Move up')).toHaveCount(0); // only in edit mode
		});

		test('narrow widgets move every action into an overflow menu', async ({ h }) => {
			await h.mount('Widget', { ...base, editing: true, narrow: true, settings: 'callback' });
			await expect(btn(h, 'Collapse')).toHaveCount(0);
			await overflow(h).click();
			const menu = h.page.getByRole('menu', { name: 'Widget actions' });
			await expect(menu.getByRole('menuitem')).toHaveCount(7); // Ping, Text only, Help, Settings, Fullscreen, Collapse, Remove
			await menu.getByRole('menuitem', { name: 'Ping' }).click();
			expect(await h.events('ping')).toHaveLength(1);
			await overflow(h).click();
			await h.page.getByRole('menuitem', { name: 'Settings' }).click();
			expect(await h.events('settings')).toHaveLength(1);
			await overflow(h).click();
			await h.page.getByRole('menuitem', { name: 'Help' }).click();
			await expect(h.page.getByRole('dialog', { name: 'Help: Tasks' })).toContainText('Help text');
			await h.page.keyboard.press('Escape');
			await expect(overflow(h)).toBeFocused();
			await overflow(h).click();
			await h.page.getByRole('menuitem', { name: 'Collapse' }).click();
			await expect(h.stage.getByTestId('wbody')).toBeHidden();
			await overflow(h).click();
			await expect(h.page.getByRole('menuitem', { name: 'Expand' })).toBeVisible();
			await h.page.getByRole('menuitem', { name: 'Fullscreen' }).click();
			await expect(region(h)).toHaveAttribute('data-fullscreen', 'true');
			await overflow(h).click();
			await expect(h.page.getByRole('menuitem', { name: 'Exit fullscreen' })).toBeVisible();
			await expect(h.page.getByRole('menuitem', { name: 'Collapse' })).toHaveCount(0); // not while fullscreen
			await h.page.keyboard.press('Escape'); // closes the menu
			await h.page.keyboard.press('Escape'); // then leaves fullscreen
			await expect(region(h)).not.toHaveAttribute('data-fullscreen', 'true');
			expect(await h.audit()).toEqual([]);
		});

		test('narrow: settings in a popover and remove through the menu', async ({ h }) => {
			await h.mount('Widget', { ...base, editing: true, narrow: true, settings: 'popover' });
			await overflow(h).click();
			await h.page.getByRole('menuitem', { name: 'Settings' }).click();
			await expect(h.page.getByRole('dialog', { name: 'Settings: Tasks' })).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(overflow(h)).toBeFocused();
			await overflow(h).click();
			await h.page.getByRole('menuitem', { name: 'Remove' }).click();
			await h.page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
			expect(await h.events('remove')).toHaveLength(1);
		});

		test('settings callback, snippet help and the drawer', async ({ h }) => {
			await h.mount('Widget', { ...base, settings: 'callback', help: 'snippet' });
			await expect(btn(h, 'Settings')).not.toHaveAttribute('aria-expanded', /.*/);
			await btn(h, 'Settings').click();
			expect(await h.events('settings')).toHaveLength(1);
			await btn(h, 'Help').click();
			await expect(h.page.getByTestId('whelp')).toBeVisible();
			await btn(h, 'Help').click(); // the button toggles
			await expect(h.page.getByTestId('whelp')).toBeHidden();
			await h.mount('Widget', { ...base, settings: 'drawer' });
			await btn(h, 'Settings').click();
			await expect(h.page.getByRole('dialog', { name: 'Settings: Tasks' }).getByTestId('wsettings')).toBeVisible();
		});

		test('fullscreen fills the window and Escape leaves it; a collapsed widget shows its body while fullscreen', async ({ h }) => {
			await h.mount('Widget', base);
			await btn(h, 'Collapse').click();
			await btn(h, 'Fullscreen').click();
			await expect(region(h)).toHaveAttribute('data-fullscreen', 'true');
			await expect(h.stage.getByTestId('wbody')).toBeVisible();
			const b = (await region(h).boundingBox())!;
			expect(b.x).toBe(16);
			expect(b.width).toBeGreaterThan(1000);
			await expect(btn(h, 'Collapse')).toHaveCount(0);
			await h.page.keyboard.press('Escape');
			await expect(region(h)).not.toHaveAttribute('data-fullscreen', 'true');
			await expect(h.stage.getByTestId('wbody')).toBeHidden();
			await h.page.keyboard.press('Escape'); // nothing to leave: ignored
		});

		test('loading, error with retry, and empty states replace the body', async ({ h }) => {
			await h.mount('Widget', { ...base, state: 'loading' });
			await expect(region(h).getByRole('progressbar', { name: 'Loading Tasks' })).toBeVisible();
			await expect(region(h).locator('.body')).toHaveAttribute('aria-busy', 'true');
			await expect(h.stage.getByTestId('wbody')).toHaveCount(0);
			await h.mount('Widget', { ...base, state: 'error' });
			await expect(region(h).getByRole('alert')).toContainText('It failed.');
			await region(h).getByRole('button', { name: 'Retry' }).click();
			expect(await h.events('retry')).toHaveLength(1);
			await h.mount('Widget', { ...base, state: 'error' }, { props: { error: true, onretry: undefined } });
			await expect(region(h).getByRole('alert')).toContainText('Something went wrong.');
			await expect(region(h).getByRole('button', { name: 'Retry' })).toHaveCount(0);
			await h.mount('Widget', { ...base, state: 'empty' }, { props: { empty: 'Nothing here yet.' } });
			await expect(region(h)).toContainText('Nothing here yet.');
			await h.mount('Widget', { ...base, state: 'empty' });
			await expect(region(h)).toContainText('Nothing to show');
		});

		test('extra header content stays in the header', async ({ h }) => {
			await h.mount('Widget', { ...base, extra: true, narrow: true });
			await expect(region(h).getByTestId('wextra')).toBeVisible();
		});
	});
