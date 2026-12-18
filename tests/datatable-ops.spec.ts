import { test, expect } from './fixtures';
import { wanted, tableMetrics } from './helpers';

// ───────────────────────────── DataTable: typed cells, row events, export, streaming
if (wanted('DataTable') || wanted('DataTableOps'))
	test.describe('DataTable ops', () => {
		// ── #30 header extras + typed cells
		test('typed columns: alignment, tabular figures, dates without T00:00:00, ISO title', async ({ h }) => {
			await h.mount('DataTableOps', { count: 12, pagination: false, selectable: false });
			const T = h.stage;
			const row = T.locator('tbody tr[data-index="0"]');
			const due = row.locator('td[data-type="date"]');
			await expect(due).toHaveText('Mar 1, 2024');
			await expect(due.locator('.cell')).toHaveAttribute('title', '2024-03-01');
			await expect(row.locator('td[data-type="datetime"] .cell')).toHaveAttribute('title', '2024-03-05T14:30:00.000Z');
			await expect(row.locator('td[data-type="number"]').nth(1)).toHaveText('1,234.5');
			await expect(T.locator('tbody tr[data-index="3"] td[data-type="number"]').nth(1)).toHaveText(''); // null shows nothing
			await expect(row.locator('td[data-type="boolean"]')).toHaveText('true');
			await expect(row.locator('td[data-type="json"]')).toHaveText('{"n":0}');
			await expect(row.locator('td').nth(7)).toHaveText('0x1'); // Column.format
			expect(await T.locator('tbody').innerText()).not.toContain('T00:00');
			const css = await row.locator('td[data-type="number"]').first().evaluate((el) => ({ a: getComputedStyle(el).textAlign, n: getComputedStyle(el).fontVariantNumeric }));
			expect(css.a).toMatch(/end|right/);
			expect(css.n).toContain('tabular-nums');
			await expect(T.getByRole('columnheader', { name: /^# /, exact: false }).first()).toHaveAttribute('data-align', 'end');
			await expect(T.getByTestId('hx-Due')).toHaveText('date');
		});

		test('header extras keep the virtual window exact', async ({ h }) => {
			await h.mount('DataTableOps', { count: 300, virtual: true, selectable: false });
			const T = h.stage;
			const wrap = T.locator('.tr-table-wrap');
			const m = await tableMetrics(T); // measured: a theme or density sets its own row and header heights (classic 32 / 28px)
			const fixedHead = parseFloat(await T.locator('thead th').first().evaluate((el) => { const p = document.createElement('div'); p.style.height = 'var(--tr-row-h-head, 28px)'; el.appendChild(p); const v = getComputedStyle(p).height; p.remove(); return v; }));
			expect(m.head).toBeGreaterThan(fixedHead); // taller than the fixed header: the extras are measured, not clipped
			await wrap.evaluate((el, y) => (el.scrollTop = y), 100 * m.row);
			const rows = T.locator('tbody tr[data-index]');
			await expect.poll(async () => Number(await rows.first().getAttribute('data-index'))).toBeGreaterThan(80);
			// the row at the top edge of the viewport is the one the scroll offset predicts
			const probe = await wrap.evaluate((el) => {
				const top = el.getBoundingClientRect().top + (el.querySelector('thead')!.getBoundingClientRect().height);
				const r = [...el.querySelectorAll<HTMLElement>('tbody tr[data-index]')].find((x) => x.getBoundingClientRect().bottom > top + 1)!;
				return { i: Number(r.dataset.index), st: el.scrollTop };
			});
			expect(Math.abs(probe.i - Math.floor(probe.st / m.row))).toBeLessThanOrEqual(1);
		});

		test('density token reaches the table', async ({ h }) => {
			await h.stage.evaluate((el) => el.style.setProperty('--tr-row-h', '48px'));
			await h.mount('DataTableOps', { count: 100, virtual: true, selectable: false });
			const row = h.stage.locator('tbody tr[data-index="1"]');
			await expect.poll(async () => Math.round((await row.boundingBox())!.height)).toBe(48);
			await h.stage.locator('.tr-table-wrap').evaluate((el) => (el.scrollTop = 960)); // 20 rows * 48
			await expect.poll(async () => Number(await h.stage.locator('tbody tr[data-index]').first().getAttribute('data-index'))).toBeGreaterThan(8);
		});

		test('serializers: display + export formatting', async ({ h }) => {
			const cols = [{ key: 'd', header: 'D', type: 'date' }, { key: 'n', header: 'N', type: 'number' }, { key: 't', header: 'T', type: 'datetime' }];
			const date = (v: unknown, type = 'date') => h.lib('tableExport.displayValue', { d: v }, { key: 'd', header: 'D', type }, 'en-US');
			expect(await date('2024-03-01T00:00:00')).toBe('Mar 1, 2024');
			expect(await date('2024-03-01T00:00:00.000Z')).toBe('Mar 1, 2024');
			expect(await date('2024-03-01')).toBe('Mar 1, 2024');
			expect(await date('nonsense')).toBe('nonsense');
			expect(await h.lib('tableExport.isoValue', '2024-03-01T00:00:00', 'date')).toBe('2024-03-01');
			expect(await h.lib('tableExport.displayValue', { n: 1234567.891 }, { key: 'n', header: 'N', type: 'number' }, 'de-DE')).toBe('1.234.567,891');
			expect(await h.lib('tableExport.displayValue', { n: 5 }, { key: 'n', header: 'N', type: 'number' }, 'en-US')).toBe('5');
			const rows = [{ d: '2024-03-01T00:00:00', n: 1234.5, t: '2024-03-05T14:30:00Z' }, { d: null, n: 'say "hi", ok\nbye', t: null }];
			expect(await h.lib('tableExport.toCsv', rows, cols)).toBe('D,N,T\r\n2024-03-01,1234.5,2024-03-05T14:30:00.000Z\r\n,"say ""hi"", ok\nbye",');
			expect(await h.lib('tableExport.toTsv', rows, cols)).toBe('D\tN\tT\n2024-03-01\t1234.5\t2024-03-05T14:30:00.000Z\n\t"say ""hi"", ok\nbye"\t');
			expect(await h.lib('tableExport.toTsv', rows.slice(0, 1), cols, { header: false })).toBe('2024-03-01\t1234.5\t2024-03-05T14:30:00.000Z');
			expect(JSON.parse(await h.lib('tableExport.toJson', rows, cols))).toEqual([{ d: '2024-03-01', n: 1234.5, t: '2024-03-05T14:30:00.000Z' }, { d: null, n: 'say "hi", ok\nbye', t: null }]);
			expect(await h.lib('tableExport.toCsv', [], cols)).toBe('D,N,T');
		});

		// ── #27 activation, focus event, row menu
		test('Enter and double-click activate; Space only selects; focus event ignores inner controls', async ({ h }) => {
			await h.mount('DataTableOps', { count: 12, pagination: false, selectable: true, menu: false });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await rows.nth(2).focus();
			expect((await h.events('focusrow')).at(-1)?.args).toEqual([3]);
			await h.page.keyboard.press('Space');
			await expect(rows.nth(2)).toHaveAttribute('data-active', 'true');
			expect(await h.events('activate')).toHaveLength(0);
			await h.page.keyboard.press('Enter');
			expect((await h.events('activate')).map((e) => e.args)).toEqual([[3]]);
			await h.page.keyboard.press('ArrowDown');
			expect((await h.events('focusrow')).at(-1)?.args).toEqual([4]);
			await rows.nth(5).locator('td').nth(2).dblclick();
			expect((await h.events('activate')).at(-1)?.args).toEqual([6]);
			// focusing a checkbox inside a row is not "focusing the row"
			const n = (await h.events('focusrow')).length;
			await rows.nth(7).locator('input[type="checkbox"]').focus();
			expect(await h.events('focusrow')).toHaveLength(n);
			const before = (await h.events('activate')).length;
			await rows.nth(7).locator('input[type="checkbox"]').dblclick();
			expect(await h.events('activate')).toHaveLength(before); // double-clicking a control is not an activation
		});

		for (const virtual of [false, true])
			test(`row menu: right-click and Shift+F10 (${virtual ? 'virtual' : 'paged'})`, async ({ h }) => {
				await h.mount('DataTableOps', { count: 40, pagination: !virtual, virtual, selectable: false });
				const T = h.stage;
				const rows = T.locator('tbody tr[data-index]');
				await rows.nth(1).click({ button: 'right', position: { x: 40, y: 8 } });
				const menu = h.page.getByRole('menu', { name: 'Row actions' });
				await expect(menu).toBeVisible();
				expect(await menu.evaluate((el) => !el.closest('.tr-table-wrap'))).toBe(true);
				await menu.getByRole('menuitem', { name: 'Open 2' }).click();
				expect((await h.events('menu')).at(-1)?.args).toEqual(['open', 2]);
				await expect(menu).toHaveCount(0);
				// keyboard only
				await rows.nth(3).focus();
				await h.page.keyboard.press('Shift+F10');
				await expect(menu).toBeVisible();
				await expect(menu.getByRole('menuitem').first()).toBeFocused();
				await h.page.keyboard.press('ArrowDown');
				await h.page.keyboard.press('Enter');
				expect((await h.events('menu')).at(-1)?.args).toEqual(['delete', 4]);
				await expect(rows.nth(3)).toBeFocused();
				await h.page.keyboard.press('ContextMenu');
				await expect(menu).toBeVisible();
				await h.page.keyboard.press('Escape');
				await expect(menu).toHaveCount(0);
				await expect(rows.nth(3)).toBeFocused();
			});

		test('without rowMenu the browser menu is left alone', async ({ h }) => {
			await h.mount('DataTableOps', { count: 5, pagination: false, menu: false });
			const prevented = await h.stage.locator('tbody tr[data-index="0"]').evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
			expect(prevented).toBe(false);
		});

		// ── #28 copy + export
		/**
		 * What the page last put on the clipboard. Chromium can grant clipboard-read and read it back; Firefox and WebKit have no such permission,
		 * so there the page's own writes are recorded (and still go through), and put back after the test.
		 */
		const clipboard = async (h: any, browserName: string) => {
			if (browserName === 'chromium') {
				await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
				return () => h.page.evaluate(() => navigator.clipboard.readText());
			}
			await h.page.evaluate(() => {
				const c = navigator.clipboard, w = window as any, write = c.writeText;
				w.__clipText = '';
				w.__clipRestore = () => { c.writeText = write; delete w.__clipText; delete w.__clipRestore; };
				c.writeText = (t: string) => { w.__clipText = t; return write.call(c, t); };
			});
			return () => h.page.evaluate(() => (window as any).__clipText as string);
		};
		test.afterEach(async ({ h }) => { await h.page.evaluate(() => (window as any).__clipRestore?.()); });

		test('Ctrl+C copies the focused row (or the checked rows) as TSV and confirms with a toast', async ({ h, browserName }) => {
			const clip = await clipboard(h, browserName);
			await h.mount('DataTableOps', { count: 12, pagination: false, selectable: true });
			const T = h.stage;
			const rows = T.locator('tbody tr[data-index]');
			await rows.nth(0).focus();
			await h.page.keyboard.press('Control+c');
			await expect(h.page.locator('.toast').getByText('Copied 1 row as TSV')).toBeVisible();
			expect(await clip()).toBe('1\trow-1\t2024-03-01\t2024-03-05T14:30:00.000Z\t1234.5\ttrue\t"{""n"":0}"\t0x1');
			// quoted fields survive the round trip
			await rows.nth(1).focus();
			await h.page.keyboard.press('Control+c');
			await expect.poll(clip).toContain('"say ""hi"", ok"');
			// checked rows win over the focused row
			await rows.nth(0).locator('input[type="checkbox"]').click();
			await rows.nth(2).locator('input[type="checkbox"]').click();
			await rows.nth(4).focus();
			await h.page.keyboard.press('Control+c');
			await expect(h.page.locator('.toast').getByText('Copied 2 rows as TSV')).toBeVisible();
			expect((await clip()).split('\n')).toHaveLength(3); // 2 rows; the second name holds a quoted newline
		});

		test('toolbar Copy / Export menu and exportRows()', async ({ h, browserName }) => {
			const clip = await clipboard(h, browserName);
			await h.mount('DataTableOps', { count: 6, pagination: false, selectable: true });
			const T = h.stage;
			await T.getByRole('button', { name: 'Copy / Export' }).click();
			await h.page.getByRole('menuitem', { name: 'Copy as CSV' }).click();
			await expect(h.page.locator('.toast').getByText('Copied 6 rows as CSV')).toBeVisible();
			const csv = await clip();
			expect(csv.startsWith('#,Name,Due,Seen,Score,OK,Meta,Hex\r\n1,row-1,2024-03-01,')).toBe(true);
			expect(csv).toContain('"say ""hi"", ok"');
			expect(csv).toContain('"two\nlines"');
			await T.getByRole('button', { name: 'Export all CSV' }).click();
			await expect(T.getByTestId('out')).toContainText('#,Name,Due');
			await T.locator('tbody tr[data-index="1"]').click({ position: { x: 120, y: 8 } });
			await T.getByRole('button', { name: 'Export auto JSON' }).click();
			const json = JSON.parse(await T.getByTestId('out').innerText());
			expect(json).toHaveLength(1);
			expect(json[0]).toMatchObject({ id: 2, name: 'say "hi", ok', due: '2024-03-02', ok: false });
		});

		test('exporting 10k rows stays fast', async ({ h }) => {
			const ms = await h.page.evaluate(async () => {
				const m = (window as any).__h.lib.tableExport;
				const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i, name: `n,${i}`, d: '2024-01-01T00:00:00', v: i / 3 }));
				const cols = [{ key: 'id', header: 'id' }, { key: 'name', header: 'name' }, { key: 'd', header: 'd', type: 'date' }, { key: 'v', header: 'v', type: 'number' }];
				const t = performance.now();
				const out = m.toCsv(rows, cols);
				return { ms: performance.now() - t, lines: out.split('\r\n').length };
			});
			expect(ms.lines).toBe(10001);
			expect(ms.ms).toBeLessThan(1500);
		});

		// ── #29 stale / status / cancel / append
		test('stale dims but keeps rows; status shows in paged and scroll modes; Cancel while loading', async ({ h }) => {
			for (const pagination of [true, false]) {
				await h.mount('DataTableOps', { count: 12, pagination, selectable: false });
				const T = h.stage;
				await expect(T.getByTestId('status')).toContainText('12 rows');
				const table = T.locator('table');
				await expect(table).not.toHaveAttribute('aria-busy', /.+/);
				await T.getByRole('button', { name: 'Toggle stale' }).click();
				await expect(table).toHaveAttribute('aria-busy', 'true');
				await expect(T.locator('tbody tr[data-index]').first()).toBeVisible();
				expect(Number(await T.locator('tbody tr[data-index]').first().evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(1);
				await T.getByRole('button', { name: 'Toggle loading' }).click();
				await expect(T.getByTestId('status')).toContainText('streaming');
				await T.getByRole('button', { name: 'Cancel' }).click();
				expect(await h.events('cancel')).toHaveLength(1);
			}
		});

		for (const virtual of [true, false])
			test(`appending rows keeps scroll, focus and selection (${virtual ? 'virtual' : 'continuous'})`, async ({ h }) => {
				await h.mount('DataTableOps', { count: 200, pagination: false, virtual, selectable: false });
				const T = h.stage;
				const wrap = T.locator('.tr-table-wrap');
				const m = await tableMetrics(T);
				await wrap.evaluate((el, y) => (el.scrollTop = y), (1500 / 32) * m.row); // classic: 1500px, ~46 rows down
				const rows = T.locator('tbody tr[data-index]');
				if (virtual) await expect.poll(async () => Number(await rows.first().getAttribute('data-index'))).toBeGreaterThan(30);
				const pick = rows.nth(virtual ? 8 : 50);
				const idx = Number(await pick.getAttribute('data-index'));
				await pick.focus();
				await h.page.keyboard.press('Space');
				await pick.evaluate((el) => el.setAttribute('data-probe', '1')); // the very same DOM row must survive the appends
				const top = await wrap.evaluate((el) => el.scrollTop);
				for (let i = 0; i < 3; i++) await T.getByRole('button', { name: 'Append 50' }).click(); // 3 batches
				await expect(T.getByTestId('count')).toHaveText('350');
				expect(await wrap.evaluate((el) => el.scrollTop)).toBe(top);
				const kept = T.locator('tr[data-probe]');
				await expect(kept).toHaveCount(1); // not re-created
				await expect(kept).toHaveAttribute('data-index', String(idx));
				await expect(kept).toHaveAttribute('data-active', 'true');
				await expect(T.getByTestId('status')).toContainText('350 rows');
			});
	});
