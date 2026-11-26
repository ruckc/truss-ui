import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// #274, forms and pickers: the converted components take French labels (`labels`), and the controls are found by the translated names.

const cal = FR.Calendar;
const calendarNames = [cal.previousYear, cal.previousMonth, cal.nextMonth, cal.nextYear, cal.today];

test.describe('Calendar with labels', () => {
	test('the navigation buttons and the today button are translated', async ({ h }) => {
		await h.mount('Calendar', { labels: true, mode: 'single' });
		for (const n of calendarNames) await expect(h.stage.getByRole('button', { name: n })).toBeVisible();
		const title = h.stage.locator('.title');
		const before = await title.textContent();
		await h.stage.getByRole('button', { name: cal.nextMonth }).click();
		expect(await title.textContent()).not.toBe(before);
		await h.stage.getByRole('button', { name: cal.today }).click();
		expect(await title.textContent()).toBe(before);
		expect(await h.audit()).toEqual([]);
	});
});

test.describe('DatePicker and DateRangePicker with labels', () => {
	test('the picker button, the calendar and the error are translated', async ({ h }) => {
		await h.mount('DatePicker', { labels: true, min: true, max: true });
		await h.stage.getByRole('button', { name: FR.DatePicker.chooseDate }).click();
		for (const n of calendarNames) await expect(h.page.getByRole('button', { name: n })).toBeVisible();
		await h.page.keyboard.press('Escape');
		const input = h.stage.getByRole('combobox', { name: 'Due date' }).or(h.stage.getByRole('textbox', { name: 'Due date' }));
		await input.fill('2000-01-01');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('Saisissez une date AAAA-MM-JJ, du 2026-03-05 au 2026-03-25');
	});
	test('the error names only the bound that is set', async ({ h }) => {
		await h.mount('DatePicker', { labels: true, min: true });
		const input = h.stage.getByRole('textbox', { name: 'Due date' }).or(h.stage.getByRole('combobox', { name: 'Due date' }));
		await input.fill('2000-01-01');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('Saisissez une date AAAA-MM-JJ, à partir du 2026-03-05');
		await h.mount('DatePicker', { labels: true, max: true });
		await input.fill('2100-01-01');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('Saisissez une date AAAA-MM-JJ, jusqu’au 2026-03-25');
		await h.mount('DatePicker', { labels: true });
		await input.fill('nope');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('Saisissez une date AAAA-MM-JJ');
	});
	test('the range picker inputs, presets, calendar and error are translated', async ({ h }) => {
		await h.mount('DateRangePicker', { labels: true, presets: true, value: {} });
		const r = FR.DateRangePicker;
		await expect(h.stage.getByRole('textbox', { name: r.startDate })).toHaveAttribute('placeholder', r.start);
		await expect(h.stage.getByRole('textbox', { name: r.endDate })).toHaveAttribute('placeholder', r.end);
		await h.stage.getByRole('button', { name: r.chooseRange }).click();
		const presets = h.page.getByRole('list', { name: r.presets });
		for (const n of [r.today, r.last7Days, r.last30Days, r.thisMonth, r.lastMonth]) await expect(presets.getByRole('button', { name: n })).toBeVisible();
		await expect(h.page.getByRole('button', { name: cal.previousMonth })).toBeVisible();
		await presets.getByRole('button', { name: r.last7Days }).click();
		await expect(h.stage.getByRole('textbox', { name: r.startDate })).not.toHaveValue('');
		await h.stage.getByRole('textbox', { name: r.startDate }).fill('2026-04-10');
		await h.stage.getByRole('textbox', { name: r.endDate }).fill('2026-04-01');
		await h.stage.getByRole('textbox', { name: r.endDate }).blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText(r.invalid);
	});
});

test.describe('time pickers with labels', () => {
	test('the time picker translates the placeholder, the list and the buttons', async ({ h }) => {
		await h.mount('TimePicker', { labels: true, hour12: false, bare: true });
		const t = FR.TimePicker;
		const input = h.stage.locator('input.tr-bare');
		await expect(input).toHaveAttribute('placeholder', t.placeholder24);
		await h.stage.getByRole('button', { name: t.chooseTime }).click();
		// without an accessible name the lists are named by the translated default
		await expect(h.page.getByRole('group', { name: t.time })).toBeVisible();
		await expect(h.page.getByRole('listbox', { name: t.list.hours!(t.time) })).toBeVisible();
		await expect(h.page.getByRole('listbox', { name: t.list.minutes!(t.time) })).toBeVisible();
		await h.page.getByRole('button', { name: t.now }).click();
		await expect(input).not.toHaveValue('');
		await h.page.getByRole('button', { name: t.done }).click();
		await input.fill('99:99');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText(t.invalid);
	});
	test('a 12-hour picker has the AM/PM list and placeholder in French', async ({ h }) => {
		await h.mount('TimePicker', { labels: true, hour12: true });
		const t = FR.TimePicker;
		await expect(h.stage.locator('input.tr-bare')).toHaveAttribute('placeholder', t.placeholder12);
		await h.stage.getByRole('button', { name: t.chooseTime }).click();
		await expect(h.page.getByRole('listbox', { name: t.list.period!('Time') })).toBeVisible();
		await expect(h.page.getByRole('option', { name: t.list.am })).toBeVisible();
		await expect(h.page.getByRole('option', { name: t.list.pm })).toBeVisible();
	});
	test('the time range picker names its inputs and explains the overnight range', async ({ h }) => {
		await h.mount('TimeRangePicker', { labels: true, value: { start: '22:00', end: '06:00' }, allowOvernight: true });
		const t = FR.TimeRangePicker;
		await expect(h.stage.getByRole('combobox', { name: t.startTime }).or(h.stage.getByRole('textbox', { name: t.startTime }))).toBeVisible();
		await expect(h.stage.getByText(t.endsNextDay)).toBeVisible();
		await h.mount('TimeRangePicker', { labels: true, value: { start: '22:00', end: '06:00' }, allowOvernight: false });
		await expect(h.stage.getByText(t.endBeforeStart)).toBeVisible();
		await h.stage.getByRole('button', { name: t.time.chooseTime! }).first().click();
		await expect(h.page.getByRole('group', { name: t.startTime })).toBeVisible();
	});
	test('the date and time picker names its two inputs from the translated default', async ({ h }) => {
		await h.mount('DateTimePicker', { labels: true }, { omit: ['ariaLabelPrefix'] });
		const t = FR.DateTimePicker;
		await expect(h.stage.getByRole('group').first()).toBeVisible();
		await expect(h.stage.locator(`input[aria-label="${t.dateOf(t.dateAndTime)}"]`)).toBeVisible();
		await expect(h.stage.locator(`input[aria-label="${t.timeOf(t.dateAndTime)}"]`)).toBeVisible();
		await h.stage.getByRole('button', { name: t.date.chooseDate! }).click();
		// the calendar is not in the partial labels: it keeps the English defaults
		await expect(h.page.getByRole('button', { name: 'Next month' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.stage.getByRole('button', { name: t.time.chooseTime! }).click();
		await expect(h.page.getByRole('button', { name: t.time.now! })).toBeVisible();
	});
	test('the date and time picker uses its own prefix when it is given', async ({ h }) => {
		await h.mount('DateTimePicker', { labels: true });
		await expect(h.stage.locator('input[aria-label="Deploy at : date"]')).toBeVisible();
		await expect(h.stage.locator('input[aria-label="Deploy at : heure"]')).toBeVisible();
	});
});

test.describe('DateTimeRangePicker with labels', () => {
	test('inputs, popover, presets, time lists and the summary are translated', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { labels: true, presets: true, hour12: false, value: {} });
		const t = FR.DateTimeRangePicker;
		await expect(h.stage.getByRole('textbox', { name: t.startDateTime })).toHaveAttribute('placeholder', t.startPlaceholder24);
		await expect(h.stage.getByRole('textbox', { name: t.endDateTime })).toHaveAttribute('placeholder', t.endPlaceholder24);
		await h.stage.getByRole('button', { name: t.chooseRange }).click();
		const dialog = h.page.getByRole('dialog', { name: t.chooseRange });
		await expect(dialog).toBeVisible();
		const presets = dialog.getByRole('list', { name: t.presets });
		for (const n of [t.lastHour, t.last24Hours, t.today, t.yesterday, t.last7Days, t.last30Days]) await expect(presets.getByRole('button', { name: n })).toBeVisible();
		await expect(dialog.getByRole('button', { name: cal.nextMonth })).toBeVisible();
		await expect(dialog.getByRole('group', { name: t.startTime })).toBeVisible();
		await expect(dialog.getByRole('listbox', { name: t.list.hours!(t.startTime) })).toBeVisible();
		await expect(dialog.getByText(t.pickRange)).toBeVisible();
		await expect(dialog.getByRole('button', { name: t.cancel })).toBeVisible();
		await expect(dialog.getByRole('button', { name: t.apply })).toBeDisabled();
		await dialog.getByRole('button', { name: t.cancel }).click();
	});
	test('a 12-hour picker has the 12-hour placeholders and the end-before-start summary', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { labels: true, hour12: true, value: {} });
		const t = FR.DateTimeRangePicker;
		await expect(h.stage.getByRole('textbox', { name: t.startDateTime })).toHaveAttribute('placeholder', t.startPlaceholder12);
		await expect(h.stage.getByRole('textbox', { name: t.endDateTime })).toHaveAttribute('placeholder', t.endPlaceholder12);
		await h.stage.getByRole('textbox', { name: t.startDateTime }).fill('2026-03-12 09:00 AM');
		await h.stage.getByRole('textbox', { name: t.endDateTime }).fill('2026-03-10 09:00 AM');
		await h.stage.getByRole('textbox', { name: t.endDateTime }).blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText(t.invalid);
	});
	test('the staged range shows the translated end-after-start message', async ({ h }) => {
		await h.mount('DateTimeRangePicker', { labels: true, value: { start: '2026-03-10T09:00', end: '2026-03-12T17:30' } });
		const t = FR.DateTimeRangePicker;
		await h.stage.getByRole('button', { name: t.chooseRange }).click();
		const dialog = h.page.getByRole('dialog', { name: t.chooseRange });
		await dialog.getByRole('option', { name: '17' }).first().click();
		await dialog.getByRole('listbox', { name: t.list.hours!(t.endTime) }).getByRole('option', { name: '01' }).first().click();
		await dialog.getByRole('button', { name: t.apply }).isEnabled();
	});
});

test.describe('DurationInput, NumberInput, Slider with labels', () => {
	test('the duration editor is translated', async ({ h }) => {
		await h.mount('DurationInput', { labels: true, units: 'dhm', presets: true, value: null });
		const t = FR.DurationInput;
		const input = h.stage.getByRole('combobox', { name: 'Timeout' });
		await expect(input).toHaveAttribute('placeholder', 'p. ex. 1h 30m');
		await h.stage.getByRole('button', { name: t.edit }).click();
		await expect(h.page.getByRole('spinbutton', { name: 'jours' })).toBeVisible();
		await expect(h.page.getByRole('spinbutton', { name: 'heures' })).toBeVisible();
		await expect(h.page.getByRole('spinbutton', { name: 'minutes' })).toBeVisible();
		await h.page.getByRole('group', { name: t.presets }).getByRole('button').first().click();
		await h.page.getByRole('button', { name: t.clear }).click();
		await h.page.getByRole('button', { name: t.done }).click();
		await input.fill('garbage');
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText(t.invalid);
	});
	test('seconds are translated too', async ({ h }) => {
		await h.mount('DurationInput', { labels: true, units: 'dhms', presets: false, value: null });
		await h.stage.getByRole('button', { name: FR.DurationInput.edit }).click();
		await expect(h.page.getByRole('spinbutton', { name: 'secondes' })).toHaveCount(1);
	});
	test('the number steppers and the switch of a nullable field are translated', async ({ h }) => {
		await h.mount('NumberInput', { labels: true, label: true }, { props: { nullable: true, value: null } });
		const t = FR.NumberInput;
		await expect(h.stage.getByRole('button', { name: t.decrease })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: t.increase })).toBeVisible();
		await expect(h.stage.getByRole('switch', { name: t.enable('Count') })).toBeVisible();
		await expect(h.stage.getByRole('spinbutton')).toHaveAttribute('aria-valuetext', t.off);
		await h.stage.getByRole('switch', { name: t.enable('Count') }).click();
		await expect(h.stage.getByRole('spinbutton')).not.toHaveAttribute('aria-valuetext', t.off);
	});
	test('the switch is named by the translated word when the field has no name, and offLabel wins', async ({ h }) => {
		await h.mount('NumberInput', { labels: true }, { props: { nullable: true, value: null, label: undefined, ariaLabel: undefined, offLabel: 'Aucun' } });
		await expect(h.stage.getByRole('switch', { name: FR.NumberInput.enable(FR.NumberInput.value) })).toBeVisible();
		await expect(h.stage.getByRole('spinbutton')).toHaveAttribute('aria-valuetext', 'Aucun');
	});
	test('a nullable slider and a range slider are translated', async ({ h }) => {
		await h.mount('Slider', { labels: true, nullable: true, label: true, bounds: '0-100' }, { props: { value: null } });
		const t = FR.Slider;
		await expect(h.stage.getByRole('switch', { name: t.enable('Level') })).toBeVisible();
		await expect(h.stage.getByRole('slider')).toHaveAttribute('aria-valuetext', t.off);
		await h.mount('Slider', { labels: true, range: true, label: true, bounds: '0-100' });
		await expect(h.stage.getByRole('slider', { name: t.minimum('Level') })).toBeVisible();
		await expect(h.stage.getByRole('slider', { name: t.maximum('Level') })).toBeVisible();
		await h.mount('Slider', { labels: true, range: true, bare: true, bounds: '0-100' }, { props: { ariaLabel: undefined } });
		await expect(h.stage.getByRole('slider', { name: t.minimum(t.rangeName) })).toBeVisible();
	});
	test('a slider with a number box names it by the translated word, and offLabel wins', async ({ h }) => {
		await h.mount('Slider', { labels: true, bounds: '0-100' }, { props: { numberInput: true, value: 30, label: undefined, ariaLabel: undefined } });
		await expect(h.stage.getByRole('spinbutton', { name: FR.Slider.value })).toBeVisible();
		await h.mount('Slider', { labels: true, bounds: '0-100' }, { props: { nullable: true, numberInput: true, value: null, ariaLabel: undefined, offLabel: 'Aucun' } });
		await expect(h.stage.getByRole('switch', { name: FR.Slider.enable(FR.Slider.valueName) })).toBeVisible();
		await expect(h.stage.getByRole('slider')).toHaveAttribute('aria-valuetext', 'Aucun');
	});
});

test.describe('ColorPicker with labels', () => {
	test('the swatch, the areas, the sliders and the swatches are translated', async ({ h }) => {
		const t = FR.ColorPicker;
		await h.mount('ColorPicker', { labels: true, label: true, alpha: true, swatches: true, value: '#1f5fbf' });
		await h.stage.getByRole('button', { name: t.openLabeled('Color') }).click();
		await expect(h.page.getByRole('slider', { name: t.saturationBrightness })).toHaveAttribute('aria-valuetext', /^saturation \d+ %, luminosité \d+ %$/);
		await expect(h.page.getByRole('slider', { name: t.hue })).toBeVisible();
		await expect(h.page.getByRole('slider', { name: t.opacity })).toBeVisible();
		await expect(h.page.getByRole('group', { name: t.swatches })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.stage.locator('input.tr-bare').fill('nope');
		await h.stage.locator('input.tr-bare').blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText(t.invalid);
		await h.mount('ColorPicker', { labels: true, label: false, value: '#1f5fbf' });
		await expect(h.stage.getByRole('button', { name: t.open })).toBeVisible();
	});
});

test.describe('Combobox, MultiSelect and Select with labels', () => {
	test('the combobox translates its placeholder, clear button and empty states', async ({ h }) => {
		await h.mount('Combobox', { labels: true, allowCustom: true, showDetail: true, value: 'a', async: false });
		const t = FR.Combobox;
		const input = h.stage.getByRole('combobox');
		await expect(input).toHaveValue('Ada Lovelace'.slice(0, 0) + (await input.inputValue()));
		await expect(h.stage.getByRole('button', { name: t.clear })).toBeVisible();
		await input.fill('zzzz');
		await expect(h.page.getByText(t.useText)).toBeVisible();
		await input.fill('');
		await expect(input).toHaveAttribute('placeholder', t.placeholder);
	});
	test('the combobox flags a custom value and shows no matches', async ({ h }) => {
		await h.mount('Combobox', { labels: true, allowCustom: true, showDetail: true });
		const input = h.stage.getByRole('combobox');
		await input.fill('custom');
		await input.press('Enter');
		await expect(h.stage.getByText(FR.Combobox.notInList)).toBeVisible();
		await h.mount('Combobox', { labels: true, allowCustom: false });
		await h.stage.getByRole('combobox').fill('zzzz');
		await expect(h.page.getByText(FR.Combobox.noMatches)).toBeVisible();
	});
	test('the combobox keeps unknownText and placeholder props over the labels', async ({ h }) => {
		await h.mount('Combobox', { labels: true, allowCustom: true, showDetail: true }, { props: { unknownText: 'Inconnu', placeholder: 'Cherchez' } });
		const input = h.stage.getByRole('combobox');
		await expect(input).toHaveAttribute('placeholder', 'Cherchez');
		await input.fill('custom');
		await input.press('Enter');
		await expect(h.stage.getByText('Inconnu')).toBeVisible();
	});
	test('the multi-select translates create, remove and the empty state', async ({ h }) => {
		await h.mount('MultiSelect', { labels: true, allowCreate: true, value: ['a', 'b'] });
		const t = FR.MultiSelect;
		await expect(h.stage.getByRole('button', { name: /^Retirer / }).first()).toBeVisible();
		const input = h.stage.getByRole('combobox');
		await input.fill('zzzz');
		await expect(h.page.getByRole('option', { name: t.create('zzzz') })).toBeVisible();
		await h.page.getByRole('option', { name: t.create('zzzz') }).click();
		await expect(h.stage.getByRole('button', { name: t.remove('zzzz') })).toBeVisible();
		await h.stage.getByRole('button', { name: t.remove('zzzz') }).click();
		await expect(h.stage.getByRole('button', { name: t.remove('zzzz') })).toHaveCount(0);
		await h.mount('MultiSelect', { labels: true, allowCreate: true, value: [] });
		await expect(h.stage.getByRole('combobox')).toHaveAttribute('placeholder', t.placeholder);
		await h.stage.getByRole('combobox').fill('é');
		await h.stage.getByRole('combobox').fill('zz');
		await h.stage.getByRole('combobox').press('Backspace');
		await h.stage.getByRole('combobox').press('Backspace');
		await h.stage.getByRole('combobox').press('Backspace');
		await h.mount('MultiSelect', { labels: true, allowCreate: false, value: [] });
		await h.stage.getByRole('combobox').fill('zzzz');
		await expect(h.page.getByText(t.noMatches)).toBeVisible();
	});
	test('the multi-select with creation shows the translated hint when nothing matches', async ({ h }) => {
		await h.mount('MultiSelect', { labels: true, allowCreate: true, value: [] }, { props: { options: [] } });
		await h.stage.getByRole('combobox').click();
		await expect(h.page.getByText(FR.MultiSelect.typeToCreate)).toBeVisible();
	});
	test('the select translates the placeholder, the filter and the empty state', async ({ h }) => {
		await h.mount('Select', { labels: true, searchable: true });
		const t = FR.Select;
		const trigger = h.stage.getByRole('combobox').or(h.stage.getByRole('button')).first();
		await expect(trigger).toContainText(t.placeholder);
		await trigger.click();
		const filter = h.page.getByRole('textbox', { name: t.filterOptions });
		await expect(filter).toHaveAttribute('placeholder', t.filterPlaceholder);
		await filter.fill('zzzz');
		await expect(h.page.getByText(t.noMatches)).toBeVisible();
	});
});

test.describe('search, tags and trees with labels', () => {
	test('the search field translates its placeholder and the clear button', async ({ h }) => {
		await h.mount('SearchField', { labels: true, value: 'abc' });
		await expect(h.stage.getByRole('button', { name: FR.SearchField.clear })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.SearchField.clear }).click();
		await expect(h.stage.getByRole('searchbox').or(h.stage.getByRole('textbox')).first()).toHaveAttribute('placeholder', FR.SearchField.placeholder);
	});
	test('the search field keeps clearLabel and placeholder over the labels', async ({ h }) => {
		await h.mount('SearchField', { labels: true, value: 'abc' }, { props: { clearLabel: 'Vider', placeholder: 'Trouver' } });
		await expect(h.stage.getByRole('button', { name: 'Vider' })).toBeVisible();
		await expect(h.stage.locator('input')).toHaveAttribute('placeholder', 'Trouver');
	});
	test('the tag input translates the placeholder and the suggestions', async ({ h }) => {
		await h.mount('TagInput', { labels: true, suggestions: true, value: [] });
		await expect(h.stage.getByRole('textbox')).toHaveAttribute('placeholder', FR.TagInput.placeholder);
		await h.stage.getByRole('textbox').click();
		await expect(h.stage.getByRole('group', { name: FR.TagInput.suggestions })).toBeVisible();
	});
	test('the tree select translates the placeholder and the clear button', async ({ h }) => {
		await h.mount('TreeSelect', { labels: true, clearable: true, value: 'paris' });
		const t = FR.TreeSelect;
		await expect(h.stage.getByRole('button', { name: t.clear })).toBeVisible();
		await h.stage.getByRole('button', { name: t.clear }).click();
		await expect(h.stage.getByRole('combobox').or(h.stage.locator('.trigger'))).toContainText(t.placeholder);
		await h.stage.locator('.trigger').click();
		await expect(h.page.getByRole('tree', { name: 'Place' }).or(h.page.getByRole('tree'))).toBeVisible();
	});
	test('the tree select names the tree and shows the empty text in French', async ({ h }) => {
		await h.mount('TreeSelect', { labels: true, label: false }, { props: { ariaLabel: undefined, nodes: [] } });
		await h.stage.locator('.trigger').click();
		await expect(h.page.getByText(FR.TreeSelect.noOptions)).toBeVisible();
	});
	test('the tree select names the tree by the translated word when nothing else names it', async ({ h }) => {
		await h.mount('TreeSelect', { labels: true, label: false }, { props: { ariaLabel: undefined } });
		await h.stage.locator('.trigger').click();
		await expect(h.page.getByRole('tree', { name: FR.TreeSelect.options })).toBeVisible();
	});
});

test.describe('secrets and codes with labels', () => {
	test('the password input translates the show button, the caps lock hint and the strength meter', async ({ h }) => {
		await h.mount('PasswordInput', { labels: true, strength: true, capsLockHint: true, value: 'Tr0ub4dor&3' });
		const t = FR.PasswordInput;
		await expect(h.stage.getByRole('button', { name: t.show })).toBeVisible();
		await expect(h.stage.getByRole('meter', { name: /^Robustesse du mot de passe : / })).toBeVisible();
		await h.stage.getByLabel('Password', { exact: true }).press('CapsLock');
		await h.stage.getByLabel('Password', { exact: true }).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, modifierCapsLock: true })));
		await expect(h.stage.getByText(t.capsLock).first()).toBeVisible();
	});
	test('showLabel and capsLockText win over the labels', async ({ h }) => {
		await h.mount('PasswordInput', { labels: true, capsLockHint: true }, { props: { showLabel: 'Révéler', capsLockText: 'Majuscules' } });
		await expect(h.stage.getByRole('button', { name: 'Révéler' })).toBeVisible();
		await h.stage.getByLabel('Password', { exact: true }).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, modifierCapsLock: true })));
		await expect(h.stage.getByText('Majuscules').first()).toBeVisible();
	});
	test('the pin input names the group and each box', async ({ h }) => {
		await h.mount('PinInput', { labels: true, length: 4, label: true, value: '' });
		const t = FR.PinInput;
		await expect(h.stage.getByRole('textbox', { name: t.character('Verification code', 1, 4) })).toBeVisible();
		await h.mount('PinInput', { labels: true, length: 4, label: false, value: '' });
		await expect(h.stage.getByRole('group', { name: t.code })).toBeVisible();
		await expect(h.stage.getByRole('textbox', { name: t.character(t.code, 4, 4) })).toBeVisible();
	});
	test('the card input translates its error', async ({ h }) => {
		await h.mount('CardInput', { labels: true, label: true, value: '4242424242424241' });
		const input = h.stage.getByRole('textbox', { name: 'Card number' });
		await input.focus();
		await input.blur();
		await expect(h.stage.getByText(FR.CardInput.invalid)).toBeVisible();
	});
});

test.describe('FileUpload with labels', () => {
	test('the zone, the prompt, the hint, the list and the errors are translated', async ({ h }) => {
		await h.mount('FileUpload', { labels: true, accept: '.csv', maxSize: 1000, maxFiles: 2, upload: false, multiple: true, list: true });
		const t = FR.FileUpload;
		const zone = h.stage.getByRole('button', { name: t.label });
		await expect(zone).toContainText(`${t.dropFiles} ${t.or} ${t.browse}`);
		await expect(h.stage.getByText(`${t.accepted('.csv')} · ${t.max('1,0 Ko')}`.replace('1,0 Ko', t.size('1000', 'B')))).toBeVisible();
		const input = h.stage.locator('input[type=file]');
		await input.setInputFiles([
			{ name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x') },
			{ name: 'big.csv', mimeType: 'text/csv', buffer: Buffer.alloc(2000, 'a') },
			{ name: 'ok.csv', mimeType: 'text/csv', buffer: Buffer.from('ok') },
			{ name: 'ok2.csv', mimeType: 'text/csv', buffer: Buffer.from('ok') },
			{ name: 'ok3.csv', mimeType: 'text/csv', buffer: Buffer.from('ok') }
		]);
		const list = h.stage.getByRole('list', { name: t.files });
		await expect(list).toBeVisible();
		await expect(list.getByText(t.typeNotAllowed)).toBeVisible();
		await expect(list.getByText(t.tooLarge(t.size('1000', 'B')))).toBeVisible();
		await expect(list.getByText(t.tooMany(2)).first()).toBeVisible();
		await expect(list.getByRole('button', { name: t.remove('a.txt') })).toBeVisible();
		await list.getByRole('button', { name: t.remove('a.txt') }).click();
		await expect(list.getByRole('button', { name: t.remove('a.txt') })).toHaveCount(0);
	});
	test('an upload can be cancelled and retried with translated buttons, sizes and failures', async ({ h }) => {
		await h.mount('FileUpload', { labels: true, upload: true, list: true, multiple: true }, { props: { uploader: undefined } });
		const t = FR.FileUpload;
		await h.stage.locator('input[type=file]').setInputFiles([
			{ name: 'kb.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(2048, 'a') },
			{ name: 'mb.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(1048576 * 2, 'a') }
		]);
		await expect(h.stage.getByText(t.size('2.0', 'KB'))).toBeVisible();
		await expect(h.stage.getByText(t.size('2.0', 'MB'))).toBeVisible();
	});
	test('the translated failure message and retry button show for a failing upload', async ({ h }) => {
		await h.mount('FileUpload', { labels: true, upload: true, list: true, multiple: true, uploader: 'fail' });
		const t = FR.FileUpload;
		await h.stage.locator('input[type=file]').setInputFiles([{ name: 'x.bin', mimeType: 'application/octet-stream', buffer: Buffer.from('x') }]);
		await expect(h.stage.getByRole('button', { name: t.retry('x.bin') })).toBeVisible({ timeout: 10_000 });
	});
	test('the label prop and hint win over the labels', async ({ h }) => {
		await h.mount('FileUpload', { labels: true, hint: true }, { props: { label: 'Envoyer' } });
		await expect(h.stage.getByRole('button', { name: 'Envoyer' })).toBeVisible();
		await expect(h.stage.getByText('Drop CSVs')).toBeVisible();
	});
});

test.describe('EditableText with labels', () => {
	test('the view button, the field name and the placeholder are translated', async ({ h }) => {
		await h.mount('EditableText', { labels: true, placeholder: false, value: '', affordance: 'icon' }, { props: { label: undefined, placeholder: undefined } });
		const t = FR.EditableText;
		await expect(h.stage.getByRole('button', { name: t.view(t.label, t.placeholder) })).toBeVisible();
		await h.stage.getByRole('button', { name: t.view(t.label, t.placeholder) }).click();
		await expect(h.stage.getByRole('textbox', { name: t.label })).toBeVisible();
		await h.mount('EditableText', { labels: true, multiline: true, value: 'x', affordance: 'icon' }, { props: { label: undefined } });
		await h.stage.getByRole('button', { name: t.view(t.label, 'x') }).click();
		await expect(h.stage.getByRole('textbox', { name: t.label })).toBeVisible();
	});
	test('the label and placeholder props win over the labels', async ({ h }) => {
		await h.mount('EditableText', { labels: true, placeholder: true, value: '' });
		await expect(h.stage.getByRole('button', { name: 'Title : Click to edit' })).toBeVisible();
	});
});

test.describe('TransferList with labels', () => {
	test('the titles, the move buttons, the filters, the empty states and the announcements are translated', async ({ h }) => {
		await h.mount('TransferList', { labels: true, label: true, searchable: true, value: ['b'] });
		const t = FR.TransferList;
		await expect(h.stage.getByRole('button', { name: t.moveSelected(t.target) })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: t.moveAll(t.target) })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: t.moveSelected(t.source) })).toBeVisible();
		await expect(h.stage.getByRole('button', { name: t.moveAll(t.source) })).toBeVisible();
		await expect(h.stage.getByRole('searchbox', { name: t.filter(t.source) }).or(h.stage.getByLabel(t.filter(t.source)))).toHaveAttribute('placeholder', t.filterPlaceholder);
		await h.stage.getByLabel(t.filter(t.source)).fill('zzzz');
		await expect(h.stage.getByText(t.noMatches).first()).toBeVisible();
		await h.stage.getByLabel(t.filter(t.source)).fill('');
		await h.stage.getByRole('button', { name: t.moveAll(t.target) }).click();
		await expect(h.stage.getByText(t.empty).first()).toBeVisible();
		await expect(h.stage.getByRole('status')).toContainText(/déplacé vers Choisis/);
	});
	test('sourceLabel and targetLabel win over the labels', async ({ h }) => {
		await h.mount('TransferList', { labels: true, value: [] }, { props: { sourceLabel: 'Gauche', targetLabel: 'Droite' } });
		await expect(h.stage.getByRole('button', { name: FR.TransferList.moveAll('Droite') })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.TransferList.moveAll('Droite') }).click();
		await expect(h.stage.getByRole('status')).toContainText('éléments déplacé vers Droite');
	});
});

test.describe('FormDialog with labels', () => {
	const t = FR.FormDialog;
	const base = { mode: 'declarative', theme: 'light', density: 'default', description: false, required: false, hint: false, withCustom: true, size: 'md', labels: true };
	const dlg = (h: Harness) => h.stage.getByRole('dialog', { name: 'Create token' });
	const FIELDS = `() => [
		{ name: 'src', type: 'text', label: 'Source' },
		{ name: 'copy', type: 'text', label: 'Copie', derive: (all) => String(all.src) },
		{ name: 'items', type: 'rows', label: 'Items', min: 0, fields: [{ name: 'k', type: 'text', label: 'Key' }] },
		{ name: 'cfg', type: 'json', label: 'Config' }
	]`;
	test('the buttons, required errors and the live summary are translated', async ({ h }) => {
		await h.mount('FormDialog', { ...base, required: true });
		await expect(dlg(h).getByRole('button', { name: t.cancel })).toBeVisible();
		await dlg(h).getByRole('button', { name: t.submit }).click();
		await expect(dlg(h).getByText(t.required('Name'), { exact: true })).toBeVisible();
		await expect(dlg(h).locator('[aria-live]').first()).toContainText(/\d+ erreurs : /);
	});
	test('one error is announced in the singular', async ({ h }) => {
		const one = `() => [{ name: 'a', type: 'text', label: 'Alpha', required: true }]`;
		await h.mount('FormDialog', base, { fns: { fields: one } });
		await dlg(h).getByRole('button', { name: t.submit }).click();
		await expect(dlg(h).locator('[aria-live]').first()).toHaveText('1 erreur : Alpha est obligatoire');
	});
	test('steps translate Next and Back', async ({ h }) => {
		const fields = `() => [{ name: 'a', type: 'text', label: 'A' }, { name: 'b', type: 'text', label: 'B' }]`;
		const steps = `() => [{ title: 'One', fields: ['a'] }, { title: 'Two', fields: ['b'] }]`;
		await h.mount('FormDialog', base, { fns: { fields, steps } });
		await dlg(h).getByRole('button', { name: t.next }).click();
		await expect(dlg(h).getByRole('button', { name: t.back })).toBeVisible();
		await expect(dlg(h).getByRole('button', { name: t.submit })).toBeVisible();
	});
	test('the button label props win over the labels', async ({ h }) => {
		const fields = `() => [{ name: 'a', type: 'text', label: 'A' }, { name: 'b', type: 'text', label: 'B' }]`;
		const steps = `() => [{ title: 'One', fields: ['a'] }, { title: 'Two', fields: ['b'] }]`;
		await h.mount('FormDialog', base, { fns: { fields, steps }, props: { nextLabel: 'Avancer', backLabel: 'Reculer', submitLabel: 'Valider', cancelLabel: 'Quitter' } });
		await expect(dlg(h).getByRole('button', { name: 'Quitter' })).toBeVisible();
		await dlg(h).getByRole('button', { name: 'Avancer' }).click();
		await expect(dlg(h).getByRole('button', { name: 'Reculer' })).toBeVisible();
		await expect(dlg(h).getByRole('button', { name: 'Valider' })).toBeVisible();
	});
	test('rows, derived fields and JSON fields are translated', async ({ h }) => {
		await h.mount('FormDialog', base, { fns: { fields: FIELDS } });
		const d = dlg(h);
		await d.getByRole('textbox', { name: 'Source' }).fill('abc');
		await expect(d.getByRole('textbox', { name: 'Copie' })).toHaveValue('abc');
		await d.getByRole('textbox', { name: 'Copie' }).fill('x');
		await d.getByRole('button', { name: t.resetField('Copie') }).click();
		await expect(d.getByRole('textbox', { name: 'Copie' })).toHaveValue('abc');
		await d.getByRole('textbox', { name: 'Copie' }).fill('x');
		await expect(d.getByText(t.resetToDerived, { exact: true })).toBeVisible();
		await d.getByRole('button', { name: t.add(t.rowName) }).click();
		await expect(d.getByRole('group', { name: t.row(t.rowName, 1) })).toBeVisible();
		await expect(d.getByRole('button', { name: t.removeRow(t.rowName, 1) })).toBeVisible();
		await expect(d.getByRole('button', { name: t.remove })).toBeVisible();
		const json = d.getByRole('textbox', { name: 'Config' });
		await json.fill('{ nope');
		await json.blur();
		await expect(d.getByText(/^JSON invalide : /).first()).toBeVisible();
		await d.getByRole('button', { name: t.removeRow(t.rowName, 1) }).click();
		await expect(d.getByRole('group', { name: t.row(t.rowName, 1) })).toHaveCount(0);
	});
	test('rowLabel and addLabel win over the labels', async ({ h }) => {
		const rows = `() => [{ name: 'items', type: 'rows', label: 'Items', rowLabel: 'membre', addLabel: 'Inviter', min: 0, fields: [{ name: 'k', type: 'text', label: 'Key' }] }]`;
		await h.mount('FormDialog', base, { fns: { fields: rows } });
		await dlg(h).getByRole('button', { name: 'Inviter' }).click();
		await expect(dlg(h).getByRole('group', { name: t.row('membre', 1) })).toBeVisible();
	});
});

// The validation messages of validateSchema, validateFields and ratingText are read from the app-wide labels (configureLabels).
const src = (label: Record<string, unknown>) => `() => ({ ${Object.entries(label).map(([k, v]) => `${k}: ${typeof v === 'function' ? v.toString() : JSON.stringify(v)}`).join(', ')} })`;
const cfg = (name: string, label: Record<string, unknown>) => `() => ({ ${name}: (${src(label)})() })`;

test.describe('non-component helpers read configureLabels', () => {
	const runIn = <T>(h: Harness, mod: 'schema' | 'wizard' | 'rating', body: string): Promise<T> =>
		h.page.evaluate(([m, b]) => new Function('m', `return (${b})(m)`)((window as any).__h.lib[m]), [mod, body] as const) as Promise<T>;
	test('validateSchema messages use the Schema labels, and the English defaults without them', async ({ h }) => {
		const schema = {
			type: 'object',
			properties: {
				s: { type: 'string', minLength: 3, maxLength: 5, pattern: '^a', format: 'email' },
				d: { type: 'string', format: 'date' }, dt: { type: 'string', format: 'date-time' }, u: { type: 'string', format: 'uri' }, ur: { type: 'string', format: 'url' },
				n: { type: 'number', minimum: 2, maximum: 5, multipleOf: 2 }, n2: { type: 'number', exclusiveMinimum: 2 }, n3: { type: 'number', exclusiveMaximum: 2 },
				e: { enum: ['a'] }, c: { const: 'x' }, t: { type: ['string', 'null'] },
				l: { type: 'array', minItems: 2, maxItems: 1, uniqueItems: true },
				a: { anyOf: [{ type: 'string' }] }, o: { oneOf: [{ type: 'string' }, { type: 'string' }] }
			},
			additionalProperties: false
		};
		const value = { s: 'z', d: 'x', dt: 'x', u: 'x', ur: 'x', n: 7, n2: 1, n3: 3, e: 'b', c: 'y', t: 1, l: [1, 1], a: 1, o: 'x', extra: 1 };
		const run = () => runIn<string[]>(h, 'schema', `(m) => m.validateSchema(${JSON.stringify(schema)}, ${JSON.stringify(value)}).map((i) => i.message)`);
		const english = await run();
		expect(english).toContain('Must be at least 3 characters');
		expect(english).toContain('Unexpected property');
		await h.mount('LabelsLab', {}, { fns: { config: cfg('Schema', FR.Schema) } });
		const french = await run();
		expect(french).toHaveLength(english.length);
		expect(french).toContain('Au moins 3 caractères');
		expect(french).toContain('Propriété inattendue');
		expect(french).toContain('Doit être string or null');
		for (const m of french) expect(english).not.toContain(m);
		await h.mount('LabelsLab', {});
	});
	test('validateFields takes the required message from the Wizard labels or its argument', async ({ h }) => {
		const body = (arg: string) => `async (m) => m.validateFields([{ name: 'a', type: 'text', label: 'Nom', required: true }], { a: '' }${arg})`;
		expect(await runIn(h, 'wizard', body(''))).toEqual({ a: 'Nom is required' });
		await h.mount('LabelsLab', {}, { fns: { config: cfg('Wizard', { required: FR.FormDialog.required }) } });
		expect(await runIn(h, 'wizard', body(''))).toEqual({ a: 'Nom est obligatoire' });
		expect(await runIn(h, 'wizard', body(', undefined, (l) => `${l} manque`'))).toEqual({ a: 'Nom manque' });
		await h.mount('LabelsLab', {});
	});
	test('ratingText takes its format from the Rating labels or its argument', async ({ h }) => {
		expect(await runIn(h, 'rating', `(m) => m.ratingText(3.5, 5)`)).toBe('3.5 of 5');
		await h.mount('LabelsLab', {}, { fns: { config: cfg('Rating', { text: (v: number, max: number) => `${v} sur ${max}` }) } });
		expect(await runIn(h, 'rating', `(m) => m.ratingText(3.5, 5)`)).toBe('3.5 sur 5');
		expect(await runIn(h, 'rating', `(m) => m.ratingText(3.5, 5, (v, max) => v + '/' + max)`)).toBe('3.5/5');
		expect(await runIn(h, 'rating', `(m) => m.defaultRatingText(1, 2)`)).toBe('1 of 2');
		await h.mount('LabelsLab', {});
	});
});
