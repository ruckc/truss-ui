import { test, expect, type Harness } from './fixtures';

// #424: HistoricalDateInput's empty value, and shared defaults (setHistoricalDateDefaults).

const field = (h: Harness) => h.stage.getByTestId('hdate');

test.describe('HistoricalDateInput emptyValue (#424)', () => {
	const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
	test("emptyValue '': no date is an empty string, for an empty field and for text it cannot read", async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true }, { props: { emptyValue: '' } });
		const input = field(h);
		// nothing is written on mount
		expect(await value(h)).toBeUndefined();
		await input.fill('sometime');
		expect(await value(h)).toBe('');
		expect(await h.val('valid')).toBe(false);
		await input.fill('1850');
		expect(await value(h)).toBe('1850');
		await input.blur();
		await input.fill('');
		expect(await value(h)).toBe('');
		expect(await h.val('valid')).toBe(true);
		await input.blur();
		expect((await h.events('change')).map((e) => e.args[0])).toEqual(['1850', '']);
	});

	test("by default no date is undefined, and a value of '' from outside is an empty field", async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, value: '' });
		const input = field(h);
		await expect(input).toHaveValue('');
		expect(await h.val('valid')).toBe(true);
		expect(await value(h)).toBe('');
		await input.fill('zzz');
		expect(await value(h)).toBeUndefined();
	});
});

test.describe('setHistoricalDateDefaults (#424)', () => {
	const out = (h: Harness, k: string) => h.stage.getByTestId(`value-${k}`);
	const previewOf = (h: Harness, k: string) => h.stage.getByTestId(k).locator('xpath=ancestor::div[contains(@class,"hdate")]').locator('.preview');

	test('fields take the defaults: locale, numeric order, approximation (reactive), minYear, clampMinYear, emptyValue and labels', async ({ h }) => {
		await h.mount('HistoricalDateForm', { defaults: true });
		const a = h.stage.getByTestId('a');
		// the stored value in the defaults' wording and approximation
		await expect(a).toHaveValue('circa 1850');
		await expect(previewOf(h, 'a')).toHaveText('Understood as: circa 1850 (1840–1860)');
		await expect(a).toHaveAttribute('placeholder', 'A date, as written');
		// a function follows reactive state
		await h.stage.getByTestId('wider').click();
		await expect(previewOf(h, 'a')).toHaveText('Understood as: circa 1850 (1830–1870)');
		// numericOrder mdy wins over the day-first order of en-GB, whose month names are used
		await a.fill('4/12/1921');
		await expect(out(h, 'a')).toHaveText('"1921-04-12"');
		await expect(previewOf(h, 'a')).toHaveText('Understood as: 12 April 1921');
		await a.fill('1st century');
		await expect(out(h, 'a')).toHaveText('"00XX"');
		await a.fill('0000');
		await expect(out(h, 'a')).toHaveText('""');
		await a.blur();
		await expect(h.stage.getByText('0000 is too early: the earliest year accepted is 1.')).toBeVisible();
		expect((await h.events('change-a')).map((e) => e.args[0])).toEqual(['']);
	});

	test('a prop wins over the default, and labels merge key by key', async ({ h }) => {
		await h.mount('HistoricalDateForm', { defaults: true });
		const b = h.stage.getByTestId('b');
		await expect(b).toHaveAttribute('placeholder', 'A date, as written');
		await b.fill('4/12/1921');
		await expect(out(h, 'b')).toHaveText('"1921-12-04"');
		await expect(previewOf(h, 'b')).toHaveText('Understood as: December 4, 1921');
		// approximate { years: 0 }: no span; the defaults' text and the field's own text both apply
		await b.fill('c. 1950?');
		await expect(previewOf(h, 'b')).toHaveText('Understood as: circa 1950 (?)');
		// minYear 1900 without clamping
		await b.fill('1850 to 1950');
		await expect(out(h, 'b')).toHaveText('""');
		await b.fill('1900 to 1950');
		await expect(out(h, 'b')).toHaveText('"1900/1950"');
	});

	test('a nested setHistoricalDateDefaults merges over its parent', async ({ h }) => {
		await h.mount('HistoricalDateForm', { defaults: true });
		const c = h.stage.getByTestId('c');
		await expect(h.stage.getByRole('button', { name: 'Formes acceptées' })).toHaveCount(1);
		await expect(c).toHaveAttribute('placeholder', 'A date, as written');
		await c.fill('12 mars 1850');
		await expect(previewOf(h, 'c')).toHaveText('Understood as: 12 mars 1850');
		await c.fill('c. 1850?');
		await expect(previewOf(h, 'c')).toHaveText('Understood as: circa 1850 ? (1840–1860)');
		await c.fill('0000');
		await c.blur();
		await expect(h.stage.getByText('0000 is too early: the earliest year accepted is 1.')).toBeVisible();
	});

	test('no axe violations with the defaults', async ({ h }) => {
		await h.mount('HistoricalDateForm', { defaults: true });
		expect(await h.axe()).toEqual([]);
	});
});
