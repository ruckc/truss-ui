import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #454: DataTable's onexport reports each successful copy or download from the Copy / Export menu (format, row count, action),
// custom exporters included (format = the exporter's label), and each Control+C copy of rows (source 'keyboard'), for audit
// records. A refused clipboard write reports nothing, and a callback that throws breaks neither the menu nor the page.

const columns = [{ key: 'id', header: '#', type: 'number' }, { key: 'name', header: 'Name' }];
const rows = Array.from({ length: 5 }, (_, i) => ({ id: i + 1, name: `row-${i + 1}` }));

async function mount(h: Harness, props: Record<string, unknown> = {}) {
	await h.mount('DataTable', { rows: 5 }, {
		props: { columns, rows, pagination: false, selectable: true, ...props },
		fns: { onexport: '(ev) => (e) => ev("export", e)', exporters: '(ev) => [{ label: "SQL", serialize: (rows) => rows.length + " rows" }]' }
	});
}
const pick = async (h: Harness, item: string) => { await h.stage.getByRole('button', { name: 'Copy / Export' }).click(); await h.page.getByRole('menuitem', { name: item }).click(); };
const reported = async (h: Harness) => (await h.events('export')).map((e) => e.args[0]);

test.describe('DataTable onexport (#454)', () => {
	test('copy in each format and a custom exporter reports format, rows and action', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await mount(h);
		for (const item of ['TSV', 'CSV', 'JSON', 'SQL']) await pick(h, `Copy as ${item}`);
		await expect.poll(() => reported(h)).toEqual([
			{ format: 'tsv', rows: 5, action: 'copy', source: 'menu' },
			{ format: 'csv', rows: 5, action: 'copy', source: 'menu' },
			{ format: 'json', rows: 5, action: 'copy', source: 'menu' },
			{ format: 'SQL', rows: 5, action: 'copy', source: 'menu' }
		]);
		expect(await h.page.evaluate(() => navigator.clipboard.readText())).toBe('5 rows');
		// the count follows the rows the copy covered (checked rows here)
		await h.stage.locator('tbody tr[data-index="0"] input[type="checkbox"]').click();
		await h.stage.locator('tbody tr[data-index="3"] input[type="checkbox"]').click();
		await pick(h, 'Copy as CSV');
		await expect.poll(async () => (await reported(h)).at(-1)).toEqual({ format: 'csv', rows: 2, action: 'copy', source: 'menu' });
	});

	test('download CSV and JSON report the download', async ({ h }) => {
		await mount(h);
		for (const item of ['Download CSV', 'Download JSON']) {
			const [dl] = await Promise.all([h.page.waitForEvent('download'), pick(h, item)]);
			expect(dl.suggestedFilename()).toBe(item.endsWith('CSV') ? 'Table.csv' : 'Table.json');
		}
		expect(await reported(h)).toEqual([{ format: 'csv', rows: 5, action: 'download', source: 'menu' }, { format: 'json', rows: 5, action: 'download', source: 'menu' }]);
	});

	test('a refused clipboard write reports nothing (menu or Control+C); a Control+C copy reports with source keyboard', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await mount(h);
		// the page is shared between tests: always put the real clipboard back, even if an assertion fails
		try {
			await h.page.evaluate(() => { (navigator.clipboard as any).writeText = () => Promise.reject(new Error('denied')); (document as any).execCommand = () => { (window as any).__refused454 = ((window as any).__refused454 ?? 0) + 1; return false; }; (window as any).__refused454 = 0; });
			for (const [i, item] of ['Copy as TSV', 'Copy as JSON', 'Copy as SQL'].entries()) {
				await pick(h, item);
				await expect.poll(() => h.page.evaluate(() => (window as any).__refused454)).toBe(i + 1); // the write was tried, and refused
			}
			await h.stage.locator('tbody tr[data-index="0"]').focus();
			await h.page.keyboard.press('Control+c');
			await expect.poll(() => h.page.evaluate(() => (window as any).__refused454)).toBe(4);
			await h.page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
			expect(await reported(h)).toEqual([]);
		} finally {
			await h.page.evaluate(() => { delete (navigator.clipboard as any).writeText; delete (document as any).execCommand; delete (window as any).__refused454; });
		}
		await h.stage.locator('tbody tr[data-index="0"]').focus();
		await h.page.keyboard.press('Control+c');
		await expect.poll(() => h.page.evaluate(() => navigator.clipboard.readText())).toBe('1\trow-1');
		await expect.poll(() => reported(h)).toEqual([{ format: 'tsv', rows: 1, action: 'copy', source: 'keyboard' }]);
		// with rows checked, Control+C copies (and reports) those
		await h.stage.locator('tbody tr[data-index="1"] input[type="checkbox"]').click();
		await h.stage.locator('tbody tr[data-index="2"] input[type="checkbox"]').click();
		await h.stage.locator('tbody tr[data-index="1"]').focus();
		await h.page.keyboard.press('Control+c');
		await expect.poll(async () => (await reported(h)).at(-1)).toEqual({ format: 'tsv', rows: 2, action: 'copy', source: 'keyboard' });
	});

	test('an onexport that throws is logged; the copy, the download and the menu keep working', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await h.mount('DataTable', { rows: 5 }, { props: { columns, rows, pagination: false }, fns: { onexport: '(ev) => (e) => { ev("export", e); throw new Error("audit down"); }' } });
		await pick(h, 'Copy as CSV');
		await expect.poll(() => reported(h)).toHaveLength(1);
		await expect.poll(() => h.page.evaluate(() => navigator.clipboard.readText())).toContain('#,Name');
		const [dl] = await Promise.all([h.page.waitForEvent('download'), pick(h, 'Download JSON')]);
		expect(dl.suggestedFilename()).toBe('Table.json');
		await h.stage.locator('tbody tr[data-index="0"]').focus();
		await h.page.keyboard.press('Control+c');
		await expect.poll(() => reported(h)).toHaveLength(3);
		await pick(h, 'Copy as TSV'); // the menu still opens and works
		await expect.poll(() => reported(h)).toHaveLength(4);
		// each failure went to console.error, none escaped as an uncaught error or unhandled rejection
		await expect.poll(() => h.errors.filter((e) => e.startsWith('console.error') && e.includes('audit down')).length).toBe(4);
		expect(h.errors.filter((e) => !e.startsWith('console.error'))).toEqual([]);
		h.errors.length = 0;
	});

	test('without onexport the menu still copies and downloads', async ({ h }) => {
		await h.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await h.mount('DataTable', { rows: 5 }, { props: { columns, rows, pagination: false } });
		await pick(h, 'Copy as CSV');
		await expect.poll(() => h.page.evaluate(() => navigator.clipboard.readText())).toBe('#,Name\r\n1,row-1\r\n2,row-2\r\n3,row-3\r\n4,row-4\r\n5,row-5');
		const [dl] = await Promise.all([h.page.waitForEvent('download'), pick(h, 'Download JSON')]);
		expect(dl.suggestedFilename()).toBe('Table.json');
	});
});
