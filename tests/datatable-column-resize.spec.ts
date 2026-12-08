import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── DataTable: column resizing end to end (real pointer drags, touch, pen, keyboard)
// Frozen / sticky columns do not exist in DataTable (only the header row is sticky, vertically), so there is nothing to test there.

type Combo = Record<string, unknown>;
const mount = (h: Harness, combo: Combo = {}, width?: number) =>
	h.mount('DataTableResize', combo, width ? { width } : {});

const NAME = 1, TEAM = 2, SCORE = 3;
const wrapOf = (T: Locator) => T.locator('.tr-table-wrap');
const grip = (T: Locator, name: string) => T.getByRole('separator', { name: `Resize ${name} column` });
const heads = (T: Locator) => T.locator('thead tr').first().locator('th');
const bodyRow = (T: Locator) => T.locator('tbody tr[data-index]').first();

type Edge = { left: number; width: number };
const edges = (l: Locator): Promise<Edge[]> =>
	l.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, width: r.width }; }));
const headEdges = (T: Locator) => edges(heads(T));
const bodyEdges = (T: Locator) => edges(bodyRow(T).locator('td'));
const colWidths = (T: Locator) => T.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));

/** The header and the first rendered body row have identical column edges (to 1px). */
async function expectAligned(T: Locator) {
	const a = await headEdges(T), b = await bodyEdges(T);
	expect(b.length).toBe(a.length);
	a.forEach((e, i) => {
		expect(Math.abs(e.left - b[i].left), `column ${i} left`).toBeLessThanOrEqual(1);
		expect(Math.abs(e.width - b[i].width), `column ${i} width`).toBeLessThanOrEqual(1);
	});
}

/** Press on the middle of a grip, then drag by `dx` in `steps` moves (optionally leaving through `dy`). Returns after the button is released unless `hold`. */
async function drag(h: Harness, g: Locator, dx: number, o: { steps?: number; dy?: number; hold?: boolean } = {}) {
	const b = (await g.boundingBox())!;
	const x = b.x + b.width / 2, y = b.y + b.height / 2;
	await h.page.mouse.move(x, y);
	await h.page.mouse.down();
	await h.page.mouse.move(x + dx, y + (o.dy ?? 0), { steps: o.steps ?? 6 });
	if (!o.hold) await h.page.mouse.up();
	return { x: x + dx, y: y + (o.dy ?? 0) };
}

const widthsShown = async (T: Locator) => JSON.parse((await T.getByTestId('widths').textContent()) ?? '{}') as Record<string, number>;

if (wanted('DataTableResize') || wanted('DataTable'))
	test.describe('DataTable column resize', () => {
		// ── dragging
		test('dragging a grip right then left moves the header and every body cell with the pointer, and nothing else moves', async ({ h }) => {
			await mount(h, { count: 40, pagination: true });
			const T = h.stage;
			const before = await headEdges(T);
			await drag(h, grip(T, 'Name'), 50);
			const right = await headEdges(T);
			expect(Math.abs(right[NAME].width - (before[NAME].width + 50))).toBeLessThanOrEqual(1);
			for (const i of [0]) expect(right[i]).toEqual(before[i]); // columns to the left do not move at all
			// columns to the right keep their width and shift by exactly the delta
			for (const i of [TEAM, SCORE, 4, 5]) {
				expect(right[i].width).toBeCloseTo(before[i].width, 0);
				expect(Math.abs(right[i].left - (before[i].left + 50))).toBeLessThanOrEqual(1);
			}
			// every body cell of that column follows, not just the first row
			const cells = await edges(T.locator(`tbody tr[data-index] td[data-ci="${NAME}"]`));
			expect(cells.length).toBe(10);
			for (const c of cells) expect(Math.abs(c.width - right[NAME].width)).toBeLessThanOrEqual(1);
			await expectAligned(T);
			// and back to the left
			await drag(h, grip(T, 'Name'), -30);
			const left = await headEdges(T);
			expect(Math.abs(left[NAME].width - (before[NAME].width + 20))).toBeLessThanOrEqual(1);
			expect(Math.abs(left[TEAM].left - (before[TEAM].left + 20))).toBeLessThanOrEqual(1);
			await expectAligned(T);
			expect(Math.abs((await widthsShown(T)).name - (before[NAME].width + 20))).toBeLessThanOrEqual(1);
		});

		test('the drag keeps following the pointer after it leaves the grip and the header, and ends on pointerup', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const w0 = (await headEdges(T))[NAME].width;
			// leave the header vertically (into the page below the table) and far to the right
			const end = await drag(h, grip(T, 'Name'), 120, { dy: 250, steps: 5, hold: true });
			await expect(wrapOf(T)).toHaveAttribute('data-resizing', 'true');
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 120))).toBeLessThanOrEqual(1);
			await h.page.mouse.move(end.x + 60, end.y + 10, { steps: 3 });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 180))).toBeLessThanOrEqual(1);
			await h.page.mouse.up(); // released far away from the grip
			await expect(wrapOf(T)).not.toHaveAttribute('data-resizing', /.*/);
			await h.page.mouse.move(end.x - 200, end.y, { steps: 3 });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 180))).toBeLessThanOrEqual(1);
		});

		test('the drag ends when the pointer capture is lost, so later moves over the grip do not resize', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const w0 = (await headEdges(T))[NAME].width;
			const end = await drag(h, grip(T, 'Name'), 20, { hold: true });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 20))).toBeLessThanOrEqual(1);
			await grip(T, 'Name').evaluate((el) => el.releasePointerCapture(1)); // the browser does this e.g. when the element is removed or a gesture takes over
			await h.page.mouse.move(end.x + 1, end.y); // the browser delivers lostpointercapture with the next pointer event
			await expect(wrapOf(T)).not.toHaveAttribute('data-resizing', /.*/);
			// the button is still down; hover the grip again (it moved with the column edge)
			const b = (await grip(T, 'Name').boundingBox())!;
			await h.page.mouse.move(b.x + b.width / 2, end.y, { steps: 2 });
			await h.page.mouse.move(b.x + b.width / 2 + 3, end.y, { steps: 2 });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 20))).toBeLessThanOrEqual(1);
			await h.page.mouse.up();
		});

		test('a cancelled touch (pointercancel) ends the drag', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const w0 = (await headEdges(T))[NAME].width;
			const cdp = await h.page.context().newCDPSession(h.page);
			const b = (await grip(T, 'Name').boundingBox())!;
			const x = b.x + b.width / 2, y = b.y + b.height / 2;
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 40, y, id: 1 }] });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 40))).toBeLessThanOrEqual(1);
			await expect(wrapOf(T)).toHaveAttribute('data-resizing', 'true');
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
			await expect(wrapOf(T)).not.toHaveAttribute('data-resizing', /.*/);
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 40))).toBeLessThanOrEqual(1);
			await cdp.detach();
		});

		test('dragging never selects header or cell text', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			// start on the grip, sweep left across the header text, down over body cells and back
			const g = (await grip(T, 'Team').boundingBox())!;
			const x = g.x + g.width / 2, y = g.y + g.height / 2;
			await h.page.mouse.move(x, y);
			await h.page.mouse.down();
			await h.page.mouse.move(x - 150, y, { steps: 6 });
			await h.page.mouse.move(x - 150, y + 90, { steps: 6 });
			await h.page.mouse.move(x + 100, y + 90, { steps: 6 });
			// while the button is down the whole table refuses selection, so the drag cannot start one anywhere
			expect(await wrapOf(T).evaluate((el) => getComputedStyle(el).userSelect)).toBe('none');
			expect(await h.page.evaluate(() => window.getSelection()!.toString())).toBe('');
			await h.page.mouse.up();
			expect(await h.page.evaluate(() => window.getSelection()!.toString())).toBe('');
			expect(await wrapOf(T).evaluate((el) => getComputedStyle(el).userSelect)).not.toBe('none'); // only while dragging
		});

		test('a drag past the minimum stops at the default 60px and at a column minWidth, however fast', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			await drag(h, grip(T, '#'), -500, { steps: 1 }); // a single huge jump
			expect((await colWidths(T))[0]).toBe(60);
			await drag(h, grip(T, 'Name'), -900, { steps: 1 });
			expect((await colWidths(T))[NAME]).toBe(90); // Column.minWidth
			await drag(h, grip(T, 'Team'), -900, { steps: 2 });
			expect((await colWidths(T))[TEAM]).toBe(60);
			await expectAligned(T);
			// a column's own width is never below the minimum, so the neighbours kept theirs
			expect((await colWidths(T)).slice(3)).toEqual([120, 120, 120]);
		});

		test('maxWidth caps a drag and the keyboard, and is exposed as aria-valuemax', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			await drag(h, grip(T, 'Name'), 900, { steps: 1 });
			expect((await colWidths(T))[NAME]).toBe(400);
			await expect(grip(T, 'Name')).toHaveAttribute('aria-valuemax', '400');
			await expect(grip(T, 'Name')).toHaveAttribute('aria-valuenow', '400');
			await grip(T, 'Name').focus();
			await h.page.keyboard.press('ArrowRight');
			expect((await colWidths(T))[NAME]).toBe(400);
			await h.page.keyboard.press('ArrowLeft');
			expect((await colWidths(T))[NAME]).toBe(388);
			await expect(grip(T, 'Team')).not.toHaveAttribute('aria-valuemax', /.*/); // unbounded
			await expectAligned(T);
		});

		test('only the primary button starts a resize', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const w0 = (await colWidths(T))[NAME];
			const b = (await grip(T, 'Name').boundingBox())!;
			await h.page.mouse.move(b.x + 4, b.y + 8);
			await h.page.mouse.down({ button: 'right' });
			await h.page.mouse.move(b.x + 80, b.y + 8, { steps: 4 });
			await h.page.mouse.up({ button: 'right' });
			expect((await colWidths(T))[NAME]).toBe(w0);
			await expect(wrapOf(T)).not.toHaveAttribute('data-resizing', /.*/);
		});

		// ── layouts
		test('resizing a horizontally scrolled table keeps the scroll position and the header aligned with the body', async ({ h }) => {
			await mount(h, { count: 40, wide: true }, 500);
			const T = h.stage, wrap = wrapOf(T);
			expect(await wrap.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(300);
			await wrap.evaluate((el) => (el.scrollLeft = 260));
			const left0 = await wrap.evaluate((el) => el.scrollLeft);
			expect(left0).toBe(260);
			const before = await headEdges(T);
			await drag(h, grip(T, 'Team'), 40);
			expect(await wrap.evaluate((el) => el.scrollLeft)).toBe(left0);
			const after = await headEdges(T);
			expect(Math.abs(after[TEAM].width - (before[TEAM].width + 40))).toBeLessThanOrEqual(1);
			expect(after[TEAM].left).toBeCloseTo(before[TEAM].left, 0); // the column's own left edge stays where it was
			expect(Math.abs(after[SCORE].left - (before[SCORE].left + 40))).toBeLessThanOrEqual(1);
			await expectAligned(T);
			await drag(h, grip(T, 'Team'), -60);
			expect(await wrap.evaluate((el) => el.scrollLeft)).toBe(left0);
			expect(Math.abs((await headEdges(T))[TEAM].width - (before[TEAM].width - 20))).toBeLessThanOrEqual(1);
			await expectAligned(T);
		});

		for (const virtual of [true, false])
			test(`${virtual ? 'virtual' : 'continuous'}: rows rendered after scrolling use the new width and the header stays aligned`, async ({ h }) => {
				await mount(h, { count: 400, virtual });
				const T = h.stage, wrap = wrapOf(T);
				await drag(h, grip(T, 'Name'), 70);
				await drag(h, grip(T, '#'), -10);
				const target = (await colWidths(T)).slice();
				await expectAligned(T);
				await wrap.evaluate((el) => (el.scrollTop = 4000));
				await expect.poll(async () => Number(await bodyRow(T).getAttribute('data-index'))).toBeGreaterThanOrEqual(virtual ? 50 : 0);
				await expectAligned(T);
				const cells = await edges(T.locator(`tbody tr[data-index] td[data-ci="${NAME}"]`));
				expect(cells.length).toBeGreaterThan(3);
				for (const c of cells) expect(Math.abs(c.width - target[NAME])).toBeLessThanOrEqual(1);
				// resizing while scrolled down
				await drag(h, grip(T, 'Team'), 25);
				await expectAligned(T);
				expect(Math.abs((await headEdges(T))[TEAM].width - (target[TEAM] + 25))).toBeLessThanOrEqual(1);
				await wrap.evaluate((el) => (el.scrollTop = 0));
				await expect.poll(async () => Number(await bodyRow(T).getAttribute('data-index'))).toBe(0);
				await expectAligned(T);
			});

		for (const host of ['card', 'dialog', 'drawer', 'aside'] as const)
			test(`resizing inside a ${host} stays inside it and aligned`, async ({ h }) => {
				await mount(h, { host, count: 40, wide: true });
				await h.animations(); // the modal opens with a transition
				const T = h.page.locator(host === 'dialog' || host === 'drawer' ? 'dialog[open]' : '#stage');
				const wrap = wrapOf(T);
				const hostBox = async () => (await wrap.boundingBox())!;
				const wBox = await hostBox();
				const before = (await headEdges(T))[NAME].width;
				await drag(h, grip(T, 'Name'), 60);
				expect(Math.abs((await headEdges(T))[NAME].width - (before + 60))).toBeLessThanOrEqual(1);
				// the table scrolls inside its scroller; the container did not grow
				const after = await hostBox();
				expect(after.width).toBeCloseTo(wBox.width, 0);
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
				await expectAligned(T);
				await drag(h, grip(T, 'Name'), -400, { steps: 1 });
				expect((await colWidths(T))[NAME]).toBe(90);
				await expectAligned(T);
			});

		test('resizing at a 375px viewport', async ({ h }) => {
			await h.page.setViewportSize({ width: 375, height: 700 });
			try {
				await mount(h, { count: 40, wide: true }, 343);
				const T = h.stage;
				await expect(wrapOf(T)).toBeVisible();
				// a theme's --tr-table-inset shifts the columns right, so the Name grip can sit at the scroller's clipped edge: bring it in (#293)
				await grip(T, 'Name').evaluate((g) => g.scrollIntoView({ block: 'nearest', inline: 'center' }));
				const before = (await headEdges(T))[NAME].width;
				await drag(h, grip(T, 'Name'), 40);
				expect(Math.abs((await headEdges(T))[NAME].width - (before + 40))).toBeLessThanOrEqual(1);
				await expectAligned(T);
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});

		// ── touch, pen, coarse pointers
		test('a touch drag and a pen drag resize the column', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const cdp = await h.page.context().newCDPSession(h.page);
			const w0 = (await headEdges(T))[NAME].width;
			let b = (await grip(T, 'Name').boundingBox())!;
			let x = b.x + b.width / 2, y = b.y + b.height / 2;
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] });
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + 35, y, id: 1 }] });
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 35))).toBeLessThanOrEqual(1);
			await expect(wrapOf(T)).not.toHaveAttribute('data-resizing', /.*/);
			// pen
			b = (await grip(T, 'Name').boundingBox())!;
			x = b.x + b.width / 2; y = b.y + b.height / 2;
			const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', px: number, buttons: number) =>
				cdp.send('Input.dispatchMouseEvent', { type, x: px, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: 1, pointerType: 'pen' });
			await pen('mouseMoved', x, 0);
			await pen('mousePressed', x, 1);
			await pen('mouseMoved', x - 20, 1);
			await pen('mouseReleased', x - 20, 0);
			expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 15))).toBeLessThanOrEqual(1);
			await expectAligned(T);
			await cdp.detach();
		});

		test('a coarse pointer gets a wider grip', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const fine = (await grip(T, 'Name').boundingBox())!.width;
			expect(fine).toBeGreaterThanOrEqual(8);
			const cdp = await h.page.context().newCDPSession(h.page);
			await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
			await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
			try {
				await expect.poll(() => h.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
				const coarse = (await grip(T, 'Name').boundingBox())!.width;
				expect(coarse).toBeGreaterThanOrEqual(24);
				// a finger landing 9px left of the visible line still grabs it
				const w0 = (await headEdges(T))[NAME].width;
				const b = (await grip(T, 'Name').boundingBox())!;
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + 4, y: b.y + 10, id: 1 }] });
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b.x + 4 + 30, y: b.y + 10, id: 1 }] });
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
				expect(Math.abs((await headEdges(T))[NAME].width - (w0 + 30))).toBeLessThanOrEqual(1);
			} finally {
				await cdp.send('Emulation.setEmulatedMedia', { features: [] });
				await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
				await cdp.detach();
			}
		});

		// ── keyboard and a11y
		test('the separator exposes its value, the arrows change it in steps and clamp at the minimum, and it updates live during a drag', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const g = grip(T, 'Team');
			await expect(g).toHaveAttribute('aria-valuenow', '120');
			await expect(g).toHaveAttribute('aria-valuemin', '60');
			await expect(grip(T, 'Name')).toHaveAttribute('aria-valuemin', '90');
			await g.focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(g).toHaveAttribute('aria-valuenow', '132');
			expect((await colWidths(T))[TEAM]).toBe(132);
			await h.page.keyboard.press('ArrowRight');
			await expect(g).toHaveAttribute('aria-valuenow', '144');
			for (let i = 0; i < 9; i++) await h.page.keyboard.press('ArrowLeft'); // 144 -> 36, clamped at 60
			await expect(g).toHaveAttribute('aria-valuenow', '60');
			await h.page.keyboard.press('ArrowLeft');
			expect((await colWidths(T))[TEAM]).toBe(60);
			await h.page.keyboard.press('Home'); // other keys do nothing
			expect((await colWidths(T))[TEAM]).toBe(60);
			// the callback fired for each real change only (not for the clamped no-ops)
			const ev = (await h.events('columnresize')).map((e) => e.args);
			expect(ev[0]).toEqual(['team', 132]);
			expect(ev.filter((a) => a[0] === 'team').length).toBe(2 + 7); // 132, 144, then 132 down to 60 in 7 steps
			// live during a drag
			const b = (await g.boundingBox())!;
			await h.page.mouse.move(b.x + b.width / 2, b.y + 10);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + b.width / 2 + 30, b.y + 10, { steps: 3 });
			await expect(g).toHaveAttribute('aria-valuenow', '90');
			await h.page.mouse.move(b.x + b.width / 2 + 50, b.y + 10, { steps: 3 });
			await expect(g).toHaveAttribute('aria-valuenow', '110');
			await h.page.mouse.up();
			expect((await widthsShown(T)).team).toBe(110);
		});

		test('the focused grip shows a focus ring and the table passes the accessibility audit', async ({ h }) => {
			await mount(h, { count: 40 });
			const T = h.stage;
			const g = grip(T, 'Name');
			await heads(T).nth(NAME).locator('button.head').focus();
			await h.page.keyboard.press('Tab');
			await expect.poll(() => h.page.evaluate(() => document.activeElement?.getAttribute('role'))).toBe('separator');
			const ring = await g.evaluate((el) => { const s = getComputedStyle(el); return { outline: s.outlineStyle, width: parseFloat(s.outlineWidth), focusVisible: el.matches(':focus-visible') }; });
			expect(ring.focusVisible).toBe(true);
			expect(ring.outline).not.toBe('none');
			expect(ring.width).toBeGreaterThanOrEqual(2);
			await h.page.keyboard.press('ArrowRight');
			expect(await h.audit()).toEqual([]);
			expect(h.errors).toEqual([]);
		});

		// ── state
		test('widths survive sorting, filtering, paging and hiding a column, and bind:widths / oncolumnresize report and restore them', async ({ h }) => {
			await mount(h, { count: 40, pagination: true });
			const T = h.stage;
			await drag(h, grip(T, 'Name'), 45);
			await drag(h, grip(T, 'Team'), -20);
			const want = await colWidths(T);
			expect(want[NAME]).toBeCloseTo(165, 0);
			expect(want[TEAM]).toBeCloseTo(100, 0);
			const same = async () => expect(await colWidths(T)).toEqual(want);
			// sort
			await heads(T).nth(NAME).locator('button.head').click();
			await same();
			// filter
			await T.getByRole('textbox', { name: 'Filter Name' }).fill('row-1');
			await expect.poll(() => bodyRow(T).locator('td').nth(NAME).innerText()).toContain('row-1');
			await same();
			await T.getByRole('textbox', { name: 'Filter Name' }).fill('');
			// page
			await T.getByRole('button', { name: 'Next page' }).click();
			await same();
			await expectAligned(T);
			// hide, then show a column: the others keep their widths and the hidden one keeps its own
			await T.getByRole('button', { name: 'Columns' }).click();
			await h.page.getByRole('checkbox', { name: 'Score' }).uncheck();
			await expect(heads(T)).toHaveCount(5);
			expect(await colWidths(T)).toEqual(want.filter((_, i) => i !== SCORE));
			await h.page.getByRole('checkbox', { name: 'Score' }).check();
			await same();
			await expectAligned(T);
			// reported
			expect(await widthsShown(T)).toEqual({ name: want[NAME], team: want[TEAM] });
			const ev = await h.events('columnresize');
			expect(ev.length).toBeGreaterThan(2);
			expect(ev.at(-1)!.args[0]).toBe('team');
			// restored: the owner seeds the widths
			await T.getByTestId('reseed').click();
			await expect.poll(async () => (await colWidths(T))[NAME]).toBe(333);
			expect((await colWidths(T))[TEAM]).toBe(120); // not in the seed: back to Column.width
			await expectAligned(T);
		});

		// ── theme × density
		for (const theme of ['light', 'dark'] as const)
			for (const density of ['compact', 'default', 'comfortable'] as const)
				test(`layout is stable when resizing: ${theme} / ${density}`, async ({ h }) => {
					await mount(h, { count: 40 });
					await h.theme(theme);
					await h.page.evaluate((d) => (document.documentElement.dataset.density = d), density);
					try {
						const T = h.stage;
						const hh = (await heads(T).first().boundingBox())!.height, rh = (await bodyRow(T).boundingBox())!.height;
						await expect(grip(T, 'Name')).toBeVisible();
						const before = (await headEdges(T))[NAME].width;
						await drag(h, grip(T, 'Name'), 33);
						expect(Math.abs((await headEdges(T))[NAME].width - (before + 33))).toBeLessThanOrEqual(1);
						await expectAligned(T);
						// resizing never changes the row or header height
						expect((await heads(T).first().boundingBox())!.height).toBeCloseTo(hh, 0);
						expect((await bodyRow(T).boundingBox())!.height).toBeCloseTo(rh, 0);
						expect(await h.audit()).toEqual([]);
					} finally {
						await h.page.evaluate(() => delete document.documentElement.dataset.density);
					}
				});
	});
