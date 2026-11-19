/**
 * Pure formatters behind PhoneInput, CurrencyInput and CardInput. Each `edit*` takes the text a user just produced and the caret,
 * and returns the display text, the caret and the parsed value (see mask.ts for why the caret survives). Nothing here logs, stores or sends data.
 */
import { reformat, type EditDirection } from './mask.js';

/** What an edit of a formatted field produces. */
export type FormattedEdit<V> = { text: string; caret: number; value: V };

const isDigit = (ch: string) => ch >= '0' && ch <= '9';

// ───────────── phone

/** Groups national digits in the North American way: `(555) 123-4567`. */
export function formatNanp(d: string): string {
	if (!d) return '';
	if (d.length <= 3) return `(${d}`;
	if (d.length <= 6) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
	return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 10)}`;
}

/** Groups digits by three, the last group taking the rest: `207 183 8750`. For numbers outside the North American plan. */
export function formatGeneric(d: string): string {
	return [d.slice(0, 3), d.slice(3, 6), d.slice(6, 9), d.slice(9)].filter(Boolean).join(' ');
}

/** Whether `text` is typed as an international number (its first non-space character is `+`). */
export const isInternational = (text: string) => text.trimStart().startsWith('+');

/** The display text for the digits `d` of a number typed `international`ly or nationally under the calling code `country`. */
export function formatPhoneDigits(d: string, international: boolean, country = '1'): string {
	if (international) {
		const digits = d.slice(0, 15);
		if (!digits) return '+';
		return digits[0] === '1' ? '+1' + (digits.length > 1 ? ' ' + formatNanp(digits.slice(1, 11)) : '') : '+' + formatGeneric(digits);
	}
	return country === '1' ? formatNanp(d.slice(0, 10)) : formatGeneric(d.slice(0, 15));
}

/** The E.164 value (`+15551234567`, or `''` when there are no digits) for digits `d` typed `international`ly or nationally under `country`. */
export function phoneValue(d: string, international: boolean, country = '1'): string {
	const digits = country === '1' && !international ? d.slice(0, 10) : d.slice(0, 15);
	return digits ? '+' + (international ? '' : country) + digits : '';
}

/** The display text for an E.164 `value`: the number is shown nationally when it starts with the calling code `country`, internationally otherwise. */
export function phoneText(value: string | null | undefined, country = '1'): string {
	const d = (value ?? '').replace(/\D/g, '');
	if (!d) return '';
	if (d.startsWith(country)) return formatPhoneDigits(d.slice(country.length), false, country);
	return formatPhoneDigits(d, true, country);
}

/** Re-formats an edit of a phone field (see {@link reformat}); `value` is E.164. */
export function editPhone(text: string, caret: number, country = '1', prev?: string, dir?: EditDirection): FormattedEdit<string> {
	const intl = isInternational(text);
	const r = reformat(text, caret, (sig) => formatPhoneDigits(sig, intl, country), isDigit, prev, dir);
	const d = r.text.replace(/\D/g, '');
	// a lone "+" has no digit to put the caret after
	return { text: r.text, caret: r.text === '+' ? 1 : r.caret, value: phoneValue(d, intl, country) };
}

// ───────────── currency

/** The separators and precision of a locale and currency. */
export type CurrencyInfo = { group: string; decimal: string; fraction: number; locale: string; currency: string };

const infoCache = new Map<string, CurrencyInfo>();

/** Reads the decimal and group separators and the number of minor-unit digits from `Intl`. */
export function currencyInfo(locale = 'en-US', currency = 'USD'): CurrencyInfo {
	const key = `${locale}|${currency}`;
	let info = infoCache.get(key);
	if (!info) {
		const nf = new Intl.NumberFormat(locale, { style: 'currency', currency });
		const parts = new Intl.NumberFormat(locale, { style: 'currency', currency, minimumFractionDigits: 2 }).formatToParts(-1234567.5);
		const find = (t: string) => parts.find((p) => p.type === t)?.value;
		info = { group: find('group')!, decimal: find('decimal')!, fraction: nf.resolvedOptions().maximumFractionDigits!, locale, currency };
		infoCache.set(key, info);
	}
	return info;
}

/** The full display of `value` in the locale's currency format (`$1,234.50`), or `''` for `null`. */
export function formatCurrency(value: number | null | undefined, locale = 'en-US', currency = 'USD'): string {
	return value == null || Number.isNaN(value) ? '' : new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
}

/** The text of `value` while it is being edited: grouped digits with the locale's decimal separator and no symbol (`1,234.5`). */
export function currencyEditText(value: number | null | undefined, info: CurrencyInfo): string {
	if (value == null || Number.isNaN(value)) return '';
	return new Intl.NumberFormat(info.locale, { minimumFractionDigits: 0, maximumFractionDigits: info.fraction }).format(value).replace(/[−‒-—]/g, '-');
}

/** Reads edit text (as produced by {@link editCurrency}) back into a number, or `null` when it holds no number. */
export function parseCurrency(text: string, info: CurrencyInfo): number | null {
	let s = text.replaceAll(info.group, '').replace(/[−‒-—]/g, '-').replace(/\s/g, '');
	s = s.split(info.decimal).join('.');
	if (!/\d/.test(s)) return null;
	const n = Number(s);
	return Number.isNaN(n) ? null : n;
}

/** Re-formats an edit of a currency field: digits grouped live, one decimal separator, at most the currency's minor digits. `.` also types the decimal separator where that is not the group separator. */
export function editCurrency(text: string, caret: number, info: CurrencyInfo, allowNegative = true, prev?: string, dir?: EditDirection): FormattedEdit<number | null> {
	const dotIsDecimal = info.decimal !== '.' && info.group !== '.' && info.fraction > 0;
	const isSig = (ch: string) => isDigit(ch) || ch === '-' || ch === '−' || ch === info.decimal || (dotIsDecimal && ch === '.');
	const nf = new Intl.NumberFormat(info.locale, { maximumFractionDigits: 0 });
	const format = (sig: string) => {
		const neg = allowNegative && /^[-−]/.test(sig);
		let int = '';
		let frac = '';
		let dec = false;
		for (const ch of sig) {
			if (isDigit(ch)) { if (dec) frac += ch; else int += ch; }
			else if ((ch === info.decimal || (dotIsDecimal && ch === '.')) && !dec && info.fraction > 0) dec = true;
		}
		frac = frac.slice(0, info.fraction);
		const digits = int.replace(/^0+(?=\d)/, '');
		const grouped = digits ? nf.format(BigInt(digits)) : '';
		return (neg ? '-' : '') + grouped + (dec ? info.decimal + frac : '');
	};
	const r = reformat(text, caret, format, (ch) => isSig(ch), prev, dir);
	return { text: r.text, caret: r.caret, value: parseCurrency(r.text, info) };
}

// ───────────── card

/** A card brand the number prefix identifies. `unknown` until enough digits are typed. */
export type CardBrand = 'visa' | 'mastercard' | 'amex' | 'discover' | 'diners' | 'jcb' | 'unionpay' | 'unknown';

type BrandSpec = { brand: CardBrand; label: string; prefix: RegExp; lengths: number[]; groups: number[] };
const BRANDS: BrandSpec[] = [
	{ brand: 'amex', label: 'American Express', prefix: /^3[47]/, lengths: [15], groups: [4, 6, 5] },
	{ brand: 'diners', label: 'Diners Club', prefix: /^(30[0-5]|3095|36|38|39)/, lengths: [14], groups: [4, 6, 4] },
	{ brand: 'jcb', label: 'JCB', prefix: /^35(2[89]|[3-8])/, lengths: [16, 17, 18, 19], groups: [4, 4, 4, 4, 3] },
	{ brand: 'visa', label: 'Visa', prefix: /^4/, lengths: [13, 16, 19], groups: [4, 4, 4, 4, 3] },
	{ brand: 'mastercard', label: 'Mastercard', prefix: /^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, lengths: [16], groups: [4, 4, 4, 4] },
	{ brand: 'discover', label: 'Discover', prefix: /^(6011|65|64[4-9])/, lengths: [16, 17, 18, 19], groups: [4, 4, 4, 4, 3] },
	{ brand: 'unionpay', label: 'UnionPay', prefix: /^62/, lengths: [16, 17, 18, 19], groups: [4, 4, 4, 4, 3] }
];
const UNKNOWN: BrandSpec = { brand: 'unknown', label: '', prefix: /$^/, lengths: [13, 14, 15, 16, 17, 18, 19], groups: [4, 4, 4, 4, 3] };
const specOf = (digits: string) => BRANDS.find((b) => b.prefix.test(digits)) ?? UNKNOWN;

/** The brand the leading digits identify (`'unknown'` when none does). */
export const detectCardBrand = (digits: string): CardBrand => specOf(digits.replace(/\D/g, '')).brand;

/** The display name of a brand (`''` for `unknown`). */
export const cardBrandLabel = (brand: CardBrand): string => BRANDS.find((b) => b.brand === brand)?.label ?? '';

/** The Luhn check: whether the digits' check digit is consistent. */
export function luhn(digits: string): boolean {
	let sum = 0;
	let dbl = false;
	for (let i = digits.length - 1; i >= 0; i--) {
		let n = digits.charCodeAt(i) - 48;
		if (dbl) { n *= 2; if (n > 9) n -= 9; }
		sum += n;
		dbl = !dbl;
	}
	return digits.length > 0 && sum % 10 === 0;
}

/** Whether `digits` has a length its brand uses and passes the Luhn check. */
export function cardValid(digits: string): boolean {
	const s = specOf(digits);
	return s.lengths.includes(digits.length) && luhn(digits);
}

/** Groups card digits by the brand's pattern (`4242 4242 4242 4242`, American Express `3782 822463 10005`) and drops digits past the brand's longest length. */
export function formatCard(digits: string): string {
	const s = specOf(digits);
	const d = digits.slice(0, Math.max(...s.lengths));
	const out: string[] = [];
	let i = 0;
	for (const g of s.groups) {
		if (i >= d.length) break;
		out.push(d.slice(i, i + g));
		i += g;
	}
	return out.join(' ');
}

/** Re-formats an edit of a card field; `value` is the digits only. */
export function editCard(text: string, caret: number, prev?: string, dir?: EditDirection): FormattedEdit<string> {
	const r = reformat(text, caret, formatCard, isDigit, prev, dir);
	return { text: r.text, caret: r.caret, value: r.text.replace(/\D/g, '') };
}
