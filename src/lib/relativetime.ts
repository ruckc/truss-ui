export type RelativeTimeOptions = {
	/** The reference instant (a `Date` or epoch ms). Defaults to the current time; pass it for output that must be identical on the server and the client. */
	now?: Date | number;
	/** A BCP 47 locale. Defaults to the runtime's. */
	locale?: string | string[];
	/** `auto` (default) says "yesterday" and "now"; `always` says "1 day ago" and "in 0 seconds". */
	numeric?: 'auto' | 'always';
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
export function relativeTime(value: TimeValue, { now = Date.now(), locale, numeric = 'auto' }: RelativeTimeOptions = {}): string {
	const t = timeOf(value);
	const n = timeOf(now);
	if (Number.isNaN(t) || Number.isNaN(n)) return '';
	const diff = (t - n) / 1000;
	const abs = Math.abs(diff);
	const [, size, unit] = UNITS.find(([limit]) => abs < limit)!;
	// `|| 0` turns -0 into 0: a past instant under a second away reads "now", not "0 seconds ago"
	return new Intl.RelativeTimeFormat(locale, { numeric }).format(Math.trunc(diff / size) || 0, unit);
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

/** How long to wait before the text for `value` can change (a second, then 30 seconds, a minute, an hour), in ms. */
export function relativeRefresh(value: TimeValue, now: Date | number = Date.now()): number {
	const abs = Math.abs(timeOf(value) - timeOf(now)) / 1000;
	return abs < MIN ? 1000 : abs < HOUR ? 30_000 : abs < DAY ? 60_000 : 3_600_000;
}
