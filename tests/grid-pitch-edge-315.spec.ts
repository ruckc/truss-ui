import { test, expect } from './fixtures';
import { wanted } from './helpers';

// GridLayout pitch mode (#315): while editable the canvas keeps free columns right of the right-most tile and grows during a drag or
// resize, and holding the pointer near the left or right edge of the scroll area scrolls it sideways, so a tile can be widened or
// moved past the visible right edge with the pointer, in the grid's own scroll area and in a scrolling ancestor.
const PITCH = 16;
const base = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false, pitch: PITCH };
/** The harness stage has 24px padding on each side: a stage this wide has an `inner` px content area. */
const W = (inner: number) => inner + 48;
const t = (id: string, x: number, y: number, w: number, h: number) => ({ id, x, y, w, h });
const box = async (loc: any) => (await loc.boundingBox())!;

if (wanted('GridLayout'))
	test.describe('GridLayout: pitch canvas edge room and sideways auto-scroll (#315)', () => {
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const gl = (h: any) => h.stage.locator('.gl');
		const host = (h: any) => h.stage.locator('.glx');
		const sl = (loc: any) => loc.evaluate((el: HTMLElement) => el.scrollLeft);
		const lastChange = async (h: any, id: string) => {
			const ev = await h.events('change');
			expect(ev.length).toBeGreaterThan(0);
			const i = (ev.at(-1).args[0] as any[]).find((x: any) => x.id === id);
			return [i.x, i.y, i.w, i.h];
		};
		const mountP = (h: any, items: unknown[], props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}) =>
			h.mount('GridLayout', { ...base, ...combo }, { width: W(960), props: { items, ...props }, bind: ['items'] });
		/** overflow="container": the stage becomes a 400px tall scroll area in both directions. */
		const scrollStage = (h: any) => h.stage.evaluate((el: HTMLElement) => { el.style.overflow = 'auto'; el.style.height = '400px'; el.style.boxSizing = 'border-box'; });
		/** The visible right and left edges of a scroller, in viewport px. */
		const edges = async (loc: any) => {
			const [b, cw] = await Promise.all([box(loc), loc.evaluate((el: HTMLElement) => el.clientWidth)]);
			return { left: b.x, right: b.x + cw };
		};

		test('free columns to the right only while editable, max(4, keyStep) of them', async ({ h }) => {
			// 60 visible columns, the right-most tile ends at 60: 4 free columns beyond it, and the wrapper scrolls
			await mountP(h, [t('a', 0, 0, 8, 6), t('r', 40, 2, 20, 8)]);
			await expect(gl(h)).toHaveAttribute('data-cols', '60');
			expect((await box(gl(h))).width).toBe(64 * PITCH);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
			await mountP(h, [t('a', 0, 0, 8, 6), t('r', 40, 2, 20, 8)], { keyStep: 10 });
			expect((await box(gl(h))).width).toBe(70 * PITCH);
			// read-only: the canvas is just the visible columns or the right-most tile
			await mountP(h, [t('a', 0, 0, 8, 6), t('r', 40, 2, 20, 8)], {}, { editable: false });
			expect((await box(gl(h))).width).toBe(60 * PITCH);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(false);
			// tiles well inside the visible columns: no extra room needed, no sideways scrollbar
			await mountP(h, [t('a', 0, 0, 8, 6)]);
			expect((await box(gl(h))).width).toBe(60 * PITCH);
		});

		for (const overflow of ['self', 'container'] as const) {
			const scroller = (h: any) => overflow === 'self' ? host(h) : h.stage;

			test(`overflow="${overflow}": the right-most tile resizes past the visible edge, with auto-scroll`, async ({ h }) => {
				if (overflow === 'container') await scrollStage(h);
				await mountP(h, [t('a', 0, 0, 8, 6), t('r', 40, 2, 20, 8)], { overflow });
				const sc = scroller(h);
				expect(await sl(sc)).toBe(0);
				const b = await box(tile(h, 'r'));
				const grip = { x: b.x + b.width - 5, y: b.y + b.height - 5 };
				const e = await edges(sc);
				const x1 = e.right - 8;
				await h.page.mouse.move(grip.x, grip.y);
				await h.page.mouse.down();
				await h.page.mouse.move(x1, grip.y, { steps: 6 });
				// the canvas grows ahead of the placeholder, so the scroll keeps going well past the 4 free columns
				await expect.poll(() => sl(sc)).toBeGreaterThan(20 * PITCH);
				await expect.poll(async () => (await box(gl(h))).width).toBeGreaterThan(80 * PITCH);
				await h.page.mouse.up();
				const s = await sl(sc);
				const [x, y, w, hh] = await lastChange(h, 'r');
				expect([x, y, hh]).toEqual([40, 2, 8]);
				// scroll travel counts as pointer travel
				expect(Math.abs(w - (20 + Math.round((x1 - grip.x + s) / PITCH)))).toBeLessThanOrEqual(1);
				expect(w).toBeGreaterThan(40);
				await expect(tile(h, 'r')).toHaveAttribute('data-w', String(w));
				// the committed canvas keeps the free columns past the widened tile
				expect((await box(gl(h))).width).toBe((40 + w + 4) * PITCH);
			});

			test(`overflow="${overflow}": a tile drags past the visible right edge, and back with left-edge auto-scroll`, async ({ h }) => {
				if (overflow === 'container') await scrollStage(h);
				await mountP(h, [t('a', 0, 0, 8, 6), t('r', 40, 2, 10, 8)], { overflow });
				const sc = scroller(h);
				const b = await box(tile(h, 'r'));
				const from = { x: b.x + 20, y: b.y + 20 };
				const e = await edges(sc);
				const x1 = e.right - 8;
				await h.page.mouse.move(from.x, from.y);
				await h.page.mouse.down();
				await h.page.mouse.move(x1, from.y, { steps: 6 });
				await expect.poll(() => sl(sc)).toBeGreaterThan(20 * PITCH);
				await h.page.mouse.up();
				const s = await sl(sc);
				const [x, y, w] = await lastChange(h, 'r');
				expect([y, w]).toEqual([2, 10]);
				expect(Math.abs(x - (40 + Math.round((x1 - from.x + s) / PITCH)))).toBeLessThanOrEqual(1);
				expect(x + w).toBeGreaterThan(80); // well past the 60 visible columns
				// and back: holding it near the left edge scrolls the other way, and the tile follows. Let the dropped tile finish animating
				// into its cell first, and press the middle of its visible part: 20px in can be the scroll area's very edge (or past it),
				// where a press while the tile was still sliding in hit the empty canvas and started no drag
				await h.animations();
				const b2 = await box(tile(h, 'r'));
				const from2 = { x: (Math.max(b2.x, e.left) + Math.min(b2.x + b2.width, e.right)) / 2, y: b2.y + 20 };
				const x2 = e.left + 8;
				await h.page.mouse.move(from2.x, from2.y);
				await h.page.mouse.down();
				await h.page.mouse.move(x2, from2.y, { steps: 6 });
				await expect.poll(() => sl(sc)).toBeLessThan(s - 10 * PITCH);
				// the canvas does not shrink under the pointer while the tile is in flight
				expect((await box(gl(h))).width).toBe((x + w + 4) * PITCH);
				// out of the edge zone the scroll stops; the tile lands where the pointer is over the scrolled canvas
				const x3 = e.left + 300;
				await h.page.mouse.move(x3, from2.y, { steps: 2 });
				await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
				const s2 = await sl(sc);
				await h.page.mouse.up();
				const [xb] = await lastChange(h, 'r');
				expect(Math.abs(xb - Math.max(0, x + Math.round((x3 - from2.x + s2 - s) / PITCH)))).toBeLessThanOrEqual(1);
				expect(xb).toBeLessThan(x - 10);
			});
		}
	});
