import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// Remaining behaviour of the data and navigation components that the feature specs do not reach:
// DataTable (filters on null values, column changes while typing, hidden measuring, resize defaults, empty pager,
// a consumer menu that returns nothing, the export popover), Tree, Tabs, Menu, ContextMenu, Sidebar, GridLayout,
// the roving action and the table-export helpers.

const COLS = [
	{ key: 'id', header: '#', width: 70, type: 'number', sortable: true, filter: 'number' },
	{ key: 'name', header: 'Name', width: 160, sortable: true, filter: 'text', minWidth: 100 },
	{ key: 'team', header: 'Team', width: 120, sortable: true, filter: 'select' },
	{ key: 'score', header: 'Score', width: 100 }
];
const ROWS = [
	{ id: 1, name: 'alpha', team: 'red', score: 5 },
	{ id: 2, name: null, team: 'green', score: 6 },
	{ id: 3, name: 'alpine', team: 'red', score: 7 },
	{ id: 4, name: 'beta', team: null, score: 8 },
	{ id: 5, name: 'gamma', team: 'green', score: 9 }
];

type Opts = { props?: Record<string, unknown>; fns?: Record<string, string>; bind?: string[] };
const mountDT = (h: Harness, o: Opts = {}) => h.mount('DataTable', { rows: 5 }, { ...o, props: { columns: COLS, rows: ROWS, ...o.props } });
const bodyRows = (h: Harness) => h.stage.locator('tbody tr[data-index]');
const names = (h: Harness) => bodyRows(h).evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('td')[1]?.textContent?.trim() ?? ''));
const colWidths = (h: Harness) => h.stage.locator('colgroup col').evaluateAll((els) => els.map((e) => parseFloat((e as HTMLElement).style.width)));

if (wanted('CoverageData100') || wanted('DataTable'))
	test.describe('DataTable: remaining behaviour', () => {
		test('a text filter treats null cells as empty text', async ({ h }) => {
			await mountDT(h, { props: { pagination: false }, bind: ['filters'] });
			await h.set('filters', { name: 'al' });
			await expect(bodyRows(h)).toHaveCount(2);
			expect(await names(h)).toEqual(['alpha', 'alpine']);
		});

		test('sorting orders ties and null cells stably, in both directions', async ({ h }) => {
			await mountDT(h, { props: { pagination: false } });
			const team = h.stage.getByRole('button', { name: 'Team' });
			await team.click();
			await expect(h.stage.locator('th[aria-sort="ascending"]')).toHaveCount(1);
			// rows with the same team keep their relative order; the null team (compared with strings) never moves in front of them
			const asc = (await h.stage.locator('tbody tr[data-index] td:nth-child(3)').allTextContents()).map((t) => t.trim());
			expect(asc.filter((t) => t === 'red')).toHaveLength(2);
			await team.click();
			await expect(h.stage.locator('th[aria-sort="descending"]')).toHaveCount(1);
			const desc = (await h.stage.locator('tbody tr[data-index] td:nth-child(3)').allTextContents()).map((t) => t.trim());
			expect(desc.indexOf('red')).toBeLessThan(desc.indexOf('green'));
		});

		test('an unknown filter kind shows an empty value list instead of failing', async ({ h }) => {
			const cols = [{ key: 'id', header: '#', width: 70, sortable: true }, { key: 'name', header: 'Name', width: 160, filter: 'bogus' }];
			await mountDT(h, { props: { columns: cols, filterable: 'menu', pagination: false } });
			await h.stage.getByRole('button', { name: 'Name column menu' }).click();
			const dlg = h.page.getByRole('dialog', { name: 'Name column menu' });
			await expect(dlg.getByRole('list', { name: 'Name values' })).toBeAttached();
			await expect(dlg.getByRole('checkbox')).toHaveCount(0);
		});

		test('number filters of columns added after mounting still commit when only one bound was typed', async ({ h }) => {
			const first = COLS.slice(0, 2);
			await mountDT(h, { props: { columns: first, filterable: 'row', pagination: false }, bind: ['columns', 'filters'] });
			// the drafts are rebuilt only when `filters` changes, so each newly added column has no draft for its other bound
			const score = { key: 'score', header: 'Score', width: 100, filter: 'number' };
			await h.set('columns', [...first, score]);
			await h.stage.getByLabel('Score minimum').fill('7');
			await expect.poll(async () => (await h.val('filters')).score).toEqual({ min: 7, max: undefined });
			await h.set('columns', [...first, score, { key: 'note', header: 'Note', width: 100, filter: 'number' }]);
			await h.stage.getByLabel('Note maximum').fill('8');
			await expect.poll(async () => (await h.val('filters')).note).toEqual({ min: undefined, max: 8 });
			await expect(bodyRows(h)).toHaveCount(0); // score >= 7 and a note column that does not exist on the rows
		});

		test('a table measured while hidden keeps its default row height and renders when shown', async ({ h }) => {
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = 'none'; });
			await mountDT(h, { props: { pagination: false } });
			await h.page.evaluate(() => { document.getElementById('stage')!.style.display = ''; });
			await expect(bodyRows(h)).toHaveCount(5);
			expect((await bodyRows(h).first().boundingBox())!.height).toBeGreaterThan(10);
		});

		test('a column without minWidth resizes by pointer down to the 60px default minimum', async ({ h }) => {
			await mountDT(h, { props: { pagination: false } });
			const grip = h.stage.getByRole('separator', { name: 'Resize # column' });
			const box = (await grip.boundingBox())!;
			await h.page.mouse.move(box.x + 4, box.y + 8);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + 4 + 30, box.y + 8, { steps: 3 });
			await h.page.mouse.up();
			expect((await colWidths(h))[0]).toBeGreaterThan(90);
			const box2 = (await grip.boundingBox())!;
			await h.page.mouse.move(box2.x + 4, box2.y + 8);
			await h.page.mouse.down();
			await h.page.mouse.move(box2.x - 300, box2.y + 8, { steps: 3 });
			await h.page.mouse.up();
			expect((await colWidths(h))[0]).toBe(60);
		});

		test('a row menu that returns nothing leaves the browser menu alone', async ({ h }) => {
			await mountDT(h, { props: { pagination: false }, fns: { rowMenu: '(ev) => () => undefined' } });
			const prevented = await bodyRows(h).first().evaluate((tr) => {
				const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 });
				tr.dispatchEvent(e);
				return e.defaultPrevented;
			});
			expect(prevented).toBe(false);
			await bodyRows(h).first().focus();
			await h.page.keyboard.press('Shift+F10');
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('an empty table with a pager reads 0–0 of 0', async ({ h }) => {
			await mountDT(h, { props: { rows: [], pagination: true } });
			await expect(h.stage.locator('.pager .count')).toHaveText('0–0 of 0');
		});

		test('the copy and export popover closes with Escape and on an outside click', async ({ h }) => {
			await mountDT(h, { props: { pagination: false } });
			const btn = h.stage.getByRole('button', { name: 'Copy / Export' });
			await btn.click();
			await expect(h.page.getByRole('menu', { name: 'Copy and export' })).toBeVisible();
			await h.page.keyboard.press('Escape');
			await expect(h.page.getByRole('menu', { name: 'Copy and export' })).toHaveCount(0);
			await expect(btn).toHaveAttribute('aria-expanded', 'false');
			await btn.click();
			await h.page.mouse.click(5, 5);
			await expect(h.page.getByRole('menu', { name: 'Copy and export' })).toHaveCount(0);
		});
	});

// ───────────────────────────── Tree
if (wanted('CoverageData100') || wanted('Tree'))
	test.describe('Tree: remaining behaviour', () => {
		const row = (h: Harness, id: string) => h.stage.locator(`li[data-id="${id}"]`);

		test('works without an expanded list: the twisty opens and closes a node', async ({ h }) => {
			await h.mount('Tree', {}, { omit: ['expanded'] });
			await row(h, 'a').locator('.tw').click();
			await expect(row(h, 'a1')).toBeVisible();
			await expect(row(h, 'a')).toHaveAttribute('aria-expanded', 'true');
			await row(h, 'a').locator('.tw').click();
			await expect(row(h, 'a1')).toHaveCount(0);
		});

		test('a node menu that returns nothing keeps the browser menu', async ({ h }) => {
			await h.mount('Tree', { expanded: ['a'] }, { fns: { nodeMenu: '(ev) => () => undefined' } });
			const prevented = await row(h, 'a1').evaluate((li) => {
				const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 40 });
				li.dispatchEvent(e);
				return e.defaultPrevented;
			});
			expect(prevented).toBe(false);
			await row(h, 'a1').focus();
			await h.page.keyboard.press('ContextMenu');
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('a node menu opens at the pointer and is positioned by style', async ({ h }) => {
			await h.mount('Tree', { expanded: ['a'] }, { fns: { nodeMenu: '(ev) => (n) => [{ label: "Open " + n.label, onselect: () => ev("open", n.id) }]' } });
			await row(h, 'a1').click({ button: 'right', position: { x: 30, y: 8 } });
			await expect(h.page.getByRole('menuitem', { name: 'Open Alpha 1' })).toBeVisible();
			await expect(h.stage.locator('.ctxpt')).toHaveAttribute('style', /left: \d+(\.\d+)?px; top: \d+(\.\d+)?px/);
			await h.page.getByRole('menuitem', { name: 'Open Alpha 1' }).click();
			expect((await h.events('open')).map((e) => e.args[0])).toEqual(['a1']);
		});
	});

// ───────────────────────────── Tabs
if (wanted('CoverageData100') || wanted('Tabs'))
	test.describe('Tabs: remaining behaviour', () => {
		test('the overflow arrows scroll the strip in both directions', async ({ h }) => {
			await h.mount('Tabs', { variant: 'document', count: 4, closable: true, dirty: true, value: 'none' });
			await h.page.evaluate(() => { document.getElementById('stage')!.style.width = '260px'; });
			const list = h.stage.getByRole('tablist');
			const left = h.stage.getByRole('button', { name: 'Scroll tabs left' });
			const right = h.stage.getByRole('button', { name: 'Scroll tabs right' });
			await expect(left).toBeDisabled();
			await right.click();
			await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
			await expect(left).toBeEnabled();
			const at = await list.evaluate((el) => el.scrollLeft);
			await left.click();
			await expect.poll(() => list.evaluate((el) => el.scrollLeft)).toBeLessThan(at);
		});
	});

// ───────────────────────────── Menu / ContextMenu
if (wanted('CoverageData100') || wanted('Menu') || wanted('ContextMenu'))
	test.describe('Menu: links, submenus and keys', () => {
		const items = `(ev) => [
			{ label: 'Docs', href: '#docs', icon: 'home', shortcut: 'mod+k', onselect: () => ev('docs') },
			{ label: 'Plain', href: '#plain' },
			{ label: 'More', icon: 'folder', items: [{ label: 'Child', onselect: () => ev('child') }] },
			{ label: 'Leaf' }
		]`;
		const mount = (h: Harness) => h.mount('Menu', {}, { fns: { items, onclose: '(ev) => () => ev("close")' } });
		const swallowClicks = (h: Harness) => h.page.evaluate(() => { (window as any).__swallow = (e: Event) => e.preventDefault(); window.addEventListener('click', (window as any).__swallow); });
		const release = (h: Harness) => h.page.evaluate(() => window.removeEventListener('click', (window as any).__swallow));

		test('a link item with a handler claims plain clicks, then closes; modified and middle clicks stay native', async ({ h }) => {
			await mount(h);
			await swallowClicks(h);
			try {
				const docs = h.stage.getByRole('menuitem', { name: /Docs/ });
				await expect(docs).toHaveAttribute('href', '#docs');
				await expect(docs.locator('kbd').first()).toBeVisible();
				await docs.click();
				expect((await h.events('docs')).length).toBe(1);
				await expect.poll(async () => (await h.events('close')).length).toBe(1);
				for (const init of [{ button: 1 }, { metaKey: true }, { ctrlKey: true }, { shiftKey: true }, { altKey: true }])
					await docs.evaluate((el, i) => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ...i })); }, init);
				expect((await h.events('docs')).length).toBe(1); // the native behaviour was left alone
				await expect.poll(async () => (await h.events('close')).length).toBe(6);
			} finally {
				await release(h);
			}
		});

		test('a link item without a handler just follows its link and closes', async ({ h }) => {
			await mount(h);
			await swallowClicks(h);
			try {
				const plain = h.stage.getByRole('menuitem', { name: 'Plain' });
				await expect(plain.locator('kbd')).toHaveCount(0);
				await expect(plain.locator('svg')).toHaveCount(0);
				await plain.click();
				await expect.poll(async () => (await h.events('close')).length).toBe(1);
				expect(await h.events('docs')).toHaveLength(0);
			} finally {
				await release(h);
			}
		});

		test('clicking an item with children opens its submenu and focuses the first entry; other keys do nothing', async ({ h }) => {
			await mount(h);
			const more = h.stage.getByRole('menuitem', { name: 'More' });
			await more.click();
			await expect(h.stage.getByRole('menuitem', { name: 'Child' })).toBeFocused();
			await h.page.keyboard.press('ArrowLeft');
			await expect(h.stage.getByRole('menuitem', { name: 'Child' })).toHaveCount(0);
			await expect(more).toBeFocused();
			await h.page.keyboard.press('x');
			await h.page.keyboard.press('Home');
			await expect(h.stage.getByRole('menuitem', { name: /Docs/ })).toBeFocused();
			await more.focus();
			await h.page.keyboard.press('ArrowRight'); // opens again
			await expect(h.stage.getByRole('menuitem', { name: 'Child' })).toBeFocused();
			// a plain item without children ignores ArrowRight; the top level has no parent to return to
			await h.page.keyboard.press('ArrowLeft');
			const leaf = h.stage.getByRole('menuitem', { name: 'Leaf' });
			await leaf.focus();
			await leaf.press('ArrowRight');
			await leaf.press('ArrowLeft');
			await expect(leaf).toBeFocused();
		});
	});

if (wanted('CoverageData100') || wanted('ContextMenu'))
	test.describe('ContextMenu: remaining behaviour', () => {
		const open = async (h: Harness) => {
			await h.mount('ContextMenu', {});
			await h.stage.getByTestId('ctx-target').click({ button: 'right' });
			await expect(h.page.getByRole('menu')).toBeVisible();
		};

		test('closes when the window loses focus or scrolls', async ({ h }) => {
			await open(h);
			await h.page.evaluate(() => window.dispatchEvent(new Event('blur')));
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			await open(h);
			await h.page.evaluate(() => window.dispatchEvent(new Event('scroll')));
			await expect(h.page.getByRole('menu')).toHaveCount(0);
		});

		test('a menu opened near the bottom-right corner is moved back inside the viewport', async ({ h }) => {
			await h.mount('ContextMenu', {});
			await h.stage.getByTestId('ctx-target').evaluate((el) => {
				el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: innerWidth - 6, clientY: innerHeight - 6 }));
			});
			const menu = h.page.getByRole('menu', { name: 'Context menu' });
			await expect(menu).toBeVisible();
			const b = (await menu.locator('xpath=..').boundingBox())!;
			const vp = h.page.viewportSize()!;
			expect(b.x + b.width).toBeLessThanOrEqual(vp.width - 3);
			expect(b.y + b.height).toBeLessThanOrEqual(vp.height - 3);
		});
	});

// ───────────────────────────── Sidebar
if (wanted('CoverageData100') || wanted('Sidebar'))
	test.describe('Sidebar: remaining behaviour', () => {
		const items = [
			{ id: 'a', label: 'Alpha', shortcut: 'mod+k' },
			{ id: 'g', label: 'Group', children: [{ id: 'g1', label: 'Docs', href: '#docs' }, { id: 'g2', label: 'Action' }] }
		];

		test('a group toggles closed again, and its children can be links or buttons', async ({ h }) => {
			await h.mount('Sidebar', { collapsed: false }, { props: { items } });
			const group = h.stage.getByRole('button', { name: /Group/ });
			await group.click();
			await expect(group).toHaveAttribute('aria-expanded', 'true');
			await expect(h.stage.getByRole('link', { name: 'Docs' })).toHaveAttribute('href', '#docs');
			await expect(h.stage.getByRole('button', { name: 'Action' })).toHaveAttribute('type', 'button');
			await group.click();
			await expect(group).toHaveAttribute('aria-expanded', 'false');
			await expect(h.stage.getByRole('link', { name: 'Docs' })).toHaveCount(0);
			await group.click();
			await h.stage.getByRole('link', { name: 'Docs' }).evaluate((a) => a.addEventListener('click', (e) => e.preventDefault(), { once: true }));
			await h.stage.getByRole('link', { name: 'Docs' }).click();
			// #450: a link click that goes nowhere (the app prevented it) does not make the link current; reaching its URL does
			await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			expect(await h.val('active')).toBeUndefined();
			await h.stage.getByRole('link', { name: 'Docs' }).click();
			await expect.poll(() => h.val('active')).toBe('g1');
		});

		test('the spoken shortcut uses Mac symbols on Apple platforms', async ({ h }) => {
			await h.page.evaluate(() => {
				Object.defineProperty(navigator, 'userAgentData', { value: undefined, configurable: true });
				Object.defineProperty(navigator, 'platform', { value: 'MacIntel', configurable: true });
			});
			try {
				await h.mount('Sidebar', { collapsed: false }, { props: { items } });
				await expect(h.stage.locator('.tr-visually-hidden').first()).toContainText('Shortcut: ⌘');
			} finally {
				await h.page.evaluate(() => { delete (navigator as any).userAgentData; delete (navigator as any).platform; });
			}
		});
	});

// ───────────────────────────── GridLayout
if (wanted('CoverageData100') || wanted('GridLayout'))
	test.describe('GridLayout: remaining behaviour', () => {
		test('without items it renders an empty grid', async ({ h }) => {
			await h.mount('GridLayout', { cols: 12, editable: true, handle: false, breakpoints: false, withStatic: false }, { omit: ['items'] });
			await expect(h.stage.locator('.tile')).toHaveCount(0);
			await expect(h.stage.locator('.gl')).toBeAttached();
		});
	});

// ───────────────────────────── roving + table-export
if (wanted('CoverageData100') || wanted('Roving'))
	test.describe('roving: remaining behaviour', () => {
		test('the action works without options: every focusable is an item, horizontal, wrapping', async ({ h }) => {
			await h.mount('Roving', { bare: true });
			const btn = (n: string) => h.stage.getByRole('button', { name: n });
			await btn('One').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(btn('Two')).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(btn('Three')).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await expect(btn('One')).toBeFocused();
		});

		test('a text field whose caret cannot be read keeps its arrow keys', async ({ h }) => {
			await h.mount('Roving', {});
			const num = h.stage.getByLabel('Number');
			await num.evaluate((el) => Object.defineProperty(el, 'selectionStart', { get() { throw new DOMException('no caret', 'InvalidStateError'); }, configurable: true }));
			try {
				await num.focus();
				await h.page.keyboard.press('ArrowRight');
				await expect(num).toBeFocused();
			} finally {
				await num.evaluate((el) => { delete (el as any).selectionStart; });
			}
		});
	});

if (wanted('CoverageData100') || wanted('DataTable'))
	test.describe('table-export: remaining behaviour', () => {
		test('JSON columns show unserialisable values as empty or as their string form', async ({ h }) => {
			const out = await h.page.evaluate(() => {
				const { displayValue } = (window as any).__h.lib.tableExport;
				const col = { key: 'v', header: 'V', type: 'json' };
				const loop: any = {};
				loop.self = loop;
				return [displayValue({ v: () => 1 }, col), displayValue({ v: loop }, col), displayValue({ v: { a: 1 } }, col)];
			});
			expect(out).toEqual(['', '[object Object]', '{"a":1}']);
		});
	});
