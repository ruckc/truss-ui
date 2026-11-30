import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

const it = (id: string, x: number, y: number, w: number, h: number, extra: object = {}) => ({ id, x, y, w, h, ...extra });
const pos = (l: any[]) => Object.fromEntries(l.map((i) => [i.id, [i.x, i.y, i.w, i.h]]));

// ───────────────────────────── layout engine (pure)
if (wanted('GridLayout'))
	test.describe('grid-layout engine', () => {
		test('compact pulls tiles up and clamps into the grid', async ({ h }) => {
			const out = await h.lib('gridLayout.compact', [it('a', 0, 5, 4, 2), it('b', 20, 9, 4, 2), it('c', 0, 12, 3, 1)], 12);
			expect(pos(out)).toEqual({ a: [0, 0, 4, 2], b: [8, 0, 4, 2], c: [0, 2, 3, 1] });
		});
		test('compact resolves overlapping input', async ({ h }) => {
			const out = await h.lib('gridLayout.compact', [it('a', 0, 0, 6, 2), it('b', 3, 0, 6, 2)], 12);
			expect(pos(out)).toEqual({ a: [0, 0, 6, 2], b: [3, 2, 6, 2] });
		});
		test('clampItem honours min/max sizes and the column count', async ({ h }) => {
			expect(pos([await h.lib('gridLayout.clampItem', it('a', 0, 0, 1, 1, { minW: 3, minH: 2 }), 12)])).toEqual({ a: [0, 0, 3, 2] });
			expect(pos([await h.lib('gridLayout.clampItem', it('a', 0, 0, 9, 9, { maxW: 5, maxH: 4 }), 12)])).toEqual({ a: [0, 0, 5, 4] });
			expect(pos([await h.lib('gridLayout.clampItem', it('a', 10, -3, 6, 1), 4)])).toEqual({ a: [0, 0, 4, 1] });
		});
		test('moveItem pushes colliding tiles down and does not mutate its input', async ({ h }) => {
			const input = [it('a', 0, 0, 4, 2), it('b', 4, 0, 4, 2), it('c', 0, 2, 4, 2)];
			const out = await h.lib('gridLayout.moveItem', input, 'a', 4, 0, 12);
			expect(pos(out)).toEqual({ a: [4, 0, 4, 2], b: [4, 2, 4, 2], c: [0, 0, 4, 2] });
			expect(pos(input)).toEqual({ a: [0, 0, 4, 2], b: [4, 0, 4, 2], c: [0, 2, 4, 2] });
		});
		test('the moved tile stays where it is put; compact fills the hole afterwards', async ({ h }) => {
			const l = [it('a', 0, 0, 4, 2), it('b', 4, 0, 4, 2)];
			const moved = await h.lib('gridLayout.moveItem', l, 'a', 0, 5, 12);
			expect(pos(moved).a).toEqual([0, 5, 4, 2]);
			expect(pos(await h.lib('gridLayout.compact', moved, 12)).a).toEqual([0, 0, 4, 2]);
		});
		test('a tile dragged down past a neighbour swaps with it instead of pushing it along', async ({ h }) => {
			const out = await h.lib('gridLayout.moveItem', [it('a', 0, 0, 4, 2), it('b', 0, 2, 4, 2)], 'a', 0, 2, 12);
			expect(pos(out)).toEqual({ a: [0, 2, 4, 2], b: [0, 0, 4, 2] });
		});
		test('resizeItem respects limits and the grid edge, pushing neighbours down', async ({ h }) => {
			const l = [it('a', 0, 0, 4, 2, { maxW: 6 }), it('b', 0, 2, 4, 2)];
			const out = await h.lib('gridLayout.resizeItem', l, 'a', 9, 3, 12);
			expect(pos(out)).toEqual({ a: [0, 0, 6, 3], b: [0, 3, 4, 2] });
			expect(pos(await h.lib('gridLayout.resizeItem', [it('a', 10, 0, 2, 1)], 'a', 5, 1, 12)).a).toEqual([10, 0, 2, 1]);
			expect(pos(await h.lib('gridLayout.resizeItem', [it('a', 7, 0, 2, 1)], 'a', 9, 1, 12)).a).toEqual([7, 0, 5, 1]);
		});
		test('static tiles never move and cannot be overlapped', async ({ h }) => {
			const l = [it('s', 4, 0, 4, 2, { static: true }), it('a', 0, 0, 4, 2), it('b', 4, 2, 4, 2)];
			expect(pos(await h.lib('gridLayout.moveItem', l, 's', 0, 5, 12)).s).toEqual([4, 0, 4, 2]);
			expect(pos(await h.lib('gridLayout.moveItem', l, 'a', 3, 0, 12)).a).toEqual([0, 0, 4, 2]);
			const c = await h.lib('gridLayout.compact', [it('s', 0, 3, 4, 2, { static: true }), it('a', 0, 9, 4, 1)], 12);
			expect(pos(c)).toEqual({ s: [0, 3, 4, 2], a: [0, 5, 4, 1] }); // it cannot hop over the static tile
		});
		test('colsFor maps a container width to columns', async ({ h }) => {
			const bp = { 0: 1, 600: 6, 1000: 12 };
			expect(await h.lib('gridLayout.colsFor', 320, bp, 12)).toBe(1);
			expect(await h.lib('gridLayout.colsFor', 600, bp, 12)).toBe(6);
			expect(await h.lib('gridLayout.colsFor', 999, bp, 12)).toBe(6);
			expect(await h.lib('gridLayout.colsFor', 2000, bp, 12)).toBe(12);
			expect(await h.lib('gridLayout.colsFor', 100, { 400: 4, 800: 8 }, 12)).toBe(4);
			expect(await h.lib('gridLayout.colsFor', 100, undefined, 12)).toBe(12);
		});
		test('fitToCols narrows a layout without overlaps', async ({ h }) => {
			const out = await h.lib('gridLayout.fitToCols', [it('a', 0, 0, 6, 2), it('b', 6, 0, 6, 2)], 6);
			expect(pos(out)).toEqual({ a: [0, 0, 6, 2], b: [0, 2, 6, 2] });
		});
	});

// ───────────────────────────── GridLayout
if (wanted('GridLayout'))
	test.describe('GridLayout', () => {
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const live = (h: any) => h.stage.locator('[role="status"]');
		const cell = async (h: any, id: string) => (await tile(h, id).evaluate((el: HTMLElement) => [el.dataset.x, el.dataset.y, el.dataset.w, el.dataset.h].map(Number)));
		const bound = async (h: any, id: string) => { const i = (await h.val('items')).find((x: any) => x.id === id); return [i.x, i.y, i.w, i.h]; };
		const drag = async (h: any, from: { x: number; y: number }, dx: number, dy: number) => {
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 3 });
			await h.page.mouse.move(from.x + dx, from.y + dy, { steps: 3 });
		};
		const mid = async (loc: any) => { const b = (await loc.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };

		for (const [i, c] of sample('GridLayout').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('GridLayout', { ...c, labels: false });
				const tiles = h.stage.locator('.tile');
				await expect(tiles).toHaveCount(4);
				await expect(h.stage.getByRole('group', { name: 'Dashboard layout' })).toHaveCount(1);
				// pitch mode (#312): the column count is however many 16px cells fit in the container
				const pitched = typeof c.pitch === 'number';
				const colsNow = pitched ? String(Math.floor(await h.stage.locator('.glx').evaluate((el: HTMLElement) => el.clientWidth) / 16)) : String(c.cols);
				await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', colsNow);
				const resizeKey = pitched ? 'Alt+ArrowDown' : 'Shift+ArrowDown'; // Shift moves by keyStep in pitch mode
				// tiles never overlap and stay inside the grid
				const boxes = await tiles.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
				const gl = (await h.stage.locator('.gl').boundingBox())!;
				for (const [n, a] of boxes.entries()) {
					expect(a.right).toBeLessThanOrEqual(gl.x + gl.width + 1);
					for (const b of boxes.slice(n + 1)) expect(a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1).toBe(false);
				}

				if (!c.editable) {
					await expect(h.stage.locator('.tile[tabindex]')).toHaveCount(0);
					await expect(h.stage.locator('.rh')).toHaveCount(0);
					const before = await cell(h, 'd');
					const p = await mid(tile(h, 'd'));
					await drag(h, p, 200, -150);
					await h.page.mouse.up();
					expect(await cell(h, 'd')).toEqual(before);
					expect(await h.events('change')).toHaveLength(0);
					return;
				}

				// keyboard: pick up, resize, drop
				const d = tile(h, 'd');
				await d.focus();
				await expect(d).toHaveAttribute('tabindex', '0');
				const [dx, dy, dw, dh] = await cell(h, 'd');
				await d.press('Enter');
				await expect(live(h)).toContainText('Picked up Tile d');
				await expect(d).toHaveAttribute('data-picked', 'true');
				await d.press(resizeKey);
				await expect(live(h)).toContainText('Resized');
				expect(await cell(h, 'd')).toEqual([dx, dy, dw, dh + 1]);
				expect(await h.events('change')).toHaveLength(0); // nothing is committed until the drop
				await d.press('Enter');
				await expect(live(h)).toContainText('Dropped Tile d');
				expect(await bound(h, 'd')).toEqual([dx, dy, dw, dh + 1]);
				expect(await h.events('change')).toHaveLength(1);

				// keyboard: Escape cancels
				await d.press(' ');
				await d.press(resizeKey);
				await d.press('Escape');
				await expect(live(h)).toContainText('Cancelled');
				expect(await cell(h, 'd')).toEqual([dx, dy, dw, dh + 1]);
				expect(await h.events('change')).toHaveLength(1);
				// arrows do nothing until a tile is picked up
				await d.press('ArrowRight');
				expect(await cell(h, 'd')).toEqual([dx, dy, dw, dh + 1]);

				// keyboard: move. Tile a goes down past d (its x is free of b/c only when d is full width, so use ArrowDown repeatedly)
				const a = tile(h, 'a');
				await a.focus();
				const [, ay] = await cell(h, 'a');
				await a.press('Enter');
				for (let n = 0; n < 6; n++) await a.press('ArrowDown');
				await a.press('Enter');
				expect((await bound(h, 'a'))[1]).toBeGreaterThan(ay);

				// static tiles are not interactive
				if (c.withStatic) {
					await expect(tile(h, 'b')).not.toHaveAttribute('tabindex', /.*/);
					await expect(tile(h, 'b')).toHaveAttribute('data-static', 'true');
					const before = await cell(h, 'b');
					const p = await mid(tile(h, 'b'));
					await drag(h, p, 0, 300);
					await h.page.mouse.up();
					expect(await cell(h, 'b')).toEqual(before);
				}

				// pointer: resize from the corner snaps to rows and writes back
				await h.reset();
				await h.mount('GridLayout', c);
				const hit = tile(h, 'd');
				await hit.hover();
				const bb = (await hit.boundingBox())!;
				const rowStep = pitched ? 16 : 68; // rowHeight 60 + gap 8, or one 16px cell
				const dh0 = (await bound(h, 'd'))[3];
				await drag(h, { x: bb.x + bb.width - 6, y: bb.y + bb.height - 6 }, 0, rowStep * 2);
				await expect(h.stage.locator('.ph')).toHaveCount(1);
				await h.page.mouse.up();
				await expect(h.stage.locator('.ph')).toHaveCount(0);
				expect((await bound(h, 'd'))[3]).toBe(dh0 + 2);
				expect(await h.events('change')).toHaveLength(1);

				// pointer: drag a tile below the rest (whole tile, or only the handle when one is set)
				await h.mount('GridLayout', c);
				const t = tile(h, 'a');
				if (c.handle) {
					const body = await mid(h.stage.getByTestId('in-a'));
					await drag(h, body, 0, rowStep * 6);
					await h.page.mouse.up();
					expect(await h.events('change')).toHaveLength(0); // dragging from outside the handle does nothing
				}
				const grab = await mid(c.handle ? h.stage.getByTestId('hd-a') : h.stage.getByTestId('in-a'));
				const before = await cell(h, 'a');
				await drag(h, grab, 0, rowStep * 7);
				await expect(h.stage.locator('.ph')).toHaveCount(1);
				await expect(t).toHaveAttribute('data-active', 'true');
				await h.page.mouse.up();
				const after = await bound(h, 'a');
				expect(after[1]).toBeGreaterThan(before[1]);
				expect(await h.events('change')).toHaveLength(1);
				expect(await h.audit()).toEqual([]);
			});
		}

		test('breakpoints change the column count with the container width', async ({ h }) => {
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: true, withStatic: false }, { width: 500 });
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', '3');
			const boxes = await h.stage.locator('.tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			const gl = (await h.stage.locator('.gl').boundingBox())!;
			for (const b of boxes) expect(b.right).toBeLessThanOrEqual(gl.x + gl.width + 1);
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: true, withStatic: false }, { width: 900 });
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-cols', '12');
		});

		test('Escape cancels an in-flight pointer drag', async ({ h }) => {
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false });
			const p = await mid(h.stage.getByTestId('in-a'));
			await drag(h, p, 0, 300);
			await h.page.keyboard.press('Escape');
			await h.page.mouse.up();
			expect(await cell(h, 'a')).toEqual([0, 0, 4, 2]);
			expect(await h.events('change')).toHaveLength(0);
		});
	});
