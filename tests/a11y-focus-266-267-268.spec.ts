import { test, expect, expectNoAxeViolations } from './fixtures';
import type { Locator } from '@playwright/test';

// #266 picker inputs are ARIA 1.2 comboboxes, #267 soft-disabled Buttons keep their focus ring, #268 Menu items get a focus ring.

// The focus ring token is a two-tone shadow list; resolve it on a probe so the assertions track the theme.
const ringOf = (l: Locator, token = '--tr-focus-ring') =>
	l.evaluate((el, tok) => {
		const p = document.createElement('div');
		p.style.cssText = 'position:absolute;box-shadow:var(' + tok + ')';
		el.parentElement!.appendChild(p);
		const s = getComputedStyle(p).boxShadow;
		p.remove();
		return s;
	}, token);
const shadowOf = (l: Locator) => l.evaluate((el) => getComputedStyle(el).boxShadow);

test.describe('picker inputs are comboboxes with a dialog popup (#266)', () => {
	const pickers = [
		['DatePicker', {}],
		['TimePicker', {}],
		['DurationInput', { units: 'dhm', value: 5400 }],
		['DateTimePicker', {}],
		['TimeRangePicker', { value: {} }]
	] as const;
	for (const [name, extra] of pickers) {
		test(`${name}: axe is clean closed and open; aria-controls exists only while open`, async ({ h }) => {
			await h.mount(name, { label: true, ...extra });
			const inputs = h.stage.getByRole('combobox');
			const n = await inputs.count();
			expect(n).toBeGreaterThan(0);
			await expectNoAxeViolations(h);
			for (let i = 0; i < n; i++) {
				const input = inputs.nth(i);
				await expect(input).toHaveAttribute('aria-haspopup', 'dialog');
				await expect(input).toHaveAttribute('aria-expanded', 'false');
				await expect(input).not.toHaveAttribute('aria-controls');
				await expect(input).toHaveAccessibleName(/\S/);
				await input.focus();
				await h.page.keyboard.press('Alt+ArrowDown');
				await expect(input).toHaveAttribute('aria-expanded', 'true');
				const pop = await input.getAttribute('aria-controls');
				expect(pop).toBeTruthy();
				const dlg = h.page.locator(`[id="${pop}"]`);
				await expect(dlg).toHaveAttribute('role', 'dialog');
				await expect(dlg).toHaveAccessibleName(/\S/);
				await expectNoAxeViolations(h);
				await h.page.keyboard.press('Escape');
				await expect(input).toHaveAttribute('aria-expanded', 'false');
				await expect(input).not.toHaveAttribute('aria-controls');
			}
		});
	}

	for (const name of ['DateRangePicker', 'DateTimeRangePicker'] as const) {
		test(`${name}: range pickers with a button trigger stay axe clean closed and open`, async ({ h }) => {
			await h.mount(name, { label: true, value: {} });
			await expectNoAxeViolations(h);
			await h.stage.locator('.tr-control button').last().click();
			await expect(h.page.locator('.tr-popover')).toBeVisible();
			await expectNoAxeViolations(h);
		});
	}

	test('typing and editing still work, and the error description stays on the input', async ({ h }) => {
		await h.mount('DatePicker', { label: true, error: true });
		const input = h.stage.getByRole('combobox');
		await input.fill('2026-03-15');
		await input.press('Enter');
		await expect(input).toHaveValue(/2026|15/);
		await expect(input).toHaveAccessibleDescription(/\S/);
		await h.mount('DurationInput', { label: true, error: true, units: 'dhm', value: 5400, max: 60 });
		await expect(h.stage.getByRole('combobox')).toHaveAccessibleDescription(/\S/);
	});
});

const soft = { disabled: true, disabledReason: 'Needs a name' };

test.describe('soft-disabled Button focus ring (#267)', () => {
	const cases = [
		...['filled', 'tonal', 'outlined', 'minimal'].map((variant) => ({ variant, pressed: false })),
		{ variant: 'fab', pressed: false },
		{ variant: 'filled', pressed: true }
	];
	for (const c of cases) {
		test(`${c.variant}${c.pressed ? ' pressed' : ''}: Tab lands on it and the ring is drawn`, async ({ h }) => {
			const fab = c.variant === 'fab';
			await h.mount('Button', { variant: c.variant, intent: 'primary', size: 'md', label: !fab, icon: fab, pressed: c.pressed }, { props: soft });
			const b = h.stage.locator('.tr-btn');
			await expect(b).toHaveAttribute('aria-disabled', 'true');
			await h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
			await h.page.keyboard.press('Tab');
			await expect(b).toBeFocused();
			const want = await ringOf(b);
			expect(want).not.toBe('none');
			await expect.poll(() => shadowOf(b)).toContain(want); // after the box-shadow transition
		});
	}
});

test.describe('Menu item focus ring (#268)', () => {
	test('ArrowDown rings the focused item; a hovered, unfocused item has no ring', async ({ h }) => {
		await h.mount('MenuButton', {});
		await h.stage.getByTestId('mb').click();
		await expect(h.page.getByRole('menuitem').first()).toBeVisible();
		await h.page.keyboard.press('ArrowDown');
		const focused = h.page.locator('[role=menu] button:focus-visible').first();
		await expect(focused).toBeVisible();
		await expect.poll(() => shadowOf(focused)).toContain(await ringOf(focused, '--tr-focus-ring-inset')); // menu items keep the ring inside the list's padding
		const idx = await focused.evaluate((el) => [...el.closest('[role=menu]')!.querySelectorAll('button')].indexOf(el as HTMLButtonElement));
		const target = h.page.locator('[role=menu] button').nth(idx === 0 ? 1 : 0);
		await target.hover();
		await expect(target).not.toBeFocused();
		expect(await shadowOf(target)).toBe('none');
	});
});
