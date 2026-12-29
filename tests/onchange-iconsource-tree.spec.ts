import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

const rec = { onchange: '(rec) => (v) => rec("change", v)' };
const vals = async (h: Harness, name = 'change') => (await h.events(name)).map((e: any) => e.args[0]);

// ───────────────────────────── #73: value-based onchange
if (wanted('Select'))
	test.describe('Select onchange', () => {
		const trigger = (h: Harness) => h.stage.locator('.trigger');
		test('fires with the chosen value on click and Enter, not for programmatic changes or the same option', async ({ h }) => {
			await h.mount('Select', { value: 'a', searchable: false }, { fns: rec, bind: ['value'] });
			await trigger(h).click();
			await h.stage.getByRole('option', { name: 'Bravo' }).click();
			expect(await vals(h)).toEqual(['b']);
			await trigger(h).click();
			await h.stage.getByRole('option', { name: 'Bravo' }).click(); // already selected
			expect(await vals(h)).toEqual(['b']);
			await h.set('value', 'a'); // programmatic
			await expect(trigger(h)).toContainText('Alpha');
			expect(await vals(h)).toEqual(['b']);
			await trigger(h).click();
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('Enter');
			expect(await vals(h)).toEqual(['b', 'b']);
		});
		test('choosing the explicit None option fires null', async ({ h }) => {
			await h.mount('Select', { value: 'a', nullOption: true }, { fns: rec, bind: ['value'] });
			await trigger(h).click();
			await h.stage.getByRole('option', { name: 'None' }).click();
			expect(await vals(h)).toEqual([null]);
		});
		test('works without an onchange handler', async ({ h }) => {
			await h.mount('Select', { value: 'a' }, { bind: ['value'] });
			await trigger(h).click();
			await h.stage.getByRole('option', { name: 'Bravo' }).click();
			expect(await h.val('value')).toBe('b');
		});
	});

if (wanted('Switch'))
	test.describe('Switch onchange', () => {
		test('fires with the new state on click and keyboard, not for programmatic changes', async ({ h }) => {
			await h.mount('Switch', { checked: false, children: true }, { fns: rec, bind: ['checked'] });
			const sw = h.stage.getByRole('switch');
			await sw.click();
			expect(await vals(h)).toEqual([true]);
			await sw.focus();
			await h.page.keyboard.press('Space');
			expect(await vals(h)).toEqual([true, false]);
			await h.set('checked', true);
			await expect(sw).toBeChecked();
			expect(await vals(h)).toEqual([true, false]);
		});
		test('works without a handler', async ({ h }) => {
			await h.mount('Switch', { checked: false, children: true }, { bind: ['checked'] });
			await h.stage.getByRole('switch').click();
			expect(await h.val('checked')).toBe(true);
		});
	});

if (wanted('Checkbox'))
	test.describe('Checkbox oncheckedchange', () => {
		const both = { onchange: '(rec) => (e) => rec("native", e.currentTarget.checked)', oncheckedchange: '(rec) => (v) => rec("value", v)' };
		test('fires with the boolean next to the native onchange, only on user interaction', async ({ h }) => {
			await h.mount('Checkbox', { checked: false, children: true }, { fns: both, bind: ['checked'] });
			const cb = h.stage.getByRole('checkbox');
			await cb.check();
			await cb.uncheck();
			expect(await vals(h, 'value')).toEqual([true, false]);
			expect(await vals(h, 'native')).toEqual([true, false]); // existing event callback is untouched
			await h.set('checked', true);
			await expect(cb).toBeChecked();
			expect(await vals(h, 'value')).toEqual([true, false]);
		});
		test('either callback works alone', async ({ h }) => {
			await h.mount('Checkbox', { checked: false, children: true }, { fns: { oncheckedchange: both.oncheckedchange }, bind: ['checked'] });
			await h.stage.getByRole('checkbox').check();
			expect(await vals(h, 'value')).toEqual([true]);
			await h.mount('Checkbox', { checked: false, children: true }, { bind: ['checked'] });
			await h.stage.getByRole('checkbox').check();
			expect(await h.val('checked')).toBe(true);
		});
	});

// ───────────────────────────── #79: IconSource on every icon prop
const KINDS = ['def', 'snippet', 'text'];
async function expectIcon(h: Harness, kind: string, root = h.stage) {
	if (kind === 'snippet') await expect(root.getByTestId('custom-icon')).toHaveCount(1);
	else if (kind === 'text') await expect(root.locator('svg.tr-icon-text text')).toHaveText('📜'); // #412
	else await expect(root.locator('svg.tr-icon circle[cx="8"][r="5"]')).toHaveCount(1);
}
if (wanted('EmptyState') || wanted('MenuButton') || wanted('SplitButton'))
	test.describe('IconSource on remaining icon props', () => {
		for (const kind of KINDS) {
			if (wanted('EmptyState'))
				test(`EmptyState icon as ${kind}`, async ({ h }) => {
					await h.mount('EmptyState', { iconKind: kind });
					await expectIcon(h, kind);
				});
			if (wanted('MenuButton'))
				test(`MenuButton icon as ${kind}`, async ({ h }) => {
					await h.mount('MenuButton', { icon: true, iconKind: kind });
					await expectIcon(h, kind, h.stage.getByTestId('mb'));
				});
			if (wanted('MenuButton'))
				test(`MenuButton icon-only with a ${kind} icon`, async ({ h }) => {
					await h.mount('MenuButton', { icon: true, iconKind: kind, iconOnly: true });
					await expectIcon(h, kind, h.stage.getByTestId('mb'));
				});
			if (wanted('SplitButton'))
				test(`SplitButton icon as ${kind}`, async ({ h }) => {
					await h.mount('SplitButton', { icon: true, iconKind: kind });
					await expectIcon(h, kind, h.stage.locator('.tr-split-action'));
				});
		}
	});

// ───────────────────────────── #79: TreeNode badge, description, data
const row = (h: Harness, id: string) => h.stage.locator(`li[data-id="${id}"]`);
if (wanted('Tree') || wanted('TreeAdvanced'))
	test.describe('TreeNode badge, description and data', () => {
		test('badge renders as a Badge (0 included); the description and badge are part of the row name (#434: it was the accessible description)', async ({ h }) => {
			await h.mount('Tree', { expanded: ['a'], meta: true });
			await expect(row(h, 'a1').locator('.tr-badge')).toHaveText('12');
			await expect(row(h, 'c').locator('.tr-badge')).toHaveText('0');
			await expect(row(h, 'a2').locator('.tr-badge')).toHaveCount(0);
			await expect(row(h, 'a1').locator('.desc')).toHaveText('First child');
			await expect(row(h, 'a1')).toHaveAccessibleName('Alpha 1 First child 12'); // the name is the text the row shows, read once
			await expect(row(h, 'a1')).not.toHaveAttribute('aria-describedby');
			await expect(row(h, 'a2')).not.toHaveAttribute('aria-describedby');
		});
		test('row height is unchanged by badge and description', async ({ h }) => {
			await h.mount('Tree', { expanded: ['a'] });
			const plain = (await row(h, 'a1').boundingBox())!.height;
			await h.mount('Tree', { expanded: ['a'], meta: true });
			expect((await row(h, 'a1').boundingBox())!.height).toBe(plain);
		});
		test('virtual rows keep their height and the keyboard still works', async ({ h }) => {
			await h.mount('TreeAdvanced', { virtual: true, folders: 40, per: 2, meta: true, expandAll: false });
			const r0 = row(h, 'f0');
			const plain = (await r0.boundingBox())!.height;
			expect((await row(h, 'f1').boundingBox())!.y - (await r0.boundingBox())!.y).toBe(plain);
			await r0.focus();
			await h.page.keyboard.press('ArrowDown');
			await expect(row(h, 'f1')).toBeFocused();
			await h.page.keyboard.press('Enter');
			expect(await h.val('selected')).toBe('f1');
		});
		test('data comes back unchanged in onselect, onactivate and ondrop', async ({ h }) => {
			await h.mount('TreeAdvanced', { activate: true, draggable: true, meta: true, expandAll: true });
			await expect(row(h, 'f0-0').locator('.tr-badge')).toHaveText('new');
			await row(h, 'f0-1').click();
			await row(h, 'f0-1').press('Enter');
			const d = await h.events('data');
			expect(d.map((e: any) => e.args)).toEqual([['select', { id: 'f0-1' }, true], ['select', { id: 'f0-1' }, true], ['activate', { id: 'f0-1' }, true]]);
			await row(h, 'f0-1').press('Control+x');
			await row(h, 'f2-0').focus();
			await h.page.keyboard.press('Control+v');
			expect((await h.events('data')).at(-1)!.args).toEqual(['drop', [true], true]);
		});
	});
