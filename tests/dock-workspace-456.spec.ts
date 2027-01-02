import { test, expect, formatAxe, type Harness } from './fixtures';
import { sample, title, wanted } from './helpers';
import type { Locator } from '@playwright/test';
import type { DockGroup, DockLayout, DockSplit } from '../src/lib/dock';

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
			const d = (await h.stage.locator('.drop').boundingBox())!;
			expect(Math.abs(d.width - right.width / 2)).toBeLessThan(2);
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
			expect((await h.events('close')).map((e) => e.args[0])).toEqual(['a']);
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
			expect((await h.events('asked')).map((e) => e.args[0])).toEqual(['a']);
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
			expect((await h.events('close')).map((x) => x.args[0])).toEqual(['a', 'c', 'd']);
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
