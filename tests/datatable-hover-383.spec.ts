import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// DataTable `onrowhover` and `highlighted` (#383): the record under the pointer, and rows lit up from outside (table-map sync).

const COLS = [
	{ key: 'id', header: 'ID', width: 80 },
	{ key: 'name', header: 'Name', width: 160 },
	{ key: 'team', header: 'Team', width: 120 }
];
const makeRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `row-${i + 1}`, team: ['red', 'green'][i % 2] }));
const mount = (h: Harness, n: number, props: Record<string, unknown> = {}, bind: string[] = []) =>
	h.mount('DataTable', { rows: n }, { props: { columns: COLS, rows: makeRows(n), pagination: false, highlighted: [], ...props }, bind, fns: { onrowhover: '(ev) => (r) => ev("hover", r && r.id)' } });
const hovers = async (h: Harness) => (await h.events('hover')).map((e) => e.args[0]);
const row = (h: Harness, i: number) => h.stage.locator(`tbody tr[data-index="${i}"]`);
const lit = (h: Harness) => h.stage.locator('tbody tr[data-highlighted]').evaluateAll((rs) => rs.map((r) => Number((r as HTMLElement).dataset.index)));
const bg = (h: Harness, i: number) => row(h, i).locator('td').first().evaluate((td) => getComputedStyle(td).backgroundColor);

if (wanted('DataTable'))
	test.describe('DataTable row hover (#383)', () => {
		test.beforeEach(async ({ h }) => { await h.page.mouse.move(0, 0); });

		test('onrowhover reports each row once, null off the rows, and nothing for moves inside a row', async ({ h }) => {
			await mount(h, 6);
			const box = (await row(h, 1).boundingBox())!;
			await h.page.mouse.move(box.x + 10, box.y + 5);
			await h.page.mouse.move(box.x + box.width - 10, box.y + box.height - 5, { steps: 25 }); // across every cell of the row
			expect(await hovers(h)).toEqual([2]);
			await row(h, 2).hover();
			await h.stage.locator('thead th').first().hover();
			expect(await hovers(h)).toEqual([2, 3, null]);
			await row(h, 2).hover(); // the same row again after leaving
			expect(await hovers(h)).toEqual([2, 3, null, 3]);
		});

		test('a table removed under the pointer reports null', async ({ h }) => {
			// recorded outside the harness state, which unmounting clears
			await h.mount('DataTable', { rows: 6 }, { props: { columns: COLS, rows: makeRows(6), pagination: false }, fns: { onrowhover: '() => { window.__over = []; return (r) => window.__over.push(r && r.id); }' } });
			const over = () => h.page.evaluate(() => (window as any).__over);
			await row(h, 0).hover();
			expect(await over()).toEqual([1]);
			await h.clear();
			expect(await over()).toEqual([1, null]);
		});

		test('a table inside a detail row: each table reports its own rows', async ({ h }) => {
			await h.mount('DataTableGroup', {}, { props: { count: 3, detail: 'always', nested: true } });
			const rows = h.stage.locator('tr.detail').first().locator('tbody tr');
			await rows.nth(1).hover();
			await rows.nth(2).hover();
			await expect(h.stage.getByTestId('hover-inner')).toHaveText('item-00/1,item-00/2');
			await expect(h.stage.getByTestId('hover')).toHaveText('item-00');
		});

		test('a touch reports no hover', async ({ h }) => {
			await mount(h, 6);
			await row(h, 1).locator('td').first().dispatchEvent('pointerover', { pointerType: 'touch', bubbles: true });
			expect(await hovers(h)).toEqual([]);
			await row(h, 1).locator('td').first().dispatchEvent('pointerover', { pointerType: 'pen', bubbles: true });
			expect(await hovers(h)).toEqual([2]);
		});

		test('highlighted lights rows up like hover, also in a virtual list, and touches only the rows that change', async ({ h }) => {
			await mount(h, 500, { virtual: true, highlighted: ['2', '3', 'gone'] }, ['highlighted']);
			expect(await lit(h)).toEqual([1, 2]);
			expect(await bg(h, 1)).not.toBe(await bg(h, 5));
			await row(h, 5).hover();
			await expect.poll(async () => (await bg(h, 5)) === (await bg(h, 1))).toBe(true); // once the hover has faded in
			await h.page.mouse.move(0, 0);
			await h.page.evaluate(() => {
				const seen: string[] = ((window as any).__muts = []);
				new MutationObserver((l) => l.forEach((m) => seen.push(`${(m.target as HTMLElement).closest('tr')?.dataset.index}:${m.type}`))).observe(document.querySelector('#stage tbody')!, { attributes: true, childList: true, characterData: true, subtree: true });
			});
			await h.set('highlighted', ['3', '4']);
			await expect.poll(() => lit(h)).toEqual([2, 3]);
			expect(await h.page.evaluate(() => (window as any).__muts)).toEqual(['1:attributes', '3:attributes']);
			// a row that scrolls into the window later is lit too, and nothing scrolled on its own
			expect(await h.stage.locator('.tr-table-wrap').evaluate((w) => w.scrollTop)).toBe(0);
			await h.set('highlighted', ['400']);
			await expect.poll(() => lit(h)).toEqual([]);
			await h.stage.locator('.tr-table-wrap').evaluate((w) => { w.scrollTop = 395 * 32; });
			await expect.poll(() => lit(h)).toEqual([399]);
		});

		test('a checked row keeps its tint while highlighted', async ({ h }) => {
			await mount(h, 4, { selectable: true, checked: ['1', '2'], highlighted: ['2', '3'] }, ['highlighted']);
			const [checked, both, only] = [await bg(h, 0), await bg(h, 1), await bg(h, 2)];
			expect(new Set([checked, both, only]).size).toBe(3);
		});

		test('a detail row counts as its record and a group header as no row', async ({ h }) => {
			await h.mount('DataTableGroup', { mode: 'header', detail: 'always' });
			const T = h.stage;
			await T.locator('tbody tr.group').first().hover();
			await T.locator('tbody tr[data-index="1"]').hover();
			await T.locator('tbody tr.detail').first().hover();
			await expect(T.getByTestId('hover')).toHaveText('item-00');
			await T.locator('tbody tr.group').nth(0).hover();
			await expect(T.getByTestId('hover')).toHaveText('item-00,-');
		});
	});
