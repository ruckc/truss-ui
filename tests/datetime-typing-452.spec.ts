import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #452: in DateTimePicker, choosing a date fills the time with 00:00; clicking into the time and typing 10:30 appended to it
// ("00:0010:30"). Clicking into a TimePicker now selects the time, so typing replaces it. Text that cannot be parsed marks the
// field invalid (aria-invalid, a message announced as an alert, the browser's validity so a form cannot submit it) and keeps the
// last valid value. DateTimeRangePicker's typed text reports the same way.

async function dateThenTime(h: Harness) {
	await h.mount('DateTimePicker', {});
	const date = h.stage.getByLabel('Deploy at: date');
	const time = h.stage.getByLabel('Deploy at: time');
	await date.fill('2026-03-18');
	await date.press('Enter');
	await expect(time).toHaveValue('00:00');
	expect(await h.val('value')).toBe('2026-03-18T00:00');
	return time;
}
const validity = (el: import('@playwright/test').Locator) => el.evaluate((i: HTMLInputElement) => i.validationMessage);

test.describe('DateTimePicker typing a time (#452)', () => {
	test('choose a date, click into the time, type 10:30: the typed time replaces 00:00', async ({ h }) => {
		const time = await dateThenTime(h);
		await time.click();
		await h.page.keyboard.type('10:30');
		await expect(time).toHaveValue('10:30');
		await time.press('Tab');
		expect(await h.val('value')).toBe('2026-03-18T10:30');
		await expect(time).not.toHaveAttribute('aria-invalid');

		// a click in the field that already has focus places the caret as usual (here at the end), so editing one digit works
		await time.click();
		await time.click();
		await h.page.keyboard.press('Backspace');
		await h.page.keyboard.type('5');
		await expect(time).toHaveValue('10:35');
		await time.press('Enter');
		expect(await h.val('value')).toBe('2026-03-18T10:35');

		// dragging across part of the time into an unfocused field keeps that selection (only a plain click selects it all)
		await time.blur();
		const b = (await time.boundingBox())!;
		await h.page.mouse.move(b.x + 2, b.y + b.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + 14, b.y + b.height / 2, { steps: 4 });
		await h.page.mouse.up();
		const sel = await time.evaluate((i: HTMLInputElement) => [i.selectionStart, i.selectionEnd]);
		expect(sel[0]).toBe(0);
		expect(sel[1]).toBeGreaterThan(0);
		expect(sel[1]).toBeLessThan(5);

		// keyboard focus (Shift+Tab back from the clock button) selects the time too, as browsers do for text fields
		await h.stage.getByRole('button', { name: 'Choose time' }).focus();
		await h.page.keyboard.press('Shift+Tab');
		await expect(time).toBeFocused();
		await h.page.keyboard.type('7');
		await time.press('Enter');
		expect(await h.val('value')).toBe('2026-03-18T07:00');
	});

	test('unparseable text shows the invalid state and an announced message, and keeps the last valid value', async ({ h }) => {
		const time = await dateThenTime(h);
		await time.click();
		await h.page.keyboard.type('25:99');
		await time.press('Tab');
		await expect(time).toHaveAttribute('aria-invalid', 'true');
		const alert = h.stage.getByRole('alert');
		await expect(alert).toHaveText('Enter a time like 14:30 or 2:30 pm');
		await expect(time).toHaveAttribute('aria-describedby', (await alert.getAttribute('id'))!);
		expect(await validity(time)).toBe('Enter a time like 14:30 or 2:30 pm'); // a form cannot be submitted with it
		expect(await h.val('value')).toBe('2026-03-18T00:00'); // the last valid value
		await expect(time).toHaveValue('25:99'); // the text stays, to be corrected

		// correcting it clears the error
		await time.click();
		await h.page.keyboard.type('9:15');
		await time.press('Enter');
		expect(await h.val('value')).toBe('2026-03-18T09:15');
		await expect(time).not.toHaveAttribute('aria-invalid');
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		expect(await validity(time)).toBe('');
	});

	test('an app error is shown without role=alert; a parse error alone is the alert', async ({ h }) => {
		await h.mount('TimePicker', { error: true });
		const time = h.stage.getByLabel('Time', { exact: true });
		await expect(h.stage.getByText('Bad')).toBeVisible();
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		await time.fill('nope');
		await time.press('Enter');
		await expect(time).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.getByRole('alert')).toHaveText('Bad'); // the app's message wins; the parse failure makes it an alert
		expect(await validity(time)).toBe('Enter a time like 14:30 or 2:30 pm');
	});
});

test.describe('DateTimeRangePicker typed text (#452)', () => {
	test('unparseable text is reported (aria-invalid, describedby, alert, validity) and the last range is kept', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { value: { start: '2026-03-10T00:00', end: '2026-03-12T23:59' } });
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		await start.fill('2026-03-10 00:0010:30');
		await start.press('Enter');
		const alert = h.stage.getByRole('alert');
		await expect(alert).toBeVisible();
		const id = (await alert.getAttribute('id'))!;
		for (const el of [start, end]) {
			await expect(el).toHaveAttribute('aria-invalid', 'true');
			await expect(el).toHaveAttribute('aria-describedby', id);
			expect(await validity(el)).toBe((await alert.innerText()).trim());
		}
		expect(await h.val('value')).toEqual({ start: '2026-03-10T00:00', end: '2026-03-12T23:59' });
		await start.fill('2026-03-10 10:30');
		await start.press('Enter');
		expect(await h.val('value')).toEqual({ start: '2026-03-10T10:30', end: '2026-03-12T23:59' });
		await expect(h.stage.getByRole('alert')).toHaveCount(0);
		expect(await validity(start)).toBe('');
		await expect(start).not.toHaveAttribute('aria-describedby');
	});
});
