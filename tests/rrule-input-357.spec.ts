import { test, expect, formatAxe, type Harness } from './fixtures';
import { sample, title, wanted } from './helpers';
import { RRULE_SAMPLES } from '../src/harness/rrule-samples';
import { OCCURRENCES, REJECTED, REJECTED_OBJECTS, ROUND_TRIPS, NORMALISED, DESCRIPTIONS, NEVER, OPTION_REJECTS, TIMED } from '../src/harness/rrule-cases';
import { FR } from '../src/harness/french';

// #357: RRuleInput, an RFC 5545 recurrence picker, and its Svelte-free helper (src/lib/rrule.ts).

const NY = 'America/New_York';
const loose = (s: string) => s.replace(/\s+/g, ' ').trim();
/** Today's date in New York, as the component writes it into a new DTSTART. */
const todayIn = (zone: string) => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()).replaceAll('-', '');
const todayNY = () => todayIn(NY);

async function pick(h: Harness, select: string, option: string | RegExp) {
	await h.stage.getByRole('combobox', { name: select, exact: true }).click();
	await h.stage.getByRole('listbox').getByRole('option', { name: option, exact: typeof option === 'string' }).click();
	await expect(h.stage.getByRole('listbox')).toHaveCount(0);
}
const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
const rrule = async (h: Harness) => (await value(h))?.split('\n')[1];

if (wanted('RRuleInput'))
	test.describe('RRuleInput', () => {
		for (const [i, c] of sample('RRuleInput').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('RRuleInput', c);
				const L = c.labels ? FR.RRuleInput : undefined;
				const group = h.stage.getByRole('group', { name: c.label ? 'Schedule' : 'Fetch schedule' });
				await expect(group).toHaveCount(1);
				const kind = h.stage.getByRole('combobox', { name: L?.repeat ?? 'Repeat' });
				await expect(kind).toHaveCount(1);
				if (c.required) await expect(kind).toHaveAttribute('aria-required', 'true');
				if (c.disabled) await expect(kind).toBeDisabled();
				const hidden = h.stage.locator('input[type=hidden][name=schedule]');
				await expect(hidden).toHaveCount(c.name ? 1 : 0);
				const text = c.value === 'none' ? undefined : RRULE_SAMPLES[c.value as string];
				if (c.name) expect(await hidden.inputValue()).toBe(text ?? '');
				if (c.error) await expect(h.stage.getByText('Bad', { exact: true })).toBeVisible();
				else if (c.value === 'invalid') await expect(h.stage.getByText(L?.invalid ?? 'This is not a supported recurrence rule.')).toBeVisible();
				else if (c.hint) await expect(h.stage.getByText('When the source is fetched')).toBeVisible();
				const runs = h.stage.locator('ol.preview li');
				if (!text || c.value === 'invalid') {
					await expect(runs).toHaveCount(0);
					await expect(h.stage.locator('.summary')).toHaveCount(0);
				} else {
					await expect(runs).toHaveCount(5);
					await expect(h.stage.locator('.summary')).not.toBeEmpty();
					await expect(group).toHaveAttribute('aria-describedby', /-sum/);
				}
				// nothing is written until the user changes something
				expect(await value(h)).toBe(text);
				expect(await h.events('change')).toHaveLength(0);
				expect(await h.audit()).toEqual([]);
			});
		}

		test('the weekday sample: summary, fields and a preview in the rule zone', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, value: 'weekdays', name: true });
			await expect(h.stage.locator('.summary')).toHaveText(/^Weekdays at 7:00\sAM ET$/);
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Weekdays');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toContainText('America/New York');
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('7:00 AM');
			const list = h.stage.getByRole('list', { name: 'Next 5 runs' });
			await expect(list.getByRole('listitem')).toHaveCount(5);
			// previewFrom is 2026-12-09T12:00Z, exactly 07:00 EST on a Wednesday: the preview starts after it
			const times = await list.locator('time').evaluateAll((els) => els.map((e) => e.getAttribute('datetime')));
			expect(times).toEqual(['2026-12-10T12:00:00.000Z', '2026-12-11T12:00:00.000Z', '2026-12-14T12:00:00.000Z', '2026-12-15T12:00:00.000Z', '2026-12-16T12:00:00.000Z']);
			expect(loose(await list.locator('li').first().innerText())).toBe('Thu, Dec 10, 2026, 7:00 AM');
		});

		test('choosing each preset writes its rule', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, name: true });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Choose a schedule');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toHaveCount(0);
			const hidden = h.stage.locator('input[type=hidden][name=schedule]');

			await pick(h, 'Repeat', 'Every N minutes');
			expect(await value(h)).toBe(`DTSTART;TZID=${NY}:${todayNY()}T090000\nRRULE:FREQ=MINUTELY;INTERVAL=15`);
			expect(await hidden.inputValue()).toBe(await value(h));
			await expect(h.stage.locator('.summary')).toHaveText(/^Every 15 minutes from 9:00\sAM ET$/);

			await pick(h, 'Repeat', 'Every N hours');
			expect(await rrule(h)).toBe('RRULE:FREQ=HOURLY;INTERVAL=6');
			await pick(h, 'Repeat', 'Daily');
			expect(await rrule(h)).toBe('RRULE:FREQ=DAILY');
			await pick(h, 'Repeat', 'Weekdays');
			expect(await rrule(h)).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
			await pick(h, 'Repeat', 'Weekly');
			expect(await rrule(h)).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO');
			await pick(h, 'Repeat', 'Monthly');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=1');
			expect((await value(h))!.split('\n')[0]).toBe(`DTSTART;TZID=${NY}:${todayNY()}T090000`);
			const changes = await h.events('change');
			expect(changes).toHaveLength(6);
			expect(changes.at(-1)!.args[0]).toBe(await value(h));
			expect(await hidden.inputValue()).toBe(await value(h));
		});

		test('editing the fields of each preset', async ({ h }) => {
			await h.mount('RRuleInput', { label: true });
			// minutes: never below the minimum (5), and a start time
			await pick(h, 'Repeat', 'Every N minutes');
			const minutes = h.stage.getByRole('spinbutton', { name: 'Minutes between runs' });
			await minutes.fill('2');
			await minutes.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=MINUTELY;INTERVAL=5');
			await minutes.fill('30');
			await minutes.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=MINUTELY;INTERVAL=30');
			const from = h.stage.getByRole('combobox', { name: 'Starting at' });
			await from.fill('06:15');
			await from.press('Enter');
			expect(await value(h)).toMatch(/T061500\nRRULE:FREQ=MINUTELY;INTERVAL=30$/);

			// hours: an interval of 1 drops INTERVAL
			await pick(h, 'Repeat', 'Every N hours');
			const hours = h.stage.getByRole('spinbutton', { name: 'Hours between runs' });
			await hours.fill('1');
			await hours.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=HOURLY');
			await expect(h.stage.locator('.summary')).toHaveText(/^Every hour from 6:15\sAM ET$/);
			await hours.fill('12');
			await hours.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=HOURLY;INTERVAL=12');

			// daily: one time a day, in a TimePicker like the other day presets (#359); no hour chips or minute spinner
			await pick(h, 'Repeat', 'Daily');
			await expect(h.stage.getByRole('group', { name: 'Hours' })).toHaveCount(0);
			await expect(h.stage.getByRole('spinbutton', { name: 'Minute', exact: true })).toHaveCount(0);
			const daily = h.stage.getByRole('combobox', { name: 'At', exact: true });
			await expect(daily).toHaveValue('6:15 AM'); // the time the minutes preset set
			expect(await value(h)).toMatch(/T061500\nRRULE:FREQ=DAILY$/);
			await daily.fill('18:30');
			await daily.press('Enter');
			expect(await value(h)).toMatch(/T183000\nRRULE:FREQ=DAILY$/);
			await expect(h.stage.locator('.summary')).toHaveText(/^Daily at 6:30\sPM ET$/);
			// the popup's hour, minute and period columns pick a time too
			await h.stage.getByRole('button', { name: 'Choose time' }).click();
			await h.stage.getByRole('listbox', { name: 'At hours' }).getByRole('option', { name: '06', exact: true }).click();
			await h.stage.getByRole('listbox', { name: 'At AM or PM' }).getByRole('option', { name: 'AM' }).click();
			await h.stage.getByRole('button', { name: 'Done' }).click();
			expect(await value(h)).toMatch(/T063000\nRRULE:FREQ=DAILY$/);

			// weekly: day chips and a time
			await pick(h, 'Repeat', 'Weekly');
			const days = h.stage.getByRole('group', { name: 'Days' });
			await days.getByRole('button', { name: 'Fri' }).click();
			await days.getByRole('button', { name: 'Wed' }).click();
			await days.getByRole('button', { name: 'Mon' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=WEEKLY;BYDAY=WE,FR');
			const at = h.stage.getByRole('combobox', { name: 'At', exact: true });
			await at.fill('17:45');
			await at.press('Enter');
			expect(await value(h)).toMatch(/T174500\nRRULE:FREQ=WEEKLY;BYDAY=WE,FR$/);
			await expect(h.stage.locator('.summary')).toHaveText(/^Weekly on Wednesday and Friday at 5:45\sPM ET$/);

			// monthly: a day of the month (or the last day), then the nth weekday
			await pick(h, 'Repeat', 'Monthly');
			await pick(h, 'Day', 'Last day');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=-1');
			await pick(h, 'Day', '15');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYMONTHDAY=15');
			await h.stage.getByRole('radio', { name: 'Weekday' }).click();
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYDAY=1MO');
			await pick(h, 'Which', 'Second');
			await pick(h, 'Weekday', 'Tuesday');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYDAY=2TU');
			await pick(h, 'Which', 'Last');
			await pick(h, 'Weekday', 'Friday');
			expect(await rrule(h)).toBe('RRULE:FREQ=MONTHLY;BYDAY=-1FR');
			await expect(h.stage.locator('.summary')).toHaveText(/^Monthly on the last Friday at 5:45\sPM ET$/);

			// the zone: same wall time, another TZID
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('Europe/London');
			await h.stage.getByRole('option', { name: 'Europe/London' }).click();
			expect(await value(h)).toMatch(/^DTSTART;TZID=Europe\/London:\d{8}T174500\nRRULE:FREQ=MONTHLY;BYDAY=-1FR$/);
			await expect(h.stage.locator('.summary')).toContainText('Monthly on the last Friday at 5:45');
		});

		test('keyboard: choose a preset, toggle days and set a time without a mouse', async ({ h }) => {
			await h.mount('RRuleInput', { label: true });
			const kind = h.stage.getByRole('combobox', { name: 'Repeat' });
			await kind.focus();
			await kind.press('ArrowDown');
			const list = h.stage.getByRole('listbox');
			await expect(list).toBeVisible();
			// Every N minutes, Every N hours, Daily, Weekdays, Weekly
			for (let i = 0; i < 4; i++) await list.press('ArrowDown');
			await list.press('Enter');
			expect(await rrule(h)).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO');
			await expect(kind).toBeFocused();
			// Tab reaches the zone select, then the day chips
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toBeFocused();
			await h.page.keyboard.press('Tab');
			const mon = h.stage.getByRole('group', { name: 'Days' }).getByRole('button', { name: 'Mon' });
			await expect(mon).toBeFocused();
			await h.page.keyboard.press('Tab');
			await h.page.keyboard.press('Space'); // Tue
			expect(await rrule(h)).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,TU');
			const at = h.stage.getByRole('combobox', { name: 'At', exact: true });
			await at.focus();
			await h.page.keyboard.press('Control+A');
			await h.page.keyboard.type('8:05');
			await h.page.keyboard.press('Enter');
			expect(await value(h)).toMatch(/T080500\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU$/);
		});

		test('a value set from outside is loaded into the fields', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, value: 'hours' });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Every N hours');
			await expect(h.stage.getByRole('spinbutton', { name: 'Hours between runs' })).toHaveValue('6');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toContainText('UTC');
			await expect(h.stage.locator('.summary')).toHaveText(/^Every 6 hours from 12:00\sAM UTC$/);

			const setValue = async (text: string | undefined) => { await h.page.evaluate((t) => ((window as any).__h.set('value', t)), text); };
			await setValue(RRULE_SAMPLES.daily);
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Daily');
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('6:30 AM');
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toContainText('Asia/Tokyo');
			// a single BYHOUR and BYMINUTE is still one time a day
			await setValue('DTSTART;TZID=Asia/Tokyo:20261209T060000\nRRULE:FREQ=DAILY;BYHOUR=20;BYMINUTE=15');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Daily');
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('8:15 PM');
			// several times a day (BYHOUR=6,18, or several minutes) are a custom rule: kept, summarised, editable by zone (#359)
			for (const text of [RRULE_SAMPLES.twiceDaily, 'DTSTART;TZID=Asia/Tokyo:20261209T060000\nRRULE:FREQ=DAILY;BYHOUR=6;BYMINUTE=0,30']) {
				await setValue(text);
				await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
				await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveCount(0);
				expect(await value(h)).toBe(text);
			}
			await setValue(RRULE_SAMPLES.twiceDaily);
			await expect(h.stage.locator('.summary')).toHaveText(/^Daily at 6:00\sAM and 6:00\sPM /);
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('UTC');
			await h.stage.getByRole('option', { name: 'UTC', exact: true }).click();
			expect(await value(h)).toBe('DTSTART:20261209T060000Z\nRRULE:FREQ=DAILY;BYHOUR=6,18;BYMINUTE=0');

			await setValue(RRULE_SAMPLES.monthly);
			await expect(h.stage.getByRole('radio', { name: 'Weekday' })).toHaveAttribute('aria-checked', 'true');
			await expect(h.stage.getByRole('combobox', { name: 'Which' })).toContainText('Last');
			await expect(h.stage.getByRole('combobox', { name: 'Weekday' })).toContainText('Friday');
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('9:30 AM');

			await setValue('DTSTART;TZID=Europe/London:20261215T080000\nRRULE:FREQ=MONTHLY');
			await expect(h.stage.getByRole('combobox', { name: 'Day' })).toContainText('15');
			await setValue('DTSTART;TZID=Europe/London:20261215T080000\nRRULE:FREQ=WEEKLY;BYDAY=SA,SU;BYHOUR=10;BYMINUTE=0');
			await expect(h.stage.getByRole('group', { name: 'Days' }).getByRole('button', { pressed: true })).toHaveText(['Sat', 'Sun']);
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('10:00 AM');
			await setValue('DTSTART:20261215T080000Z\nRRULE:FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Weekdays');
			await setValue('DTSTART:20261215T080000Z\nRRULE:FREQ=MINUTELY;INTERVAL=20');
			await expect(h.stage.getByRole('spinbutton', { name: 'Minutes between runs' })).toHaveValue('20');
			// every minute is below minMinutes (5), and 200 hours above the hours field's 168: shown as custom rules, not edited
			await setValue('DTSTART:20261215T080000Z\nRRULE:FREQ=MINUTELY');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await expect(h.stage.getByRole('spinbutton', { name: 'Minutes between runs' })).toHaveCount(0);
			await setValue('DTSTART:20261215T080000Z\nRRULE:FREQ=HOURLY;INTERVAL=200');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await setValue('DTSTART:20261215T080000Z\nRRULE:FREQ=HOURLY');
			await expect(h.stage.getByRole('spinbutton', { name: 'Hours between runs' })).toHaveValue('1');

			// a rule the presets cannot edit: shown, summarised, previewed; the zone can still change
			await setValue(RRULE_SAMPLES.custom);
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await expect(h.stage.getByText('This rule was written elsewhere.', { exact: false })).toBeVisible();
			await expect(h.stage.locator('.summary')).toHaveText(/^Every 2 weeks on Monday at 7:00\sAM ET, 10 times$/);
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('UTC');
			await h.stage.getByRole('option', { name: 'UTC', exact: true }).click();
			expect(await value(h)).toBe('DTSTART:20261209T070000Z\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=10;BYDAY=MO');
			// a preset replacing a custom rule starts afresh: today in the zone, and none of its COUNT, UNTIL or WKST
			await pick(h, 'Repeat', 'Weekdays');
			expect(await value(h)).toBe(`DTSTART:${todayIn('UTC')}T070000Z\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR`);
			await setValue('DTSTART;TZID=America/New_York:20200106T070000\nRRULE:FREQ=WEEKLY;INTERVAL=3;UNTIL=20301231T000000Z;BYDAY=MO;WKST=SU');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await pick(h, 'Repeat', 'Weekly');
			expect(await value(h)).toBe(`DTSTART;TZID=America/New_York:${todayNY()}T070000\nRRULE:FREQ=WEEKLY;BYDAY=SA,SU`); // the days chosen earlier
			// a recognised preset keeps its COUNT while its fields are edited
			await setValue('DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;COUNT=3;BYDAY=WE');
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Weekly');
			await h.stage.getByRole('group', { name: 'Days' }).getByRole('button', { name: 'Fri' }).click();
			expect(await value(h)).toBe('DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;COUNT=3;BYDAY=WE,FR');
			// a rule that parses but never occurs (it finds no day in a 400-year cycle) has no upcoming runs
			await setValue('DTSTART:20260101T000000Z\nRRULE:FREQ=DAILY;INTERVAL=146097;BYMONTHDAY=31');
			await expect(h.stage.getByText('No upcoming runs')).toBeVisible();
			// a rule that has run out says so
			await setValue('DTSTART:20200101T000000Z\nRRULE:FREQ=DAILY;COUNT=1');
			await expect(h.stage.getByText('No upcoming runs')).toBeVisible();

			// an unreadable value is an error, and picking a preset replaces it
			await setValue(RRULE_SAMPLES.invalid);
			await expect(h.stage.getByText('This is not a supported recurrence rule.')).toBeVisible();
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toHaveAttribute('aria-invalid', 'true');
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await h.stage.getByRole('textbox', { name: 'Filter options' }).fill('Europe/Paris');
			await h.stage.getByRole('option', { name: 'Europe/Paris' }).click();
			expect(await value(h)).toBe(RRULE_SAMPLES.invalid);
			await pick(h, 'Repeat', 'Every N hours');
			expect(await value(h)).toMatch(/^DTSTART;TZID=Europe\/Paris:\d{8}T\d{6}\nRRULE:FREQ=HOURLY$/); // the hours field kept the 1 of the rule loaded before

			// cleared from outside: back to the placeholder
			await setValue(undefined);
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Choose a schedule');
			await expect(h.stage.locator('.summary')).toHaveCount(0);
		});

		test('options: presets, time zones, preview count, locale and 12/24-hour times', async ({ h }) => {
			await h.mount('RRuleInput', { label: true }, { props: { presets: ['weekdays', 'hours'], timeZones: ['UTC', 'Asia/Tokyo'], previewCount: 2, locale: 'en-GB', hour12: false, timeZone: 'Asia/Tokyo' } });
			await h.stage.getByRole('combobox', { name: 'Repeat' }).click();
			await expect(h.stage.getByRole('option')).toHaveText(['Weekdays', 'Every N hours']);
			await h.stage.getByRole('option', { name: 'Weekdays' }).click();
			expect(await value(h)).toMatch(/^DTSTART;TZID=Asia\/Tokyo:/);
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toHaveValue('09:00');
			await expect(h.stage.getByRole('list', { name: 'Next 2 runs' }).getByRole('listitem')).toHaveCount(2);
			await expect(h.stage.locator('.summary')).toHaveText(/^Weekdays at 9:00 /);
			await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
			await expect(h.stage.getByRole('option')).toHaveText(['UTC', 'Asia/Tokyo']);
			await h.page.keyboard.press('Escape');

			// clearing the time keeps the rule's time
			const at = h.stage.getByRole('combobox', { name: 'At', exact: true });
			const before = await value(h);
			await at.fill('');
			await at.press('Enter');
			expect(await value(h)).toBe(before);

			// a value of a preset that `presets` leaves out, or below `minMinutes`, shows as a custom rule
			await h.mount('RRuleInput', { label: true, value: 'daily' }, { props: { presets: ['weekdays', 'hours'] } });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await h.mount('RRuleInput', { label: true, value: 'hours' }, { props: { presets: ['weekdays', 'hours'] } });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Every N hours');
			await h.mount('RRuleInput', { label: true }, { props: { minMinutes: 15 } });
			await h.page.evaluate(() => (window as any).__h.set('value', 'DTSTART:20261215T080000Z\nRRULE:FREQ=MINUTELY;INTERVAL=10'));
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toContainText('Custom rule');
			await h.page.evaluate(() => (window as any).__h.set('value', 'DTSTART:20261215T080000Z\nRRULE:FREQ=MINUTELY;INTERVAL=15'));
			await expect(h.stage.getByRole('spinbutton', { name: 'Minutes between runs' })).toHaveValue('15');

			await h.mount('RRuleInput', { label: true, value: 'weekdays' }, { props: { previewCount: 0 } });
			await expect(h.stage.locator('ol.preview')).toHaveCount(0);
			await expect(h.stage.locator('.summary')).not.toBeEmpty();
			await h.mount('RRuleInput', { label: true, value: 'weekdays' }, { props: { previewCount: 1 } });
			await expect(h.stage.getByRole('list', { name: 'Next run' }).getByRole('listitem')).toHaveCount(1);

			// without timeZone, a new rule is in the browser's zone
			await h.mount('RRuleInput', { label: true }, { omit: ['timeZone'] });
			await pick(h, 'Repeat', 'Daily');
			const zone = await h.page.evaluate(() => new Intl.DateTimeFormat().resolvedOptions().timeZone);
			expect(await value(h)).toMatch(new RegExp(`^DTSTART(;TZID=${zone.replace('/', '\\/')}:\\d{8}T090000|:\\d{8}T090000Z)\\n`));
		});

		test('French labels', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, labels: true, value: 'weekdays' });
			const L = FR.RRuleInput;
			await expect(h.stage.getByRole('combobox', { name: L.repeat })).toContainText(L.weekdays);
			await expect(h.stage.getByRole('combobox', { name: L.timeZone })).toHaveCount(1);
			await expect(h.stage.getByRole('list', { name: '5 prochaines exécutions' })).toHaveCount(1);
			await expect(h.stage.locator('.summary')).toHaveText(/^En semaine à 7:00\sAM ET$/);
			await pick(h, L.repeat, L.daily);
			await expect(h.stage.getByRole('combobox', { name: L.at, exact: true })).toHaveValue('7:00 AM');
			// the time field takes RRuleInput's `time` labels: its button, and the popup's Now and Done
			await h.stage.getByRole('button', { name: L.time.chooseTime }).click();
			await expect(h.stage.getByRole('button', { name: L.time.now })).toBeVisible();
			await h.stage.getByRole('button', { name: L.time.done }).click();
			await pick(h, L.repeat, L.monthly);
			await expect(h.stage.getByRole('radiogroup', { name: L.monthlyBy })).toHaveCount(1);
			await h.stage.getByRole('radio', { name: L.byWeekday }).click();
			await expect(h.stage.getByRole('combobox', { name: L.which })).toContainText('Premier');
			await expect(h.stage.locator('.summary')).toHaveText(/^Chaque mois le premier Monday à 7:00\sAM ET$/);
		});

		for (const scheme of ['light', 'dark'] as const)
			test(`axe is clean in ${scheme}, with every preset's fields showing`, async ({ h }) => {
				await h.theme(scheme);
				for (const v of ['weekdays', 'hours', 'daily', 'twiceDaily', 'monthly', 'custom', 'invalid', 'none']) {
					await h.mount('RRuleInput', { label: true, value: v, name: true, required: true, hint: true });
					const found = await h.axe();
					expect(found, `${v}:\n${formatAxe(found)}`).toEqual([]);
				}
				for (const preset of ['Every N minutes', 'Weekly']) {
					await h.mount('RRuleInput', { label: false });
					await pick(h, 'Repeat', preset);
					const found = await h.axe();
					expect(found, `${preset}:\n${formatAxe(found)}`).toEqual([]);
				}
				// an open select lists the zones
				await h.stage.getByRole('combobox', { name: 'Time zone' }).click();
				await h.animations();
				const found = await h.axe();
				expect(found, formatAxe(found)).toEqual([]);
			});

		test('disabled: every control is disabled', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, value: 'weekdays', disabled: true, name: true });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toBeDisabled();
			await expect(h.stage.getByRole('combobox', { name: 'Time zone' })).toBeDisabled();
			await expect(h.stage.getByRole('combobox', { name: 'At', exact: true })).toBeDisabled();
			await expect(h.stage.locator('input[type=hidden]')).toBeDisabled();
		});

		test('a remote form() spread: issues and aria-invalid', async ({ h }) => {
			await h.mount('RRuleInput', { label: true, name: true }, { props: { type: 'text', 'aria-invalid': 'true', issues: [{ message: 'Pick a schedule' }] } });
			const kind = h.stage.getByRole('combobox', { name: 'Repeat' });
			await expect(kind).toHaveAttribute('aria-invalid', 'true');
			await expect(h.stage.getByText('Pick a schedule')).toBeVisible();
			await expect(h.stage.getByRole('group', { name: 'Schedule' })).toHaveAttribute('aria-describedby', /-msg/);
			await h.mount('RRuleInput', { label: true }, { props: { 'aria-invalid': 'true' } });
			await expect(h.stage.getByRole('combobox', { name: 'Repeat' })).toHaveAttribute('aria-invalid', 'true');
		});
	});

// ───────────────────────────── the helper, in the browser (the same cases as tests-ssr/rrule.test.mjs)
test.describe('RRuleInput helper (rrule.ts) in the browser', () => {
	test('occurrences, rejections, round trips and descriptions', async ({ h }) => {
		const out = await h.page.evaluate(
			({ OCCURRENCES, REJECTED, REJECTED_OBJECTS, ROUND_TRIPS, NORMALISED, DESCRIPTIONS, NEVER, OPTION_REJECTS }) => {
				const R = (window as any).__h.lib.rrule;
				const iso = (ds: Date[]) => ds.map((d) => d.toISOString().replace('.000Z', 'Z'));
				const err = (f: () => unknown) => { try { f(); return 'no error'; } catch (e: any) { return `${e.name}: ${e.message}`; } };
				const date = (s?: string) => (s === undefined ? undefined : s === 'invalid' ? new Date('x') : new Date(s));
				const run = (rule: unknown, c: (typeof OCCURRENCES)[number]) => (c.count === undefined ? [...R.occurrences(rule, { after: date(c.after), until: date(c.until) })] : R.nextOccurrences(rule, { after: date(c.after), count: c.count, until: date(c.until) }));
				const every = R.occurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MINUTELY');
				return {
					occurrences: OCCURRENCES.map((c) => ({ name: c.name, expect: c.expect, got: iso(run(c.rule, c)), object: iso(run(R.parseRRule(c.rule), c)) })),
					rejected: REJECTED.map(([t, m]) => ({ m, got: err(() => R.parseRRule(t)) })),
					rejectedObjects: REJECTED_OBJECTS.map(([o, m]) => ({ m, got: err(() => R.formatRRule({ ...o, until: o.until === 'invalid' ? new Date('x') : o.until })), occurrences: err(() => R.occurrences(o)) })),
					never: NEVER.map(([r, m]) => ({ m, got: err(() => R.nextOccurrences(r, { count: 1, after: new Date('2026-01-01T00:00:00Z') })), lazy: err(() => R.occurrences(r).next()) })),
					options: OPTION_REJECTS.map(([o, m]) => ({ m, got: err(() => R.nextOccurrences(ROUND_TRIPS[1], o.none ? undefined : { count: o.count, after: date(o.after), until: o.untilText ?? date(o.until) })) })),
					trips: ROUND_TRIPS.map((t) => ({ t, got: R.formatRRule(R.parseRRule(t)) })),
					normalised: NORMALISED.map(([t, c]) => ({ c, got: R.formatRRule(R.parseRRule(t)) })),
					descriptions: DESCRIPTIONS.map(([r, l, t]) => ({ t, got: R.describeRRule(r, { locale: l }).replace(/\s+/g, ' ') })),
					defaults: [R.nextOccurrences('DTSTART:20200101T000000Z\nRRULE:FREQ=HOURLY', { count: 5 }).length, R.describeRRule(ROUND_TRIPS[1]).length > 0, R.zoneName('Europe/London').length > 0, R.localDateTime('UTC').length],
					lazy: iso([every.next().value, every.next().value]),
					local: R.localDateTime('America/New_York', new Date('2026-12-09T12:00:30Z')),
					unknownZone: err(() => R.zoneName('Mars/Base'))
				};
			},
			{ OCCURRENCES, REJECTED, REJECTED_OBJECTS, ROUND_TRIPS, NORMALISED, DESCRIPTIONS, NEVER, OPTION_REJECTS }
		);
		for (const c of out.occurrences) {
			expect(c.got, c.name).toEqual(c.expect);
			expect(c.object, `${c.name} (object)`).toEqual(c.expect);
		}
		for (const r of [...out.rejected, ...out.rejectedObjects, ...out.never, ...out.options]) expect(r.got).toContain(r.m);
		for (const r of [...out.rejected, ...out.rejectedObjects, ...out.never, ...out.options]) expect(r.got).toMatch(/^RRuleError: /);
		for (const r of out.rejectedObjects) expect(r.occurrences).toMatch(/^RRuleError: /);
		for (const r of out.never) expect(r.lazy).toContain(r.m);
		for (const r of out.trips) expect(r.got).toBe(r.t);
		for (const r of out.normalised) expect(r.got).toBe(r.c);
		for (const r of out.descriptions) expect(r.got).toBe(r.t);
		expect(out.defaults).toEqual([5, true, true, 19]);
		expect(out.lazy).toEqual(['2026-01-01T00:00:00Z', '2026-01-01T00:01:00Z']);
		expect(out.local).toBe('2026-12-09T07:00:30');
		expect(out.unknownZone).toBe('RRuleError: Unknown time zone "Mars/Base"');
	});

	test('worst cases answer in well under 100 ms in the browser too', async ({ h }) => {
		const out = await h.page.evaluate((TIMED) => {
			const R = (window as any).__h.lib.rrule;
			R.nextOccurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=DAILY', { count: 1 }); // warm up Intl
			return TIMED.map((c) => {
				const t = performance.now();
				let got: string[] | string;
				try { got = R.nextOccurrences(c.rule, { after: new Date(c.after), count: c.count }).map((d: Date) => d.toISOString().replace('.000Z', 'Z')); } catch (e: any) { got = `${e.name}: ${e.message}`; }
				return { c, got, ms: performance.now() - t };
			});
		}, TIMED);
		for (const { c, got, ms } of out) {
			if (c.throws) expect(got, c.name).toContain(c.throws);
			else if (c.expect) expect(got, c.name).toEqual(c.expect);
			else expect(got.length, c.name).toBe(c.count);
			expect(ms, `${c.name}: ${ms.toFixed(1)} ms`).toBeLessThan(100);
		}
	});
});
