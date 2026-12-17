import { test, expect, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';
import { knownAxe } from './axe-known';
import { wanted, tableMetrics } from './helpers';

// DataTable grouping (groupBy header / span) and detail rows (#225). 12 rows, sites Oslo/Rome/Kyiv interleaved.

const names = (h: Harness) => h.stage.locator('tbody tr:not(.group):not(.detail) td[data-ci="1"]').allInnerTexts().then((a) => a.map((t) => t.trim()));
const heads = (h: Harness) => h.stage.locator('tbody tr.group').allInnerTexts();

if (wanted('DataTableGroup'))
	test.describe('DataTable grouping and detail rows (#225)', () => {
		test('header mode gathers groups in order of first appearance, after sorting and filtering', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header' });
			expect((await heads(h)).map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(['Oslo 4', 'Rome 4', 'Kyiv 4']);
			expect(await names(h)).toEqual(['item-00', 'item-03', 'item-06', 'item-09', 'item-01', 'item-04', 'item-07', 'item-10', 'item-02', 'item-05', 'item-08', 'item-11']);
			await h.stage.getByRole('button', { name: 'Name' }).click(); // asc: same first appearance
			await h.stage.getByRole('button', { name: 'Name' }).click(); // desc: Kyiv (item-11) now first
			expect((await heads(h)).map((t) => t.replace(/\s+/g, ' ').trim())).toEqual(['Kyiv 4', 'Rome 4', 'Oslo 4']);
			expect((await names(h)).slice(0, 4)).toEqual(['item-11', 'item-08', 'item-05', 'item-02']);
			await h.stage.getByLabel('Filter Name').fill('item-0');
			await expect(h.stage.locator('tbody tr.group')).toHaveCount(3);
			await expect(h.stage.locator('tbody tr.group').first()).toHaveText(/Oslo\s*4/); // desc: item-09 (Oslo) leads; item-00..09 remain
			await expect(h.stage.locator('tbody tr.group').last()).toHaveText(/Rome\s*3/); // order Oslo, Kyiv, Rome (item-09, 08, 07)
			await h.stage.getByLabel('Filter Name').fill('item-1');
			await expect(h.stage.locator('tbody tr.group')).toHaveCount(2); // item-10 (Rome), item-11 (Kyiv)
		});

		test('a group header collapses and expands by click and keyboard; rows are in the grid', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header' });
			const T = h.stage;
			const oslo = T.locator('tbody tr.group').first();
			await expect(oslo).toHaveAttribute('aria-expanded', 'true');
			await expect(oslo.locator('td')).toHaveAttribute('colspan', '4'); // checkbox + 3 columns: full width
			await oslo.click();
			await expect(oslo).toHaveAttribute('aria-expanded', 'false');
			await expect(T.locator('tbody tr[data-index]')).toHaveCount(3 + 8); // 3 headers + 8 rows
			await oslo.focus();
			await h.page.keyboard.press('Enter');
			await expect(oslo).toHaveAttribute('aria-expanded', 'true');
			await h.page.keyboard.press('ArrowLeft');
			await expect(oslo).toHaveAttribute('aria-expanded', 'false');
			await h.page.keyboard.press('ArrowRight');
			await expect(oslo).toHaveAttribute('aria-expanded', 'true');
			await h.page.keyboard.press('Space');
			await expect(oslo).toHaveAttribute('aria-expanded', 'false');
			await h.page.keyboard.press('ArrowDown'); // next header
			await expect(T.locator('tbody tr.group').nth(1)).toBeFocused();
			await h.page.keyboard.press('ArrowDown'); // first Rome row
			await expect(T.locator('tbody tr[data-index="2"]')).toBeFocused();
			await h.page.keyboard.press('ArrowUp');
			await h.page.keyboard.press('ArrowUp');
			await expect(oslo).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(T.locator('tbody tr[data-index]').last()).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(oslo).toBeFocused();
		});

		test('select-all, copy and export see plain rows, also from collapsed groups; headers are never exported', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header', custom: true });
			const T = h.stage;
			await expect(T.getByTestId('gh').first()).toHaveText('OSLO: 4'); // group snippet
			await T.locator('tbody tr.group').first().click(); // collapse Oslo
			await T.locator('thead').getByRole('checkbox').check();
			await expect(T.locator('.sel')).toHaveText('8 selected'); // only visible rows
			await T.getByRole('button', { name: 'Export all CSV' }).click();
			const csv = (await T.getByTestId('out').innerText()).trim().split('\n');
			expect(csv).toHaveLength(13); // header + 12 flat rows, collapsed ones included, no group lines
			expect(csv.join('\n')).not.toContain('OSLO');
			expect(csv[1]).toContain('Oslo');
			await T.getByRole('button', { name: 'Export auto JSON' }).click();
			expect(JSON.parse(await T.getByTestId('out').innerText())).toHaveLength(8); // the checked rows
		});

		test('a function groupBy works; axe finds nothing in header, span and detail layouts', async ({ h }) => {
			for (const combo of [{ mode: 'header', byFn: true, detail: 'always' }, { mode: 'span', detail: 'none' }, { mode: 'header', detail: 'expand', virtual: true }] as const) {
				await h.mount('DataTableGroup', combo);
				await expect(h.stage.locator('tbody tr').first()).toBeVisible();
				await expectNoAxeViolations(h, { allow: knownAxe.DataTableGroup.map((k) => k.rule) }); // what is left is tracked in axe-known.ts
			}
		});

		test('rows that open and close make it a treegrid with levels; a table without them stays a grid (#397)', async ({ h }) => {
			const T = h.stage;
			/** role of the table, and kind:level:expanded of the rows up to `n` */
			const read = (n: number) => T.locator('table').evaluate((t, n) => ({
				role: t.getAttribute('role'),
				rows: [...t.querySelectorAll('tbody tr[data-index]')].slice(0, n).map((r) => `${r.classList.contains('group') ? 'group' : r.classList.contains('detail') ? 'detail' : 'row'}:${r.getAttribute('aria-level')}:${r.getAttribute('aria-expanded')}`)
			}), n);
			await h.mount('DataTableGroup', { mode: 'header', detail: 'expand' });
			await T.getByRole('button', { name: 'Show details' }).first().click();
			expect(await read(4)).toEqual({ role: 'treegrid', rows: ['group:1:true', 'row:2:true', 'detail:3:null', 'row:2:false'] });
			await h.mount('DataTableGroup', { mode: 'header', detail: 'always' });
			expect(await read(3)).toEqual({ role: 'treegrid', rows: ['group:1:true', 'row:2:null', 'detail:3:null'] });
			await h.mount('DataTableGroup', { mode: 'span', detail: 'expand' });
			await T.getByRole('button', { name: 'Show details' }).first().click();
			expect(await read(3)).toEqual({ role: 'treegrid', rows: ['row:1:true', 'detail:2:null', 'row:1:false'] });
			// nothing opens or closes: a plain grid, without levels
			for (const detail of ['none', 'always'] as const) {
				await h.mount('DataTableGroup', { mode: 'span', detail });
				expect(await read(2)).toEqual({ role: 'grid', rows: detail === 'none' ? ['row:null:null', 'row:null:null'] : ['row:null:null', 'detail:null:null'] });
			}
		});

		test('span mode shows the group value on the first row only, with hidden text for the rest', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'span' });
			const T = h.stage;
			await expect(T.locator('tbody tr.group')).toHaveCount(0);
			const cells = T.locator('tbody tr td[data-ci="0"]');
			await expect(cells).toHaveCount(12);
			await expect(cells.nth(0).locator('> .cell > .tr-visually-hidden')).toHaveCount(0);
			await expect(cells.nth(0)).toHaveText('Oslo');
			await expect(cells.nth(1).locator('.tr-visually-hidden')).toHaveText('Oslo'); // present for assistive tech, not visible
			await expect(cells.nth(4)).toHaveText('Rome');
			const border = (i: number) => cells.nth(i).evaluate((el) => getComputedStyle(el).borderBottomColor);
			expect(await border(0)).toBe('rgba(0, 0, 0, 0)'); // inside the group: no separator
			expect(await border(3)).not.toBe('rgba(0, 0, 0, 0)'); // last row of the group keeps it
		});

		test('detail rows: always on, one per record, in the grid, keyboard reachable', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header', detail: 'always', count: 6 });
			const T = h.stage;
			await expect(T.locator('tbody tr.detail')).toHaveCount(6);
			await expect(T.getByTestId('detail').first()).toHaveText('notes for item-00');
			await expect(T.locator('tbody tr.detail').first().locator('td')).toHaveAttribute('colspan', '4');
			await T.locator('tbody tr[data-index="1"]').focus(); // first record (index 0 is the group header)
			await h.page.keyboard.press('ArrowDown');
			await expect(T.locator('tbody tr.detail').first()).toBeFocused();
			await h.page.keyboard.press('ArrowDown');
			await expect(T.locator('tbody tr[data-index="3"]')).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(T.locator('tbody tr.detail').last()).toBeFocused();
			// checking a record never selects a detail row
			await T.locator('tbody tr[data-index="1"] input[type=checkbox]').check();
			await expect(T.locator('.sel')).toHaveText('1 selected');
		});

		test('detail rows by expand: a toggle and ArrowRight / ArrowLeft', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'span', detail: 'expand', count: 6 });
			const T = h.stage;
			await expect(T.locator('tbody tr.detail')).toHaveCount(0);
			const first = T.locator('tbody tr[data-index="0"]');
			await first.getByRole('button', { name: 'Show details' }).click();
			await expect(T.locator('tbody tr.detail')).toHaveCount(1);
			await expect(first).toHaveAttribute('aria-expanded', 'true');
			await first.focus();
			await h.page.keyboard.press('ArrowLeft');
			await expect(T.locator('tbody tr.detail')).toHaveCount(0);
			await h.page.keyboard.press('ArrowRight');
			await expect(T.locator('tbody tr.detail')).toHaveCount(1);
			await expect(first.getByRole('button', { name: 'Hide details' })).toBeVisible();
		});

		test('virtual: groups and detail rows keep the window exact and aria-rowcount counts every row', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header', detail: 'always', virtual: true, count: 300 });
			const T = h.stage;
			await expect(T.locator('table')).toHaveAttribute('aria-rowcount', String(300 + 300 + 3 + 1)); // rows + details + headers + thead
			const wrap = T.locator('.tr-table-wrap');
			const m = await tableMetrics(T); // measured: a theme or density sets its own row height (classic 32px)
			const hs = await T.locator('tbody tr.detail').first().evaluate((el) => el.getBoundingClientRect().height);
			expect(hs).toBeLessThanOrEqual(m.row + 1); // one row tall
			await wrap.evaluate((el, y) => (el.scrollTop = y), (5000 / 32) * m.row); // classic: 5000px
			const rows = T.locator('tbody tr[data-index]');
			await expect.poll(async () => Number(await rows.first().getAttribute('data-index'))).toBeGreaterThan(100);
			await expect(rows.first()).toHaveAttribute('aria-rowindex', /\d+/);
		});
	});
