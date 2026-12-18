/** @internal How many decimals a number is written with, also when that is with an exponent (`1e-7` has 7). At most 100, what `toFixed` takes. */
export function decimalsOf(n: number): number {
	const [digits, exponent = '0'] = String(n).split('e');
	return Math.min(100, Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent)));
}

const symbols = new Map<string, { decimal: string; group: string }>();
/** The decimal and group separators of `locale` (en-US: `.` and `,`; de-DE: `,` and `.`; ar-EG: `٫` and `٬`). */
function symbolsOf(locale: string) {
	let sym = symbols.get(locale);
	if (!sym) {
		const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
		// every locale writes 12345.6 with a decimal separator; some (es-ES) do not group four-digit numbers but do five
		sym = { decimal: parts.find((p) => p.type === 'decimal')!.value, group: parts.find((p) => p.type === 'group')?.value ?? '' };
		symbols.set(locale, sym);
	}
	return sym;
}

/** @internal The decimal separator of `locale` (`.` for en-US, `,` for de-DE, `٫` for ar-EG). */
export const decimalSeparator = (locale = 'en-US'): string => symbolsOf(locale).decimal;

/** An integer part grouped by threes with `sep` (a leading 0 is never a group), or ungrouped. */
const intPart = (t: string, sep: string) => /^[-+]?\d*$/.test(t) || new RegExp(`^[-+]?[1-9]\\d{0,2}(?:\\${sep}\\d{3})+$`).test(t);

/**
 * @internal The number typed in `text`, or `NaN`. Either `.` or `,` may be the decimal separator, so `2,5` and `2.5` are both 2.5, and so may the
 * decimal separator of `locale` (`2٫5` in ar-EG). With both `.` and `,` in the text, the last one is the decimal separator and the other must group
 * the whole part in threes (`1.234,5`, `1,234.5`; `1,2.3` is no number). A lone one followed by exactly three digits (`1,000`) is grouping, unless it
 * is the decimal separator of `locale` (in de-DE `1,000` is 1 and `1.000` is 1000). More than one of the same is grouping, in threes (`1,000,000`).
 * A leading 0 is never a group: `0,125` is 0.125. Spaces, apostrophes, underscores and the locale's own group separator between digits are dropped
 * (`1 000`, `1'000`), Arabic-Indic and Persian digits are read as digits, and a typographic minus is a minus.
 */
export function parseDecimal(text: string, locale = 'en-US'): number {
	const sym = symbolsOf(locale);
	let t = text.trim().replace(/[\s'’_]/g, '').replace(/[−‒–—]/g, '-').replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));
	if (sym.group && !'.,'.includes(sym.group)) t = t.replaceAll(sym.group, '');
	if (!'.,'.includes(sym.decimal)) t = t.replaceAll(sym.decimal, '.');
	// the separator that is decimal in this locale, once its own is written as '.'
	const own = sym.decimal === ',' ? ',' : '.';
	if (!t) return NaN;
	const commas = t.split(',').length - 1;
	const dots = t.split('.').length - 1;
	let dec: string | undefined;
	if (commas && dots) {
		dec = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.';
		if (!intPart(t.slice(0, t.lastIndexOf(dec)), dec === ',' ? '.' : ',')) return NaN;
	} else if (commas || dots) {
		const sep = commas ? ',' : '.';
		const grouped = intPart(t, sep); // t holds sep, so only a grouping in threes passes
		if (commas + dots > 1) {
			if (!grouped) return NaN;
		} else if (!grouped || sep === own) dec = sep;
	}
	const group = dec === ',' ? '.' : dec === '.' ? ',' : /[,.]/g;
	t = t.replaceAll(group, '');
	if (dec) t = t.replace(dec, '.');
	return Number(t);
}
