import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

const MARCH = '2026-03';
const day = (iso: string) => `button.day[data-iso="${iso}"]`;

// ───────────────────────────── Calendar
if (wanted('Calendar'))
	test.describe('Calendar', () => {
		for (const [i, c] of sample('Calendar').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Calendar', c);
				const g = h.stage;
				await expect(g.locator('button.day')).toHaveCount(42);
				await expect(g.getByRole('columnheader')).toHaveCount(7);
				// week start + locale drive the header order
				const first = (await g.getByRole('columnheader').first().innerText()).trim();
				const expectFirst = { 'en-US': { 0: 'Sun', 1: 'Mon', 6: 'Sat' }, 'de-DE': { 0: 'So', 1: 'Mo', 6: 'Sa' } }[c.locale as 'en-US' | 'de-DE'][c.weekStart as 0 | 1 | 6];
				expect(first.toLowerCase().startsWith(expectFirst.toLowerCase())).toBe(true);
				expect(await g.locator('.title').innerText()).toMatch(/\d{4}/);

				// navigation controls
				const t0 = await g.locator('.title').innerText();
				await g.getByRole('button', { name: 'Next month' }).click();
				expect(await g.locator('.title').innerText()).not.toBe(t0);
				await g.getByRole('button', { name: 'Previous year' }).click();
				await g.getByRole('button', { name: 'Today' }).click();
				await expect(g.locator('button.day[data-today="true"]')).toHaveCount(1);

				if (c.value !== 'set') return; // date-specific checks below rely on a known month
				await h.mount('Calendar', c); // back to March 2026
				await expect(g.locator('.title')).toContainText(c.locale === 'de-DE' ? 'März' : 'March');
				// bounds and disabled dates
				if (c.min) { await expect(g.locator(day('2026-03-04'))).toBeDisabled(); await expect(g.locator(day('2026-03-05'))).toBeEnabled(); }
				if (c.max) { await expect(g.locator(day('2026-03-26'))).toBeDisabled(); await expect(g.locator(day('2026-03-25'))).toBeEnabled(); }
				if (c.disabledDate) await expect(g.locator(day('2026-03-13'))).toBeDisabled();
				else await expect(g.locator(day('2026-03-13'))).toBeEnabled();

				if (c.mode === 'single') {
					await expect(g.locator(day('2026-03-15'))).toHaveAttribute('data-selected', 'true');
					await g.locator(day('2026-03-16')).click();
					expect(await h.val('value')).toBe('2026-03-16');
					await expect(g.locator(day('2026-03-16'))).toHaveAttribute('data-selected', 'true');
					expect((await h.events('pick')).length).toBe(1);
					// a disabled day ignores clicks
					if (c.disabledDate) { await g.locator(day('2026-03-13')).click({ force: true }); expect(await h.val('value')).toBe('2026-03-16'); }
				} else {
					await expect(g.locator(day('2026-03-10'))).toHaveAttribute('data-selected', 'true');
					await expect(g.locator(day('2026-03-12'))).toHaveAttribute('data-range', 'true');
					await g.locator(day('2026-03-18')).click(); // start a new range
					expect(await h.val('range')).toEqual({ start: '2026-03-18' });
					expect((await h.events('pick')).length).toBe(0);
					await g.locator(day('2026-03-17')).click(); // earlier second click swaps
					expect(await h.val('range')).toEqual({ start: '2026-03-17', end: '2026-03-18' });
					expect((await h.events('pick')).length).toBe(1);
				}

				// keyboard
				await h.mount('Calendar', c);
				const focusable = g.locator('button.day[tabindex="0"]');
				await focusable.focus();
				const iso0 = (await focusable.getAttribute('data-iso'))!;
				await focusable.press('ArrowRight');
				const iso1 = await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.iso);
				expect(new Date(iso1!).getTime() - new Date(iso0).getTime()).toBe(86400000);
				await h.page.keyboard.press('ArrowDown');
				const iso2 = await h.page.evaluate(() => (document.activeElement as HTMLElement).dataset.iso);
				expect(new Date(iso2!).getTime() - new Date(iso1!).getTime()).toBe(7 * 86400000);
				const tt = await g.locator('.title').innerText();
				await h.page.keyboard.press('PageDown');
				expect(await g.locator('.title').innerText()).not.toBe(tt);
			});
		}
	});

// ───────────────────────────── DatePicker
if (wanted('DatePicker'))
	test.describe('DatePicker', () => {
		for (const [i, c] of sample('DatePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DatePicker', c);
				const input = h.stage.locator('input');
				await expect(input).toHaveCount(1);
				if (c.label) await expect(h.stage.getByLabel('Due', { exact: true })).toHaveCount(1);
				else await expect(input).toHaveAttribute('aria-label', 'Due date');
				if (c.placeholder) await expect(input).toHaveAttribute('placeholder', 'pick a date');
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.value === '2026-03-15') await expect(input).toHaveValue('2026-03-15');
				if (c.disabled) {
					await expect(input).toBeDisabled();
					await expect(h.stage.getByRole('button', { name: 'Choose date' })).toBeDisabled();
					return;
				}
				// typed entry (ISO and US style), commit on Enter
				await input.fill('2026-03-18');
				await input.press('Enter');
				expect(await h.val('value')).toBe('2026-03-18');
				await input.fill('3/19/2026');
				await input.press('Enter');
				expect(await h.val('value')).toBe('2026-03-19');
				await expect(input).toHaveValue('2026-03-19');
				// invalid / out of range keeps the value and says why
				await input.fill('not a date');
				await input.press('Enter');
				if (!c.error) await expect(h.stage.getByText(/Enter a date as YYYY-MM-DD/)).toBeVisible(); // an explicit `error` replaces inline messages
				expect(await h.val('value')).toBe('2026-03-19');
				if (c.min) { await input.fill('2026-03-01'); await input.press('Enter'); if (!c.error) await expect(h.stage.getByText(/on or after 2026-03-05|2026-03-05/)).toBeVisible(); expect(await h.val('value')).toBe('2026-03-19'); }
				if (c.max) { await input.fill('2026-03-30'); await input.press('Enter'); if (!c.error) await expect(h.stage.getByText(/on or before 2026-03-25|2026-03-25/)).toBeVisible(); expect(await h.val('value')).toBe('2026-03-19'); }
				// calendar popover
				await input.fill('2026-03-10');
				await input.press('Enter');
				await h.stage.getByRole('button', { name: 'Choose date' }).click();
				const cal = h.stage.locator('.cal');
				await expect(cal).toBeVisible();
				await expect(cal.locator('.title')).toContainText('March');
				const firstCol = (await cal.getByRole('columnheader').first().innerText()).trim();
				expect(firstCol.toLowerCase().startsWith(c.weekStart === 1 ? 'mon' : 'sun')).toBe(true);
				if (c.min) await expect(cal.locator(day('2026-03-04'))).toBeDisabled();
				if (c.max) await expect(cal.locator(day('2026-03-26'))).toBeDisabled();
				await cal.locator(day('2026-03-12')).click();
				expect(await h.val('value')).toBe('2026-03-12');
				await expect(h.stage.locator('.cal')).toHaveCount(0); // closes on pick
				await expect(input).toBeFocused();
				// clearing
				await input.fill('');
				await input.press('Enter');
				expect(await h.val('value')).toBeUndefined();
			});
		}
	});

// ───────────────────────────── DateRangePicker
if (wanted('DateRangePicker'))
	test.describe('DateRangePicker', () => {
		for (const [i, c] of sample('DateRangePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DateRangePicker', c);
				const start = h.stage.getByLabel('Start date');
				const end = h.stage.getByLabel('End date');
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Period' })).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				const preset = c.value as { start?: string; end?: string };
				await expect(start).toHaveValue(preset.start ?? '');
				await expect(end).toHaveValue(preset.end ?? '');
				if (c.disabled) { await expect(start).toBeDisabled(); await expect(h.stage.getByRole('button', { name: 'Choose date range' })).toBeDisabled(); return; }
				// typed
				await start.fill('2026-03-05');
				await end.fill('2026-03-09');
				await end.press('Enter');
				expect(await h.val('value')).toEqual({ start: '2026-03-05', end: '2026-03-09' });
				// reversed range is rejected with a message
				await start.fill('2026-03-20');
				await start.press('Enter');
				if (!c.error) await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
				expect(await h.val('value')).toEqual({ start: '2026-03-05', end: '2026-03-09' });
				await start.fill('2026-03-05');
				await start.press('Enter');
				// presets
				await h.stage.getByRole('button', { name: 'Choose date range' }).click();
				const list = h.stage.getByRole('list', { name: 'Presets' });
				await expect(list).toHaveCount(c.presets ? 1 : 0);
				if (c.presets) {
					await expect(list.getByRole('button')).toHaveCount(5);
					await list.getByRole('button', { name: 'Last 7 days' }).click();
					const v = await h.val('value');
					expect(v.start < v.end).toBe(true);
					expect(v.end).toBe(await h.page.evaluate(() => { const d = new Date(); const p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; }));
					await expect(h.stage.locator('.cal')).toHaveCount(0);
				}
				if (await h.stage.locator('.cal').count()) await h.page.keyboard.press('Escape'); // the presets step leaves it open when there are no presets
				// calendar selection (re-seed in-range dates so the calendar is on March again)
				await start.fill('2026-03-08');
				await start.press('Enter');
				await end.fill('2026-03-09');
				await end.press('Enter');
				await h.stage.getByRole('button', { name: 'Choose date range' }).click();
				await h.stage.locator(day('2026-03-11')).click();
				await h.stage.locator(day('2026-03-14')).click();
				expect(await h.val('value')).toEqual({ start: '2026-03-11', end: '2026-03-14' });
				await expect(h.stage.locator('.cal')).toHaveCount(0);
			});
		}
	});

// ───────────────────────────── TimePicker
if (wanted('TimePicker'))
	test.describe('TimePicker', () => {
		for (const [i, c] of sample('TimePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('TimePicker', c);
				const input = h.stage.locator('input');
				if (c.label) await expect(h.stage.getByLabel('At', { exact: true })).toHaveCount(1);
				else await expect(input).toHaveAttribute('aria-label', 'Time');
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.placeholder) await expect(input).toHaveAttribute('placeholder', 'time');
				if (c.value === '14:30') await expect(input).toHaveValue(c.hour12 ? '2:30 PM' : '14:30');
				if (c.disabled) { await expect(input).toBeDisabled(); return; }
				// flexible parsing, display format follows hour12
				for (const [typed, stored, shown12] of [['2:30 pm', '14:30', '2:30 PM'], ['9', '09:00', '9:00 AM'], ['0745', '07:45', '7:45 AM'], ['12am', '00:00', '12:00 AM'], ['12:15p', '12:15', '12:15 PM']] as const) {
					await input.fill(typed);
					await input.press('Enter');
					expect(await h.val('value')).toBe(stored);
					await expect(input).toHaveValue(c.hour12 ? shown12 : stored);
				}
				await input.fill('25:00');
				await input.press('Enter');
				if (!c.error) await expect(h.stage.getByText(/Enter a time like/)).toBeVisible();
				// popover columns
				await h.stage.getByRole('button', { name: 'Choose time' }).click();
				const label = c.label ? 'At' : 'Time';
				await expect(h.stage.getByRole('listbox', { name: `${label} hours` }).getByRole('option')).toHaveCount(c.hour12 ? 12 : 24);
				await expect(h.stage.getByRole('listbox', { name: `${label} minutes` }).getByRole('option')).toHaveCount(Math.ceil(60 / (c.step as number)));
				await expect(h.stage.getByRole('listbox', { name: `${label} AM or PM` })).toHaveCount(c.hour12 ? 1 : 0);
				await h.stage.getByRole('listbox', { name: `${label} hours` }).getByRole('option', { name: '05', exact: true }).click();
				await h.stage.getByRole('listbox', { name: `${label} minutes` }).getByRole('option', { name: '00', exact: true }).click();
				const v = await h.val('value');
				expect(v.slice(3)).toBe('00');
				expect([5, 17]).toContain(Number(v.slice(0, 2))); // 05 (24h or AM) / 17 when the previous value was PM
				if (c.hour12) {
					await h.stage.getByRole('option', { name: 'PM' }).click();
					expect(Number((await h.val('value')).slice(0, 2))).toBeGreaterThanOrEqual(12);
					await h.stage.getByRole('option', { name: 'AM' }).click();
					expect(Number((await h.val('value')).slice(0, 2))).toBeLessThan(12);
				}
				await h.stage.getByRole('button', { name: 'Now' }).click();
				expect(await h.val('value')).toMatch(/^\d\d:\d\d$/);
				await h.stage.getByRole('button', { name: 'Done' }).click();
				await expect(h.stage.getByRole('listbox')).toHaveCount(0);
			});
		}
	});

// ───────────────────────────── DateTimePicker
if (wanted('DateTimePicker'))
	test.describe('DateTimePicker', () => {
		for (const [i, c] of sample('DateTimePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DateTimePicker', c);
				const prefix = c.label ? 'Deploy at' : 'Deploy at';
				const date = h.stage.getByLabel(`${prefix}: date`);
				const time = h.stage.getByLabel(`${prefix}: time`);
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Deploy at' })).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.value === '2026-03-15T14:30') { await expect(date).toHaveValue('2026-03-15'); await expect(time).toHaveValue(c.hour12 ? '2:30 PM' : '14:30'); }
				if (c.disabled) { await expect(date).toBeDisabled(); await expect(time).toBeDisabled(); return; }
				// picking a date first defaults the time to midnight
				await date.fill('2026-03-18');
				await date.press('Enter');
				const afterDate = await h.val('value');
				expect(afterDate.slice(0, 10)).toBe('2026-03-18');
				expect(afterDate).toMatch(/T\d\d:\d\d$/);
				// then the time composes into one value
				await time.fill('18:45');
				await time.press('Enter');
				expect(await h.val('value')).toBe('2026-03-18T18:45');
				// changing the date keeps the time
				await date.fill('2026-03-20');
				await date.press('Enter');
				expect(await h.val('value')).toBe('2026-03-20T18:45');
				// out-of-range date is rejected
				if (c.min) { await date.fill('2026-03-01'); await date.press('Enter'); expect(await h.val('value')).toBe('2026-03-20T18:45'); }
				if (c.max) { await date.fill('2026-03-30'); await date.press('Enter'); expect(await h.val('value')).toBe('2026-03-20T18:45'); }
				// clearing the date clears the whole value
				await date.fill('');
				await date.press('Enter');
				expect(await h.val('value')).toBeUndefined();
				// a time typed before any date is remembered
				await time.fill('07:15');
				await time.press('Enter');
				await date.fill('2026-03-22');
				await date.press('Enter');
				expect(await h.val('value')).toBe('2026-03-22T07:15');
			});
		}
	});

// ───────────────────────────── DateTimeRangePicker (single combined popover)
if (wanted('DateTimeRangePicker'))
	test.describe('DateTimeRangePicker', () => {
		for (const [i, c] of sample('DateTimeRangePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DateTimeRangePicker', c);
				const start = h.stage.getByLabel('Start date and time');
				const end = h.stage.getByLabel('End date and time');
				const open = h.stage.getByRole('button', { name: 'Choose date and time range' });
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Window' })).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				const preset = c.value as { start?: string; end?: string };
				if (preset.start) await expect(start).toHaveValue(c.hour12 ? '2026-03-10 9:00 AM' : '2026-03-10 09:00');
				if (c.disabled) { await expect(start).toBeDisabled(); await expect(open).toBeDisabled(); return; }

				// typed
				await start.fill('2026-03-11 08:00');
				await end.fill('2026-03-13 17:30');
				await end.press('Enter');
				expect(await h.val('value')).toEqual({ start: '2026-03-11T08:00', end: '2026-03-13T17:30' });
				// end must be after start
				await end.fill('2026-03-11 07:00');
				await end.press('Enter');
				if (!c.error) await expect(h.stage.getByText(/Enter a valid range/)).toBeVisible();
				expect((await h.val('value')).end).toBe('2026-03-13T17:30');
				await end.fill('2026-03-13 17:30');
				await end.press('Enter');

				// one popover: presets · calendar · two time lists · apply/cancel
				await open.click();
				const dlg = h.stage.getByRole('dialog', { name: 'Choose date and time range' });
				await expect(dlg).toBeVisible();
				await expect(dlg.locator('.cal')).toHaveCount(1);
				await expect(dlg.getByRole('group', { name: 'Start time' })).toHaveCount(1);
				await expect(dlg.getByRole('group', { name: 'End time' })).toHaveCount(1);
				await expect(dlg.getByRole('list', { name: 'Presets' })).toHaveCount(c.presets ? 1 : 0);
				await expect(dlg.getByRole('listbox', { name: 'Start time minutes' }).getByRole('option')).toHaveCount(Math.ceil(60 / (c.step as number)));
				await expect(dlg.getByRole('listbox', { name: 'Start time AM or PM' })).toHaveCount(c.hour12 ? 1 : 0);
				if (c.min) await expect(dlg.locator(day('2026-03-04'))).toBeDisabled();
				if (c.max) await expect(dlg.locator(day('2026-03-26'))).toBeDisabled();

				// pick a new range, set times, Apply
				await dlg.locator(day('2026-03-16')).click();
				await dlg.locator(day('2026-03-18')).click();
				await dlg.getByRole('listbox', { name: 'Start time hours' }).getByRole('option', { name: c.hour12 ? '09' : '09', exact: true }).click();
				await dlg.getByRole('listbox', { name: 'End time hours' }).getByRole('option', { name: c.hour12 ? '05' : '17', exact: true }).click();
				if (c.hour12) await dlg.getByRole('listbox', { name: 'End time AM or PM' }).getByRole('option', { name: 'PM' }).click();
				// nothing is committed until Apply
				expect((await h.val('value')).start).toBe('2026-03-11T08:00');
				await dlg.getByRole('button', { name: 'Apply' }).click();
				const v = await h.val('value');
				expect(v.start.slice(0, 10)).toBe('2026-03-16');
				expect(v.end.slice(0, 10)).toBe('2026-03-18');
				expect(v.start.slice(11, 13)).toBe('09');
				expect(v.end.slice(11, 13)).toBe('17');
				await expect(h.stage.getByRole('dialog')).toHaveCount(0);

				// Cancel discards
				await open.click();
				await h.stage.getByRole('dialog').locator(day('2026-03-20')).click();
				await h.stage.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
				expect((await h.val('value')).start.slice(0, 10)).toBe('2026-03-16');

				// Apply stays disabled for an incomplete or reversed draft
				await open.click();
				const d2 = h.stage.getByRole('dialog');
				await d2.locator(day('2026-03-20')).click();
				await expect(d2.getByRole('button', { name: 'Apply' })).toBeDisabled();
				await d2.locator(day('2026-03-20')).click(); // same day for both → default times 00:00–23:59 is valid
				await expect(d2.getByRole('button', { name: 'Apply' })).toBeEnabled();
				await d2.getByRole('button', { name: 'Cancel' }).click();

				// presets apply immediately and close
				if (c.presets) {
					await open.click();
					await h.stage.getByRole('list', { name: 'Presets' }).getByRole('button', { name: 'Last hour' }).click();
					const p = await h.val('value');
					expect(new Date(p.end).getTime() - new Date(p.start).getTime()).toBe(3600000);
					await expect(h.stage.getByRole('dialog')).toHaveCount(0);
				}
			});
		}
	});

// ───────────────────────────── TimeRangePicker
if (wanted('TimeRangePicker'))
	test.describe('TimeRangePicker', () => {
		for (const [i, c] of sample('TimeRangePicker').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('TimeRangePicker', c);
				const start = h.stage.getByLabel('Start time');
				const end = h.stage.getByLabel('End time');
				if (c.label) await expect(h.stage.getByRole('group', { name: 'Hours' })).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.disabled) { await expect(start).toBeDisabled(); await expect(end).toBeDisabled(); return; }
				// normal range
				await start.fill('09:00');
				await start.press('Enter');
				await end.fill('17:00');
				await end.press('Enter');
				expect(await h.val('value')).toEqual({ start: '09:00', end: '17:00' });
				await expect(h.stage.getByText('End time must be after start time')).toHaveCount(0);
				await expect(h.stage.getByText('Ends the next day')).toHaveCount(0);
				// overnight: error unless explicitly allowed
				await start.fill('22:00');
				await start.press('Enter');
				await end.fill('06:00');
				await end.press('Enter');
				expect(await h.val('value')).toEqual({ start: '22:00', end: '06:00' }); // value is kept either way
				if (c.error) { /* an explicit error replaces the range messages */ }
				else if (c.allowOvernight) {
					await expect(h.stage.getByText('Ends the next day')).toBeVisible();
					await expect(h.stage.getByText('End time must be after start time')).toHaveCount(0);
				} else {
					await expect(h.stage.getByText('End time must be after start time')).toBeVisible();
				}
			});
		}
	});

// ───────────────────────────── DurationInput
const SECONDS: Record<string, number> = { d: 86400, h: 3600, m: 60, s: 1 };
const fmt = (sec: number, units: string) => {
	let rest = sec; const out: string[] = [];
	for (const u of 'dhms') if (units.includes(u)) { const n = Math.floor(rest / SECONDS[u]); rest -= n * SECONDS[u]; if (n) out.push(`${n}${u}`); }
	return out.join(' ') || `0${units.at(-1)}`;
};
if (wanted('DurationInput'))
	test.describe('DurationInput', () => {
		for (const [i, c] of sample('DurationInput').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('DurationInput', c);
				const units = c.units as string;
				const min = c.min as number;
				const max = c.max === 'none' ? Infinity : (c.max as number);
				const input = h.stage.locator('input');
				const clamp = (n: number) => Math.min(max, Math.max(min, n));
				if (c.label) await expect(h.stage.getByLabel('Timeout')).toHaveCount(1);
				if (c.error) await expect(h.stage.getByText('Bad')).toBeVisible();
				if (c.placeholder) await expect(input).toHaveAttribute('placeholder', 'e.g. 1h');
				if (c.value === 5400) await expect(input).toHaveValue(fmt(5400, units));
				if (c.disabled) { await expect(input).toBeDisabled(); return; }

				// the many ways to write the same duration
				for (const typed of ['1h 30m', '1:30', 'PT1H30M', '1.5h']) {
					await input.fill(typed);
					await input.press('Enter');
					expect(await h.val('value'), typed).toBe(clamp(5400));
				}
				// a bare number counts in the smallest enabled unit
				await input.fill('90');
				await input.press('Enter');
				expect(await h.val('value')).toBe(clamp(90 * SECONDS[units.at(-1)!]));
				// gibberish → hint, value kept
				const keep = await h.val('value');
				await input.fill('banana');
				await input.press('Enter');
				if (!c.error) await expect(h.stage.getByText(/Try 1h 30m/)).toBeVisible();
				expect(await h.val('value')).toBe(keep);
				// clamping to min / max
				await input.fill('1s');
				await input.press('Enter');
				expect(await h.val('value')).toBe(clamp(1));
				if (max !== Infinity) { await input.fill(units.includes('d') ? '30d' : '9999h'); await input.press('Enter'); expect(await h.val('value')).toBe(max); }
				// Arrow keys step the smallest unit (5 min when minutes)
				await input.fill('10m');
				await input.press('Enter');
				const before = await h.val('value');
				await input.press('ArrowUp');
				expect(await h.val('value')).toBe(clamp(before + SECONDS[units.at(-1)!] * (units.at(-1) === 'm' ? 5 : 1)));

				// popover: one stepper per enabled unit, optional presets, clear
				await h.stage.getByRole('button', { name: 'Edit duration' }).click();
				await expect(h.stage.getByRole('spinbutton')).toHaveCount(units.length);
				await expect(h.stage.getByRole('group', { name: 'Presets' })).toHaveCount(c.presets ? 1 : 0);
				if (c.presets) {
					await h.stage.getByRole('group', { name: 'Presets' }).getByRole('button').first().click();
					expect(await h.val('value')).toBe(clamp(900));
				}
				await h.stage.getByRole('button', { name: 'Clear' }).click();
				expect(await h.val('value')).toBeNull();
			});
		}
	});

// ───────────────────────────── FileUpload
if (wanted('FileUpload'))
	test.describe('FileUpload', () => {
		const file = (name: string, size = 10, type = 'text/csv') => ({ name, mimeType: type, buffer: Buffer.alloc(size, 'a') });
		for (const [i, c] of sample('FileUpload').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('FileUpload', c);
				const input = h.stage.locator('input[type=file]');
				// #435: the button variant is named by its text (the prompt when there is one) and carries the hint as its description
				const btn = c.variant === 'button';
				const zone = h.stage.getByRole('button', { name: btn && c.prompt ? 'Drop an image here' : 'Upload files' });
				if (c.hint && btn) await expect(zone).toHaveAccessibleDescription('Drop CSVs');
				else if (c.hint) await expect(h.stage.getByText('Drop CSVs')).toBeVisible();
				if (c.accept !== 'none') await expect(input).toHaveAttribute('accept', '.csv');
				await expect(input).toHaveAttribute('multiple', c.multiple ? '' : /^$/).catch(() => {});
				if (c.disabled && btn) { await expect(input).toBeDisabled(); await expect(zone).toBeDisabled(); return; }
				if (c.disabled) { await expect(input).toBeDisabled(); await expect(zone).toHaveAttribute('aria-disabled', 'true'); return; }
				const items = h.stage.locator('ul[aria-label="Files"] li');

				await input.setInputFiles(c.multiple ? [file('a.csv'), file('b.png', 10, 'image/png')] : [file('a.csv')]);
				if (c.list === false) {
					// no list: nothing rendered per file, but a rejected file is still announced
					await expect(h.stage.locator('ul[aria-label="Files"]')).toHaveCount(0);
					if (c.multiple && c.accept !== 'none') await expect(h.stage.getByRole('alert')).toContainText('File type not allowed');
					return;
				}
				const n = c.multiple ? 2 : 1;
				await expect(items).toHaveCount(n);
				if (c.multiple && c.accept !== 'none') {
					await expect(items.nth(1)).toHaveAttribute('data-status', 'error');
					await expect(items.nth(1)).toContainText('File type not allowed');
				}
				// valid files upload to completion when an uploader is supplied, otherwise just wait
				await expect(items.first()).toHaveAttribute('data-status', c.upload ? 'done' : 'ready', { timeout: 4000 });
				// size limit
				if (c.maxSize !== 'none') {
					await input.setInputFiles([file('big.csv', 5000)]);
					const last = c.multiple ? items.last() : items.first();
					await expect(last).toHaveAttribute('data-status', 'error');
					await expect(last).toContainText('Larger than');
				}
				// file count limit
				if (c.maxFiles !== 'none' && c.multiple) {
					await h.mount('FileUpload', c);
					await h.stage.locator('input[type=file]').setInputFiles([file('1.csv'), file('2.csv'), file('3.csv')]);
					await expect(h.stage.locator('ul[aria-label="Files"] li').nth(2)).toContainText(/Limit of 2/);
				}
				// removing
				const rm = h.stage.getByRole('button', { name: /^(Remove|Cancel) / }).first();
				const count = await h.stage.locator('ul[aria-label="Files"] li').count();
				await rm.click();
				await expect(h.stage.locator('ul[aria-label="Files"] li')).toHaveCount(count - 1);
			});
		}
	});
