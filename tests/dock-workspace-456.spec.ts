import { test, expect, formatAxe, type Harness } from './fixtures';
import { sample, title, wanted } from './helpers';
import type { Locator } from '@playwright/test';
import type { DockGroup, DockLayout, DockSplit } from '../src/lib/dock';
import { DOCK_LAYOUTS } from '../src/harness/dock-fixtures';

// #456: DockWorkspace (tab groups in nested splits, tabs moved by drag, keyboard and menu) and its /dock layout model.

const tab = (h: Harness, name: string | RegExp) => h.stage.getByRole('tab', { name });
const probe = (h: Harness, id: string) => h.stage.getByTestId(`c-${id}`);
const layout = (h: Harness) => h.val('layout') as Promise<DockLayout>;
const groupsOf = async (h: Harness) => {
	const out: DockGroup[] = [];
	const walk = (n: DockLayout['root']) => (n.type === 'group' ? out.push(n) : n.children.forEach(walk));
	walk((await layout(h)).root);
	return out.map((g) => g.tabs);
};
const mounts = async (h: Harness, id: string) => (await h.events('mount')).filter((e) => e.args[0] === id).length;
const unmounts = async (h: Harness, id: string) => (await h.events('unmount')).filter((e) => e.args[0] === id).length;
const center = async (l: Locator) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; };

/** A pointer drag from the middle of `from` to (x, y), past the 5px threshold first. */
async function drag(h: Harness, from: Locator, x: number, y: number) {
	const c = await center(from);
	await h.page.mouse.move(c.x, c.y);
	await h.page.mouse.down();
	await h.page.mouse.move(c.x + 12, c.y + 2, { steps: 2 });
	await h.page.mouse.move(x, y, { steps: 6 });
	await h.page.mouse.up();
}
/** The content area of the group whose tab list is `n`. */
const area = (h: Harness, n: number) => h.stage.locator('section.group').nth(n - 1).locator('.content');
/** The tabs of the nth group (the tab list owns them through aria-owns, so they are not its DOM children). */
const groupTabs = (h: Harness, n: number) => h.stage.locator('section.group').nth(n - 1).getByRole('tab');
/** The polite live region the workspace announces through (the page-wide one of dnd.ts). */
const live = (h: Harness) => h.page.locator('[data-tr-dnd-live]');
/** Seventeen tabs in one group, so the strip overflows. */
const MANY = ['a', 'b', 'c', 'd', 'e', ...Array.from({ length: 12 }, (_, i) => `t${i + 1}`)];
const manyTabs = (tabs: Record<string, unknown>) => ({ ...tabs, ...Object.fromEntries(MANY.slice(5).map((id) => [id, { title: `Document number ${id.slice(1)}` }])) });
/** Whether the tab lies within its strip's visible part. */
async function inStrip(h: Harness, name: string | RegExp) {
	const t = (await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name }) }).boundingBox())!;
	const l = (await h.stage.locator('.list').first().boundingBox())!;
	return t.x >= l.x - 1 && t.x + t.width <= l.x + l.width + 1;
}
async function menu(h: Harness, tabName: string, item: string | RegExp) {
	await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: tabName }) }).getByRole('button', { name: `${tabName} actions` }).click();
	await h.page.getByRole('menuitem', { name: item }).click();
}

if (wanted('DockWorkspace'))
	test.describe('DockWorkspace', () => {
		test('the /dock unit cases pass in the browser too', async ({ h }) => {
			expect(await h.lib('dockCases.run')).toEqual([]);
		});

		for (const [i, c] of sample('DockWorkspace').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DockWorkspace', c);
				const fr = !!c.labels;
				const expectGroups = { single: 1, split: 2, nested: 3, unknown: 2, empty: 0 }[c.layout as string]!;
				await expect(h.stage.getByRole('tablist')).toHaveCount(expectGroups);
				await expect(h.stage.getByRole('separator')).toHaveCount(Math.max(0, expectGroups - 1));
				if (c.layout === 'empty') await expect(h.stage.getByText(fr ? 'Aucun onglet ouvert' : 'No open tabs')).toBeVisible();
				else {
					await expect(probe(h, 'a')).toHaveAttribute('data-active', 'true');
					await expect(probe(h, 'a')).toHaveAttribute('data-visible', 'true');
					if (fr) await expect(h.stage.getByRole('tablist', { name: 'Groupe d’onglets 1' })).toHaveCount(1);
				}
				expect(await h.audit()).toEqual([]);
			});
		}

		test('panels lie over their group\'s content area; the flags and size follow the layout', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const a = h.stage.locator('[role=tabpanel][data-panel="a"]');
			await expect(a).toHaveAttribute('data-placed', 'true');
			const [pa, ca] = [(await a.boundingBox())!, (await area(h, 1).boundingBox())!];
			for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(pa[k] - ca[k])).toBeLessThan(1.5);
			await expect(probe(h, 'a')).toHaveAttribute('data-w', String(Math.round(ca.width)));
			await expect(probe(h, 'c')).toHaveAttribute('data-visible', 'true');
			await expect(probe(h, 'c')).toHaveAttribute('data-active', 'false');
			// b was never shown: not mounted
			await expect(probe(h, 'b')).toHaveCount(0);
			await expect(tab(h, 'Editor')).toHaveAttribute('aria-controls', await a.getAttribute('id') as string);
			await expect(tab(h, 'Preview')).not.toHaveAttribute('aria-controls');
			await tab(h, 'Preview').click();
			await expect(probe(h, 'b')).toHaveAttribute('data-active', 'true');
			await expect(probe(h, 'a')).toHaveAttribute('data-visible', 'false');
			await expect(probe(h, 'a')).toBeHidden();
			expect((await layout(h)).active).toBe('b');
			// focusing inside another group's panel focuses that group
			await h.stage.getByTestId('in-c').click();
			await expect(probe(h, 'c')).toHaveAttribute('data-active', 'true');
			expect((await h.events('change')).at(-1)!.args[1]).toEqual({ type: 'focus', tab: 'c' });
		});

		test('drag: reorder in the strip, stack onto another group, split at an edge, with no remount', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			await h.stage.getByTestId('in-a').fill('kept');
			// reorder: Editor after Preview
			const pv = await center(tab(h, 'Preview'));
			await drag(h, tab(h, 'Editor'), pv.b.x + pv.b.width - 2, pv.y);
			expect(await groupsOf(h)).toEqual([['b', 'a'], ['c']]);
			await expect(groupTabs(h, 1)).toHaveText(['Preview', 'Editor']);
			// stack: onto the middle of the second group's content
			const c2 = await center(area(h, 2));
			await drag(h, tab(h, 'Editor'), c2.x, c2.y);
			expect(await groupsOf(h)).toEqual([['b'], ['c', 'a']]);
			expect((await h.events('change')).at(-1)!.args[1]).toEqual({ type: 'move', tab: 'a', group: 'g2', index: 1 });
			// split: onto the bottom edge of the second group
			const b2 = (await area(h, 2).boundingBox())!;
			await drag(h, tab(h, 'Editor'), b2.x + b2.width / 2, b2.y + b2.height - 8);
			expect(await groupsOf(h)).toEqual([['b'], ['c'], ['a']]);
			const root = (await layout(h)).root as DockSplit;
			expect(root.children[1]).toMatchObject({ type: 'split', dir: 'column' });
			await expect(h.stage.getByRole('tablist')).toHaveCount(3);
			// the content moved with its tab: one instance all along, its input kept
			await expect(probe(h, 'a')).toHaveAttribute('data-instances', '1');
			await expect(h.stage.getByTestId('in-a')).toHaveValue('kept');
			expect(await mounts(h, 'a')).toBe(1);
			expect(await unmounts(h, 'a')).toBe(0);
			const pa = (await h.stage.locator('[data-panel="a"]').boundingBox())!, aa = (await area(h, 3).boundingBox())!;
			expect(Math.abs(pa.y - aa.y)).toBeLessThan(1.5);
		});

		test('drag: the drop indicator shows while dragging; dropping a tab back where it was changes nothing', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const before = await layout(h);
			const c2 = await center(area(h, 2));
			const e = await center(tab(h, 'Editor'));
			await h.page.mouse.move(e.x, e.y);
			await h.page.mouse.down();
			await h.page.mouse.move(e.x + 12, e.y, { steps: 2 });
			await h.page.mouse.move(c2.x, c2.y, { steps: 4 });
			await expect(h.stage.locator('.drop')).toHaveCount(1);
			const right = (await area(h, 2).boundingBox())!;
			await h.page.mouse.move(right.x + right.width - 6, c2.y, { steps: 2 });
			// the preview glides to the right half
			await expect.poll(async () => Math.abs((await h.stage.locator('.drop').boundingBox())!.width - right.width / 2)).toBeLessThan(2);
			// back over its own tab: no drop
			await h.page.mouse.move(e.x, e.y, { steps: 4 });
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			await h.page.mouse.up();
			expect(await layout(h)).toEqual(before);
			// a lone tab cannot split its own group
			const c = await center(tab(h, /Console/));
			const a2 = (await area(h, 2).boundingBox())!;
			await drag(h, tab(h, /Console/), a2.x + 6, a2.y + a2.height / 2);
			expect(await layout(h)).toEqual(before);
			void c;
		});

		test('keyboard: arrows, Ctrl+PageDown, F6, moves (split, next group, reorder), maximize, Delete; focus follows the tab', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(tab(h, 'Preview')).toBeFocused();
			await expect(tab(h, 'Preview')).toHaveAttribute('aria-selected', 'true');
			await h.page.keyboard.press('Home');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(tab(h, 'Preview')).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Control+PageDown');
			await expect(tab(h, 'Preview')).toBeFocused();
			await h.page.keyboard.press('Control+PageUp');
			await expect(tab(h, 'Editor')).toBeFocused();
			// F6 to the next group and back, also from inside a panel
			await h.page.keyboard.press('F6');
			await expect(tab(h, /Console/)).toBeFocused();
			await h.page.keyboard.press('Shift+F6');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.stage.getByTestId('in-a').focus();
			await h.page.keyboard.press('F6');
			await expect(tab(h, /Console/)).toBeFocused();
			// Ctrl+PageDown from inside a panel is the content's (an editor's) key
			await h.stage.getByTestId('in-a').focus();
			await h.page.keyboard.press('Control+PageDown');
			await expect(h.stage.getByTestId('in-a')).toBeFocused();
			await expect(tab(h, 'Editor')).toHaveAttribute('aria-selected', 'true');
			// reorder
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Control+Shift+ArrowRight');
			expect(await groupsOf(h)).toEqual([['b', 'a'], ['c']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Control+Shift+ArrowLeft');
			expect(await groupsOf(h)).toEqual([['a', 'b'], ['c']]);
			// a new pane below, then to the next group (wrapping to the first), then maximize and restore
			await h.page.keyboard.press('Alt+Shift+ArrowDown');
			expect(await groupsOf(h)).toEqual([['b'], ['a'], ['c']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Alt+Shift+PageDown');
			expect(await groupsOf(h)).toEqual([['b'], ['c', 'a']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Alt+Shift+PageUp');
			expect(await groupsOf(h)).toEqual([['b', 'a'], ['c']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Alt+Shift+Enter');
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			expect((await layout(h)).maximized).toBe('g1');
			await expect(probe(h, 'c')).toHaveAttribute('data-visible', 'false');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Alt+Shift+Enter');
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			await expect(probe(h, 'a')).toHaveAttribute('data-instances', '1');
			await expect(probe(h, 'c')).toHaveAttribute('data-instances', '1');
			// Delete closes, and focus goes to the tab that takes its place
			await h.page.keyboard.press('Delete');
			expect(await groupsOf(h)).toEqual([['b'], ['c']]);
			await expect(tab(h, 'Preview')).toBeFocused();
			expect((await h.events('close')).map((e) => e.args[0])).toEqual([['a']]);
		});

		test('menu: every move, maximize, and the close items, with focus on the moved tab', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'nested' });
			// the app's own item comes first
			await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: 'Editor' }) }).getByRole('button', { name: 'Editor actions' }).click();
			const items = h.page.getByRole('menu').getByRole('menuitem');
			await expect(items.first()).toHaveText(/Rename/);
			await expect(items.last()).toHaveText(/Close/);
			await h.page.keyboard.press('Escape');
			await menu(h, 'Editor', 'Move to new pane on the left');
			expect(await groupsOf(h)).toEqual([['a'], ['b'], ['c'], ['d', 'e']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			// a lone tab cannot leave its group for a new pane
			await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: 'Editor' }) }).getByRole('button', { name: 'Editor actions' }).click();
			await expect(h.page.getByRole('menuitem', { name: 'Move to new pane on the right' })).toBeDisabled();
			await h.page.getByRole('menuitem', { name: 'Move to next group' }).click();
			expect(await groupsOf(h)).toEqual([['b', 'a'], ['c'], ['d', 'e']]);
			await expect(tab(h, 'Editor')).toBeFocused();
			await menu(h, 'Editor', 'Move to previous group');
			expect(await groupsOf(h)).toEqual([['b'], ['c'], ['d', 'e', 'a']]);
			await menu(h, 'Editor', 'Move to new pane above');
			expect(await groupsOf(h)).toEqual([['b'], ['c'], ['a'], ['d', 'e']]);
			await menu(h, 'Output', 'Move to new pane on the right');
			expect(await groupsOf(h)).toEqual([['b'], ['c'], ['a'], ['e'], ['d']]);
			await menu(h, 'Pinned', 'Move to next group');
			await menu(h, 'Output', 'Move to new pane below');
			expect(await groupsOf(h)).toEqual([['b'], ['c'], ['a'], ['e'], ['d']]);
			await menu(h, 'Editor', 'Maximize');
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			await menu(h, 'Editor', 'Restore');
			await expect(h.stage.getByRole('tablist')).toHaveCount(5);
			await expect(probe(h, 'a')).toHaveAttribute('data-instances', '1');
			expect(await mounts(h, 'a')).toBe(1);
		});

		test('close, close others, close to the right; a tab that is not closable stays; onclose can refuse', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { layout: { version: 1, root: { type: 'group', id: 'g1', tabs: ['a', 'b', 'e', 'c', 'd'], active: 'b' }, active: 'b' } }, bind: ['layout'] });
			await menu(h, 'Preview', 'Close to the right');
			expect(await groupsOf(h)).toEqual([['a', 'b', 'e']]);
			await expect(h.stage.getByRole('button', { name: 'Close Pinned' })).toHaveCount(0);
			await menu(h, 'Preview', 'Close others');
			expect(await groupsOf(h)).toEqual([['b', 'e']]);
			await h.stage.getByRole('button', { name: 'Close Preview' }).click();
			expect(await groupsOf(h)).toEqual([['e']]);
			await tab(h, 'Pinned').focus();
			await h.page.keyboard.press('Delete');
			expect(await groupsOf(h)).toEqual([['e']]);
			// refused
			await h.mount('DockWorkspace', { layout: 'split' }, { fns: { onclose: '(ev) => (id) => (ev("asked", id), false)' } });
			await h.stage.getByRole('button', { name: 'Close Editor' }).click();
			expect((await h.events('asked')).map((e) => e.args[0])).toEqual([['a']]);
			await expect(tab(h, 'Editor')).toHaveCount(1);
			expect(await h.events('change')).toEqual([]);
		});

		test('keepMounted is reactive: off unmounts a hidden tab at once, on keeps it from then on', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'single' });
			await tab(h, 'Preview').click();
			await tab(h, 'Editor').click();
			// the default keeps b mounted while hidden
			await expect(probe(h, 'b')).toHaveCount(1);
			await expect(probe(h, 'b')).toHaveAttribute('data-visible', 'false');
			const tabs = await h.val('tabs');
			await h.set('tabs', { ...tabs, b: { ...tabs.b, keepMounted: false } });
			await expect(probe(h, 'b')).toHaveCount(0);
			expect(await unmounts(h, 'b')).toBe(1);
			// a visible tab with keepMounted off stays while shown, and goes when hidden
			await h.set('tabs', { ...tabs, a: { ...tabs.a, keepMounted: false }, b: { ...tabs.b, keepMounted: false } });
			await expect(probe(h, 'a')).toHaveCount(1);
			await tab(h, 'Preview').click();
			await expect(probe(h, 'a')).toHaveCount(0);
			// b mounts again: a second instance, as keepMounted off asked
			await expect(probe(h, 'b')).toHaveAttribute('data-instances', '2');
			// turned on while shown: kept from then on
			await h.set('tabs', { ...tabs, a: { ...tabs.a, keepMounted: false }, b: { ...tabs.b, keepMounted: true } });
			await tab(h, 'Editor').click();
			await expect(probe(h, 'b')).toHaveCount(1);
			await expect(probe(h, 'b')).toHaveAttribute('data-visible', 'false');
			// turned on while hidden (and unmounted): mounts when shown, then stays
			await tab(h, 'Console').click();
			await expect(probe(h, 'a')).toHaveCount(0);
			await h.set('tabs', { ...tabs, a: { ...tabs.a, keepMounted: true }, b: { ...tabs.b, keepMounted: true } });
			await expect(probe(h, 'a')).toHaveCount(0);
			await tab(h, 'Editor').click();
			await tab(h, 'Console').click();
			await expect(probe(h, 'a')).toHaveCount(1);
			// mounted at first, again when shown after keepMounted off, and once more after it was turned on while hidden
			expect(await mounts(h, 'a')).toBe(3);
		});

		test('dividers: keyboard (arrows, Shift, Home, End, Enter), min sizes, pointer drag, names and values', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const sep = h.stage.getByRole('separator', { name: 'Resize Editor and Console' });
			await expect(sep).toHaveAttribute('aria-orientation', 'vertical');
			await expect(sep).toHaveAttribute('aria-valuenow', '50');
			await sep.focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(sep).toHaveAttribute('aria-valuenow', '52');
			await h.page.keyboard.press('Shift+ArrowLeft');
			await expect(sep).toHaveAttribute('aria-valuenow', '42');
			expect(((await layout(h)).root as DockSplit).sizes.map(Math.round)).toEqual([42, 58]);
			expect((await h.events('change')).at(-1)!.args[1]).toMatchObject({ type: 'resize', split: 's1' });
			// Home: the first group at its minimum (120px)
			await h.page.keyboard.press('Home');
			const min = Number(await sep.getAttribute('aria-valuemin'));
			await expect(sep).toHaveAttribute('aria-valuenow', String(min));
			expect(Math.round((await area(h, 1).boundingBox())!.width)).toBeGreaterThanOrEqual(119);
			expect(Math.round((await area(h, 1).boundingBox())!.width)).toBeLessThan(125);
			await h.page.keyboard.press('End');
			await expect(sep).toHaveAttribute('aria-valuenow', await sep.getAttribute('aria-valuemax') as string);
			expect(Math.round((await area(h, 2).boundingBox())!.width)).toBeGreaterThanOrEqual(119);
			await h.page.keyboard.press('Enter');
			await expect(sep).toHaveAttribute('aria-valuenow', '50');
			// the panel follows
			await expect(probe(h, 'a')).toHaveAttribute('data-w', String(Math.round((await area(h, 1).boundingBox())!.width)));
			// pointer: dragged far past the edge, stopped by the minimum
			const s = await center(sep);
			await h.page.mouse.move(s.x, s.y);
			await h.page.mouse.down();
			await h.page.mouse.move(s.x - 800, s.y, { steps: 6 });
			await h.page.mouse.up();
			await expect(sep).toHaveAttribute('aria-valuenow', String(min));
			const s2 = await center(sep);
			await h.page.mouse.move(s2.x, s2.y);
			await h.page.mouse.down();
			await h.page.mouse.move(s2.x + 40, s2.y, { steps: 3 });
			await h.page.mouse.up();
			expect(Number(await sep.getAttribute('aria-valuenow'))).toBeGreaterThan(min);
			await sep.dblclick();
			await expect(sep).toHaveAttribute('aria-valuenow', '50');
			// a column split's divider runs across, moved with up and down
			await h.mount('DockWorkspace', { layout: 'nested' });
			const col = h.stage.getByRole('separator', { name: 'Resize Console and Output' });
			await expect(col).toHaveAttribute('aria-orientation', 'horizontal');
			await col.focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(col).toHaveAttribute('aria-valuenow', '52');
			await h.page.keyboard.press('ArrowUp');
			await h.page.keyboard.press('ArrowUp');
			await expect(col).toHaveAttribute('aria-valuenow', '48');
			await h.page.keyboard.press('x');
			await expect(col).toHaveAttribute('aria-valuenow', '48');
			await expect(h.stage.getByRole('separator', { name: 'Resize Editor and Console' })).toHaveAttribute('aria-valuenow', '60');
		});

		test('save and restore: unknown tab ids stay in the layout, out of view, through every change', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'unknown' });
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			await expect(h.stage.getByRole('tab')).toHaveText(['Editor', 'Preview', /Console/]);
			await expect(h.stage.getByText('ghost')).toHaveCount(0);
			const sep = h.stage.getByRole('separator');
			await expect(sep).toHaveAttribute('aria-valuenow', '57');
			await sep.focus();
			await h.page.keyboard.press('Enter');
			let l = await layout(h);
			// the hidden group keeps its share; the two shown split theirs evenly
			expect((l.root as DockSplit).sizes.map(Math.round)).toEqual([35, 30, 35]);
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+PageDown');
			l = await layout(h);
			expect(await groupsOf(h)).toEqual([['ghost', 'b'], ['phantom'], ['c', 'a']]);
			// saved and loaded again: the same view
			const saved = JSON.parse(JSON.stringify(l));
			await h.mount('DockWorkspace', { layout: 'unknown' }, { props: { layout: saved }, bind: ['layout'] });
			await expect(groupTabs(h, 2)).toHaveText([/Console/, 'Editor']);
			// an old saved shape goes through migrate; garbage shows an empty workspace
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { layout: { open: ['c', 'b'] } }, bind: ['layout'], fns: { migrate: '() => (v) => ({ version: 1, root: { type: "group", id: "g1", tabs: v.open } })' } });
			await expect(h.stage.getByRole('tab')).toHaveText([/Console/, 'Preview']);
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { layout: { version: 7 } }, bind: ['layout'] });
			await expect(h.stage.getByText('No open tabs')).toBeVisible();
		});

		test('controlled: value + onchange report each change and write nothing back themselves', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split', controlled: true });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+ArrowRight');
			const ev = await h.events('change');
			expect(ev.map((e) => (e.args[1] as { type: string }).type)).toEqual(['split']);
			expect(ev[0].args[1]).toEqual({ type: 'split', tab: 'a', group: 'g1', side: 'right' });
			expect(await groupsOf(h)).toEqual([['b'], ['a'], ['c']]);
			await expect(h.stage.getByRole('tablist')).toHaveCount(3);
		});

		test('hidden tabs (no descriptor, \'constructor\' too): reorder, close and resize act on the full layout', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'hidden' });
			// an id that every object has by inheritance is not a known tab
			await expect(h.stage.getByRole('tab')).toHaveText(['Editor', 'Preview', /Console/, /Output/]);
			// s2 lost g2 from view, so the one divider is s1's, between g1 and g3
			await expect(h.stage.getByRole('separator')).toHaveCount(1);
			// Delete: the tab after it is hidden, so the next shown one takes over, and keeps the focus
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			expect(await groupsOf(h)).toEqual([['ghost', 'constructor', 'b'], ['phantom'], ['c', 'd']]);
			await expect(tab(h, 'Preview')).toBeFocused();
			let l = await layout(h);
			expect([l.active, (l.root as DockSplit).children[0]]).toEqual(['b', { type: 'group', id: 'g1', tabs: ['ghost', 'constructor', 'b'], active: 'b' }]);
			// reorder among the shown tabs, past the hidden ones
			await h.mount('DockWorkspace', { layout: 'hidden' });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Control+Shift+ArrowRight');
			expect(await groupsOf(h)).toEqual([['ghost', 'constructor', 'b', 'a'], ['phantom'], ['c', 'd']]);
			await expect(groupTabs(h, 1)).toHaveText(['Preview', 'Editor']);
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('Control+Shift+ArrowLeft');
			await expect(groupTabs(h, 1)).toHaveText(['Editor', 'Preview']);
			expect(await groupsOf(h)).toEqual([['ghost', 'constructor', 'a', 'b'], ['phantom'], ['c', 'd']]);
			// dragged: the same
			const pv = await center(tab(h, 'Preview'));
			await drag(h, tab(h, 'Editor'), pv.b.x + pv.b.width - 2, pv.y);
			await expect(groupTabs(h, 1)).toHaveText(['Preview', 'Editor']);
			expect((await groupsOf(h))[0]).toEqual(['ghost', 'constructor', 'b', 'a']);
			// the divider resizes s1; s2 (out of view) keeps its own sizes
			const sep = h.stage.getByRole('separator');
			await sep.focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(sep).toHaveAttribute('aria-valuenow', '52');
			l = await layout(h);
			expect((l.root as DockSplit).sizes.map(Math.round)).toEqual([52, 48]);
			expect(((l.root as DockSplit).children[1] as DockSplit).sizes).toEqual([50, 50]);
			expect((await h.events('change')).at(-1)!.args[1]).toMatchObject({ type: 'resize', split: 's1' });
		});

		test('Escape cancels a tab drag: no drop, the indicator goes, and later keys are not taken', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const before = await layout(h);
			const c2 = await center(area(h, 2));
			const e = await center(tab(h, 'Editor'));
			await h.page.mouse.move(e.x, e.y);
			await h.page.mouse.down();
			await h.page.mouse.move(e.x + 12, e.y, { steps: 2 });
			await h.page.mouse.move(c2.x, c2.y, { steps: 4 });
			await expect(h.stage.locator('.drop')).toHaveCount(1);
			await h.page.keyboard.press('Escape');
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			await expect(h.stage.getByTestId('dock')).not.toHaveAttribute('data-dragging', 'true');
			await h.page.mouse.move(c2.x + 5, c2.y, { steps: 2 });
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			await h.page.mouse.up();
			expect(await layout(h)).toEqual(before);
			expect((await h.events('change')).filter((x) => (x.args[1] as { type: string }).type !== 'focus')).toEqual([]);
			// the listener went with the drag: Escape reaches the page again
			await h.page.evaluate(() => { (globalThis as unknown as Record<string, number>).__esc = 0; window.addEventListener('keydown', (k) => { if (k.key === 'Escape') (globalThis as unknown as Record<string, number>).__esc++; }); });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Escape');
			expect(await h.page.evaluate(() => (globalThis as unknown as Record<string, number>).__esc)).toBe(1);
			// a press with no drag (a click) leaves no listener behind either
			await tab(h, 'Preview').click();
			await h.page.keyboard.press('Escape');
			expect(await h.page.evaluate(() => (globalThis as unknown as Record<string, number>).__esc)).toBe(2);
		});

		test('keys the content handles are left alone; F6 is the only workspace key inside a panel', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const input = h.stage.getByTestId('in-a');
			// the content takes F6 for itself (preventDefault): the workspace leaves it
			await input.evaluate((el) => el.addEventListener('keydown', (k) => { const ke = k as KeyboardEvent; if (ke.key === 'F6' && !ke.shiftKey) ke.preventDefault(); }));
			await input.focus();
			await h.page.keyboard.press('F6');
			await expect(input).toBeFocused();
			// Shift+F6 it does not handle: the workspace moves on
			await h.page.keyboard.press('Shift+F6');
			await expect(tab(h, /Console/)).toBeFocused();
			// Ctrl+PageUp/PageDown and the tab keys stay with the content
			await input.focus();
			for (const k of ['Control+PageDown', 'Control+PageUp', 'Delete', 'Alt+Shift+Enter', 'Control+Shift+ArrowRight']) {
				await h.page.keyboard.press(k);
				await expect(input).toBeFocused();
			}
			expect(await groupsOf(h)).toEqual([['a', 'b'], ['c']]);
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			// an empty workspace: F6 has nowhere to go and does nothing
			await h.mount('DockWorkspace', { layout: 'empty' });
			const errors: string[] = [];
			h.page.on('pageerror', (err) => errors.push(err.message));
			await h.stage.getByTestId('dock').dispatchEvent('keydown', { key: 'F6', bubbles: true });
			await h.stage.getByTestId('dock').dispatchEvent('keydown', { key: 'F6', shiftKey: true, bubbles: true });
			await h.stage.getByTestId('dock').dispatchEvent('keydown', { key: 'PageDown', ctrlKey: true, bubbles: true });
			expect(errors).toEqual([]);
			expect(await h.events('change')).toEqual([]);
		});

		test('one action, one onchange: Close others, Close to the right, Maximize on a tab that was not focused; a single group does not maximize', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { layout: { version: 1, root: { type: 'group', id: 'g1', tabs: ['a', 'b', 'e', 'c', 'd'], active: 'b' }, active: 'b' } }, bind: ['layout'] });
			await menu(h, 'Preview', 'Close others');
			let ev = (await h.events('change')).map((x) => x.args[1]);
			expect(ev).toEqual([{ type: 'closeMany', tabs: ['a', 'c', 'd'] }]);
			// onclose is asked once, with all of them
			expect((await h.events('close')).map((x) => x.args[0])).toEqual([['a', 'c', 'd']]);
			expect(await groupsOf(h)).toEqual([['b', 'e']]);
			// e is not closable: nothing to its right can close
			await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: 'Preview' }) }).getByRole('button', { name: 'Preview actions' }).click();
			await expect(h.page.getByRole('menuitem', { name: 'Close to the right' })).toBeDisabled();
			await h.page.keyboard.press('Escape');
			// single group: Maximize is off, and its key does nothing
			await tab(h, 'Preview').focus();
			await h.page.keyboard.press('Alt+Shift+Enter');
			expect((await h.events('change')).length).toBe(1);
			expect((await layout(h)).maximized).toBeUndefined();
			// Maximize on the other group's tab: focus and maximize in one change
			await h.mount('DockWorkspace', { layout: 'split' });
			await menu(h, 'Console', 'Maximize');
			ev = (await h.events('change')).map((x) => x.args[1]);
			expect(ev).toEqual([{ type: 'maximize', group: 'g2', tab: 'c' }]);
			const l = await layout(h);
			expect([l.active, l.maximized]).toEqual(['c', 'g2']);
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			// Close to the right of a tab with several after it
			await h.mount('DockWorkspace', { layout: 'single' });
			await menu(h, 'Editor', 'Close to the right');
			expect((await h.events('change')).map((x) => x.args[1])).toEqual([{ type: 'closeMany', tabs: ['b', 'c'] }]);
		});

		test('a controlled parent that ignores onchange: every change is reported, nothing moves, focus stays on a tab', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split', frozen: true });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+ArrowRight');
			await h.page.keyboard.press('Control+Shift+ArrowRight');
			await h.page.keyboard.press('Alt+Shift+Enter');
			await h.page.keyboard.press('Delete');
			const sep = h.stage.getByRole('separator');
			await sep.focus();
			await h.page.keyboard.press('ArrowRight');
			expect((await h.events('change')).map((x) => (x.args[1] as { type: string }).type)).toEqual(['split', 'move', 'maximize', 'close', 'resize']);
			expect(await groupsOf(h)).toEqual([['a', 'b'], ['c']]);
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			await expect(groupTabs(h, 1)).toHaveText(['Editor', 'Preview']);
			await expect(sep).toHaveAttribute('aria-valuenow', '50');
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await expect(tab(h, 'Editor')).toBeFocused();
			await expect(probe(h, 'a')).toHaveAttribute('data-instances', '1');
		});

		test('collapse: below collapseBelow one page shows the focused tab, All tabs switches; the layout is kept and comes back with no remount', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'nested' }, { props: { narrow: false, collapsed: false, actions: true }, bind: ['layout', 'tabs', 'narrow', 'collapsed'] });
			await h.stage.getByTestId('in-a').fill('kept');
			const before = await layout(h);
			expect(await h.val('collapsed')).toBe(false);
			expect(await h.events('collapse')).toEqual([]);
			await h.set('narrow', true);
			const dock = h.stage.getByTestId('dock');
			await expect(dock).toHaveAttribute('data-collapsed', 'true');
			await expect.poll(() => h.val('collapsed')).toBe(true);
			expect((await h.events('collapse')).map((e) => e.args[0])).toEqual([true]);
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			// one page: the focused tab alone, in its own group (the group actions get that group's id)
			await expect(h.stage.getByRole('tab')).toHaveText(['Editor']);
			await expect(h.stage.getByRole('button', { name: /^New tab in/ })).toHaveCount(1);
			await h.stage.getByTestId('add-g1').click();
			expect((await h.events('add')).map((e) => e.args[0])).toEqual(['g1']);
			await expect(h.stage.getByRole('separator')).toHaveCount(0);
			await expect(probe(h, 'a')).toHaveAttribute('data-visible', 'true');
			await expect(probe(h, 'c')).toHaveAttribute('data-visible', 'false');
			const pa = (await h.stage.locator('[data-panel="a"]').boundingBox())!, ca = (await area(h, 1).boundingBox())!;
			expect(Math.abs(pa.width - ca.width)).toBeLessThan(1.5);
			expect(await layout(h)).toEqual(before);
			expect(await h.events('change')).toEqual([]);
			// All tabs lists every shown tab in layout order, the focused one checked
			const all = h.stage.getByRole('button', { name: 'All tabs' });
			await all.click();
			const items = h.page.getByRole('menu').getByRole('menuitemcheckbox');
			await expect(items).toHaveText([/Editor/, /Preview/, /Console/, /Output/, /Pinned/]);
			await expect(items.first()).toHaveAttribute('aria-checked', 'true');
			const found = await h.axe({ include: 'page' });
			expect(found, formatAxe(found)).toEqual([]);
			await items.nth(2).click();
			await expect(h.stage.getByRole('tab')).toHaveText([/Console/]);
			await expect(tab(h, /Console/)).toBeFocused();
			await expect(probe(h, 'c')).toHaveAttribute('data-visible', 'true');
			await expect(probe(h, 'a')).toHaveAttribute('data-visible', 'false');
			await expect(h.stage.getByTestId('add-g2')).toHaveCount(1);
			// a pick while collapsed is one focus change, as on a wide screen
			expect(await layout(h)).toEqual({ ...before, active: 'c' });
			expect((await h.events('change')).map((x) => x.args[1])).toEqual([{ type: 'focus', tab: 'c' }]);
			// the arrows and Ctrl+PageDown go through every tab
			await h.page.keyboard.press('ArrowRight');
			await expect(tab(h, /Output/)).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('End');
			await expect(tab(h, 'Pinned')).toBeFocused();
			await h.page.keyboard.press('Control+PageDown');
			await expect(tab(h, 'Editor')).toBeFocused();
			await h.page.keyboard.press('ArrowLeft');
			await expect(tab(h, 'Pinned')).toBeFocused();
			await h.page.keyboard.press('Home');
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowRight');
			await expect(tab(h, /Console/)).toBeFocused();
			// the menu has no moves that need panes, and their keys do nothing; Close others covers every tab
			await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: /Console/ }) }).getByRole('button', { name: 'Console actions' }).click();
			await expect(h.page.getByRole('menu').getByRole('menuitem')).toHaveText([/Close others/, /Close to the right/, /^\s*Close\s+Del/]);
			await h.page.keyboard.press('Escape');
			await tab(h, /Console/).focus();
			// going through the tabs set each group's current tab; nothing else changed
			const nav = await layout(h);
			for (const k of ['Alt+Shift+ArrowRight', 'Alt+Shift+PageDown', 'Alt+Shift+Enter', 'Control+Shift+ArrowLeft']) await h.page.keyboard.press(k);
			expect(await layout(h)).toEqual(nav);
			const e = await center(tab(h, /Console/));
			await drag(h, tab(h, /Console/), e.x + 200, e.y + 150);
			expect(await layout(h)).toEqual(nav);
			const found2 = await h.axe();
			expect(found2, formatAxe(found2)).toEqual([]);
			// wide again: expanding changes nothing; each content still its first instance
			const atNarrow = await layout(h);
			const changes = (await h.events('change')).length;
			await h.set('narrow', false);
			await expect(dock).toHaveAttribute('data-collapsed', 'false');
			await expect.poll(() => h.val('collapsed')).toBe(false);
			expect((await h.events('collapse')).map((x) => x.args[0])).toEqual([true, false]);
			await expect(h.stage.getByRole('tablist')).toHaveCount(3);
			expect(await layout(h)).toEqual(atNarrow);
			expect((await h.events('change')).length).toBe(changes);
			expect(await groupsOf(h)).toEqual([['a', 'b'], ['c'], ['d', 'e']]);
			for (const id of ['a', 'c', 'd']) await expect(probe(h, id)).toHaveAttribute('data-instances', '1');
			expect(await mounts(h, 'a')).toBe(1);
			expect(await unmounts(h, 'a')).toBe(0);
			await expect(h.stage.getByTestId('in-a')).toHaveValue('kept');
			// Close others while collapsed closes every other closable tab, whatever its group
			await h.set('narrow', true);
			await h.stage.locator('.tab').filter({ has: h.page.getByRole('tab', { name: /Console/ }) }).getByRole('button', { name: 'Console actions' }).click();
			await h.page.getByRole('menuitem', { name: 'Close others' }).click();
			expect(await groupsOf(h)).toEqual([['c'], ['e']]);
			// collapseBelow 0 never collapses; a custom width does
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { narrow: true, collapseBelow: 0 } });
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { collapseBelow: 2000 } });
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			expect((await h.events('collapse')).map((x) => x.args[0])).toEqual([true]);
			// an empty workspace collapsed: still its empty group, no All tabs
			await h.mount('DockWorkspace', { layout: 'empty' }, { props: { narrow: true } });
			await expect(h.stage.getByText('No open tabs')).toBeVisible();
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { narrow: true, layout: { version: 1, root: { type: 'group', id: 'g1', tabs: ['a'], active: 'a' }, active: 'a' } }, bind: ['layout'] });
			await expect(h.stage.getByRole('button', { name: 'All tabs' })).toHaveCount(0);
		});

		test('tab overflow: the strip scrolls, All tabs lists every tab with marks, and choosing one shows it', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'single' });
			await expect(h.stage.getByRole('button', { name: 'All tabs' })).toHaveCount(0);
			const tabs = await h.val('tabs');
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { tabs: manyTabs(tabs), layout: { version: 1, root: { type: 'group', id: 'g1', tabs: MANY, active: 'a' }, active: 'a' } }, bind: ['layout'] });
			const all = h.stage.getByRole('button', { name: 'All tabs' });
			await expect(all).toHaveCount(1);
			expect(await inStrip(h, 'Document number 12')).toBe(false);
			await all.click();
			const items = h.page.getByRole('menu').getByRole('menuitemcheckbox');
			await expect(items).toHaveCount(17);
			await expect(items.first()).toHaveAttribute('aria-checked', 'true');
			await expect(items.nth(1)).toHaveAttribute('aria-checked', 'false');
			await expect(items.nth(2)).toContainText('Unsaved');
			await expect(items.nth(3)).toContainText('Busy');
			const found = await h.axe({ include: 'page' });
			expect(found, formatAxe(found)).toEqual([]);
			await items.last().click();
			await expect(tab(h, 'Document number 12')).toHaveAttribute('aria-selected', 'true');
			await expect(tab(h, 'Document number 12')).toBeFocused();
			await expect.poll(() => inStrip(h, 'Document number 12')).toBe(true);
			expect((await layout(h)).active).toBe('t12');
			// the keyboard keeps the focused tab in view
			await h.page.keyboard.press('Home');
			await expect(tab(h, 'Editor')).toBeFocused();
			await expect.poll(() => inStrip(h, 'Editor')).toBe(true);
			expect(await inStrip(h, 'Document number 12')).toBe(false);
			await h.page.keyboard.press('ArrowLeft');
			await expect(tab(h, 'Document number 12')).toBeFocused();
			await expect.poll(() => inStrip(h, 'Document number 12')).toBe(true);
			await h.page.keyboard.press('Control+PageDown');
			await expect.poll(() => inStrip(h, 'Editor')).toBe(true);
			// fewer tabs again: no button
			await h.set('layout', { version: 1, root: { type: 'group', id: 'g1', tabs: ['a', 'b'], active: 'a' }, active: 'a' });
			await expect(all).toHaveCount(0);
		});

		test('drop previews: the half for an edge, the whole area for a stack, a marker in the strip; cleared on drop', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const e = await center(tab(h, 'Editor'));
			await h.page.mouse.move(e.x, e.y);
			await h.page.mouse.down();
			await h.page.mouse.move(e.x + 12, e.y, { steps: 2 });
			const a2 = (await area(h, 2).boundingBox())!;
			const drop = h.stage.locator('.drop');
			const near = async (want: { x: number; y: number; width: number; height: number }) => {
				const d = (await drop.boundingBox())!;
				for (const k of ['x', 'y', 'width', 'height'] as const) expect(Math.abs(d[k] - want[k]), k).toBeLessThan(2.5);
			};
			const sides = { left: [a2.x + 6, a2.y + a2.height / 2], right: [a2.x + a2.width - 6, a2.y + a2.height / 2], top: [a2.x + a2.width / 2, a2.y + 6], bottom: [a2.x + a2.width / 2, a2.y + a2.height - 6] } as const;
			for (const [side, [x, y]] of Object.entries(sides)) {
				await h.page.mouse.move(x, y, { steps: 3 });
				await expect(drop).toHaveAttribute('data-kind', side);
				const half = { left: { ...a2, width: a2.width / 2 }, right: { ...a2, x: a2.x + a2.width / 2, width: a2.width / 2 }, top: { ...a2, height: a2.height / 2 }, bottom: { ...a2, y: a2.y + a2.height / 2, height: a2.height / 2 } }[side]!;
				await expect.poll(async () => { try { await near(half); return true; } catch { return false; } }).toBe(true);
			}
			await h.page.mouse.move(a2.x + a2.width / 2, a2.y + a2.height / 2, { steps: 3 });
			await expect(drop).toHaveAttribute('data-kind', 'stack');
			await expect.poll(async () => { try { await near(a2); return true; } catch { return false; } }).toBe(true);
			// over the other strip: an insertion marker, no region
			const c = await center(tab(h, /Console/));
			await h.page.mouse.move(c.x - c.b.width / 2 + 3, c.y, { steps: 3 });
			await expect(drop).toHaveCount(0);
			await expect(h.stage.locator('.tab[data-drop="before"]')).toHaveCount(1);
			await h.page.mouse.up();
			await expect(h.stage.locator('.tab[data-drop]')).toHaveCount(0);
			await expect(drop).toHaveCount(0);
			expect(await groupsOf(h)).toEqual([['b'], ['a', 'c']]);
		});

		test('announcements: moves, splits, maximize, restore and close, politely; none for a change a parent refused', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			await tab(h, 'Editor').focus();
			const steps: [string, string][] = [
				['Control+Shift+ArrowRight', 'Editor moved to position 2 of 2'],
				['Alt+Shift+PageDown', 'Editor moved to tab group 2'],
				['Alt+Shift+ArrowDown', 'Editor moved to a new pane below'],
				['Alt+Shift+Enter', 'Tab group of Editor maximized'],
				['Alt+Shift+Enter', 'All tab groups restored'],
				['Delete', 'Editor closed']
			];
			for (const [k, said] of steps) {
				await tab(h, 'Editor').focus();
				await h.page.keyboard.press(k);
				await expect(live(h)).toHaveText(said);
			}
			await expect(live(h)).toHaveAttribute('aria-live', 'polite');
			// several closed by one action
			await h.mount('DockWorkspace', { layout: 'single' });
			await menu(h, 'Editor', 'Close to the right');
			await expect(live(h)).toHaveText('2 tabs closed');
			// dragged onto another group's content: stacked there
			await h.mount('DockWorkspace', { layout: 'split' });
			const c2 = await center(area(h, 2));
			await drag(h, tab(h, 'Editor'), c2.x, c2.y);
			await expect(live(h)).toHaveText('Editor moved to tab group 2');
			// French
			await h.mount('DockWorkspace', { layout: 'split', labels: true });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+ArrowRight');
			await expect(live(h)).toHaveText('Editor déplacé dans un nouveau volet à droite');
			await h.page.keyboard.press('Control+Shift+ArrowLeft');
			await h.page.keyboard.press('Delete');
			await expect(live(h)).toHaveText('Editor fermé');
			// a parent that ignores onchange: nothing happened, nothing is said
			await h.mount('DockWorkspace', { layout: 'split', frozen: true });
			await live(h).evaluate((el) => (el.textContent = 'before'));
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await h.page.keyboard.press('Alt+Shift+ArrowRight');
			// announcements wait one tick after the change; a frame later every one of them has run
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => setTimeout(res))));
			await expect(live(h)).toHaveText('before');
		});

		test('onclose: once per action with every tab, a promise can refuse or allow, repeats wait, a rejection keeps the tabs', async ({ h }) => {
			const fns = { onclose: '(ev) => (ids) => new Promise((res, rej) => { ev("asked", ids); globalThis.__answer = { res, rej }; })' };
			await h.mount('DockWorkspace', { layout: 'single' }, { fns });
			const answer = (how: 'res' | 'rej', v?: unknown) => h.page.evaluate(([k, x]) => (globalThis as unknown as { __answer: Record<string, (v: unknown) => void> }).__answer[k as string](x), [how, v] as const);
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await h.page.keyboard.press('Delete');
			await h.stage.getByRole('button', { name: 'Close Editor' }).click({ force: true });
			expect((await h.events('asked')).map((e) => e.args[0])).toEqual([['a']]);
			await answer('res', false);
			await expect(tab(h, 'Editor')).toHaveCount(1);
			// asked again once the answer came; this time yes
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			expect((await h.events('asked')).length).toBe(2);
			await answer('res', true);
			await expect(tab(h, 'Editor')).toHaveCount(0);
			expect(await groupsOf(h)).toEqual([['b', 'c']]);
			await expect(tab(h, 'Preview')).toBeFocused();
			// a rejection keeps the tab
			await h.page.keyboard.press('Delete');
			await answer('rej', 'no');
			await expect(tab(h, 'Preview')).toHaveCount(1);
			// undefined means yes
			await h.page.keyboard.press('Delete');
			await answer('res');
			await expect(tab(h, 'Preview')).toHaveCount(0);
			// a middle click closes a closable tab, through onclose; not a pinned one
			await h.mount('DockWorkspace', { layout: 'nested' });
			await tab(h, 'Preview').click({ button: 'middle' });
			expect((await h.events('close')).map((e) => e.args[0])).toEqual([['b']]);
			await expect(tab(h, 'Preview')).toHaveCount(0);
			await tab(h, 'Pinned').click({ button: 'middle' });
			await expect(tab(h, 'Pinned')).toHaveCount(1);
			expect((await h.events('close')).length).toBe(1);
		});

		test('the instance focus(): a tab or its panel, waiting for a tab the app just opened', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const call = (id: string, where?: string) => h.page.evaluate(([i, w]) => (globalThis as unknown as { __dock: { focus: (i: string, w?: string) => Promise<boolean> } }).__dock.focus(i, w), [id, where] as const);
			expect(await call('b')).toBe(true);
			await expect(tab(h, 'Preview')).toBeFocused();
			expect((await layout(h)).active).toBe('b');
			expect(await call('c', 'panel')).toBe(true);
			await expect(h.stage.locator('[data-panel="c"]')).toBeFocused();
			// opened by the app, then focused at once: it waits for the render
			const l = await layout(h);
			const opened = { ...l, root: { ...l.root, children: [(l.root as DockSplit).children[0], { type: 'group', id: 'g2', tabs: ['c', 'd'], active: 'd' }] }, active: 'd' };
			const got = await h.page.evaluate(async (next) => {
				const w = globalThis as unknown as { __h: { set: (k: string, v: unknown) => void }; __dock: { focus: (i: string, w?: string) => Promise<boolean> } };
				w.__h.set('layout', next);
				return w.__dock.focus('d', 'panel');
			}, opened);
			expect(got).toBe(true);
			await expect(h.stage.locator('[data-panel="d"]')).toBeFocused();
			// not there: false
			expect(await call('nope')).toBe(false);
		});

		test('the empty snippet replaces the text; groupActions sit after the tabs and stay in view when they overflow', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'empty' }, { props: { customEmpty: true } });
			await expect(h.stage.getByTestId('custom-empty')).toHaveText('Open a file to start');
			await expect(h.stage.getByText('No open tabs')).toHaveCount(0);
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { actions: true } });
			await expect(h.stage.getByRole('button', { name: /^New tab in/ })).toHaveCount(2);
			await h.stage.getByTestId('add-g2').click();
			expect((await h.events('add')).map((e) => e.args[0])).toEqual(['g2']);
			const tabs = await h.val('tabs');
			await h.mount('DockWorkspace', { layout: 'single' }, { props: { actions: true, tabs: manyTabs(tabs), layout: { version: 1, root: { type: 'group', id: 'g1', tabs: MANY, active: 'a' }, active: 'a' } }, bind: ['layout'] });
			const plus = (await h.stage.getByTestId('add-g1').boundingBox())!, allB = (await h.stage.getByRole('button', { name: 'All tabs' }).boundingBox())!, strip = (await h.stage.locator('.strip').boundingBox())!;
			expect(plus.x + plus.width).toBeLessThanOrEqual(allB.x + 1);
			expect(allB.x + allB.width).toBeLessThanOrEqual(strip.x + strip.width + 1);
			const found = await h.axe();
			expect(found, formatAxe(found)).toEqual([]);
		});

		test('drops from outside: previews and targets for a stack, a split and a strip index; acceptDrop filters; inside drags never come here', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'unknown' });
			/** A native drag from outside: dragenter/dragover at (x, y), then drop or dragleave. */
			const native = (x: number, y: number, end: 'drop' | 'leave' | 'none', type = 'text/plain') => h.page.evaluate(([px, py, e, t]) => {
				const dt = new DataTransfer();
				dt.setData(t as string, 'row-7');
				const at = document.elementFromPoint(px as number, py as number)!;
				const opts = { bubbles: true, cancelable: true, clientX: px as number, clientY: py as number, dataTransfer: dt };
				at.dispatchEvent(new DragEvent('dragenter', opts));
				const over = at.dispatchEvent(new DragEvent('dragover', opts));
				if (e === 'drop') at.dispatchEvent(new DragEvent('drop', opts));
				if (e === 'leave') at.dispatchEvent(new DragEvent('dragleave', { ...opts, relatedTarget: document.body }));
				return !over; // prevented: taken
			}, [x, y, end, type] as const);
			const a2 = (await area(h, 2).boundingBox())!;
			// over the middle: the stack preview covers the content area
			expect(await native(a2.x + a2.width / 2, a2.y + a2.height / 2, 'none')).toBe(true);
			await expect(h.stage.locator('.drop')).toHaveAttribute('data-kind', 'stack');
			await native(a2.x + a2.width / 2, a2.y + a2.height / 2, 'leave');
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			await native(a2.x + a2.width / 2, a2.y + a2.height / 2, 'drop');
			await native(a2.x + a2.width - 5, a2.y + a2.height / 2, 'none');
			await expect(h.stage.locator('.drop')).toHaveAttribute('data-kind', 'right');
			await native(a2.x + a2.width - 5, a2.y + a2.height / 2, 'drop');
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			// on the first strip, before Preview: index 2 in the layout's group (after the hidden ghost)
			const pv = await center(tab(h, 'Preview'));
			await native(pv.b.x + 3, pv.y, 'none');
			await expect(h.stage.locator('.tab[data-drop="before"]')).toHaveCount(1);
			await native(pv.b.x + 3, pv.y, 'drop');
			await expect(h.stage.locator('.tab[data-drop]')).toHaveCount(0);
			expect((await h.events('dropitem')).map((e) => e.args)).toEqual([
				['row-7', { group: 'g2' }],
				['row-7', { group: 'g2', side: 'right' }],
				['row-7', { group: 'g1', index: 2 }]
			]);
			expect(await h.events('change')).toEqual([]);
			// acceptDrop: other types show nothing and are not taken
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { accept: 'application/x-row' } });
			const b2 = (await area(h, 2).boundingBox())!;
			expect(await native(b2.x + b2.width / 2, b2.y + b2.height / 2, 'drop')).toBe(false);
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			expect(await native(b2.x + b2.width / 2, b2.y + b2.height / 2, 'drop', 'application/x-row')).toBe(true);
			expect((await h.events('dropitem')).map((e) => e.args[1])).toEqual([{ group: 'g2' }]);
			// collapsed: an edge is a stack (no panes to split into)
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { narrow: true } });
			const c1 = (await area(h, 1).boundingBox())!;
			await native(c1.x + 4, c1.y + c1.height / 2, 'drop');
			expect((await h.events('dropitem')).map((e) => e.args[1])).toEqual([{ group: 'g1' }]);
			// collapsed, the strip holds the current tab alone: before it, or after it, in its layout group (ghost is hidden)
			await h.mount('DockWorkspace', { layout: 'unknown' }, { props: { narrow: true } });
			const only = (await h.stage.locator('.tab').first().boundingBox())!;
			await native(only.x + 3, only.y + only.height / 2, 'drop');
			const list = (await h.stage.locator('.list').first().boundingBox())!;
			await native(list.x + list.width - 4, only.y + only.height / 2, 'drop');
			expect((await h.events('dropitem')).map((e) => e.args[1])).toEqual([{ group: 'g1', index: 0 }, { group: 'g1', index: 1 }]);
		});

		test('drops from outside leave alone: drags that start in a panel, drags the content takes, inputs; with no ondropitem nothing is taken', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			/** A native drag: optionally a dragstart on `from`, then dragover and drop at the element under (x, y). Returns whether it was taken. */
			const native = (x: number, y: number, from?: string) => h.page.evaluate(([px, py, f]) => {
				const dt = new DataTransfer();
				dt.setData('text/plain', 'hello');
				const opts = { bubbles: true, cancelable: true, clientX: px as number, clientY: py as number, dataTransfer: dt };
				if (f) document.querySelector(f as string)!.dispatchEvent(new DragEvent('dragstart', opts));
				const at = document.elementFromPoint(px as number, py as number)!;
				const over = at.dispatchEvent(new DragEvent('dragover', opts));
				at.dispatchEvent(new DragEvent('drop', opts));
				if (f) window.dispatchEvent(new DragEvent('dragend', opts));
				return !over;
			}, [x, y, from] as const);
			const c2 = await center(area(h, 2));
			// a drag that starts in a panel's content (selected text, a link) is not an outside drop
			expect(await native(c2.x, c2.y, '[data-testid="c-a"]')).toBe(false);
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			// once it ended, drags from outside are taken again
			expect(await native(c2.x, c2.y)).toBe(true);
			// content that handles the drag itself (preventDefault) keeps it
			await h.stage.locator('[data-panel="c"]').evaluate((el) => el.addEventListener('dragover', (e) => e.preventDefault()));
			await h.stage.locator('[data-panel="c"]').evaluate((el) => el.addEventListener('drop', (e) => e.preventDefault()));
			expect(await native(c2.x, c2.y)).toBe(true);
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			// a text drop into an input is the input's
			const input = await center(h.stage.getByTestId('in-a'));
			expect(await native(input.x, input.y)).toBe(false);
			expect((await h.events('dropitem')).map((e) => e.args[1])).toEqual([{ group: 'g2' }]);
			// no ondropitem: nothing is taken, so a drop handler on the page still gets the drop
			await h.mount('DockWorkspace', { layout: 'split' }, { omit: ['ondrop'] });
			await h.page.evaluate(() => { (globalThis as unknown as { __pageDrop: number }).__pageDrop = 0; document.addEventListener('drop', (e) => { if (!e.defaultPrevented) (globalThis as unknown as { __pageDrop: number }).__pageDrop++; }, { once: true }); });
			const d2 = await center(area(h, 2));
			expect(await native(d2.x, d2.y)).toBe(false);
			expect(await h.page.evaluate(() => (globalThis as unknown as { __pageDrop: number }).__pageDrop)).toBe(1);
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			// a preview left by a drag that ended elsewhere (over an iframe, outside the window) is cleared
			await h.mount('DockWorkspace', { layout: 'split' });
			const e2 = await center(area(h, 2));
			await h.page.evaluate(([x, y]) => {
				const dt = new DataTransfer();
				dt.setData('text/plain', 'x');
				document.elementFromPoint(x, y)!.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
			}, [e2.x, e2.y] as const);
			await expect(h.stage.locator('.drop')).toHaveCount(1);
			await h.page.evaluate(() => document.body.dispatchEvent(new DragEvent('dragleave', { bubbles: true, relatedTarget: null })));
			await expect(h.stage.locator('.drop')).toHaveCount(0);
			await h.page.evaluate(([x, y]) => {
				const dt = new DataTransfer();
				document.elementFromPoint(x, y)!.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: dt }));
			}, [e2.x, e2.y] as const);
			await expect(h.stage.locator('.drop')).toHaveCount(1);
			await h.page.evaluate(() => window.dispatchEvent(new DragEvent('dragend')));
			await expect(h.stage.locator('.drop')).toHaveCount(0);
		});

		test('close races: the descriptor or the tab goes while onclose is pending, an unmount, a thenable; a middle click on ⋯ does not close', async ({ h }) => {
			const errors: string[] = [];
			h.page.on('pageerror', (err) => errors.push(err.message));
			const fns = { onclose: '(ev) => (ids) => new Promise((res) => { ev("asked", ids); globalThis.__answer = res; })' };
			const answer = (v: unknown) => h.page.evaluate((x) => (globalThis as unknown as { __answer: (v: unknown) => void }).__answer(x), v);
			// the descriptor removed while pending: nothing closes, nothing breaks
			await h.mount('DockWorkspace', { layout: 'single' }, { fns });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			const tabs = await h.val('tabs');
			const { a: _a, ...rest } = tabs;
			void _a;
			await h.set('tabs', rest);
			await expect(tab(h, 'Editor')).toHaveCount(0);
			await answer(true);
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => setTimeout(res))));
			expect(await groupsOf(h)).toEqual([['a', 'b', 'c']]);
			expect((await h.events('change')).filter((e) => (e.args[1] as { type: string }).type !== 'focus')).toEqual([]);
			// the tab closed and opened again by the app while pending: the old answer does not close the new one
			await h.mount('DockWorkspace', { layout: 'single' }, { fns });
			const full = await layout(h);
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await h.set('layout', { version: 1, root: { type: 'group', id: 'g1', tabs: ['b', 'c'], active: 'b' }, active: 'b' });
			await expect(tab(h, 'Editor')).toHaveCount(0);
			await h.set('layout', full);
			await expect(tab(h, 'Editor')).toHaveCount(1);
			await answer(true);
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => setTimeout(res))));
			await expect(tab(h, 'Editor')).toHaveCount(1);
			// and it can be closed again at once (no stale pending entry)
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			expect((await h.events('asked')).length).toBe(2);
			// unmounted while pending: the answer does nothing
			await h.mount('DockWorkspace', { layout: 'single' }, { fns });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await h.clear();
			await answer(true);
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => setTimeout(res))));
			// a thenable counts as a promise: repeats wait for it
			await h.mount('DockWorkspace', { layout: 'single' }, { fns: { onclose: '(ev) => (ids) => ({ then(res) { ev("asked", ids); globalThis.__answer = res; } })' } });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Delete');
			await h.page.keyboard.press('Delete');
			expect((await h.events('asked')).length).toBe(1);
			await answer(true);
			await expect(tab(h, 'Editor')).toHaveCount(0);
			// a middle click on the ⋯ or close button is not a middle click on the tab
			await h.mount('DockWorkspace', { layout: 'single' });
			await h.stage.getByRole('button', { name: 'Preview actions' }).click({ button: 'middle', force: true });
			await h.stage.getByRole('button', { name: 'Close Preview' }).click({ button: 'middle', force: true });
			await expect(tab(h, 'Preview')).toHaveCount(1);
			expect(await h.events('close')).toEqual([]);
			expect(errors).toEqual([]);
		});

		test('collapse: maximized survives; the initial collapsed is the first guess; the border-box threshold, its margin, and collapseBelow at runtime', async ({ h }) => {
			// maximized g1: collapse, switch, expand: only active changes
			const maxed = { ...structuredClone(DOCK_LAYOUTS.split), maximized: 'g1' };
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { layout: maxed, narrow: false, collapsed: false }, bind: ['layout', 'tabs', 'narrow', 'collapsed'] });
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			await h.set('narrow', true);
			await expect(h.stage.getByTestId('dock')).toHaveAttribute('data-collapsed', 'true');
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await h.page.getByRole('menuitemcheckbox', { name: /Preview/ }).click();
			await expect(tab(h, 'Preview')).toBeFocused();
			const picked = await layout(h);
			expect([picked.active, picked.maximized, (picked.root as DockSplit).children[0]]).toEqual(['b', 'g1', { type: 'group', id: 'g1', tabs: ['a', 'b'], active: 'b' }]);
			// a tab outside the maximized group: focused, and the maximize still stays
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await h.page.getByRole('menuitemcheckbox', { name: /Console/ }).click();
			await expect(tab(h, /Console/)).toBeFocused();
			expect(await layout(h)).toMatchObject({ active: 'c', maximized: 'g1' });
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await h.page.getByRole('menuitemcheckbox', { name: /Preview/ }).click();
			expect((await h.events('change')).map((e) => e.args[1])).toEqual([{ type: 'focus', tab: 'b' }, { type: 'focus', tab: 'c' }, { type: 'focus', tab: 'b' }]);
			await h.set('narrow', false);
			await expect(h.stage.getByTestId('dock')).toHaveAttribute('data-collapsed', 'false');
			expect(await layout(h)).toEqual(picked);
			expect((await h.events('change')).length).toBe(3);
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			// the app's initial collapsed: a guess until measured; wide, it expands and reports it once
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { collapsed: true }, bind: ['layout', 'tabs', 'collapsed'] });
			await expect(h.stage.getByRole('tablist')).toHaveCount(2);
			await expect.poll(async () => (await h.events('collapse')).map((e) => e.args[0])).toEqual([false]);
			// narrow and guessed right: nothing to report
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { collapsed: true, narrow: true }, bind: ['layout', 'tabs', 'collapsed'] });
			await expect(h.stage.getByRole('tablist')).toHaveCount(1);
			await expect(h.stage.getByTestId('dock')).toHaveAttribute('data-collapsed', 'true');
			expect(await h.events('collapse')).toEqual([]);
			// the app writing the binding is put back
			await h.set('collapsed', false);
			await expect.poll(() => h.val('collapsed')).toBe(true);
			await expect(h.stage.getByTestId('dock')).toHaveAttribute('data-collapsed', 'true');
			// the threshold is the border box: 399 collapses, 400 does not; back up, it takes collapseBelow + 8 to expand
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { collapseBelow: 400, collapsed: false }, bind: ['layout', 'tabs', 'collapsed', 'collapseBelow'] });
			const dock = h.stage.getByTestId('dock');
			const width = (px: number) => h.stage.getByTestId('frame').evaluate((el, w) => ((el as HTMLElement).style.width = `${w}px`), px);
			await width(401);
			await expect(dock).toHaveAttribute('data-collapsed', 'false');
			await width(400);
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
			await expect(dock).toHaveAttribute('data-collapsed', 'false');
			expect(await h.events('collapse')).toEqual([]);
			await width(399);
			await expect(dock).toHaveAttribute('data-collapsed', 'true');
			await width(405);
			await h.page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res))));
			await expect(dock).toHaveAttribute('data-collapsed', 'true');
			await width(408);
			await expect(dock).toHaveAttribute('data-collapsed', 'false');
			expect((await h.events('collapse')).map((e) => e.args[0])).toEqual([true, false]);
			// collapseBelow changed at runtime
			await h.set('collapseBelow', 900);
			await expect(dock).toHaveAttribute('data-collapsed', 'true');
			await h.set('collapseBelow', 0);
			await expect(dock).toHaveAttribute('data-collapsed', 'false');
			expect((await h.events('collapse')).map((e) => e.args[0])).toEqual([true, false, true, false]);
		});

		test('collapsed follows the layout\'s active: Back and Forward show the matching tab; a parent that ignores a pick keeps its own', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'nested' }, { props: { narrow: true } });
			const base = await layout(h);
			for (const [a, name] of [['c', /Console/], ['a', 'Editor'], ['c', /Console/], ['d', /Output/], ['a', 'Editor']] as const) {
				await h.set('layout', { ...base, active: a });
				await expect(h.stage.getByRole('tab')).toHaveText([name]);
				await expect(probe(h, a)).toHaveAttribute('data-visible', 'true');
			}
			expect(await h.events('change')).toEqual([]);
			// frozen: the pick is reported, the parent keeps its active, and that is what shows
			await h.mount('DockWorkspace', { layout: 'split', frozen: true }, { props: { narrow: true } });
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			await h.page.getByRole('menuitemcheckbox', { name: /Console/ }).click();
			expect((await h.events('change')).map((e) => e.args[1])).toEqual([{ type: 'focus', tab: 'c' }]);
			await expect(h.stage.getByRole('tab')).toHaveText(['Editor']);
			await expect(probe(h, 'a')).toHaveAttribute('data-visible', 'true');
		});

		test('a tab the app opens and focuses at once: its panel is never hidden again once placed, and keeps the focus', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' });
			const l = await layout(h);
			// d opens in a new group split off g2: a new content area to measure
			const opened = { ...l, root: { ...l.root, children: [(l.root as DockSplit).children[0], { type: 'split', id: 's2', dir: 'column', sizes: [50, 50], children: [{ type: 'group', id: 'g2', tabs: ['c'], active: 'c' }, { type: 'group', id: 'g3', tabs: ['d'], active: 'd' }] }] }, active: 'd' };
			const got = await h.page.evaluate(async (next) => {
				const w = globalThis as unknown as { __h: { set: (k: string, v: unknown) => void }; __dock: { focus: (i: string, w?: string) => Promise<boolean> }; __hidden: string[] };
				w.__hidden = [];
				// every data-placed change of every panel, over the whole sequence
				const root = document.querySelector('[data-testid="dock"]')!;
				new MutationObserver((ms) => { for (const m of ms) { const el = m.target as HTMLElement; if (el.dataset.placed === 'false' && m.oldValue === 'true') w.__hidden.push(el.dataset.panel!); } })
					.observe(root, { subtree: true, attributes: true, attributeFilter: ['data-placed'], attributeOldValue: true });
				w.__h.set('layout', next);
				return w.__dock.focus('d', 'panel');
			}, opened);
			expect(got).toBe(true);
			const inPanel = () => h.page.evaluate(() => !!document.activeElement?.closest('[data-panel="d"]'));
			expect(await inPanel()).toBe(true);
			await h.page.waitForTimeout(500);
			expect(await inPanel()).toBe(true);
			// the same while dividers and groups move: resize, then move a tab around; no panel is hidden on the way
			const sep = h.stage.getByRole('separator').first();
			await sep.focus();
			await h.page.keyboard.press('End');
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+ArrowDown');
			await h.page.keyboard.press('Alt+Shift+PageDown');
			expect(await h.page.evaluate(() => (globalThis as unknown as { __hidden: string[] }).__hidden)).toEqual([]);
			await expect(h.stage.locator('[data-panel][data-placed="false"]')).toHaveCount(0);
		});

		test('drags that start in a panel: taken only when acceptDrop says so for inside drags', async ({ h }) => {
			const native = (x: number, y: number) => h.page.evaluate(async ([px, py]) => {
				const dt = new DataTransfer();
				dt.setData('text/plain', 'row-3');
				const opts = { bubbles: true, cancelable: true, clientX: px, clientY: py, dataTransfer: dt };
				document.querySelector('[data-testid="c-a"]')!.dispatchEvent(new DragEvent('dragstart', opts));
				const at = document.elementFromPoint(px, py)!;
				const over = at.dispatchEvent(new DragEvent('dragover', opts));
				// the preview renders on the next update
				await new Promise((res) => requestAnimationFrame(res));
				const shown = !!document.querySelector('#stage .drop');
				at.dispatchEvent(new DragEvent('drop', opts));
				window.dispatchEvent(new DragEvent('dragend', opts));
				return [!over, shown];
			}, [x, y] as const);
			// opted in: the row dropped on another pane's edge splits there
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { acceptInside: true } });
			const a2 = (await area(h, 2).boundingBox())!;
			expect(await native(a2.x + a2.width - 5, a2.y + a2.height / 2)).toEqual([true, true]);
			expect((await h.events('dropitem')).map((e) => e.args)).toEqual([['row-3', { group: 'g2', side: 'right' }]]);
			// still not over an input
			const input = await center(h.stage.getByTestId('in-c'));
			expect((await native(input.x, input.y))[0]).toBe(false);
			// the default: inside drags are not taken
			await h.mount('DockWorkspace', { layout: 'split' });
			const b2 = (await area(h, 2).boundingBox())!;
			expect(await native(b2.x + b2.width / 2, b2.y + b2.height / 2)).toEqual([false, false]);
			expect(await h.events('dropitem')).toEqual([]);
			// acceptDrop without the inside opt-in: outside drags by type, inside ones not
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { accept: 'text/plain' } });
			const c2 = (await area(h, 2).boundingBox())!;
			expect((await native(c2.x + c2.width / 2, c2.y + c2.height / 2))[0]).toBe(false);
		});

		test('busy and dirty marks are in the tab names', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'nested' });
			await expect(tab(h, /^Console.*unsaved changes$/)).toHaveCount(1);
			await expect(tab(h, /^Output.*busy$/)).toHaveCount(1);
			await expect(h.stage.locator('.spin')).toHaveCount(1);
			await expect(h.stage.locator('.dot')).toHaveCount(1);
		});

		test('a Page in a panel takes its narrow padding from the panel, not the window', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'split' }, { props: { page: true }, width: 1100 });
			const pad = (id: string) => h.stage.getByTestId(`page-${id}`).evaluate((el) => getComputedStyle(el).paddingLeft);
			const space = (n: 3 | 4) => h.page.evaluate((k) => { const d = document.createElement('div'); d.style.width = `var(--tr-space-${k})`; document.body.append(d); const w = getComputedStyle(d).width; d.remove(); return w; }, n);
			// both panels are about 520px wide (a phone-sized container) in a 1100px window
			expect(await pad('a')).toBe(await space(3));
			const sep = h.stage.getByRole('separator');
			await sep.focus();
			await h.page.keyboard.press('End');
			// now the first panel is wide
			await expect.poll(() => pad('a')).toBe(await space(4));
			// a Page outside any container keeps the window rule
			await h.mount('Page', {});
			const body = h.stage.locator('.page > .body').first();
			expect(await body.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe(await space(4));
			await h.page.setViewportSize({ width: 600, height: 900 });
			await expect.poll(() => body.evaluate((el) => getComputedStyle(el).paddingLeft)).toBe(await space(3));
			await h.page.setViewportSize({ width: 1100, height: 900 });
		});

		test('context menu on a tab, nothing on the empty strip; single-group no-ops; drops outside and after the last tab; a column divider by pointer', async ({ h }) => {
			await h.mount('DockWorkspace', { layout: 'single' });
			await tab(h, 'Preview').click({ button: 'right' });
			await h.page.getByRole('menuitem', { name: 'Move to new pane on the right' }).click();
			expect(await groupsOf(h)).toEqual([['a', 'c'], ['b']]);
			await expect(tab(h, 'Preview')).toBeFocused();
			const strip = (await h.stage.locator('section.group').first().locator('.list').boundingBox())!;
			await h.page.mouse.click(strip.x + strip.width - 4, strip.y + strip.height / 2, { button: 'right' });
			await expect(h.page.getByRole('menu')).toHaveCount(0);
			// one group: nowhere to move to
			await h.mount('DockWorkspace', { layout: 'single' });
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('ArrowLeft');
			await expect(tab(h, /Console/)).toBeFocused();
			await h.page.keyboard.press('Alt+Shift+PageDown');
			expect(await groupsOf(h)).toEqual([['a', 'b', 'c']]);
			// dragged out of the workspace: nothing happens; dragged after the last tab of another strip: appended there
			await h.mount('DockWorkspace', { layout: 'split' });
			const before = await layout(h);
			const frame = (await h.stage.getByTestId('frame').boundingBox())!;
			await drag(h, tab(h, 'Editor'), frame.x + frame.width / 2, frame.y + frame.height + 30);
			expect(await layout(h)).toEqual(before);
			const last = (await tab(h, /Console/).boundingBox())!;
			const e = await center(tab(h, 'Editor'));
			await h.page.mouse.move(e.x, e.y);
			await h.page.mouse.down();
			await h.page.mouse.move(e.x + 12, e.y, { steps: 2 });
			await h.page.mouse.move(last.x + last.width + 30, last.y + last.height / 2, { steps: 5 });
			await expect(h.stage.locator('.tab[data-drop="after"]')).toHaveCount(1);
			await h.page.mouse.up();
			expect(await groupsOf(h)).toEqual([['b'], ['c', 'a']]);
			// a column divider follows the pointer up and down
			await h.mount('DockWorkspace', { layout: 'nested' });
			const col = h.stage.getByRole('separator', { name: 'Resize Console and Output' });
			const c = await center(col);
			await h.page.mouse.move(c.x, c.y);
			await h.page.mouse.down();
			await h.page.mouse.move(c.x, c.y + 40, { steps: 3 });
			await h.page.mouse.up();
			expect(Number(await col.getAttribute('aria-valuenow'))).toBeGreaterThan(55);
		});

		test('axe: split, nested with marks, maximized, and with a tab menu open', async ({ h }) => {
			for (const l of ['split', 'nested', 'unknown']) {
				await h.mount('DockWorkspace', { layout: l });
				const found = await h.axe();
				expect(found, formatAxe(found)).toEqual([]);
			}
			await tab(h, 'Editor').focus();
			await h.page.keyboard.press('Alt+Shift+Enter');
			let found = await h.axe();
			expect(found, formatAxe(found)).toEqual([]);
			await h.stage.getByRole('button', { name: 'Editor actions' }).click();
			found = await h.axe({ include: 'page' });
			expect(found, formatAxe(found)).toEqual([]);
		});
	});
