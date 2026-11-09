import { test, expect } from './fixtures';

const day = (iso: string) => `button.day[data-iso="${iso}"]`;

// ───────────────────────────── Calendar
test.describe('Calendar (remaining paths)', () => {
	test('previous month / next year buttons move the visible month', async ({ h }) => {
		await h.mount('Calendar', { mode: 'single', value: 'set' });
		const title = h.stage.locator('.title');
		await expect(title).toContainText('March 2026');
		await h.stage.getByRole('button', { name: 'Previous month' }).click();
		await expect(title).toContainText('February 2026');
		await h.stage.getByRole('button', { name: 'Next year' }).click();
		await expect(title).toContainText('February 2027');
	});

	test('PageUp / PageDown move a month, with Shift a year; other keys are ignored', async ({ h }) => {
		await h.mount('Calendar', { mode: 'single', value: 'set' });
		const focused = () => h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.iso);
		await h.stage.locator(day('2026-03-15')).focus();
		await h.page.keyboard.press('PageDown');
		await expect.poll(focused).toBe('2026-04-15');
		await h.page.keyboard.press('Shift+PageDown');
		await expect.poll(focused).toBe('2027-04-15');
		await h.page.keyboard.press('PageUp');
		await expect.poll(focused).toBe('2027-03-15');
		await h.page.keyboard.press('Shift+PageUp');
		await expect.poll(focused).toBe('2026-03-15');
		await h.page.keyboard.press('x');
		await h.settle();
		expect(await focused()).toBe('2026-03-15');
		await expect(h.stage.locator('.title')).toContainText('March 2026');
	});

	test('a click that reaches a disabled day (stale DOM) is ignored', async ({ h }) => {
		await h.mount('Calendar', { mode: 'single', min: true, value: 'set' });
		await h.page.evaluate((sel) => {
			const b = document.querySelector<HTMLButtonElement>(sel)!;
			b.disabled = false; // the browser would never deliver a click to a disabled button
			b.click();
		}, day('2026-03-04'));
		expect(await h.val('value')).toBe('2026-03-15');
		expect(await h.events('pick')).toHaveLength(0);
	});
});

// ───────────────────────────── ColorPicker
test.describe('ColorPicker (remaining paths)', () => {
	test('an invalid external value is ignored and the field keeps showing the last good colour', async ({ h }) => {
		await h.mount('ColorPicker', { value: '#1f5fbf' });
		const input = h.stage.locator('input');
		await expect(input).toHaveValue('#1f5fbf');
		await h.set('value', 'not-a-colour');
		await h.settle();
		await expect(input).toHaveValue('#1f5fbf');
		await h.set('value', '');
		await h.settle();
		await expect(input).toHaveValue('#1f5fbf');
		await h.set('value', '#00ff00');
		await expect(input).toHaveValue('#00ff00');
	});

	test('an external change to a grey keeps the hue the user had chosen', async ({ h }) => {
		await h.mount('ColorPicker', { value: '#e34948' });
		await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
		const hue = h.stage.getByRole('slider', { name: 'Hue' });
		const before = await hue.getAttribute('aria-valuenow');
		await h.set('value', '#808080');
		await expect(h.stage.locator('input')).toHaveValue('#808080');
		expect(await hue.getAttribute('aria-valuenow')).toBe(before);
		await h.set('value', '#000000');
		await expect(h.stage.locator('input')).toHaveValue('#000000');
		expect(await hue.getAttribute('aria-valuenow')).toBe(before);
	});

	test('dragging does nothing when the picker is disabled while its panel is open', async ({ h }) => {
		await h.mount('ColorPicker', { value: '#1f5fbf' }, { bind: ['disabled'] });
		await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
		const hue = h.stage.getByRole('slider', { name: 'Hue' });
		await expect(hue).toBeVisible();
		await h.set('disabled', true);
		const box = (await hue.boundingBox())!;
		await h.page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 3 });
		await h.page.mouse.up();
		expect(await h.val('value')).toBe('#1f5fbf');
	});

	test('without EyeDropper support the panel has no "pick from screen" button', async ({ h }) => {
		await h.page.evaluate(() => {
			(window as any).__dropper = (window as any).EyeDropper;
			delete (window as any).EyeDropper;
		});
		try {
			await h.mount('ColorPicker', { swatches: true, value: '#1f5fbf' });
			await h.stage.getByRole('button', { name: /^Open (.+ )?color picker$/ }).click();
			await expect(h.stage.getByRole('slider', { name: 'Hue' })).toBeVisible();
			await expect(h.stage.getByRole('button', { name: 'Pick color from screen' })).toHaveCount(0);
		} finally {
			await h.page.evaluate(() => { (window as any).EyeDropper = (window as any).__dropper; delete (window as any).__dropper; });
		}
	});
});

// ───────────────────────────── disabled guards reached without a real user gesture
test.describe('disabled pickers ignore programmatic key events', () => {
	const press = (h: any, selector: string, key: string) =>
		h.page.evaluate(([s, k]: string[]) => document.querySelector(s)!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), [selector, key]);

	test('Combobox', async ({ h }) => {
		await h.mount('Combobox', { disabled: true });
		await press(h, '#stage input', 'ArrowDown');
		await h.settle();
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
		await expect(h.stage.locator('input')).toHaveAttribute('aria-expanded', 'false');
	});

	test('MultiSelect', async ({ h }) => {
		await h.mount('MultiSelect', { disabled: true, value: [] });
		await press(h, '#stage input', 'ArrowDown');
		await h.settle();
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
	});

	test('Select', async ({ h }) => {
		await h.mount('Select', { disabled: true });
		await press(h, '#stage button[role="combobox"]', 'ArrowDown');
		await h.settle();
		await expect(h.stage.getByRole('listbox')).toHaveCount(0);
	});
});

// ───────────────────────────── Combobox
test.describe('Combobox (remaining paths)', () => {
	test('Enter while results for the typed text are still loading never picks from the old list', async ({ h }) => {
		await h.mount('Combobox', { async: true, loader: 'slow' });
		const input = h.stage.locator('input');
		await input.fill('slow');
		await input.press('Enter'); // the 300ms load for "slow" is still pending
		expect(await h.val('value')).toBeUndefined();
		await expect(input).toHaveValue('slow');
		await h.mount('Combobox', { async: true, loader: 'slow', allowCustom: true });
		await input.fill('slow');
		await input.press('Enter');
		expect(await h.val('value')).toBe('slow');
	});
});

// ───────────────────────────── MultiSelect
test.describe('MultiSelect (remaining paths)', () => {
	test('a selected value with no known label is shown (and removable) by its raw value; value defaults to empty', async ({ h }) => {
		await h.mount('MultiSelect', {}, { props: { value: ['zzz'] } });
		await expect(h.stage.locator('.chip')).toContainText('zzz');
		await h.stage.getByRole('button', { name: 'Remove zzz' }).click();
		await expect(h.stage.locator('.chip')).toHaveCount(0);
		await h.mount('MultiSelect', {}, { props: { value: undefined } });
		await expect(h.stage.locator('.chip')).toHaveCount(0);
		await h.stage.locator('input').click();
		await h.stage.getByRole('option', { name: 'Alpha' }).click();
		await expect(h.stage.locator('.chip')).toContainText('Alpha');
	});
});

// ───────────────────────────── DatePicker
test.describe('DatePicker (remaining paths)', () => {
	test('Alt+ArrowDown opens the calendar; Escape closes it and returns focus; an outside press closes without stealing focus', async ({ h }) => {
		await h.mount('DatePicker', { value: '2026-03-10' });
		const input = h.stage.locator('input');
		const cal = h.stage.locator('.cal');
		await input.focus();
		await input.press('ArrowDown'); // without Alt: nothing
		await input.press('a'); // other keys: nothing
		await expect(cal).toHaveCount(0);
		await input.press('Alt+ArrowDown');
		await expect(cal).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(cal).toHaveCount(0);
		await expect(input).toBeFocused();
		await input.press('Alt+ArrowDown');
		await expect(cal).toBeVisible();
		await h.page.mouse.click(5, 5);
		await expect(cal).toHaveCount(0);
		await expect(input).not.toBeFocused();
	});
});

// ───────────────────────────── DateRangePicker / TimeRangePicker / DateTimeRangePicker
test.describe('range pickers start from an empty value', () => {
	test('DateRangePicker', async ({ h }) => {
		await h.mount('DateRangePicker', {}, { props: { value: undefined } });
		await expect(h.stage.getByLabel('Start date')).toHaveValue('');
		await h.stage.getByLabel('Start date').fill('2026-03-02');
		await h.stage.getByLabel('End date').fill('2026-03-09');
		await h.stage.getByLabel('End date').press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Choose date range' }).click();
		await h.stage.getByRole('list', { name: 'Presets' }).getByRole('button', { name: 'Today' }).click();
		await expect(h.stage.getByLabel('Start date')).toHaveValue(/^\d{4}-\d\d-\d\d$/);
		await expect(h.stage.getByLabel('Start date')).not.toHaveValue('2026-03-02');
	});

	test('TimeRangePicker', async ({ h }) => {
		await h.mount('TimeRangePicker', {}, { props: { value: undefined } });
		const start = h.stage.getByLabel('Start time');
		await expect(start).toHaveValue('');
		await start.fill('09:00');
		await start.press('Enter');
		await h.stage.getByLabel('End time').fill('17:30');
		await h.stage.getByLabel('End time').press('Enter');
		await expect(start).toHaveValue('09:00');
		await expect(h.stage.getByLabel('End time')).toHaveValue('17:30');
	});

	test('DateTimeRangePicker', async ({ h }) => {
		await h.mount('DateTimeRangePicker', {}, { props: { value: undefined } });
		await expect(h.stage.getByLabel('Start date and time')).toHaveValue('');
		await h.stage.getByLabel('Start date and time').fill('2026-03-02 09:00');
		await h.stage.getByLabel('End date and time').fill('2026-03-02 17:00');
		await h.stage.getByLabel('End date and time').press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Choose date and time range' }).click();
		await expect(h.stage.getByText('2026-03-02 09:00 → 2026-03-02 17:00')).toBeVisible();
	});
});

// ───────────────────────────── DateTimeRangePicker
test.describe('DateTimeRangePicker (remaining paths)', () => {
	test('a date-only value is shown as the bare date; unrelated keys do not commit; whitespace inside a date is rejected', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { value: undefined }, { props: { value: { start: '2026-03-01', end: '2026-03-02T10:00' } } });
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		await expect(start).toHaveValue('2026-03-01');
		await expect(end).toHaveValue('2026-03-02 10:00');
		// typing (any key but Enter) only edits the text
		await start.focus();
		await start.press('a');
		await start.press('Backspace');
		await end.focus();
		await end.press('x');
		await end.press('Backspace');
		expect(await h.events()).toHaveLength(0);
		// a tab character cannot be split into date + time
		await start.fill('2026-03-01\t09:00');
		await start.press('Enter');
		await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
		await expect(start).toHaveAttribute('aria-invalid', 'true');
	});

	test('Apply does nothing while the draft is incomplete, even if it is clicked anyway', async ({ h }) => {
		await h.mount('DateTimeRangePicker', {}, { props: { value: { start: '2026-03-01T09:00', end: '2026-03-02T10:00' } } });
		await h.stage.getByRole('button', { name: 'Choose date and time range' }).click();
		const apply = h.stage.getByRole('button', { name: 'Apply' });
		// starting a new range leaves the end undefined, so the draft cannot be applied
		await h.stage.locator(day('2026-03-18')).click();
		await expect(apply).toBeDisabled();
		await h.page.evaluate(() => {
			const b = [...document.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent?.trim() === 'Apply')!;
			b.disabled = false;
			b.click();
		});
		await expect(h.stage.getByRole('dialog', { name: 'Choose date and time range' })).toBeVisible();
		expect(await h.val('value')).toEqual({ start: '2026-03-01T09:00', end: '2026-03-02T10:00' });
	});
});

// ───────────────────────────── DateTimePicker
test.describe('DateTimePicker (remaining paths)', () => {
	test('without a label or prefix the inner fields are named "Date and time"', async ({ h }) => {
		await h.mount('DateTimePicker', {}, { props: { ariaLabelPrefix: undefined } });
		await expect(h.stage.getByLabel('Date and time: date')).toBeVisible();
		await expect(h.stage.getByLabel('Date and time: time')).toBeVisible();
	});

	test('clearing the time of a complete value keeps the date at midnight', async ({ h }) => {
		await h.mount('DateTimePicker', { value: '2026-03-10T09:30' });
		const time = h.stage.getByLabel('Deploy at: time');
		await expect(time).toHaveValue('09:30');
		await time.fill('');
		await time.press('Enter');
		expect(await h.val('value')).toBe('2026-03-10T00:00');
	});
});

// ───────────────────────────── EditableText
test.describe('EditableText (remaining paths)', () => {
	test('a disabled field does not enter edit mode even if its button is clicked', async ({ h }) => {
		await h.mount('EditableText', { disabled: true, value: 'Hello' });
		await h.page.evaluate(() => {
			const b = document.querySelector<HTMLButtonElement>('#stage button.view')!;
			b.disabled = false;
			b.click();
		});
		await h.settle();
		await expect(h.stage.locator('input, textarea')).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Title: Hello' })).toBeVisible();
	});
});

// ───────────────────────────── Input
test.describe('Input (remaining paths)', () => {
	test('describes the field by its hint or error message', async ({ h }) => {
		await h.mount('Input', { hint: true });
		const input = h.stage.locator('input');
		const id = await input.getAttribute('aria-describedby');
		expect(id).toMatch(/-msg$/);
		await expect(h.stage.locator(`[id="${id}"]`)).toHaveText(/./);
	});
});

// ───────────────────────────── NumberInput
test.describe('NumberInput (remaining paths)', () => {
	test('the Increase button steps up; unparseable text reverts to the committed value', async ({ h }) => {
		await h.mount('NumberInput', { value: 5 });
		const input = h.stage.locator('input');
		await h.stage.getByRole('button', { name: 'Increase' }).click();
		expect(await h.val('value')).toBe(6);
		await input.fill('abc');
		await input.press('Enter');
		await expect(input).toHaveValue('6');
		expect(await h.val('value')).toBe(6);
		// ...and an empty field stays empty
		await h.mount('NumberInput', { value: null });
		await input.fill('abc');
		await input.press('Enter');
		await expect(input).toHaveValue('');
		expect(await h.val('value')).toBeNull();
	});
});

// ───────────────────────────── Slider
test.describe('Slider (remaining paths)', () => {
	test('the number box of an unlabelled slider is named "Value"', async ({ h }) => {
		await h.mount('Slider', { bare: true }, { props: { numberInput: true } });
		const box = h.stage.getByRole('spinbutton', { name: 'Value' });
		await expect(box).toBeVisible();
		await box.fill('70');
		await box.press('Enter');
		expect(await h.val('value')).toBe(70);
	});
});

// ───────────────────────────── TagInput
test.describe('TagInput (remaining paths)', () => {
	test('typing a separator after some text commits it; value defaults to empty', async ({ h }) => {
		await h.mount('TagInput', {}, { props: { value: undefined } });
		const input = h.stage.locator('input');
		await input.fill('alpha,');
		await expect(h.stage.getByText('alpha')).toBeVisible();
		await expect(input).toHaveValue('');
		await input.fill(',');
		await expect(h.stage.getByText('alpha')).toHaveCount(1);
	});
});

// ───────────────────────────── FileUpload
test.describe('FileUpload (remaining paths)', () => {
	test('files defaults to an empty list; choosing through the hidden input adds them', async ({ h }) => {
		await h.mount('FileUpload', {}, { props: { files: undefined } });
		await h.stage.locator('input[type="file"]').setInputFiles({ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
		await expect(h.stage.getByText('a.txt')).toBeVisible();
	});
});

// ───────────────────────────── duration
test.describe('duration with no enabled units', () => {
	test('a bare number counts in minutes and zero formats as 0m', async ({ h }) => {
		expect(await h.lib('duration.parseDuration', '5', [])).toBe(300);
		expect(await h.lib('duration.formatDuration', 0, [])).toBe('0m');
	});
});
