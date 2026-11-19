import type { Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// GanttChart (#239): the task table, the timeline, drags, dependencies, the keyboard and large plans.

type Task = { id: string; name: string; start: string; end: string; progress?: number; parent?: string; milestone?: boolean; dependencies?: { id: string; type?: string }[] };

const mount = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = { zoom: 'day' }) => h.mount('GanttChart', combo, { props });
const bar = (h: Harness, id: string) => h.stage.locator(`[data-task="${id}"]`);
const row = (h: Harness, id: string) => h.stage.locator(`[data-row="${id}"]`);
const changes = async (h: Harness) => (await h.events('change')).map((e) => ({ task: e.args[0] as Task, patch: e.args[1] as Record<string, unknown> }));
const box = async (l: ReturnType<Harness['stage']['locator']>) => (await l.boundingBox())!;
/** The bar's box, after scrolling the timeline so the bar is in view. */
async function at(h: Harness, id: string) {
	await h.stage.locator('.tl').evaluate((tl, id) => {
		const b = tl.querySelector(`[data-task="${id}"]`) as HTMLElement;
		const r = b.getBoundingClientRect(), t = tl.getBoundingClientRect();
		if (r.left - t.left < 40 || r.right > t.right - 30) tl.scrollLeft += r.left - t.left - 60;
	}, id);
	return box(bar(h, id));
}

async function drag(page: Page, x: number, y: number, dx: number, dy = 0) {
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + dx, y + dy, { steps: 6 });
	await page.mouse.up();
}

const big = (n: number): Task[] => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, name: `Task ${i}`, start: `2026-${String(1 + (i % 9)).padStart(2, '0')}-${String(1 + (i % 20)).padStart(2, '0')}`, end: `2026-${String(1 + (i % 9)).padStart(2, '0')}-${String(10 + (i % 15)).padStart(2, '0')}`, progress: i % 100 }));

test.describe('GanttChart', () => {
	test('renders the task table as a treegrid beside the timeline', async ({ h }) => {
		await mount(h);
		const grid = h.stage.getByRole('treegrid', { name: 'Project plan' });
		await expect(grid).toBeVisible();
		await expect(grid.getByRole('columnheader')).toHaveText(['Task', 'Start', 'End', 'Duration']);
		await expect(grid.getByRole('row')).toHaveCount(9); // header + 8 tasks
		const mock = row(h, 'mock');
		await expect(mock).toHaveAttribute('aria-level', '2');
		await expect(mock).toContainText('2026-11-09');
		await expect(mock).toContainText('2026-11-13');
		await expect(mock).toContainText('5 d');
		await expect(row(h, 'design')).toHaveAttribute('aria-expanded', 'true');
		await expect(row(h, 'design')).toContainText('12 d'); // rolled up from its children: 11-02 to 11-13
		await expect(bar(h, 'spec')).toHaveAttribute('data-progress', '100');
		await expect(bar(h, 'design')).toHaveAttribute('data-kind', 'summary');
		await expect(bar(h, 'design')).toHaveAttribute('data-progress', '80');
		await expect(bar(h, 'launch')).toHaveAttribute('data-kind', 'milestone');
		await expect(row(h, 'launch')).toContainText('0 d');
		expect(await h.audit()).toEqual([]);
	});

	test('draws the two-tier header, a today marker and shaded weekends', async ({ h }) => {
		await mount(h);
		const head = h.stage.locator('.head');
		await expect(head).toContainText('Nov 2026');
		await expect(head.locator('.tier').nth(1).locator('.seg').first()).toHaveText('1');
		await expect(h.stage.getByTestId('gantt-today')).toHaveCount(1);
		expect(await h.stage.locator('.wk').count()).toBeGreaterThan(4);
		// the marker sits on 2026-11-18: 17 days after the first day shown (Nov 1)
		const x = await h.stage.getByTestId('gantt-today').getAttribute('x1');
		expect(Number(x)).toBe(17 * 36 + 18);
	});

	test('zoom switches the unit, the header tiers and the width', async ({ h }) => {
		await mount(h, {}, { zoom: 'week' });
		const body = h.stage.getByTestId('gantt-body');
		const w = async () => (await box(body)).width;
		const week = await w();
		await h.stage.getByRole('radio', { name: 'Day' }).click();
		await expect(h.stage.locator('.gantt')).toHaveAttribute('data-zoom', 'day');
		expect(await w()).toBeGreaterThan(week);
		await h.stage.getByRole('radio', { name: 'Month' }).click();
		await expect(h.stage.locator('.head')).toContainText('2026');
		await expect(h.stage.locator('.head')).toContainText('Nov');
		expect(await w()).toBeLessThan(week);
		await h.stage.getByRole('radio', { name: 'Quarter' }).click();
		await expect(h.stage.locator('.head')).toContainText('Q4');
		expect(await h.stage.locator('.wk').count()).toBe(0); // too small to shade
		expect(await h.audit()).toEqual([]);
	});

	test('drags a bar to move it, snapped to the day, and reports the change', async ({ h }) => {
		await mount(h);
		const b = await at(h, 'mock');
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, 50); // 1.4 days: snaps to 1
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-10');
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-14');
		const [c] = await changes(h);
		expect(c.patch).toEqual({ start: '2026-11-10', end: '2026-11-14' });
		expect(c.task.id).toBe('mock');
		expect(c.task.start).toBe('2026-11-10');
		await expect(row(h, 'mock')).toContainText('2026-11-10');
		await expect(h.stage.getByTestId('gantt-live')).toContainText('Mockups: 2026-11-10 to 2026-11-14');
		const b2 = await at(h, 'mock');
		await drag(h.page, b2.x + b2.width / 2, b2.y + b2.height / 2, -75); // 2.08 days left
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-08');
		expect((await changes(h)).length).toBe(2);
	});

	test('a click or a drag that ends where it began changes nothing', async ({ h }) => {
		await mount(h);
		const b = await at(h, 'mock');
		await h.page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
		await expect(row(h, 'mock')).toHaveAttribute('aria-selected', 'true');
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, 10);
		expect(await changes(h)).toEqual([]);
	});

	test('resizes from either end and never below one day', async ({ h }) => {
		await mount(h);
		let b = await at(h, 'mock');
		await drag(h.page, b.x + b.width - 2, b.y + b.height / 2, 74); // two days longer
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-15');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-09');
		b = await at(h, 'mock');
		await drag(h.page, b.x + 2, b.y + b.height / 2, 36); // start one day later
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-10');
		b = await at(h, 'mock');
		await drag(h.page, b.x + b.width - 2, b.y + b.height / 2, -230); // far past the start
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-10');
		const cs = await changes(h);
		expect(cs.map((c) => c.patch)).toEqual([{ start: '2026-11-09', end: '2026-11-15' }, { start: '2026-11-10', end: '2026-11-15' }, { start: '2026-11-10', end: '2026-11-10' }]);
	});

	test('drags the progress handle, in steps of 5%', async ({ h }) => {
		await mount(h);
		const b = await at(h, 'api'); // 20%
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		const hp = await box(bar(h, 'api').locator('[data-handle="progress"]'));
		await drag(h.page, hp.x + hp.width / 2, hp.y + hp.height / 2, b.width * 0.3);
		const p = Number(await bar(h, 'api').getAttribute('data-progress'));
		expect(p % 5).toBe(0);
		expect(p).toBeGreaterThanOrEqual(45);
		expect(p).toBeLessThanOrEqual(55);
		const [c] = await changes(h);
		expect(c.patch).toEqual({ progress: p });
		const hp2 = await box(bar(h, 'api').locator('[data-handle="progress"]'));
		await drag(h.page, hp2.x + hp2.width / 2, hp2.y + hp2.height / 2, 500);
		await expect(bar(h, 'api')).toHaveAttribute('data-progress', '100');
	});

	test('moves a milestone and does not drag a summary', async ({ h }) => {
		await mount(h);
		const m = await at(h, 'launch');
		await drag(h.page, m.x + m.width / 2, m.y + m.height / 2, -72);
		await expect(bar(h, 'launch')).toHaveAttribute('data-start', '2026-12-01');
		expect((await changes(h))[0].patch).toEqual({ start: '2026-12-01', end: '2026-12-01' });
		const s = await at(h, 'design');
		await drag(h.page, s.x + s.width / 2, s.y + s.height / 2, 72);
		await expect(bar(h, 'design')).toHaveAttribute('data-start', '2026-11-02');
		expect((await changes(h)).length).toBe(1);
	});

	test('readonly turns dragging and Alt+arrows off', async ({ h }) => {
		await mount(h, { readonly: true });
		const b = await at(h, 'mock');
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, 72);
		await row(h, 'mock').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-09');
		expect(await changes(h)).toEqual([]);
	});

	test('draws a path for every dependency and reroutes it as the bars move', async ({ h }) => {
		await mount(h);
		await expect(h.stage.locator('[data-dep]')).toHaveCount(6);
		const d0 = await h.stage.locator('[data-dep="spec>mock"]').getAttribute('d');
		expect(d0).toMatch(/^M[\d. ]+L/);
		await expect(h.stage.locator('marker')).toHaveCount(1);
		const b = await at(h, 'mock');
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, 72);
		await expect(h.stage.locator('[data-dep="spec>mock"]')).not.toHaveAttribute('d', d0!);
	});

	test('dependencies change no dates unless autoSchedule is on', async ({ h }) => {
		await mount(h);
		const b = await at(h, 'spec');
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, 360); // ten days later
		await expect(bar(h, 'spec')).toHaveAttribute('data-start', '2026-11-12');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-09');
		expect((await changes(h)).length).toBe(1);

		await mount(h, { autoSchedule: true });
		const c = await at(h, 'spec');
		await drag(h.page, c.x + c.width / 2, c.y + c.height / 2, 360);
		await expect(bar(h, 'spec')).toHaveAttribute('data-start', '2026-11-12');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-17'); // spec ends 11-16, so mock starts the next day
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-21');
		const ids = (await changes(h)).map((x) => x.task.id);
		expect(ids[0]).toBe('spec');
		expect(ids).toContain('mock');
		expect(ids).toContain('api');
	});

	test('a key pressed on the chevron button is not a row key; autoSchedule also lifts a task dragged too early; height and class pass through', async ({ h }) => {
		await mount(h, { autoSchedule: true, height: 420, class: 'mine' });
		await expect(h.stage.locator('.gantt.mine')).toHaveCSS('height', '420px');
		await h.stage.getByRole('button', { name: 'Collapse Design' }).focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(row(h, 'design')).toHaveAttribute('aria-expanded', 'true');
		const b = await at(h, 'mock'); // starts 11-09, after spec ends 11-06: dragging it 4 days earlier breaks the dependency
		await drag(h.page, b.x + b.width / 2, b.y + b.height / 2, -144);
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-07'); // pushed back to the first legal day: the day after spec ends
		const cs = await changes(h);
		expect(cs.length).toBe(1);
		expect(cs[0].patch).toEqual({ start: '2026-11-07', end: '2026-11-11' });
	});

	test('collapses and expands summary tasks, by button and by key', async ({ h }) => {
		await mount(h);
		await h.stage.getByRole('button', { name: 'Collapse Design' }).click();
		await expect(row(h, 'design')).toHaveAttribute('aria-expanded', 'false');
		await expect(row(h, 'spec')).toHaveCount(0);
		await expect(bar(h, 'spec')).toHaveCount(0);
		await expect(bar(h, 'design')).toHaveCount(1);
		// the arrow from a hidden task is drawn from its summary; one between two hidden tasks is not drawn
		await expect(h.stage.locator('[data-dep="mock>api"]')).toHaveCount(1);
		await expect(h.stage.locator('[data-dep="spec>mock"]')).toHaveCount(0);
		await expect(row(h, 'build')).toHaveAttribute('aria-rowindex', '3');
		await h.stage.getByRole('button', { name: 'Expand Design' }).click();
		await expect(row(h, 'spec')).toHaveCount(1);
		await row(h, 'build').focus();
		await h.page.keyboard.press('ArrowLeft');
		await expect(row(h, 'api')).toHaveCount(0);
		await h.page.keyboard.press('ArrowRight');
		await expect(row(h, 'api')).toHaveCount(1);
		await h.page.keyboard.press('ArrowRight'); // into the first child
		await expect(row(h, 'api')).toBeFocused();
		await h.page.keyboard.press('ArrowLeft'); // up to the parent
		await expect(row(h, 'build')).toBeFocused();
	});

	test('moves between rows with the arrow keys and selects with Enter', async ({ h }) => {
		await mount(h);
		await row(h, 'design').focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(row(h, 'spec')).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(row(h, 'launch')).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(row(h, 'qa')).toBeFocused();
		await h.page.keyboard.press('ArrowRight'); // a leaf has nothing to open
		await h.page.keyboard.press('Home');
		await expect(row(h, 'design')).toBeFocused();
		await h.page.keyboard.press('ArrowLeft'); // collapses, then a top-level row has no parent
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('Enter');
		await expect(row(h, 'design')).toHaveAttribute('aria-selected', 'true');
		await h.page.keyboard.press('x'); // keys that mean nothing are left alone
		await expect(row(h, 'design')).toBeFocused();
	});

	test('Alt+arrows move, resize and set progress by one unit, and announce it', async ({ h }) => {
		await mount(h);
		await row(h, 'mock').focus();
		const live = h.stage.getByTestId('gantt-live');
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-10');
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-14');
		await expect(live).toHaveText('Mockups: 2026-11-10 to 2026-11-14, 5 days, 60% complete');
		await h.page.keyboard.press('Alt+Shift+ArrowRight');
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-15');
		await h.page.keyboard.press('Alt+Control+ArrowLeft');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-09');
		await h.page.keyboard.press('Alt+Shift+ArrowLeft');
		await expect(bar(h, 'mock')).toHaveAttribute('data-end', '2026-11-14');
		await h.page.keyboard.press('Alt+ArrowUp');
		await expect(bar(h, 'mock')).toHaveAttribute('data-progress', '70');
		await expect(live).toContainText('70% complete');
		await h.page.keyboard.press('Alt+ArrowDown');
		await h.page.keyboard.press('Alt+ArrowDown');
		await expect(bar(h, 'mock')).toHaveAttribute('data-progress', '50');
		expect((await changes(h)).length).toBe(7);
		// a milestone only moves; a summary does not move at all
		await row(h, 'launch').focus();
		await h.page.keyboard.press('Alt+Shift+ArrowRight');
		await expect(row(h, 'launch')).toContainText('2026-12-04');
		await expect(live).toHaveText('Launch: milestone on 2026-12-04');
		await row(h, 'design').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await h.page.keyboard.press('Alt+ArrowUp');
		await h.page.keyboard.press('Alt+a'); // not an editing key
		await expect(bar(h, 'design')).toHaveAttribute('data-start', '2026-11-02');
		expect((await changes(h)).length).toBe(8);
		await row(h, 'qa').focus();
		await h.page.keyboard.press('Alt+ArrowDown'); // 0% stays 0%: no change
		expect((await changes(h)).length).toBe(8);
	});

	test('one unit is the zoom unit: a week at week zoom, or `snap` days', async ({ h }) => {
		await mount(h, {}, { zoom: 'week' });
		await row(h, 'mock').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-16');
		await mount(h, { snap: 2 }, { zoom: 'week' });
		await row(h, 'mock').focus();
		await h.page.keyboard.press('Alt+ArrowRight');
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-11');
	});

	test('configurable columns and labels', async ({ h }) => {
		await mount(h, { columns: ['name', { key: 'progress', label: '%', width: 60 }, 'dependencies', 'end'] });
		await expect(h.stage.getByRole('columnheader')).toHaveText(['Task', '%', 'Depends on', 'End']);
		await expect(row(h, 'api')).toContainText('20%');
		await expect(row(h, 'qa')).toContainText('API (FF), UI (SF)');
		await expect(row(h, 'spec')).toContainText('2026-11-06');
	});

	test('the split resizes the table, the vertical scroll stays in step and the header is sticky', async ({ h }) => {
		await mount(h, { tasks: big(40), height: '20rem' });
		const sep = h.stage.getByRole('separator', { name: 'Resize task table' });
		const w0 = (await box(h.stage.locator('.tbl'))).width;
		const s = await box(sep);
		await drag(h.page, s.x + s.width / 2, s.y + 100, 100);
		expect((await box(h.stage.locator('.tbl'))).width).toBeGreaterThan(w0 + 60);
		await h.stage.locator('.tl').evaluate((e) => (e.scrollTop = 200));
		await expect.poll(() => h.stage.locator('.tbl').evaluate((e) => e.scrollTop)).toBe(200);
		await h.stage.locator('.tbl').evaluate((e) => (e.scrollTop = 120));
		await expect.poll(() => h.stage.locator('.tl').evaluate((e) => e.scrollTop)).toBe(120);
		const tlTop = (await box(h.stage.locator('.tl'))).y;
		expect(Math.abs((await box(h.stage.locator('.head'))).y - tlTop)).toBeLessThan(2);
		expect(Math.abs((await box(h.stage.locator('.thead'))).y - tlTop)).toBeLessThan(2);
	});

	test('virtualizes a plan of 1000 tasks and keeps arrows and keys working', async ({ h }) => {
		const tasks = big(1000);
		tasks[600].dependencies = [{ id: 't599' }];
		await mount(h, { tasks, height: '24rem' });
		const rows = h.stage.locator('[data-row]');
		expect(await rows.count()).toBeLessThan(60);
		await expect(h.stage.getByRole('treegrid')).toHaveAttribute('aria-rowcount', '1001');
		await expect(row(h, 't999')).toHaveCount(0);
		await h.stage.locator('.tl').evaluate((e) => (e.scrollTop = 600 * 32 - 100));
		await expect(h.stage.locator('[data-dep="t599>t600"]')).toHaveCount(1);
		await h.stage.locator('.tl').evaluate((e) => (e.scrollTop = e.scrollHeight));
		await expect(row(h, 't999')).toHaveCount(1);
		await expect(row(h, 't0')).toHaveCount(0);
		await expect(row(h, 't999')).toHaveAttribute('aria-rowindex', '1001');
		expect(await rows.count()).toBeLessThan(60);
		// keyboard navigation renders the row, scrolls it into view and focuses it
		await row(h, 't999').focus();
		await h.page.keyboard.press('Home');
		await expect(row(h, 't0')).toBeFocused();
		await expect.poll(() => h.stage.locator('.tl').evaluate((e) => e.scrollTop)).toBe(0);
		await h.page.keyboard.press('PageDown');
		// a page is the rows that fit in the scroller under its 48px sticky header (32px rows), less one
		const view = await h.stage.locator('.tl').evaluate((e) => e.clientHeight);
		const page = Math.floor((view - 48) / 32) - 1;
		await expect(row(h, `t${page}`)).toBeFocused();
		await h.page.keyboard.press('PageUp');
		await expect(row(h, 't0')).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(row(h, 't999')).toBeFocused();
		await expect.poll(() => h.stage.locator('.tl').evaluate((e) => e.scrollTop)).toBeGreaterThan(30000);
		await expect.poll(() => h.stage.locator('.tbl').evaluate((e) => e.scrollTop)).toBeGreaterThan(30000);
		// one tab stop, even after the focused row scrolls out
		await h.stage.locator('.tl').evaluate((e) => (e.scrollTop = 0));
		await expect(h.stage.locator('[data-row][tabindex="0"]')).toHaveCount(1);
	});

	test('Today scrolls the timeline to the marker; an empty plan renders', async ({ h }) => {
		await mount(h, { range: { start: '2026-01-01', end: '2026-12-31' } });
		await h.stage.getByRole('button', { name: 'Today' }).click();
		expect(await h.stage.locator('.tl').evaluate((e) => e.scrollLeft)).toBeGreaterThan(5000);
		await mount(h, { tasks: [], toolbar: false });
		await expect(h.stage.getByRole('treegrid')).toBeVisible();
		await expect(h.stage.getByRole('button', { name: 'Today' })).toHaveCount(0);
		await mount(h, { tasks: [], today: undefined });
		await expect(h.stage.getByRole('treegrid')).toBeVisible();
		expect(await h.audit()).toEqual([]);
	});

	test('light and dark themes pass the audit', async ({ h }) => {
		await mount(h);
		for (const t of ['light', 'dark'] as const) {
			await h.theme(t);
			expect(await h.audit()).toEqual([]);
			const fill = await bar(h, 'mock').evaluate((e) => getComputedStyle(e).backgroundColor);
			expect(fill).not.toBe('rgba(0, 0, 0, 0)');
		}
	});

	test('odd data: cycles, unknown parents, bad dates and dependencies on missing tasks', async ({ h }) => {
		const tasks: Task[] = [
			{ id: 'a', name: 'A', start: '2026-11-02', end: '2026-11-04', parent: 'b' },
			{ id: 'b', name: 'B', start: '2026-11-02', end: '2026-11-04', parent: 'a' },
			{ id: 'c', name: 'C', start: '2026-11-03', end: '2026-11-05', parent: 'nope', dependencies: [{ id: 'ghost' }, { id: 'c' }, { id: 'a' }] },
			{ id: 'd', name: 'D', start: 'soon', end: '2026-11-05' },
			{ id: 'c', name: 'Dup', start: '2026-11-03', end: '2026-11-05' },
			{ id: 'e', name: 'E', start: '2026-11-03', end: '2026-11-01', parent: 'e', progress: 150 }
		];
		await mount(h, { tasks, columns: ['name', 'dependencies'] });
		await expect(h.stage.locator('[data-row]')).toHaveCount(4);
		await expect(row(h, 'c')).toContainText('ghost (FS), C (FS), A (FS)');
		await expect(row(h, 'd')).toHaveCount(0);
		await expect(h.stage.locator('[data-dep]')).toHaveCount(1); // a to c only
		await expect(bar(h, 'e')).toHaveAttribute('data-progress', '100');
		await expect(bar(h, 'e')).toHaveAttribute('data-end', '2026-11-03');
	});

	test('cancelling a drag restores the bar', async ({ h }) => {
		await mount(h);
		const b = await at(h, 'mock');
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width / 2 + 100, b.y + b.height / 2, { steps: 4 });
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-12');
		await h.page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
		await h.page.mouse.up();
		await expect(bar(h, 'mock')).toHaveAttribute('data-start', '2026-11-09');
		expect(await changes(h)).toEqual([]);
	});
});

// ---- the pure helpers, through the harness so their coverage counts
test.describe('gantt helpers', () => {
	const WED = 20775; // 2026-11-18

	test('days and dates round-trip; weekdays and weekends', async ({ h }) => {
		expect(await h.lib('gantt.toDay', '1970-01-01')).toBe(0);
		expect(await h.lib('gantt.toDay', '2026-11-18')).toBe(WED);
		expect(await h.lib('gantt.toDay', '2026-02-30')).toBeNaN();
		expect(await h.lib('gantt.toDay', 'x')).toBeNaN();
		expect(await h.lib('gantt.fromDay', WED)).toBe('2026-11-18');
		expect(await h.lib('gantt.fromDay', -1)).toBe('1969-12-31');
		expect(await h.lib('gantt.weekday', 0)).toBe(4); // a Thursday
		expect(await h.lib('gantt.weekday', -1)).toBe(3);
		expect(await h.lib('gantt.isWeekend', WED + 3)).toBe(true); // Saturday 11-21
		expect(await h.lib('gantt.isWeekend', WED)).toBe(false);
	});

	test('unit boundaries', async ({ h }) => {
		const day = (fn: string, ...a: unknown[]) => h.lib('gantt.' + fn, ...a).then((n) => h.lib('gantt.fromDay', n));
		expect(await day('unitStart', 'day', WED)).toBe('2026-11-18');
		expect(await day('unitStart', 'week', WED)).toBe('2026-11-16');
		expect(await day('unitStart', 'week', WED, 0)).toBe('2026-11-15');
		expect(await day('unitStart', 'month', WED)).toBe('2026-11-01');
		expect(await day('unitStart', 'quarter', WED)).toBe('2026-10-01');
		expect(await day('unitEnd', 'day', WED)).toBe('2026-11-19');
		expect(await day('unitEnd', 'week', WED)).toBe('2026-11-23');
		expect(await day('unitEnd', 'month', WED)).toBe('2026-12-01');
		expect(await day('unitEnd', 'quarter', WED)).toBe('2027-01-01');
	});

	test('tiers and weekend runs', async ({ h }) => {
		const from = await h.lib('gantt.toDay', '2026-11-28'); // a Saturday
		const to = await h.lib('gantt.toDay', '2027-01-05');
		const names = (segs: { label: string }[]) => segs.map((s) => s.label);
		let t = await h.lib('gantt.tiers', 'day', from, from + 5);
		expect(names(t.top)).toEqual(['Nov 2026', 'Dec 2026']);
		expect(names(t.bottom)).toEqual(['28', '29', '30', '1', '2']);
		t = await h.lib('gantt.tiers', 'week', from, to);
		expect(names(t.bottom)).toEqual(['28', '30', '7', '14', '21', '28', '4']);
		expect(names(t.top)).toEqual(['Nov 2026', 'Dec 2026', 'Jan 2027']);
		t = await h.lib('gantt.tiers', 'week', from, to, 0);
		expect(names(t.bottom)[1]).toBe('29');
		t = await h.lib('gantt.tiers', 'month', from, to);
		expect(names(t.top)).toEqual(['2026', '2027']);
		expect(names(t.bottom)).toEqual(['Nov', 'Dec', 'Jan']);
		t = await h.lib('gantt.tiers', 'quarter', from, to);
		expect(names(t.bottom)).toEqual(['Q4', 'Q1']);
		const runs = await h.lib('gantt.weekendRuns', from, from + 8); // Sat 11-28 up to Sat 12-05 (exclusive)
		expect(runs.map((r: { start: number; end: number }) => [r.start - from, r.end - from])).toEqual([[0, 2], [7, 8]]);
		expect(await h.lib('gantt.weekendRuns', from + 1, from + 2)).toEqual([{ start: from + 1, end: from + 2 }]);
	});

	const T = (id: string, start: string, end: string, extra: Record<string, unknown> = {}) => ({ id, name: id.toUpperCase(), start, end, ...extra });

	test('buildRows: tree order, roll-ups, collapse, anchors and the range', async ({ h }) => {
		const tasks = [T('s', '2000-01-01', '2000-01-01'), T('a', '2026-11-02', '2026-11-04', { parent: 's', progress: 100 }), T('b', '2026-11-05', '2026-11-05', { parent: 's', milestone: true }), T('z', '2026-12-01', '2026-12-02')];
		const r = await h.page.evaluate((ts) => {
			const g = (window as any).__h.lib.gantt;
			const open = g.buildRows(ts);
			const shut = g.buildRows(ts, new Set(['s']));
			const anchor = g.anchorRow(shut.all, 'a');
			const range = g.visibleRange(open.all.values(), 'week', 1, 0);
			const empty = g.visibleRange([], 'day', 1, 100);
			return {
				open: open.rows.map((x: any) => [x.id, x.depth, x.index, x.summary, x.milestone, x.progress, g.fromDay(x.start), g.fromDay(x.end)]),
				shut: shut.rows.map((x: any) => x.id), aIndex: shut.all.get('a').index, anchor: anchor.id, none: g.anchorRow(shut.all, 'nope') ?? null,
				range: [g.fromDay(range.from), g.fromDay(range.to)], empty
			};
		}, tasks);
		expect(r.open).toEqual([
			['s', 0, 0, true, false, 75, '2026-11-02', '2026-11-05'],
			['a', 1, 1, false, false, 100, '2026-11-02', '2026-11-04'],
			['b', 1, 2, false, true, 0, '2026-11-05', '2026-11-05'],
			['z', 0, 3, false, false, 0, '2026-12-01', '2026-12-02']
		]);
		expect(r.shut).toEqual(['s', 'z']);
		expect(r.aIndex).toBe(-1);
		expect(r.anchor).toBe('s');
		expect(r.none).toBeNull();
		expect(r.range).toEqual(['2026-10-26', '2026-12-14']); // a week of padding each side, on Mondays
		expect(r.empty).toEqual({ from: 99, to: 102 });
	});

	test('snapping and drag arithmetic', async ({ h }) => {
		expect(await h.lib('gantt.snapDelta', 50, 36, 1)).toBe(1);
		expect(await h.lib('gantt.snapDelta', -10, 36, 1)).toBe(0);
		expect(await h.lib('gantt.snapDelta', 100, 12, 7)).toBe(7);
		expect(await h.lib('gantt.snapProgress', 0.52)).toBe(50);
		expect(await h.lib('gantt.snapProgress', -3)).toBe(0);
		expect(await h.lib('gantt.snapProgress', 9)).toBe(100);
		expect(await h.lib('gantt.dragDays', 'move', 10, 12, 3)).toEqual({ start: 13, end: 15 });
		expect(await h.lib('gantt.dragDays', 'start', 10, 12, 5)).toEqual({ start: 12, end: 12 });
		expect(await h.lib('gantt.dragDays', 'start', 10, 12, -2)).toEqual({ start: 8, end: 12 });
		expect(await h.lib('gantt.dragDays', 'end', 10, 12, -9)).toEqual({ start: 10, end: 10 });
		expect(await h.lib('gantt.dragDays', 'end', 10, 12, 1)).toEqual({ start: 10, end: 13 });
	});

	test('dependency routes for each type, and the SVG path', async ({ h }) => {
		const a = { left: 100, right: 200, y: 16 };
		const b = (left: number, y: number) => ({ left, right: left + 100, y });
		expect(await h.lib('gantt.dependencyPoints', 'FS', a, b(300, 48), 32)).toEqual([[200, 16], [208, 16], [208, 48], [300, 48]]);
		expect(await h.lib('gantt.dependencyPoints', 'FS', a, b(150, 48), 32)).toEqual([[200, 16], [208, 16], [208, 32], [142, 32], [142, 48], [150, 48]]);
		const up = await h.lib('gantt.dependencyPoints', 'FS', { ...a, y: 48 }, b(150, 16), 32);
		expect(up[2]).toEqual([208, 32]);
		const ss = await h.lib('gantt.dependencyPoints', 'SS', a, b(300, 48), 32);
		expect([ss[0], ss.at(-1)]).toEqual([[100, 16], [300, 48]]);
		const ff = await h.lib('gantt.dependencyPoints', 'FF', a, b(300, 48), 32);
		expect([ff[0], ff.at(-1)]).toEqual([[200, 16], [400, 48]]);
		const sf = await h.lib('gantt.dependencyPoints', 'SF', a, b(300, 48), 32);
		expect([sf[0], sf.at(-1)]).toEqual([[100, 16], [400, 48]]);
		expect(await h.lib('gantt.pointsToPath', [[1, 2], [3.14159, 4]])).toBe('M1 2 L3.1 4');
	});

	test('reschedule: each dependency type, chains, summaries, and cycles', async ({ h }) => {
		const run = (tasks: unknown[]) => h.page.evaluate((ts) => Object.fromEntries((window as any).__h.lib.gantt.reschedule(ts)), tasks);
		// FS: B (3 days) must start the day after A ends, and C after B
		expect(await run([T('a', '2026-11-02', '2026-11-10'), T('b', '2026-11-04', '2026-11-06', { dependencies: [{ id: 'a' }] }), T('c', '2026-11-09', '2026-11-09', { dependencies: [{ id: 'b', type: 'FS' }] })]))
			.toEqual({ b: { start: '2026-11-11', end: '2026-11-13' }, c: { start: '2026-11-14', end: '2026-11-14' } });
		// SS, FF, SF
		expect(await run([T('a', '2026-11-10', '2026-11-12'), T('b', '2026-11-02', '2026-11-04', { dependencies: [{ id: 'a', type: 'SS' }] })])).toEqual({ b: { start: '2026-11-10', end: '2026-11-12' } });
		expect(await run([T('a', '2026-11-10', '2026-11-12'), T('b', '2026-11-02', '2026-11-04', { dependencies: [{ id: 'a', type: 'FF' }] })])).toEqual({ b: { start: '2026-11-10', end: '2026-11-12' } });
		expect(await run([T('a', '2026-11-10', '2026-11-12'), T('b', '2026-11-02', '2026-11-04', { dependencies: [{ id: 'a', type: 'SF' }] })])).toEqual({ b: { start: '2026-11-08', end: '2026-11-10' } });
		// already satisfied, a missing predecessor, itself: nothing moves
		expect(await run([T('a', '2026-11-02', '2026-11-03'), T('b', '2026-11-05', '2026-11-06', { dependencies: [{ id: 'a' }, { id: 'zz' }, { id: 'b' }] })])).toEqual({});
		// a summary predecessor follows its children; a summary successor is left alone
		expect(await run([T('p', '2026-01-01', '2026-01-01'), T('k1', '2026-11-02', '2026-11-04', { parent: 'p' }), T('k2', '2026-11-05', '2026-11-08', { parent: 'p' }), T('x', '2026-11-03', '2026-11-04', { dependencies: [{ id: 'p' }] }), T('q', '2026-01-01', '2026-01-01', { dependencies: [{ id: 'x' }] }), T('qk', '2026-11-01', '2026-11-01', { parent: 'q' })]))
			.toEqual({ x: { start: '2026-11-09', end: '2026-11-10' } });
		// nested summaries as the predecessor
		expect(Object.keys(await run([T('p', '2026-01-01', '2026-01-01'), T('m', '2026-01-01', '2026-01-01', { parent: 'p' }), T('k', '2026-11-02', '2026-11-04', { parent: 'm' }), T('x', '2026-11-01', '2026-11-01', { dependencies: [{ id: 'p' }] })]))).toEqual(['x']);
		// a cycle terminates
		const cyc = await run([T('a', '2026-11-02', '2026-11-03', { dependencies: [{ id: 'b' }] }), T('b', '2026-11-02', '2026-11-03', { dependencies: [{ id: 'a' }] })]);
		expect(Object.keys(cyc).length).toBeGreaterThan(0);
	});

	test('durations and descriptions', async ({ h }) => {
		expect(await h.lib('gantt.durationDays', { start: 5, end: 7, milestone: false })).toBe(3);
		expect(await h.lib('gantt.durationDays', { start: 5, end: 5, milestone: true })).toBe(0);
		expect(await h.lib('gantt.describeTask', 'A', { start: WED, end: WED, milestone: false, progress: 0 })).toBe('A: 2026-11-18 to 2026-11-18, 1 day, 0% complete');
		expect(await h.lib('gantt.describeTask', 'A', { start: WED, end: WED + 2, milestone: false, progress: 40 })).toBe('A: 2026-11-18 to 2026-11-20, 3 days, 40% complete');
		expect(await h.lib('gantt.describeTask', 'M', { start: WED, end: WED, milestone: true, progress: 0 })).toBe('M: milestone on 2026-11-18');
	});
});
