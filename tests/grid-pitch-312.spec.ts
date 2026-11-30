import { test, expect } from './fixtures';
import { wanted } from './helpers';
import { FR } from '../src/harness/french';

// GridLayout pitch mode (#312): a fixed-cell canvas. One cell is 16px each way, the column count is however many cells fit in the
// container, tiles are placed freely and keep their pixel box at every width, nothing is clamped or compacted.
const PITCH = 16;
const base = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false, pitch: PITCH };
/** The harness stage has 24px padding on each side: a stage this wide has an `inner` px content area. */
const W = (inner: number) => inner + 48;
const t = (id: string, x: number, y: number, w: number, h: number, extra: object = {}) => ({ id, x, y, w, h, ...extra });
const box = async (loc: any) => (await loc.boundingBox())!;
const centre = async (loc: any) => { const b = await box(loc); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

if (wanted('GridLayout'))
	test.describe('GridLayout: pitch mode (#312)', () => {
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const gl = (h: any) => h.stage.locator('.gl');
		const host = (h: any) => h.stage.locator('.glx');
		const live = (h: any) => h.stage.locator('[role="status"]');
		const cell = (h: any, id: string) => tile(h, id).evaluate((el: HTMLElement) => [el.dataset.x, el.dataset.y, el.dataset.w, el.dataset.h].map(Number));
		const bound = async (h: any, id: string) => { const i = (await h.val('items')).find((x: any) => x.id === id); return [i.x, i.y, i.w, i.h]; };
		/** A tile's box relative to the canvas's top-left corner. */
		const rel = async (h: any, id: string) => {
			const [g, b] = await Promise.all([box(gl(h)), box(tile(h, id))]);
			return [b.x - g.x, b.y - g.y, b.width, b.height].map((v) => Math.round(v));
		};
		const mountP = (h: any, items: unknown[], width = W(1280), props: Record<string, unknown> = {}) =>
			h.mount('GridLayout', base, { width, props: { items, ...props }, bind: ['items', 'visibleCols'] });

		test('data-cols is floor(area / pitch): 1280, 1920 and 3840 px areas', async ({ h }) => {
			for (const [area, cols] of [[1280, 80], [1920, 120], [3840, 240], [1000, 62]] as const) {
				await mountP(h, [t('a', 0, 0, 10, 6)], W(area));
				await expect(gl(h)).toHaveAttribute('data-cols', String(cols));
				await expect(gl(h)).toHaveAttribute('data-pitch', 'true');
				await expect.poll(() => h.val('visibleCols')).toBe(cols);
				expect((await h.events('colschange')).at(-1)?.args).toEqual([cols]);
			}
		});

		test('an x=70, w=30 tile keeps its pixel box at 1920 and 1280, and the area scrolls sideways', async ({ h }) => {
			const items = [t('wide', 70, 2, 30, 10), t('a', 0, 0, 10, 6)];
			await mountP(h, items, W(1920));
			expect(await rel(h, 'wide')).toEqual([70 * PITCH, 2 * PITCH, 30 * PITCH, 10 * PITCH]);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(false);
			// the tile reaches past the 80 visible columns: no clamp, no reflow; the canvas widens and the wrapper scrolls
			await mountP(h, items, W(1280));
			await expect(gl(h)).toHaveAttribute('data-cols', '80');
			expect(await rel(h, 'wide')).toEqual([70 * PITCH, 2 * PITCH, 30 * PITCH, 10 * PITCH]);
			expect(await cell(h, 'wide')).toEqual([70, 2, 30, 10]);
			expect((await box(gl(h))).width).toBe((100 + 4) * PITCH); // editable: 4 free columns right of the right-most tile (#315)
			expect(await host(h).evaluate((el: HTMLElement) => [getComputedStyle(el).overflowX, el.scrollWidth > el.clientWidth])).toEqual(['auto', true]);
			expect(await h.events('change')).toHaveLength(0); // nothing is rewritten just because the window is narrower
			// overflow="container": the wrapper does not scroll, the canvas overflows into the scroll area
			await mountP(h, items, W(1280), { overflow: 'container' });
			await h.stage.evaluate((el: HTMLElement) => { el.style.overflow = 'auto'; el.style.height = '400px'; el.style.boxSizing = 'border-box'; });
			expect(await h.stage.evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
			expect(await host(h).evaluate((el: HTMLElement) => getComputedStyle(el).overflowX)).toBe('visible');
		});

		test('no float-up: tiles keep their rows, and the canvas fills the scroll area', async ({ h }) => {
			await mountP(h, [t('a', 0, 40, 10, 6), t('b', 20, 3, 8, 4)]);
			expect(await cell(h, 'a')).toEqual([0, 40, 10, 6]);
			expect(await cell(h, 'b')).toEqual([20, 3, 8, 4]);
			// at least the viewport's height (900px → 56 rows), and a few free rows below the lowest tile
			expect((await box(gl(h))).height).toBe(Math.floor(900 / PITCH) * PITCH);
			// a keyboard move below empty space stays where it was dropped
			const b = tile(h, 'b');
			await b.focus();
			await b.press('Enter');
			for (let i = 0; i < 5; i++) await b.press('Shift+ArrowDown');
			await b.press('Enter');
			expect(await bound(h, 'b')).toEqual([20, 23, 8, 4]);
			expect(await bound(h, 'a')).toEqual([0, 40, 10, 6]);
			// the canvas grows downward as tiles extend
			await mountP(h, [t('a', 0, 80, 10, 6)]);
			expect((await box(gl(h))).height).toBe((86 + 4) * PITCH);
			// minRows still wins when it is the largest
			await mountP(h, [t('a', 0, 0, 10, 6)], W(1280), { minRows: 100 });
			expect((await box(gl(h))).height).toBe(100 * PITCH);
		});

		test('onchange round-trips the layout: only the edited tile and the tiles it pushed change', async ({ h }) => {
			const items = [t('a', 0, 0, 10, 6), t('b', 0, 8, 10, 6), t('c', 0, 16, 10, 6), t('far', 40, 30, 6, 6), t('side', 20, 0, 6, 6)];
			await mountP(h, items);
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			await a.press('Alt+Shift+ArrowDown'); // h 6 → 10: overlaps b (y 8), which pushes c
			await a.press('Enter');
			const out = (await h.events('change'))[0].args[0] as any[];
			const by = Object.fromEntries(out.map((i: any) => [i.id, [i.x, i.y, i.w, i.h]]));
			expect(by).toEqual({ a: [0, 0, 10, 10], b: [0, 10, 10, 6], c: [0, 16, 10, 6], far: [40, 30, 6, 6], side: [20, 0, 6, 6] });
			// b moved just far enough; c was not hit (b's new bottom is 16, c starts at 16) so it kept its row
			await a.focus();
			await a.press('Enter');
			await a.press('Alt+ArrowDown');
			await a.press('Enter');
			const out2 = (await h.events('change'))[1].args[0] as any[];
			const by2 = Object.fromEntries(out2.map((i: any) => [i.id, [i.x, i.y, i.w, i.h]]));
			expect(by2).toEqual({ a: [0, 0, 10, 11], b: [0, 11, 10, 6], c: [0, 17, 10, 6], far: [40, 30, 6, 6], side: [20, 0, 6, 6] }); // cascading push
			expect(out2.map((i: any) => i.id)).toEqual(items.map((i) => i.id));
		});

		test('pointer drag and resize land on multiples of 16px', async ({ h }) => {
			await mountP(h, [t('a', 2, 2, 12, 8), t('b', 30, 2, 8, 6)]);
			const from = await centre(tile(h, 'a'));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x + 50, from.y + 30, { steps: 4 });
			await expect(h.stage.locator('.ph')).toHaveCount(1);
			await h.page.mouse.move(from.x + 101, from.y + 37, { steps: 4 }); // 6.3 and 2.3 cells
			await h.page.mouse.up();
			expect(await bound(h, 'a')).toEqual([8, 4, 12, 8]);
			await expect.poll(() => rel(h, 'a')).toEqual([8 * PITCH, 4 * PITCH, 12 * PITCH, 8 * PITCH]);
			await expect(live(h)).toContainText('Moved Tile a to column 9, row 5, 12 cells wide, 8 cells tall.');
			const b = await box(tile(h, 'a'));
			const grip = { x: b.x + b.width - 5, y: b.y + b.height - 5 };
			await h.page.mouse.move(grip.x, grip.y);
			await h.page.mouse.down();
			await h.page.mouse.move(grip.x + 20, grip.y + 20, { steps: 3 });
			await h.page.mouse.move(grip.x + 41, grip.y - 23, { steps: 3 }); // +2.6 and -1.4 cells
			await h.page.mouse.up();
			expect(await bound(h, 'a')).toEqual([8, 4, 15, 7]);
			await expect.poll(() => rel(h, 'a')).toEqual([8 * PITCH, 4 * PITCH, 15 * PITCH, 7 * PITCH]);
			for (const v of await rel(h, 'a')) expect(v % PITCH).toBe(0);
			expect(await bound(h, 'b')).toEqual([30, 2, 8, 6]);
		});

		test('dragging near the bottom of the scroll area scrolls it and the tile follows', async ({ h }) => {
			await mountP(h, [t('a', 2, 2, 12, 8)], W(1280), { overflow: 'container' });
			await h.stage.evaluate((el: HTMLElement) => { el.style.overflow = 'auto'; el.style.height = '400px'; el.style.boxSizing = 'border-box'; });
			// mounted inside a scroll area, the canvas fills that area's height (not the window's)
			await mountP(h, [t('a', 2, 2, 12, 8)], W(1280), { overflow: 'container' });
			const areaH = await h.stage.evaluate((el: HTMLElement) => el.clientHeight);
			expect((await box(gl(h))).height).toBe(Math.floor(areaH / PITCH) * PITCH);
			const sb = await box(h.stage);
			const from = await centre(tile(h, 'a'));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x, sb.y + sb.height - 10, { steps: 5 });
			await expect.poll(() => h.stage.evaluate((el: HTMLElement) => el.scrollTop)).toBeGreaterThan(100);
			await h.page.mouse.up();
			expect((await bound(h, 'a'))[1]).toBeGreaterThan(Math.round((sb.y + sb.height - 10 - from.y) / PITCH) + 2);
		});

		test('keyboard: Arrow moves 1 cell, Shift+Arrow moves 4, Alt resizes 1 and Alt+Shift resizes 4', async ({ h }) => {
			await mountP(h, [t('a', 10, 10, 10, 8)]);
			const a = tile(h, 'a');
			await a.focus();
			await expect(h.stage.getByText('Alt plus arrow keys resize it')).toBeAttached();
			await a.press('Enter');
			await expect(live(h)).toContainText('Shift plus arrow keys move 4 cells');
			await a.press('ArrowRight');
			expect(await cell(h, 'a')).toEqual([11, 10, 10, 8]);
			await expect(live(h)).toContainText('Moved to column 12, row 11, 10 cells wide, 8 cells tall.');
			await a.press('Shift+ArrowRight');
			expect(await cell(h, 'a')).toEqual([15, 10, 10, 8]);
			await a.press('Shift+ArrowUp');
			expect(await cell(h, 'a')).toEqual([15, 6, 10, 8]);
			await a.press('ArrowLeft');
			expect(await cell(h, 'a')).toEqual([14, 6, 10, 8]);
			await a.press('Alt+ArrowRight');
			expect(await cell(h, 'a')).toEqual([14, 6, 11, 8]);
			await expect(live(h)).toContainText('Resized to column 15, row 7, 11 cells wide, 8 cells tall.');
			await a.press('Alt+Shift+ArrowDown');
			expect(await cell(h, 'a')).toEqual([14, 6, 11, 12]);
			await a.press('Alt+Shift+ArrowLeft');
			expect(await cell(h, 'a')).toEqual([14, 6, 7, 12]);
			for (let i = 0; i < 4; i++) await a.press('Alt+Shift+ArrowUp');
			expect(await cell(h, 'a')).toEqual([14, 6, 7, 1]); // minH 1
			await expect(live(h)).toContainText('Cannot resize further. column 15, row 7, 7 cells wide, 1 cell tall.');
			await a.press('Alt+Shift+ArrowLeft');
			await a.press('Alt+Shift+ArrowLeft');
			await expect(live(h)).toContainText('1 cell wide, 1 cell tall.');
			for (let i = 0; i < 3; i++) await a.press('Shift+ArrowLeft');
			expect(await cell(h, 'a')).toEqual([2, 6, 1, 1]);
			await a.press('Shift+ArrowLeft'); // x stops at 0
			expect(await cell(h, 'a')).toEqual([0, 6, 1, 1]);
			await a.press('ArrowLeft');
			await expect(live(h)).toContainText('Cannot move further.');
			await a.press('Enter');
			expect(await bound(h, 'a')).toEqual([0, 6, 1, 1]);
			// keyStep changes the Shift step
			await mountP(h, [t('a', 10, 10, 10, 8)], W(1280), { keyStep: 10 });
			await tile(h, 'a').focus();
			await tile(h, 'a').press('Enter');
			await tile(h, 'a').press('Shift+ArrowRight');
			expect(await cell(h, 'a')).toEqual([20, 10, 10, 8]);
		});

		test('a keyboard move past the visible columns scrolls the tile into view', async ({ h }) => {
			await mountP(h, [t('a', 70, 0, 8, 6), t('b', 0, 0, 4, 4)], W(1280));
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			for (let i = 0; i < 10; i++) await a.press('Shift+ArrowRight'); // x 110: past the 80 columns
			await expect.poll(() => host(h).evaluate((el: HTMLElement) => el.scrollLeft)).toBeGreaterThan(0);
			for (let i = 0; i < 20; i++) await a.press('Shift+ArrowDown'); // y 80: below the 900px window
			await expect.poll(() => h.page.evaluate(() => document.scrollingElement!.scrollTop)).toBeGreaterThan(0);
			await a.press('Enter');
			expect(await bound(h, 'a')).toEqual([110, 80, 8, 6]);
			// and back: moving up and left scrolls the other way
			const top = await h.page.evaluate(() => document.scrollingElement!.scrollTop);
			const left = await host(h).evaluate((el: HTMLElement) => el.scrollLeft);
			await a.press('Enter');
			for (let i = 0; i < 20; i++) await a.press('Shift+ArrowUp');
			for (let i = 0; i < 27; i++) await a.press('Shift+ArrowLeft');
			await expect.poll(() => h.page.evaluate(() => document.scrollingElement!.scrollTop)).toBeLessThan(top);
			await expect.poll(() => host(h).evaluate((el: HTMLElement) => el.scrollLeft)).toBeLessThan(left);
			await a.press('Enter');
			expect(await bound(h, 'a')).toEqual([2, 0, 8, 6]);
		});

		test('guides draw the pitch lattice', async ({ h }) => {
			await mountP(h, [t('a', 0, 0, 10, 6)], W(1280), { guides: 'edit' });
			expect(await gl(h).evaluate((el: HTMLElement) => getComputedStyle(el).backgroundSize)).toContain(`${PITCH}px ${PITCH}px`);
			await mountP(h, [t('a', 0, 0, 10, 6)], W(1280), { guides: 'drag' });
			expect(await gl(h).evaluate((el: HTMLElement) => getComputedStyle(el).backgroundImage)).toBe('none');
		});

		test('compact="vertical" in pitch mode floats tiles up again', async ({ h }) => {
			await mountP(h, [t('a', 0, 40, 10, 6)], W(1280), { compact: 'vertical' });
			expect(await cell(h, 'a')).toEqual([0, 0, 10, 6]);
		});

		test('below 768px the stacked one-column layout is unchanged and read-only', async ({ h }) => {
			const items = [t('b', 20, 3, 8, 4), t('a', 0, 0, 10, 6), t('c', 70, 40, 30, 10)];
			await mountP(h, items, W(700));
			await expect(gl(h)).toHaveAttribute('data-cols', '1');
			await expect(gl(h)).not.toHaveAttribute('data-pitch', /.*/);
			const g = await box(gl(h));
			const boxes = await Promise.all(['a', 'b', 'c'].map((id) => box(tile(h, id))));
			for (const b of boxes) { expect(Math.round(b.width)).toBe(700); expect(b.x).toBeCloseTo(g.x, 0); }
			// (y, x) order: a, b, c, each h * pitch tall
			expect(boxes[0].y).toBeLessThan(boxes[1].y);
			expect(boxes[1].y).toBeLessThan(boxes[2].y);
			expect(Math.round(boxes[0].height)).toBe(6 * PITCH);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(false);
			await expect(h.stage.locator('.tile[tabindex]')).toHaveCount(0);
			const from = await centre(tile(h, 'a'));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x, from.y + 200, { steps: 4 });
			await h.page.mouse.up();
			expect(await h.events('change')).toHaveLength(0);
			expect(await h.val('items')).toEqual(items); // the canvas layout is untouched
			// a custom stackBelow
			await mountP(h, items, W(700), { stackBelow: 600 });
			await expect(gl(h)).toHaveAttribute('data-cols', '43');
		});

		test('French labels for the pitch hint, pick-up and cell statuses', async ({ h }) => {
			await h.mount('GridLayout', { ...base, labels: true }, { width: W(1280), props: { items: [t('a', 0, 0, 10, 1)] }, bind: ['items'] });
			await expect(h.stage.getByText(FR.GridLayout.pitchHint)).toBeAttached();
			const a = h.stage.getByRole('group', { name: 'Tuile a' });
			await a.focus();
			await a.press('Enter');
			await expect(live(h)).toHaveText(/^Tuile a saisi\. colonne 1, ligne 1, 10 cases de large, 1 case de haut\. .*de 4 cases/);
			expect(await h.audit()).toEqual([]);
		});
	});

if (wanted('GridLayout'))
	test.describe('GridLayout: outside pitch mode nothing changes (#312)', () => {
		test('Shift+arrow still resizes', async ({ h }) => {
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false }, { bind: ['items'] });
			const a = h.stage.locator('.tile[data-id="a"]');
			await a.focus();
			await a.press('Enter');
			await a.press('Shift+ArrowRight');
			await a.press('Shift+ArrowDown');
			await a.press('Enter');
			const i = (await h.val('items')).find((x: any) => x.id === 'a');
			expect([i.x, i.y, i.w, i.h]).toEqual([0, 0, 5, 3]);
			await expect(h.stage.locator('[role="status"]')).toContainText('5 wide, 3 tall.');
			await expect(h.stage.getByText('Shift plus arrow keys resize it')).toBeAttached();
		});

		test('compact="none" works for the column grid too: no float-up, pushed tiles cascade', async ({ h }) => {
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false }, { props: { compact: 'none', items: [t('a', 0, 0, 4, 2), t('b', 0, 2, 4, 2), t('far', 8, 6, 4, 2)] }, bind: ['items'] });
			await expect(h.stage.locator('.tile[data-id="far"]')).toHaveAttribute('data-y', '6');
			const a = h.stage.locator('.tile[data-id="a"]');
			await a.focus();
			await a.press('Enter');
			await a.press('Shift+ArrowDown');
			await a.press('Enter');
			const by = Object.fromEntries((await h.val('items')).map((i: any) => [i.id, [i.x, i.y, i.w, i.h]]));
			expect(by).toEqual({ a: [0, 0, 4, 3], b: [0, 3, 4, 2], far: [8, 6, 4, 2] });
		});
	});
