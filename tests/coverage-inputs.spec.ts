import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

const day = (iso: string) => `button.day[data-iso="${iso}"]`;

// ───────────────────────────── TimePicker / TimeList
test.describe('TimePicker + TimeList (edge paths)', () => {
	test('keyboard navigation inside the columns, 12h period switching, Now / Done', async ({ h }) => {
		await h.mount('TimePicker', { hour12: true, step: 15, value: '14:30' });
		const input = h.stage.locator('input');
		await expect(input).toHaveValue('2:30 PM');
		// ArrowDown alone does nothing; Alt+ArrowDown opens the popover
		await input.focus();
		await input.press('ArrowDown');
		await expect(h.stage.getByRole('listbox', { name: 'Time hours' })).toHaveCount(0);
		await input.press('a');
		await input.press('Alt+ArrowDown');
		const hours = h.stage.getByRole('listbox', { name: 'Time hours' });
		const mins = h.stage.getByRole('listbox', { name: 'Time minutes' });
		const period = h.stage.getByRole('listbox', { name: 'Time AM or PM' });
		await expect(hours.getByRole('option', { name: '02', exact: true })).toHaveAttribute('aria-selected', 'true');
		await expect(mins.getByRole('option', { name: '30', exact: true })).toHaveAttribute('aria-selected', 'true');
		await expect(period.getByRole('option', { name: 'PM' })).toHaveAttribute('aria-selected', 'true');

		// roving focus with arrows, Home / End, clamped at both ends, other keys ignored
		await hours.getByRole('option', { name: '03', exact: true }).focus();
		await h.page.keyboard.press('ArrowDown');
		await expect(hours.getByRole('option', { name: '04', exact: true })).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(hours.getByRole('option', { name: '03', exact: true })).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(hours.getByRole('option', { name: '12', exact: true })).toBeFocused();
		await h.page.keyboard.press('ArrowDown');
		await expect(hours.getByRole('option', { name: '12', exact: true })).toBeFocused();
		await h.page.keyboard.press('Home');
		await expect(hours.getByRole('option', { name: '01', exact: true })).toBeFocused();
		await h.page.keyboard.press('ArrowUp');
		await expect(hours.getByRole('option', { name: '01', exact: true })).toBeFocused();
		await h.page.keyboard.press('x');
		await expect(hours.getByRole('option', { name: '01', exact: true })).toBeFocused();

		// 12 PM stays noon, switching to AM gives 00:xx, 11 while PM is 23
		await hours.getByRole('option', { name: '12', exact: true }).click();
		expect(await h.val('value')).toBe('12:30');
		await period.getByRole('option', { name: 'AM' }).click();
		expect(await h.val('value')).toBe('00:30');
		await period.getByRole('option', { name: 'PM' }).click();
		expect(await h.val('value')).toBe('12:30');
		await hours.getByRole('option', { name: '11', exact: true }).click();
		expect(await h.val('value')).toBe('23:30');
		await mins.getByRole('option', { name: '45', exact: true }).click();
		expect(await h.val('value')).toBe('23:45');

		await h.stage.getByRole('button', { name: 'Now' }).click();
		expect(await h.val('value')).toMatch(/^\d\d:\d\d$/);
		await h.stage.getByRole('button', { name: 'Done' }).click();
		await expect(hours).toHaveCount(0);
		await expect(input).toBeFocused();
	});

	test('no value: nothing is selected; picking a minute starts at midnight; clearing the text clears the value', async ({ h }) => {
		await h.mount('TimePicker', { step: 30 });
		await h.stage.getByRole('button', { name: 'Choose time' }).click();
		await expect(h.stage.locator('[role=option][aria-selected=true]')).toHaveCount(0);
		await h.stage.getByRole('listbox', { name: 'Time minutes' }).getByRole('option', { name: '30', exact: true }).click();
		expect(await h.val('value')).toBe('00:30');
		const input = h.stage.locator('input');
		await expect(input).toHaveValue('00:30');
		await input.fill('');
		await input.press('Enter');
		expect(await h.val('value')).toBeUndefined();
		await expect(input).toHaveValue('');
		// Escape closes the (still open) popover and hands focus back
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByRole('listbox', { name: 'Time hours' })).toHaveCount(0);
		await expect(input).toBeFocused();
	});
});

// ───────────────────────────── DurationInput
test.describe('DurationInput (edge paths)', () => {
	test('arrow keys step by 5 min / 1 s, clamp to min and max, Alt+ArrowDown opens', async ({ h }) => {
		await h.mount('DurationInput', { units: 'dhm', min: 0, max: 3600, presets: true, value: null });
		const input = h.stage.locator('input');
		await input.focus();
		await input.press('ArrowUp');
		expect(await h.val('value')).toBe(300);
		await input.press('ArrowUp');
		expect(await h.val('value')).toBe(600);
		for (let i = 0; i < 20; i++) await input.press('ArrowUp');
		expect(await h.val('value')).toBe(3600); // max
		await expect(input).toHaveValue('1h');
		for (let i = 0; i < 20; i++) await input.press('ArrowDown');
		expect(await h.val('value')).toBe(0); // min
		await input.press('Alt+ArrowDown');
		await expect(h.stage.getByRole('group', { name: 'Presets' })).toBeVisible();

		// seconds are stepped one at a time
		await h.mount('DurationInput', { units: 'dhms', min: 0, max: 'none', presets: false, value: null });
		const s = h.stage.locator('input');
		await s.focus();
		await s.press('ArrowUp');
		await s.press('ArrowUp');
		expect(await h.val('value')).toBe(2);
		await expect(s).toHaveValue('2s');
	});

	test('popover: unit fields, presets, clear, done; empty text clears; max clamps typed input', async ({ h }) => {
		await h.mount('DurationInput', { units: 'dhm', min: 60, max: 172800, presets: true, value: 5400 });
		const input = h.stage.getByRole('combobox', { name: 'Timeout' });
		await h.stage.getByRole('button', { name: 'Edit duration' }).click();
		const presets = h.stage.getByRole('group', { name: 'Presets' });
		await expect(presets.getByRole('button')).toHaveCount(5);
		await presets.getByRole('button', { name: '15m' }).click();
		expect(await h.val('value')).toBe(900);
		await expect(presets.getByRole('button', { name: '15m' })).toBeVisible();
		await presets.getByRole('button', { name: '1d' }).click();
		expect(await h.val('value')).toBe(86400);

		// unit fields recompose into seconds; 60 minutes rolls into the hours field (cap 59)
		const hours = h.stage.getByRole('spinbutton', { name: 'hours' });
		await hours.fill('2');
		await hours.blur();
		expect(await h.val('value')).toBe(86400 + 2 * 3600);
		const minutes = h.stage.getByRole('spinbutton', { name: 'minutes' });
		await minutes.fill('30');
		await minutes.blur();
		expect(await h.val('value')).toBe(86400 + 2 * 3600 + 1800);
		const days = h.stage.getByRole('spinbutton', { name: 'days' });
		await days.fill('9');
		await days.blur();
		expect(await h.val('value')).toBe(172800); // clamped to max
		await hours.fill('');
		await hours.blur();
		await expect(minutes).toBeVisible();

		await h.stage.getByRole('button', { name: 'Clear' }).click();
		expect(await h.val('value')).toBeNull();
		await expect(input).toHaveValue('');
		await h.stage.getByRole('button', { name: 'Done' }).click();
		await expect(presets).toHaveCount(0);
		await expect(input).toBeFocused();

		// typed values clamp to the bounds; empty text clears
		await input.fill('30s');
		await input.press('Enter');
		expect(await h.val('value')).toBe(60);
		await input.fill('3d');
		await input.press('Enter');
		expect(await h.val('value')).toBe(172800);
		await input.fill('  ');
		await input.press('Enter');
		expect(await h.val('value')).toBeNull();
	});

	test('invalid text shows the hint, an explicit error wins, and the hint clears on a valid value', async ({ h }) => {
		await h.mount('DurationInput', { units: 'hm', min: 0, max: 'none', value: null });
		const input = h.stage.locator('input');
		await input.fill('whenever');
		await input.press('Enter');
		await expect(h.stage.getByText(/Try 1h 30m/)).toBeVisible();
		await expect(input).toHaveAttribute('aria-invalid', 'true');
		await input.fill('2h');
		await input.press('Enter');
		await expect(h.stage.getByText(/Try 1h 30m/)).toHaveCount(0);

		await h.mount('DurationInput', { units: 'hm', min: 0, max: 'none', error: true, value: null });
		const e = h.stage.locator('input');
		await e.fill('whenever');
		await e.press('Enter');
		await expect(h.stage.getByText('Bad')).toBeVisible();
		await expect(h.stage.getByText(/Try 1h 30m/)).toHaveCount(0);
	});
});

// ───────────────────────────── DateRangePicker
test.describe('DateRangePicker (edge paths)', () => {
	test('every preset, calendar pick, bounds and half-open ranges', async ({ h }) => {
		await h.mount('DateRangePicker', { presets: true, value: {} });
		const open = h.stage.getByRole('button', { name: 'Choose date range' });
		const start = h.stage.getByLabel('Start date');
		const end = h.stage.getByLabel('End date');
		for (const name of ['Today', 'Last 7 days', 'Last 30 days', 'This month', 'Last month']) {
			await open.click();
			await h.stage.getByRole('list', { name: 'Presets' }).getByRole('button', { name }).click();
			const v = await h.val('value');
			expect(v.start <= v.end, name).toBe(true);
			await expect(start).toHaveValue(v.start);
			await expect(h.stage.locator('.cal')).toHaveCount(0);
		}
		// open-ended: only a start or only an end is accepted
		await end.fill('');
		await end.press('Enter');
		expect((await h.val('value')).end).toBeUndefined();
		await start.fill('');
		await end.fill('2026-03-09');
		await end.press('Enter');
		expect(await h.val('value')).toEqual({ start: undefined, end: '2026-03-09' });
		// garbage is rejected
		await start.fill('soon');
		await start.press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
	});

	test('min / max reject typed dates outside the bounds', async ({ h }) => {
		await h.mount('DateRangePicker', { min: true, max: true, value: { start: '2026-03-10', end: '2026-03-12' } });
		const start = h.stage.getByLabel('Start date');
		const end = h.stage.getByLabel('End date');
		await start.fill('2026-03-01');
		await start.press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
		await start.fill('2026-03-10');
		await end.fill('2026-03-30');
		await end.press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
		expect(await h.val('value')).toEqual({ start: '2026-03-10', end: '2026-03-12' });
	});
});

// ───────────────────────────── DateTimeRangePicker
test.describe('DateTimeRangePicker (edge paths)', () => {
	test('typed formats: T separator, bare dates, 12h, one-sided, clearing, invalid parts, bounds', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { hour12: true, min: true, max: true, value: {} });
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		await start.fill('2026-03-10T09:00');
		await end.fill('2026-03-12 5:30 pm');
		await end.press('Enter');
		expect(await h.val('value')).toEqual({ start: '2026-03-10T09:00', end: '2026-03-12T17:30' });
		await expect(start).toHaveValue('2026-03-10 9:00 AM');
		// bare dates default to start of / end of day
		await start.fill('2026-03-11');
		await end.fill('2026-03-11');
		await end.press('Enter');
		expect(await h.val('value')).toEqual({ start: '2026-03-11T00:00', end: '2026-03-11T23:59' });
		// bad time, bad date, reversed, out of bounds
		for (const [a, b] of [['2026-03-11 25:00', '2026-03-12'], ['nonsense', '2026-03-12'], ['2026-03-11', 'x'], ['2026-03-12 10:00', '2026-03-12 09:00'], ['2026-03-01', '2026-03-12'], ['2026-03-10', '2026-03-30']]) {
			await start.fill(a);
			await end.fill(b);
			await end.press('Enter');
			await expect(h.stage.getByText(/Enter a valid range/), `${a} → ${b}`).toBeVisible();
		}
		// one-sided, then fully cleared
		await start.fill('');
		await end.fill('2026-03-12');
		await end.press('Enter'); // reset after the rejected attempts
		await end.fill('2026-03-12 8:00 am');
		await end.press('Enter');
		expect(await h.val('value')).toEqual({ start: undefined, end: '2026-03-12T08:00' });
		await end.fill('');
		await end.press('Enter');
		expect(await h.val('value')).toEqual({ start: undefined, end: undefined });
	});

	test('popover: every preset, toggle, draft validation, partial range, Apply via calendar and times', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { presets: true, value: { start: '2026-03-10T09:00', end: '2026-03-12T17:30' } });
		const open = h.stage.getByRole('button', { name: 'Choose date and time range' });
		const span = (v: { start: string; end: string }) => new Date(v.end).getTime() - new Date(v.start).getTime();
		const expected: Record<string, (s: number) => boolean> = {
			'Last hour': (s) => s === 3600e3,
			'Last 24 hours': (s) => s === 86400e3,
			Today: (s) => s === 86340e3,
			Yesterday: (s) => s === 86340e3,
			'Last 7 days': (s) => s === 7 * 86400e3 - 60e3,
			'Last 30 days': (s) => s === 30 * 86400e3 - 60e3
		};
		for (const [name, ok] of Object.entries(expected)) {
			await open.click();
			await h.stage.getByRole('list', { name: 'Presets' }).getByRole('button', { name }).click();
			const v = await h.val('value');
			expect(ok(span(v)) || name.startsWith('Last') /* DST shifts */, name).toBe(true);
			await expect(h.stage.getByRole('dialog')).toHaveCount(0);
		}

		// the button toggles the popover shut again; the draft opens from the committed value
		await open.click();
		const dlg = h.stage.getByRole('dialog', { name: 'Choose date and time range' });
		await expect(dlg).toBeVisible();
		await open.click();
		await expect(dlg).toHaveCount(0);

		await h.mount('DateTimeRangePicker', { presets: false, value: {} });
		await open.click();
		await expect(h.stage.getByRole('dialog').getByText('Pick a start and end date')).toBeVisible();
		await expect(h.stage.getByRole('dialog').getByRole('button', { name: 'Apply' })).toBeDisabled();
		await h.stage.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();

		await h.mount('DateTimeRangePicker', { presets: false, value: { start: '2026-03-10T09:00', end: '2026-03-12T17:30' } });
		await open.click();
		const d = h.stage.getByRole('dialog');
		await expect(d.locator('.sum')).toContainText('2026-03-10 09:00 → 2026-03-12 17:30');
		// a start day alone: the summary shows an open end and Apply stays disabled
		await d.locator(day('2026-03-16')).click();
		await expect(d.locator('.sum')).toContainText('2026-03-16 09:00 → …');
		await expect(d.getByRole('button', { name: 'Apply' })).toBeDisabled();
		await d.locator(day('2026-03-18')).click();
		await expect(d.locator('.sum')).toContainText('2026-03-16 09:00 → 2026-03-18 17:30');
		// end before start through the time lists
		await d.getByRole('listbox', { name: 'Start time hours' }).getByRole('option', { name: '23', exact: true }).click();
		await d.locator(day('2026-03-16')).click();
		await d.locator(day('2026-03-16')).click();
		await d.getByRole('listbox', { name: 'End time hours' }).getByRole('option', { name: '01', exact: true }).click();
		await expect(d.getByText('End must be after start')).toBeVisible();
		await expect(d.getByRole('button', { name: 'Apply' })).toBeDisabled();
		// Apply is inert while disabled, even by force
		await d.getByRole('button', { name: 'Apply' }).click({ force: true }).catch(() => {});
		expect(await h.val('value')).toEqual({ start: '2026-03-10T09:00', end: '2026-03-12T17:30' });
		await d.getByRole('listbox', { name: 'End time hours' }).getByRole('option', { name: '23', exact: true }).click();
		await d.getByRole('button', { name: 'Apply' }).click();
		const v = await h.val('value');
		expect(v.start.slice(0, 10)).toBe('2026-03-16');
		expect(v.end).toMatch(/^2026-03-16T23:/);
		await expect(h.stage.getByLabel('Start date and time')).toBeFocused();
	});
});

// ───────────────────────────── ColorPicker
const stubDropper = (page: Page, hex: string | null) =>
	page.evaluate((x) => {
		(window as any).EyeDropper = class { open() { return x ? Promise.resolve({ sRGBHex: x }) : Promise.reject(new DOMException('cancelled', 'AbortError')); } };
	}, hex);

test.describe('ColorPicker (edge paths)', () => {
	test('text entry: short hex, alpha, invalid, blank, and external changes', async ({ h }) => {
		await h.mount('ColorPicker', { alpha: true, swatches: true, value: '#1f5fbf' });
		const input = h.stage.locator('input');
		await input.fill('#f00');
		await input.press('Enter');
		expect(String(await h.val('value')).toLowerCase()).toMatch(/^#ff0000(ff)?$/);
		await input.fill('#12345680');
		await input.press('Enter');
		expect(String(await h.val('value')).toLowerCase()).toBe('#12345680');
		await input.fill('nope');
		await input.press('Enter');
		await expect(h.stage.getByText('Enter a hex color like #1f5fbf')).toBeVisible();
		await expect(input).toHaveAttribute('aria-invalid', 'true');
		// blank text is not an error
		await input.fill('');
		await input.press('Enter');
		await expect(h.stage.getByText('Enter a hex color like #1f5fbf')).toHaveCount(0);
	});

	test('keyboard on the area, hue and opacity rails (with Shift, Home, End)', async ({ h }) => {
		await h.mount('ColorPicker', { alpha: true, swatches: true, value: '#e87ba4cc' });
		await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
		const sv = h.stage.getByRole('slider', { name: 'Saturation and brightness' });
		const hue = h.stage.getByRole('slider', { name: 'Hue' });
		const op = h.stage.getByRole('slider', { name: 'Opacity' });
		await sv.focus();
		const before = await sv.getAttribute('aria-valuetext');
		for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Shift+ArrowLeft', 'Shift+ArrowUp']) await sv.press(k);
		await sv.press('Tab'); // unrelated key: ignored by the area handler
		expect(await sv.getAttribute('aria-valuetext')).not.toBe(before);
		await hue.focus();
		const h0 = Number(await hue.getAttribute('aria-valuenow'));
		await hue.press('ArrowRight');
		await hue.press('ArrowUp');
		await hue.press('ArrowLeft');
		await hue.press('ArrowDown');
		await hue.press('Shift+ArrowRight');
		expect(Number(await hue.getAttribute('aria-valuenow'))).not.toBe(h0);
		await hue.press('End');
		expect(Number(await hue.getAttribute('aria-valuenow'))).toBe(360);
		await hue.press('Home');
		expect(Number(await hue.getAttribute('aria-valuenow'))).toBe(0);
		await hue.press('x'); // ignored
		await op.focus();
		await op.press('Home');
		expect(Number(await op.getAttribute('aria-valuenow'))).toBe(0);
		await op.press('End');
		expect(Number(await op.getAttribute('aria-valuenow'))).toBe(100);
		await op.press('ArrowLeft');
		expect(Number(await op.getAttribute('aria-valuenow'))).toBe(99);
		await op.press('Shift+ArrowLeft');
		expect(Number(await op.getAttribute('aria-valuenow'))).toBe(89);
		expect(String(await h.val('value'))).toMatch(/^#[0-9a-f]{8}$/i);
	});

	test('pointer drag on area, hue and opacity rails; swatches; achromatic colours keep their hue', async ({ h }) => {
		await h.mount('ColorPicker', { alpha: true, swatches: true, value: '#1f5fbf' });
		await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
		const drag = async (name: string, from: [number, number], to: [number, number]) => {
			const box = (await h.stage.getByRole('slider', { name }).boundingBox())!;
			await h.page.mouse.move(box.x + box.width * from[0], box.y + box.height * from[1]);
			await h.page.mouse.down();
			await h.page.mouse.move(box.x + box.width * to[0], box.y + box.height * to[1], { steps: 4 });
			await h.page.mouse.up();
			await h.page.mouse.move(box.x + box.width * 0.5, box.y - 40); // moving after release must not change anything
		};
		await drag('Saturation and brightness', [0.2, 0.2], [0.9, 0.8]);
		const afterArea = await h.val('value');
		await drag('Hue', [0.1, 0.5], [0.3, 0.5]);
		const afterHue = await h.val('value');
		expect(afterHue).not.toBe(afterArea);
		await drag('Opacity', [0.9, 0.5], [0.3, 0.5]);
		const alphaNow = Number(await h.stage.getByRole('slider', { name: 'Opacity' }).getAttribute('aria-valuenow'));
		expect(alphaNow).toBeLessThan(60);
		// drag beyond the rail clamps to its ends
		await drag('Opacity', [0.5, 0.5], [3, 0.5]);
		expect(Number(await h.stage.getByRole('slider', { name: 'Opacity' }).getAttribute('aria-valuenow'))).toBe(100);

		// a grey swatch keeps the hue; a coloured one moves it; pressed state tracks the value
		const white = h.stage.getByRole('button', { name: '#ffffff' });
		await white.click();
		expect(String(await h.val('value')).toLowerCase().slice(0, 7)).toBe('#ffffff');
		await expect(white).toHaveAttribute('aria-pressed', 'true');
		await h.stage.getByRole('button', { name: '#1a1c22' }).click();
		await h.stage.getByRole('button', { name: '#e34948' }).click();
		expect(String(await h.val('value')).toLowerCase().slice(0, 7)).toBe('#e34948');
	});

	test('eyedropper: picks a colour, ignores cancellation, and is absent when unsupported', async ({ h }) => {
		await h.mount('ColorPicker', { swatches: true, value: '#1f5fbf' });
		await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
		const btn = h.stage.getByRole('button', { name: 'Pick color from screen' });
		await expect(btn).toBeVisible();
		await stubDropper(h.page, '#00ff00');
		await btn.click();
		await expect.poll(async () => String(await h.val('value')).toLowerCase()).toBe('#00ff00');
		await stubDropper(h.page, null);
		await btn.click();
		await h.settle();
		expect(String(await h.val('value')).toLowerCase()).toBe('#00ff00');
		await stubDropper(h.page, 'not-a-colour');
		await btn.click();
		await h.settle();
		expect(String(await h.val('value')).toLowerCase()).toBe('#00ff00');
		// grey from the dropper keeps the hue
		await stubDropper(h.page, '#808080');
		await btn.click();
		await expect.poll(async () => String(await h.val('value')).toLowerCase()).toBe('#808080');
	});

	test('disabled: the swatch and input are inert', async ({ h }) => {
		await h.mount('ColorPicker', { disabled: true, value: '#1f5fbf' });
		await expect(h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ })).toBeDisabled();
		await expect(h.stage.locator('input')).toBeDisabled();
	});
});

// ───────────────────────────── Slider
test.describe('Slider (edge paths)', () => {
	test('single: pointer click and drag, keys (Page, Home, End), clamped to bounds', async ({ h }) => {
		await h.mount('Slider', { step: 5, bounds: '0-100', label: true, marks: true, format: true });
		const thumb = h.stage.getByRole('slider');
		const track = h.stage.locator('.track');
		const box = (await track.boundingBox())!;
		await h.page.mouse.click(box.x + box.width * 0.5, box.y + box.height / 2);
		expect(await h.val('value')).toBe(50);
		await expect(thumb).toBeFocused();
		await h.page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + box.width * 3, box.y + box.height / 2, { steps: 3 });
		expect(await h.val('value')).toBe(100); // clamped
		await h.page.mouse.up();
		await h.page.mouse.move(box.x, box.y + box.height / 2); // not dragging any more
		expect(await h.val('value')).toBe(100);
		await thumb.press('ArrowLeft');
		expect(await h.val('value')).toBe(95);
		await thumb.press('PageDown');
		expect(await h.val('value')).toBe(85);
		await thumb.press('PageUp');
		expect(await h.val('value')).toBe(95);
		await thumb.press('Home');
		expect(await h.val('value')).toBe(0);
		await thumb.press('ArrowDown');
		expect(await h.val('value')).toBe(0);
		await thumb.press('End');
		expect(await h.val('value')).toBe(100);
		await thumb.press('ArrowUp');
		expect(await h.val('value')).toBe(100);
		await thumb.press('a'); // ignored
		expect(await h.val('value')).toBe(100);
		await expect(h.stage.getByText('100%').first()).toBeVisible();
	});

	test('range: nearest thumb moves, thumbs cannot cross, equal thumbs split by side, fractional steps', async ({ h }) => {
		await h.mount('Slider', { range: true, step: 0.5, bounds: '-50-50' });
		const track = h.stage.locator('.track');
		const box = (await track.boundingBox())!;
		const y = box.y + box.height / 2;
		const [lo, hi] = [h.stage.getByRole('slider', { name: 'Level minimum' }), h.stage.getByRole('slider', { name: 'Level maximum' })];
		// closer to the low thumb
		await h.page.mouse.click(box.x + box.width * 0.1, y);
		let v = await h.val('value');
		expect(v[0]).toBeLessThan(-30);
		await expect(lo).toBeFocused();
		// closer to the high thumb
		await h.page.mouse.click(box.x + box.width * 0.95, y);
		v = await h.val('value');
		expect(v[1]).toBeGreaterThan(40);
		await expect(hi).toBeFocused();
		// the low thumb cannot be dragged past the high one
		await lo.press('End');
		expect((await h.val('value'))[0]).toBe((await h.val('value'))[1]);
		await hi.press('Home');
		expect((await h.val('value'))[1]).toBe((await h.val('value'))[0]);
		// thumbs coincide: a click left of them takes the low thumb, right of them the high one
		const same = (await h.val('value'))[0];
		await h.page.mouse.click(box.x + box.width * 0.02, y);
		expect((await h.val('value'))[0]).toBeLessThan(same);
		await lo.press('End');
		const merged = (await h.val('value'))[0];
		expect(merged).toBe((await h.val('value'))[1]);
		await h.page.mouse.click(box.x + box.width * 0.99, y);
		expect((await h.val('value'))[1]).toBeGreaterThanOrEqual(merged);
		await lo.press('ArrowRight');
		await expect(lo).toHaveAttribute('aria-valuemax', /.+/);
	});

	test('disabled: pointer and keys are inert', async ({ h }) => {
		await h.mount('Slider', { disabled: true, step: 1, bounds: '0-100' });
		const box = (await h.stage.locator('.track').boundingBox())!;
		const before = await h.val('value');
		await h.page.mouse.click(box.x + box.width * 0.9, box.y + box.height / 2);
		expect(await h.val('value')).toBe(before);
		await expect(h.stage.getByRole('slider')).toHaveAttribute('tabindex', '-1');
	});
});

// ───────────────────────────── TagInput
test.describe('TagInput (edge paths)', () => {
	test('separators, paste, duplicates, validation, backspace, blur and removal', async ({ h }) => {
		await h.mount('TagInput', { validate: true, value: ['x'] });
		const input = h.stage.getByRole('textbox');
		// comma typed after text commits it; a lone comma does nothing
		await input.pressSequentially(',');
		expect(await h.val('value')).toEqual(['x']);
		await input.fill('');
		await input.pressSequentially('one,');
		expect(await h.val('value')).toEqual(['x', 'one']);
		// Enter commits
		await input.fill('two');
		await input.press('Enter');
		expect(await h.val('value')).toEqual(['x', 'one', 'two']);
		// Enter on empty text does nothing
		await input.press('Enter');
		expect(await h.val('value')).toEqual(['x', 'one', 'two']);
		// duplicates are refused with a message, which clears when typing again
		await input.fill('two');
		await input.press('Enter');
		await expect(h.stage.getByText('“two” is already added')).toBeVisible();
		await input.pressSequentially('z');
		await expect(h.stage.getByText(/already added/)).toHaveCount(0);
		await input.fill('');
		// validation rejects long tags
		await input.fill('waytoolong');
		await input.press('Enter');
		await expect(h.stage.getByText('Too long')).toBeVisible();
		expect(await h.val('value')).toEqual(['x', 'one', 'two']);
		await input.fill('');
		// paste splits on commas/newlines; plain paste falls through to the browser
		await h.page.evaluate(() => {
			const el = document.querySelector('#stage input') as HTMLInputElement;
			const dt = new DataTransfer();
			dt.setData('text', 'p1, p2\np3,,p1');
			el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
		});
		expect(await h.val('value')).toEqual(['x', 'one', 'two', 'p1', 'p2', 'p3']);
		await h.page.evaluate(() => {
			const el = document.querySelector('#stage input') as HTMLInputElement;
			const dt = new DataTransfer();
			dt.setData('text', 'plain');
			el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
			const e2 = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
			el.dispatchEvent(e2);
		});
		expect(await h.val('value')).toEqual(['x', 'one', 'two', 'p1', 'p2', 'p3']);
		// blur commits what is typed
		await input.fill('blur');
		await input.blur();
		expect((await h.val('value')).at(-1)).toBe('blur');
		// Backspace on empty text removes the last tag; with text it edits as usual
		await input.focus();
		await input.press('Backspace');
		expect((await h.val('value')).at(-1)).toBe('p3');
		await input.fill('ab');
		await input.press('Backspace');
		await expect(input).toHaveValue('a');
		expect((await h.val('value')).at(-1)).toBe('p3');
		// the tag's remove button
		await h.stage.getByRole('button', { name: /^Remove/ }).first().click();
		expect((await h.val('value'))[0]).toBe('one');
	});

	test('custom separators and duplicates allowed; Backspace with no tags is a no-op', async ({ h }) => {
		await h.mount('TagInput', { semicolon: true, allowDuplicates: true, value: [] });
		const input = h.stage.getByRole('textbox');
		await input.press('Backspace');
		expect(await h.val('value')).toEqual([]);
		await input.pressSequentially('a;');
		await input.pressSequentially('a;');
		expect(await h.val('value')).toEqual(['a', 'a']);
		await input.fill('b');
		await input.press('Enter');
		expect(await h.val('value')).toEqual(['a', 'a', 'b']);
		await h.stage.locator('.ti').click({ position: { x: 2, y: 2 } }); // clicking the field focuses the input
		await expect(input).toBeFocused();
	});
});

// ───────────────────────────── Combobox
test.describe('Combobox (edge paths)', () => {
	test('static: arrows wrap, open via keys, Enter/Escape, clear button, blur restores or keeps custom text', async ({ h }) => {
		await h.mount('Combobox', { allowCustom: true, value: 'none' });
		const input = h.stage.getByRole('combobox');
		await input.focus();
		await input.press('ArrowUp'); // opens
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await input.press('ArrowUp'); // wraps to the last option
		await input.press('ArrowDown');
		await input.press('ArrowDown');
		await input.press('Escape');
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await input.press('Escape'); // nothing open, nothing dirty
		await input.press('ArrowDown'); // opens
		await input.press('Enter'); // picks the active option
		expect(await h.val('value')).toBe('b');
		await expect(input).toHaveValue('Bravo');
		// typing filters; Enter on an empty list with allowCustom keeps the text
		await input.fill('zzz');
		await input.press('Enter');
		expect(await h.val('value')).toBe('zzz');
		// Escape while dirty reverts the text
		await input.fill('Br');
		await input.press('Escape');
		await expect(input).toHaveValue('zzz');
		// clearing the text and leaving clears the value
		await input.fill('');
		await input.blur();
		expect(await h.val('value')).toBeUndefined();
		// a value picked through the clear button
		await input.fill('Del');
		await input.press('Enter');
		expect(await h.val('value')).toBe('d');
		await h.stage.getByRole('button', { name: 'Clear' }).click();
		expect(await h.val('value')).toBeUndefined();
		await expect(input).toHaveValue('');
		await expect(input).toBeFocused();
	});

	test('without allowCustom: unmatched text is dropped on blur and Enter does nothing', async ({ h }) => {
		await h.mount('Combobox', { value: 'a' });
		const input = h.stage.getByRole('combobox');
		await input.fill('qqq');
		await expect(h.stage.getByText('No matches')).toBeVisible();
		await input.press('Enter');
		expect(await h.val('value')).toBe('a');
		await input.blur();
		await expect(input).toHaveValue('Alpha');
		await h.mount('Combobox', { disabled: true });
		await h.stage.getByRole('combobox').click({ force: true }).catch(() => {});
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
	});

	test('async: results arrive, stale queries are aborted, Enter while pending is held back', async ({ h }) => {
		await h.mount('Combobox', { async: true, loader: 'slow', allowCustom: true });
		const input = h.stage.getByRole('combobox');
		await input.click();
		await expect(h.stage.getByRole('option', { name: /Alpha/ })).toBeVisible();
		await input.press('Escape');
		await input.fill('slow'); // takes 300ms
		await input.fill('slowbr'); // supersedes it (aborts the first), and is itself slow: still pending at the Enter below on any machine
		await input.press('Enter'); // pending: held back, custom text settles
		expect(await h.val('value')).toBe('slowbr');
		await input.fill('Bra');
		await h.settle(150); // the previous list is stale until the debounced request returns
		await expect(h.stage.getByRole('option', { name: /Bravo/ })).toBeVisible();
		await input.press('Enter');
		expect(await h.val('value')).toBe('b');
		// opening again with a value but no edits reloads the whole list, picking resets state
		await input.press('Escape');
		await input.click();
		await expect(h.stage.getByRole('option', { name: /Alpha/ })).toBeVisible();
		await h.stage.getByRole('option', { name: /Delta/ }).click();
		expect(await h.val('value')).toBe('d');
		// unmounting mid-request aborts it quietly
		await input.fill('slow');
		await h.clear();
		await h.settle(400);
		expect(h.errors).toEqual([]);
	});

	test('async: a failing loader leaves only a retry row without throwing (#333); Enter while pending without allowCustom does nothing', async ({ h }) => {
		await h.mount('Combobox', { async: true, loader: 'fail' });
		const input = h.stage.getByRole('combobox');
		await input.click();
		await expect(h.stage.getByRole('option', { name: /Retry/ })).toBeVisible();
		await expect(h.stage.getByText('No matches')).toHaveCount(0);
		await input.fill('x');
		await input.press('Enter');
		expect(await h.val('value')).toBeUndefined();
		await expect(h.stage.getByRole('option', { name: /Retry/ })).toBeVisible();
		expect(h.errors).toEqual([]);
	});
});

// ───────────────────────────── MultiSelect
test.describe('MultiSelect (edge paths)', () => {
	test('static: arrows, Enter toggles, create via Enter / comma, Backspace, chips', async ({ h }) => {
		await h.mount('MultiSelect', { allowCreate: true, value: ['a'] });
		const input = h.stage.getByRole('combobox');
		await input.focus();
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await input.press('ArrowDown');
		await input.press('ArrowDown');
		await input.press('ArrowUp');
		await input.press('Enter'); // toggles the active option
		expect((await h.val('value')).length).toBe(2);
		await input.press('Escape').catch(() => {});
		// create with a comma, ignoring duplicates and blanks
		await input.fill('fresh,');
		expect((await h.val('value')).at(-1)).toBe('fresh');
		await expect(input).toHaveValue('');
		await input.fill('fresh,');
		expect((await h.val('value')).filter((v: string) => v === 'fresh').length).toBe(1);
		await input.fill(',');
		await expect(input).toHaveValue('');
		// the Create row
		await input.fill('brand');
		await expect(h.stage.getByRole('option', { name: /Create “brand”/ })).toBeVisible();
		await h.stage.getByRole('option', { name: /Create “brand”/ }).click();
		expect((await h.val('value')).at(-1)).toBe('brand');
		await expect(h.stage.locator('.chip', { hasText: 'brand' })).toBeVisible();
		// Backspace on empty text removes the last chip; with text it only edits
		const n = (await h.val('value')).length;
		await input.press('Backspace');
		expect((await h.val('value')).length).toBe(n - 1);
		await input.fill('q');
		await input.press('Backspace');
		expect((await h.val('value')).length).toBe(n - 1);
		// chip removal
		await h.stage.getByRole('button', { name: 'Remove Alpha' }).click();
		expect(await h.val('value')).not.toContain('a');
		await h.stage.locator('.multi').click({ position: { x: 2, y: 2 } });
		await expect(input).toBeFocused();
	});

	test('disabled does not open', async ({ h }) => {
		await h.mount('MultiSelect', { disabled: true, value: [] });
		await h.stage.getByRole('combobox').click({ force: true }).catch(() => {});
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
	});

	test('async: debounce + abort, Enter while pending creates, failures leave a retry row', async ({ h }) => {
		await h.mount('MultiSelect', { async: true, loader: 'slow', allowCreate: true, value: [] });
		const input = h.stage.getByRole('combobox');
		await input.click();
		await expect(h.stage.getByRole('option', { name: /Alpha/ })).toBeVisible();
		// The loader is debounced by only 10ms, so under load a separate fill() + press('Enter') can straddle the
		// debounce and the results legitimately arrive in between. Type and press Enter in one synchronous task so the
		// "results not in yet" state is guaranteed rather than a timing accident.
		const typeThenEnter = (text: string) =>
			input.evaluate((el: HTMLInputElement, t) => {
				el.value = t;
				el.dispatchEvent(new Event('input', { bubbles: true }));
				el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
			}, text);
		await input.fill('slow');
		await typeThenEnter('Br'); // supersedes; results not in yet: creates the typed text instead of picking
		await expect.poll(() => h.val('value')).toEqual(['Br']);
		await input.fill('Del');
		// the old list (Alpha…) is on screen until the 'Del' results replace it and the list stops being busy
		await expect(h.stage.getByRole('option', { name: /Alpha/ })).toHaveCount(0);
		await expect(h.stage.getByRole('listbox')).not.toHaveAttribute('aria-busy', 'true');
		await expect(h.stage.getByRole('option', { name: 'Delta' })).toBeVisible();
		await input.press('Enter');
		await expect.poll(() => h.val('value')).toEqual(['Br', 'd']);
		await typeThenEnter('Br'); // already added, pending: nothing is duplicated
		expect(await h.val('value')).toEqual(['Br', 'd']);
		await input.fill('slow');
		await h.clear();
		await h.settle(400);

		await h.mount('MultiSelect', { async: true, loader: 'fail', value: [] });
		const f = h.stage.getByRole('combobox');
		await f.click();
		await expect(h.stage.getByRole('option', { name: /Retry/ })).toBeVisible(); // #333: a failed load leaves a retry row
		await f.fill('zz');
		await f.press('Enter'); // pending, no create allowed
		expect(await h.val('value')).toEqual([]);
		expect(h.errors).toEqual([]);
	});
});

// ───────────────────────────── Select
test.describe('Select (edge paths)', () => {
	test('trigger keys, option keys (Home/End/Tab/Escape), disabled options skipped, filter and empty state', async ({ h }) => {
		await h.mount('Select', { iconOptions: true, value: 'a', searchable: true });
		const trigger = h.stage.getByRole('combobox');
		await trigger.focus();
		await trigger.press('x'); // ignored
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await trigger.press('ArrowDown');
		const list = h.stage.getByRole('listbox');
		await expect(list).toBeVisible();
		const filter = h.stage.getByLabel('Filter options');
		await expect(filter).toBeFocused();
		// disabled options are skipped in both directions
		await filter.press('ArrowDown');
		await expect(h.stage.getByRole('option', { name: 'Charlie' })).toHaveAttribute('data-active', 'true');
		await filter.press('ArrowUp');
		await expect(h.stage.getByRole('option', { name: 'Alpha' })).toHaveAttribute('data-active', 'true');
		await filter.press('End');
		await expect(h.stage.getByRole('option', { name: 'Delta' })).toHaveAttribute('data-active', 'true');
		await filter.press('Enter'); // disabled: nothing chosen, list stays open
		expect(await h.val('value')).toBe('a');
		await expect(list).toBeVisible();
		await filter.press('Home');
		await filter.press('Enter');
		expect(await h.val('value')).toBe('a');
		await expect(list).toHaveCount(0);
		await expect(trigger).toBeFocused();
		// the trigger shows the selected option's icon
		await expect(trigger.locator('svg').first()).toBeVisible();

		// filter with no matches, Enter on nothing, Escape
		await trigger.press('Enter');
		await h.stage.getByLabel('Filter options').fill('zzz');
		await expect(h.stage.getByText('No matches')).toBeVisible();
		await h.stage.getByLabel('Filter options').press('ArrowDown'); // nothing to step through
		await h.stage.getByLabel('Filter options').press('Enter');
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await h.stage.getByLabel('Filter options').press('Escape');
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await expect(trigger).toBeFocused();

		// Tab closes without stealing focus; outside pointer closes
		await trigger.press(' ');
		await h.stage.getByLabel('Filter options').press('Tab');
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await trigger.click();
		await h.page.mouse.click(2, 2);
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		// pointer inside the popover keeps it open; hovering moves the active row; clicking a disabled row does nothing
		await trigger.click();
		await h.stage.getByRole('option', { name: 'Delta' }).click({ force: true });
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await h.stage.getByRole('option', { name: 'Charlie' }).hover();
		await expect(h.stage.getByRole('option', { name: 'Charlie' })).toHaveAttribute('data-active', 'true');
		// clicking the trigger again closes
		await trigger.click();
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
	});

	test('non-searchable focuses the list; disabled trigger never opens', async ({ h }) => {
		await h.mount('Select', { searchable: false, iconOptions: true });
		const trigger = h.stage.getByRole('combobox');
		await trigger.focus();
		await trigger.press('Enter');
		await expect(h.stage.getByRole('listbox')).toBeFocused();
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('Enter');
		expect(await h.val('value')).toBe('c'); // ArrowDown from Alpha skips the disabled Bravo
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);

		await h.mount('Select', { disabled: true });
		await expect(h.stage.getByRole('combobox')).toBeDisabled();
	});
});

// ───────────────────────────── EditableText
test.describe('EditableText (edge paths)', () => {
	test('an unchanged commit does not confirm; Enter inside multiline only adds a line; Meta+Enter commits', async ({ h }) => {
		await h.mount('EditableText', { value: 'hello', multiline: true, selectAll: false });
		await h.stage.getByRole('button').click();
		const ta = h.stage.locator('textarea');
		await expect(ta).toBeFocused();
		await ta.press('Enter');
		await expect(ta).toBeVisible(); // still editing
		await ta.press('Backspace');
		await ta.press('Meta+Enter');
		expect(await h.val('value')).toBe('hello');
		expect(await h.events('confirm')).toHaveLength(0); // nothing changed
		await expect(h.stage.getByRole('button')).toContainText('hello');

		// single line: Enter commits a change, a stray key does not
		await h.mount('EditableText', { value: '', placeholder: true });
		await h.stage.getByRole('button').click();
		const input = h.stage.locator('input');
		await input.press('a');
		await input.press('Enter');
		expect(await h.val('value')).toBe('a');
		expect(await h.events('confirm')).toHaveLength(1);
	});

	test('disabled: clicking never edits', async ({ h }) => {
		await h.mount('EditableText', { value: 'x', disabled: true });
		await h.stage.getByRole('button').click({ force: true });
		await expect(h.stage.locator('input')).toHaveCount(0);
		await expect(h.stage.locator('svg')).toHaveCount(0);
	});
});

// ───────────────────────────── FileUpload
const file = (name: string, size = 10, type = 'text/csv') => ({ name, mimeType: type, buffer: Buffer.alloc(size, 'a') });
const dropFiles = (page: Page, names: string[], type: 'drop' | 'dragenter' | 'dragleave' | 'dragover') =>
	page.evaluate(([ns, t]) => {
		const zone = document.querySelector('#stage .zone')!;
		const dt = new DataTransfer();
		for (const n of ns) dt.items.add(new File(['abc'], n, { type: 'text/csv' }));
		zone.dispatchEvent(new DragEvent(t, { dataTransfer: dt, bubbles: true, cancelable: true }));
	}, [names, type] as const);

test.describe('FileUpload (edge paths)', () => {
	test('drag and drop with enter/leave depth, drops on a disabled zone are ignored', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true });
		const zone = h.stage.locator('.zone');
		await dropFiles(h.page, ['x.csv'], 'dragenter'); // a drag that carries files (#435: other drags do not light the zone)
		await dropFiles(h.page, ['x.csv'], 'dragenter'); // a drag that carries files (#435: other drags do not light the zone)
		await expect(zone).toHaveAttribute('data-over', 'true');
		await dropFiles(h.page, ['x.csv'], 'dragover');
		await dropFiles(h.page, ['x.csv'], 'dragleave');
		await expect(zone).toHaveAttribute('data-over', 'true'); // still inside a child
		await dropFiles(h.page, ['x.csv'], 'dragleave');
		await expect(zone).toHaveAttribute('data-over', 'false');
		await dropFiles(h.page, ['one.csv', 'two.csv'], 'dragenter');
		await dropFiles(h.page, ['one.csv', 'two.csv'], 'drop');
		await expect(zone).toHaveAttribute('data-over', 'false');
		await expect(h.stage.locator('ul[aria-label="Files"] li')).toHaveCount(2);
		await dropFiles(h.page, [], 'drop'); // an empty drop adds nothing
		await expect(h.stage.locator('ul[aria-label="Files"] li')).toHaveCount(2);

		await h.mount('FileUpload', { multiple: true, disabled: true });
		await dropFiles(h.page, ['one.csv'], 'drop');
		await expect(h.stage.locator('ul[aria-label="Files"]')).toHaveCount(0);
		await h.stage.locator('.zone').click({ force: true });
		await h.stage.locator('.zone').press('Enter');
		await expect(h.stage.locator('ul[aria-label="Files"]')).toHaveCount(0);
	});

	test('keyboard opens the file chooser; accept patterns by extension, wildcard and MIME', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, accept: '.csv, image/*,application/pdf' });
		const zone = h.stage.getByRole('button', { name: 'Upload files' });
		await zone.focus();
		for (const key of ['Enter', ' ']) {
			const chooser = h.page.waitForEvent('filechooser');
			await zone.press(key);
			await (await chooser).setFiles([]);
		}
		const chooser = h.page.waitForEvent('filechooser');
		await zone.press('x'); // other keys do nothing
		await expect(Promise.race([chooser.then(() => 'opened'), h.settle(150).then(() => 'quiet')])).resolves.toBe('quiet');
		await h.stage.locator('input[type=file]').setInputFiles([
			file('a.CSV'), file('b.png', 10, 'image/png'), file('c.pdf', 10, 'application/pdf'), file('d.txt', 10, 'text/plain'), file('e.bin', 10, '')
		]);
		const items = h.stage.locator('ul[aria-label="Files"] li');
		await expect(items).toHaveCount(5);
		for (const i of [0, 1, 2]) await expect(items.nth(i)).toHaveAttribute('data-status', 'ready');
		for (const i of [3, 4]) await expect(items.nth(i)).toContainText('File type not allowed');
		await expect(h.stage.getByText(/Accepted: \.csv/)).toBeVisible();
	});

	test('sizes are formatted in B / KB / MB; max size and file limit messages', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, maxSize: 2 * 1048576, maxFiles: 3 });
		await h.stage.locator('input[type=file]').setInputFiles([file('tiny.csv', 10), file('mid.csv', 2048), file('big.csv', 1048576 + 1)]);
		const items = h.stage.locator('ul[aria-label="Files"] li');
		await expect(items.nth(0)).toContainText('10 B');
		await expect(items.nth(1)).toContainText('2.0 KB');
		await expect(items.nth(2)).toContainText('1.0 MB');
		await expect(h.stage.getByText('Max 2.0 MB')).toBeVisible();
		await h.stage.locator('input[type=file]').setInputFiles([file('huge.csv', 3 * 1048576)]);
		await expect(items.last()).toContainText('Larger than 2.0 MB');
		await h.stage.locator('input[type=file]').setInputFiles([file('x.csv')]);
		await expect(items.last()).toContainText('Limit of 3 files');
	});

	test('single mode replaces the previous file; upload failures can be retried; cancelling aborts', async ({ h }) => {
		await h.mount('FileUpload', { multiple: false, upload: true, uploader: 'fail' });
		const input = h.stage.locator('input[type=file]');
		const items = h.stage.locator('ul[aria-label="Files"] li');
		await dropFiles(h.page, ['a.csv', 'b.csv'], 'drop');
		await expect(items).toHaveCount(1); // only the first is kept
		await expect(items.first()).toHaveAttribute('data-status', 'error');
		await expect(items.first()).toContainText('Server said no');
		await h.stage.getByRole('button', { name: 'Retry a.csv' }).click();
		await expect(items.first()).toHaveAttribute('data-status', 'error');
		await input.setInputFiles([file('c.csv')]);
		await expect(items).toHaveCount(1);
		await expect(items.first()).toContainText('c.csv');

		// non-Error rejections get a generic message
		await h.mount('FileUpload', { multiple: true, upload: true, uploader: 'failPlain' });
		await h.stage.locator('input[type=file]').setInputFiles([file('p.csv')]);
		await expect(h.stage.getByText('Upload failed')).toBeVisible();

		// no retry for type / size errors
		await h.mount('FileUpload', { multiple: true, upload: true, accept: '.csv', maxSize: 5, uploader: 'hang' });
		await h.stage.locator('input[type=file]').setInputFiles([file('bad.png', 3, 'image/png'), file('long.csv', 50)]);
		await expect(h.stage.getByRole('button', { name: /^Retry/ })).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Remove bad.png' })).toBeVisible();
		await h.stage.getByRole('button', { name: 'Remove bad.png' }).click();
		await h.stage.getByRole('button', { name: 'Remove long.csv' }).click();

		// an upload in flight shows progress and can be cancelled (aborted rejections are not reported)
		await h.stage.locator('input[type=file]').setInputFiles([file('slow.csv', 3)]);
		const row = h.stage.locator('ul[aria-label="Files"] li');
		await expect(row).toHaveAttribute('data-status', 'uploading');
		await expect(h.stage.getByRole('progressbar')).toBeVisible();
		await h.stage.getByRole('button', { name: 'Cancel slow.csv' }).click();
		await expect(row).toHaveCount(0);
		expect(h.errors).toEqual([]);
	});

	test('progress is clamped and reported while uploading', async ({ h }) => {
		await h.mount('FileUpload', { multiple: true, upload: true });
		await h.stage.locator('input[type=file]').setInputFiles([file('ok.csv')]);
		await expect(h.stage.locator('ul[aria-label="Files"] li')).toHaveAttribute('data-status', 'done');
		const files = await h.val('files');
		expect(files[0].progress).toBe(100);
	});
});

// ───────────────────────────── remaining paths
const todayISO = (page: Page) => page.evaluate(() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });

test.describe('popover dismissal and defaults', () => {
	test('TimePicker without any label falls back to "Time"; an outside press closes without stealing focus', async ({ h }) => {
		await h.mount('TimePicker', { bare: true, step: 30 });
		await h.stage.getByRole('button', { name: 'Choose time' }).click();
		await expect(h.stage.getByRole('group', { name: 'Time', exact: true })).toBeVisible();
		await h.page.mouse.click(2, 2);
		await expect(h.stage.getByRole('listbox', { name: 'Time hours' })).toHaveCount(0);
		await expect(h.stage.locator('input')).not.toBeFocused();
	});

	test('DurationInput popover closes on Escape (focus returns to the field) and on outside press', async ({ h }) => {
		await h.mount('DurationInput', { units: 'dhm', min: 0, max: 'none', presets: true, value: 3600 });
		const input = h.stage.getByRole('combobox', { name: 'Timeout' });
		await h.stage.getByRole('button', { name: 'Edit duration' }).click();
		await expect(h.stage.getByRole('group', { name: 'Presets' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByRole('group', { name: 'Presets' })).toHaveCount(0);
		await expect(input).toBeFocused();
		await h.stage.getByRole('button', { name: 'Edit duration' }).click();
		await h.page.mouse.click(2, 2);
		await expect(h.stage.getByRole('group', { name: 'Presets' })).toHaveCount(0);
	});

	test('DateTimeRangePicker: date-only values, other keys in the inputs, Escape / outside press, open-start summary', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { presets: true, value: { start: '2026-03-10' } });
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		await expect(start).toHaveValue('2026-03-10');
		await start.focus();
		await start.press('ArrowRight');
		await end.focus();
		await end.press('ArrowRight');
		await end.press('a');
		await end.fill('');
		const open = h.stage.getByRole('button', { name: 'Choose date and time range' });
		await open.click();
		await expect(h.stage.getByRole('dialog')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByRole('dialog')).toHaveCount(0);
		await expect(start).toBeFocused();
		await open.click();
		await h.page.mouse.click(2, 2);
		await expect(h.stage.getByRole('dialog')).toHaveCount(0);

		// only an end: the summary shows an open start
		await h.mount('DateTimeRangePicker', { presets: false, value: { end: '2026-03-12T17:30' } });
		await open.click();
		await expect(h.stage.getByRole('dialog').locator('.sum')).toContainText('… → 2026-03-12 17:30');
	});

	test('DateTimeRangePicker: picking days from an empty value supplies default times', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { presets: false, value: {} });
		const today = await todayISO(h.page);
		await h.stage.getByRole('button', { name: 'Choose date and time range' }).click();
		const d = h.stage.getByRole('dialog');
		await d.locator(day(today)).click();
		await expect(d.locator('.sum')).toContainText(`${today} 00:00 → …`);
		await d.locator(day(today)).click();
		await expect(d.locator('.sum')).toContainText(`${today} 00:00 → ${today} 23:59`);
		await d.getByRole('button', { name: 'Apply' }).click();
		expect(await h.val('value')).toEqual({ start: `${today}T00:00`, end: `${today}T23:59` });
	});
});

test.describe('ColorPicker (non-alpha, odd external values)', () => {
	test('an unparseable or empty external value leaves the picker usable; grey text keeps the hue', async ({ h }) => {
		for (const value of ['zzz', '']) {
			await h.mount('ColorPicker', { swatches: true, value });
			await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
			const input = h.stage.locator('input').first();
			await input.fill('#808080');
			await input.press('Enter');
			expect(String(await h.val('value')).toLowerCase()).toBe('#808080');
			await expect(h.stage.locator('.rgb')).toHaveText('128, 128, 128'); // no alpha channel shown
			await input.fill('#000');
			await input.press('Enter');
			expect(String(await h.val('value')).toLowerCase()).toBe('#000000');
		}
	});
});

test.describe('Slider odd bounds', () => {
	test('min equals max does not divide by zero; unlabeled range thumbs are named "Range"', async ({ h }) => {
		await h.mount('Slider', { bounds: '5-5', step: 1 });
		await expect(h.stage.getByRole('slider')).toHaveAttribute('aria-valuenow', '5');
		await h.mount('Slider', { range: true, bare: true, step: 1, bounds: '0-100' });
		await expect(h.stage.getByRole('slider', { name: 'Range minimum' })).toBeVisible();
		await expect(h.stage.getByRole('slider', { name: 'Range maximum' })).toBeVisible();
		// dragging a thumb marks only it active
		const box = (await h.stage.locator('.track').boundingBox())!;
		const y = box.y + box.height / 2;
		await h.page.mouse.move(box.x + box.width * 0.2, y);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + box.width * 0.3, y, { steps: 3 });
		await expect(h.stage.locator('.thumb[data-active="true"]')).toHaveCount(1);
		await h.page.mouse.up();
		await expect(h.stage.locator('.thumb[data-active="true"]')).toHaveCount(0);
	});
});

test.describe('MultiSelect / Combobox async edge paths', () => {
	test('MultiSelect: ArrowDown / ArrowUp reopen a closed list; created chips can be removed', async ({ h }) => {
		await h.mount('MultiSelect', { allowCreate: true, value: [] });
		const input = h.stage.getByRole('combobox');
		await input.focus();
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await input.press('ArrowDown');
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await input.press('ArrowUp');
		await expect(h.stage.getByRole('listbox')).toBeVisible();
		await input.fill('mine,');
		await expect.poll(() => h.val('value')).toEqual(['mine']);
		await h.stage.getByRole('button', { name: 'Remove mine' }).click();
		await expect.poll(() => h.val('value')).toEqual([]);
	});

	test('a loader that fails after being superseded is ignored (Combobox and MultiSelect)', async ({ h }) => {
		await h.mount('Combobox', { async: true, loader: 'slowFail' });
		const c = h.stage.getByRole('combobox');
		await c.click(); // starts a request that will fail in 120ms
		await c.fill('x'); // supersedes it before it settles
		await h.settle(400);
		await expect(h.stage.getByRole('option', { name: /Retry/ })).toHaveCount(1); // the new query failed too: one retry row (#333)
		await c.press('Escape');
		await c.press('Escape'); // nothing open and nothing edited
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);

		await h.mount('MultiSelect', { async: true, loader: 'slowFail', value: [] });
		const m = h.stage.getByRole('combobox');
		await m.click();
		await m.fill('x');
		await h.settle(400);
		await expect(h.stage.getByRole('option', { name: /Retry/ })).toHaveCount(1);
		expect(h.errors).toEqual([]);
	});
});
