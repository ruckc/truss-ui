import { test, expect, type Harness } from './fixtures';

// Wall-clock budgets hold on a plain run. Under COVERAGE=1 (every CI shard) the instrumented code on a shared runner is
// far slower, so there the tests still check that huge diffs render, scroll and stay small in the DOM, but not how fast.
const timed = process.env.COVERAGE !== '1';

type Props = Record<string, unknown>;
const mount = async (h: Harness, props: Props = {}, combo: Props = {}, opts: Parameters<Harness['mount']>[2] = {}) => {
	await h.mount('DiffView', { source: 'text', layout: 'unified', granularity: 'word', collapse: false, language: 'none', toolbar: true, ...combo }, { ...opts, props: { highlight: false, ...props } });
	await expect(h.stage.locator('.dv')).toBeVisible();
};

/** `n` lines; every `every`-th one is changed in the new text. (More than about 1000 changes exceed the exact diff's edit budget and the file shows as one replaced block.) */
const big = (n: number, every = 100, suffix = ' changed') => {
	const o: string[] = [], w: string[] = [];
	for (let i = 1; i <= n; i++) { o.push(`line ${i}`); w.push(i % every === 0 ? `line ${i}${suffix}` : `line ${i}`); }
	return { old: o.join('\n') + '\n', new: w.join('\n') + '\n' };
};

const scroller = (h: Harness) => h.stage.locator('.scroll');
const trCount = (h: Harness) => h.stage.locator('tbody tr').count();
const scrollTo = async (h: Harness, top: number) => {
	await scroller(h).evaluate((el, t) => { el.scrollTop = t; }, top);
	await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
};
const call = (h: Harness, fn: string, ...a: unknown[]) => h.page.evaluate(([f, args]) => (window as any).__h.call(f, ...(args as unknown[])), [fn, a] as const);

test.describe('DiffView: virtual rendering', () => {
	test('a 50 000 line diff mounts in under a second and draws only the rows in view', async ({ h }) => {
		const t0 = Date.now();
		await mount(h, big(50000));
		await expect(h.stage.locator('tr.row').first()).toBeVisible();
		const ms = Date.now() - t0;
		console.log(`50k-line diff (51k rows) mounted in ${ms} ms`);
		if (timed) expect(ms).toBeLessThan(1000);
		expect(await trCount(h)).toBeLessThan(120);
		const table = h.stage.locator('table.tbl');
		await expect(table).toHaveAttribute('aria-rowcount', '51000');
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'true');
		const idx = await h.stage.locator('tr.row').evaluateAll((trs) => trs.map((t) => +t.getAttribute('aria-rowindex')!));
		expect(idx[0]).toBe(1);
		expect(idx).toEqual([...idx].sort((a, b) => a - b));
		expect(await h.audit()).toEqual([]);
	});

	test('scrolling swaps the rows in and out; the DOM stays small and every step is quick', async ({ h }) => {
		await mount(h, big(50000));
		const total = await scroller(h).evaluate((el) => el.scrollHeight);
		expect(total).toBeGreaterThan(900_000);
		let worst = 0;
		for (const f of [0.1, 0.25, 0.5, 0.75, 0.99, 0.3, 0]) {
			const t = Date.now();
			await scrollTo(h, Math.floor(total * f));
			worst = Math.max(worst, Date.now() - t);
			expect(await trCount(h)).toBeLessThan(120);
			const first = await h.stage.locator('tr.row').first().getAttribute('aria-rowindex');
			if (f > 0.09) expect(+first!).toBeGreaterThan(1000);
		}
		console.log(`slowest scroll step: ${worst} ms`);
		if (timed) expect(worst).toBeLessThan(250);
		// the scrollbar mirrors the whole diff, not the drawn rows
		await scrollTo(h, total);
		await expect(h.stage.locator('tr.row').last()).toContainText('line 50000 changed');
		await scrollTo(h, 0);
		await expect(h.stage.locator('tr.row').first()).toContainText('line 1');
	});

	test('n and p reach the last change and come back; the target row is scrolled into view', async ({ h }) => {
		await mount(h, big(50000));
		await h.stage.locator('.dv').focus();
		await h.page.keyboard.press('n');
		await expect(h.stage.getByRole('status').filter({ hasText: 'Change 1 of 500' })).toBeVisible();
		expect(await call(h, 'goto', 'last')).toBe(true);
		const active = h.stage.locator('tr.row[data-active="true"]');
		await expect(active.last()).toContainText('line 50000 changed');
		const box = await active.last().boundingBox();
		const view = await scroller(h).boundingBox();
		expect(box!.y).toBeGreaterThanOrEqual(view!.y - 1);
		expect(box!.y + box!.height).toBeLessThanOrEqual(view!.y + view!.height + 1);
		expect(await trCount(h)).toBeLessThan(120);
		await h.page.keyboard.press('p');
		await expect(h.stage.getByRole('status').filter({ hasText: 'Change 499 of 500' })).toBeVisible();
		await expect(h.stage.locator('tr.row[data-active="true"]').last()).toContainText('line 49900 changed');
	});

	test('the threshold: auto above 2000 rows, `virtualize` forces it or turns it off or moves it', async ({ h }) => {
		await mount(h, big(1500, 100)); // 1515 rows
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'false');
		expect(await h.stage.locator('tr.row').count()).toBe(1515);
		await mount(h, { ...big(1500, 100), virtualize: true });
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'true');
		expect(await trCount(h)).toBeLessThan(120);
		await mount(h, { ...big(1500, 100), virtualize: 1000 });
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'true');
		await mount(h, { ...big(3000, 100), virtualize: false });
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'false');
		expect(await h.stage.locator('tr.row').count()).toBe(3030);
		await mount(h, big(3000, 100)); // 3030 rows: over the default
		await expect(scroller(h)).toHaveAttribute('data-virtual', 'true');
	});

	test('the split and inline-word layouts are virtual too', async ({ h }) => {
		for (const layout of ['split', 'inline-word']) {
			await mount(h, { ...big(5000, 10), virtualize: true }, { layout });
			await expect(h.stage.locator('table.tbl')).toHaveAttribute('data-layout', layout);
			expect(await trCount(h)).toBeLessThan(120);
			expect(await call(h, 'goto', 'last')).toBe(true);
			await expect(h.stage.locator('tr.row[data-active="true"]').last()).toContainText('line 5000');
			await expect(h.stage.locator('table.tbl')).toHaveAttribute('aria-rowcount', '5500'); // 5000 lines (each changed pair on one row) and 500 hunk headers
			expect(await trCount(h)).toBeLessThan(120);
		}
	});

	test('folds work while virtual: expanding changes the row count and keeps the window', async ({ h }) => {
		await mount(h, { ...big(20000, 500), collapse: true, virtualize: true }, { collapse: true });
		const rows = +(await h.stage.locator('table.tbl').getAttribute('aria-rowcount'))!;
		expect(rows).toBeLessThan(20000); // most of the file is folded
		await h.stage.locator('tr.fold').first().getByRole('button', { name: /Expand/ }).click();
		await expect.poll(async () => +(await h.stage.locator('table.tbl').getAttribute('aria-rowcount'))!).toBeGreaterThan(rows + 100);
		await h.stage.getByLabel('Go to line').fill('19000');
		await h.page.keyboard.press('Enter'); // a line inside a fold: the fold opens
		await expect(h.stage.locator('tr.row[data-sel="true"]')).toContainText('line 19000');
	});

	test('annotations are variable-height rows; they are measured and scrolled to', async ({ h }) => {
		await mount(h, { ...big(10000, 10), virtualize: true, annotations: [{ line: 5000, text: 'a note' }, { line: 8000, text: 'tall note' }] }, { annotations: true });
		await call(h, 'goto', 5000, 'new');
		await expect(h.stage.locator('tr.note-row')).toHaveCount(1);
		const noteAt = +(await h.stage.locator('tr.note-row').getAttribute('aria-rowindex'))!;
		await expect(h.stage.locator(`tr[aria-rowindex="${noteAt - 1}"]`)).toContainText('line 5000');
		await expect(h.stage.locator('tr.note-row')).toContainText('a note');
		await expect(h.stage.getByRole('status').filter({ hasText: 'Line 5000' })).toBeVisible();
	});

	test('the line numbers stay pinned while long lines scroll sideways', async ({ h }) => {
		const long = 'x'.repeat(600);
		const o = Array.from({ length: 3000 }, (_, i) => `${i} ${long}`).join('\n') + '\n';
		await mount(h, { old: o, new: o.replace('1 x', '1 y'), virtualize: true });
		const first = h.stage.locator('tr.row .no').first();
		const left0 = (await first.boundingBox())!.x;
		await scroller(h).evaluate((el) => { el.scrollLeft = 400; });
		await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
		expect(await scroller(h).evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
		expect(Math.abs((await first.boundingBox())!.x - left0)).toBeLessThan(2);
		await h.stage.locator('tr.row').first().locator('.no').nth(1).scrollIntoViewIfNeeded();
		await expect(h.stage.locator('tr.row').first().locator('.code')).toHaveCSS('white-space', 'pre');
	});

	test('two completely different 50 000 line files (one replaced block) still mount quickly', async ({ h }) => {
		const o = Array.from({ length: 50000 }, (_, i) => `old ${i}`).join('\n') + '\n';
		const n = Array.from({ length: 50000 }, (_, i) => `new ${i}`).join('\n') + '\n';
		const t0 = Date.now();
		await mount(h, { old: o, new: n });
		await expect(h.stage.locator('tr.row').first()).toBeVisible();
		console.log(`50k replaced lines mounted in ${Date.now() - t0} ms`);
		if (timed) expect(Date.now() - t0).toBeLessThan(1500);
		await expect(h.stage.locator('table.tbl')).toHaveAttribute('aria-rowcount', '100001');
		await scrollTo(h, (await scroller(h).evaluate((el) => el.scrollHeight)) * 0.6);
		await expect(h.stage.locator('tr.row.add .chg').first()).toBeAttached(); // marks are worked out for the rows in view only
		expect(await trCount(h)).toBeLessThan(120);
	});

	test('maxLines is only a placeholder threshold; the default is high enough for 50 000 lines', async ({ h }) => {
		await mount(h, { ...big(50000), maxLines: 1000 });
		await expect(h.stage.getByText(/This diff is large/)).toBeVisible();
		await h.stage.getByRole('button', { name: 'Show anyway' }).click();
		await expect(h.stage.locator('tr.row').first()).toBeVisible();
	});

	test('find searches every line, not only the drawn ones, and jumps to the match', async ({ h }) => {
		await mount(h, big(30000, 100));
		const find = h.stage.getByRole('searchbox', { name: 'Find in diff' });
		await find.fill('line 24600 ch');
		await expect(h.stage.getByTestId('find-count')).toHaveText('1 match');
		await find.press('Enter');
		await expect(h.stage.locator('tr.row.hit')).toContainText('line 24600 changed');
		await expect(h.stage.getByRole('status').filter({ hasText: 'Match 1 of 1' })).toBeVisible();
		await find.fill('changed');
		await expect(h.stage.getByTestId('find-count')).toHaveText('300 matches');
		await find.press('Enter');
		await expect(h.stage.locator('tr.row.hit')).toContainText('line 100 changed');
		await find.press('Shift+Enter'); // wraps to the last match
		await expect(h.stage.locator('tr.row.hit')).toContainText('line 30000 changed');
		await find.press('Enter'); // and around again
		await expect(h.stage.locator('tr.row.hit')).toContainText('line 100 changed');
		await find.fill('nothing like this');
		await expect(h.stage.getByTestId('find-count')).toHaveText('0 matches');
		await find.press('Enter');
		await expect(h.stage.getByRole('status').filter({ hasText: 'No matches' })).toBeVisible();
		await find.press('Shift+Enter');
		await find.fill('');
		await expect(h.stage.getByTestId('find-count')).toHaveCount(0);
		await find.press('a'); // other keys do nothing special
		// shift+enter first, with no current match, starts from the last one
		await find.fill('changed');
		await find.press('Shift+Enter');
		await expect(h.stage.locator('tr.row.hit')).toContainText('line 30000 changed');
		// Find is not offered when the rows are not virtual, unless asked for
		await mount(h, { old: 'a\nb\n', new: 'a\nB\n' });
		await expect(h.stage.getByRole('searchbox')).toHaveCount(0);
		await mount(h, { old: 'a\nb\n', new: 'a\nB\n', find: true });
		await expect(h.stage.getByRole('searchbox')).toBeVisible();
	});

	test('the overview ruler maps the whole diff; clicking or dragging scrolls there', async ({ h }) => {
		await mount(h, { ...big(40000, 1000), annotations: [{ line: 20000, text: 'n' }] }, { annotations: true });
		const ov = h.stage.getByTestId('overview');
		await expect(ov).toBeVisible();
		await expect(ov).toHaveAttribute('aria-label', /Overview of 40 changes: 40 lines added, 40 removed, 1 annotations\. Click or drag/);
		await expect(ov.locator('.mk.add').first()).toBeAttached();
		await expect(ov.locator('.mk.del').first()).toBeAttached();
		await expect(ov.locator('.mk.note')).toHaveCount(1);
		const box = (await ov.boundingBox())!;
		const max = await scroller(h).evaluate((el) => el.scrollHeight - el.clientHeight);
		await h.page.mouse.click(box.x + 5, box.y + box.height * 0.5);
		const mid = await scroller(h).evaluate((el) => el.scrollTop);
		expect(Math.abs(mid / max - 0.5)).toBeLessThan(0.05);
		// the viewport indicator follows
		const thumb = ov.locator('.thumb');
		const tb = (await thumb.boundingBox())!;
		expect(Math.abs(tb.y + tb.height / 2 - (box.y + box.height * 0.5))).toBeLessThan(box.height * 0.05 + 8);
		// dragging
		await h.page.mouse.move(box.x + 5, box.y + box.height * 0.2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 5, box.y + box.height * 0.8, { steps: 5 });
		await h.page.mouse.up();
		const dragged = await scroller(h).evaluate((el) => el.scrollTop);
		expect(dragged / max).toBeGreaterThan(0.65);
		await h.page.mouse.move(box.x + 5, box.y + 5); // moving without a button does nothing
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBe(dragged);
		// a drag that is cancelled (the pointer was taken away) stops following the mouse
		await h.page.mouse.move(box.x + 5, box.y + box.height * 0.3);
		await h.page.mouse.down();
		await ov.evaluate((el) => el.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
		const before = await scroller(h).evaluate((el) => el.scrollTop);
		await h.page.mouse.move(box.x + 5, box.y + box.height * 0.9);
		expect(await scroller(h).evaluate((el) => el.scrollTop)).toBe(before);
		await h.page.mouse.up();
	});

	test('overview: automatic only when the diff is taller than its area; the option forces it either way', async ({ h }) => {
		await mount(h, { old: 'a\nb\n', new: 'a\nB\n' });
		await expect(h.stage.getByTestId('overview')).toHaveCount(0);
		await mount(h, { old: 'a\nb\n', new: 'a\nB\n', overview: true });
		await expect(h.stage.getByTestId('overview')).toHaveAttribute('aria-label', /1 change: 1 lines added, 1 removed\./);
		await mount(h, { ...big(5000, 100), overview: false });
		await expect(h.stage.getByTestId('overview')).toHaveCount(0);
		// a height limit makes a plain, non-virtual diff scroll, and the ruler appears by itself
		await mount(h, { old: big(300, 50).old, new: big(300, 50).new, height: 200, virtualize: false });
		await expect(scroller(h)).toHaveCSS('max-height', '200px');
		await expect(h.stage.getByTestId('overview')).toBeVisible();
		await scrollTo(h, 100);
		await mount(h, { old: big(300, 50).old, new: big(300, 50).new, height: '10rem', virtualize: false, collapse: true }, { collapse: true });
		await expect(scroller(h)).toHaveCSS('max-height', '160px');
	});
});
