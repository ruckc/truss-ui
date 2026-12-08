import { test, expect } from './fixtures';
import { wanted } from './helpers';

// GridLayout `overflow="container"` (#280) and rest attributes (#281).
const base = { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false };
const CW = 100, GAP = 8, STEP = CW + GAP;
const W = (inner: number) => inner + 48;
const box = async (loc: any) => (await loc.boundingBox())!;
const centre = async (loc: any) => { const b = await box(loc); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/** Make the stage a scroll area that scrolls both ways (the app's own scroll container). */
const scrollArea = (h: any, height = 160) => h.stage.evaluate((el: HTMLElement, hh: number) => { el.style.overflow = 'auto'; el.style.height = `${hh}px`; el.style.boxSizing = 'border-box'; }, height);

if (wanted('GridLayout'))
	test.describe('GridLayout: overflow="container" (#280)', () => {
		const tile = (h: any, id: string) => h.stage.locator(`.tile[data-id="${id}"]`);
		const host = (h: any) => h.stage.locator('.glx');
		const bound = async (h: any, id: string) => { const i = (await h.val('items')).find((x: any) => x.id === id); return [i.x, i.y, i.w, i.h]; };
		const sl = (h: any) => h.stage.evaluate((el: HTMLElement) => el.scrollLeft);
		const mountC = async (h: any, props: Record<string, unknown> = {}) => {
			await h.mount('GridLayout', base, { width: W(700), props: { colWidth: CW, overflow: 'container', ...props }, bind: ['items'] });
			await scrollArea(h);
		};

		test('the wrapper does not scroll; the container does, both ways', async ({ h }) => {
			await mountC(h);
			expect(await host(h).evaluate((el: HTMLElement) => getComputedStyle(el).overflowX)).toBe('visible');
			expect(await host(h).evaluate((el: HTMLElement) => { el.scrollLeft = 50; return el.scrollLeft; })).toBe(0);
			expect(await h.stage.evaluate((el: HTMLElement) => [el.scrollWidth > el.clientWidth, el.scrollHeight > el.clientHeight])).toEqual([true, true]);
			await expect(host(h)).toHaveAttribute('data-overflow', 'container');
		});

		test('self mode is unchanged: the wrapper scrolls', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props: { colWidth: CW } });
			expect(await host(h).evaluate((el: HTMLElement) => getComputedStyle(el).overflowX)).toBe('auto');
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
			await expect(host(h)).toHaveAttribute('data-overflow', 'self');
		});

		test('drag and resize snap while the container is scrolled sideways', async ({ h }) => {
			await mountC(h);
			await h.stage.evaluate((el: HTMLElement) => { el.scrollLeft = 10000; });
			const start = await sl(h);
			expect(start).toBeGreaterThan(300);
			const from = await centre(tile(h, 'c'));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x - STEP, from.y, { steps: 4 });
			await h.page.mouse.move(from.x - 2 * STEP + 20, from.y, { steps: 4 });
			await h.page.mouse.up();
			expect((await bound(h, 'c'))[0]).toBe(6);
			expect(await sl(h)).toBe(start);

			await h.stage.evaluate((el: HTMLElement) => { el.scrollLeft = 300; el.scrollTop = 10000; });
			const b = await box(tile(h, 'd'));
			const grip = { x: b.x + b.width - 6, y: b.y + b.height - 6 };
			await h.page.mouse.move(grip.x, grip.y);
			await h.page.mouse.down();
			await h.page.mouse.move(grip.x + STEP / 2, grip.y, { steps: 3 });
			await h.page.mouse.move(grip.x + STEP + 10, grip.y, { steps: 3 });
			await h.page.mouse.up();
			expect((await bound(h, 'd'))[2]).toBe(7);
		});

		test('horizontal auto-scroll moves the container, not the wrapper', async ({ h }) => {
			await mountC(h);
			const from = await centre(tile(h, 'a'));
			const sb = await box(h.stage);
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(sb.x + sb.width - 30, from.y, { steps: 5 });
			await expect.poll(() => sl(h)).toBeGreaterThan(100);
			expect(await host(h).evaluate((el: HTMLElement) => el.scrollLeft)).toBe(0);
			await h.page.mouse.up();
			// read the position once the drag has ended: sampled before the release, a slow runner's auto-scroll was still moving;
			// and let the dropped tile finish animating into its cell, or the second press can land where it was mid-flight
			await h.animations();
			const at = await sl(h);
			expect((await bound(h, 'a'))[0]).toBeGreaterThan(Math.round((sb.x + sb.width - 30 - from.x) / STEP));
			// press the visible part of the tile: it is four columns wide, and how far the auto-scroll got decides where it was dropped,
			// so its centre can be past the scroll area's right edge, where the press would miss it
			const tb = await box(tile(h, 'a'));
			const b2 = { x: (Math.max(tb.x, sb.x) + Math.min(tb.x + tb.width, sb.x + sb.width)) / 2, y: tb.y + tb.height / 2 };
			await h.page.mouse.move(b2.x, b2.y);
			await h.page.mouse.down();
			await h.page.mouse.move(sb.x + 30, b2.y, { steps: 5 });
			await expect.poll(() => sl(h)).toBeLessThan(at);
			await h.page.mouse.up();
		});

		test('a keyboard move scrolls the container to keep the tile in view', async ({ h }) => {
			await mountC(h);
			const a = tile(h, 'a');
			await a.focus();
			await a.press('Enter');
			for (let i = 0; i < 8; i++) await a.press('ArrowRight'); // column 8, past the 700px view
			await expect.poll(() => sl(h)).toBeGreaterThan(0);
			const sb = await box(h.stage);
			await expect.poll(async () => { const t = await box(tile(h, 'a')); return t.x + t.width <= sb.x + sb.width + 1; }).toBe(true);
			await a.press('Enter');
		});

		test('with no scrolling ancestor the document is the scroller', async ({ h }) => {
			await h.mount('GridLayout', base, { width: W(700), props: { colWidth: CW, overflow: 'container' }, bind: ['items'] });
			const from = await centre(tile(h, 'a'));
			await h.page.mouse.move(from.x, from.y);
			await h.page.mouse.down();
			await h.page.mouse.move(from.x + STEP, from.y, { steps: 4 });
			await h.page.mouse.up();
			expect((await bound(h, 'a'))[0]).toBe(1);
		});
	});

if (wanted('GridLayout'))
	test.describe('GridLayout: rest attributes (#281)', () => {
		const root = (h: any) => h.stage.locator('[data-testid="gl-root"]');
		test('data-testid, id, class and aria attributes land on the root; class merges', async ({ h }) => {
			await h.mount('GridLayout', base, { props: { 'data-testid': 'gl-root', id: 'my-grid', class: 'extra', 'aria-description': 'Grid desc' } });
			const r = root(h);
			await expect(r).toHaveAttribute('id', 'my-grid');
			await expect(r).toHaveAttribute('aria-description', 'Grid desc');
			await expect(r).toHaveClass(/\bglx\b/);
			await expect(r).toHaveClass(/\bextra\b/);
			await expect(r.locator('.gl')).toHaveCount(1);
			await expect(h.stage.getByRole('group', { name: 'Dashboard layout' })).toHaveCount(1);
		});
		test('precedence of the name: label, then aria-label, then the built-in', async ({ h }) => {
			await h.mount('GridLayout', base, { props: { 'data-testid': 'gl-root', 'aria-label': 'Sales grid' } });
			await expect(root(h)).toHaveAttribute('aria-label', 'Sales grid');
			await expect(h.stage.getByRole('group', { name: 'Sales grid' })).toHaveCount(1);
			await h.mount('GridLayout', base, { props: { 'data-testid': 'gl-root', 'aria-label': 'Sales grid', label: 'Explicit' } });
			await expect(root(h)).toHaveAttribute('aria-label', 'Explicit');
			await h.mount('GridLayout', base, { props: { 'data-testid': 'gl-root' } });
			await expect(root(h)).toHaveAttribute('aria-label', 'Dashboard layout');
			await expect(root(h)).toHaveAttribute('role', 'group');
			await expect(root(h)).toHaveAttribute('aria-describedby', /-hint$/);
		});
	});

if (wanted('Dashboard'))
	test.describe('Dashboard: rest attributes and overflow (#280, #281)', () => {
		const slots = { 0: { cols: 4, size: 100 } };
		test('rest props land on the dashboard root, gridAttrs on the grid', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { props: { slots, gap: 8, 'data-testid': 'db-root', id: 'my-db', class: 'dbx', gridAttrs: { 'data-testid': 'db-grid', class: 'gridx', id: 'my-grid' } } });
			const db = h.stage.locator('[data-testid="db-root"]');
			await expect(db).toHaveClass(/\bdb\b/);
			await expect(db).toHaveClass(/\bdbx\b/);
			await expect(db).toHaveAttribute('id', 'my-db');
			const g = h.stage.locator('[data-testid="db-grid"]');
			await expect(g).toHaveClass(/\bglx\b/);
			await expect(g).toHaveClass(/\bgridx\b/);
			await expect(g).toHaveAttribute('id', 'my-grid');
			await expect(g).toHaveAttribute('aria-label', 'Dashboard layout');
			await expect(db).toHaveAttribute('aria-label', 'Dashboard');
		});
		test('aria-label names the dashboard; label wins over it', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { props: { slots, 'data-testid': 'db-root', 'aria-label': 'Ops' } });
			await expect(h.stage.locator('[data-testid="db-root"]')).toHaveAttribute('aria-label', 'Ops');
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { props: { slots, 'data-testid': 'db-root', 'aria-label': 'Ops', label: 'Explicit' } });
			await expect(h.stage.locator('[data-testid="db-root"]')).toHaveAttribute('aria-label', 'Explicit');
		});
		test('overflow="container" passes through: the wrapper does not scroll, the container does', async ({ h }) => {
			await h.mount('Dashboard', { mode: 'slots', editing: false }, { width: W(580), props: { slots, gap: 8, colWidth: 150, overflow: 'container' } });
			await scrollArea(h, 300);
			const g = h.stage.locator('.glx');
			await expect(g).toHaveAttribute('data-overflow', 'container');
			expect(await g.evaluate((el: HTMLElement) => { el.scrollLeft = 50; return el.scrollLeft; })).toBe(0);
			expect(await h.stage.evaluate((el: HTMLElement) => el.scrollWidth > el.clientWidth)).toBe(true);
		});
	});
