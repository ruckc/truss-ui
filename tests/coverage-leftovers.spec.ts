import { test, expect } from './fixtures';

// Leftover branches and functions: ListItem `lead` variants, Breadcrumbs edge cases, Checkbox indeterminate,
// RadioGroup value changes after mount, Sparkline and AvatarGroup labels.

// ───────────────────────────── ListItem lead
test.describe('ListItem lead', () => {
	test('a string lead is a strong.lead before the body, inside the same li', async ({ h }) => {
		await h.mount('ListItem', { lead: 'text' });
		const item = h.stage.locator('li.item');
		await expect(item).toHaveCount(1);
		await expect(item.locator(':scope > strong.lead')).toHaveText('Tight scope.');
		expect(await item.evaluate((li) => li.firstElementChild?.tagName)).toBe('STRONG');
		await expect(item).toContainText('Item body');
	});

	test('a snippet lead renders its rich content inside strong.lead', async ({ h }) => {
		await h.mount('ListItem', { lead: 'snippet' });
		const lead = h.stage.locator('li.item > strong.lead');
		await expect(lead).toHaveCount(1);
		await expect(lead.locator('em[data-testid="rich-lead"]')).toHaveText('Rich lead');
		await expect(h.stage.locator('li.item')).toContainText('Item body');
	});

	test('an empty string lead falls back to the plain li', async ({ h }) => {
		await h.mount('ListItem', { lead: 'empty' });
		await expect(h.stage.locator('li.item > strong')).toHaveCount(0);
		await expect(h.stage.locator('li.item')).toHaveText('Item body');
	});

	test('without a lead the output is the plain li with its children', async ({ h }) => {
		await h.mount('ListItem', {});
		await expect(h.stage.locator('.lead')).toHaveCount(0);
		await expect(h.stage.locator('li.item')).toHaveText('Item body');
	});

	test('without a lead or children the li is empty', async ({ h }) => {
		await h.mount('ListItem', { body: false });
		const item = h.stage.locator('li.item');
		await expect(item).toHaveCount(1);
		await expect(item).toHaveText('');
		await expect(h.stage.locator('.lead')).toHaveCount(0);
	});
});

// ───────────────────────────── Breadcrumbs edge cases
test.describe('Breadcrumbs edge cases', () => {
	test('no items renders an empty nav with no crumbs and no current page', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 0 });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await expect(nav).toHaveCount(1);
		await expect(nav.locator('li')).toHaveCount(0);
		await expect(nav.locator('[aria-current="page"]')).toHaveCount(0);
	});

	test('a single item is the current page and has no separator', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 1 });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await expect(nav.locator('li')).toHaveCount(1);
		await expect(nav.locator('li[aria-current="page"]')).toHaveText('Page 1');
		await expect(nav.locator('li svg')).toHaveCount(0);
	});

	test('collapsed crumbs go to onnavigate with their href instead of following the link', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 3, hrefs: true, navigate: true });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await nav.getByRole('button', { name: 'Show hidden path' }).click();
		await h.page.getByRole('menuitem').nth(1).click();
		expect(await h.events('navigate')).toEqual([{ name: 'navigate', args: ['#p2'] }]);
	});

	test('collapsed crumbs with onclick but no href run their handler from the menu', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 7, max: 3, handlers: true });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await nav.getByRole('button', { name: 'Show hidden path' }).click();
		await h.page.getByRole('menuitem').nth(0).click();
		expect(await h.events('crumb1')).toHaveLength(1);
	});

	test('a crumb with onclick but no href is a button that runs its handler', async ({ h }) => {
		await h.mount('Breadcrumbs', { count: 3, handlers: true });
		const nav = h.stage.getByRole('navigation', { name: 'Breadcrumb' });
		await nav.getByRole('button', { name: 'Page 1' }).click();
		expect(await h.events('crumb0')).toHaveLength(1);
	});
});

// ───────────────────────────── Checkbox indeterminate
test.describe('Checkbox indeterminate', () => {
	test('indeterminate is written to the input and shows the minus mark', async ({ h }) => {
		await h.mount('Checkbox', { checked: false, indeterminate: true, children: true });
		const input = h.stage.getByRole('checkbox');
		expect(await input.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(true);
		await expect(h.stage.locator('.box[data-on="true"]')).toHaveCount(1);
	});

	test('without indeterminate the input is not indeterminate', async ({ h }) => {
		await h.mount('Checkbox', { checked: false, indeterminate: false, children: true });
		const input = h.stage.getByRole('checkbox');
		expect(await input.evaluate((el: HTMLInputElement) => el.indeterminate)).toBe(false);
	});
});

// ───────────────────────────── RadioGroup value changes
test.describe('RadioGroup value', () => {
	test('changing the bound value after mount checks the matching option', async ({ h }) => {
		await h.mount('RadioGroup', { label: true });
		await h.set('value', 'b');
		await expect(h.stage.getByRole('radio', { name: 'Medium' })).toBeChecked();
		await expect(h.stage.getByRole('radio', { name: 'Small' })).not.toBeChecked();
		await h.set('value', 'c');
		await expect(h.stage.getByRole('radio', { name: 'Large' })).toBeChecked();
		await expect(h.stage.getByRole('radio', { name: 'Medium' })).not.toBeChecked();
		expect(await h.val('value')).toBe('c');
	});

	test('re-rendering the options with the same values keeps the selection and updates the labels', async ({ h }) => {
		await h.mount('RadioGroup', { value: 'b' });
		await expect(h.stage.getByRole('radio', { name: 'Medium' })).toBeChecked();
		await h.set('options', [
			{ value: 'a', label: 'Tiny' },
			{ value: 'b', label: 'Mid' },
			{ value: 'c', label: 'Huge' }
		]);
		await expect(h.stage.getByRole('radio', { name: 'Mid' })).toBeChecked();
		await expect(h.stage.getByRole('radio', { name: 'Tiny' })).not.toBeChecked();
		expect(await h.stage.locator('input[type="radio"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value))).toEqual(['a', 'b', 'c']);
		expect(await h.val('value')).toBe('b');
	});

	test('each option carries its value as the input value attribute', async ({ h }) => {
		await h.mount('RadioGroup', {});
		const values = await h.stage.locator('input[type="radio"]').evaluateAll((els) => els.map((e) => (e as HTMLInputElement).value));
		expect(values).toEqual(['a', 'b', 'c']);
	});
});

// ───────────────────────────── Sparkline and AvatarGroup labels
test.describe('Sparkline and AvatarGroup labels', () => {
	test('aria-label lists the plotted values and skips the gaps', async ({ h }) => {
		await h.mount('Sparkline', { values: 'nulls', label: true });
		await expect(h.stage.getByRole('img')).toHaveAttribute('aria-label', 'Revenue: 1, 3, 2');
	});

	test('the default label is Trend', async ({ h }) => {
		await h.mount('Sparkline', { values: 'trend' });
		await expect(h.stage.getByRole('img')).toHaveAttribute('aria-label', 'Trend: 1, 3, 2, 5, 8');
	});

	test('the group label counts all people and the overflow chip says how many are hidden', async ({ h }) => {
		await h.mount('AvatarGroup', { max: 2, count: 8, size: 'md' });
		await expect(h.stage.getByRole('group')).toHaveAttribute('aria-label', '8 people');
		const more = h.stage.locator('.more');
		await expect(more).toHaveText('+6');
		await expect(more).toHaveAttribute('aria-label', '6 more');
	});

	test('no overflow chip when everyone fits', async ({ h }) => {
		await h.mount('AvatarGroup', { max: 4, count: 3, size: 'md' });
		await expect(h.stage.getByRole('group')).toHaveAttribute('aria-label', '3 people');
		await expect(h.stage.locator('.more')).toHaveCount(0);
	});
});
