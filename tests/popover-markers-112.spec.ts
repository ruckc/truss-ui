import { test, expect } from './fixtures';

const marked = async (h: any, sel: string) => {
	const el = h.page.locator(sel).first();
	await expect(el).toHaveAttribute('data-tr-popover', '');
	const owner = await el.getAttribute('data-tr-owner');
	expect(owner).toBeTruthy();
	expect(await h.page.evaluate((id: string) => !!document.getElementById(id), owner!)).toBe(true);
	return owner;
};

test.describe('floating surfaces carry data-tr-popover and a resolvable data-tr-owner', () => {
	test('Select: generated and custom field ids', async ({ h }) => {
		await h.mount('Select', { label: true });
		await h.stage.getByRole('combobox').click();
		await marked(h, '.tr-popover');
		await h.mount('Select', { label: true }, { props: { fieldAttrs: { id: 'my-field' } } });
		await h.stage.getByRole('combobox').click();
		expect(await marked(h, '.tr-popover')).toBe('my-field');
	});
	test('SplitButton menu', async ({ h }) => {
		await h.mount('SplitButton', {});
		await h.stage.getByRole('button', { name: /More Run options/ }).click();
		await marked(h, '.tr-popover:has(ul.menu)');
	});
	test('ContextMenu and its Menu', async ({ h }) => {
		await h.mount('ContextMenu', {});
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await marked(h, '.pop');
		await expect(h.page.locator('ul.menu').first()).toHaveAttribute('data-tr-popover', '');
	});
	test('Tooltip and FloatingTip', async ({ h }) => {
		await h.mount('Tooltip', {});
		await h.stage.getByTestId('tip-target').hover();
		await expect(h.page.getByRole('tooltip')).toBeVisible();
		await marked(h, '[role=tooltip]');
		await h.mount('FloatingTip', { open: true, content: 'text', rich: false, at: 'top-left' });
		await marked(h, '[role=tooltip]');
	});
	test('Popover: the host id by default, the owner prop when given', async ({ h }) => {
		await h.mount('PopoverLab', { fixed: false });
		await h.stage.getByTestId('pop-trigger').click();
		await marked(h, '.tr-popover');
		await h.mount('PopoverLab', { fixed: true, owner: 'custom-owner' });
		await h.stage.getByTestId('pop-trigger').click();
		await expect(h.page.locator('.tr-popover')).toHaveAttribute('data-tr-owner', 'custom-owner');
	});
});
