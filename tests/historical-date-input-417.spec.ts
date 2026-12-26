import { test, expect, type Harness } from './fixtures';

// #417: HistoricalDateInput tells an empty field from unreadable text (bind:valid, onvalidity), also for a form that submits from
// script with novalidate, and its preview shows the span only when it adds something. #418: minYear and the new phrasings in the field.

const field = (h: Harness) => h.stage.getByTestId('hdate');
const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
const valid = (h: Harness) => h.val('valid') as Promise<boolean | undefined>;
const reported = async (h: Harness) => (await h.events('validity')).map((e) => e.args[0]);
const preview = (h: Harness) => h.stage.locator('.preview');

test.describe('HistoricalDateInput validity (#417)', () => {
	test('valid is true when empty or understood, false for text it cannot read; onvalidity reports each change', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true });
		const input = field(h);
		// on mount: an empty optional field is valid, and onvalidity says so once
		expect(await valid(h)).toBe(true);
		expect(await reported(h)).toEqual([true]);
		await input.fill('c. 1850');
		expect(await valid(h)).toBe(true);
		// as the user types, before the field is left (no error is shown yet, but the text cannot be saved)
		await input.fill('sometime');
		expect(await valid(h)).toBe(false);
		expect(await value(h)).toBeUndefined();
		await expect(h.stage.locator('.tr-hint')).toHaveCount(0);
		// each kind of error
		for (const t of ['30 February 1850', '1930-24', '1855 to 1850']) {
			await input.fill(t);
			expect(await valid(h), t).toBe(false);
		}
		await input.fill('');
		expect(await valid(h)).toBe(true);
		expect(await value(h)).toBeUndefined();
		// only the changes are reported, not every keystroke
		expect(await reported(h)).toEqual([true, false, true]);
		await input.pressSequentially('zz');
		await input.pressSequentially('z');
		expect(await reported(h)).toEqual([true, false, true, false]);
	});

	test('a form that submits from script with novalidate can tell an empty field from unreadable text', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true });
		const input = field(h);
		// the app's submit handler: the browser does not block a novalidate form, so it checks `valid` itself
		const submit = () =>
			h.stage.evaluate((stage: HTMLElement) => {
				const el = stage.querySelector('.hdate')!;
				const form = document.createElement('form');
				form.noValidate = true;
				el.replaceWith(form);
				form.append(el);
				let sent: string | null = null;
				form.addEventListener('submit', (e) => { e.preventDefault(); sent = new FormData(form).get('born') as string | null; });
				form.requestSubmit();
				form.replaceWith(el);
				return sent;
			});
		await input.fill('gibberish');
		await input.blur();
		// what the form posts is the same as for an empty field...
		expect(await submit()).toBe('');
		// ...but valid is false, so the app does not save "no date"
		expect(await valid(h)).toBe(false);
		await input.fill('');
		expect(await submit()).toBe('');
		expect(await valid(h)).toBe(true);
		await input.fill('1850s');
		expect(await submit()).toBe('185X');
		expect(await valid(h)).toBe(true);
	});

	test('required: an empty field is not valid', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, required: true });
		expect(await valid(h)).toBe(false);
		expect(await reported(h)).toEqual([false]);
		await field(h).fill('1850');
		expect(await valid(h)).toBe(true);
		await field(h).fill('   ');
		expect(await valid(h)).toBe(false);
		expect(await reported(h)).toEqual([false, true, false]);
	});

	test('a value from outside: valid when it is EDTF, not until a legacy value is confirmed', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, value: '1850~' });
		expect(await valid(h)).toBe(true);
		await h.mount('HistoricalDateInput', { label: true, value: 'bogus' });
		expect(await valid(h)).toBe(false);
		expect(await reported(h)).toEqual([false]);
		await h.mount('HistoricalDateInput', { label: true, value: 'abt 1850' });
		expect(await valid(h)).toBe(false);
		await field(h).press('Enter');
		expect(await value(h)).toBe('1850~');
		expect(await valid(h)).toBe(true);
		expect(await reported(h)).toEqual([false, true]);
		// a new value set from outside is checked again
		await h.set('value', 'nonsense');
		await expect(field(h)).toHaveValue('nonsense');
		expect(await valid(h)).toBe(false);
		await h.set('value', undefined);
		await expect(field(h)).toHaveValue('');
		expect(await valid(h)).toBe(true);
	});

	test('error and issues from the app do not change valid', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, error: true, value: '1850' });
		await expect(field(h)).toHaveAttribute('aria-invalid', 'true');
		expect(await valid(h)).toBe(true);
	});
});

test.describe('HistoricalDateInput preview (#417)', () => {
	test('the span shows only when it adds something', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true }, { props: { approximate: { years: 0, months: 0, days: 0 } } });
		const input = field(h);
		const cases: [string, string][] = [
			// no widening: the span would repeat the date
			['c. 1990', 'Understood as: about 1990'],
			['about March 1850', 'Understood as: about March 1850'],
			['c. 1850-55', 'Understood as: about 1850 to about 1855'],
			['c. 1850?', 'Understood as: about 1850?'],
			// unspecified digits and seasons still show what they cover
			['1850s', 'Understood as: 1850s (1850–1859)'],
			['spring 1921', 'Understood as: spring 1921 (March – May 1921)'],
			// a span the description already holds is not repeated
			['1985-XX', 'Understood as: 1985'],
			['1XXX', 'Understood as: sometime in 1000–1999']
		];
		for (const [typed, shown] of cases) {
			await input.fill(typed);
			await expect(preview(h), typed).toHaveText(shown);
		}
		// a stored approximate value, shown on load
		await h.mount('HistoricalDateInput', { label: true, value: '1990~' }, { props: { approximate: { years: 0 } } });
		await expect(preview(h)).toHaveText('Understood as: about 1990');
		// with widening the span is new information, as before
		await h.mount('HistoricalDateInput', { label: true });
		await field(h).fill('c. 1990');
		await expect(preview(h)).toHaveText('Understood as: about 1990 (1985–1995)');
	});

	test('an unspecified month with its own wording is not followed by the bare year (#418)', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, value: '1850-XX' }, { fns: { labels: "() => ({ text: { unknownMonth: (y) => `${y} (month unknown)`, unknownDay: (m) => `${m} (day unknown)` } })" } });
		await expect(field(h)).toHaveValue('1850 (month unknown)');
		await expect(preview(h)).toHaveText('Understood as: 1850 (month unknown)');
		await h.set('value', '1850-04-XX');
		await expect(field(h)).toHaveValue('April 1850 (day unknown)');
		await expect(preview(h)).toHaveText('Understood as: April 1850 (day unknown)');
	});
});

test.describe('HistoricalDateInput minYear and new phrasings (#418)', () => {
	test('minYear: text earlier than the earliest year is an error and not valid', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true }, { props: { minYear: 1 } });
		const input = field(h);
		await input.fill('0000');
		expect(await value(h)).toBeUndefined();
		expect(await valid(h)).toBe(false);
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('0000 is too early: the earliest year accepted is 1.');
		await expect(input).toHaveAttribute('aria-invalid', 'true');
		await input.fill('0001');
		expect(await value(h)).toBe('0001');
		expect(await valid(h)).toBe(true);
		await expect(h.stage.locator('.tr-hint')).toHaveCount(0);
	});

	test('minYear: a stored value that is too early is flagged, not rewritten', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, value: '0000' }, { props: { minYear: 1 } });
		await expect(field(h)).toHaveValue('0');
		await expect(h.stage.locator('.tr-hint')).toHaveCount(0); // not until the field is left, like any error
		expect(await valid(h)).toBe(false);
		expect(await value(h)).toBe('0000');
		expect(await field(h).evaluate((el: HTMLInputElement) => el.validationMessage)).toBe('0000 is too early: the earliest year accepted is 1.');
	});

	test('minYear counts an approximate date by the year it names, not its widened range (review of #418)', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true }, { props: { minYear: 1850 } });
		const input = field(h);
		await input.fill('c. 1852');
		expect(await value(h)).toBe('1852~');
		expect(await valid(h)).toBe(true);
		await input.fill('c. 1849');
		expect(await value(h)).toBeUndefined();
		expect(await valid(h)).toBe(false);
		// a stored approximate value the same way
		await h.mount('HistoricalDateInput', { label: true, value: '1852~' }, { props: { minYear: 1850 } });
		expect(await valid(h)).toBe(true);
		await h.mount('HistoricalDateInput', { label: true, value: '1849~' }, { props: { minYear: 1850 } });
		expect(await valid(h)).toBe(false);
		expect(await value(h)).toBe('1849~');
	});

	test('roughly, likely, prior to and onwards', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true });
		const input = field(h);
		const forms: [string, string, string][] = [
			['roughly 1850', '1850~', 'Understood as: about 1850 (1845–1855)'],
			['likely 1850', '1850?', 'Understood as: 1850?'],
			['prior to 1900', '../1899', 'Understood as: before 1900'],
			['1900 onwards', '1900/..', 'Understood as: from 1900'],
			['1900 onward', '1900/..', 'Understood as: from 1900']
		];
		for (const [typed, edtf, shown] of forms) {
			await input.fill(typed);
			expect(await value(h), typed).toBe(edtf);
			await expect(preview(h)).toHaveText(shown);
		}
		await h.stage.getByRole('button', { name: 'Accepted forms' }).click();
		const help = h.stage.getByRole('region', { name: 'Accepted forms' });
		await expect(help).toContainText('roughly 1850');
		await expect(help).toContainText('likely 1850');
		await expect(help).toContainText('1900 onwards');
	});
});
