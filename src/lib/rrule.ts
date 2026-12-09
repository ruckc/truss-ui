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
 * Supported: `FREQ` MINUTELY, HOURLY, DAILY, WEEKLY and MONTHLY, with `INTERVAL`, `BYDAY` (ordinals such as `2TU` or `-1FR` with
 * MONTHLY only), `BYMONTHDAY` (not with WEEKLY), `BYHOUR`, `BYMINUTE`, `COUNT`, `UNTIL` and `WKST`. `DTSTART` carries a `TZID` or is
 * UTC (`Z`). Anything else (YEARLY, BYSETPOS, BYMONTH, EXDATE, a floating DTSTART...) throws an {@link RRuleError} that names it:
 * a rule is never half understood.
 *
 * Semantics worth knowing:
 * - DAILY, WEEKLY and MONTHLY follow the wall clock of the zone: "07:00 America/New_York" stays 07:00 across daylight saving.
 *   A local time that does not exist (the spring gap) is moved forward by the length of the gap, as RFC 5545 §3.3.5 says
 *   (02:30 becomes 03:30 EDT); a local time that happens twice (the autumn overlap) is the first of the two (01:30 EDT).
 * - MINUTELY and HOURLY count elapsed time from DTSTART: "every 6 hours" is always 6 hours apart, also across a change of offset.
 * - DTSTART anchors the rule and is the first occurrence only when it matches the rule (as in python-dateutil): a WEEKLY
 *   `BYDAY=MO` rule whose DTSTART is a Sunday starts on the Monday after. `COUNT` counts the occurrences from DTSTART on.
 * - `BYMONTHDAY=31` skips the months that have no 31st, and `BYDAY=5FR` the months with four Fridays, as RFC 5545 says.
 *
 * @module
 */

/** How often the rule repeats (`FREQ`). */
export type RRuleFrequency = 'MINUTELY' | 'HOURLY' | 'DAILY' | 'WEEKLY' | 'MONTHLY';
/** A day of the week, as RFC 5545 writes it. */
export type RRuleWeekday = 'MO' | 'TU' | 'WE' | 'TH' | 'FR' | 'SA' | 'SU';
/** One `BYDAY` entry: a weekday, and with MONTHLY an optional ordinal `n` (1 to 5 from the start of the month, -1 to -5 from its end). */
export type RRuleByDay = { day: RRuleWeekday; n?: number };

/** A parsed recurrence rule. {@link formatRRule} writes it as RFC 5545 text; {@link parseRRule} reads that text back into this shape. */
export type RRule = {
	/** Wall-clock start in `tzid`, `YYYY-MM-DDTHH:MM:SS` (no offset). It anchors the rule: its time is the default time of day, its weekday and day of the month the defaults of WEEKLY and MONTHLY. */
	dtstart: string;
	/** IANA time zone of `dtstart` and of every occurrence, e.g. `America/New_York`. `UTC` is written as a `Z` DTSTART. */
	tzid: string;
	freq: RRuleFrequency;
	/** Every `interval` periods (default 1). */
	interval?: number;
	byDay?: RRuleByDay[];
	/** Days of the month, 1 to 31, or -1 (the last day) to -31. */
	byMonthDay?: number[];
	/** Hours of the day, 0 to 23. */
	byHour?: number[];
	/** Minutes of the hour, 0 to 59. */
	byMinute?: number[];
	/** Stop after this many occurrences (counted from `dtstart`). Not together with `until`. */
	count?: number;
	/** Last possible occurrence (inclusive). Written as UTC (`UNTIL=20261231T235959Z`). */
	until?: Date;
	/** First day of the week (default `MO`): where a WEEKLY rule with an `interval` above 1 starts counting its weeks. */
	wkst?: RRuleWeekday;
};

/** A rule this module cannot read, write or expand. The message names the offending part. */
export class RRuleError extends Error {
	override name = 'RRuleError';
}

/** The weekdays in RFC 5545 order, Monday first. */
export const WEEKDAYS: readonly RRuleWeekday[] = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const FREQS: readonly RRuleFrequency[] = ['MINUTELY', 'HOURLY', 'DAILY', 'WEEKLY', 'MONTHLY'];
const UNSUPPORTED = ['BYSECOND', 'BYYEARDAY', 'BYWEEKNO', 'BYMONTH', 'BYSETPOS', 'RSCALE', 'SKIP'];
const DAY = 86_400_000;

// ───────────────────────────── calendar arithmetic (proleptic Gregorian, through Date.UTC)

/** [year, month 1-12, day, hour, minute, second] */
type Fields = number[];
const utcOf = (f: Fields) => Date.UTC(f[0], f[1] - 1, f[2], f[3], f[4], f[5]);
const dayNo = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) / DAY;
const ymd = (n: number): Fields => { const d = new Date(n * DAY); return [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()]; };
/** 0 = Monday ... 6 = Sunday */
const weekdayOf = (n: number) => (new Date(n * DAY).getUTCDay() + 6) % 7;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const p2 = (n: number) => String(n).padStart(2, '0');

// ───────────────────────────── time zones, through Intl only

const zones = new Map<string, Intl.DateTimeFormat>();
function zone(tz: string): Intl.DateTimeFormat {
	let f = zones.get(tz);
	if (!f) {
		try {
			f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
		} catch {
			throw new RRuleError(`Unknown time zone "${tz}"`);
		}
		zones.set(tz, f);
	}
	return f;
}
/** The wall clock of `tz` at instant `ms`. */
function wall(ms: number, tz: string): Fields {
	const p: Record<string, number> = {};
	for (const { type, value } of zone(tz).formatToParts(ms)) p[type] = +value;
	return [p.year, p.month, p.day, p.hour % 24, p.minute, p.second];
}
/** UTC offset of `tz` at `ms`, in ms (local = UTC + offset). */
const offset = (ms: number, tz: string) => utcOf(wall(ms, tz)) - Math.floor(ms / 1000) * 1000;
/** The instant of a wall-clock time in `tz`: the first of two in an overlap, moved forward by the gap in a gap (RFC 5545 §3.3.5). */
function instant(f: Fields, tz: string): number {
	const t = utcOf(f);
	const before = offset(t - DAY, tz);
	const valid = [t - before, t - offset(t + DAY, tz)].filter((i) => utcOf(wall(i, tz)) === t);
	return valid.length ? Math.min(...valid) : t - before;
}

// ───────────────────────────── text

function intList(key: string, v: string, lo: number, hi: number, zero = true): number[] {
	return v.split(',').map((s) => {
		const n = /^[+-]?\d{1,4}$/.test(s) ? Number(s) : NaN;
		if (!(n >= lo && n <= hi && (zero || n !== 0))) throw new RRuleError(`${key}=${v}: "${s}" is not a whole number from ${lo} to ${hi}${zero ? '' : ' (not 0)'}`);
		return n;
	});
}
const positive = (key: string, v: string) => intList(key, v, 1, 1e9)[0];
function weekday(key: string, v: string): RRuleWeekday {
	if (!WEEKDAYS.includes(v as RRuleWeekday)) throw new RRuleError(`${key}=${v}: not a weekday (MO, TU, WE, TH, FR, SA, SU)`);
	return v as RRuleWeekday;
}
const DT = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z?))?$/;
function compact(dtstart: string): string {
	const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(dtstart);
	const f = m ? [+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0)] : [];
	if (!m || f[1] < 1 || f[1] > 12 || f[2] < 1 || f[2] > daysIn(f[0], f[1]) || f[3] > 23 || f[4] > 59 || f[5] > 59) throw new RRuleError(`dtstart "${dtstart}" is not a local date-time like 2026-12-09T07:00:00`);
	return `${m[1]}${m[2]}${m[3]}T${m[4]}${m[5]}${p2(f[5])}`;
}
const local = (f: Fields) => `${f[0]}-${p2(f[1])}-${p2(f[2])}T${p2(f[3])}:${p2(f[4])}:${p2(f[5])}`;
const fieldsOf = (dtstart: string): Fields => { const c = compact(dtstart); return [+c.slice(0, 4), +c.slice(4, 6), +c.slice(6, 8), +c.slice(9, 11), +c.slice(11, 13), +c.slice(13, 15)]; };
const zulu = (d: Date) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

/**
 * Reads RFC 5545 text (`DTSTART` and `RRULE` lines, separated by `\n` or `\r\n`) into an {@link RRule}.
 * Throws an {@link RRuleError} for a missing or floating `DTSTART`, a missing `RRULE`, any part outside the supported subset
 * (named in the message), and values out of range.
 */
export function parseRRule(text: string): RRule {
	let dtstart: string | undefined, tzid = '', rrule: string | undefined;
	for (const line of text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)) {
		const m = /^([A-Za-z-]+)((?:;[^:]*)?):(.*)$/.exec(line);
		if (!m) throw new RRuleError(`Cannot read the line "${line}"`);
		const name = m[1].toUpperCase();
		if (name === 'RRULE') rrule = m[3];
		else if (name !== 'DTSTART') throw new RRuleError(`${name} is not supported (only DTSTART and RRULE lines)`);
		else {
			for (const param of m[2].split(';').slice(1)) {
				const [k, v] = param.split('=');
				if (k.toUpperCase() === 'TZID' && v) tzid = v;
				else if (param.toUpperCase() !== 'VALUE=DATE-TIME') throw new RRuleError(`DTSTART parameter "${param}" is not supported (only TZID)`);
			}
			const d = DT.exec(m[3]);
			if (!d?.[4]) throw new RRuleError(`DTSTART "${m[3]}" must be a date-time like 20261209T070000`);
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
	let until: string | undefined;
	for (const part of rrule.split(';').filter(Boolean)) {
		const eq = part.indexOf('=');
		const key = part.slice(0, eq).toUpperCase(), v = part.slice(eq + 1).toUpperCase();
		if (eq < 1 || !v) throw new RRuleError(`RRULE part "${part}" is not KEY=VALUE`);
		if (seen.has(key)) throw new RRuleError(`RRULE has ${key} twice`);
		seen.add(key);
		if (key === 'FREQ') {
			if (!FREQS.includes(v as RRuleFrequency)) throw new RRuleError(`FREQ=${v} is not supported (MINUTELY, HOURLY, DAILY, WEEKLY or MONTHLY)`);
			rule.freq = v as RRuleFrequency;
		} else if (key === 'INTERVAL') rule.interval = positive(key, v);
		else if (key === 'COUNT') rule.count = positive(key, v);
		else if (key === 'UNTIL') until = v;
		else if (key === 'WKST') rule.wkst = weekday(key, v);
		else if (key === 'BYHOUR') rule.byHour = intList(key, v, 0, 23);
		else if (key === 'BYMINUTE') rule.byMinute = intList(key, v, 0, 59);
		else if (key === 'BYMONTHDAY') rule.byMonthDay = intList(key, v, -31, 31, false);
		else if (key === 'BYDAY')
			rule.byDay = v.split(',').map((s) => {
				const b = /^([+-]?\d{1,2})?([A-Z]{2})$/.exec(s);
				if (!b) throw new RRuleError(`BYDAY=${v}: "${s}" is not a weekday like MO or 2TU`);
				const day = weekday(key, b[2]);
				return b[1] ? { day, n: intList(key, b[1], -5, 5, false)[0] } : { day };
			});
		else if (UNSUPPORTED.includes(key)) throw new RRuleError(`${key} is not supported (supported: FREQ=MINUTELY, HOURLY, DAILY, WEEKLY or MONTHLY with INTERVAL, BYDAY, BYMONTHDAY, BYHOUR, BYMINUTE, COUNT, UNTIL and WKST)`);
		else throw new RRuleError(`Unknown RRULE part ${key}`);
	}
	if (until) {
		const u = DT.exec(until);
		if (!u) throw new RRuleError(`UNTIL=${until} is not a date or date-time`);
		// a UTC instant as RFC 5545 requires with a TZID; a local time or a whole date is read in the rule's zone (a date includes its whole day)
		const f = [+u[1], +u[2], +u[3], ...(u[4] ? [+u[4], +u[5], +u[6]] : [23, 59, 59])];
		rule.until = new Date(u[7] ? utcOf(f) : instant(f, tzid));
	}
	return check(rule);
}

function ints(k: string, a: number[] | undefined, lo: number, hi: number) {
	for (const n of a ?? []) if (!(Number.isInteger(n) && n >= lo && n <= hi && (lo === 0 || n !== 0))) throw new RRuleError(`${k} ${n} is out of range (${lo} to ${hi}${lo ? ', not 0' : ''})`);
}

/** Validates a rule (throws an {@link RRuleError}) and returns it. */
function check(rule: RRule): RRule {
	if (!FREQS.includes(rule.freq)) throw new RRuleError(`freq "${rule.freq}" is not supported (MINUTELY, HOURLY, DAILY, WEEKLY or MONTHLY)`);
	compact(rule.dtstart);
	zone(rule.tzid);
	if (rule.count !== undefined && rule.until !== undefined) throw new RRuleError('COUNT and UNTIL cannot both be set');
	ints('interval', rule.interval === undefined ? [] : [rule.interval], 1, 1e9);
	ints('count', rule.count === undefined ? [] : [rule.count], 1, 1e9);
	if (rule.until && isNaN(+rule.until)) throw new RRuleError('until is not a valid date');
	ints('byHour', rule.byHour, 0, 23);
	ints('byMinute', rule.byMinute, 0, 59);
	ints('byMonthDay', rule.byMonthDay, -31, 31);
	for (const b of rule.byDay ?? []) {
		if (!WEEKDAYS.includes(b.day)) throw new RRuleError(`byDay "${b.day}" is not a weekday`);
		if (b.n !== undefined && rule.freq !== 'MONTHLY') throw new RRuleError(`BYDAY with an ordinal (${b.n}${b.day}) needs FREQ=MONTHLY`);
		ints('byDay ordinal', b.n === undefined ? [] : [b.n], -5, 5);
	}
	if (rule.byMonthDay && rule.freq === 'WEEKLY') throw new RRuleError('BYMONTHDAY cannot be used with FREQ=WEEKLY');
	if (rule.wkst && !WEEKDAYS.includes(rule.wkst)) throw new RRuleError(`wkst "${rule.wkst}" is not a weekday`);
	return rule;
}

/** Writes an {@link RRule} as RFC 5545 text: a `DTSTART` line and an `RRULE` line joined by `\n`. Throws an {@link RRuleError} for an invalid rule. */
export function formatRRule(rule: RRule): string {
	check(rule);
	const parts = [`FREQ=${rule.freq}`];
	if (rule.interval !== undefined) parts.push(`INTERVAL=${rule.interval}`);
	if (rule.count !== undefined) parts.push(`COUNT=${rule.count}`);
	if (rule.until) parts.push(`UNTIL=${zulu(rule.until)}`);
	if (rule.byDay?.length) parts.push(`BYDAY=${rule.byDay.map((b) => `${b.n ?? ''}${b.day}`).join(',')}`);
	if (rule.byMonthDay?.length) parts.push(`BYMONTHDAY=${rule.byMonthDay.join(',')}`);
	if (rule.byHour?.length) parts.push(`BYHOUR=${rule.byHour.join(',')}`);
	if (rule.byMinute?.length) parts.push(`BYMINUTE=${rule.byMinute.join(',')}`);
	if (rule.wkst) parts.push(`WKST=${rule.wkst}`);
	const start = compact(rule.dtstart);
	return [rule.tzid === 'UTC' ? `DTSTART:${start}Z` : `DTSTART;TZID=${rule.tzid}:${start}`, `RRULE:${parts.join(';')}`].join('\n');
}

const asRule = (rule: RRule | string) => (typeof rule === 'string' ? parseRRule(rule) : check(rule));

// ───────────────────────────── expansion

const PER_DAY: Record<RRuleFrequency, number> = { MINUTELY: 1440, HOURLY: 24, DAILY: 1, WEEKLY: 1 / 7, MONTHLY: 12 / 365.2425 };
const sortNum = (a: number[]) => [...new Set(a)].sort((x, y) => x - y);

/** Every occurrence of `r` in order (instants in ms), honouring COUNT and UNTIL. Without COUNT it starts near `skipTo`. */
function* expand(r: RRule, skipTo: number): Generator<number> {
	const tz = r.tzid, s = fieldsOf(r.dtstart), start = instant(s, tz);
	const interval = r.interval ?? 1, until = r.until ? +r.until : Infinity;
	const days = r.byDay && new Set(r.byDay.map((b) => WEEKDAYS.indexOf(b.day)));
	const monthDayOk = (f: Fields) => !r.byMonthDay || r.byMonthDay.some((d) => d === f[2] || d === f[2] - daysIn(f[0], f[1]) - 1);
	let n = 0, empty = 0;
	const skip = (k: number) => (r.count ? 0 : Math.max(0, Math.floor(k) - 1));
	let period: (k: number) => number[];
	let k = 0;

	if (r.freq === 'MINUTELY' || r.freq === 'HOURLY') {
		// elapsed time: period k starts `k * step` after the start of DTSTART's minute / hour
		const hourly = r.freq === 'HOURLY', unit = hourly ? 3_600_000 : 60_000, step = unit * interval;
		const base = start - ((hourly ? s[4] * 60 : 0) + s[5]) * 1000;
		const minutes = hourly ? sortNum(r.byMinute ?? [s[4]]) : [0];
		period = (k) =>
			minutes
				.map((m) => base + k * step + (hourly ? m * 60 + s[5] : s[5]) * 1000)
				.filter((ms) => {
					if (!r.byHour && !days && !r.byMonthDay && hourly) return true;
					const f = wall(ms, tz);
					return (!r.byHour || r.byHour.includes(f[3])) && (hourly || !r.byMinute || r.byMinute.includes(f[4])) && (!days || days.has(weekdayOf(dayNo(f[0], f[1], f[2])))) && monthDayOk(f);
				});
		k = skip((skipTo - start) / step);
	} else {
		const times = sortNum((r.byHour ?? [s[3]]).flatMap((h) => (r.byMinute ?? [s[4]]).map((m) => h * 60 + m)));
		const startDay = dayNo(s[0], s[1], s[2]);
		const at = (dates: number[]) => dates.flatMap((d) => { const [y, m, dd] = ymd(d); return times.map((t) => instant([y, m, dd, Math.floor(t / 60), t % 60, s[5]], tz)); });
		const target = wall(Math.max(skipTo, start), tz), targetDay = dayNo(target[0], target[1], target[2]);
		if (r.freq === 'DAILY') {
			period = (k) => { const d = startDay + k * interval; return days?.has(weekdayOf(d)) === false || !monthDayOk(ymd(d)) ? [] : at([d]); };
			k = skip((targetDay - startDay) / interval);
		} else if (r.freq === 'WEEKLY') {
			const wkst = WEEKDAYS.indexOf(r.wkst ?? 'MO');
			const weekStart = startDay - ((weekdayOf(startDay) - wkst + 7) % 7);
			const offsets = sortNum([...(days ?? [weekdayOf(startDay)])].map((wd) => (wd - wkst + 7) % 7));
			period = (k) => at(offsets.map((o) => weekStart + k * 7 * interval + o));
			k = skip((targetDay - weekStart) / (7 * interval));
		} else {
			const month0 = s[0] * 12 + s[1] - 1;
			period = (k) => {
				const mi = month0 + k * interval, y = Math.floor(mi / 12), m = (mi % 12) + 1, dim = daysIn(y, m), first = dayNo(y, m, 1);
				let list = r.byMonthDay ? r.byMonthDay.map((d) => (d > 0 ? d : dim + d + 1)) : r.byDay ? [] : [s[2]];
				if (r.byDay) {
					const byDay = r.byDay.flatMap(({ day, n }) => {
						const wd = WEEKDAYS.indexOf(day);
						const all = Array.from({ length: dim }, (_, i) => i + 1).filter((d) => weekdayOf(first + d - 1) === wd);
						const i = n! > 0 ? n! - 1 : all.length + n!;
						return !n ? all : i >= 0 && i < all.length ? [all[i]] : [];
					});
					list = r.byMonthDay ? list.filter((d) => byDay.includes(d)) : byDay;
				}
				return at(sortNum(list.filter((d) => d >= 1 && d <= dim)).map((d) => first + d - 1));
			};
			k = skip((target[0] * 12 + target[1] - 1 - month0) / interval);
		}
	}

	// a whole 400-year Gregorian cycle without an occurrence means there never will be one (`BYMONTHDAY=31;BYDAY=2TU`)
	const maxEmpty = Math.ceil((146_097 * PER_DAY[r.freq]) / interval);
	for (; empty < maxEmpty; k++) {
		const found = sortNum(period(k)).filter((ms) => ms >= start);
		empty = found.length ? 0 : empty + 1;
		for (const ms of found) {
			if (ms > until) return;
			yield ms;
			if (++n === r.count) return;
		}
	}
}

/** Options of {@link nextOccurrences}. */
export type NextOccurrencesOptions = {
	/** Occurrences strictly after this instant (default: now). */
	after?: Date;
	/** At most this many (default 5, or 1000 when `until` is given). */
	count?: number;
	/** None after this instant (inclusive), on top of the rule's own UNTIL. */
	until?: Date;
};

/**
 * The next occurrences of a rule after `after` (default now), as `Date`s in time order. The rule may be the RFC 5545 text or an
 * {@link RRule}. Wall-clock rules keep their local time across daylight saving (see the module notes for gaps and overlaps).
 *
 * ```ts
 * import { nextOccurrences } from '@ruckc/truss-ui/rrule';
 * const [next] = nextOccurrences(source.schedule, { count: 1 }); // when to run the fetch next
 * ```
 */
export function nextOccurrences(rule: RRule | string, { after = new Date(), count, until }: NextOccurrencesOptions = {}): Date[] {
	const r = asRule(rule);
	const max = count ?? (until ? 1000 : 5), from = +after, last = until ? +until : Infinity;
	const out: Date[] = [];
	if (max < 1) return out;
	for (const ms of expand(r, from)) {
		if (ms > last) break;
		if (ms > from && out.push(new Date(ms)) >= max) break;
	}
	return out;
}

// ───────────────────────────── description

/** The wording of {@link describeRRule}. Functions take the values already formatted for the locale. Pass a partial set to translate. */
export type RRuleText = {
	/** "Every 6 hours", "Every hour", "Every 2 weeks". */
	every: (n: number, unit: 'minute' | 'hour' | 'day' | 'week' | 'month') => string;
	/** "Daily" (FREQ=DAILY, interval 1). */
	daily: string;
	/** "Weekly" (FREQ=WEEKLY, interval 1). */
	weekly: string;
	/** "Monthly" (FREQ=MONTHLY, interval 1). */
	monthly: string;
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
	/** "at minutes 0 and 30 past the hour": BYMINUTE of an HOURLY rule. */
	minutes: (minutes: string) => string;
	/** A day of the month: `15` is "on day 15", `-1` "on the last day", `-2` "on the 2nd-to-last day". Several are joined into a list. */
	monthDay: (day: number) => string;
	/** "the second Tuesday", "the last Friday" (`n` is 1 to 5 or -1 to -5). */
	nth: (n: number, weekday: string) => string;
	/** "on" before a list of {@link RRuleText.nth} or month days, e.g. "on the first Monday". */
	onThe: (what: string) => string;
	/** "10 times" (COUNT). */
	count: (n: number) => string;
	/** "until Dec 31, 2026" (UNTIL). */
	until: (date: string) => string;
};

const ORD = ['first', 'second', 'third', 'fourth', 'fifth'];
const DEFAULTS: RRuleText = {
	every: (n, unit) => (n === 1 ? `Every ${unit}` : `Every ${n} ${unit}s`),
	daily: 'Daily',
	weekly: 'Weekly',
	monthly: 'Monthly',
	weekdays: 'Weekdays',
	at: (t) => `at ${t}`,
	from: (t) => `from ${t}`,
	on: (d) => `on ${d}`,
	during: (h) => `during the ${h} hours`,
	minutes: (m) => `at minutes ${m} past the hour`,
	monthDay: (d) => (d > 0 ? `day ${d}` : d === -1 ? 'the last day' : `the ${-d}${['', '', 'nd', 'rd'][-d] ?? 'th'}-to-last day`),
	nth: (n, wd) => `the ${n > 0 ? ORD[n - 1] : n === -1 ? 'last' : `${ORD[-n - 1]}-to-last`} ${wd}`,
	onThe: (w) => `on ${w}`,
	count: (n) => (n === 1 ? 'once' : `${n} times`),
	until: (d) => `until ${d}`
};
/** The English wording of {@link describeRRule}. */
export const RRULE_TEXT: Readonly<RRuleText> = DEFAULTS;

/** Short name of a zone for a summary ("ET", "UTC"), in `locale`, at `at`. */
export function zoneName(tzid: string, locale?: string, at: Date = new Date()): string {
	if (tzid === 'UTC') return 'UTC';
	return new Intl.DateTimeFormat(locale, { timeZone: zone(tzid).resolvedOptions().timeZone, timeZoneName: 'shortGeneric' }).formatToParts(at).find((p) => p.type === 'timeZoneName')!.value;
}

/**
 * A readable summary of a rule, e.g. "Weekdays at 7:00 AM ET" or "Every 6 hours from 12:00 AM UTC". Days and times are written
 * with `Intl` in `locale` (default: the runtime's); `text` replaces the English wording (see {@link RRuleText}).
 */
export function describeRRule(rule: RRule | string, locale?: string, text: Partial<RRuleText> = {}): string {
	const r = asRule(rule);
	const T = { ...DEFAULTS, ...text };
	const s = fieldsOf(r.dtstart), interval = r.interval ?? 1;
	const list = (items: string[]) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(items);
	const time = (h: number, m: number) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(Date.UTC(2000, 0, 1, h, m));
	const dayName = (d: RRuleWeekday) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(Date.UTC(2024, 0, 1 + WEEKDAYS.indexOf(d)));
	const plain = r.byDay?.filter((b) => !b.n).map((b) => b.day) ?? (r.freq === 'WEEKLY' ? [WEEKDAYS[weekdayOf(dayNo(s[0], s[1], s[2]))]] : []);
	const weekdays = interval === 1 && plain.length === 5 && WEEKDAYS.slice(0, 5).every((d) => plain.includes(d));
	const unit = ({ MINUTELY: 'minute', HOURLY: 'hour', DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month' } as const)[r.freq];
	const words: string[] = [];

	if (weekdays && (r.freq === 'DAILY' || r.freq === 'WEEKLY')) words.push(T.weekdays);
	else words.push(interval === 1 && r.freq !== 'MINUTELY' && r.freq !== 'HOURLY' ? T[unit === 'day' ? 'daily' : unit === 'week' ? 'weekly' : 'monthly'] : T.every(interval, unit));
	const ords = [...(r.byMonthDay ?? (r.freq === 'MONTHLY' && !r.byDay ? [s[2]] : [])).map(T.monthDay), ...(r.byDay ?? []).filter((b) => b.n).map((b) => T.nth(b.n!, dayName(b.day)))];
	if (ords.length) words.push(T.onThe(list(ords)));
	if (plain.length && !weekdays) words.push(T.on(list(WEEKDAYS.filter((d) => plain.includes(d)).map(dayName))));
	if (r.freq === 'MINUTELY' || r.freq === 'HOURLY') {
		if (r.byHour) words.push(T.during(list(sortNum(r.byHour).map((h) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', hour: 'numeric' }).format(Date.UTC(2000, 0, 1, h))))));
		if (r.freq === 'HOURLY' && r.byMinute) words.push(T.minutes(list(sortNum(r.byMinute).map(String))));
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
