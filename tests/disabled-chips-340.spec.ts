import { test, expect, formatAxe } from './fixtures';

// #340: a disabled chip field keeps its chip text at 4.5:1 and exposes the chips as a disabled group.
const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }];

for (const [name, props] of [
	['MultiSelect', { options, value: ['a', 'b'], disabled: true, ariaLabel: 'Greek' }],
	['TagInput', { value: ['red', 'green'], disabled: true, ariaLabel: 'Colours' }]
] as const) {
	test(`${name}: disabled chips are visible, pass color-contrast and are a disabled group`, async ({ h }) => {
		await h.mount(name, {}, { props: { ...props } });
		const group = h.stage.getByRole('group', { name: props.ariaLabel });
		await expect(group).toHaveAttribute('aria-disabled', 'true');
		await expect(group.locator('xpath=./*').first()).toBeVisible();
		const bad = (await h.axe()).filter((v) => v.id === 'color-contrast' || v.id.startsWith('aria-'));
		expect(bad, formatAxe(bad)).toEqual([]);
		const op = await h.page.locator('.tr-control.tr-chips').first().evaluate((el) => getComputedStyle(el).opacity);
		expect(op).toBe('1');
	});
	test(`${name}: an enabled field has no disabled group`, async ({ h }) => {
		await h.mount(name, {}, { props: { ...props, disabled: false } });
		await expect(h.stage.getByRole('group', { name: props.ariaLabel })).toHaveCount(0);
	});
}

test('TagInput: disabled tags have no remove buttons', async ({ h }) => {
	await h.mount('TagInput', {}, { props: { value: ['red'], disabled: true, ariaLabel: 'Colours' } });
	await expect(h.stage.getByRole('button')).toHaveCount(0);
});
