import { test, expect, type Harness } from './fixtures';

// #424: HistoricalDateInput's first click on Save from a focused field with text it cannot read (the error that appears on blur must
// not move the button away from under the pointer), the empty value, and shared defaults (setHistoricalDateDefaults).

const field = (h: Harness) => h.stage.getByTestId('hdate');

test.describe('HistoricalDateInput: Save from a focused invalid field (#424)', () => {
	for (const hint of [false, true])
		for (const novalidate of [false, true])
			test(`the first real click on Save reaches the button${hint ? ', with a hint' : ''}${novalidate ? ', novalidate' : ''}`, async ({ h }) => {
				await h.mount('HistoricalDateForm', { hint, novalidate });
				const input = field(h);
				const save = h.stage.getByTestId('save');
				const after = h.stage.getByTestId('after');
				// with a hint, text whose error wraps over more lines than the hint takes
				const typed = hint ? 'sometime in the reign of the third king when the river flooded the lower town' : 'sometime';
				const error = `"${typed}" is not a date this field understands.`;
				await input.click();
				await input.pressSequentially(typed);
				await expect(input).toBeFocused();
				// no error yet: it shows once the field is left
				await expect(h.stage.locator('.tr-hint[data-error=true]')).toHaveCount(0);
				// ...but its line is kept, invisible and hidden from assistive technology
				const reserve = h.stage.locator('.reserve');
				await expect(reserve).toHaveText(error);
				await expect(reserve).toHaveAttribute('aria-hidden', 'true');
				await expect(reserve).toHaveCSS('visibility', 'hidden');
				const before = (await save.boundingBox())!;
				const afterBefore = (await after.boundingBox())!;
				// a real pointer press at the button's centre: the press blurs the field, which shows its error, before the release
				await h.page.mouse.click(before.x + before.width / 2, before.y + before.height / 2);
				// the click landed on the button
				expect(await h.events('click')).toHaveLength(1);
				if (novalidate) expect((await h.events('submit')).map((e) => e.args[0])).toEqual(['']);
				else {
					// the browser blocks the submit and reports the field as invalid (its bubble names the error)
					expect(await h.events('invalid')).toHaveLength(1);
					expect(await h.events('submit')).toHaveLength(0);
				}
				// the error is shown, described and announced as before...
				const msg = h.stage.locator('.tr-hint[data-error=true]');
				await expect(msg).toHaveText(error);
				await expect(input).toHaveAttribute('aria-invalid', 'true');
				const id = await msg.getAttribute('id');
				await expect(input).toHaveAttribute('aria-describedby', new RegExp(id!));
				await expect(h.stage.getByRole('status')).toHaveText(error);
				// the hint keeps its place in turn, invisible
				if (hint) await expect(reserve).toHaveText('As the record gives it');
				else await expect(reserve).toHaveCount(0);
				// ...and nothing below the field moved when it appeared
				expect(await save.boundingBox()).toEqual(before);
				expect(await after.boundingBox()).toEqual(afterBefore);
			});
});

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

	test("emptyValue '' on a field loaded with undefined: no date to no date is not a change", async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true }, { props: { emptyValue: '' } });
		const input = field(h);
		expect(await value(h)).toBeUndefined();
		// text it cannot read: value is '' now, but it was "no date" before too
		await input.fill('sometime');
		await input.blur();
		expect(await value(h)).toBe('');
		// emptied, and left: still no date
		await input.fill('');
		await input.blur();
		// Escape back to the value at focus (undefined) is no change either
		await input.fill('zzz');
		await input.press('Escape');
		await input.blur();
		expect(await h.events('change')).toEqual([]);
		// a real date is reported, and going back to no date too
		await input.fill('1850');
		await input.blur();
		await input.fill('');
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

	test('a prop given as undefined wins over the default: minYear, emptyValue and approximate', async ({ h }) => {
		await h.mount('HistoricalDateForm', { defaults: true });
		const d = h.stage.getByTestId('d');
		// the props the defaults can give are not passed on to the <input> as attributes
		for (const a of ['minyear', 'emptyvalue', 'approximate']) expect(await d.getAttribute(a)).toBeNull();
		// no minYear: year 0 is accepted (the defaults' minYear 1 refuses it)
		await d.fill('0000');
		await expect(out(h, 'd')).toHaveText('"0000"');
		// "no date" is undefined, not the defaults' ''
		await d.fill('zzz');
		await expect(out(h, 'd')).toHaveText('(none)');
		// the built-in approximation (5 years), not the defaults' 10; the defaults' wording still applies
		await d.fill('c. 1850');
		await expect(previewOf(h, 'd')).toHaveText('Understood as: circa 1850 (1845–1855)');
		await d.blur();
		expect((await h.events('change-d')).map((e) => e.args[0])).toEqual(['1850~']);
	});

	test("the defaults' labels.text merges key by key over configureLabels' text, and a field's own text over both", async ({ h }) => {
		await h.page.evaluate(() => (window as any).__h.lib.labelsMod.configureLabels({ HistoricalDateInput: { help: 'App help', text: { uncertain: (d: string) => `${d} [maybe]`, approximate: (d: string) => `app-approx ${d}` } } }));
		try {
			await h.mount('HistoricalDateForm', { defaults: true });
			// the defaults reword "approximate" and keep the app's "uncertain"
			await h.stage.getByTestId('a').fill('c. 1850?');
			await expect(previewOf(h, 'a')).toHaveText('Understood as: circa 1850 [maybe] (1840–1860)');
			// the field's own "uncertain" wins over the app's
			await h.stage.getByTestId('b').fill('c. 1950?');
			await expect(previewOf(h, 'b')).toHaveText('Understood as: circa 1950 (?)');
			// the other labels still come from configureLabels
			await expect(h.stage.getByRole('button', { name: 'App help' })).toHaveCount(3);
		} finally {
			await h.page.evaluate(() => (window as any).__h.lib.labelsMod.resetLabels());
		}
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
