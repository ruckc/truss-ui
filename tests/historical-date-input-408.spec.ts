import { test, expect, formatAxe, type Harness } from './fixtures';
import { sample, title, wanted } from './helpers';
import { PARSED, PARSE_ERRORS, EDTF_REJECTED, RANGES, FORMATS, HISTORICAL_RANGES, DATE_RANGES, RANGE_LABELS } from '../src/harness/edtf-cases';
import { FR } from '../src/harness/french';

// #408: HistoricalDateInput, fuzzy historical dates typed as free text and stored as EDTF, and its Svelte-free helper (src/lib/edtf.ts).

const READABLE: Record<string, string> = { '1850~': 'about 1850', '1921-21': 'spring 1921', '185X': '1850s', '1850/1855': '1850 to 1855', '../1900': 'until 1900', '1850-03-12': 'March 12, 1850', bogus: 'bogus' };
const PREVIEW: Record<string, string> = {
	'1850~': 'Understood as: about 1850 (1845–1855)',
	'1921-21': 'Understood as: spring 1921 (March – May 1921)',
	'185X': 'Understood as: 1850s (1850–1859)',
	'1850/1855': 'Understood as: 1850 to 1855',
	'../1900': 'Understood as: until 1900',
	'1850-03-12': 'Understood as: March 12, 1850'
};
const field = (h: Harness) => h.stage.getByTestId('hdate');
const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
const preview = (h: Harness) => h.stage.locator('.preview');
/** Wraps the field in a form and submits it: the posted value, or `invalid` when the browser blocked the submit. */
const post = (h: Harness) =>
	h.stage.evaluate((stage: HTMLElement) => {
		const el = stage.querySelector('.hdate')!;
		const form = document.createElement('form');
		el.replaceWith(form);
		form.append(el);
		let sent: string | null | undefined = 'invalid';
		form.addEventListener('submit', (e) => { e.preventDefault(); sent = new FormData(form).get('born') as string | null; });
		form.requestSubmit();
		form.replaceWith(el);
		return sent;
	});

if (wanted('HistoricalDateInput'))
	test.describe('HistoricalDateInput', () => {
		for (const [i, c] of sample('HistoricalDateInput').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('HistoricalDateInput', c);
				const L = c.labels ? FR.HistoricalDateInput : undefined;
				const input = h.stage.getByRole('textbox', { name: c.label ? 'Born' : 'Date of birth' });
				await expect(input).toHaveCount(1);
				await expect(input).toHaveAttribute('data-testid', 'hdate');
				if (c.disabled) await expect(input).toBeDisabled();
				if (c.required) await expect(input).toHaveAttribute('required', '');
				const hidden = h.stage.locator('input[type=hidden][name=born]');
				await expect(hidden).toHaveCount(c.name ? 1 : 0);
				const v = c.value === 'none' ? undefined : (c.value as string);
				if (c.name) expect(await hidden.inputValue()).toBe(v ?? '');
				await expect(h.stage.getByRole('button', { name: L?.help ?? 'Accepted forms' })).toHaveCount(1);
				if (!v) {
					await expect(input).toHaveValue('');
					await expect(input).toHaveAttribute('placeholder', L?.placeholder ?? 'e.g. c. 1850, spring 1921 or 1850s');
					await expect(preview(h)).toBeEmpty();
				} else if (v === 'bogus') {
					// a stored value that is not EDTF is shown as it is, with the error
					await expect(input).toHaveValue('bogus');
					if (!c.error) await expect(h.stage.locator('.tr-hint[data-error=true]')).toHaveText(L ? '« bogus » n’est pas une date reconnue.' : '"bogus" is not a date this field understands.');
					await expect(input).toHaveAttribute('aria-invalid', 'true');
				} else if (!L) {
					await expect(input).toHaveValue(READABLE[v]);
					await expect(preview(h)).toHaveText(PREVIEW[v]);
				} else await expect(preview(h)).toContainText('Compris comme : ');
				if (c.error) await expect(h.stage.getByText('Bad', { exact: true })).toBeVisible();
				else if (c.hint && v !== 'bogus') await expect(h.stage.getByText('As the record gives it')).toBeVisible();
				// nothing is written until the user types
				expect(await value(h)).toBe(v);
				expect(await h.events('change')).toHaveLength(0);
				expect(await h.audit()).toEqual([]);
			});
		}

		test('typing each accepted form writes its EDTF and previews it', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, name: true });
			const input = field(h);
			const hidden = h.stage.locator('input[type=hidden][name=born]');
			const forms: [string, string, string][] = [
				['1850-03-12', '1850-03-12', 'Understood as: March 12, 1850'],
				['12 March 1850', '1850-03-12', 'Understood as: March 12, 1850'],
				['March 1850', '1850-03', 'Understood as: March 1850'],
				['1850', '1850', 'Understood as: 1850'],
				['c. 1850', '1850~', 'Understood as: about 1850 (1845–1855)'],
				['circa 1850', '1850~', 'Understood as: about 1850 (1845–1855)'],
				['about 1850', '1850~', 'Understood as: about 1850 (1845–1855)'],
				['ca 1850', '1850~', 'Understood as: about 1850 (1845–1855)'],
				['1850?', '1850?', 'Understood as: 1850?'],
				['spring 1921', '1921-21', 'Understood as: spring 1921 (March – May 1921)'],
				['summer 1921', '1921-22', 'Understood as: summer 1921 (June – August 1921)'],
				['autumn 1921', '1921-23', 'Understood as: autumn 1921 (September – November 1921)'],
				['fall 1921', '1921-23', 'Understood as: autumn 1921 (September – November 1921)'],
				['winter 1921', '1921-24', 'Understood as: winter 1921 (December 1921 – February 1922)'],
				['1850s', '185X', 'Understood as: 1850s (1850–1859)'],
				['19th century', '18XX', 'Understood as: 19th century (1800–1899)'],
				['1850-1855', '1850/1855', 'Understood as: 1850 to 1855'],
				['1850 to 1855', '1850/1855', 'Understood as: 1850 to 1855'],
				['between 1850 and 1855', '1850/1855', 'Understood as: 1850 to 1855'],
				['before 1900', '../1899', 'Understood as: before 1900'],
				['after 1900', '1901/..', 'Understood as: after 1900'],
				['by 1900', '../1900', 'Understood as: until 1900'],
				['since 1900', '1900/..', 'Understood as: from 1900'],
				['1921-24', '1921/1924', 'Understood as: 1921 to 1924'],
				['1850-55', '1850/1855', 'Understood as: 1850 to 1855'],
				['April 12, 1921', '1921-04-12', 'Understood as: April 12, 1921'],
				['12 Apr 1921', '1921-04-12', 'Understood as: April 12, 1921'],
				['4/12/1921', '1921-04-12', 'Understood as: April 12, 1921'],
				['185X', '185X', 'Understood as: 1850s (1850–1859)']
			];
			for (const [typed, edtf, shown] of forms) {
				await input.fill(typed);
				expect(await value(h), typed).toBe(edtf);
				expect(await hidden.inputValue()).toBe(edtf);
				await expect(preview(h)).toHaveText(shown);
				await expect(input).toHaveAttribute('aria-describedby', /-preview/);
			}
			const changes = await h.events('change');
			expect(changes.at(-1)!.args[0]).toBe('185X');
			// the same EDTF twice in a row is one change
			expect(changes.length).toBeLessThan(forms.length);
		});

		test('leaving the field writes the value as readable text', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true });
			const input = field(h);
			await input.fill('c 1850');
			await input.press('Tab');
			await expect(input).toHaveValue('about 1850');
			expect(await value(h)).toBe('1850~');
			await input.fill('13/4/1850');
			await input.press('Enter');
			await expect(input).toHaveValue('April 13, 1850');
			expect(await value(h)).toBe('1850-04-13');
		});

		test('text it cannot read: an inline error after leaving the field, no value, and the form will not submit', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, name: true, hint: true });
			const input = field(h);
			const msg = h.stage.locator('.tr-hint');
			await input.fill('sometime');
			// not while typing (the first time: once the field was left, the error follows the text)
			await expect(msg).toHaveText('As the record gives it');
			await expect(input).not.toHaveAttribute('aria-invalid');
			await expect(preview(h)).toBeEmpty();
			expect(await value(h)).toBeUndefined();
			await input.blur();
			await expect(msg).toHaveText('"sometime" is not a date this field understands.');
			await expect(msg).toHaveAttribute('data-error', 'true');
			await expect(input).toHaveAttribute('aria-invalid', 'true');
			await expect(input).toHaveAttribute('aria-describedby', /-msg/);
			expect(await input.evaluate((el: HTMLInputElement) => el.validationMessage)).toBe('"sometime" is not a date this field understands.');
			expect(await post(h)).toBe('invalid');
			// once shown, the error follows the text
			await input.fill('30 February 1850');
			await expect(msg).toHaveText('30 February 1850 is not a real date.');
			await input.fill('1930-24');
			await expect(msg).toHaveText('1930-24 could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).');
			await input.fill('1855 to 1850');
			await expect(msg).toHaveText('1855 to 1850 ends before it starts.');
			await input.fill('1850s');
			await expect(msg).toHaveText('As the record gives it');
			await expect(input).not.toHaveAttribute('aria-invalid');
			expect(await post(h)).toBe('185X');
			// emptied: no value, no error, and an empty post
			await input.fill('');
			await input.blur();
			expect(await value(h)).toBeUndefined();
			await expect(msg).toHaveText('As the record gives it');
			expect(await post(h)).toBe('');
		});

		test('required: an empty field blocks the submit', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, name: true, required: true });
			await expect(h.stage.locator('label')).toHaveText(/^Born\s?\*$/);
			expect(await post(h)).toBe('invalid');
			await field(h).fill('1850');
			expect(await post(h)).toBe('1850');
		});

		test('keyboard: Escape undoes the edits since focus, then leaves the key alone', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, value: '1850~' });
			const input = field(h);
			await input.focus();
			await input.press('End');
			await input.press('Backspace');
			await input.pressSequentially('5');
			await expect(input).toHaveValue('about 1855');
			expect(await value(h)).toBe('1855~');
			await input.press('Escape');
			await expect(input).toHaveValue('about 1850');
			expect(await value(h)).toBe('1850~');
			await expect(preview(h)).toHaveText('Understood as: about 1850 (1845–1855)');
			// nothing to undo: Escape is not swallowed
			const passed = await input.evaluate((el) => new Promise<boolean>((r) => {
				document.addEventListener('keydown', (e) => r(e.key === 'Escape'), { once: true });
				el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
			}));
			expect(passed).toBe(true);
			// Tab reaches the help button after the text
			await input.press('Tab');
			await expect(h.stage.getByRole('button', { name: 'Accepted forms' })).toBeFocused();
		});

		test('the help button lists the accepted forms', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true });
			const btn = h.stage.getByRole('button', { name: 'Accepted forms' });
			await expect(btn).toHaveAttribute('aria-expanded', 'false');
			await expect(h.stage.getByRole('region', { name: 'Accepted forms' })).toHaveCount(0);
			await btn.press('Enter');
			await expect(btn).toHaveAttribute('aria-expanded', 'true');
			const help = h.stage.getByRole('region', { name: 'Accepted forms' });
			await expect(help.getByRole('listitem')).toHaveCount(8);
			await expect(help).toContainText('Approximate: c. 1850, circa 1850, about 1850, ca 1850');
			await expect(help).toContainText('Open ranges: before 1900, after 1900, by 1900, since 1900');
			const id = await help.getAttribute('id');
			await expect(btn).toHaveAttribute('aria-controls', id!);
			await expect(field(h)).toHaveAttribute('aria-describedby', new RegExp(id!));
			await btn.click();
			await expect(help).toHaveCount(0);
		});

		test('the preview is announced politely after a pause in typing', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true });
			const live = h.stage.getByRole('status');
			await expect(live).toHaveAttribute('aria-live', 'polite');
			await field(h).fill('spring 1921');
			await expect(live).toHaveText('Understood as: spring 1921 (March – May 1921)');
			await field(h).fill('nope');
			await field(h).blur();
			await expect(live).toHaveText('"nope" is not a date this field understands.');
		});

		test('a value set from outside shows as readable text; a translated description is not read again', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, labels: true });
			const input = field(h);
			await h.set('value', '1850~');
			await expect(input).toHaveValue('vers 1850');
			await expect(preview(h)).toHaveText('Compris comme : vers 1850 (1845–1855)');
			await input.focus();
			await input.blur();
			await expect(input).toHaveValue('vers 1850');
			await expect(h.stage.locator('.tr-hint')).toHaveCount(0);
			expect(await value(h)).toBe('1850~');
			await h.set('value', '1921-21');
			await expect(input).toHaveValue('printemps 1921');
			await h.set('value', undefined);
			await expect(input).toHaveValue('');
			await expect(input).toHaveAttribute('placeholder', 'p. ex. c. 1850 ou 1850s');
			await h.stage.getByRole('button', { name: 'Formes acceptées' }).click();
			await expect(h.stage.getByRole('region', { name: 'Formes acceptées' })).toContainText('Saisissez la date');
			await input.fill('zzz');
			await input.blur();
			await expect(h.stage.locator('.tr-hint')).toHaveText('« zzz » n’est pas une date reconnue.');
		});

		test('a stored 1921-24 stays winter 1921; typed, 1921-24 is a range of years', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, name: true, value: '1921-21' });
			const input = field(h);
			await h.set('value', '1921-24');
			await expect(input).toHaveValue('winter 1921');
			await expect(preview(h)).toHaveText('Understood as: winter 1921 (December 1921 – February 1922)');
			// an edit re-reads the box text (the description), never the stored code
			await input.focus();
			await input.press('End');
			await input.pressSequentially(' ');
			await input.blur();
			expect(await value(h)).toBe('1921-24');
			await expect(input).toHaveValue('winter 1921');
			await input.fill('1921-24');
			expect(await value(h)).toBe('1921/1924');
			await input.blur();
			await expect(input).toHaveValue('1921 to 1924');
		});

		test('a remote form() spread: issues and aria-invalid', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, name: true }, { props: { type: 'text', defaultValue: 'x', 'aria-invalid': 'true', issues: [{ message: 'Give a date' }] } });
			const input = field(h);
			await expect(input).toHaveAttribute('aria-invalid', 'true');
			await expect(input).toHaveAttribute('type', 'text');
			await expect(h.stage.getByText('Give a date')).toBeVisible();
			await h.mount('HistoricalDateInput', { label: true }, { props: { 'aria-invalid': 'true' } });
			await expect(field(h)).toHaveAttribute('aria-invalid', 'true');
		});

		test('disabled: the field, the help button and the hidden input', async ({ h }) => {
			await h.mount('HistoricalDateInput', { label: true, value: '1850~', disabled: true, name: true });
			await expect(field(h)).toBeDisabled();
			await expect(h.stage.getByRole('button', { name: 'Accepted forms' })).toBeDisabled();
			await expect(h.stage.locator('input[type=hidden]')).toBeDisabled();
		});

		for (const scheme of ['light', 'dark'] as const)
			test(`axe is clean in ${scheme}`, async ({ h }) => {
				await h.theme(scheme);
				for (const v of ['1850~', '1921-21', 'bogus', 'none']) {
					await h.mount('HistoricalDateInput', { label: true, value: v, name: true, required: true, hint: true });
					const found = await h.axe();
					expect(found, `${v}:\n${formatAxe(found)}`).toEqual([]);
				}
				await h.mount('HistoricalDateInput', { label: false, value: '185X' });
				await h.stage.getByRole('button', { name: 'Accepted forms' }).click();
				const found = await h.axe();
				expect(found, formatAxe(found)).toEqual([]);
				await field(h).fill('zzz');
				await field(h).blur();
				const errs = await h.axe();
				expect(errs, formatAxe(errs)).toEqual([]);
			});
	});

// ───────────────────────────── the helper, in the browser (the same cases as tests-ssr/edtf.test.mjs)
test.describe('HistoricalDateInput helper (edtf.ts) in the browser', () => {
	test('parsing, errors, ranges and formatting', async ({ h }) => {
		const out = await h.page.evaluate(
			({ PARSED, PARSE_ERRORS, EDTF_REJECTED, RANGES, FORMATS, HISTORICAL_RANGES, DATE_RANGES, RANGE_LABELS }) => {
				const E = (window as any).__h.lib.edtf;
				const bad: string[] = [];
				const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
				for (const c of PARSED) {
					const r = E.parseHistoricalDate(c.text, { locale: 'en-US', ...c.options });
					if (!eq(r, { ok: true, edtf: c.edtf, range: { earliest: c.earliest, latest: c.latest }, description: c.description })) bad.push(`parse ${c.text}: ${JSON.stringify(r)}`);
				}
				for (const c of PARSE_ERRORS) {
					const r = E.parseHistoricalDate(c.text, c.options);
					if (!eq(r, { ok: false, code: c.code, part: c.part, message: c.message })) bad.push(`error ${c.text}: ${JSON.stringify(r)}`);
				}
				for (const s of EDTF_REJECTED) {
					let threw = false;
					try { E.parseEDTF(s); } catch (e) { threw = e instanceof E.EdtfError; }
					if (!threw || E.isEDTF(s)) bad.push(`accepted ${s}`);
				}
				try { E.parseEDTF(undefined); bad.push('accepted undefined'); } catch { /* expected */ }
				for (const c of RANGES) if (!eq(E.edtfRange(c.edtf, c.approximate), { earliest: c.earliest, latest: c.latest })) bad.push(`range ${c.edtf}`);
				for (const c of FORMATS) if (E.formatEDTF(c.edtf, c.locale) !== c.expect) bad.push(`format ${c.edtf}: ${E.formatEDTF(c.edtf, c.locale)}`);
				if (E.formatEDTF(undefined) !== '') bad.push('format undefined');
				for (const c of HISTORICAL_RANGES) if (E.formatHistoricalRange(c.start, c.end, 'en-US') !== c.expect) bad.push(`historical ${c.start} ${c.end}`);
				for (const c of DATE_RANGES) if (E.formatDateRange(c.earliest, c.latest, 'en-US') !== c.expect) bad.push(`dates ${c.earliest} ${c.latest}: ${E.formatDateRange(c.earliest, c.latest, 'en-US')}`);
				for (const c of RANGE_LABELS) if (E.historicalRangeLabel(c.start, c.end, { context: c.context, locale: 'en-US' }) !== c.expect) bad.push(`label ${c.context} ${c.start} ${c.end}`);
				if (E.parseHistoricalDate(undefined).code !== 'empty') bad.push('undefined text');
				if (E.EDTF_TEXT.approximate('1850') !== 'about 1850') bad.push('EDTF_TEXT');
				return bad;
			},
			{ PARSED, PARSE_ERRORS, EDTF_REJECTED, RANGES, FORMATS, HISTORICAL_RANGES, DATE_RANGES, RANGE_LABELS }
		);
		expect(out).toEqual([]);
	});
});
