import { test, expect, type Harness } from './fixtures';

// #235: VirtualList, and virtualization for List, OptionList (Select, Combobox, MultiSelect).

const vl = (h: Harness) => h.stage.locator('[data-testid="vl"]');
const rows = (h: Harness) => vl(h).locator('.tr-vrow');
const scrollTo = (h: Harness, y: number) => vl(h).evaluate((el, v) => { el.scrollTop = v; }, y);
const ns = (h: Harness) => rows(h).evaluateAll((els) => els.map((e) => Number((e as HTMLElement).dataset.vindex)));
/** The row's top relative to the scroller's top, in px. */
const rowTop = (h: Harness, n: number) => vl(h).evaluate((el, i) => {
	const r = el.querySelector(`[data-vindex="${i}"]`) as HTMLElement;
	return Math.round(r.getBoundingClientRect().top - el.getBoundingClientRect().top);
}, n);
const lib = (h: Harness, fn: string, ...a: unknown[]) => h.page.evaluate(([f, args]) => { const r = (window as any).__h.lib.virtualMod[f as string](...(args as unknown[])); return r instanceof Float64Array ? Array.from(r) : r; }, [fn, a] as const);

test.describe('virtual window math', () => {
	test('prefixOffsets, indexAt and visibleRange', async ({ h }) => {
		const off = await h.page.evaluate(() => Array.from((window as any).__h.lib.virtualMod.prefixOffsets(4, (i: number) => 10 + i)));
		expect(off).toEqual([0, 10, 21, 33, 46]);
		expect(await h.page.evaluate(() => Array.from((window as any).__h.lib.virtualMod.prefixOffsets(-1, () => 1)))).toEqual([0]);
		expect(await lib(h, 'indexAt', off, 0)).toBe(0);
		expect(await lib(h, 'indexAt', off, 21)).toBe(2);
		expect(await lib(h, 'indexAt', off, 25)).toBe(2);
		expect(await lib(h, 'indexAt', off, 9999)).toBe(3);
		expect(await lib(h, 'indexAt', off, -5)).toBe(0);
		expect(await lib(h, 'indexAt', [0], 5)).toBe(-1);
		expect(await lib(h, 'visibleRange', off, 12, 15, 0)).toEqual({ start: 1, end: 3 });
		expect(await lib(h, 'visibleRange', off, 12, 15, 1)).toEqual({ start: 0, end: 4 });
		expect(await lib(h, 'visibleRange', off, -10, -1, 0)).toEqual({ start: 0, end: 1 });
		expect(await lib(h, 'visibleRange', [0], 0, 100, 3)).toEqual({ start: 0, end: 0 });
	});
	test('scrollTopFor aligns, clamps and handles no rows', async ({ h }) => {
		const off = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
		expect(await lib(h, 'scrollTopFor', off, 5, 'start', 0, 30)).toBe(50);
		expect(await lib(h, 'scrollTopFor', off, 5, 'end', 0, 30)).toBe(30);
		expect(await lib(h, 'scrollTopFor', off, 5, 'center', 0, 30)).toBe(40);
		expect(await lib(h, 'scrollTopFor', off, 9, 'start', 0, 30)).toBe(70);
		expect(await lib(h, 'scrollTopFor', off, 0, 'end', 0, 30)).toBe(0);
		expect(await lib(h, 'scrollTopFor', off, 5, 'nearest', 50, 30)).toBe(50);
		expect(await lib(h, 'scrollTopFor', off, 1, 'nearest', 50, 30)).toBe(10);
		expect(await lib(h, 'scrollTopFor', off, 9, 'nearest', 0, 30)).toBe(70);
		expect(await lib(h, 'scrollTopFor', off, 99, 'start', 0, 30)).toBe(70);
		expect(await lib(h, 'scrollTopFor', off, -4, 'start', 20, 30)).toBe(0);
		expect(await lib(h, 'scrollTopFor', [0], 0, 'start', 0, 30)).toBe(0);
	});
	test('renderedIndices adds kept rows outside the window in document order', async ({ h }) => {
		expect(await lib(h, 'renderedIndices', 10, 13, 100, [])).toEqual([10, 11, 12]);
		expect(await lib(h, 'renderedIndices', 10, 13, 100, [2, 50, 11, undefined, 2, 500, -1])).toEqual([2, 10, 11, 12, 50]);
	});
});

test.describe('VirtualList', () => {
	test('renders only the rows in view, with a full-height spacer and the right ARIA', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32, overscan: 2 });
		const n = await rows(h).count();
		expect(n).toBeGreaterThan(5);
		expect(n).toBeLessThan(15);
		await expect(vl(h)).toHaveAttribute('role', 'list');
		await expect(vl(h)).toHaveAccessibleName('Rows');
		expect(await vl(h).locator('.spacer').evaluate((e) => e.getBoundingClientRect().height)).toBe(32000);
		const first = rows(h).first();
		await expect(first).toHaveAttribute('role', 'listitem');
		await expect(first).toHaveAttribute('aria-setsize', '1000');
		await expect(first).toHaveAttribute('aria-posinset', '1');
		await scrollTo(h, 15_000);
		await expect(rows(h).first()).toHaveAttribute('data-vindex', String(Math.floor(15000 / 32) - 2));
		const lastRow = await ns(h);
		expect(lastRow.at(-1)).toBeGreaterThan(15000 / 32);
		expect(await h.audit()).toEqual([]);
	});
	test('is focusable for the keyboard, which scrolls it', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32, buttons: false });
		await vl(h).focus();
		await expect(vl(h)).toBeFocused();
		await h.page.keyboard.press('PageDown');
		await expect.poll(() => vl(h).evaluate((e) => e.scrollTop)).toBeGreaterThan(100);
		await h.page.keyboard.press('End');
		await expect.poll(() => vl(h).evaluate((e) => e.scrollTop)).toBe(32000 - 240);
		await expect(rows(h).last()).toHaveAttribute('data-vindex', '999');
	});
	test('scrollToIndex aligns rows (fixed height)', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32 });
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 500, 'start'));
		await expect.poll(() => rowTop(h, 500)).toBe(0);
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 600, 'end'));
		await expect.poll(() => rowTop(h, 600)).toBe(240 - 32);
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 700, 'center'));
		await expect.poll(() => rowTop(h, 700)).toBe(104);
		// nearest leaves a row that is already visible where it is
		const before = await vl(h).evaluate((e) => e.scrollTop);
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 700));
		expect(await vl(h).evaluate((e) => e.scrollTop)).toBe(before);
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 5000));
		await expect.poll(() => rowTop(h, 999)).toBe(240 - 32);
	});
	test('scrollToIndex can move focus into the row', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32 });
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 400, 'start', true));
		await expect(vl(h).locator('[data-vindex="400"] button')).toBeFocused();
		await h.mount('VirtualList', { count: 1000, itemHeight: 32, buttons: false });
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 300, 'start', true));
		await expect(vl(h).locator('[data-vindex="300"]')).toBeFocused();
		// a call with no rows or after unmount does nothing
		await h.mount('VirtualList', { count: 0 });
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 3));
		await expect(rows(h)).toHaveCount(0);
	});
	test('a focused row stays mounted when scrolled out of the window, and is released after focus leaves', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32 });
		await vl(h).getByRole('button', { name: 'Act 2' }).focus();
		await scrollTo(h, 20_000);
		await expect(vl(h).locator('[data-vindex="2"] button')).toBeFocused();
		expect((await ns(h)).includes(2)).toBe(true);
		// keyboard: Tab moves on to the next button in the window, the pinned row first in document order
		await h.page.keyboard.press('Enter');
		expect((await h.events('act')).map((e) => e.args[0])).toEqual([2]);
		await vl(h).evaluate((e) => (document.activeElement as HTMLElement).blur());
		await expect.poll(async () => (await ns(h)).includes(2)).toBe(false);
	});
	test('the pinned row is rendered even when far from the window', async ({ h }) => {
		await h.mount('VirtualList', { count: 1000, itemHeight: 32, pinned: 700 });
		await expect(vl(h).locator('[data-vindex="700"]')).toHaveCount(1);
		await expect(vl(h).locator('[data-vindex="700"]')).toHaveAttribute('aria-posinset', '701');
	});
	test('variable heights are measured, the total follows, and scrollToIndex lands on the row', async ({ h }) => {
		await h.mount('VirtualList', { count: 500, variable: true, overscan: 3, buttons: false });
		const spacer = vl(h).locator('.spacer');
		await expect(vl(h)).toHaveAttribute('data-variable', 'true');
		// 500 rows at the 40px estimate would be 20000px: the measured heights (24 to 80) replace it
		await expect.poll(() => spacer.evaluate((e) => e.getBoundingClientRect().height)).not.toBe(20000);
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 300, 'start'));
		// the rows are the heights the harness gave them, and row 300 settles at the top once its neighbours are measured
		await expect(async () => {
			expect(await rowTop(h, 300)).toBe(0);
			const hs = await rows(h).evaluateAll((els) => els.map((e) => [Number((e as HTMLElement).dataset.vindex), Math.round(e.getBoundingClientRect().height)]));
			for (const [i, ht] of hs) expect(ht).toBe(24 + (i % 5) * 14);
		}).toPass({ timeout: 8000 });
		// a row that is hidden measures 0 and is ignored
		await vl(h).locator('[data-vindex="305"]').evaluate((e) => { e.style.display = 'none'; });
		await h.page.waitForTimeout(100);
		await vl(h).locator('[data-vindex="305"]').evaluate((e) => { e.style.display = ''; });
		// the user takes over: wheel scrolling through unmeasured rows keeps the content steady (rows above the view are measured as they appear)
		await h.page.waitForTimeout(500);
		const at = await vl(h).evaluate((e) => e.scrollTop);
		await vl(h).hover();
		for (let k = 0; k < 6; k++) await h.page.mouse.wheel(0, 400);
		await expect.poll(() => vl(h).evaluate((e) => e.scrollTop)).toBeGreaterThan(at + 1500);
		await h.page.mouse.wheel(0, -2000);
		// scrolling back up to the unmeasured area keeps working
		await h.page.evaluate(() => (window as any).__h.call('scrollTo', 100, 'center'));
		await expect.poll(async () => { const t = await rowTop(h, 100); return t > 60 && t < 180; }).toBe(true);
		expect(await h.audit()).toEqual([]);
	});
	test('rows keep their identity when keyed and the data reorders', async ({ h }) => {
		await h.mount('VirtualList', { count: 50, itemHeight: 32, keyed: true, buttons: false });
		await expect(rows(h).first()).toContainText('Row 0');
		await h.page.evaluate(() => (window as any).__h.call('reverse'));
		await expect(rows(h).first()).toContainText('Row 49');
		await expect(rows(h).first()).toHaveAttribute('data-vindex', '0');
	});
	test('roles: listbox rows are options, role none leaves the scroller unnamed by role', async ({ h }) => {
		await h.mount('VirtualList', { count: 100, role: 'listbox', buttons: false });
		await expect(vl(h)).toHaveAttribute('role', 'listbox');
		await expect(rows(h).first()).toHaveAttribute('role', 'option');
		expect(await h.audit()).toEqual([]);
		await h.mount('VirtualList', { count: 100, role: 'none', buttons: false });
		await expect(vl(h)).not.toHaveAttribute('role', /.+/);
		await expect(rows(h).first()).toHaveAttribute('role', 'presentation');
		await expect(rows(h).first()).not.toHaveAttribute('aria-setsize', /.+/);
	});
	test('maxHeight shrinks the box to its rows, then caps it; no height means 20rem', async ({ h }) => {
		await h.mount('VirtualList', { count: 3, itemHeight: 32, height: 'none', maxHeight: 200 });
		expect(await vl(h).evaluate((e) => e.getBoundingClientRect().height)).toBe(96);
		await h.mount('VirtualList', { count: 100, itemHeight: 32, height: 'none', maxHeight: '200px' });
		expect(await vl(h).evaluate((e) => e.getBoundingClientRect().height)).toBe(200);
		await h.mount('VirtualList', { count: 100, itemHeight: 32, height: 'none' });
		expect(await vl(h).evaluate((e) => e.getBoundingClientRect().height)).toBe(320);
		// a CSS length height (not px) renders the first screenful, then measures the real box
		await h.mount('VirtualList', { count: 100, itemHeight: 32, height: '10rem' });
		expect(await vl(h).evaluate((e) => e.getBoundingClientRect().height)).toBe(160);
	});
	test('a footer with InfiniteScroll loads more rows as the end is reached', async ({ h }) => {
		await h.mount('VirtualList', { count: 50, itemHeight: 32, infinite: true, buttons: false });
		await expect(rows(h).first()).toHaveAttribute('aria-setsize', '50');
		await vl(h).evaluate((e) => { e.scrollTop = e.scrollHeight; });
		await expect(rows(h).first()).toHaveAttribute('aria-setsize', '100', { timeout: 4000 });
		await vl(h).evaluate((e) => { e.scrollTop = e.scrollHeight; });
		await expect(rows(h).first()).toHaveAttribute('aria-setsize', '150', { timeout: 4000 });
		await vl(h).evaluate((e) => { e.scrollTop = e.scrollHeight; });
		await expect(vl(h).getByText('No more items').first()).toBeVisible();
	});
	test('looks right in the dark theme', async ({ h }) => {
		await h.theme('dark');
		await h.mount('VirtualList', { count: 100 });
		expect(await h.audit()).toEqual([]);
		const bg = await rows(h).first().locator('.r').evaluate((e) => getComputedStyle(e).backgroundColor);
		expect(bg).not.toBe('rgba(0, 0, 0, 0)');
	});
});

test.describe('List with items', () => {
	const li = (h: Harness) => h.stage.locator('[data-testid="li"]');
	test('a short list renders plain li elements, a long one windows', async ({ h }) => {
		await h.mount('ListItems', { count: 5 });
		await expect(h.stage.locator('ul > li')).toHaveCount(5);
		await expect(h.stage.locator('.tr-vlist')).toHaveCount(0);
		await h.mount('ListItems', { count: 500 });
		const n = await h.stage.locator('.tr-vrow').count();
		expect(n).toBeGreaterThan(5);
		expect(n).toBeLessThan(40);
		await expect(h.stage.locator('.tr-vlist')).toHaveAttribute('role', 'list');
		await expect(h.stage.locator('.tr-vrow').first()).toHaveAttribute('aria-setsize', '500');
		expect(await h.audit()).toEqual([]);
	});
	test('virtual forces windowing and false turns it off', async ({ h }) => {
		await h.mount('ListItems', { count: 5, virtual: true });
		await expect(h.stage.locator('.tr-vlist')).toHaveCount(1);
		await h.mount('ListItems', { count: 300, virtual: false });
		await expect(h.stage.locator('ul > li')).toHaveCount(300);
	});
	test('rows draw the list markers: disc, ordered numbering, drawn check', async ({ h }) => {
		await h.mount('ListItems', { count: 300, ordered: true });
		const row = h.stage.locator('.tr-vrow').nth(2);
		expect(await row.evaluate((e) => [getComputedStyle(e).display, getComputedStyle(e).listStyleType, e.getAttribute('style')])).toEqual(['list-item', 'decimal', expect.stringContaining('counter-set: list-item 3')]);
		await h.mount('ListItems', { count: 300, marker: 'check' });
		expect(await h.stage.locator('.tr-vrow').first().evaluate((e) => getComputedStyle(e, '::before').content)).toBe('""');
		await h.mount('ListItems', { count: 300, marker: 'none' });
		expect(await h.stage.locator('.tr-vlist').evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('0px');
		await h.mount('ListItems', { count: 300, marker: 'disc' });
		expect(await h.stage.locator('.tr-vlist').evaluate((e) => getComputedStyle(e).paddingLeft)).toBe('20px');
	});
	test('variable row heights and an explicit height', async ({ h }) => {
		await h.mount('ListItems', { count: 300, variable: true, height: 200 });
		expect(await h.stage.locator('.tr-vlist').evaluate((e) => e.getBoundingClientRect().height)).toBe(200);
		await expect(h.stage.locator('.tr-vrow').first()).toContainText('Item 0');
		await h.mount('ListItems', { count: 300 });
		expect(await h.stage.locator('.tr-vlist').evaluate((e) => e.getBoundingClientRect().height)).toBe(384);
		await expect(li(h)).toHaveAccessibleName('Items');
	});
});

const options = (h: Harness) => h.page.locator('[role="listbox"] [role="option"]');
const active = (h: Harness, input: string) => h.page.evaluate((sel) => {
	const id = document.querySelector(sel)!.getAttribute('aria-activedescendant')!;
	const el = document.getElementById(id);
	return el ? { id, label: el.textContent!.trim(), active: el.getAttribute('data-active') } : null;
}, input);

test.describe('large Select', () => {
	test('opens as a virtual listbox with posinset and setsize, and keyboard reaches the end', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'select', count: 500 });
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		const list = h.page.locator('[role="listbox"]');
		await expect(list).toBeVisible();
		await expect(list).toHaveAttribute('class', /tr-vlist/);
		expect(await options(h).count()).toBeLessThan(25);
		const first = options(h).first();
		await expect(first).toHaveAttribute('aria-setsize', '500');
		await expect(first).toHaveAttribute('aria-posinset', '1');
		await expect(list).toHaveAccessibleName('Big');
		const filter = 'input[aria-label="Filter options"]';
		expect(await active(h, filter)).toMatchObject({ label: 'Option 0' });
		await h.page.keyboard.press('End');
		await expect.poll(() => active(h, filter)).toMatchObject({ label: 'Option 499', active: 'true' });
		await h.page.keyboard.press('ArrowUp');
		await expect.poll(() => active(h, filter)).toMatchObject({ label: 'Option 498' });
		await h.page.keyboard.press('Home');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowDown'); // Option 3 is disabled and is skipped
		await expect.poll(() => active(h, filter)).toMatchObject({ label: 'Option 4' });
		expect(await h.audit()).toEqual([]);
		await h.page.keyboard.press('End');
		await h.page.keyboard.press('Enter');
		expect(await h.val('value')).toBe('o499');
		await expect(h.page.getByRole('combobox', { name: 'Big' })).toContainText('Option 499');
	});
	test('picks an option with the pointer, shows described rows, and filters back to a plain list', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'select', count: 500, described: true });
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		await expect(options(h).first()).toContainText('About 0');
		await h.page.getByRole('option', { name: 'Option 5', exact: true }).hover();
		await h.page.getByRole('option', { name: 'Option 5', exact: true }).click();
		expect(await h.val('value')).toBe('o5');
		// reopening starts at the selected row
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		await expect(h.page.locator('[role="option"][aria-selected="true"]')).toContainText('Option 5');
		await h.page.getByLabel('Filter options').fill('Option 49');
		await expect(h.page.locator('[role="listbox"]')).not.toHaveAttribute('class', /tr-vlist/);
		await expect(options(h)).toHaveCount(11);
	});
	test('a grouped list and virtualizeAbove=Infinity render every option', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'select', count: 300, grouped: true });
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		await expect(options(h)).toHaveCount(300);
		await expect(h.page.locator('[role="group"]')).toHaveCount(2);
		await h.mount('LargeChoice', { kind: 'select', count: 300, virtualizeAbove: Infinity });
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		await expect(options(h)).toHaveCount(300);
	});
	test('a small list is unchanged', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'select', count: 30 });
		await h.page.getByRole('combobox', { name: 'Big' }).click();
		await expect(options(h)).toHaveCount(30);
		await expect(options(h).first()).not.toHaveAttribute('aria-setsize', /.+/);
	});
});

test.describe('large Combobox and MultiSelect', () => {
	test('Combobox: windowed, the active option is always in the DOM, Enter chooses it', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'combobox', count: 500 });
		const box = h.page.getByRole('combobox', { name: 'Big' });
		await box.click();
		await expect(options(h).first()).toHaveAttribute('aria-setsize', '500');
		expect(await options(h).count()).toBeLessThan(25);
		for (let i = 0; i < 40; i++) await h.page.keyboard.press('ArrowDown');
		await expect.poll(() => active(h, '[role="combobox"]')).toMatchObject({ label: 'Option 40', active: 'true' });
		await h.page.keyboard.press('ArrowUp');
		await expect.poll(() => active(h, '[role="combobox"]')).toMatchObject({ label: 'Option 39' });
		await h.page.keyboard.press('Enter');
		expect(await h.val('value')).toBe('o39');
		await expect(box).toHaveValue('Option 39');
		expect(await h.audit()).toEqual([]);
	});
	test('Combobox: typing filters to a short list that is not windowed', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'combobox', count: 500 });
		const box = h.page.getByRole('combobox', { name: 'Big' });
		await box.fill('Option 49');
		await expect(options(h)).toHaveCount(11);
		await expect(h.page.locator('[role="listbox"]')).not.toHaveAttribute('class', /tr-vlist/);
	});
	test('MultiSelect: windowed, picks several options', async ({ h }) => {
		await h.mount('LargeChoice', { kind: 'multiselect', count: 500, described: true });
		const box = h.page.getByRole('combobox', { name: 'Big' });
		await box.click();
		await expect(options(h).first()).toHaveAttribute('aria-setsize', '500');
		await h.page.getByRole('option', { name: 'Option 1', exact: true }).click();
		for (let i = 0; i < 12; i++) await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('Enter');
		const v = await h.val('value');
		expect(v).toHaveLength(2);
		expect(v[0]).toBe('o1');
		await expect(h.page.locator('[role="option"][aria-selected="true"]').first()).toBeVisible();
	});
});
