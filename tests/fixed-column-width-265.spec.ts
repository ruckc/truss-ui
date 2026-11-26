import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Fixed column width (`colWidth`) for GridLayout and Dashboard: columns keep their pixel size, the grid scrolls sideways in a narrow container.
const base = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false };
const W = (inner: number) => inner + 48; // the stage has 24px of padding on each side
const setW = (h: any, inner: number) => h.stage.evaluate((el: HTMLElement, w: number) => { el.style.width = `${w}px`; }, W(inner));
const CW = 100, GAP = 8, STEP = CW + GAP, CANVAS = 12 * CW + 11 * GAP; // 1288

if (wanted('GridLayout'))
	test.describe('GridLayout: colWidth (#265)', () => {
		const props = { colWidth: CW };
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const bound = async (h: any, id: string) => { const i = (await h.val('items')).find((x: any) => x.id === id); return [i.x, i.y, i.w, i.h]; };
		const box = async (loc: any) => (await loc.boundingBox())!;
		const centre = async (loc: any) => { const b = await box(loc); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
		const host = (h: any) => h.stage.locator('.glx');
		const scrollTo = (h: any, left: number) => host(h).evaluate((el: HTMLElement, l: number) => { el.scrollLeft = l; }, left);
		const scrollLeft = (h: any) => host(h).evaluate((el: HTMLElement) => el.scrollLeft);

		test('the grid is cols * colWidth + gaps wide; narrower scrolls, wider leaves space', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props });
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-fixed', 'true');
			expect((await box(gl)).width).toBeCloseTo(CANVAS, 0);
			expect(await host(h).evaluate((el: HTMLElement) => [el.clientWidth, el.scrollWidth])).toEqual([700, CANVAS]);
			expect(await host(h).evaluate((el: HTMLElement) => getComputedStyle(el).overflowX)).toBe('auto');
			// a 4-wide tile is 4 columns and 3 gaps
			expect((await box(tile(h, 'a'))).width).toBeCloseTo(4 * CW + 3 * GAP, 0);
			expect((await box(tile(h, 'a'))).height).toBeCloseTo(2 * 60 + 8, 0);

			await setW(h, 1600);
			await expect.poll(async () => (await box(gl)).width).toBeCloseTo(CANVAS, 0);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth <= el.clientWidth)).toBe(true);
			expect((await box(gl)).x).toBeCloseTo((await box(host(h))).x, 0); // start-aligned
			expect((await box(host(h))).width).toBeCloseTo(1600, 0);
		});

		test('without colWidth the grid stays fluid', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700) });
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-fixed', 'false');
			expect((await box(h.stage.locator('.gl'))).width).toBeCloseTo(700, 0);
		});

		test('tiles keep their pixel size when the window resizes', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props });
			const before = await box(tile(h, 'a'));
			const vp = h.page.viewportSize()!;
			await h.page.setViewportSize({ width: vp.width - 300, height: vp.height });
			await setW(h, 500);
			await expect.poll(async () => (await box(host(h))).width).toBeCloseTo(500, 0);
			const after = await box(tile(h, 'a'));
			expect(after.width).toBeCloseTo(before.width, 0);
			expect(after.height).toBeCloseTo(before.height, 0);
			await h.page.setViewportSize(vp);
		});

		test('mouse drag snaps to the fixed grid, also when scrolled sideways', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props, bind: ['items'] });
			await scrollTo(h, 600);
			expect(await scrollLeft(h)).toBe(588); // 1288 - 700
			const c = tile(h, 'c'); // columns 8..11
			const from = await centre(c);
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x - STEP, from.y, { steps: 4 });
			await h.page.mouse.move(from.x - 2 * STEP + 20, from.y, { steps: 4 }); // 1.8 steps, rounds to 2
			await h.page.mouse.up();
			expect((await bound(h, 'c'))[0]).toBe(6);
			expect(await scrollLeft(h)).toBe(588);
		});

		test('mouse resize snaps to the fixed grid, also when scrolled sideways', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props, bind: ['items'] });
			await scrollTo(h, 300);
			const d = tile(h, 'd'); // 6 wide, row 2
			const b = await box(d);
			const grip = { x: b.x + b.width - 6, y: b.y + b.height - 6 };
			await h.page.mouse.move(grip.x, grip.y);
			await h.page.mouse.down();
			await h.page.mouse.move(grip.x + STEP / 2, grip.y, { steps: 3 });
			await h.page.mouse.move(grip.x + STEP + 10, grip.y, { steps: 3 });
			await h.page.mouse.up();
			expect((await bound(h, 'd'))[2]).toBe(7);
		});

		test('a drag near the edge auto-scrolls horizontally and the tile follows the scrolled content', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props, bind: ['items'] });
			const from = await centre(tile(h, 'a'));
			const hb = await box(host(h));
			const to = hb.x + hb.width - 8;
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(to, from.y, { steps: 5 });
			await expect.poll(() => scrollLeft(h)).toBeGreaterThan(100);
			const sl = await scrollLeft(h);
			await h.page.mouse.up();
			const x = (await bound(h, 'a'))[0];
			expect(x).toBeGreaterThan(Math.round((to - from.x) / STEP));
			// and back towards the left edge
			const b2 = await centre(tile(h, 'a'));
			await h.page.mouse.move(b2.x, b2.y);
			await h.page.mouse.down();
			await h.page.mouse.move(hb.x + 6, b2.y, { steps: 5 });
			await expect.poll(() => scrollLeft(h)).toBeLessThan(sl);
			await h.page.mouse.up();
		});

		test('Escape during an auto-scrolling drag stops the scrolling', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props, bind: ['items'] });
			const from = await centre(tile(h, 'a'));
			const hb = await box(host(h));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(hb.x + hb.width - 4, from.y, { steps: 4 });
			await expect.poll(() => scrollLeft(h)).toBeGreaterThan(0);
			await h.page.keyboard.press('Escape');
			const sl = await scrollLeft(h);
			await h.page.waitForTimeout(150);
			expect(await scrollLeft(h)).toBe(sl);
			await h.page.mouse.up();
			expect(await bound(h, 'a')).toEqual([0, 0, 4, 2]);
		});

		test('keyboard moves and resizes are unchanged', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props, bind: ['items'] });
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			await expect(h.stage.locator('[role="status"]')).toContainText('Picked up');
			await a.press('ArrowDown');
			await a.press('Shift+ArrowRight');
			await expect(h.stage.locator('[role="status"]')).toContainText('Resized');
			await a.press('Enter');
			await expect(h.stage.locator('[role="status"]')).toContainText('Dropped');
			const [x, , w] = await bound(h, 'a');
			expect([x, w]).toEqual([0, 5]);
		});

		test('guides draw the fixed columns', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props: { ...props, guides: 'edit' } });
			const gl = h.stage.locator('.gl');
			expect(await gl.evaluate((el) => getComputedStyle(el).backgroundSize.split(' ')[0])).toBe(`${STEP}px`);
			await expect(gl).toHaveAttribute('data-guides', 'edit');
		});

		test('breakpoints are measured against the container: a narrow one falls back to the fluid stack', async ({ h }) => {
			await h.mount('GridLayout', { ...base, breakpoints: true }, { width: W(600), props }); // 0 -> 3 cols, 700 -> 12
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-cols', '3');
			await expect(gl).toHaveAttribute('data-fixed', 'false');
			expect((await box(gl)).width).toBeCloseTo(600, 0);
			await setW(h, 720);
			await expect(gl).toHaveAttribute('data-cols', '12');
			await expect(gl).toHaveAttribute('data-fixed', 'true');
			expect((await box(gl)).width).toBeCloseTo(CANVAS, 0); // wider than the 720px container, which scrolls
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
		});
	});

if (wanted('Dashboard'))
	test.describe('Dashboard: colWidth (#265)', () => {
		const slots = { 0: { cols: 4, size: 100 } };
		const props = { colWidth: 150, slots, gap: 8 };
		const SW = 4 * 150 + 3 * 8; // 624
		const box = async (loc: any) => (await loc.boundingBox())!;
		const host = (h: any) => h.stage.locator('.glx');
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const centre = async (loc: any) => { const b = await box(loc); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

		test('slots keep their pixel size; narrower scrolls, wider leaves space', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { width: W(600), props });
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-fixed', 'true');
			expect((await box(gl)).width).toBeCloseTo(SW, 0);
			await setW(h, 580);
			await expect.poll(() => host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
			expect((await box(tile(h, 'stat-1'))).width).toBeCloseTo(150, 0);
			await setW(h, 900);
			await expect.poll(async () => (await box(host(h))).width).toBeGreaterThan(800);
			expect((await box(gl)).width).toBeCloseTo(SW, 0);
			expect((await box(tile(h, 'stat-1'))).width).toBeCloseTo(150, 0);
		});

		test('the phone layout stays fluid', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { width: W(400), props });
			const gl = h.stage.locator('.gl');
			await expect(gl).toHaveAttribute('data-fixed', 'false');
			expect((await box(gl)).width).toBeCloseTo(400, 0);
		});

		test('the unit grid ignores colWidth', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'unit', editing: false }, { width: W(700), props: { colWidth: 150 } });
			await expect(h.stage.locator('.gl')).toHaveAttribute('data-fixed', 'false');
		});

		test('drag snaps to the fixed slots while scrolled sideways, guides and keyboard work', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: true }, { width: W(600), props: { ...props, toolbar: false, guides: 'edit' } });
			await setW(h, 580);
			const gl = h.stage.locator('.gl');
			expect(await gl.evaluate((el) => getComputedStyle(el).backgroundSize.split(' ')[0])).toBe('158px');
			await host(h).evaluate((el: HTMLElement) => { el.scrollLeft = 40; });
			const t = tile(h, 'stat-1');
			const from = await centre(t.locator('[data-widget-handle]').first());
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x + 79, from.y, { steps: 4 });
			await h.page.mouse.move(from.x + 158 + 10, from.y, { steps: 4 });
			await h.page.mouse.up();
			expect(Number(await t.getAttribute('data-x'))).toBe(1);
			await t.focus();
			await t.press('Enter');
			await t.press('ArrowRight');
			await t.press('Enter');
			expect(Number(await t.getAttribute('data-x'))).toBe(2);
		});
	});
