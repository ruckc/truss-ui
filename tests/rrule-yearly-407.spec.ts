import { test, expect, formatAxe, type Harness } from './fixtures';
import { wanted } from './helpers';
import { RRULE_SAMPLES } from '../src/harness/rrule-samples';
import { FR } from '../src/harness/french';

// #407: RRuleInput's Yearly preset (FREQ=YEARLY with BYMONTH, a day of the month or the nth weekday of the month), and BYMONTH rules
// the presets cannot edit. The helper's YEARLY and BYMONTH expansion is in src/harness/rrule-cases.ts (run by tests-ssr/rrule.test.mjs
// and tests/rrule-input-357.spec.ts).

const NY = 'America/New_York';
/** Yearly is opt-in (not in the default presets): every preset, in the component's order, so the tests below can choose it. */
const WITH_YEARLY = { props: { presets: ['minutes', 'hours', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly'] } };
/** Today's date in a zone, as the component writes it into a new DTSTART. */
const todayIn = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replaceAll('-', '');

async function pick(h: Harness, select: string, option: string | RegExp) {
	await h.stage.getByRole('combobox', { name: select, exact: true }).click();
	await h.stage.getByRole('listbox').getByRole('option', { name: option, exact: typeof option === 'string' }).click();
	await expect(h.stage.getByRole('listbox')).toHaveCount(0);
}
const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
const rrule = async (h: Harness) => (await value(h))?.split('\n')[1];
const setValue = async (h: Harness, text: string | undefined) => { await h.page.evaluate((t) => (window as any).__h.set('value', t), text); };
const previewTimes = (h: Harness) => h.stage.locator('ol.preview time').evaluateAll((els) => els.map((e) => e.getAttribute('datetime')));

if (wanted('RRuleInput'))
	test.describe('RRuleInput: the Yearly preset (#407)', () => {
		test('choosing Yearly writes FREQ=YEARLY with a month and a day; months, days and nth weekdays edit it', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, name: true }, WITH_YEARLY);
			await pick(h, 'Repeat', 'Yearly');
			expect(await value(h)).toBe(`DTSTART;TZID=${NY}:${todayIn(NY)}T090000\nRRULE:FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1`);
			expect(await h.stage.locator('input[type=hidden][name=schedule]').inputValue()).toBe(await value(h));
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on day 1 in January at 9:00\sAM ET$/);

			// the month chips: several months, in calendar order whatever the order of the clicks; never none
			const months = h.stage.getByRole('group', { name: 'Months' });
			await expect(months.getByRole('button')).toHaveText(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']);
			await months.getByRole('button', { name: 'Sep' }).click();
			await months.getByRole('button', { name: 'Mar' }).click();
			await months.getByRole('button', { name: 'Jan' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=1');
			await pick(h, 'Day', '15');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=15');
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on day 15 in March and September at 9:00\sAM ET$/);
			await pick(h, 'Day', 'Last day');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=-1');

			// the nth weekday of the month: US Thanksgiving
			await h.stage.getByRole('radio', { name: 'Weekday' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=3,9;BYDAY=1MO');
			await months.getByRole('button', { name: 'Nov' }).click();
			await months.getByRole('button', { name: 'Mar' }).click();
			await months.getByRole('button', { name: 'Sep' }).click();
			await pick(h, 'Which', 'Fourth');
			await pick(h, 'Weekday', 'Thursday');
			const at = h.stage.getByRole('combobox', { name: 'At', exact: true });
			await at.fill('12:00');
			await at.press('Enter');
			expect(await value(h)).toMatch(/T120000\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=4TH$/);
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on the fourth Thursday in November at 12:00\sPM ET$/);
			await pick(h, 'Which', 'Last');
			await pick(h, 'Weekday', 'Monday');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=-1MO');

			// back to the day of the month keeps the day chosen before; Monthly kept its own fields
			await h.stage.getByRole('radio', { name: 'Day of the month' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=-1');
			await pick(h, 'Repeat', 'Monthly');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=1');
			await expect(h.stage.getByRole('group', { name: 'Months' })).toHaveCount(0);
			await pick(h, 'Repeat', 'Yearly');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=11;BYMONTHDAY=-1');
			const changes = await h.events('change');
			expect(changes.at(-1)!.args[0]).toBe(await value(h));
		});

		test('the day select offers only days of the chosen months: February 29 is leap years only, and a 31st moves to the last day the months have', async ({ h }) => {
			await h.mount('RRuleInput', { label: true }, WITH_YEARLY);
			await pick(h, 'Repeat', 'Yearly');
			await pick(h, 'Day', '31');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=31');
			const months = h.stage.getByRole('group', { name: 'Months' });
			// April and June have 30 days: the 31st becomes the 30th
			await months.getByRole('button', { name: 'Apr' }).click();
			await months.getByRole('button', { name: 'Jun' }).click();
			await months.getByRole('button', { name: 'Jan' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=4,6;BYMONTHDAY=30');
			await h.stage.getByRole('combobox', { name: 'Day', exact: true }).click();
			const options = h.stage.getByRole('listbox').getByRole('option');
			await expect(options).toHaveCount(31); // 1 to 30, and the last day
			await expect(options.last()).toHaveText('Last day');
			await h.page.keyboard.press('Escape');
			// February: up to the 29th
			await months.getByRole('button', { name: 'Feb' }).click();
			await months.getByRole('button', { name: 'Apr' }).click();
			await months.getByRole('button', { name: 'Jun' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29');
			await h.stage.getByRole('combobox', { name: 'Day', exact: true }).click();
			await expect(options).toHaveCount(30);
			await expect(h.stage.getByRole('listbox').getByRole('option', { name: '30', exact: true })).toHaveCount(0);
			await h.page.keyboard.press('Escape');
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on day 29 in February at 9:00\sAM ET$/);
			// the preview (from 2026-12-09) lists leap years only
			expect((await previewTimes(h)).map((t) => t!.slice(0, 10))).toEqual(['2028-02-29', '2032-02-29', '2036-02-29', '2040-02-29', '2044-02-29']);
			// a longer month offers the 31st again, without changing the day
			await months.getByRole('button', { name: 'Mar' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2,3;BYMONTHDAY=29');
			await pick(h, 'Day', '31');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2,3;BYMONTHDAY=31');
			// the last day exists in every month
			await pick(h, 'Day', 'Last day');
			await months.getByRole('button', { name: 'Mar' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1');
		});

		test('a yearly value is loaded into the fields; YEARLY and BYMONTH rules the preset cannot edit are custom rules, kept as they are', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, value: 'yearly' }, WITH_YEARLY);
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Yearly');
			await expect(h.stage.getByRole('group', { name: 'Months' }).getByRole('button', { pressed: true })).toHaveText(['Nov']);
			await expect(h.stage.getByRole('radio', { name: 'Weekday' })).toHaveAttribute('aria-checked', 'true');
			await expect(h.stage.getByRole('combobox', { name: 'Which' })).toContainText('Fourth');
			await expect(h.stage.getByRole('combobox', { name: 'Weekday' })).toContainText('Thursday');
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('12:00 PM');
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on the fourth Thursday in November at 12:00\sPM ET$/);
			expect(await previewTimes(h)).toEqual(['2027-11-25T17:00:00.000Z', '2028-11-23T17:00:00.000Z', '2029-11-22T17:00:00.000Z', '2030-11-28T17:00:00.000Z', '2031-11-27T17:00:00.000Z']);
			expect(await value(h)).toBe(RRULE_SAMPLES.yearly);
			expect(await h.events('change')).toHaveLength(0);

			// a plain YEARLY rule takes the month and day of DTSTART, and is written with them once edited
			await setValue(h, 'DTSTART:20240229T090000Z\nRRULE:FREQ=YEARLY');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Yearly');
			await expect(h.stage.getByRole('group', { name: 'Months' }).getByRole('button', { pressed: true })).toHaveText(['Feb']);
			await expect(h.stage.getByRole('combobox', { name: 'Day', exact: true })).toContainText('29');
			await h.stage.getByRole('group', { name: 'Months' }).getByRole('button', { name: 'Aug' }).click();
			expect(await value(h)).toBe('DTSTART:20240229T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=2,8;BYMONTHDAY=29');
			// several months on one day of the month, with COUNT kept while editing
			await setValue(h, 'DTSTART;TZID=Europe/London:20260301T080000\nRRULE:FREQ=YEARLY;COUNT=4;BYMONTH=9,3;BYMONTHDAY=1');
			await expect(h.stage.getByRole('group', { name: 'Months' }).getByRole('button', { pressed: true })).toHaveText(['Mar', 'Sep']);
			await expect(h.stage.getByRole('radio', { name: 'Day of the month' })).toHaveAttribute('aria-checked', 'true');
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on day 1 in March and September at 8:00\sAM .+, 4 times$/);
			await h.stage.getByRole('group', { name: 'Months' }).getByRole('button', { name: 'Jun' }).click();
			expect(await value(h)).toBe('DTSTART;TZID=Europe/London:20260301T080000\nRRULE:FREQ=YEARLY;COUNT=4;BYMONTH=3,6,9;BYMONTHDAY=1');

			for (const text of [
				// an ordinal counted in the whole year, days in every month (no BYMONTH), an interval, several days, an ordinal the select lacks
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYDAY=20MO',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYMONTHDAY=1',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;INTERVAL=2;BYMONTH=6;BYMONTHDAY=1',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=6;BYMONTHDAY=1,15',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=5;BYDAY=-2MO',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=TH',
				// BYMONTH limiting the other frequencies: only the yearly preset has a month picker
				'DTSTART:20260101T090000Z\nRRULE:FREQ=DAILY;BYMONTH=6',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=SA;BYMONTH=6,7,8',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=MONTHLY;BYMONTH=1,7;BYMONTHDAY=15',
				'DTSTART:20260101T090000Z\nRRULE:FREQ=HOURLY;BYMONTH=1'
			]) {
				await setValue(h, text);
				await expect(h.stage.getByRole('combobox', { name: 'Repeat' }), text).toContainText('Custom rule');
				await expect(h.stage.getByRole('group', { name: 'Months' })).toHaveCount(0);
				await expect(h.stage.locator('.summary')).not.toBeEmpty();
				expect(await value(h)).toBe(text);
			}
			await expect(h.stage.locator('.summary')).toHaveText(/^Every hour in January from 9:00\sAM UTC$/);
			// the zone of such a rule can still change, and its BYMONTH stays
			await setValue(h, 'DTSTART:20260101T090000Z\nRRULE:FREQ=WEEKLY;BYDAY=SA;BYMONTH=6,7,8');
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('Asia/Tokyo');
			await h.stage.getByRole('option', { name: 'Asia/Tokyo' }).click();
			expect(await value(h)).toBe('DTSTART;TZID=Asia/Tokyo:20260101T090000\nRRULE:FREQ=WEEKLY;BYMONTH=6,7,8;BYDAY=SA');
		});

		test('keyboard: choose Yearly, toggle months, switch to the nth weekday and pick it without a mouse', async ({ h }) => {
			await h.mount('RRuleInput', { label: true }, WITH_YEARLY);
			const kind = h.stage.getByRole('combobox', { name: 'Repeat' });
			await kind.focus();
			await kind.press('ArrowDown');
			const list = h.stage.getByRole('listbox');
			await expect(list).toBeVisible();
			// Every N minutes, Every N hours, Daily, Weekdays, Weekly, Monthly, Yearly
			for (let i = 0; i < 6; i++) await list.press('ArrowDown');
			await list.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=1;BYMONTHDAY=1');
			await expect(kind).toBeFocused();
			// Tab reaches the zone select, then the month chips
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toBeFocused();
			await h.page.keyboard.press('Tab');
			const months = h.stage.getByRole('group', { name: 'Months' });
			await expect(months.getByRole('button', { name: 'Jan' })).toBeFocused();
			await h.page.keyboard.press('Tab');
			await h.page.keyboard.press('Space'); // Feb
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=1,2;BYMONTHDAY=1');
			await h.page.keyboard.press('Shift+Tab');
			await h.page.keyboard.press('Space'); // Jan off
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=1');
			// the day-of-month / weekday switch: arrow keys move the choice
			const byDay = h.stage.getByRole('radio', { name: 'Day of the month' });
			await byDay.focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(h.stage.getByRole('radio', { name: 'Weekday' })).toHaveAttribute('aria-checked', 'true');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYDAY=1MO');
			// the ordinal and weekday selects open and pick from the keyboard
			const which = h.stage.getByRole('combobox', { name: 'Which' });
			await which.focus();
			await which.press('ArrowDown');
			await expect(h.stage.getByRole('listbox')).toBeVisible();
			await h.stage.getByRole('listbox').press('ArrowDown'); // Second
			await h.stage.getByRole('listbox').press('Enter');
			await expect(h.stage.getByRole('listbox')).toHaveCount(0);
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYDAY=2MO');
			const weekday = h.stage.getByRole('combobox', { name: 'Weekday' });
			await weekday.focus();
			await weekday.press('ArrowDown');
			await expect(h.stage.getByRole('listbox')).toBeVisible();
			await h.stage.getByRole('listbox').press('End'); // Sunday
			await h.stage.getByRole('listbox').press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=YEARLY;BYMONTH=2;BYDAY=2SU');
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on the second Sunday in February at 9:00\sAM ET$/);
		});

		test('presets: Yearly can be offered alone, and left out', async ({ h }) => {
			await h.mount('RRuleInput', { label: true }, { props: { presets: ['yearly'] } });
			await h.stage.getByRole('combobox', { name: 'Repeat' }).click();
			await expect(h.stage.getByRole('option')).toHaveText(['Yearly']);
			await h.page.keyboard.press('Escape');
			// a yearly value where Yearly is not offered is shown as a custom rule
			await h.mount('RRuleInput', { label: true, value: 'yearly' }, { props: { presets: ['daily', 'monthly'] } });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			expect(await value(h)).toBe(RRULE_SAMPLES.yearly);
		});

		test('Yearly is opt-in: the default presets leave it out, and a yearly value still loads as a custom rule, summarised, previewed and kept', async ({ h }) => {
			await h.mount('RRuleInput', { label: true });
			await h.stage.getByRole('combobox', { name: 'Repeat' }).click();
			await expect(h.stage.getByRole('option')).toHaveText(['Every N minutes', 'Every N hours', 'Daily', 'Weekdays', 'Weekly', 'Monthly']);
			await h.page.keyboard.press('Escape');

			await h.mount('RRuleInput', { label: true, value: 'yearly' });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await expect(h.stage.getByRole('group', { name: 'Months' })).toHaveCount(0);
			await expect(h.stage.locator('.summary')).toHaveText(/^Yearly on the fourth Thursday in November at 12:00\sPM ET$/);
			expect(await previewTimes(h)).toEqual(['2027-11-25T17:00:00.000Z', '2028-11-23T17:00:00.000Z', '2029-11-22T17:00:00.000Z', '2030-11-28T17:00:00.000Z', '2031-11-27T17:00:00.000Z']);
			expect(await value(h)).toBe(RRULE_SAMPLES.yearly);
			expect(await h.events('change')).toHaveLength(0);
			// the zone of the custom rule can still change; the rest is kept
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('Asia/Tokyo');
			await h.stage.getByRole('option', { name: 'Asia/Tokyo' }).click();
			expect(await value(h)).toBe(RRULE_SAMPLES.yearly.replace(`TZID=${NY}`, 'TZID=Asia/Tokyo'));
			expect((await value(h))!.split('\n')[1]).toBe(RRULE_SAMPLES.yearly.split('\n')[1]);
			// the options are still the default ones, plus the custom rule shown
			await h.stage.getByRole('combobox', { name: 'Repeat' }).click();
			await expect(h.stage.getByRole('option')).toHaveText(['Every N minutes', 'Every N hours', 'Daily', 'Weekdays', 'Weekly', 'Monthly', 'Custom rule']);
		});

		test('French labels', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, labels: true, value: 'yearly' }, WITH_YEARLY);
			const L = FR.RRuleInput;
			await expect(h.stage.getByRole('combobox', { name: L.repeat })).toContainText(L.yearly);
			await expect(h.stage.getByRole('group', { name: L.months })).toHaveCount(1);
			await expect(h.stage.getByRole('radiogroup', { name: L.monthlyBy })).toHaveCount(1);
			await expect(h.stage.getByRole('combobox', { name: L.which })).toContainText('Quatrième');
			// the harness locale is en-US: the day and month names come from it, the words from the French text
			await expect(h.stage.locator('.summary')).toHaveText(/^Chaque année le quatrième Thursday en November à 12:00\sPM ET$/);
			await setValue(h, 'DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;INTERVAL=3;BYMONTH=6;BYMONTHDAY=1');
			await expect(h.stage.locator('.summary')).toHaveText(/^Tous les 3 ans le 1 en June à 9:00\sAM UTC$/);
		});

		for (const scheme of ['light', 'dark'] as const)
			test(`axe is clean in ${scheme} with the Yearly fields showing`, async ({ h }) => {
				await h.theme(scheme);
				await h.mount('RRuleInput', { label: true, value: 'yearly', name: true, required: true, hint: true }, WITH_YEARLY);
				let found = await h.axe();
				expect(found, `yearly (weekday):\n${formatAxe(found)}`).toEqual([]);
				await h.mount('RRuleInput', { label: false }, WITH_YEARLY);
				await pick(h, 'Repeat', 'Yearly');
				found = await h.axe();
				expect(found, `yearly (day):\n${formatAxe(found)}`).toEqual([]);
			});
	});
