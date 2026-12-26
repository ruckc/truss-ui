import { test, expect, type Harness } from './fixtures';
import { MIN_YEAR_RANGES } from '../src/harness/edtf-cases';

// #423: historicalRangeLabel wording of an app's own (the optional keys of EdtfText), minYear with clampMinYear, and minYear on
// parseEDTF / edtfRange for stored values; in the browser (the run the per-file coverage floor counts) and in the field.

const field = (h: Harness) => h.stage.getByTestId('hdate');
const value = (h: Harness) => h.val('value') as Promise<string | undefined>;
const valid = (h: Harness) => h.val('valid') as Promise<boolean | undefined>;
const preview = (h: Harness) => h.stage.locator('.preview');

test.describe('edtf.ts #423 in the browser', () => {
	test('the labels of the issue with wording of the app’s own, and minYear on stored values', async ({ h }) => {
		const out = await h.page.evaluate((MIN_YEAR_RANGES) => {
			const E = (window as any).__h.lib.edtf, C = (window as any).__h.lib.edtfCases;
			const bad: string[] = [];
			for (const c of C.CUSTOM_RANGE_LABELS) {
				const got = E.historicalRangeLabel(c.start, c.end, { context: c.context, locale: 'en-US', text: C.CUSTOM_RANGE_TEXT });
				if (got !== c.expect) bad.push(`label ${c.context} ${c.start} ${c.end}: ${got}`);
			}
			// the default wording is unchanged without the keys
			if (E.historicalRangeLabel('1850', '1850') !== '1850' || E.historicalRangeLabel('1850/..', '1860') !== '1850–1860' || E.historicalRangeLabel(null, '1857', { context: 'point' }) !== '1857') bad.push('defaults');
			const v: unknown[] = [];
			E.historicalRangeLabel(null, '1850', { context: 'span', text: { spanEnd: (d: string, x: unknown) => (v.push(x), d), pointStart: (d: string) => d } });
			E.historicalRangeLabel('1850', null, { context: 'point', text: { pointStart: (d: string, x: unknown) => (v.push(x), `[${d}]`) } });
			if (JSON.stringify(v) !== JSON.stringify([{ edtf: '1850', interval: false }, { edtf: '1850', interval: false }])) bad.push(`values ${JSON.stringify(v)}`);
			if (E.historicalRangeLabel('1850', '1850', { text: { same: (d: string) => `${d}=${d}` } }) !== '1850=1850') bad.push('same');
			if (E.historicalRangeLabel('1850', '../1900', { text: { pairOpen: (r: string, c: string, w: string) => `${r}|${c}|${w}` } }) !== '1850 – until 1900|1900|until') bad.push('pairOpen');
			for (const c of MIN_YEAR_RANGES) {
				const o = { minYear: c.minYear, clampMinYear: c.clampMinYear };
				let got: unknown;
				try { got = E.edtfRange(c.edtf, undefined, o); } catch (e) { got = e instanceof E.EdtfError && (e as any).code; }
				let parsed: unknown;
				try { parsed = E.parseEDTF(c.edtf, o) && 'ok'; } catch (e) { parsed = (e as any).code; }
				if (JSON.stringify(got) !== JSON.stringify(c.expect) || parsed !== (c.expect === 'too-early' ? 'too-early' : 'ok')) bad.push(`min ${c.edtf} ${JSON.stringify(o)}: ${JSON.stringify(got)} ${parsed}`);
			}
			try { E.edtfRange(E.parseEDTF('0000'), undefined, { minYear: 1 }); bad.push('typed too early'); } catch (e) { if (!/the value/.test((e as Error).message)) bad.push('typed message'); }
			return bad;
		}, MIN_YEAR_RANGES);
		expect(out).toEqual([]);
	});
});

test.describe('HistoricalDateInput clampMinYear (#423)', () => {
	test('a date that straddles minYear is kept with its range from minYear; one wholly before it is still an error', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, name: true }, { props: { minYear: 1, clampMinYear: true } });
		const input = field(h);
		await input.fill('1st century');
		expect(await value(h)).toBe('00XX');
		expect(await valid(h)).toBe(true);
		await expect(preview(h)).toHaveText('Understood as: 1st century (1–99)');
		await input.fill('000X');
		expect(await value(h)).toBe('000X');
		await expect(preview(h)).toHaveText('Understood as: 0s (1–9)');
		await input.fill('0000');
		expect(await value(h)).toBeUndefined();
		expect(await valid(h)).toBe(false);
		await input.blur();
		await expect(h.stage.locator('.tr-hint')).toHaveText('0000 is too early: the earliest year accepted is 1.');
		// without clampMinYear the century is refused, as in 1.86
		await h.mount('HistoricalDateInput', { label: true }, { props: { minYear: 1 } });
		await field(h).fill('1st century');
		expect(await valid(h)).toBe(false);
	});

	test('a stored value: one that straddles is valid under clampMinYear, one wholly before is flagged', async ({ h }) => {
		await h.mount('HistoricalDateInput', { label: true, value: '00XX' }, { props: { minYear: 1, clampMinYear: true } });
		expect(await valid(h)).toBe(true);
		await expect(field(h)).toHaveValue('1st century');
		await h.mount('HistoricalDateInput', { label: true, value: '00XX' }, { props: { minYear: 1 } });
		expect(await valid(h)).toBe(false);
		await h.mount('HistoricalDateInput', { label: true, value: '0000' }, { props: { minYear: 1, clampMinYear: true } });
		expect(await valid(h)).toBe(false);
		expect(await field(h).evaluate((el: HTMLInputElement) => el.validationMessage)).toBe('0000 is too early: the earliest year accepted is 1.');
		// an approximate stored value: its span starts at minYear
		await h.mount('HistoricalDateInput', { label: true, value: '1852~' }, { props: { minYear: 1850, clampMinYear: true } });
		await expect(preview(h)).toHaveText('Understood as: about 1852 (1850–1857)');
	});
});
