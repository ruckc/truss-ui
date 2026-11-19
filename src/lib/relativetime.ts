export type RelativeTimeOptions = {
	/** The reference instant (a `Date` or epoch ms). Defaults to the current time; pass it for output that must be identical on the server and the client. */
	now?: Date | number;
	/** A BCP 47 locale. Defaults to the runtime's. */
	locale?: string | string[];
	/** `auto` (default) says "yesterday" and "now"; `always` says "1 day ago" and "in 0 seconds". */
	numeric?: 'auto' | 'always';
	/** `long` (default) is "3 days ago". `narrow` is the compact largest unit alone ("now", "5m", "3h", "2d", "3w", "2mo", "1y"), the same for the past and the future. */
	style?: 'long' | 'narrow';
};

/** A date, epoch ms or anything `Date` parses (an ISO string). */
export type TimeValue = Date | number | string;

const MIN = 60, HOUR = 3600, DAY = 86400;
const UNITS: [limit: number, size: number, unit: Intl.RelativeTimeFormatUnit][] = [
	[MIN, 1, 'second'],
	[HOUR, MIN, 'minute'],
	[DAY, HOUR, 'hour'],
	[7 * DAY, DAY, 'day'],
	[30 * DAY, 7 * DAY, 'week'],
	[365 * DAY, 30 * DAY, 'month'],
	[Infinity, 365 * DAY, 'year']
];

/** The epoch ms of `value`, or `NaN` when it is not a valid date. */
export const timeOf = (value: TimeValue | null | undefined): number => (value == null ? NaN : value instanceof Date ? value.getTime() : new Date(value).getTime());

/**
 * "3 days ago" / "in 2 hours": the largest unit the difference fills (seconds below a minute, then minutes, hours, days, weeks, months, years),
 * truncated toward zero so "59 minutes" never rounds up to "60 minutes". Returns `''` for an invalid date.
 */
export function relativeTime(value: TimeValue, { now = Date.now(), locale, numeric = 'auto', style = 'long' }: RelativeTimeOptions = {}): string {
	const t = timeOf(value);
	const n = timeOf(now);
	if (Number.isNaN(t) || Number.isNaN(n)) return '';
	const diff = (t - n) / 1000;
	const abs = Math.abs(diff);
	if (style === 'narrow') return narrow(diff, locale);
	const [, size, unit] = UNITS.find(([limit]) => abs < limit)!;
	// `|| 0` turns -0 into 0: a past instant under a second away reads "now", not "0 seconds ago"
	return new Intl.RelativeTimeFormat(locale, { numeric }).format(Math.trunc(diff / size) || 0, unit);
}

/**
 * The compact form: the largest unit the difference fills, truncated, from `Intl.NumberFormat` narrow unit forms ("5m", "3h", "2d" in English; "5 Min." in German),
 * and the locale's own "now" under a minute. English narrow months and minutes are both "m", so a month whose text collides with the minute's is written "mo".
 */
function narrow(diff: number, locale?: string | string[]): string {
	const abs = Math.abs(diff);
	if (abs < MIN) return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(0, 'second');
	const [, size, unit] = UNITS.slice(1).find(([limit]) => abs < limit)!;
	const n = Math.trunc(abs / size);
	const fmt = (u: Intl.RelativeTimeFormatUnit) => new Intl.NumberFormat(locale, { style: 'unit', unit: u, unitDisplay: 'narrow' });
	const out = fmt(unit).format(n);
	if (unit !== 'month' || fmt('minute').format(n) !== out) return out;
	return fmt(unit).formatToParts(n).map((p) => (p.type === 'unit' ? 'mo' : p.value)).join('');
}

/**
 * The absolute date and time with a zone name, e.g. "Nov 14, 2026, 09:30 AM EST". `utc` pins the zone (and, with no `locale`, `en-US`),
 * which makes the result identical on every machine: it is what the server and the first client render show.
 */
export function absoluteTime(value: TimeValue, locale?: string | string[], utc = false): string {
	const t = timeOf(value);
	if (Number.isNaN(t)) return '';
	return new Intl.DateTimeFormat(utc ? (locale ?? 'en-US') : locale, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: utc ? 'UTC' : undefined, timeZoneName: 'short' }).format(t);
}

/** How long to wait before the text for `value` can change (a second, then 30 seconds, a minute, an hour), in ms. The narrow style stays "now" until the minute, so it waits for that. */
export function relativeRefresh(value: TimeValue, now: Date | number = Date.now(), style: 'long' | 'narrow' = 'long'): number {
	const abs = Math.abs(timeOf(value) - timeOf(now)) / 1000;
	if (style === 'narrow' && abs < MIN) return Math.ceil((MIN - abs) * 1000) + 50;
	return abs < MIN ? 1000 : abs < HOUR ? 30_000 : abs < DAY ? 60_000 : 3_600_000;
}
