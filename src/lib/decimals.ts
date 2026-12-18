/** @internal How many decimals a number is written with, also when that is with an exponent (`1e-7` has 7). At most 100, what `toFixed` takes. */
export function decimalsOf(n: number): number {
	const [digits, exponent = '0'] = String(n).split('e');
	return Math.min(100, Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent)));
}

const seps = new Map<string, string>();
/** @internal The decimal separator of `locale` (`.` for en-US, `,` for de-DE). */
export function decimalSeparator(locale = 'en-US'): string {
	let d = seps.get(locale);
	if (d === undefined) {
		d = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')!.value; // every locale writes 1.5 with one
		seps.set(locale, d);
	}
	return d;
}

/**
 * @internal The number typed in `text`, or `NaN`. Either `.` or `,` may be the decimal separator, so `2,5` and `2.5` are both 2.5. With both in the
 * text, the last one is the decimal separator (`1.234,5`, `1,234.5`). A lone one followed by exactly three digits (`1,000`) is grouping, unless it is
 * the decimal separator of `locale` (in de-DE `1,000` is 1 and `1.000` is 1000). More than one of the same is grouping, in threes (`1,000,000`). A leading 0 is never a group: `0,125` is 0.125.
 * Spaces, apostrophes and underscores between digits are dropped (`1 000`, `1'000`), and a typographic minus is a minus.
 */
export function parseDecimal(text: string, locale?: string): number {
	let t = text.trim().replace(/[\s'’_]/g, '').replace(/[−‒–—]/g, '-');
	if (!t) return NaN;
	const commas = t.split(',').length - 1;
	const dots = t.split('.').length - 1;
	let dec: string | undefined;
	if (commas && dots) dec = t.lastIndexOf(',') > t.lastIndexOf('.') ? ',' : '.';
	else if (commas || dots) {
		const sep = commas ? ',' : '.';
		const grouped = new RegExp(`^[-+]?[1-9]\\d{0,2}(?:\\${sep}\\d{3})+$`).test(t);
		if (commas + dots > 1) {
			if (!grouped) return NaN;
		} else if (!grouped || sep === decimalSeparator(locale)) dec = sep;
	}
	const group = dec === ',' ? '.' : dec === '.' ? ',' : /[,.]/g;
	t = t.replaceAll(group, '');
	if (dec) t = t.replace(dec, '.');
	return Number(t);
}
