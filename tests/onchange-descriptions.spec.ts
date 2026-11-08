import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

const rec = { onchange: '(rec) => (v) => rec("change", v)' };
const vals = async (h: Harness, name = 'change') => (await h.events(name)).map((e: any) => e.args[0]);

// ───────────────────────────── #83: Tabs and SegmentedControl onchange
if (wanted('Tabs'))
	test.describe('Tabs onchange', () => {
		test('fires on click and arrow keys, not for programmatic changes or the selected tab', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 3, value: 'a' }, { fns: rec, bind: ['value'] });
			const tab = (n: string) => h.stage.getByRole('tab', { name: `Tab ${n}` });
			await tab('B').click();
			expect(await vals(h)).toEqual(['b']);
			await tab('B').click(); // already selected
			expect(await vals(h)).toEqual(['b']);
			await h.page.keyboard.press('ArrowRight');
			await expect(tab('C')).toBeFocused();
			expect(await vals(h)).toEqual(['b', 'c']);
			await h.page.keyboard.press('Home');
			expect(await vals(h)).toEqual(['b', 'c', 'a']);
			await h.set('value', 'b'); // programmatic
			await expect(tab('B')).toHaveAttribute('aria-selected', 'true');
			expect(await vals(h)).toEqual(['b', 'c', 'a']);
		});
		test('the implied first tab is not re-reported when clicked', async ({ h }) => {
			await h.mount('Tabs', { variant: 'pill', count: 2 }, { fns: rec, omit: ['value'] });
			await h.stage.getByRole('tab', { name: 'Tab A' }).click();
			expect(await vals(h)).toEqual([]);
			await h.stage.getByRole('tab', { name: 'Tab B' }).click();
			expect(await vals(h)).toEqual(['b']);
		});
		test('document variant: click and keyboard fire, closing a tab does not', async ({ h }) => {
			await h.mount('Tabs', { variant: 'document', count: 3, closable: true, value: 'a' }, { fns: rec, bind: ['value'] });
			const tab = (n: string) => h.stage.getByRole('tab', { name: new RegExp(`^Tab ${n}`) });
			await tab('B').click();
			expect(await vals(h)).toEqual(['b']);
			await h.page.keyboard.press('ArrowRight');
			expect(await vals(h)).toEqual(['b', 'c']);
			await h.stage.getByRole('button', { name: 'Close Tab C' }).click({ force: true }); // the selected tab closes: selection moves, no onchange
			await expect(tab('C')).toHaveCount(0);
			expect(await vals(h)).toEqual(['b', 'c']);
		});
		test('works without a handler', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 2, value: 'a' }, { bind: ['value'] });
			await h.stage.getByRole('tab', { name: 'Tab B' }).click();
			expect(await h.val('value')).toBe('b');
		});
	});

if (wanted('SegmentedControl'))
	test.describe('SegmentedControl onchange', () => {
		const opt = (h: Harness, n: string) => h.stage.getByRole('radio', { name: n });
		test('fires on click and arrow keys, not for programmatic changes or the selected option', async ({ h }) => {
			await h.mount('SegmentedControl', { labels: true, value: 'a' }, { fns: rec, bind: ['value'] });
			await opt(h, 'Bravo').click();
			expect(await vals(h)).toEqual(['b']);
			await opt(h, 'Bravo').click(); // already selected
			expect(await vals(h)).toEqual(['b']);
			await h.page.keyboard.press('ArrowRight');
			expect(await vals(h)).toEqual(['b', 'c']);
			await h.set('value', 'a');
			await expect(opt(h, 'Alpha')).toBeChecked();
			expect(await vals(h)).toEqual(['b', 'c']);
		});
		test('works without a handler', async ({ h }) => {
			await h.mount('SegmentedControl', { labels: true, value: 'a' }, { bind: ['value'] });
			await opt(h, 'Bravo').click();
			expect(await h.val('value')).toBe('b');
		});
	});

// ───────────────────────────── #82: typed rest forwarding
const roots: [string, Record<string, unknown>, string][] = [
	['Tabs', { variant: 'line', count: 2 }, '.tabs'],
	['Tabs', { variant: 'document', count: 2 }, '.tabs'],
	['SegmentedControl', { labels: true }, '[role="radiogroup"]'],
	['Select', {}, 'button[role="combobox"]'],
	['Combobox', {}, 'input[role="combobox"]'],
	['ChipGroup', {}, '[role="group"]'],
	['RadioGroup', {}, 'fieldset']
];
for (const [name, combo, sel] of roots)
	if (wanted(name))
		test(`${name} (${combo.variant ?? 'default'}) forwards rest attributes and class to ${sel}`, async ({ h }) => {
			await h.mount(name, combo, { props: { 'data-testid': 'root-x', class: 'x-extra', 'data-x': 'y' } });
			const el = h.stage.locator(sel).first();
			await expect(el).toHaveAttribute('data-testid', 'root-x');
			await expect(el).toHaveAttribute('data-x', 'y');
			await expect(el).toHaveClass(/x-extra/);
			expect(await h.stage.getByTestId('root-x').count()).toBe(1);
		});

// ───────────────────────────── #85: option descriptions
if (wanted('RadioGroup'))
	test.describe('RadioGroup descriptions', () => {
		test('shows secondary text and links it with aria-describedby', async ({ h }) => {
			await h.mount('RadioGroup', { label: true, descriptions: true });
			await expect(h.stage.getByRole('radio', { name: 'Small' })).toHaveAccessibleDescription('Fits compact layouts');
			await expect(h.stage.getByRole('radio', { name: 'Medium' })).toHaveAccessibleDescription('The default');
			await expect(h.stage.getByRole('radio', { name: 'Large' })).not.toHaveAttribute('aria-describedby');
			await expect(h.stage.getByText('The default')).toBeVisible();
		});
		test('keeps an aria-describedby given in attrs', async ({ h }) => {
			await h.mount('RadioGroup', {}, { props: { options: [{ value: 'a', label: 'One', description: 'Why', attrs: { 'aria-describedby': 'ext' } }, { value: 'b', label: 'Two', attrs: { 'aria-describedby': 'ext' } }] } });
			const ids = async (n: string) => (await h.stage.getByRole('radio', { name: n }).getAttribute('aria-describedby'))!.split(' ');
			expect((await ids('One'))[0]).toBe('ext');
			expect((await ids('One')).length).toBe(2);
			expect(await ids('Two')).toEqual(['ext']);
		});
	});

if (wanted('ChipGroup'))
	test.describe('ChipGroup descriptions', () => {
		const chip = (h: Harness, n: string) => h.stage.getByRole('button', { name: n, exact: true });
		test('list layout shows the description under the chip', async ({ h }) => {
			await h.mount('ChipGroup', { desc: 'list' });
			await expect(h.stage.getByText('About Rust')).toBeVisible();
			await expect(chip(h, 'Rust')).toHaveAccessibleDescription('About Rust');
			await expect(chip(h, 'Go')).not.toHaveAttribute('aria-describedby'); // no description
			await expect(h.stage.locator('[role="group"]')).toHaveAttribute('data-layout', 'list');
		});
		test('inline layout describes the chip and shows a tooltip on hover and focus', async ({ h }) => {
			await h.mount('ChipGroup', { desc: 'inline' });
			await expect(chip(h, 'Rust')).toHaveAccessibleDescription('About Rust');
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await chip(h, 'Rust').hover();
			await expect(h.page.getByRole('tooltip')).toHaveText('About Rust');
			await h.page.mouse.move(0, 0);
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await chip(h, 'Go').focus(); // Go has no description
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await chip(h, 'Rust').focus();
			await expect(h.page.getByRole('tooltip')).toHaveText('About Rust');
			await h.page.keyboard.press('Escape');
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await chip(h, 'Go').focus();
			await chip(h, 'Rust').focus();
			await chip(h, 'Rust').click(); // pressing hides the tip and still toggles
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await expect(chip(h, 'Rust')).toHaveAttribute('aria-pressed', 'true');
		});
		test('a second hover while the tip is open does not stack another', async ({ h }) => {
			await h.mount('ChipGroup', { desc: 'inline' });
			await chip(h, 'Rust').focus();
			await expect(h.page.getByRole('tooltip')).toHaveCount(1);
			await chip(h, 'Rust').hover();
			await h.page.waitForTimeout(450);
			await expect(h.page.getByRole('tooltip')).toHaveCount(1);
		});
	});

if (wanted('Select'))
	test('Select shows option descriptions and links them with aria-describedby', async ({ h }) => {
		await h.mount('Select', { searchable: false });
		await h.stage.locator('.trigger').click();
		const alpha = h.stage.getByRole('option', { name: /Alpha/ });
		await expect(alpha).toContainText('First');
		await expect(alpha).toHaveAccessibleDescription('First');
		await expect(h.stage.getByRole('option', { name: 'Bravo' })).not.toHaveAttribute('aria-describedby');
	});

if (wanted('Combobox'))
	test('Combobox links option descriptions with aria-describedby', async ({ h }) => {
		await h.mount('Combobox', {});
		await h.stage.getByRole('combobox').click();
		await expect(h.stage.getByRole('option', { name: /Alpha/ })).toHaveAccessibleDescription('First');
	});
