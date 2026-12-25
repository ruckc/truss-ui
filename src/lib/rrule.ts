/**
 * RFC 5545 recurrence rules (#357): parse, write, describe and expand them, on a server or in a browser.
 *
 * Plain TypeScript with no Svelte import and no runtime dependency, published as `@ruckc/truss-ui/rrule`, so a job scheduler can
 * import it in Node: `import { nextOccurrences } from '@ruckc/truss-ui/rrule'`. Time zones come from `Intl.DateTimeFormat` (the
 * runtime's own zone data), not from a bundled database.
 *
 * **The value is the RFC 5545 text.** `RRuleInput` binds, posts and stores a string of two lines:
 *
 * ```
 * DTSTART;TZID=America/New_York:20261209T070000
 * RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR
 * ```
 *
 * That is what a form submits, what a database column holds and what other iCalendar tools read, so nothing has to agree on a
 * second format. {@link parseRRule} turns it into a typed {@link RRule} and {@link formatRRule} writes one back; every function
 * here takes either shape.
 *
 * Supported: `FREQ` MINUTELY, HOURLY, DAILY, WEEKLY, MONTHLY and YEARLY (#407), with `INTERVAL`, `BYMONTH`, `BYDAY` (ordinals such
 * as `2TU` or `-1FR` with MONTHLY and YEARLY only), `BYMONTHDAY` (not with WEEKLY), `BYHOUR`, `BYMINUTE`, `COUNT`, `UNTIL` and `WKST`.
 * `DTSTART` carries a `TZID` or is UTC (`Z`). Anything else (BYSETPOS, BYWEEKNO, BYYEARDAY, EXDATE, a floating DTSTART...) throws an
 * {@link RRuleError} that names it: a rule is never half understood. So does a rule that can never occur
 * (`FREQ=HOURLY;INTERVAL=2;BYHOUR=1` from midnight, `BYMONTH=2;BYMONTHDAY=30`).
 *
 * Reading the text:
 * - Names, parameters and values are case-insensitive, and spaces around `;` and `=` are ignored. A `TZID` may be quoted and is
 *   kept in the runtime's canonical spelling (`america/new_york` becomes `America/New_York`).
 * - `DTSTART;TZID=UTC:20261209T070000` reads as the zone `UTC`, which {@link formatRRule} writes as `DTSTART:20261209T070000Z`:
 *   the same instants, in the shorter form.
 * - Folded lines (RFC 5545 §3.1: a long line continued on the next, which starts with a space) are not supported and throw.
 *
 * Semantics worth knowing:
 * - Every frequency follows the wall clock of the zone, as python-dateutil, rrule.js and libical do: "07:00 America/New_York"
 *   stays 07:00 across daylight saving, and HOURLY and MINUTELY step the local time ("every 6 hours" from midnight is 00:00,
 *   06:00, 12:00 and 18:00 local, also on the day the clocks change, when two runs are 5 or 7 hours apart).
 * - A local time that happens twice (the autumn overlap) is the first of the two (01:30 EDT, not 01:30 EST).
 * - A local time that does not exist (the spring gap) is moved forward by the length of the gap (02:30 becomes 03:30 EDT), the
 *   way RFC 5545 §3.3.5 reads a DATE-TIME in a gap. That is a deliberate deviation from §3.3.10, which says such a recurrence
 *   instance MUST be ignored and not counted: a scheduled job should run late rather than not at all. The moved occurrence counts
 *   toward `COUNT`; when it lands on an occurrence that exists anyway (HOURLY 02:30 moved onto 03:30) the two are one run,
 *   counted once.
 * - DTSTART anchors the rule and is the first occurrence only when it matches the rule (as in python-dateutil): a WEEKLY
 *   `BYDAY=MO` rule whose DTSTART is a Sunday starts on the Monday after. `COUNT` counts the occurrences from DTSTART on.
 * - `BYMONTHDAY=31` skips the months that have no 31st, and `BYDAY=5FR` the months with four Fridays, as RFC 5545 says: a date that
 *   does not exist is ignored, never rolled over. So a YEARLY rule on February 29 (from DTSTART, or `BYMONTH=2;BYMONTHDAY=29`) occurs
 *   in leap years only.
 * - YEARLY, as RFC 5545 expands it: without `BYMONTH`, `BYMONTHDAY` or `BYDAY` it repeats the month and day of DTSTART. `BYMONTH`
 *   picks the months (`BYMONTH=3,9` with the day of DTSTART: every March and September). `BYMONTHDAY` and `BYDAY` pick days in those
 *   months, or in every month without `BYMONTH`. An ordinal `BYDAY` counts in the month with `BYMONTH` (`BYMONTH=11;BYDAY=4TH`, US
 *   Thanksgiving) and in the whole year without it (`BYDAY=20MO`, from 1 to 53 or -1 to -53). With both `BYMONTHDAY` and `BYDAY`,
 *   a day must match both.
 * - `BYMONTH` on DAILY, WEEKLY, MONTHLY, HOURLY and MINUTELY rules is a limit: only the occurrences in those months
 *   (`FREQ=WEEKLY;BYDAY=SA;BYMONTH=6,7,8` is every Saturday in summer).
 * - Expansion is cheap and bounded: MINUTELY and HOURLY are expanded a day at a time (never minute by minute), and a rule that
 *   finds no occurrence in a whole 400-year calendar cycle of periods (400 years for YEARLY) throws an {@link RRuleError} instead of searching forever.
 *
 * @module
 */

/** How often the rule repeats (`FREQ`). */
export type RRuleFrequency = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';
/** A day of the week, as RFC 5545 writes it. */
export type RRuleWeekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';
/**
 * One `BYDAY` entry: a weekday, and with MONTHLY or YEARLY an optional ordinal `n`: 1 to 5 from the start of the month, -1 to -5 from
 * its end (MONTHLY, and YEARLY with `byMonth`), or 1 to 53 and -1 to -53 in the whole year (YEARLY without `byMonth`).
 */
export type RRuleByDay = { day: RRuleWeekday; n?: number };

/** A parsed recurrence rule. {@link formatRRule} writes it as RFC 5545 text; {@link parseRRule} reads that text back into this shape. */
export type RRule = {
	/** Wall-clock start in `tzid`, `YYYY-MM-DDTHH:MM:SS` (no offset). It anchors the rule: its time is the default time of day, its weekday and day of the month the defaults of WEEKLY and MONTHLY, its month and day those of YEARLY. */
	dtstart: string;
	/** IANA time zone of `dtstart` and of every occurrence, e.g. `America/New_York`. `UTC` is written as a `Z` DTSTART. */
	tzid: string;
	freq: RRuleFrequency;
	/** Every `interval` periods (default 1), 1 to 2147483647. */
	interval?: number;
	/** Months, 1 (January) to 12 (not empty). With YEARLY the months of each year it occurs in; with any other frequency a limit (only the occurrences in these months). */
	byMonth?: number[];
	/** Weekdays (not empty: leave it out instead). */
	byDay?: RRuleByDay[];
	/** Days of the month, 1 to 31, or -1 (the last day) to -31 (not empty). */
	byMonthDay?: number[];
	/** Hours of the day, 0 to 23 (not empty). */
	byHour?: number[];
	/** Minutes of the hour, 0 to 59 (not empty). */
	byMinute?: number[];
	/** Stop after this many occurrences (counted from `dtstart`), 1 to 2147483647. Not together with `until`. */
	count?: number;
	/** Last possible occurrence (inclusive), a `Date`. Written as UTC (`UNTIL=20261231T235959Z`). */
	until?: Date;
	/** First day of the week (default `MO`): where a WEEKLY rule with an `interval` above 1 starts counting its weeks. */
	wkst?: RRuleWeekday;
};

/** A rule (or an option) this module cannot read, write or expand. The message names the offending part. */
export class RRuleError extends Error {
	override name = 'RRuleError';
}

/** The weekdays in RFC 5545 order, Monday first. */
export const WEEKDAYS: readonly RRuleWeekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FREQS: readonly RRuleFrequency[] = ['MINUTELY', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY', 'YEARLY'];
const FREQ_LIST = 'MINUTELY, HOURLY, DAILY, WEEKLY, MONTHLY or YEARLY';
const UNSUPPORTED = ['BYSECOND', 'BYYEARDAY', 'BYWEEKNO', 'BYSETPOS', 'RSCALE', 'SKIP'];
const DAY = 86_400_000;
/** Largest COUNT and INTERVAL. */
const MAX = 2_147_483_647;
/** Most occurrences {@link nextOccurrences} returns. */
const MAX_LIST = 10_000;
/** Days in the 400-year Gregorian cycle: after that many, weekdays and month days repeat. */
const CYCLE_DAYS = 146_097;
/** Weeks in the 400-year Gregorian cycle (exactly 146097 / 7). */
const CYCLE_WEEKS = 20_871;
/** The last local day (days since 1970) whose neighbourhood a `Date` can still hold. */
const LAST_DAY = 99_999_980;
/** No zone is more than 14 hours ahead of UTC (or 12 behind). */
const EARLY = 14 * 3_600_000;

// ───────────────────────────── calendar arithmetic (proleptic Gregorian, through Date.UTC)

/** [year, month 1-12, day, hour, minute, second] */
type Fields = number[];
const utcOf = (f: Fields) => Date.UTC(f[0], f[1] - 1, f[2], f[3], f[4], f[5]);
const dayNo = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY;
const ymd = (n: number): Fields => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
/** 0 = Monday ... 6 = Sunday */
const weekdayOf = (n: number) => (((n + 3) % 7) + 7) % 7; // 1970-01-01 was a Thursday
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const p2 = (n: number) => String(n).padStart(2, '0');
const mod = (a: number, n: number) => ((a % n) + n) % n;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const sortNum = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);
/** A real calendar date and time (no 24:00, no February 30th). */
const validFields = (f: Fields) => f[1] >= 1 && f[1] <= 12 && f[2] >= 1 && f[2] <= daysIn(f[0], f[1]) && f[3] <= 23 && f[4] <= 59 && f[5] <= 59;

// ───────────────────────────── time zones, through Intl only

const zones = new Map<string, [wall: Intl.DateTimeFormat, offset: Intl.DateTimeFormat]>();
function zone(tz: string): [Intl.DateTimeFormat, Intl.DateTimeFormat] {
	let f = zones.get(tz);
	if (!f) {
		try {
			f = [
				new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }),
				new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' })
			];
		} catch {
			throw new RRuleError(`Unknown time zone "${tz}"`);
		}
		zones.set(tz, f);
	}
	return f;
}
/** The runtime's spelling of a zone name (`america/new_york` → `America/New_York`). */
const canonical = (tz: string) => zone(tz)[0].resolvedOptions().timeZone;
/** The wall clock of `tz` at instant `ms`. */
function wall(ms: number, tz: string): Fields {
	const p: Record<string, number> = {};
	for (const { type, value } of zone(tz)[0].formatToParts(ms)) p[type] = +value;
	return [p.year, p.month, p.day, p.hour % 24, p.minute, p.second];
}
/** UTC offset of `tz` at `ms`, in ms (local = UTC + offset), read from the `GMT-04:56:02` the runtime writes. */
function offset(ms: number, tz: string): number {
	const m = /([+-])(\d\d):(\d\d)(?::(\d\d))?/.exec(zone(tz)[1].format(ms));
	return m ? (m[1] === '-' ? -1 : 1) * ((+m[2] * 60 + +m[3]) * 60 + +(m[4] ?? 0)) * 1000 : 0;
}

/**
 * The change of offset of `tz` in week `w` (between the samples at 7-day boundaries, 14 hours early), if any: its first instant,
 * the offset before and the offset after. Found once per zone and week (by bisection, to the second) and kept, so expanding a
 * rule over decades calls Intl about once a week of it, and not at all the second time. Assumes a zone does not change its
 * offset and change it back within a week, which no zone does.
 */
const changes = new Map<string, Map<number, [at: number, before: number, after: number] | null>>();
const samples = new Map<string, Map<number, number>>();
function sampled(tz: string, w: number): number {
	let s = samples.get(tz);
	if (!s) samples.set(tz, (s = new Map()));
	let o = s.get(w);
	if (o === undefined) s.set(w, (o = offset(w * 7 * DAY - EARLY, tz)));
	return o;
}
function change(tz: string, w: number): [number, number, number] | null {
	let c = changes.get(tz);
	if (!c) changes.set(tz, (c = new Map()));
	let found = c.get(w);
	if (found === undefined) {
		const before = sampled(tz, w), after = sampled(tz, w + 1);
		let lo = w * 7 * DAY - EARLY, hi = lo + 7 * DAY;
		if (before !== after)
			while (hi - lo > 1000) {
				const mid = lo + Math.floor((hi - lo) / 2000) * 1000;
				if (offset(mid, tz) === before) lo = mid;
				else hi = mid;
			}
		c.set(w, (found = before === after ? null : [hi, before, after]));
	}
	return found;
}

/**
 * Turns the wall-clock times of local day `d` (as `utcOf` milliseconds) into instants. A time that happens twice is the first
 * of the two; a time in a gap moves forward by the gap (RFC 5545 §3.3.5). A day without a change of offset near it gives that
 * offset (instant = time - offset) instead of a function.
 */
function converter(tz: string, d: number): number | ((t: number) => number) {
	// whatever the offset, the local day lies inside (lo, hi]
	const lo = d * DAY - EARLY, hi = (d + 3) * DAY - EARLY;
	let o = sampled(tz, Math.floor(d / 7));
	for (let w = Math.floor(d / 7); w < Math.ceil((d + 3) / 7); w++) {
		const c = change(tz, w);
		if (c && c[0] > lo && c[0] <= hi) {
			const [at, before, after] = c;
			// in a gap neither reading is valid, and `t - before` moves the time forward by the gap
			return (t) => (t - before >= at && t - after >= at ? t - after : t - before);
		}
		if (c && c[0] <= lo) o = c[2];
	}
	return o;
}
/** The instant of a wall-clock time in `tz` (see {@link converter}). */
const instant = (f: Fields, tz: string) => at(converter(tz, dayNo(f[0], f[1], f[2])), utcOf(f));
const at = (c: number | ((t: number) => number), t: number) => (typeof c === 'number' ? t - c : c(t));

// ───────────────────────────── text

function intList(key: string, v: string, lo: number, hi: number, zero = true): number[] {
	return v.split(',').map((raw) => {
		const s = raw.trim(), n = /^[+-]?\d{1,4}$/.test(s) ? Number(s) : NaN;
		if (!(n >= lo && n <= hi && (zero || n !== 0))) throw new RRuleError(`${key}=${v}: "${s}" is not a whole number from ${lo} to ${hi}${zero ? '' : ' (not 0)'}`);
		return n;
	});
}
function whole(key: string, v: string): number {
	if (!/^\d+$/.test(v) || +v < 1 || +v > MAX) throw new RRuleError(`${key}=${v} must be a whole number from 1 to ${MAX}`);
	return +v;
}
function weekday(key: string, v: string): RRuleWeekday {
	if (!WEEKDAYS.includes(v as RRuleWeekday)) throw new RRuleError(`${key}=${v}: not a weekday (MO, TU, WE, TH, FR, SA, SU)`);
	return v as RRuleWeekday;
}
const DT = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/;
function compact(dtstart: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dtstart);
	if (!m || !validFields([+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)])) throw new RRuleError(`dtstart "${dtstart}" is not a local date-time like 2026-12-09T07:00:00`);
	return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${m[6] ?? '00'}`;
}
const local = (f: Fields) => `${f[0]}-${p2(f[1])}-${p2(f[2])}T${p2(f[3])}:${p2(f[4])}:${p2(f[5])}`;
const fieldsOf = (dtstart: string): Fields => { const c = compact(dtstart); return [+c.slice(0, 4), +c.slice(4, 6), +c.slice(6, 8), +c.slice(9, 11), +c.slice(11, 13), +c.slice(13, 15)]; };
const zulu = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

/**
 * Reads RFC 5545 text (`DTSTART` and `RRULE` lines, separated by `\n` or `\r\n`) into an {@link RRule}.
 * Throws an {@link RRuleError} for a missing, repeated or floating `DTSTART`, a missing or repeated `RRULE`, a folded line, any
 * part outside the supported subset (named in the message), values out of range, impossible dates, and a rule that can never
 * occur.
 */
export function parseRRule(text: string): RRule {
	let dtstart: string | undefined, tzid = '', rrule: string | undefined;
	for (const raw of String(text).trim().split(/\r?\n/)) {
		const line = raw.trim();
		if (!line) continue;
		if (line !== raw.trimEnd()) throw new RRuleError(`Folded lines are not supported: join the line starting "${line.slice(0, 20)}" to the line before it`);
		const m = /^([A-Za-z-]+)\s*((?:;[^:]*)?):(.*)$/.exec(line);
		if (!m) throw new RRuleError(`Cannot read the line "${line}"`);
		const name = m[1].toUpperCase();
		if (name === 'RRULE') {
			if (rrule !== undefined) throw new RRuleError('The text has two RRULE lines (only one is supported)');
			rrule = m[3];
		} else if (name !== 'DTSTART') throw new RRuleError(`${name} is not supported (only DTSTART and RRULE lines)`);
		else {
			if (dtstart !== undefined) throw new RRuleError('The text has two DTSTART lines');
			for (const param of m[2].split(';').slice(1)) {
				const [k, v = ''] = param.split('=').map((s) => s.trim());
				if (k.toUpperCase() === 'TZID' && v) tzid = canonical(v.replace(/^"(.*)"$/, '$1'));
				else if (k.toUpperCase() !== 'VALUE' || v.toUpperCase() !== 'DATE-TIME') throw new RRuleError(`DTSTART parameter "${param.trim()}" is not supported (only TZID)`);
			}
			const d = DT.exec(m[3].trim());
			if (!d?.[4]) throw new RRuleError(`DTSTART "${m[3].trim()}" must be a date-time like 20261209T070000`);
			if (d[7] && tzid) throw new RRuleError('DTSTART cannot have both a TZID and a UTC "Z" time');
			if (!d[7] && !tzid) throw new RRuleError('DTSTART needs a TZID (DTSTART;TZID=America/New_York:20261209T070000) or a UTC time ending in Z: floating times are not supported');
			if (d[7]) tzid = 'UTC';
			dtstart = `${d[1]}-${d[2]}-${d[3]}T${d[4]}:${d[5]}:${d[6]}`;
		}
	}
	if (rrule === undefined) throw new RRuleError('The text has no RRULE line');
	if (dtstart === undefined) throw new RRuleError('The text has no DTSTART line');
	const rule = { dtstart, tzid } as RRule;
	const seen = new Set<string>();
	let until: string | undefined, byDay: string | undefined;
	for (const part of rrule.split(';').map((p) => p.trim()).filter(Boolean)) {
		const eq = part.indexOf('=');
		const key = part.slice(0, eq).trim().toUpperCase(), v = part.slice(eq + 1).trim().toUpperCase();
		if (eq < 1 || !v) throw new RRuleError(`RRULE part "${part}" is not KEY=VALUE`);
		if (seen.has(key)) throw new RRuleError(`RRULE has ${key} twice`);
		seen.add(key);
		if (key === 'FREQ') {
			if (!FREQS.includes(v as RRuleFrequency)) throw new RRuleError(`FREQ=${v} is not supported (${FREQ_LIST})`);
			rule.freq = v as RRuleFrequency;
		} else if (key === 'INTERVAL') rule.interval = whole(key, v);
		else if (key === 'COUNT') rule.count = whole(key, v);
		else if (key === 'UNTIL') until = v;
		else if (key === 'WKST') rule.wkst = weekday(key, v);
		else if (key === 'BYHOUR') rule.byHour = intList(key, v, 0, 23);
		else if (key === 'BYMINUTE') rule.byMinute = intList(key, v, 0, 59);
		else if (key === 'BYMONTHDAY') rule.byMonthDay = intList(key, v, -31, 31, false);
		else if (key === 'BYMONTH') rule.byMonth = intList(key, v, 1, 12);
		// read once FREQ and BYMONTH are known: they set the range of the ordinals
		else if (key === 'BYDAY') byDay = v;
		else if (UNSUPPORTED.includes(key)) throw new RRuleError(`${key} is not supported (supported: FREQ=${FREQ_LIST} with INTERVAL, BYMONTH, BYDAY, BYMONTHDAY, BYHOUR, BYMINUTE, COUNT, UNTIL and WKST)`);
		else throw new RRuleError(`Unknown RRULE part ${key}`);
	}
	if (!rule.freq) throw new RRuleError('The RRULE has no FREQ');
	if (byDay !== undefined) {
		const most = ordinalRange(rule), v = byDay;
		rule.byDay = v.split(',').map((raw) => {
			const b = /^([+-]?\d{1,2})?([A-Z]{2})$/.exec(raw.trim());
			if (!b) throw new RRuleError(`BYDAY=${v}: "${raw.trim()}" is not a weekday like MO or 2TU`);
			const day = weekday('BYDAY', b[2]);
			return b[1] ? { day, n: intList('BYDAY', b[1], -most, most, false)[0] } : { day };
		});
	}
	if (until) {
		const u = DT.exec(until);
		// a UTC instant as RFC 5545 requires with a TZID; a local time or a whole date is read in the rule's zone (a date includes its whole day)
		const f = u ? [+u[1], +u[2], +u[3], ...(u[4] ? [+u[4], +u[5], +u[6]] : [23, 59, 59])] : [];
		if (!u || !validFields(f)) throw new RRuleError(`UNTIL=${until} is not a valid date or date-time like 20261231T235959Z`);
		rule.until = new Date(u[7] ? utcOf(f) : instant(f, tzid));
	}
	return check(rule);
}

/** The largest ordinal of a `BYDAY` entry: 53 weeks in the whole year (YEARLY without BYMONTH), else 5 in a month. */
const ordinalRange = (r: Pick<RRule, 'freq' | 'byMonth'>) => (r.freq === 'YEARLY' && !r.byMonth ? 53 : 5);

function ints(k: string, a: number[] | undefined, lo: number, hi: number) {
	if (a === undefined) return;
	if (!Array.isArray(a) || !a.length) throw new RRuleError(`${k} is empty or not a list: leave it out instead`);
	for (const n of a) if (!(Number.isInteger(n) && n >= lo && n <= hi && (lo === 0 || n !== 0))) throw new RRuleError(`${k} ${n} is out of range (${lo} to ${hi}${lo ? ', not 0' : ''})`);
}

/** Validates a rule (throws an {@link RRuleError}) and returns it. */
function check(rule: RRule): RRule {
	if (rule.freq === undefined) throw new RRuleError(`freq is missing (${FREQ_LIST})`);
	if (!FREQS.includes(rule.freq)) throw new RRuleError(`freq "${rule.freq}" is not supported (${FREQ_LIST})`);
	compact(rule.dtstart);
	zone(rule.tzid);
	if (rule.count !== undefined && rule.until !== undefined) throw new RRuleError('COUNT and UNTIL cannot both be set');
	ints('interval', rule.interval === undefined ? undefined : [rule.interval], 1, MAX);
	ints('count', rule.count === undefined ? undefined : [rule.count], 1, MAX);
	if (rule.until !== undefined && !(rule.until instanceof Date && !isNaN(+rule.until))) throw new RRuleError(`until ${JSON.stringify(rule.until)} is not a valid Date`);
	ints('byHour', rule.byHour, 0, 23);
	ints('byMinute', rule.byMinute, 0, 59);
	ints('byMonthDay', rule.byMonthDay, -31, 31);
	ints('byMonth', rule.byMonth, 1, 12);
	if (rule.byDay !== undefined && !(Array.isArray(rule.byDay) && rule.byDay.length)) throw new RRuleError('byDay is empty or not a list: leave it out instead');
	for (const b of rule.byDay ?? []) {
		if (!WEEKDAYS.includes(b.day)) throw new RRuleError(`byDay "${b.day}" is not a weekday`);
		if (b.n !== undefined && rule.freq !== 'MONTHLY' && rule.freq !== 'YEARLY') throw new RRuleError(`BYDAY with an ordinal (${b.n}${b.day}) needs FREQ=MONTHLY or FREQ=YEARLY`);
		ints('byDay ordinal', b.n === undefined ? undefined : [b.n], -ordinalRange(rule), ordinalRange(rule));
	}
	if (rule.byMonthDay && rule.freq === 'WEEKLY') throw new RRuleError('BYMONTHDAY cannot be used with FREQ=WEEKLY');
	if (rule.wkst && !WEEKDAYS.includes(rule.wkst)) throw new RRuleError(`wkst "${rule.wkst}" is not a weekday`);
	if (!reachable(rule)) throw new RRuleError(`${line(rule)} from ${rule.dtstart} can never occur: its INTERVAL and its BYMONTH, BYDAY, BYMONTHDAY, BYHOUR and BYMINUTE values never meet`);
	return rule;
}

/**
 * Whether a valid rule can occur at all, as far as a quick look can tell. Steps of INTERVAL from DTSTART reach only some
 * positions of the week (those congruent to the start modulo `gcd(week, interval)`), and month days and ordinal weekdays must
 * share a day in some month the interval reaches. What this does not settle (`BYMONTHDAY=29;BYDAY=MO` is rare, not impossible)
 * is bounded by the expansion's own limit.
 */
function reachable(r: RRule): boolean {
	const s = fieldsOf(r.dtstart), interval = r.interval ?? 1;
	/** The lengths a month (1-12) can have. */
	const lengths = (m: number) => (m === 2 ? [28, 29] : [daysIn(2001, m)]);
	// BYMONTH and BYMONTHDAY must share a real date (BYMONTH=2;BYMONTHDAY=30 never does), whatever the frequency
	if (r.byMonth && r.byMonthDay && !r.byMonth.some((m) => lengths(m).some((len) => r.byMonthDay!.some((d) => Math.abs(d) <= len)))) return false;
	/** Whether a month (1-12) has a day of the rule, with month-scoped ordinals. */
	const monthHas = (m: number) => lengths(m).some((len) => {
		const days = r.byMonthDay?.map((d) => (d > 0 ? d : len + d + 1)) ?? (r.byDay ? range(len).map((d) => d + 1) : [s[2]]);
		return days.some((d) => d >= 1 && d <= len && (!r.byDay || r.byDay.some(({ n }) => !n || (n > 0 ? d > 7 * n - 7 && d <= 7 * n : d > len + 7 * n && d <= len + 7 * n + 7))));
	});
	if (r.freq === 'WEEKLY') return true;
	if (r.freq === 'MONTHLY') {
		const step = gcd(12, interval);
		return range(12).some((m) => mod(m - s[1] + 1, step) === 0 && (!r.byMonth || r.byMonth.includes(m + 1)) && monthHas(m + 1));
	}
	if (r.freq === 'YEARLY') {
		// ordinals counted in the whole year: left to the expansion's limit (BYDAY=53MO is in some years only)
		if (!r.byMonth && r.byDay?.some((b) => b.n)) return true;
		return (r.byMonth ?? (r.byMonthDay || r.byDay ? range(12).map((m) => m + 1) : [s[1]])).some(monthHas);
	}
	// positions in a week of units (days, hours or minutes), counted from Monday 00:00
	const perDay = { DAILY: 1, HOURLY: 24, MINUTELY: 1440 }[r.freq];
	const step = gcd(7 * perDay, interval), first = weekdayOf(dayNo(s[0], s[1], s[2])) * perDay + (r.freq === 'DAILY' ? 0 : r.freq === 'HOURLY' ? s[3] : s[3] * 60 + s[4]);
	for (let u = mod(first, step); u < 7 * perDay; u += step) {
		const x = u % perDay, hour = r.freq === 'HOURLY' ? x : Math.floor(x / 60);
		if (r.byDay && !r.byDay.some((b) => WEEKDAYS.indexOf(b.day) === Math.floor(u / perDay))) continue;
		if (r.freq === 'DAILY' || ((!r.byHour || r.byHour.includes(hour)) && (r.freq === 'HOURLY' || !r.byMinute || r.byMinute.includes(x % 60)))) return true;
	}
	return false;
}

/** The parts of the RRULE line, in the order {@link formatRRule} writes them. */
const line = (rule: RRule) => {
	const parts = [`FREQ=${rule.freq}`];
	if (rule.interval !== undefined) parts.push(`INTERVAL=${rule.interval}`);
	if (rule.count !== undefined) parts.push(`COUNT=${rule.count}`);
	if (rule.until) parts.push(`UNTIL=${zulu(rule.until)}`);
	if (rule.byMonth) parts.push(`BYMONTH=${rule.byMonth.join(',')}`);
	if (rule.byDay) parts.push(`BYDAY=${rule.byDay.map((b) => `${b.n ?? ''}${b.day}`).join(',')}`);
	if (rule.byMonthDay) parts.push(`BYMONTHDAY=${rule.byMonthDay.join(',')}`);
	if (rule.byHour) parts.push(`BYHOUR=${rule.byHour.join(',')}`);
	if (rule.byMinute) parts.push(`BYMINUTE=${rule.byMinute.join(',')}`);
	if (rule.wkst) parts.push(`WKST=${rule.wkst}`);
	return parts.join(';');
};

/** Writes an {@link RRule} as RFC 5545 text: a `DTSTART` line and an `RRULE` line joined by `\n`. Throws an {@link RRuleError} for an invalid rule. */
export function formatRRule(rule: RRule): string {
	check(rule);
	const start = compact(rule.dtstart);
	return [rule.tzid === 'UTC' ? `DTSTART:${start}Z` : `DTSTART;TZID=${rule.tzid}:${start}`, `RRULE:${line(rule)}`].join('\n');
}

const asRule = (rule: RRule | string) => (typeof rule === 'string' ? parseRRule(rule) : check(rule));

// ───────────────────────────── expansion

/** One period of a rule: the first local day it covers, and its local days with their times (minutes of the day, ascending). */
type Period = [first: number, days: [day: number, minutes: number[]][]];

/**
 * The periods of a rule in order, from the one holding local day `from` (or DTSTART's, when that is later). DAILY, HOURLY and
 * MINUTELY periods are single days: HOURLY and MINUTELY step whole days and pick the hours and minutes of each day that the
 * INTERVAL reaches (never minute by minute), jumping over the days it does not reach.
 */
function* periods(r: RRule, s: Fields, from: number): Generator<Period> {
	const interval = r.interval ?? 1, startDay = dayNo(s[0], s[1], s[2]);
	const days = r.byDay && new Set(r.byDay.map((b) => WEEKDAYS.indexOf(b.day)));
	const months = r.byMonth && new Set(r.byMonth);
	const monthDayOk = (d: number) => {
		const [y, m, dd] = ymd(d), dim = daysIn(y, m);
		return r.byMonthDay!.some((x) => x === dd || x === dd - dim - 1);
	};
	const dayOk = (d: number) => {
		if (days && !days.has(weekdayOf(d))) return false;
		if (months && !months.has(ymd(d)[1])) return false;
		return !r.byMonthDay || monthDayOk(d);
	};
	/** The days of the rule in month `m` (1-12) of year `y`, ascending: BYMONTHDAY and BYDAY (ordinals counted in the month), or the day of DTSTART. Dates that do not exist are left out. */
	const inMonth = (y: number, m: number): number[] => {
		const dim = daysIn(y, m), first = dayNo(y, m, 1);
		let list = r.byMonthDay ? r.byMonthDay.map((d) => (d > 0 ? d : dim + d + 1)) : r.byDay ? [] : [s[2]];
		if (r.byDay) {
			const byDay = r.byDay.flatMap(({ day, n }) => {
				const all: number[] = [];
				for (let d = 1 + mod(WEEKDAYS.indexOf(day) - weekdayOf(first), 7); d <= dim; d += 7) all.push(d);
				const i = n! > 0 ? n! - 1 : all.length + n!;
				return !n ? all : i >= 0 && i < all.length ? [all[i]] : [];
			});
			list = r.byMonthDay ? list.filter((d) => byDay.includes(d)) : byDay;
		}
		return sortNum(list.filter((d) => d >= 1 && d <= dim)).map((d) => first + d - 1);
	};
	const hours = r.byHour ?? [s[3]], times = sortNum(hours.flatMap((h) => (r.byMinute ?? [s[4]]).map((m) => h * 60 + m)));
	const skip = (step: number, origin: number) => Math.max(0, Math.floor((from - origin) / step));

	if (r.freq === 'DAILY') {
		for (let d = startDay + skip(interval, startDay) * interval; ; d += interval) yield [d, dayOk(d) ? [[d, times]] : []];
	} else if (r.freq === 'HOURLY' || r.freq === 'MINUTELY') {
		// units are hours or minutes of the local timeline; the rule's are those congruent to DTSTART's (mod interval)
		const hourly = r.freq === 'HOURLY', perDay = hourly ? 24 : 1440, origin = startDay * perDay + (hourly ? s[3] : s[3] * 60 + s[4]);
		const units = hourly ? sortNum(r.byHour ?? range(24)) : sortNum((r.byHour ?? range(24)).flatMap((h) => (r.byMinute ?? range(60)).map((m) => h * 60 + m)));
		// the times (minutes of the day) of one unit
		const minutes = sortNum(r.byMinute ?? [s[4]]), timesOf = (u: number) => (hourly ? minutes.map((m) => u * 60 + m) : [u]);
		// with an interval shorter than a day: the day's times by the residue of its first unit, worked out once
		const residues = new Map<number, number[]>();
		if (interval < perDay) for (const u of units) residues.get(u % interval)?.push(...timesOf(u)) ?? residues.set(u % interval, timesOf(u));
		const has = new Set(units);
		for (let d = Math.max(startDay, from); ; ) {
			const first = mod(origin - d * perDay, interval);
			const hits = interval < perDay ? (residues.get(first) ?? []) : first < perDay && has.has(first) ? timesOf(first) : [];
			yield [d, hits.length && dayOk(d) ? [[d, hits]] : []];
			// with an interval longer than a day, jump to the next day the interval reaches
			d = interval > perDay ? Math.floor(((d + 1) * perDay + mod(origin - (d + 1) * perDay, interval)) / perDay) : d + 1;
		}
	} else if (r.freq === 'WEEKLY') {
		const wkst = WEEKDAYS.indexOf(r.wkst ?? 'MO');
		const weekStart = startDay - mod(weekdayOf(startDay) - wkst, 7);
		const offsets = sortNum([...(days ?? [weekdayOf(startDay)])].map((wd) => mod(wd - wkst, 7)));
		for (let k = skip(7 * interval, weekStart); ; k++) {
			const w = weekStart + k * 7 * interval;
			yield [w, offsets.filter((o) => !months || months.has(ymd(w + o)[1])).map((o) => [w + o, times])];
		}
	} else if (r.freq === 'MONTHLY') {
		const month0 = s[0] * 12 + s[1] - 1, f = from > startDay ? ymd(from) : s;
		for (let k = Math.max(0, Math.floor((f[0] * 12 + f[1] - 1 - month0) / interval)); ; k++) {
			const mi = month0 + k * interval, y = Math.floor(mi / 12), m = (mi % 12) + 1;
			yield [dayNo(y, m, 1), months && !months.has(m) ? [] : inMonth(y, m).map((d) => [d, times])];
		}
	} else {
		// YEARLY: the months of BYMONTH (every month when only days are given, else DTSTART's), or ordinals counted in the whole year
		const year0 = s[0], f = from > startDay ? ymd(from) : s;
		const wide = !r.byMonth && !!r.byDay?.some((b) => b.n);
		const inYear = r.byMonth ? sortNum(r.byMonth) : r.byMonthDay || r.byDay ? range(12).map((m) => m + 1) : [s[1]];
		for (let k = Math.max(0, Math.floor((f[0] - year0) / interval)); ; k++) {
			const y = year0 + k * interval, first = dayNo(y, 1, 1);
			let list: number[];
			if (wide) {
				const end = dayNo(y + 1, 1, 1);
				list = sortNum(r.byDay!.flatMap(({ day, n }) => {
					const all: number[] = [];
					for (let d = first + mod(WEEKDAYS.indexOf(day) - weekdayOf(first), 7); d < end; d += 7) all.push(d);
					const i = n! > 0 ? n! - 1 : all.length + n!;
					return !n ? all : i >= 0 && i < all.length ? [all[i]] : [];
				}));
				if (r.byMonthDay) list = list.filter(monthDayOk);
			} else list = inYear.flatMap((m) => inMonth(y, m));
			yield [first, list.map((d) => [d, times])];
		}
	}
}

/**
 * Every occurrence of `r` (instants in ms) in order, up to `until` (inclusive) and the rule's own COUNT and UNTIL, yielding those
 * after `from`. Without COUNT it starts near `from`; with COUNT it counts from DTSTART on, a day at a time, without yielding.
 */
function* expand(r: RRule, from: number, until: number): Generator<number> {
	const tz = r.tzid, s = fieldsOf(r.dtstart), start = instant(s, tz), interval = r.interval ?? 1;
	const end = Math.min(until, r.until ? +r.until : Infinity);
	const near = wall(Math.max(from, start), tz);
	// consecutive periods without an occurrence after which the calendar has come round again: there will never be one
	// (the calendar repeats every 400 years, 4800 months, 20871 weeks or 146097 days; HOURLY and MINUTELY periods are days, but jump)
	const limit = ({ YEARLY: 400, MONTHLY: 4800, WEEKLY: CYCLE_WEEKS, DAILY: CYCLE_DAYS } as Partial<Record<RRuleFrequency, number>>)[r.freq];
	const cycle = limit ? limit / gcd(limit, interval) : CYCLE_DAYS;
	let n = 0, last = -Infinity, empty = 0;
	for (const [first, days] of periods(r, s, r.count ? -Infinity : dayNo(near[0], near[1], near[2]) - 1)) {
		// (a year past what a Date holds is NaN)
		if (!(first <= LAST_DAY) || first * DAY - EARLY > end) return;
		if (days.length === 1) {
			// a steady day wholly before `from` (counting toward COUNT): count it without listing its times
			const [d, minutes] = days[0], o = converter(tz, d);
			const base = d * DAY + s[5] * 1000 - (o as number), a = base + minutes[0] * 60_000, b = base + minutes[minutes.length - 1] * 60_000;
			if (typeof o === 'number' && a > last && a >= start && b <= from && b <= end && n + minutes.length < (r.count ?? Infinity)) {
				n += minutes.length;
				last = b;
				empty = 0;
				continue;
			}
		}
		const found: number[] = [];
		let sorted = true;
		for (const [d, minutes] of days) {
			const c = converter(tz, d), base = d * DAY + s[5] * 1000;
			for (const m of minutes) {
				const ms = at(c, base + m * 60_000);
				if (ms < found[found.length - 1]) sorted = false;
				found.push(ms);
			}
		}
		// a time moved forward out of a gap can pass a later one or land on one (the next day's too, across a skipped day)
		if (!sorted) found.sort((a, b) => a - b);
		let any = false;
		for (const ms of found) {
			if (ms < start || ms <= last) continue;
			if (ms > end) return;
			last = ms;
			any = true;
			if (ms > from) yield ms;
			if (++n === r.count) return;
		}
		empty = any ? 0 : empty + 1;
		// (one more than the cycle: the period of DTSTART can be empty before DTSTART)
		if (empty > cycle) throw new RRuleError(`${line(r)} from ${r.dtstart} finds no occurrence in a whole 400-year calendar cycle of periods: it never occurs`);
	}
}

/** Options of {@link occurrences}. */
export type OccurrencesOptions = {
	/** Only occurrences strictly after this instant (default: from DTSTART on). */
	after?: Date;
	/** None after this instant (inclusive), on top of the rule's own UNTIL and COUNT. */
	until?: Date;
};

/** Options of {@link nextOccurrences}. */
export type NextOccurrencesOptions = {
	/** How many to return at most: a whole number from 1 to 10000 (required). */
	count: number;
	/** Occurrences strictly after this instant (default: now). */
	after?: Date;
	/** None after this instant (inclusive), on top of the rule's own UNTIL and COUNT. */
	until?: Date;
};

function instantOf(key: string, d: Date | undefined, missing: number): number {
	if (d === undefined) return missing;
	if (!(d instanceof Date) || isNaN(+d)) throw new RRuleError(`${key} must be a valid Date`);
	return +d;
}

/**
 * The occurrences of a rule as a lazy generator of `Date`s in time order: from DTSTART on (or strictly after `after`), ending at
 * the rule's UNTIL or COUNT or at `until`; a rule with none of them goes on for as long as it is iterated. The rule may be the
 * RFC 5545 text or an {@link RRule}. Throws an {@link RRuleError} for an invalid rule or option when called, and while iterating
 * for a rule that turns out never to occur. A rule with COUNT is counted from DTSTART on, so its cost grows with the time from
 * DTSTART to `after` (around a millisecond per year of it); without COUNT it starts right at `after`.
 *
 * ```ts
 * import { occurrences } from '@ruckc/truss-ui/rrule';
 * for (const at of occurrences(schedule, { after: lastRun, until: new Date() })) missed.push(at); // the runs a downtime skipped
 * ```
 */
export function occurrences(rule: RRule | string, options: OccurrencesOptions = {}): Generator<Date> {
	const r = asRule(rule);
	const from = instantOf('after', options.after, -Infinity), until = instantOf('until', options.until, Infinity);
	return (function* () {
		for (const ms of expand(r, from, until)) yield new Date(ms);
	})();
}

/**
 * The next `count` occurrences of a rule strictly after `after` (default now), as `Date`s in time order: fewer when the rule (or
 * `until`) ends first. `count` is required, a whole number from 1 to 10000. The rule may be the RFC 5545 text or an
 * {@link RRule}. Throws an {@link RRuleError} for an invalid rule or option.
 *
 * ```ts
 * import { nextOccurrences } from '@ruckc/truss-ui/rrule';
 * const [next] = nextOccurrences(source.schedule, { count: 1 }); // when to run the fetch next
 * ```
 */
export function nextOccurrences(rule: RRule | string, options: NextOccurrencesOptions): Date[] {
	const count = options?.count as number;
	if (!(Number.isInteger(count) && count >= 1 && count <= MAX_LIST)) throw new RRuleError(`count ${count} must be a whole number from 1 to ${MAX_LIST}`);
	const out: Date[] = [];
	for (const d of occurrences(rule, { after: options.after ?? new Date(), until: options.until })) if (out.push(d) === count) break;
	return out;
}

// ───────────────────────────── description

/**
 * The wording of {@link describeRRule}. Functions take the values already formatted for the locale. Pass a partial set to translate.
 * The keys added for YEARLY in 1.85.0 (`everyYears`, `yearly`, `inMonths`) are optional, so a complete set written for an earlier
 * release still type-checks; left out, they keep the English wording.
 */
export type RRuleText = {
	/** "Every 6 hours", "Every hour", "Every 2 weeks". Years have their own key, {@link RRuleText.everyYears}. */
	every: (n: number, unit: 'minute' | 'hour' | 'day' | 'week' | 'month') => string;
	/** "Every 2 years" (FREQ=YEARLY with an interval). Since 1.85.0; optional, English when left out. */
	everyYears?: (n: number) => string;
	/** "Daily" (FREQ=DAILY, interval 1). */
	daily: string;
	/** "Weekly" (FREQ=WEEKLY, interval 1). */
	weekly: string;
	/** "Monthly" (FREQ=MONTHLY, interval 1). */
	monthly: string;
	/** "Yearly" (FREQ=YEARLY, interval 1). Since 1.85.0; optional, English when left out. */
	yearly?: string;
	/** "Weekdays": Monday to Friday at interval 1, replacing "Weekly on Monday, ... and Friday". */
	weekdays: string;
	/** "at 7:00 AM and 1:00 PM". */
	at: (times: string) => string;
	/** "from 12:00 AM": the start time of MINUTELY and HOURLY rules. */
	from: (time: string) => string;
	/** "on Monday and Wednesday". */
	on: (days: string) => string;
	/** "during the 9 AM and 5 PM hours": BYHOUR limits on MINUTELY and HOURLY rules. */
	during: (hours: string) => string;
	/** "at minutes 0 and 30 past the hour": BYMINUTE of a MINUTELY or HOURLY rule. */
	minutes: (minutes: string) => string;
	/** A day of the month: `15` is "day 15", `-1` "the last day", `-2` "the 2nd-to-last day". Several are joined into a list. */
	monthDay: (day: number) => string;
	/** "the second Tuesday", "the last Friday" (`n` is 1 to 5 or -1 to -5; a YEARLY rule without BYMONTH counts up to 53 in the year: "the 20th Monday"). */
	nth: (n: number, weekday: string) => string;
	/** "on" before a list of {@link RRuleText.nth} or month days, e.g. "on the first Monday". */
	onThe: (what: string) => string;
	/** "in March and September": the months of BYMONTH (and DTSTART's month, for a YEARLY rule with no BYMONTH, BYMONTHDAY or BYDAY). Since 1.85.0; optional, English when left out. */
	inMonths?: (months: string) => string;
	/** "10 times" (COUNT). */
	count: (n: number) => string;
	/** "until Dec 31, 2026" (UNTIL). */
	until: (date: string) => string;
};

const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];
/** 2nd, 3rd, 4th, 11th, 12th, 13th, 21st, 22nd, 23rd... */
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const DEFAULTS: Required<RRuleText> = {
	every: (n, unit) => (n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`),
	everyYears: (n) => (n === 1 ? 'Every year' : `Every ${n} years`),
	daily: 'Daily',
	weekly: 'Weekly',
	monthly: 'Monthly',
	yearly: 'Yearly',
	weekdays: 'Weekdays',
	at: (t) => `at ${t}`,
	from: (t) => `from ${t}`,
	on: (d) => `on ${d}`,
	during: (h) => `during the ${h} hours`,
	minutes: (m) => `at minutes ${m} past the hour`,
	monthDay: (d) => (d > 0 ? `day ${d}` : d === -1 ? 'the last day' : `the ${ordinal(-d)}-to-last day`),
	nth: (n, wd) => `the ${n > 0 ? (ORD[n - 1] ?? ordinal(n)) : n === -1 ? 'last' : `${ORD[-n - 1] ?? ordinal(-n)}-to-last`} ${wd}`,
	onThe: (w) => `on ${w}`,
	inMonths: (m) => `in ${m}`,
	count: (n) => (n === 1 ? 'once' : `${n} times`),
	until: (d) => `until ${d}`
};
/** The one-word names of the frequencies at interval 1. */
const NAMED = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' } as const;
/** The English wording of {@link describeRRule}. */
export const RRULE_TEXT: Readonly<Required<RRuleText>> = DEFAULTS;

/** Short name of a zone for a summary ("ET", "UTC"), in `locale`, at `at`. */
export function zoneName(tzid: string, locale?: string, at: Date = new Date()): string {
	if (tzid === 'UTC') return 'UTC';
	return new Intl.DateTimeFormat(locale, { timeZone: canonical(tzid), timeZoneName: 'shortGeneric' }).formatToParts(at).find((p) => p.type === 'timeZoneName')!.value;
}

/** Options of {@link describeRRule}. */
export type DescribeRRuleOptions = {
	/** Locale of the days and times (default: the runtime's). */
	locale?: string;
	/** Replaces the English wording (see {@link RRuleText}); missing keys keep it. */
	text?: Partial<RRuleText>;
};

/**
 * A readable summary of a rule, e.g. "Weekdays at 7:00 AM ET" or "Every 6 hours from 12:00 AM UTC". Days and times are written
 * with `Intl` in `locale` (default: the runtime's); `text` replaces the English wording (see {@link RRuleText}).
 *
 * ```ts
 * describeRRule(rule, { locale: 'en-US' }); // "Weekdays at 7:00 AM ET"
 * ```
 */
export function describeRRule(rule: RRule | string, { locale, text = {} }: DescribeRRuleOptions = {}): string {
	const r = asRule(rule);
	// undefined keys (`{ yearly: undefined }`) keep the English wording too
	const T: Required<RRuleText> = { ...DEFAULTS, ...Object.fromEntries(Object.entries(text).filter(([, v]) => v !== undefined)) };
	const s = fieldsOf(r.dtstart), interval = r.interval ?? 1;
	const list = (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
	const time = (h: number, m: number) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(Date.UTC(2000, 0, 1, h, m));
	const dayName = (d: RRuleWeekday) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(d)));
	const plain = r.byDay?.filter((b) => !b.n).map((b) => b.day) ?? (r.freq === 'WEEKLY' ? [WEEKDAYS[weekdayOf(dayNo(s[0], s[1], s[2]))]] : []);
	const weekdays = interval === 1 && plain.length === 5 && WEEKDAYS.slice(0, 5).every((d) => plain.includes(d));
	const unit = ({ MINUTELY: 'minute', HOURLY: 'hour', DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' } as const)[r.freq];
	const every = (n: number) => (unit === 'year' ? T.everyYears(n) : T.every(n, unit));
	const monthName = (m: number) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'long' }).format(Date.UTC(2000, m - 1, 1));
	// a YEARLY rule without days takes the day of DTSTART (and without months, its month too)
	const yearDay = r.freq === 'YEARLY' && !r.byMonthDay && !r.byDay;
	const words: string[] = [];

	if (weekdays && (r.freq === 'DAILY' || r.freq === 'WEEKLY')) words.push(T.weekdays);
	else words.push(interval === 1 && r.freq !== 'MINUTELY' && r.freq !== 'HOURLY' ? T[NAMED[r.freq as keyof typeof NAMED]] : every(interval));
	const ords = [...(r.byMonthDay ?? ((r.freq === 'MONTHLY' && !r.byDay) || yearDay ? [s[2]] : [])).map(T.monthDay), ...(r.byDay ?? []).filter((b) => b.n).map((b) => T.nth(b.n!, dayName(b.day)))];
	if (ords.length) words.push(T.onThe(list(ords)));
	if (plain.length && !weekdays) words.push(T.on(list(WEEKDAYS.filter((d) => plain.includes(d)).map(dayName))));
	const months = r.byMonth ?? (yearDay ? [s[1]] : undefined);
	if (months) words.push(T.inMonths(list(sortNum(months).map(monthName))));
	if (r.freq === 'MINUTELY' || r.freq === 'HOURLY') {
		if (r.byHour) words.push(T.during(list(sortNum(r.byHour).map((h) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: 'numeric' }).format(Date.UTC(2000, 0, 1, h))))));
		if (r.byMinute) words.push(T.minutes(list(sortNum(r.byMinute).map(String))));
		else words.push(T.from(time(s[3], s[4])));
	} else {
		words.push(T.at(list(sortNum((r.byHour ?? [s[3]]).flatMap((h) => (r.byMinute ?? [s[4]]).map((m) => h * 60 + m))).map((t) => time(Math.floor(t / 60), t % 60)))));
	}
	words.push(zoneName(r.tzid, locale));
	const tail = [r.count && T.count(r.count), r.until && T.until(new Intl.DateTimeFormat(locale, { timeZone: r.tzid, dateStyle: 'medium' }).format(r.until))].filter(Boolean);
	return [words.join(' '), ...tail].join(', ');
}

// ───────────────────────────── small helpers for pickers

/** The wall-clock date-time of `at` (default now) in `tzid`, as `YYYY-MM-DDTHH:MM:SS`: e.g. a `dtstart` for a new rule. */
export function localDateTime(tzid: string, at: Date = new Date()): string {
	return local(wall(+at, tzid));
}
