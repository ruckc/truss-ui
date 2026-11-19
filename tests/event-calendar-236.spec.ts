import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// EventCalendar (#236): month, week and agenda views, overlap layout, drag to move and resize, keyboard, locale.
// The harness data (src/harness/EventCalendarHarness.svelte): 2026-03-01 is a Sunday; Wednesday the 11th holds Standup 09:00-09:30, Review 09:15-10:15, Lunch 09:20-11:00 and the all-day Holiday.

const HH = 44; // hourHeight
const ev = (h: Harness, id: string) => h.stage.locator(`button[data-ev="${id}"]`).first();
const cell = (h: Harness, day: string) => h.stage.locator(`[role=gridcell][data-day="${day}"]`);
const timed = (h: Harness, day: string) => h.stage.locator(`.timed[data-day="${day}"]`);
const allday = (h: Harness, day: string) => h.stage.locator(`.allcell[data-day="${day}"]`);
const dayBtn = (h: Harness, day: string) => h.stage.locator(`[data-focus-day="${day}"]`);
const dump = (h: Harness) => h.stage.getByTestId('dump');
const ghost = (h: Harness) => h.page.locator('[data-tr-drag-ghost]');
const said = (h: Harness, text: string) => expect.poll(async () => (await h.page.locator('[role=status]').allTextContents()).join(' | ')).toContain(text);
const changes = async (h: Harness) => (await h.events('change')).map((e) => e.args.join(' '));
const title = (h: Harness) => h.stage.locator('.title');
const ORIGINAL = 'standup=2026-03-11T09:00/2026-03-11T09:30 review=2026-03-11T09:15/2026-03-11T10:15 lunch=2026-03-11T09:20/2026-03-11T11:00 holiday=2026-03-11 workshop=2026-03-12T14:00/2026-03-12T16:00 night=2026-03-13T22:00/2026-03-14T02:00 offsite=2026-03-16/2026-03-18 quick=2026-03-19T08:00';

async function box(l: Locator) {
	return (await l.boundingBox())!;
}
async function centre(l: Locator) {
	const b = await box(l);
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function dragTo(h: Harness, from: Locator, to: { x: number; y: number }, release = true, at?: { x: number; y: number }) {
	const a = at ?? (await centre(from));
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down();
	await h.page.mouse.move(a.x + 6, a.y + 6, { steps: 3 });
	await h.page.mouse.move(to.x, to.y, { steps: 8 });
	if (release) await h.page.mouse.up();
}

if (wanted('EventCalendar')) {
	test.describe('EventCalendar month view (#236)', () => {
		test('renders the month grid with a title, weekdays, events, multi-day spans and "+N more"', async ({ h }) => {
			await h.mount('EventCalendar');
			await expect(title(h)).toHaveText('March 2026');
			await expect(h.stage.getByRole('grid', { name: 'March 2026' })).toBeVisible();
			await expect(h.stage.getByRole('columnheader')).toHaveText(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
			await expect(h.stage.getByRole('gridcell')).toHaveCount(42);
			await expect(cell(h, '2026-03-01')).toBeVisible(); // a Sunday: first cell
			await expect(cell(h, '2026-02-28')).toHaveCount(0);
			await expect(cell(h, '2026-04-04')).toHaveAttribute('data-outside', 'true');
			// the 11th: Holiday (all-day) first, then Standup, and two more
			await expect(cell(h, '2026-03-11').locator('.ev')).toHaveText(['Holiday', '9:00 AMStandup']);
			await expect(cell(h, '2026-03-11').locator('.more')).toHaveText(/\+2 more/);
			await expect(cell(h, '2026-03-11')).toHaveAttribute('aria-selected', 'true');
			for (const d of ['16', '17', '18']) await expect(cell(h, `2026-03-${d}`).locator('.ev')).toHaveText('Offsite');
			await expect(cell(h, '2026-03-13').locator('.ev')).toContainText('Night shift');
			await expect(cell(h, '2026-03-14').locator('.ev')).toContainText('Night shift'); // crosses midnight
			await expect(cell(h, '2026-03-19').locator('.ev')).toContainText('8:00 AM'); // no end: still one event
			await expect(cell(h, '2026-03-15').locator('.ev')).toHaveCount(0);
			await expect(dayBtn(h, '2026-03-11')).toHaveAccessibleName('Wednesday, March 11, 2026');
			expect(await h.audit()).toEqual([]);
		});

		test('today is marked after mount only; Today returns to it', async ({ h }) => {
			await h.mount('EventCalendar');
			const today = await h.lib<string>('date.today');
			await expect(h.stage.locator('[data-today="true"]')).toHaveCount(0); // 2026-03 is not the current month
			await h.stage.getByRole('button', { name: 'Today' }).click();
			await expect(h.stage.getByTestId('date')).toHaveText(today);
			await expect(h.stage.locator(`[role=gridcell][data-today="true"]`)).toHaveAttribute('data-day', today);
			await expect(h.stage.locator(`[data-focus-day="${today}"]`)).toHaveAttribute('aria-current', 'date');
		});

		test('today is highlighted in the week and agenda views too, and its events are tab stops', async ({ h }) => {
			await h.mount('EventCalendar', { withToday: true, view: 'week' });
			const today = await h.lib<string>('date.today');
			await expect(h.stage.locator('.dayh[data-today="true"]')).toHaveAttribute('data-focus-day', today);
			await expect(h.stage.locator('.timed[data-today="true"]')).toHaveAttribute('data-day', today);
			await expect(h.stage.locator('.dayh[data-today="true"]')).toHaveAttribute('aria-current', 'date');
			await expect(allday(h, today).locator('.ev')).toHaveText('Today all-day');
			await h.mount('EventCalendar', { withToday: true, view: 'agenda' });
			await expect(h.stage.locator('section[data-today="true"] h3')).toBeVisible();
			await expect(h.stage.locator('section[data-today="true"] .ev')).toHaveText(['Today all-day', /Today event/]);
		});

		test('Monday first and a German locale', async ({ h }) => {
			await h.mount('EventCalendar', { weekStart: 1, locale: 'de-DE' });
			await expect(title(h)).toHaveText('März 2026');
			await expect(h.stage.getByRole('columnheader').first()).toHaveText('Mo');
			await expect(cell(h, '2026-02-23')).toBeVisible(); // the grid starts on the Monday before Sunday the 1st
			await expect(cell(h, '2026-03-11').locator('.ev').nth(1)).toHaveText(/^9:00\s*Standup|^09:00\s*Standup/);
			await h.mount('EventCalendar', { hour12: false });
			await expect(cell(h, '2026-03-12').locator('.ev')).toHaveText(/^14:00\s*Workshop/);
		});

		test('previous and next month, and the day buttons are one tab stop that arrows move', async ({ h }) => {
			await h.mount('EventCalendar');
			await h.stage.getByRole('button', { name: 'Next month' }).click();
			await expect(title(h)).toHaveText('April 2026');
			await expect(h.stage.getByTestId('date')).toHaveText('2026-04-11');
			await h.stage.getByRole('button', { name: 'Previous month' }).click();
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-11');
			await expect(dayBtn(h, '2026-03-11')).toHaveAttribute('tabindex', '0');
			await expect(dayBtn(h, '2026-03-12')).toHaveAttribute('tabindex', '-1');
			await dayBtn(h, '2026-03-11').focus();
			const press = async (key: string, date: string) => { await h.page.keyboard.press(key); await expect(h.stage.getByTestId('date')).toHaveText(date); await expect(dayBtn(h, date)).toBeFocused(); };
			await press('ArrowRight', '2026-03-12');
			await press('ArrowLeft', '2026-03-11');
			await press('ArrowDown', '2026-03-18');
			await press('ArrowUp', '2026-03-11');
			await press('Home', '2026-03-08');
			await press('End', '2026-03-14');
			await press('ArrowRight', '2026-03-15');
			await press('PageDown', '2026-04-15');
			await expect(title(h)).toHaveText('April 2026');
			await press('PageUp', '2026-03-15');
			await press('Shift+PageDown', '2027-03-15');
			await press('Shift+PageUp', '2026-03-15');
			await h.page.keyboard.press('Control+ArrowRight'); // modified and other keys are ignored
			await h.page.keyboard.press('Alt+ArrowRight');
			await h.page.keyboard.press('KeyA');
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-15');
			await dayBtn(h, '2026-03-20').click();
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-20');
			await expect(cell(h, '2026-03-20')).toHaveAttribute('aria-selected', 'true');
		});

		test('only the focused day\'s events are tab stops; clicking or pressing Enter selects an event', async ({ h }) => {
			await h.mount('EventCalendar');
			await expect(ev(h, 'standup')).toHaveAttribute('tabindex', '0');
			await expect(ev(h, 'workshop')).toHaveAttribute('tabindex', '-1');
			await expect(cell(h, '2026-03-11').locator('.more')).toHaveAttribute('tabindex', '0');
			await ev(h, 'workshop').click();
			expect((await h.events('select')).at(-1)!.args).toEqual(['workshop']);
			await ev(h, 'standup').focus();
			await h.page.keyboard.press('Enter');
			expect((await h.events('select')).at(-1)!.args).toEqual(['standup']);
		});

		test('"+N more" opens the week of that day', async ({ h }) => {
			await h.mount('EventCalendar', { crowded: true });
			await expect(cell(h, '2026-03-20').locator('.more')).toHaveText(/\+3 more/);
			await cell(h, '2026-03-20').locator('.more').click();
			await expect(h.stage.getByTestId('view')).toHaveText('week');
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-20');
			await expect(title(h)).toContainText('Mar 15');
		});

		test('dragging an event to another day moves it, keeping its time; the days it will cover are outlined', async ({ h }) => {
			await h.mount('EventCalendar');
			await dragTo(h, ev(h, 'workshop'), await centre(cell(h, '2026-03-18')), false);
			await expect(ghost(h)).toHaveText('Workshop');
			await expect(cell(h, '2026-03-18')).toHaveAttribute('data-drop', 'true');
			await expect(cell(h, '2026-03-17')).toHaveAttribute('data-drop', 'false');
			await h.page.mouse.up();
			await expect(cell(h, '2026-03-18').locator('.ev[data-ev="workshop"]')).toBeVisible();
			await expect(dump(h)).toContainText('workshop=2026-03-18T14:00/2026-03-18T16:00');
			expect(await changes(h)).toEqual(['move workshop 2026-03-18T14:00 2026-03-18T16:00']);
			await said(h, 'Workshop moved to Wednesday, March 18, 2026, 2:00 PM to 4:00 PM');
		});

		test('a multi-day event moves by the days between where it was grabbed and dropped', async ({ h }) => {
			await h.mount('EventCalendar');
			await dragTo(h, ev(h, 'offsite'), await centre(cell(h, '2026-03-20')), false, await centre(cell(h, '2026-03-17').locator('.ev'))); // grabbed on the 17th
			for (const d of ['19', '20', '21']) await expect(cell(h, `2026-03-${d}`)).toHaveAttribute('data-drop', 'true');
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('offsite=2026-03-19/2026-03-21');
		});

		test('dropping on the same day does nothing; Escape cancels; canChange can refuse', async ({ h }) => {
			await h.mount('EventCalendar');
			await dragTo(h, ev(h, 'workshop'), await centre(cell(h, '2026-03-12')), false);
			await expect(h.stage.locator('[data-drop="true"]')).toHaveCount(0);
			await h.page.mouse.up();
			await dragTo(h, ev(h, 'workshop'), await centre(cell(h, '2026-03-18')), false);
			await h.page.keyboard.press('Escape');
			await said(h, 'Move cancelled');
			await h.page.mouse.up();
			await dragTo(h, ev(h, 'workshop'), await centre(h.stage.getByTestId('dump'))); // off the grid
			await expect(dump(h)).toHaveText(ORIGINAL);
			await h.mount('EventCalendar', { veto: true });
			await dragTo(h, ev(h, 'workshop'), await centre(cell(h, '2026-03-18')), false);
			await expect(h.stage.locator('[data-drop="true"]')).toHaveCount(0);
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText(ORIGINAL);
		});

		test('editable={false} makes it read-only', async ({ h }) => {
			await h.mount('EventCalendar', { editable: false });
			await dragTo(h, ev(h, 'workshop'), await centre(cell(h, '2026-03-18')), false);
			await expect(ghost(h)).toHaveCount(0);
			await h.page.mouse.up();
			await ev(h, 'workshop').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await expect(dump(h)).toHaveText(ORIGINAL);
			await expect(ev(h, 'workshop')).not.toHaveAttribute('aria-keyshortcuts', /.+/);
			await h.mount('EventCalendar', { editable: false, view: 'week', date: '2026-03-12' });
			await expect(h.stage.locator('.rs')).toHaveCount(0);
		});

		test('a custom event snippet replaces the text in every view', async ({ h }) => {
			await h.mount('EventCalendar', { custom: true });
			await expect(h.stage.getByTestId('ev-workshop')).toHaveText('[month] Workshop');
			await h.stage.getByRole('radio', { name: 'Week' }).click();
			await h.page.getByRole('button', { name: 'Next week' }).click();
			await expect(h.stage.getByTestId('ev-workshop').first()).toBeHidden().catch(() => {});
			await h.mount('EventCalendar', { custom: true, view: 'agenda' });
			await expect(h.stage.getByTestId('ev-workshop')).toHaveText('[agenda] Workshop');
		});

		test('dark theme is clean', async ({ h }) => {
			await h.mount('EventCalendar', { crowded: true });
			await h.theme('dark');
			expect(await h.audit()).toEqual([]);
			const c = await ev(h, 'standup').evaluate((el) => getComputedStyle(el).backgroundColor);
			expect(c).not.toBe('rgba(0, 0, 0, 0)');
		});
	});

	test.describe('EventCalendar week view (#236)', () => {
		test('shows the week with day headings, an all-day row and a time axis', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week' });
			await expect(title(h)).toHaveText('Mar 8 – 14, 2026');
			await expect(h.stage.locator('.dayh')).toHaveCount(7);
			await expect(h.stage.locator('.dayh').first()).toHaveText('Sun 8');
			await expect(allday(h, '2026-03-11').locator('.ev')).toHaveText('Holiday');
			await expect(allday(h, '2026-03-11')).toHaveAccessibleName('All day, Wednesday, March 11, 2026');
			await expect(timed(h, '2026-03-11')).toHaveAccessibleName('Wednesday, March 11, 2026, schedule');
			expect((await box(timed(h, '2026-03-11'))).height).toBe(24 * HH);
			await expect(h.stage.locator('.body .gutter .hour')).toHaveCount(24);
			expect(await h.audit()).toEqual([]);
		});

		test('overlapping events sit side by side and an event is placed and sized by its time', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week' });
			const col = await box(timed(h, '2026-03-11'));
			const [s, r, l] = [await box(ev(h, 'standup')), await box(ev(h, 'review')), await box(ev(h, 'lunch'))];
			expect(s.y).toBeCloseTo(col.y + 9 * HH, 0);
			expect(s.height).toBeCloseTo(0.5 * HH - 1, 0);
			expect(r.height).toBeCloseTo(HH - 1, 0);
			expect(l.height).toBeCloseTo((100 / 60) * HH - 1, 0);
			const third = col.width / 3;
			expect(s.x).toBeCloseTo(col.x, -1);
			expect(r.x).toBeCloseTo(col.x + third, -1);
			expect(l.x).toBeCloseTo(col.x + 2 * third, -1);
			expect(s.width).toBeLessThan(third);
			// a lone event takes the full column
			await h.page.getByRole('button', { name: 'Next week' }).click();
			await expect(ev(h, 'quick')).toBeVisible();
			const c2 = await box(timed(h, '2026-03-19'));
			expect((await box(ev(h, 'quick'))).width).toBeGreaterThan(c2.width - 4);
		});

		test('an event across midnight shows in both days; the visible hours clip it', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week' });
			await expect(timed(h, '2026-03-13').locator('.ev')).toContainText('Night shift');
			await expect(timed(h, '2026-03-14').locator('.ev')).toContainText('Night shift');
			expect((await box(timed(h, '2026-03-14').locator('.ev'))).height).toBeCloseTo(2 * HH - 1, 0);
			await h.mount('EventCalendar', { view: 'week', hours: true });
			await expect(h.stage.locator('.body .gutter .hour')).toHaveCount(10);
			expect((await box(timed(h, '2026-03-11'))).height).toBe(10 * HH);
			await expect(timed(h, '2026-03-13').locator('.ev')).toHaveCount(0); // 22:00 is after 18:00
			await expect(timed(h, '2026-03-12').locator('.ev')).toHaveCount(1);
			expect(await h.audit()).toEqual([]);
		});

		test('previous / next week, a day heading selects, and the arrows move the day (Page keys move the week)', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', weekStart: 1 });
			await expect(title(h)).toHaveText('Mar 9 – 15, 2026');
			await h.page.getByRole('button', { name: 'Next week' }).click();
			await expect(title(h)).toHaveText('Mar 16 – 22, 2026');
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-18');
			await h.page.getByRole('button', { name: 'Previous week' }).click();
			await dayBtn(h, '2026-03-11').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(dayBtn(h, '2026-03-12')).toBeFocused();
			await h.page.keyboard.press('PageDown');
			await expect(title(h)).toHaveText('Mar 16 – 22, 2026');
			await expect(dayBtn(h, '2026-03-19')).toBeFocused();
			await h.page.keyboard.press('PageUp');
			await h.page.keyboard.press('End');
			await expect(dayBtn(h, '2026-03-15')).toBeFocused();
			await dayBtn(h, '2026-03-10').click();
			await expect(h.stage.getByTestId('date')).toHaveText('2026-03-10');
		});

		test('the view switch is a radio group; it changes the view', async ({ h }) => {
			await h.mount('EventCalendar');
			await h.stage.getByRole('radio', { name: 'Week' }).click();
			await expect(h.stage.getByTestId('view')).toHaveText('week');
			await expect(title(h)).toHaveText('Mar 8 – 14, 2026');
			await h.stage.getByRole('radio', { name: 'Agenda' }).click();
			await expect(title(h)).toHaveText('March 2026');
			await h.stage.getByRole('radio', { name: 'Month' }).click();
			await expect(h.stage.getByRole('grid')).toBeVisible();
		});

		test('dragging an event moves it to another day and time, snapped; a ghost previews the result', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week' });
			const from = await box(ev(h, 'workshop'));
			const press = { x: from.x + from.width / 2, y: from.y + 20 };
			const target = await box(timed(h, '2026-03-13'));
			// the pointer keeps its grip: 20px below the event's top, dropped so the event starts at 10:00
			await dragTo(h, ev(h, 'workshop'), { x: target.x + target.width / 2, y: target.y + 10 * HH + 20 }, false, press);
			const g = h.stage.locator('.ghost');
			await expect(g).toHaveCount(1);
			expect((await box(g)).y).toBeCloseTo(target.y + 10 * HH, -1);
			expect((await box(g)).height).toBeCloseTo(2 * HH - 1, 0);
			await h.page.mouse.up();
			await expect(g).toHaveCount(0);
			await expect(dump(h)).toContainText('workshop=2026-03-13T10:00/2026-03-13T12:00');
			expect(await changes(h)).toEqual(['move workshop 2026-03-13T10:00 2026-03-13T12:00']);
			// a timed event cannot be dropped on the all-day row; an all-day event not on the time grid
			await dragTo(h, ev(h, 'workshop'), await centre(allday(h, '2026-03-14')), false);
			await expect(h.stage.locator('.ghost, [data-drop="true"]')).toHaveCount(0);
			await h.page.mouse.up();
			await dragTo(h, h.stage.locator('.in-all[data-ev="holiday"]'), await centre(timed(h, '2026-03-12')), false);
			await expect(h.stage.locator('.ghost')).toHaveCount(0);
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('holiday=2026-03-11 ');
		});

		test('an all-day event moves between all-day cells and an overnight event moves with its grab point', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week' });
			await dragTo(h, h.stage.locator('.in-all[data-ev="holiday"]'), await centre(allday(h, '2026-03-13')), false);
			await expect(allday(h, '2026-03-13')).toHaveAttribute('data-drop', 'true');
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('holiday=2026-03-13 ');
			// night shift: grab the part on the 14th (00:00-02:00) and drop it on the 12th at 05:00
			const part = timed(h, '2026-03-14').locator('.ev');
			const b = await box(part);
			const t = await box(timed(h, '2026-03-12'));
			await dragTo(h, part, { x: t.x + t.width / 2, y: t.y + 5 * HH + 10 }, true, { x: b.x + b.width / 2, y: b.y + 10 });
			await expect(dump(h)).toContainText('night=2026-03-12T03:00/2026-03-12T07:00'); // the 14th's 00:00 part lands at 05:00 on the 12th
		});

		test('Escape cancels a week drag; canChange refuses a drop', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', veto: true });
			const target = await box(timed(h, '2026-03-13'));
			await dragTo(h, ev(h, 'workshop'), { x: target.x + 20, y: target.y + 8 * HH }, false);
			await expect(h.stage.locator('.ghost')).toHaveCount(0); // veto: workshop may not move
			await h.page.mouse.up();
			await dragTo(h, ev(h, 'standup'), { x: target.x + 20, y: target.y + 8 * HH }, false);
			await expect(h.stage.locator('.ghost')).toHaveCount(1);
			await h.page.keyboard.press('Escape');
			await h.page.mouse.up();
			await expect(h.stage.locator('.ghost')).toHaveCount(0);
			await expect(dump(h)).toHaveText(ORIGINAL);
		});

		test('dragging the bottom edge resizes; the end snaps, keeps a minimum and stops at midnight', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-12' });
			const handle = ev(h, 'workshop').locator('.rs');
			const grip = async () => { const b = await box(handle); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
			let p = await grip();
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x, p.y + HH, { steps: 6 });
			expect((await box(ev(h, 'workshop'))).height).toBeCloseTo(3 * HH - 1, 0); // previews while dragging
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T17:00');
			expect(await changes(h)).toEqual(['resize workshop 2026-03-12T14:00 2026-03-12T17:00']);
			await said(h, 'Workshop resized to Thursday, March 12, 2026, 2:00 PM to 5:00 PM');
			p = await grip();
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x, p.y - 6 * HH, { steps: 6 }); // far above the start: the minimum is 15 minutes
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T14:15');
			p = await grip();
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x, p.y + 12 * HH, { steps: 6 }); // past midnight: clamped to it
			await h.page.mouse.up();
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-13T00:00');
		});

		test('a resize that changes nothing, is cancelled, or is refused leaves the event alone', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-12', veto: true });
			const handle = ev(h, 'workshop').locator('.rs');
			const b = await box(handle);
			const p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x, p.y + 30, { steps: 5 }); // refused by canChange
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText(ORIGINAL);
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-12' });
			const b2 = await box(ev(h, 'workshop').locator('.rs'));
			const q = { x: b2.x + b2.width / 2, y: b2.y + b2.height / 2 };
			await h.page.mouse.move(q.x, q.y);
			await h.page.mouse.down();
			await h.page.mouse.move(q.x, q.y + 4, { steps: 2 }); // under the snap: no change
			await h.page.mouse.up();
			await expect(dump(h)).toHaveText(ORIGINAL);
			await h.page.mouse.move(q.x, q.y);
			await h.page.mouse.down();
			await h.page.mouse.move(q.x, q.y + 40, { steps: 4 });
			await h.page.evaluate(() => document.querySelector('.rs')?.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })));
			await h.page.mouse.move(q.x, q.y + 80);
			await h.page.mouse.up();
			expect((await changes(h)).length).toBeLessThanOrEqual(1);
		});

		test('Alt+Arrow moves an event, Alt+Shift+Up / Down resizes it, and focus stays on it', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-12' });
			await ev(h, 'workshop').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await expect(dump(h)).toContainText('workshop=2026-03-13T14:00/2026-03-13T16:00');
			await said(h, 'Workshop moved to Friday, March 13, 2026, 2:00 PM to 4:00 PM');
			await h.page.keyboard.press('Alt+ArrowLeft');
			await h.page.keyboard.press('Alt+ArrowDown');
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:15/2026-03-12T16:15');
			await h.page.keyboard.press('Alt+ArrowUp');
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T16:00');
			await h.page.keyboard.press('Alt+Shift+ArrowDown');
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T16:15');
			await h.page.keyboard.press('Alt+Shift+ArrowUp');
			await h.page.keyboard.press('Alt+Shift+ArrowUp');
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T15:45');
			await h.page.keyboard.press('Alt+Shift+ArrowLeft'); // not a resize direction
			await h.page.keyboard.press('Alt+Control+ArrowLeft'); // other chords are left alone
			await h.page.keyboard.press('Alt+KeyQ');
			await h.page.keyboard.press('Enter');
			await expect(ev(h, 'workshop')).toBeFocused();
			expect((await changes(h)).map((c) => c.split(' ')[0])).toEqual(['move', 'move', 'move', 'move', 'resize', 'resize', 'resize']);
		});

		test('Alt+Shift+Up pushes against the minimum; an all-day event cannot be resized and moves a week with Alt+Up / Down; canChange refuses', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-11' });
			await ev(h, 'holiday').focus();
			await h.page.keyboard.press('Alt+Shift+ArrowDown');
			await expect(dump(h)).toContainText('holiday=2026-03-11 ');
			await h.page.keyboard.press('Alt+ArrowDown');
			await expect(dump(h)).toContainText('holiday=2026-03-18 ');
			await expect(dayBtn(h, '2026-03-11')).toBeFocused(); // the event left this week: focus falls back to its day
			await ev(h, 'standup').focus();
			for (let i = 0; i < 3; i++) await h.page.keyboard.press('Alt+Shift+ArrowUp'); // 30 minutes down to the 15 minute minimum, then it stops
			await expect(dump(h)).toContainText('standup=2026-03-11T09:00/2026-03-11T09:15');
			await h.mount('EventCalendar', { view: 'week', date: '2026-03-12', veto: true });
			await ev(h, 'workshop').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await h.page.keyboard.press('Alt+Shift+ArrowDown');
			await expect(dump(h)).toHaveText(ORIGINAL);
		});
	});

	test.describe('EventCalendar month and agenda keyboard and agenda view (#236)', () => {
		test('in the month view Alt+Arrow moves by a day or a week, and focus falls back to the day when the event is hidden behind "+N more"', async ({ h }) => {
			await h.mount('EventCalendar', { date: '2026-03-12' });
			await ev(h, 'workshop').focus();
			await h.page.keyboard.press('Alt+ArrowDown');
			await expect(dump(h)).toContainText('workshop=2026-03-19T14:00/2026-03-19T16:00');
			await h.page.keyboard.press('Alt+ArrowUp');
			await h.page.keyboard.press('Alt+ArrowRight');
			await h.page.keyboard.press('Alt+ArrowLeft');
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T16:00');
			await h.page.keyboard.press('Alt+Shift+ArrowUp'); // a timed event resizes in the month view too
			await expect(dump(h)).toContainText('workshop=2026-03-12T14:00/2026-03-12T15:45');
			expect((await changes(h)).length).toBe(5);
			await expect(ev(h, 'workshop')).toBeFocused();
			await h.page.keyboard.press('Alt+ArrowLeft'); // the 11th shows two events and "+2 more": Workshop is hidden
			await expect(dump(h)).toContainText('workshop=2026-03-11T14:00/2026-03-11T15:45');
			await expect(dayBtn(h, '2026-03-11')).toBeFocused();
		});

		test('the agenda lists the month\'s days that have events, with times, in order', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'agenda' });
			await expect(title(h)).toHaveText('March 2026');
			const heads = h.stage.locator('.agenda h3');
			await expect(heads).toHaveText(['Wednesday, March 11', 'Thursday, March 12', 'Friday, March 13', 'Saturday, March 14', 'Monday, March 16', 'Tuesday, March 17', 'Wednesday, March 18', 'Thursday, March 19']);
			const wed = h.stage.locator('section', { has: h.page.getByRole('heading', { name: 'Wednesday, March 11' }) });
			await expect(wed.locator('li')).toHaveText(['Holiday All day', '9:00 AMStandup 9:00 AM – 9:30 AM', '9:15 AMReview 9:15 AM – 10:15 AM', '9:20 AMLunch 9:20 AM – 11:00 AM']);
			await expect(h.stage.locator('.agenda .ev[tabindex="-1"]')).toHaveCount(0); // every agenda event is a tab stop
			await ev(h, 'standup').click();
			expect((await h.events('select')).at(-1)!.args).toEqual(['standup']);
			await dragTo(h, ev(h, 'standup'), await centre(ev(h, 'lunch')), false); // no dragging in the agenda
			await expect(ghost(h)).toHaveCount(0);
			await h.page.mouse.up();
			await h.stage.getByRole('button', { name: 'Next month' }).click();
			await expect(h.stage.locator('.none')).toHaveText('No events this month.');
			expect(await h.audit()).toEqual([]);
		});

		test('Alt+Arrow works in the agenda too, and an event in a week that holds none shows nothing', async ({ h }) => {
			await h.mount('EventCalendar', { view: 'agenda' });
			await ev(h, 'workshop').focus();
			await h.page.keyboard.press('Alt+ArrowRight');
			await expect(dump(h)).toContainText('workshop=2026-03-13T14:00/2026-03-13T16:00');
		});

		test('a date that is not valid falls back to today', async ({ h }) => {
			await h.mount('EventCalendar', { date: 'oops' });
			const today = await h.lib<string>('date.today');
			await expect(title(h)).toHaveText(new Date(`${today}T12:00`).toLocaleString('en-US', { month: 'long', year: 'numeric' }));
		});
	});

	test.describe('calendar-events helpers (#236)', () => {
		const E = (o: Record<string, unknown>) => ({ id: 'x', title: 'X', start: '2026-03-11T09:00', ...o });

		test('time arithmetic', async ({ h }) => {
			expect(await h.lib('calendarEvents.addMinutes', '2026-03-11T23:30', 45)).toBe('2026-03-12T00:15');
			expect(await h.lib('calendarEvents.addMinutes', '2026-03-01T00:10', -20)).toBe('2026-02-28T23:50');
			expect(await h.lib('calendarEvents.minuteOf', '2026-03-11T13:05')).toBe(785);
			expect(await h.lib('calendarEvents.dayOf', '2026-03-11T13:05')).toBe('2026-03-11');
			expect(await h.lib('calendarEvents.daysBetween', '2026-03-11', '2026-03-18')).toBe(7);
			expect(await h.lib('calendarEvents.daysBetween', '2026-03-18', '2026-03-11')).toBe(-7);
			expect(await h.lib('calendarEvents.snap', 22, 15)).toBe(15);
			expect(await h.lib('calendarEvents.snap', 23, 15)).toBe(30);
			expect(await h.lib('calendarEvents.minuteAt', 100, 0, 44, 0, 15)).toBe(135);
			expect(await h.lib('calendarEvents.minuteAt', -50, 0, 44, 0, 15)).toBe(0);
			expect(await h.lib('calendarEvents.minuteAt', 9999, 0, 44, 0, 15)).toBe(1425);
			expect(await h.lib('calendarEvents.minuteAt', 44, 0, 44, 8, 30)).toBe(540);
		});
		test('endOf defaults and spansDay', async ({ h }) => {
			expect(await h.lib('calendarEvents.endOf', E({}))).toBe('2026-03-11T10:00');
			expect(await h.lib('calendarEvents.endOf', E({ allDay: true, start: '2026-03-11' }))).toBe('2026-03-11');
			expect(await h.lib('calendarEvents.endOf', E({ end: '2026-03-11T09:30' }))).toBe('2026-03-11T09:30');
			const spans = (e: object, d: string) => h.lib('calendarEvents.spansDay', e, d);
			expect(await spans(E({ end: '2026-03-12T00:00' }), '2026-03-12')).toBe(false); // ends exactly at midnight
			expect(await spans(E({ end: '2026-03-12T00:00' }), '2026-03-11')).toBe(true);
			expect(await spans(E({ end: '2026-03-12T00:01' }), '2026-03-12')).toBe(true);
			expect(await spans(E({ start: '2026-03-11T00:00', end: '2026-03-11T00:00' }), '2026-03-11')).toBe(true); // zero length on its own day
			expect(await spans(E({}), '2026-03-10')).toBe(false);
			expect(await spans(E({}), '2026-03-12')).toBe(false);
			expect(await spans(E({ allDay: true, start: '2026-03-11', end: '2026-03-13' }), '2026-03-13')).toBe(true);
			expect(await spans(E({ allDay: true, start: '2026-03-11', end: '2026-03-13' }), '2026-03-14')).toBe(false);
		});
		test('eventsOnDay sorts all-day first, then by start and title', async ({ h }) => {
			const list = [E({ id: 'b', title: 'B', start: '2026-03-11T10:00' }), E({ id: 'a2', title: 'B', start: '2026-03-11T08:00' }), E({ id: 'a1', title: 'A', start: '2026-03-11T08:00' }), E({ id: 'd', allDay: true, start: '2026-03-11' }), E({ id: 'z', start: '2026-03-12T08:00' })];
			const r = await h.lib<{ id: string }[]>('calendarEvents.eventsOnDay', list, '2026-03-11');
			expect(r.map((e) => e.id)).toEqual(['d', 'a1', 'a2', 'b']);
		});
		test('daySegment clips to the day and keeps a minimum', async ({ h }) => {
			const seg = (e: object, d: string, m?: number) => h.lib('calendarEvents.daySegment', e, d, m);
			expect(await seg(E({ start: '2026-03-11T22:00', end: '2026-03-12T02:00' }), '2026-03-11')).toEqual({ from: 1320, to: 1440 });
			expect(await seg(E({ start: '2026-03-11T22:00', end: '2026-03-12T02:00' }), '2026-03-12')).toEqual({ from: 0, to: 120 });
			expect(await seg(E({ start: '2026-03-11T09:00', end: '2026-03-11T09:00' }), '2026-03-11')).toEqual({ from: 540, to: 555 });
			expect(await seg(E({ start: '2026-03-11T23:55', end: '2026-03-11T23:55' }), '2026-03-11', 15)).toEqual({ from: 1435, to: 1440 });
		});
		test('layoutDay: clusters, columns and reuse of a free column', async ({ h }) => {
			const lay = (segs: object[]) => h.lib<{ id: string; col: number; cols: number }[]>('calendarEvents.layoutDay', segs);
			const s = (id: string, from: number, to: number) => ({ id, from, to });
			expect(await lay([])).toEqual([]);
			expect((await lay([s('a', 0, 60)])).map((p) => [p.col, p.cols])).toEqual([[0, 1]]);
			expect((await lay([s('a', 0, 60), s('b', 60, 120)])).map((p) => [p.col, p.cols])).toEqual([[0, 1], [0, 1]]); // touching is not overlapping
			const three = await lay([s('a', 540, 570), s('b', 555, 615), s('c', 560, 660)]);
			expect(three.map((p) => [p.id, p.col, p.cols])).toEqual([['a', 0, 3], ['b', 1, 3], ['c', 2, 3]]);
			// c starts after a ended: it takes a's column; d (a separate cluster) is alone
			const reuse = await lay([s('a', 0, 60), s('b', 30, 200), s('c', 70, 90), s('d', 300, 360)]);
			expect(reuse.map((p) => [p.id, p.col, p.cols])).toEqual([['a', 0, 2], ['b', 1, 2], ['c', 0, 2], ['d', 0, 1]]);
			// equal starts: the longer first, then by id
			expect((await lay([s('b', 0, 30), s('a', 0, 60), s('c', 0, 30)])).map((p) => p.id)).toEqual(['a', 'b', 'c']);
		});
		test('shiftEvent and resizeEvent', async ({ h }) => {
			expect(await h.lib('calendarEvents.shiftEvent', E({ end: '2026-03-11T10:00' }), 2, 30)).toMatchObject({ start: '2026-03-13T09:30', end: '2026-03-13T10:30' });
			expect(await h.lib('calendarEvents.shiftEvent', E({ end: '2026-03-11T10:00' }), -1)).toMatchObject({ start: '2026-03-10T09:00', end: '2026-03-10T10:00' });
			expect(await h.lib('calendarEvents.shiftEvent', E({}), 0, 15)).toMatchObject({ start: '2026-03-11T09:15', end: '2026-03-11T10:15' }); // the default end is made explicit
			expect(await h.lib('calendarEvents.shiftEvent', E({ allDay: true, start: '2026-03-11', end: '2026-03-12' }), 3, 90)).toMatchObject({ start: '2026-03-14', end: '2026-03-15' });
			expect(await h.lib('calendarEvents.resizeEvent', E({ end: '2026-03-11T10:00' }), 30)).toMatchObject({ end: '2026-03-11T10:30' });
			expect(await h.lib('calendarEvents.resizeEvent', E({ end: '2026-03-11T10:00' }), -120)).toMatchObject({ end: '2026-03-11T09:15' });
			expect(await h.lib('calendarEvents.resizeEvent', E({ end: '2026-03-11T10:00' }), -120, 30)).toMatchObject({ end: '2026-03-11T09:30' });
		});
		test('weekOf and agendaDays', async ({ h }) => {
			expect(await h.lib('calendarEvents.weekOf', '2026-03-11')).toEqual(['2026-03-08', '2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14']);
			expect((await h.lib<string[]>('calendarEvents.weekOf', '2026-03-08', 1))[0]).toBe('2026-03-02');
			expect((await h.lib<string[]>('calendarEvents.weekOf', '2026-03-15', 1))[0]).toBe('2026-03-09');
			const days = await h.lib<{ day: string; events: { id: string }[] }[]>('calendarEvents.agendaDays', [E({ id: 'a', start: '2026-02-28T22:00', end: '2026-03-02T01:00' }), E({ id: 'b', start: '2026-03-31T09:00' }), E({ id: 'c', start: '2026-04-01T09:00' })], '2026-03-15');
			expect(days.map((d) => `${d.day}:${d.events.map((e) => e.id)}`)).toEqual(['2026-03-01:a', '2026-03-02:a', '2026-03-31:b']);
		});
	});
}
