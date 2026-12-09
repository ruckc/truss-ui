import { test, expect } from './fixtures';

// #248: a soft disabled Button (disabled + disabledReason / focusableWhenDisabled) keeps focus and hover, so a tooltip can say why.
const base = { variant: 'filled', intent: 'primary', size: 'md', label: true };
const soft = { disabled: true, disabledReason: 'A load is already running' };

test.describe('Button soft disabled (#248)', () => {
	test('uses aria-disabled instead of disabled and is described by the reason', async ({ h }) => {
		await h.mount('Button', base, { props: soft });
		const b = h.stage.getByRole('button', { name: 'Label' });
		await expect(b).toHaveAttribute('aria-disabled', 'true');
		await expect(b).not.toHaveAttribute('disabled');
		await expect(b).toHaveAccessibleDescription('A load is already running');
		await expect(b).toHaveAccessibleName('Label');
		expect(await h.audit()).toEqual([]);
	});
	test('the reason shows as a tooltip on hover and on keyboard focus', async ({ h }) => {
		await h.mount('Button', base, { props: soft });
		const b = h.stage.getByRole('button', { name: 'Label' });
		await b.hover();
		await expect(h.page.locator('[role=tooltip]', { hasText: 'A load is already running' })).toBeVisible();
		await h.page.mouse.move(0, 0);
		await expect(h.page.locator('[role=tooltip]')).toHaveCount(0);
		await b.focus();
		await expect(h.page.locator('[role=tooltip]', { hasText: 'A load is already running' })).toBeVisible();
		await expect(b).toHaveAccessibleDescription('A load is already running');
	});
	test('click, Enter and Space do nothing, and it is styled as disabled', async ({ h }) => {
		await h.mount('Button', base, { props: soft });
		const b = h.stage.getByRole('button', { name: 'Label' });
		expect(await b.evaluate((e) => [getComputedStyle(e).opacity, getComputedStyle(e).cursor])).toEqual(['0.45', 'not-allowed']);
		await b.click({ force: true });
		await b.focus();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Space');
		expect(await h.events('click')).toHaveLength(0);
		// the same button, enabled, does fire
		await h.mount('Button', base, { props: { disabled: false, disabledReason: 'ignored' } });
		await expect(h.stage.getByRole('button', { name: 'Label' })).not.toHaveAttribute('aria-disabled');
		await h.stage.getByRole('button', { name: 'Label' }).click();
		expect(await h.events('click')).toHaveLength(1);
	});
	test('a toggle does not flip while soft disabled', async ({ h }) => {
		await h.mount('Button', base, { props: { ...soft, toggle: true } });
		const b = h.stage.getByRole('button', { name: 'Label' });
		await b.click({ force: true });
		await expect(b).toHaveAttribute('aria-pressed', 'false');
	});
	test('focusableWhenDisabled keeps it focusable without a reason or tooltip', async ({ h }) => {
		await h.mount('Button', base, { props: { disabled: true, focusableWhenDisabled: true } });
		const b = h.stage.getByRole('button', { name: 'Label' });
		await expect(b).toHaveAttribute('aria-disabled', 'true');
		await b.focus();
		await expect(b).toBeFocused();
		await expect(h.page.locator('[role=tooltip]')).toHaveCount(0);
		await b.click({ force: true });
		expect(await h.events('click')).toHaveLength(0);
		// a plain disabled button is still natively disabled
		await h.mount('Button', base, { props: { disabled: true } });
		await expect(h.stage.getByRole('button', { name: 'Label' })).toBeDisabled();
	});
	test('loading + focusableWhenDisabled keeps focus with a spinner and blocks the click (#361)', async ({ h }) => {
		await h.mount('Button', base, { props: { loading: true, focusableWhenDisabled: true } });
		const b = h.stage.getByRole('button', { name: 'Label' });
		await expect(b).toHaveAttribute('aria-disabled', 'true');
		await expect(b).toHaveAttribute('aria-busy', 'true');
		await expect(b).not.toHaveAttribute('disabled');
		await expect(b.locator('.spinner')).toHaveCount(1);
		await b.focus();
		await expect(b).toBeFocused();
		await b.click({ force: true });
		await h.page.keyboard.press('Enter');
		expect(await h.events('click')).toHaveLength(0);
		// a plain loading button is still natively disabled
		await h.mount('Button', base, { props: { loading: true } });
		await expect(h.stage.getByRole('button', { name: 'Label' })).toBeDisabled();
	});
	test('a soft loading link stays a focusable link without href (#361)', async ({ h }) => {
		await h.mount('SoftButton', { mode: 'loading-link' });
		const a = h.stage.getByRole('link', { name: 'Open' });
		await expect(a).toHaveAttribute('aria-disabled', 'true');
		await expect(a).not.toHaveAttribute('href');
		await expect(a.locator('.spinner')).toHaveCount(1);
		await expect(a).toHaveAttribute('aria-busy', 'true');
		await a.focus();
		await expect(a).toBeFocused();
		const before = await h.page.evaluate(() => location.href);
		await h.page.keyboard.press('Enter');
		await a.click({ force: true });
		expect(await h.page.evaluate(() => location.href)).toBe(before);
		expect(await h.events('click')).toHaveLength(0);
		expect(await h.axe()).toEqual([]);
	});
	test('a soft loading submit button does not submit its form, by Enter in a field either (#361)', async ({ h }) => {
		await h.mount('SoftButton', { mode: 'loading-form' });
		const b = h.stage.getByRole('button', { name: 'Save' });
		await expect(b).toHaveAttribute('aria-disabled', 'true');
		await expect(b).not.toHaveAttribute('disabled');
		await h.stage.getByLabel('Name').press('Enter');
		await b.focus();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Space');
		await b.click({ force: true });
		expect(await h.events('submit')).toHaveLength(0);
		expect(await h.events('click')).toHaveLength(0);
	});
	test('a soft disabled button does not submit its form', async ({ h }) => {
		await h.mount('SoftButton', { mode: 'form' });
		const b = h.stage.getByRole('button', { name: 'Save' });
		await b.click({ force: true });
		await h.stage.getByLabel('Name').press('Enter');
		await b.focus();
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('Space');
		expect(await h.events('submit')).toHaveLength(0);
		expect(await h.events('click')).toHaveLength(0);
		await expect(b).toHaveAccessibleDescription('Fill in everything first');
	});
	test('a link button does not navigate and stays focusable', async ({ h }) => {
		await h.mount('SoftButton', { mode: 'link' });
		const a = h.stage.getByRole('link', { name: 'Open' });
		await expect(a).toHaveAttribute('aria-disabled', 'true');
		await expect(a).not.toHaveAttribute('href');
		await expect(a).toHaveAccessibleDescription('No access');
		const before = await h.page.evaluate(() => location.href);
		await a.click({ force: true });
		await a.focus();
		await h.page.keyboard.press('Enter');
		expect(await h.page.evaluate(() => location.href)).toBe(before);
		expect(await h.events('click')).toHaveLength(0);
		await expect(a).toBeFocused();
		await h.page.mouse.move(0, 0); // the click above closed the tip (#270); hover again
		await a.hover();
		await expect(h.page.locator('[role=tooltip]', { hasText: 'No access' })).toBeVisible();
		// without disabled it is a plain link
		await h.mount('Button', { ...base, href: true });
		await expect(h.stage.getByRole('link', { name: 'Label' })).toHaveAttribute('href', '#go');
	});
	test('a Tooltip around a Button with aria-disabled shows and blocks the click', async ({ h }) => {
		await h.mount('SoftButton', { mode: 'tooltip' });
		const b = h.stage.getByRole('button', { name: 'Re-backfill' });
		await b.hover();
		await expect(h.page.locator('[role=tooltip]', { hasText: 'Waiting for the load' })).toBeVisible();
		await b.click({ force: true });
		expect(await h.events('click')).toHaveLength(0);
	});
	test('the reason follows changes and is removed with the button', async ({ h }) => {
		await h.mount('Button', base, { props: soft, bind: ['disabledReason'] });
		await h.set('disabledReason', 'Another reason');
		await expect(h.stage.getByRole('button', { name: 'Label' })).toHaveAccessibleDescription('Another reason');
		await h.clear();
		await expect(h.page.locator('.tr-visually-hidden', { hasText: 'Another reason' })).toHaveCount(0);
	});
	test('looks disabled in the dark theme too', async ({ h }) => {
		await h.theme('dark');
		await h.mount('Button', base, { props: soft });
		const b = h.stage.getByRole('button', { name: 'Label' });
		expect(await b.evaluate((e) => getComputedStyle(e).opacity)).toBe('0.45');
		await h.theme('light');
	});
});
