import { test, expect } from './fixtures';
import type { Harness } from './fixtures';

// #452: in DateTimePicker, choosing a date fills the time with 00:00; clicking into the time and typing 10:30 appended to it
// ("00:0010:30"). Clicking into a TimePicker now selects the time, so typing replaces it. Text that cannot be parsed marks the
// field invalid (aria-invalid, the message, the browser's validity so a form cannot submit it), announces the failure through the
// page's live region once per failed commit (blur or Enter, never per keystroke), and keeps the last valid value.
// DateTimeRangePicker's typed text reports the same way.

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
const INVALID = 'Enter a time like 14:30 or 2:30 pm';

/** Records every announcement made through the page-wide live region (dnd.ts `announce`) from now on. */
async function listen(h: Harness) {
	await h.page.evaluate(() => {
		const w = window as any;
		w.__said = [];
		w.__saidObs?.disconnect();
		w.__saidObs = new MutationObserver((ms) => {
			for (const m of ms) {
				const el = (m.target.nodeType === 1 ? m.target : m.target.parentElement) as HTMLElement | null;
				const live = el?.closest?.('[data-tr-dnd-live]');
				if (live && m.addedNodes.length) w.__said.push(live.textContent!.trim());
			}
		});
		w.__saidObs.observe(document.body, { childList: true, subtree: true, characterData: true });
	});
	return () => h.page.evaluate(() => (window as any).__said as string[]);
}

/** Puts the harness stage inside a <form> for the test, and takes it out again afterwards (the page is shared). */
async function inForm<T>(h: Harness, run: () => Promise<T>): Promise<T> {
	await h.page.evaluate(() => {
		const stage = document.getElementById('stage')!;
		const f = document.createElement('form');
		f.id = 'form-452';
		f.addEventListener('submit', (e) => { e.preventDefault(); (window as any).__submitted = ((window as any).__submitted ?? 0) + 1; });
		stage.before(f);
		f.append(stage);
		(window as any).__submitted = 0;
	});
	try {
		return await run();
	} finally {
		await h.page.evaluate(() => { const f = document.getElementById('form-452')!; f.before(document.getElementById('stage')!); f.remove(); });
	}
}
const submit = (h: Harness) => h.page.evaluate(() => { (document.getElementById('form-452') as HTMLFormElement).requestSubmit(); return (window as any).__submitted as number; });
const reset = (h: Harness) => h.page.evaluate(() => (document.getElementById('form-452') as HTMLFormElement).reset());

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
		const msg = h.stage.locator('.tr-hint[data-error="true"]');
		await expect(msg).toHaveText(INVALID);
		await expect(time).toHaveAttribute('aria-describedby', (await msg.getAttribute('id'))!);
		expect(await validity(time)).toBe(INVALID); // a form cannot be submitted with it
		expect(await h.val('value')).toBe('2026-03-18T00:00'); // the last valid value
		await expect(time).toHaveValue('25:99'); // the text stays, to be corrected

		// correcting it clears the error
		await time.click();
		await h.page.keyboard.type('9:15');
		await time.press('Enter');
		expect(await h.val('value')).toBe('2026-03-18T09:15');
		await expect(time).not.toHaveAttribute('aria-invalid');
		await expect(h.stage.locator('.tr-hint[data-error="true"]')).toHaveCount(0);
		expect(await validity(time)).toBe('');
	});

	test('with an app error shown, a parse failure still sets the validity and is announced', async ({ h }) => {
		await h.mount('TimePicker', { error: true });
		const said = await listen(h);
		const time = h.stage.getByLabel('Time', { exact: true });
		await expect(h.stage.getByText('Bad')).toBeVisible();
		await time.fill('nope');
		await time.press('Enter');
		await expect(time).toHaveAttribute('aria-invalid', 'true');
		await expect(h.stage.locator('.tr-hint[data-error="true"]')).toHaveText('Bad'); // the app's message stays on screen
		expect(await validity(time)).toBe(INVALID);
		await expect.poll(said).toEqual([INVALID]);
	});

	test('each failed commit is announced once, a different bad entry too; keystrokes and good commits are not', async ({ h }) => {
		await h.mount('TimePicker', {});
		const said = await listen(h);
		const time = h.stage.getByLabel('Time', { exact: true });
		await time.click();
		await h.page.keyboard.type('nope');
		expect(await said()).toEqual([]); // typing alone says nothing
		await time.press('Enter');
		await expect.poll(said).toEqual([INVALID]);
		await time.click();
		await time.fill('25:99'); // a second, different bad entry, committed by leaving the field
		await time.press('Tab');
		await expect.poll(said).toEqual([INVALID, INVALID]);
		await time.fill('25:99');
		await time.press('Enter'); // the same bad text committed again is announced again
		await expect.poll(said).toEqual([INVALID, INVALID, INVALID]);
		await time.fill('9:15');
		await time.press('Enter');
		await h.page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
		expect(await said()).toHaveLength(3);
	});

	test('picking the last valid time from the list (or Now) makes the field valid again', async ({ h }) => {
		await h.mount('TimePicker', { value: '14:30' });
		const time = h.stage.getByRole('combobox', { name: 'Time' });
		await time.fill('nope');
		await time.press('Enter');
		await expect(time).toHaveAttribute('aria-invalid', 'true');
		await h.stage.getByRole('button', { name: 'Choose time' }).click();
		await h.page.getByRole('listbox', { name: 'Time minutes' }).getByRole('option', { name: '30' }).click(); // the same 14:30
		await expect(time).toHaveValue('14:30');
		await expect(time).not.toHaveAttribute('aria-invalid');
		expect(await validity(time)).toBe('');
		expect(await h.val('value')).toBe('14:30');
		// "Now" in the same minute as the value: the value does not change, the field still becomes valid
		await h.page.keyboard.press('Escape');
		await time.fill('nope');
		await time.press('Enter');
		await expect(time).toHaveAttribute('aria-invalid', 'true');
		const now = await h.page.evaluate(() => { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; });
		await h.set('value', now);
		await time.fill('nope');
		await time.press('Enter');
		await h.stage.getByRole('button', { name: 'Choose time' }).click();
		await h.page.getByRole('button', { name: 'Now' }).click();
		await expect(time).not.toHaveAttribute('aria-invalid');
		expect(await validity(time)).toBe('');
	});

	test('after a form reset the form submits again, with no message, and the text shows the value', async ({ h }) => {
		await h.mount('TimePicker', { value: '14:30' });
		await inForm(h, async () => {
			const time = h.stage.getByLabel('Time', { exact: true });
			await time.fill('25:99');
			await time.press('Tab');
			await expect(time).toHaveAttribute('aria-invalid', 'true');
			expect(await submit(h)).toBe(0); // blocked by the custom validity
			await reset(h);
			await expect(time).not.toHaveAttribute('aria-invalid');
			await expect(h.stage.locator('.tr-hint[data-error="true"]')).toHaveCount(0);
			expect(await validity(time)).toBe('');
			await expect(time).toHaveValue('14:30');
			expect(await submit(h)).toBe(1);
			// a reset the app cancels changes nothing, nor does a reset of another form (or a stray reset event)
			await time.fill('25:99');
			await time.press('Tab');
			await h.page.evaluate(() => { document.body.dispatchEvent(new Event('reset', { bubbles: true })); const other = document.createElement('form'); document.body.append(other); other.reset(); other.remove(); });
			await h.page.evaluate(() => document.getElementById('form-452')!.addEventListener('reset', (e) => e.preventDefault(), { once: true }));
			await reset(h);
			await h.page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
			await expect(time).toHaveAttribute('aria-invalid', 'true');
			// with no value, the reset leaves the field empty and valid
			await h.mount('TimePicker', {});
			const empty = h.stage.getByLabel('Time', { exact: true });
			await empty.fill('junk');
			await empty.press('Tab');
			await expect(empty).toHaveAttribute('aria-invalid', 'true');
			await reset(h);
			await expect(empty).not.toHaveAttribute('aria-invalid');
			await expect(empty).toHaveValue('');
		});
	});

	test('a click selects with setSelectionRange (iOS Safari ignores select() on a click)', async ({ h }) => {
		await h.mount('TimePicker', { value: '14:30' });
		const time = h.stage.getByLabel('Time', { exact: true });
		await h.page.evaluate(() => {
			const w = window as any;
			w.__select452 = HTMLInputElement.prototype.select;
			w.__selectCalls = 0;
			HTMLInputElement.prototype.select = function () { w.__selectCalls++; }; // a select() that does nothing, as on iOS
		});
		try {
			await time.click();
			expect(await time.evaluate((i: HTMLInputElement) => [i.selectionStart, i.selectionEnd])).toEqual([0, 5]);
			expect(await h.page.evaluate(() => (window as any).__selectCalls)).toBe(0);
		} finally {
			await h.page.evaluate(() => { HTMLInputElement.prototype.select = (window as any).__select452; });
		}
	});
});

test.describe('DateTimeRangePicker typed text (#452)', () => {
	test('unparseable text is reported (aria-invalid, describedby, alert, validity) and the last range is kept', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { value: { start: '2026-03-10T00:00', end: '2026-03-12T23:59' } });
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		const said = await listen(h);
		await start.fill('2026-03-10 00:0010:30');
		await start.press('Enter');
		const msg = h.stage.locator('.tr-hint[data-error="true"]');
		await expect(msg).toBeVisible();
		const id = (await msg.getAttribute('id'))!;
		const text = (await msg.innerText()).trim();
		for (const el of [start, end]) {
			await expect(el).toHaveAttribute('aria-invalid', 'true');
			await expect(el).toHaveAttribute('aria-describedby', id);
			expect(await validity(el)).toBe(text);
		}
		await expect.poll(said).toEqual([text]);
		expect(await h.val('value')).toEqual({ start: '2026-03-10T00:00', end: '2026-03-12T23:59' });
		await start.fill('2026-03-10 10:30');
		await start.press('Enter');
		expect(await h.val('value')).toEqual({ start: '2026-03-10T10:30', end: '2026-03-12T23:59' });
		await expect(msg).toHaveCount(0);
		expect(await validity(start)).toBe('');
		await expect(start).not.toHaveAttribute('aria-describedby');
		expect(await said()).toHaveLength(1);
	});

	test('end before start is only reported when focus leaves the group, not when tabbing from start to end', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { value: { start: '2026-03-10T00:00', end: '2026-03-12T23:59' } });
		const said = await listen(h);
		const start = h.stage.getByLabel('Start date and time');
		const end = h.stage.getByLabel('End date and time');
		const msg = h.stage.locator('.tr-hint[data-error="true"]');
		await start.fill('2026-03-20 10:00'); // later than the end, about to be fixed
		await start.press('Tab');
		await expect(end).toBeFocused();
		await h.page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
		await expect(start).not.toHaveAttribute('aria-invalid');
		await expect(msg).toHaveCount(0);
		expect(await said()).toEqual([]);
		expect(await h.val('value')).toEqual({ start: '2026-03-10T00:00', end: '2026-03-12T23:59' });
		// fixing the end within the group commits both
		await end.fill('2026-03-21 09:00');
		await end.press('Tab'); // to the calendar button, still in the group
		expect(await h.val('value')).toEqual({ start: '2026-03-20T10:00', end: '2026-03-21T09:00' });
		// wrong order again, then focus leaves the whole group: now it is reported, once
		await end.fill('2026-03-01 09:00');
		await end.press('Tab');
		await expect(msg).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Choose date and time range' }).blur();
		await expect(msg).toBeVisible();
		await expect(end).toHaveAttribute('aria-invalid', 'true');
		await expect.poll(said).toHaveLength(1);
		expect(await h.val('value')).toEqual({ start: '2026-03-20T10:00', end: '2026-03-21T09:00' });
		// Enter still checks the order at once
		await end.fill('2026-03-02 09:00');
		await end.press('Enter');
		await expect.poll(said).toHaveLength(2);
	});

	test('after a form reset the range fields are valid again and show the value', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { value: { start: '2026-03-10T00:00', end: '2026-03-12T23:59' } });
		await inForm(h, async () => {
			const start = h.stage.getByLabel('Start date and time');
			await start.fill('junk');
			await start.press('Enter');
			await expect(start).toHaveAttribute('aria-invalid', 'true');
			expect(await submit(h)).toBe(0);
			await reset(h);
			await expect(start).not.toHaveAttribute('aria-invalid');
			await expect(start).toHaveValue('2026-03-10 00:00');
			expect(await validity(start)).toBe('');
			expect(await submit(h)).toBe(1);
		});
	});
});
