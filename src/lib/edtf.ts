/**
 * Fuzzy historical dates as EDTF (#408): read what people write ("c. 1850", "spring 1921", "1850s", "between 1850 and 1855"), store
 * it as an Extended Date/Time Format string (ISO 8601-2, the Library of Congress EDTF levels 0 and 1), and turn it back into
 * readable text and a sortable pair of dates.
 *
 * Plain TypeScript with no Svelte import and no runtime dependency, published as `@ruckc/truss-ui/edtf`, so a server can validate a
 * posted value and compute its sort keys: `import { edtfRange } from '@ruckc/truss-ui/edtf'`. Month names come from `Intl`.
 *
 * **The value is the EDTF text.** `HistoricalDateInput` binds, posts and stores it:
 *
 * | Written                         | EDTF          | Earliest – latest           |
 * | ------------------------------- | ------------- | --------------------------- |
 * | 12 March 1850, 1850-03-12       | `1850-03-12`  | 1850-03-12 – 1850-03-12     |
 * | March 1850                      | `1850-03`     | 1850-03-01 – 1850-03-31     |
 * | 1850                            | `1850`        | 1850-01-01 – 1850-12-31     |
 * | c. 1850, circa / about / ca 1850 | `1850~`       | 1845-01-01 – 1855-12-31     |
 * | roughly 1850, around 1850       | `1850~`       | 1845-01-01 – 1855-12-31     |
 * | 1850?, probably / likely 1850   | `1850?`       | 1850-01-01 – 1850-12-31     |
 * | spring 1921                     | `1921-21`     | 1921-03-01 – 1921-05-31     |
 * | 1850s                           | `185X`        | 1850-01-01 – 1859-12-31     |
 * | 19th century, the 1800s         | `18XX`        | 1800-01-01 – 1899-12-31     |
 * | the 2000s                       | `200X`        | 2000-01-01 – 2009-12-31     |
 * | 1850-1855, 1850-55, 1850 to 1855 | `1850/1855`   | 1850-01-01 – 1855-12-31     |
 * | c. 1850-55                      | `1850~/1855~` | 1845-01-01 – 1860-12-31     |
 * | before 1900, prior to 1900      | `../1899`     | (open) – 1899-12-31         |
 * | by 1900, until 1900             | `../1900`     | (open) – 1900-12-31         |
 * | after 1900                      | `1901/..`     | 1901-01-01 – (open)         |
 * | since 1900, from 1900           | `1900/..`     | 1900-01-01 – (open)         |
 * | 1900 onwards, 1900 onward       | `1900/..`     | 1900-01-01 – (open)         |
 *
 * EDTF understood (level 0, level 1 and a few cheap level 2 parts): `YYYY`, `YYYY-MM`, `YYYY-MM-DD`; a trailing `?` (uncertain),
 * `~` (approximate) or `%` (both); unspecified digits `X` (`185X`, `18XX`, `1985-XX`, `1985-04-XX`, and anywhere at level 2);
 * seasons `21`–`24` (spring, summer, autumn, winter) and the level 2 codes `25`–`41` (hemisphere seasons, quarters, quadrimesters,
 * semesters); intervals `A/B` with open (`..`) or unknown (empty) ends and qualified endpoints. Years run from 0000 to 9999: no
 * BCE years, no `Y` years, no times, no sets.
 *
 * Seasons follow the meteorological convention of the Northern Hemisphere (spring is March to May, summer June to August, autumn
 * September to November, winter December to February of the next year). An approximate date (`~`, `%`) widens its range by
 * {@link EdtfApproximation} (default 5 years, 1 month or 7 days, by the precision of the date; 0 for none); an uncertain one (`?`)
 * does not. Widening only changes the range: the EDTF string stays plain (`c. 1850` is `1850~`).
 *
 * **Typed text versus stored values.** Typed `YYYY-NN` with NN over 12 is read as a range of years when it can be one (`1921-24` is
 * 1921 to 1924, `1850-55` 1850 to 1855), and is an `ambiguous` error when NN is a season code that cannot end a range (`1930-24`):
 * people write year ranges that way far more often than EDTF season codes, so seasons are typed as words (`winter 1921`). A stored
 * value is EDTF and never re-read as text: {@link parseEDTF}, {@link edtfRange} and {@link formatEDTF} read `1921-24` as winter 1921.
 *
 * **Centuries and decades.** `NN00s` is the century, as archives use it (`the 1800s` is `18XX`, the 19th century), except `the 2000s`,
 * which is the decade 2000–2009 (`200X`) that people mean by it; write the 21st century as such.
 *
 * **Open ranges keep their words.** {@link parseHistoricalDate} describes an open range in the words it was typed with (`since 1911`
 * is "from 1911", `before 1857` "before 1857"). A stored value has no words, so {@link formatEDTF} reads a whole-year open end by the
 * rounder of the two years beside it: `../1899` is "before 1900" and `1906/..` "after 1905", but `../1900` is "until 1900" and
 * `1900/..` "from 1900". Either text reads back to the same value. Years run from 0000 to 9999, so `before 0000` and `after 9999`
 * are `invalid-date` errors (there are no BCE years).
 *
 * **Approximate or uncertain.** Words that say a date is near ("c.", "about", "around", "roughly") make it approximate (`~`: its
 * range widens); words that say it may be wrong ("probably", "possibly", "likely") make it uncertain (`?`: its range stays). "prior to"
 * is "before" (`../1899`); "onwards" or "onward" after a date is "since" (`1900/..`), the date itself included, like "from" and "or
 * later".
 *
 * **Earliest year.** {@link ParseHistoricalDateOptions.minYear} refuses text whose range starts before a year (a `too-early` error),
 * for a store whose sort columns cannot hold year 0 or other early years. With {@link ParseHistoricalDateOptions.clampMinYear} a value
 * that only reaches back before that year (`00XX`, "1st century", `000X` with `minYear: 1`) is kept and its range starts on 1 January
 * of `minYear`; a value wholly before it is still refused. {@link parseEDTF} and {@link edtfRange} take the same options for stored
 * values ({@link EdtfMinYearOptions}).
 *
 * **English words only.** The qualifier and range words (`c.`, `circa`, `about`, `probably`, `before`, `after`, `between`, `to`,
 * season names, `century`...) are English whatever the locale; only month names are also read in `locale`. The descriptions and
 * messages can be translated with {@link EdtfText}.
 */

// ───────────────────────────── types

/** One EDTF date as {@link parseEDTF} reads it. Each part keeps its digits as written, `X` for an unspecified digit. */
export type EdtfDate = {
	/** Four characters, digits or `X`: `1850`, `185X`. */
	year: string;
	/** Two characters: a month `01`–`12` (digits or `X`) or a season / quarter code `21`–`41`. Absent for a year. */
	month?: string;
	/** Two characters, digits or `X`. Absent for a year or a month. */
	day?: string;
	/** `~` or `%`: the date is about right. */
	approximate: boolean;
	/** `?` or `%`: the date may be wrong. */
	uncertain: boolean;
};

/** The end of an interval: a date, open (`..`, no limit) or unknown (empty: there is a limit but it is not known). */
export type EdtfEnd = EdtfDate | 'open' | 'unknown';

/** An EDTF value: one date, or an interval `start/end`. */
export type Edtf = { type: 'date'; date: EdtfDate } | { type: 'interval'; start: EdtfEnd; end: EdtfEnd };

/** Earliest and latest day a value can mean, as `YYYY-MM-DD`; `null` for an open or unknown end. Sort by `earliest`, then `latest`. */
export type EdtfRange = { earliest: string | null; latest: string | null };

/** How far an approximate date (`~` or `%`) reaches on each side, by its precision. Defaults: 5 years, 1 month, 7 days; 0 for no widening. */
export type EdtfApproximation = { years?: number; months?: number; days?: number };

/**
 * What went wrong in {@link parseHistoricalDate}: the text is empty, not understood, a date that does not exist, a numeric date that
 * could be day/month or month/day, a range that ends before it starts, or (only with {@link ParseHistoricalDateOptions.minYear}) a
 * date earlier than the earliest year accepted.
 */
export type HistoricalDateErrorCode = 'empty' | 'unrecognized' | 'invalid-date' | 'ambiguous' | 'reversed' | 'too-early';

/** A text {@link parseHistoricalDate} understood. */
export type HistoricalDate = {
	ok: true;
	/** The EDTF string to store, e.g. `1850~`. */
	edtf: string;
	/** Earliest and latest day (see {@link edtfRange}). */
	range: EdtfRange;
	/** The readable text (see {@link formatEDTF}), e.g. "about 1850". */
	description: string;
};

/** A text {@link parseHistoricalDate} could not read. */
export type HistoricalDateError = {
	ok: false;
	code: HistoricalDateErrorCode;
	/** The part of the text that was not understood (or the whole text). */
	part: string;
	/** A readable message, from {@link EdtfText}. */
	message: string;
};

/** The wording of {@link formatEDTF}, {@link formatHistoricalRange} and the messages of {@link parseHistoricalDate}. Functions take values already formatted for the locale. Pass a partial set to translate. */
export type EdtfText = {
	/** An approximate date (`~`): "about 1850". */
	approximate: (date: string) => string;
	/** An uncertain date (`?`): "1850?". Both (`%`) is `approximate(uncertain(date))`. */
	uncertain: (date: string) => string;
	/** A season, quarter, quadrimester or semester (`code` 21–41) of a year: "spring 1921", "Q1 1921". */
	season: (code: number, year: string) => string;
	/** A decade (`185X`), from its first year: "1850s". */
	decade: (year: string) => string;
	/** A century (`18XX`), by its ordinal number: 19 is "19th century". */
	century: (n: number) => string;
	/** A date with other unspecified digits (`198X-04`), as the span it can fall in: "sometime in April 1980 – April 1989". */
	unspecified: (span: string) => string;
	/**
	 * A year whose month (and day) is unspecified (`1850-XX`, `1850-XX-XX`), from the year: "1850 (month unknown)". Optional: without
	 * it the year is written alone ("1850"), as in 1.85.
	 */
	unknownMonth?: (year: string) => string;
	/**
	 * A month whose day is unspecified (`1850-04-XX`), from the month and year: "April 1850 (day unknown)". Optional: without it the
	 * month is written alone ("April 1850"), as in 1.85.
	 */
	unknownDay?: (month: string) => string;
	/** An interval with both ends: "1850 to 1855". */
	interval: (start: string, end: string) => string;
	/** An open start by the date after the end: typed "before 1857" (`../1856`), and a stored `../1899` read by the rounder year: "before 1900". Other stored open starts (`../1900`) use {@link EdtfText.until}. */
	before: (date: string) => string;
	/** An open end by the date before the start: typed "after 1905" (`1906/..`), and a stored `1901/..` read by the rounder year: "after 1900". Other stored open ends (`1900/..`) use {@link EdtfText.from}. */
	after: (date: string) => string;
	/** An unknown end of an interval (`/1900`). */
	unknown: string;
	/** Two values joined by {@link formatHistoricalRange}: "1850–1855", "about 1850 – spring 1921". */
	range: (start: string, end: string) => string;
	/** An open end (`1900/..`), and a span with a start only ({@link historicalRangeLabel}): "from 1900". */
	from: (start: string) => string;
	/** An open start (`../1900`), and a span with an end only ({@link historicalRangeLabel}): "until 1900". */
	until: (end: string) => string;
	/** A lifespan with a birth only ({@link historicalRangeLabel} `lifespan`): "born 1850". */
	born: (start: string) => string;
	/** A lifespan with a death only ({@link historicalRangeLabel} `lifespan`): "died 1857". */
	died: (end: string) => string;
	/**
	 * {@link historicalRangeLabel}: the same value as start and end, from its text. Optional: without it the value is written once
	 * ("1850"); `(d) => \`${d} – ${d}\`` writes it twice.
	 */
	same?: (date: string) => string;
	/**
	 * {@link historicalRangeLabel}: an open range (`1850/..`, `../1900`) given with another value, as one side of the pair: from its own
	 * reading ("from 1850", "before 1900"), its closed end ("1850") and the word it reads with. Optional: without it the closed end stands
	 * for it ("1850–1860"); `(reading) => reading` gives "from 1850 – 1860".
	 */
	pairOpen?: (reading: string, closed: string, word: HistoricalRangeOpenWord) => string;
	/**
	 * {@link historicalRangeLabel} `span`: a start alone, from its text and what it is. Optional: without it "from 1768", and an open
	 * range as it reads ("from 1850" for `1850/..`, not "from from 1850").
	 */
	spanStart?: (date: string, value: HistoricalRangeValue) => string;
	/** {@link historicalRangeLabel} `span`: an end alone. Optional: without it "until 1790", and an open range as it reads. */
	spanEnd?: (date: string, value: HistoricalRangeValue) => string;
	/**
	 * {@link historicalRangeLabel} `lifespan`: a birth alone. Optional: without it "born 1850", "born before 1900" for an open range
	 * that reads "before" or "after", and an open range that reads "from" or "until" bare ("from 1850").
	 */
	lifespanStart?: (date: string, value: HistoricalRangeValue) => string;
	/** {@link historicalRangeLabel} `lifespan`: a death alone. Optional: without it "died 1857", with open ranges as for {@link EdtfText.lifespanStart}. */
	lifespanEnd?: (date: string, value: HistoricalRangeValue) => string;
	/** {@link historicalRangeLabel} `point`: the date given as the start, alone. Optional: without it the date bare ("1850"). */
	pointStart?: (date: string, value: HistoricalRangeValue) => string;
	/** {@link historicalRangeLabel} `point`: the date given as the end, alone. Optional: without it the date bare ("1857"); `(d) => \`until ${d}\`` gives "until 1857". */
	pointEnd?: (date: string, value: HistoricalRangeValue) => string;
	/** Error: nothing was typed. */
	empty: string;
	/** Error: a part of the text is not a date this parser knows. */
	unrecognized: (part: string) => string;
	/** Error: a date that does not exist (30 February, month 13). */
	invalidDate: (part: string) => string;
	/** Error: typed `YYYY-NN` with NN a season code that cannot end a range of years (`1930-24`). */
	ambiguous: (part: string) => string;
	/** Error: a range whose end comes before its start. */
	reversed: (part: string) => string;
	/** Error: a date earlier than {@link ParseHistoricalDateOptions.minYear}, from the text and that year. Optional: missing, the English message is used. */
	tooEarly?: (part: string, minYear: string) => string;
};

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const ORD = ['first', 'second', 'third'];
/** 1st, 2nd, 3rd, 4th, 11th, 21st... */
const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const DEFAULTS: EdtfText = {
	approximate: (d) => `about ${d}`,
	uncertain: (d) => `${d}?`,
	season: (c, y) =>
		c <= 24 ? `${SEASONS[c - 21]} ${y}`
		: c <= 28 ? `${SEASONS[c - 25]} ${y} (Northern Hemisphere)`
		: c <= 32 ? `${SEASONS[c - 29]} ${y} (Southern Hemisphere)`
		: c <= 36 ? `Q${c - 32} ${y}`
		: c <= 39 ? `${ORD[c - 37]} four months of ${y}`
		: `${ORD[c - 40]} half of ${y}`,
	decade: (y) => `${y}s`,
	century: (n) => `${ordinal(n)} century`,
	unspecified: (s) => `sometime in ${s}`,
	interval: (a, b) => `${a} to ${b}`,
	before: (b) => `before ${b}`,
	after: (a) => `after ${a}`,
	unknown: 'unknown',
	range: (a, b) => (/\s/.test(a + b) ? `${a} – ${b}` : `${a}–${b}`),
	from: (a) => `from ${a}`,
	until: (b) => `until ${b}`,
	born: (a) => `born ${a}`,
	died: (b) => `died ${b}`,
	empty: 'Enter a date.',
	unrecognized: (p) => `"${p}" is not a date this field understands.`,
	invalidDate: (p) => `${p} is not a real date.`,
	ambiguous: (p) => `${p} could be a season or a range of years: write the season as a word (winter 1921) or the years in full (1921 to 1924).`,
	reversed: (p) => `${p} ends before it starts.`,
	tooEarly: (p, y) => `${p} is too early: the earliest year accepted is ${y}.`
};
/** The English wording of {@link formatEDTF} and the messages of {@link parseHistoricalDate}. */
export const EDTF_TEXT: Readonly<EdtfText> = DEFAULTS;

/** Thrown by {@link parseEDTF} and {@link edtfRange} for a string that is not EDTF they support. The message names the part. */
export class EdtfError extends Error {
	/** `too-early` for a value refused by {@link EdtfMinYearOptions.minYear}; undefined for a string that is not supported EDTF. */
	readonly code?: 'too-early';
	constructor(message: string, code?: 'too-early') {
		super(message);
		this.name = 'EdtfError';
		if (code) this.code = code;
	}
}

/**
 * The earliest year a stored value may reach, for {@link parseEDTF} and {@link edtfRange} (and, typed, {@link ParseHistoricalDateOptions}).
 * Each value is judged by the days it names, not widened for approximation.
 */
export type EdtfMinYearOptions = {
	/**
	 * The earliest year accepted: a value whose range starts in an earlier year is refused (an {@link EdtfError} with `code` `too-early`).
	 * An open start (`../1900`) is accepted when its end is not earlier. Default: none.
	 */
	minYear?: number;
	/**
	 * Keep a value that straddles `minYear` (starts before it and ends in or after it: `00XX`, `000X`, `0000/0010` with `minYear: 1`):
	 * its range starts on 1 January of `minYear` instead (the EDTF itself is not changed). A value wholly before `minYear` is still
	 * refused. The earliest day of any range, widened for approximation too, is then never before 1 January of `minYear`. An open start
	 * (`../0150`) has no earliest day to clamp: it keeps `earliest: null`. Default `false`.
	 */
	clampMinYear?: boolean;
};

/** The options of {@link edtfRange}: how far an approximate date reaches, and the earliest year accepted. */
export type EdtfRangeOptions = EdtfMinYearOptions & {
	/** How far an approximate date widens (default 5 years, 1 month or 7 days, by its precision). */
	approximate?: EdtfApproximation;
};

// ───────────────────────────── calendar arithmetic

const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const daysIn = (y: number, m: number) => (m === 2 ? (leap(y) ? 29 : 28) : [4, 6, 9, 11].includes(m) ? 30 : 31);
type Ymd = [number, number, number];
const p2 = (n: number) => String(n).padStart(2, '0');
const iso = ([y, m, d]: Ymd) => `${String(y).padStart(4, '0')}-${p2(m)}-${p2(d)}`;
const MIN: Ymd = [0, 1, 1];
const MAX: Ymd = [9999, 12, 31];
const cmp = (a: Ymd, b: Ymd) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
/** Days since 0000-03-01 of a proleptic Gregorian date (Howard Hinnant's days_from_civil). */
function dayNo([y, m, d]: Ymd): number {
	const yy = m <= 2 ? y - 1 : y;
	const era = Math.floor(yy / 400), yoe = yy - era * 400;
	const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
	return era * 146097 + yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
}
function fromDayNo(z: number): Ymd {
	const era = Math.floor(z / 146097), doe = z - era * 146097;
	const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
	const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
	const mp = Math.floor((5 * doy + 2) / 153), d = doy - Math.floor((153 * mp + 2) / 5) + 1, m = mp + (mp < 10 ? 3 : -9);
	return [yoe + era * 400 + (m <= 2 ? 1 : 0), m, d];
}
const clamp = (a: Ymd): Ymd => (cmp(a, MIN) < 0 ? MIN : cmp(a, MAX) > 0 ? MAX : a);
function addMonths([y, m, d]: Ymd, n: number, end: boolean): Ymd {
	const t = y * 12 + (m - 1) + n, yy = Math.floor(t / 12), mm = (t % 12 + 12) % 12 + 1;
	return [yy, mm, end ? daysIn(yy, mm) : Math.min(d, daysIn(yy, mm))];
}
/** Moves a range end by the approximation for its precision (sign -1 for the earliest, +1 for the latest). */
function widen(a: Ymd, precision: 'year' | 'month' | 'day', sign: 1 | -1, ap: Required<EdtfApproximation>): Ymd {
	if (precision === 'day') return clamp(fromDayNo(dayNo(a) + sign * ap.days));
	return clamp(addMonths(a, sign * (precision === 'year' ? ap.years * 12 : ap.months), sign > 0));
}

// ───────────────────────────── EDTF

const DATE = /^([\dX]{4})(?:-([\dX]{2})(?:-([\dX]{2}))?)?([?~%])?$/;
/** Season, quarter, quadrimester and semester codes: [first month, last month (13+ is the next year)]. */
const SEASON_MONTHS: Record<number, [number, number]> = {
	21: [3, 5], 22: [6, 8], 23: [9, 11], 24: [12, 14],
	25: [3, 5], 26: [6, 8], 27: [9, 11], 28: [12, 14],
	29: [9, 11], 30: [12, 14], 31: [3, 5], 32: [6, 8],
	33: [1, 3], 34: [4, 6], 35: [7, 9], 36: [10, 12],
	37: [1, 4], 38: [5, 8], 39: [9, 12],
	40: [1, 6], 41: [7, 12]
};
const matches = (pattern: string, n: number, width: number) => [...String(n).padStart(width, '0')].every((c, i) => pattern[i] === 'X' || pattern[i] === c);
const isSeason = (d: EdtfDate) => !!d.month && !d.month.includes('X') && +d.month > 12;

/** First (or last, with `last`) real day an EDTF date can mean, ignoring approximation; undefined when there is none (1850-02-30). */
function bound(d: EdtfDate, last: boolean): Ymd | undefined {
	if (isSeason(d)) {
		if (d.year.includes('X')) {
			const y0 = +d.year.replaceAll('X', last ? '9' : '0');
			return bound({ ...d, year: String(y0).padStart(4, '0') }, last);
		}
		const [a, b] = SEASON_MONTHS[+d.month!];
		const m = last ? b : a, y = +d.year + (m > 12 ? 1 : 0), mm = m > 12 ? m - 12 : m;
		return clamp([y, mm, last ? daysIn(y, mm) : 1]);
	}
	const step = last ? -1 : 1;
	const range = (from: number, to: number) => { const out: number[] = []; for (let i = last ? to : from; last ? i >= from : i <= to; i += step) out.push(i); return out; };
	const years = d.year.includes('X') ? range(+d.year.replaceAll('X', '0'), +d.year.replaceAll('X', '9')).filter((y) => matches(d.year, y, 4)) : [+d.year];
	const months = d.month ? range(1, 12).filter((m) => matches(d.month!, m, 2)) : range(1, 12);
	const days = range(1, 31).filter((n) => !d.day || matches(d.day, n, 2));
	for (const y of years)
		for (const m of months)
			for (const n of days) if (n <= daysIn(y, m)) return [y, m, n];
	return undefined;
}

function parseDate(s: string): EdtfDate {
	const m = DATE.exec(s);
	if (!m) throw new EdtfError(`"${s}" is not an EDTF date`);
	const [, year, month, day, q] = m;
	const d: EdtfDate = { year, approximate: q === '~' || q === '%', uncertain: q === '?' || q === '%' };
	if (month !== undefined) d.month = month;
	if (day !== undefined) d.day = day;
	if (month && !month.includes('X') && +month > 12) {
		if (!SEASON_MONTHS[+month]) throw new EdtfError(`"${month}" in "${s}" is neither a month nor a season code`);
		if (day !== undefined) throw new EdtfError(`a season ("${month}") has no day, in "${s}"`);
	}
	if (!bound(d, false)) throw new EdtfError(`"${s}" is not a real date`);
	return d;
}

/**
 * Reads an EDTF string into a typed {@link Edtf}, or throws an {@link EdtfError} naming the part it does not support.
 *
 * ```ts
 * parseEDTF('1850~/1855-03'); // { type: 'interval', start: { year: '1850', approximate: true, ... }, end: { year: '1855', month: '03', ... } }
 * parseEDTF('00XX', { minYear: 1 });                      // throws EdtfError (code 'too-early')
 * parseEDTF('00XX', { minYear: 1, clampMinYear: true });  // { type: 'date', date: { year: '00XX', ... } }
 * ```
 *
 * With `minYear` (see {@link EdtfMinYearOptions}), a value earlier than that year throws an {@link EdtfError} whose `code` is `too-early`.
 */
export function parseEDTF(edtf: string, options: EdtfMinYearOptions = {}): Edtf {
	const v = parseValue(edtf);
	if (options.minYear !== undefined) limited(v, String(edtf).trim(), approx(), options);
	return v;
}

function parseValue(edtf: string): Edtf {
	const s = String(edtf ?? '').trim();
	if (!s) throw new EdtfError('an empty string is not EDTF');
	if (/[Tt:]/.test(s)) throw new EdtfError(`times are not supported, in "${s}"`);
	const parts = s.split('/');
	if (parts.length > 2) throw new EdtfError(`"${s}" has more than one "/"`);
	if (parts.length === 1) return { type: 'date', date: parseDate(s) };
	const end = (p: string): EdtfEnd => (p === '..' ? 'open' : p === '' ? 'unknown' : parseDate(p));
	const start = end(parts[0]), stop = end(parts[1]);
	if (typeof start === 'string' && typeof stop === 'string') throw new EdtfError(`"${s}" has no date at either end`);
	if (typeof start !== 'string' && typeof stop !== 'string' && cmp(bound(start, false)!, bound(stop, true)!) > 0) throw new EdtfError(`"${s}" ends before it starts`);
	return { type: 'interval', start, end: stop };
}

/** Whether `text` is an EDTF string this module supports (see {@link parseEDTF}). */
export function isEDTF(text: string): boolean {
	try {
		parseEDTF(text);
		return true;
	} catch {
		return false;
	}
}

const precisionOf = (d: EdtfDate) => (d.day ? 'day' : d.month ? 'month' : 'year');
function dateRange(d: EdtfDate, ap: Required<EdtfApproximation>): [Ymd, Ymd] {
	let a = bound(d, false)!, b = bound(d, true)!;
	if (d.approximate) {
		a = widen(a, precisionOf(d), -1, ap);
		b = widen(b, precisionOf(d), 1, ap);
	}
	return [a, b];
}
const approx = (o?: EdtfApproximation): Required<EdtfApproximation> => ({ years: o?.years ?? 5, months: o?.months ?? 1, days: o?.days ?? 7 });

/** No widening for approximation: what a value names, for `minYear`. */
const UNWIDENED: EdtfApproximation = { years: 0, months: 0, days: 0 };

/** The range of a parsed value, widened by `ap`, with no `minYear`. */
function rangeOf(v: Edtf, ap: Required<EdtfApproximation>): EdtfRange {
	if (v.type === 'date') {
		const [a, b] = dateRange(v.date, ap);
		return { earliest: iso(a), latest: iso(b) };
	}
	const end = (e: EdtfEnd, i: 0 | 1) => (typeof e === 'string' ? null : iso(dateRange(e, ap)[i]));
	return { earliest: end(v.start, 0), latest: end(v.end, 1) };
}

/** A year of a `YYYY-MM-DD` day. */
const yearOfDay = (day: string) => +day.slice(0, 4);

/**
 * The range of `v` under `minYear`: refused (an EdtfError, code `too-early`) when the first day it names (the end, for an open start),
 * not widened for approximation, is in an earlier year, unless `clampMinYear` and its last day named is not (an open or unknown end reaches
 * on); then, and for any range under `clampMinYear`, an earliest day before 1 January of `minYear` becomes that day.
 */
function limited(v: Edtf, text: string, ap: Required<EdtfApproximation>, { minYear, clampMinYear }: EdtfMinYearOptions): EdtfRange {
	const r = rangeOf(v, ap);
	if (minYear === undefined) return r;
	const named = rangeOf(v, approx(UNWIDENED)), first = (named.earliest ?? named.latest)!;
	if (yearOfDay(first) < minYear && !(clampMinYear && (!named.latest || yearOfDay(named.latest) >= minYear)))
		throw new EdtfError(`"${text}" is earlier than the year ${minYear}`, 'too-early');
	const floor = `${String(minYear).padStart(4, '0')}-01-01`;
	return clampMinYear && r.earliest && r.earliest < floor ? { ...r, earliest: floor } : r;
}

/**
 * The earliest and latest day an EDTF value can mean, as `YYYY-MM-DD`, for sorting and filtering. An open or unknown end is `null`
 * (sort those first or last as suits the list). An approximate date widens by `approximate` (default 5 years, 1 month or 7 days,
 * by its precision), given on its own (`edtfRange(v, { years: 10 })`) or in the options (`edtfRange(v, { approximate: { years: 10 } })`).
 * Throws an {@link EdtfError} for a string that is not supported EDTF.
 *
 * With `minYear` (see {@link EdtfRangeOptions}) a value earlier than that year throws an {@link EdtfError} whose `code` is
 * `too-early`; with `clampMinYear` too, a value that straddles it is kept and its range starts on 1 January of `minYear` (an open
 * start such as `../0150` keeps `earliest: null`).
 *
 * ```ts
 * edtfRange('1850~');                    // { earliest: '1845-01-01', latest: '1855-12-31' }
 * edtfRange('1850~', { years: 2 });      // { earliest: '1848-01-01', latest: '1852-12-31' }
 * edtfRange('1921-21');                  // { earliest: '1921-03-01', latest: '1921-05-31' }
 * edtfRange('../1900');                  // { earliest: null, latest: '1900-12-31' }
 * edtfRange('00XX', { minYear: 1, clampMinYear: true });              // { earliest: '0001-01-01', latest: '0099-12-31' }
 * edtfRange('0001~', { approximate: { years: 2 }, minYear: 1, clampMinYear: true }); // { earliest: '0001-01-01', latest: '0003-12-31' }
 * ```
 */
export function edtfRange(edtf: string | Edtf, approximate?: EdtfApproximation): EdtfRange;
export function edtfRange(edtf: string | Edtf, options: EdtfRangeOptions): EdtfRange;
export function edtfRange(edtf: string | Edtf, arg?: EdtfApproximation | EdtfRangeOptions): EdtfRange {
	const v = edtf && typeof edtf === 'object' ? edtf : parseValue(edtf as string);
	// the options form names `approximate`, `minYear` or `clampMinYear`; an approximation names `years`, `months` or `days` (`{}` is both, alike)
	const o: EdtfRangeOptions = arg && ('approximate' in arg || 'minYear' in arg || 'clampMinYear' in arg) ? arg : { approximate: arg as EdtfApproximation | undefined };
	return limited(v, typeof edtf === 'string' ? edtf.trim() : 'the value', approx(o.approximate), o);
}

// ───────────────────────────── readable text

/** A UTC `Date` for a calendar day, also for years below 100 (which `Date.UTC` would move to the 1900s). */
function utc([y, m, d]: Ymd): Date {
	const t = new Date(0);
	t.setUTCFullYear(y, m - 1, d);
	return t;
}
const yearText = (y: number) => String(y);

function dateText(d: EdtfDate, locale: string | undefined, T: EdtfText): string {
	let s: string;
	const plainYear = !d.year.includes('X');
	const allX = (p?: string) => p === undefined || p === 'XX';
	const monthText = () => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'long' }).format(utc([+d.year, +d.month!, 1]));
	if (isSeason(d) && plainYear) s = T.season(+d.month!, yearText(+d.year));
	// an unspecified month or day has its own wording only when the labels give one: else the year or the month alone, as in 1.85
	else if (plainYear && d.month === 'XX' && allX(d.day) && T.unknownMonth) s = T.unknownMonth(yearText(+d.year));
	else if (plainYear && d.month && !d.month.includes('X') && d.day === 'XX' && T.unknownDay) s = T.unknownDay(monthText());
	else if (plainYear && d.month && !d.month.includes('X') && d.day && !d.day.includes('X'))
		s = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }).format(utc([+d.year, +d.month, +d.day]));
	else if (plainYear && d.month && !d.month.includes('X') && allX(d.day)) s = monthText();
	else if (plainYear && allX(d.month) && allX(d.day)) s = yearText(+d.year);
	else if (/^\d{3}X$/.test(d.year) && allX(d.month) && allX(d.day)) s = T.decade(yearText(+d.year.replace('X', '0')));
	else if (/^\d{2}XX$/.test(d.year) && allX(d.month) && allX(d.day)) s = T.century(+d.year.slice(0, 2) + 1);
	else s = T.unspecified(formatDateRange(iso(bound(d, false)!), iso(bound(d, true)!), locale, T));
	if (d.uncertain) s = T.uncertain(s);
	if (d.approximate) s = T.approximate(s);
	return s;
}

/** How round a year reads: trailing zeros count twice, a last digit of 5 once (1900 > 1910 > 1905 > 1906). */
function roundness(y: number): number {
	let z = 0;
	while (z < 4 && y % 10 ** (z + 1) === 0) z++;
	return z * 2 + (y % 10 === 5 ? 1 : 0);
}

/**
 * Readable text for an EDTF value, in `locale` (month names from `Intl`, default: the runtime's) and the wording of `text` (see
 * {@link EdtfText}). A string that is not supported EDTF comes back unchanged, so a list never fails on one bad row.
 *
 * ```ts
 * formatEDTF('1850~', 'en-US');      // "about 1850"
 * formatEDTF('1921-21', 'en-US');    // "spring 1921"
 * formatEDTF('1850-03-12', 'en-GB'); // "12 March 1850"
 * formatEDTF('185X/1872', 'en-US');  // "1850s to 1872"
 * formatEDTF('../1899', 'en-US');    // "before 1900"
 * formatEDTF('../1900', 'en-US');    // "until 1900"
 * formatEDTF('1901/..', 'en-US');    // "after 1900"
 * formatEDTF('1906/..', 'en-US');    // "after 1905"
 * ```
 */
export function formatEDTF(edtf: string | Edtf, locale?: string, text: Partial<EdtfText> = {}): string {
	let v: Edtf;
	try {
		v = edtf && typeof edtf === 'object' ? edtf : parseEDTF(edtf as string);
	} catch {
		return String(edtf ?? '');
	}
	const T = { ...DEFAULTS, ...text };
	if (v.type === 'date') return dateText(v.date, locale, T);
	const open = openReading(v, locale, T);
	if (open) return T[open.word](open.date);
	return T.interval(endText(v.start, locale, T), endText(v.end, locale, T));
}

const endText = (e: EdtfEnd, locale: string | undefined, T: EdtfText) => (e === 'unknown' ? T.unknown : e === 'open' ? '' : dateText(e, locale, T));

/**
 * The reading of an interval with an open end, or `undefined` for any other value: the word and the date it goes with. An open end on a whole
 * year reads by the rounder of the two years beside it: ../1899 is "before 1900" and 1906/.. "after 1905", but ../1900 is "until 1900" and
 * 1900/.. "from 1900". Typed text keeps its own words (see parseHistoricalDate); this is for stored values.
 */
function openReading(v: Edtf, locale: string | undefined, T: EdtfText): { word: 'before' | 'until' | 'after' | 'from'; date: string } | undefined {
	if (v.type !== 'interval' || (v.start !== 'open' && v.end !== 'open')) return undefined;
	const yearOf = (e: EdtfEnd) => (typeof e !== 'string' && !e.month && /^\d{4}$/.test(e.year) ? e : undefined);
	const beside = (e: EdtfDate, y: number) => dateText({ ...e, year: String(y).padStart(4, '0') }, locale, T);
	if (v.start === 'open') {
		const e = yearOf(v.end), y = e && +e.year;
		return e && y! < 9999 && roundness(y! + 1) > roundness(y!) ? { word: 'before', date: beside(e, y! + 1) } : { word: 'until', date: endText(v.end, locale, T) };
	}
	const e = yearOf(v.start), y = e && +e.year;
	return e && y! > 1 && roundness(y! - 1) > roundness(y!) ? { word: 'after', date: beside(e, y! - 1) } : { word: 'from', date: endText(v.start, locale, T) };
}

/**
 * Two EDTF values, such as the start and end of an event or a birth and a death, as one string: "1850–1855", "about 1850 – spring
 * 1921", "from 1850", "until 1900". Either may be empty; both empty gives `''`, and the same value twice is written once.
 *
 * ```ts
 * formatHistoricalRange('1850~', '1921-21', 'en-US'); // "about 1850 – spring 1921"
 * formatHistoricalRange('1850', null);               // "from 1850"
 * ```
 */
export function formatHistoricalRange(start: string | null | undefined, end: string | null | undefined, locale?: string, text: Partial<EdtfText> = {}): string {
	return historicalRangeLabel(start, end, { locale, text });
}

/**
 * What a pair of values means, for {@link historicalRangeLabel}: a `span` (an event, an office, a building: "from 1768", "until 1790"),
 * a `lifespan` (a birth and a death: "born 1850", "died 1857") or a `point` (one date, such as the day of an event, that may be given
 * as either value: written bare, "1850").
 */
export type HistoricalRangeContext = 'span' | 'lifespan' | 'point';

/** The word an open range reads with (see {@link formatEDTF}): `../1899` "before 1900", `../1900` "until 1900", `1901/..` "after 1900", `1900/..` "from 1900". */
export type HistoricalRangeOpenWord = 'before' | 'until' | 'after' | 'from';

/** What a value given alone to {@link historicalRangeLabel} is, for the lone-value keys of {@link EdtfText} (`spanStart`, `lifespanEnd`...). */
export type HistoricalRangeValue = {
	/** The value as given (trimmed). */
	edtf: string;
	/** Whether it is an interval (`1850/1855`, and an open range such as `1850/..`). `false` for a date and for text that is not EDTF. */
	interval: boolean;
	/** For an open range, the word it reads with (`before`, `until`, `after`, `from`); absent otherwise. */
	open?: HistoricalRangeOpenWord;
};

/** Options of {@link historicalRangeLabel}. */
export type HistoricalRangeLabelOptions = {
	/** What the two values are (default `span`). */
	context?: HistoricalRangeContext;
	/** Locale of month names (default: the runtime's). */
	locale?: string;
	/**
	 * Replaces the English wording (see {@link EdtfText}: `range`, `from`, `until`, `born`, `died` and the date wording). The optional
	 * keys `same`, `pairOpen`, `spanStart`, `spanEnd`, `lifespanStart`, `lifespanEnd`, `pointStart` and `pointEnd` replace the
	 * label's own phrases, for an app with wording of its own.
	 */
	text?: Partial<EdtfText>;
	/**
	 * Spaces around the dash between two values, always: "1850 – 1857" rather than "1850–1857" (two values with spaces in them always
	 * have them: "about 1850 – spring 1921"). Default `false`. A `text.range` of your own is used as given.
	 */
	spaced?: boolean;
};

/** The parsed value, or `undefined` for text that is not EDTF (it is then written as it is). */
const tryParse = (edtf: string): Edtf | undefined => {
	try {
		return parseEDTF(edtf);
	} catch {
		return undefined;
	}
};

/**
 * A start and an end (EDTF; either may be empty) as one label that fits what they are. Both: "1850–1857", "about 1850 – spring 1921"
 * (the same value twice is written once; `spaced` gives "1850 – 1857"). A start only: "from 1768" for a `span`, "born 1850" for a
 * `lifespan`, the bare date for a `point` ("1850"). An end only: "until 1790", "died 1857", or the bare date for a `point`. Neither:
 * `''`. In a `span`, a lone value that is itself an open range (`1850/..` reads "from 1850", `../1900` "until 1900") is written as it
 * reads, not "from from 1850". In a `lifespan` it keeps "born" and "died" when it reads "before" or "after" ("born after 1900"), and is
 * written bare when it reads "from" or "until" ("from 1850", not "born from 1850" or "died until 1900").
 *
 * With both values, an open range among them gives its closed end (EDTF has no range open at both ends): `'1850/..'` and `'1860'` are
 * "1850–1860", not "from 1850 – 1860", and `'1850/..'` with `'1850'` is "1850". Pure: runs on a server with no DOM.
 *
 * **Wording of your own.** Every phrase can be replaced through `text` (see {@link EdtfText}): `same` for one value given twice,
 * `pairOpen` for an open range in a pair, and per context the value alone: `spanStart` / `spanEnd`, `lifespanStart` /
 * `lifespanEnd`, `pointStart` / `pointEnd`, each given the text and what the value is ({@link HistoricalRangeValue}). Without them the
 * labels are as described above.
 *
 * ```ts
 * const text = {
 *   range: (a, b) => `${a} – ${b}`, interval: (a, b) => `${a} – ${b}`, from: (d) => `${d} or later`,
 *   same: (d) => `${d} – ${d}`, pairOpen: (reading) => reading,
 *   spanStart: (d, v) => (v.open ? d : `from ${d}`), lifespanStart: (d, v) => (v.open ? d : `born ${d}`),
 *   lifespanEnd: (d, v) => (v.interval ? d : `died ${d}`), pointEnd: (d) => `until ${d}`
 * };
 * historicalRangeLabel('1850', '1850', { text });                         // "1850 – 1850"
 * historicalRangeLabel('1850/..', '1860', { text });                      // "1850 or later – 1860"
 * historicalRangeLabel('../1899', null, { context: 'lifespan', text });   // "before 1900"
 * historicalRangeLabel(null, '1857', { context: 'point', text });         // "until 1857"
 * ```
 *
 * ```ts
 * historicalRangeLabel('1850', '1857', { context: 'lifespan' }); // "1850–1857"
 * historicalRangeLabel('1850', null, { context: 'lifespan' });   // "born 1850"
 * historicalRangeLabel(null, '1790', { context: 'span' });       // "until 1790"
 * historicalRangeLabel('1850~', null, { context: 'point' });     // "about 1850"
 * historicalRangeLabel('1850', '1857', { spaced: true });        // "1850 – 1857"
 * historicalRangeLabel('1850/..', null);                         // "from 1850"
 * ```
 */
export function historicalRangeLabel(start: string | null | undefined, end: string | null | undefined, { context = 'span', locale, text = {}, spaced = false }: HistoricalRangeLabelOptions = {}): string {
	const T = { ...DEFAULTS, ...(spaced ? { range: (x: string, y: string) => `${x} – ${y}` } : {}), ...text };
	const s = start?.trim() ?? '', e = end?.trim() ?? '';
	const vs = s ? tryParse(s) : undefined, ve = e ? tryParse(e) : undefined;
	const os = vs && openReading(vs, locale, T), oe = ve && openReading(ve, locale, T);
	/** The closed end of an open range (`1850/..` → 1850): EDTF has no range open at both ends, so there always is one. */
	const closed = (v: Extract<Edtf, { type: 'interval' }>) => dateText((v.start === 'open' ? v.end : v.start) as EdtfDate, locale, T);
	/** One value given twice: once, or as `text.same` says. */
	const same = (x: string) => (T.same ? T.same(x) : x);
	/** An open range in a pair: its closed end, or as `text.pairOpen` says from its reading. */
	const inPair = (raw: string, v: Edtf, o: NonNullable<ReturnType<typeof openReading>>) => {
		const c = closed(v as Extract<Edtf, { type: 'interval' }>);
		return T.pairOpen ? T.pairOpen(formatEDTF(raw, locale, text), c, o.word) : c;
	};
	if (s && e && s !== e && (os || oe)) {
		// one end is an open range: its closed end stands for it in a pair ("1850–1860", not "from 1850 – 1860")
		const a = os ? inPair(s, vs!, os) : formatEDTF(s, locale, text), b = oe ? inPair(e, ve!, oe) : formatEDTF(e, locale, text);
		return a === b ? same(a) : T.range(a, b);
	}
	const a = s ? formatEDTF(s, locale, text) : '';
	const b = e ? formatEDTF(e, locale, text) : '';
	if (a && b) return s === e ? same(a) : T.range(a, b);
	if (a) return lone(a, s, vs, os, true);
	return b ? lone(b, e, ve, oe, false) : '';

	/**
	 * One value alone, as the context's key of `text` says (`spanStart`, `lifespanEnd`...), else: bare for a `point`; an open range as it
	 * reads in a `span`, and with "born" / "died" in a `lifespan` only after "before" / "after".
	 */
	function lone(text: string, raw: string, v: Edtf | undefined, open: ReturnType<typeof openReading>, isStart: boolean): string {
		const own = (isStart ? { span: T.spanStart, lifespan: T.lifespanStart, point: T.pointStart } : { span: T.spanEnd, lifespan: T.lifespanEnd, point: T.pointEnd })[context];
		if (own) return own(text, { edtf: raw, interval: v?.type === 'interval', ...(open && { open: open.word }) });
		if (context === 'point') return text;
		if (open) return context === 'lifespan' && (open.word === 'before' || open.word === 'after') ? (isStart ? T.born(text) : T.died(text)) : text;
		return context === 'lifespan' ? (isStart ? T.born(text) : T.died(text)) : isStart ? T.from(text) : T.until(text);
	}
}

/**
 * A span of days (`YYYY-MM-DD`, as {@link edtfRange} returns) as short text at the coarsest precision that fits: whole years "1845–1855"
 * (or "1850"), whole months "March – May 1921" (`Intl` formatRange), else days. A `null` end is "…".
 *
 * ```ts
 * formatDateRange('1845-01-01', '1855-12-31');         // "1845–1855"
 * formatDateRange('1921-03-01', '1921-05-31', 'en-US'); // "March – May 1921"
 * ```
 */
export function formatDateRange(earliest: string | null, latest: string | null, locale?: string, text: Partial<EdtfText> = {}): string {
	const T = { ...DEFAULTS, ...text };
	const ymd = (s: string): Ymd => s.split('-').map(Number) as Ymd;
	if (!earliest || !latest) {
		const one = earliest ?? latest;
		if (!one) return '';
		const s = formatDateRange(one, one, locale, text);
		return earliest ? T.range(s, '…') : T.range('…', s);
	}
	const a = ymd(earliest), b = ymd(latest);
	if (a[1] === 1 && a[2] === 1 && b[1] === 12 && b[2] === 31) return a[0] === b[0] ? yearText(a[0]) : T.range(yearText(a[0]), yearText(b[0]));
	const fmt = (o: Intl.DateTimeFormatOptions) => {
		const f = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o });
		// ICU puts thin and narrow no-break spaces around the dash, by version: plain spaces read and compare the same everywhere
		return (cmp(a, b) === 0 ? f.format(utc(a)) : f.formatRange(utc(a), utc(b))).replace(/[\u2009\u202f]/g, ' ');
	};
	if (a[2] === 1 && b[2] === daysIn(b[0], b[1])) return fmt({ year: 'numeric', month: 'long' });
	return fmt({ year: 'numeric', month: 'short', day: 'numeric' });
}

// ───────────────────────────── free text

/** Options of {@link parseHistoricalDate}. */
export type ParseHistoricalDateOptions = {
	/** Locale of the description and of month names accepted besides English (default: the runtime's). */
	locale?: string;
	/** Replaces the English wording of the description and messages (see {@link EdtfText}). */
	text?: Partial<EdtfText>;
	/** How to read an all-numeric date such as 4/12/1921 whose day and month are both 12 or less. Default: the order of `locale` (the runtime's without one), so `en-US` reads month first and `en-GB` day first. */
	numericOrder?: 'dmy' | 'mdy';
	/** How far an approximate date reaches in `range` (see {@link edtfRange}). */
	approximate?: EdtfApproximation;
	/**
	 * The earliest year accepted: text whose range starts in an earlier year is a `too-early` error. The range is read without the
	 * widening of `approximate`: an approximate date counts by what it names, so `c. 1852` is accepted with `minYear: 1850` although its
	 * `range` reaches back to 1847 (and `c. 1` with `minYear: 1`, its range starting in year 0). An open start (`before 1900`) is
	 * accepted when its end is not earlier. `minYear: 1` refuses year 0, for a store whose sort columns are SQL dates. Default: none (0000
	 * is accepted). With `clampMinYear`, a date that only reaches back before that year is kept, its range starting on 1 January of it.
	 */
	minYear?: number;
	/**
	 * Keep text whose range straddles `minYear` (`1st century`, `000X`, `00XX` with `minYear: 1`) instead of refusing it: its `range`
	 * starts on 1 January of `minYear` (the EDTF is not changed). Text wholly before `minYear` is still a `too-early` error. The
	 * `earliest` of any range, widened for approximation too, is then never before that day. Default `false` (see {@link EdtfMinYearOptions}).
	 */
	clampMinYear?: boolean;
};

const EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Lowercase month names and abbreviations to month numbers: English, plus `locale`'s from Intl. */
function monthNames(locale?: string): Map<string, number> {
	const out = new Map<string, number>();
	EN_MONTHS.forEach((n, i) => {
		out.set(n, i + 1);
		out.set(n.slice(0, 3), i + 1);
	});
	out.set('sept', 9);
	if (locale)
		for (const month of ['long', 'short'] as const) {
			try {
				const f = new Intl.DateTimeFormat(locale, { month, timeZone: 'UTC' });
				for (let i = 0; i < 12; i++) out.set(f.format(Date.UTC(2000, i, 1)).toLowerCase().replace(/\.$/, ''), i + 1);
			} catch {
				/* an unknown locale: English only */
			}
		}
	return out;
}

const WORD_ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth', 'seventeenth', 'eighteenth', 'nineteenth', 'twentieth', 'twenty-first'];
const SEASON_WORDS: Record<string, number> = { spring: 21, summer: 22, autumn: 23, fall: 23, winter: 24 };

type Fail = { code: HistoricalDateErrorCode; part: string };
type Single = { date: string; approximate: boolean; uncertain: boolean };
const pad4 = (y: string) => y.padStart(4, '0');

/** One date in free text, with its qualifiers, as an EDTF date (without the qualifier character), or a failure. */
function single(raw: string, months: Map<string, number>, order: 'dmy' | 'mdy'): Single | Fail {
	let t = raw.trim().replace(/\.$/, '').trim();
	let approximate = false, uncertain = false;
	for (let changed = true; changed; ) {
		changed = false;
		const q = /^(circa|about|around|roughly|approximately|approx|abt|ca|c)(?:\.\s*|\s+|(?=\d))/.exec(t);
		if (q) { approximate = true; t = t.slice(q[0].length); changed = true; }
		const u = /^(probably|possibly|perhaps|maybe|likely)\s+/.exec(t);
		if (u) { uncertain = true; t = t.slice(u[0].length); changed = true; }
		const s = /\s*([?~%])$/.exec(t);
		if (s) { if (s[1] !== '?') approximate = true; if (s[1] !== '~') uncertain = true; t = t.slice(0, -s[0].length); changed = true; }
		const th = /^the\s+/.exec(t);
		if (th) { t = t.slice(th[0].length); changed = true; }
		if (/^~/.test(t)) { approximate = true; t = t.slice(1).trim(); changed = true; }
	}
	t = t.replace(/^(?:ad|a\.d\.)\s+/, '').replace(/\s+(?:ad|a\.d\.|ce|c\.e\.)$/, '').trim();
	const ok = (date: string): Single => ({ date, approximate, uncertain });
	const day = (y: string, m: number, d: number): Single | Fail => (m < 1 || m > 12 || d < 1 || d > daysIn(+y, m) ? { code: 'invalid-date', part: raw.trim() } : ok(`${pad4(y)}-${p2(m)}-${p2(d)}`));
	const month = (name: string) => months.get(name.replace(/\.$/, ''));
	let m: RegExpExecArray | null;
	const ORDINAL = '(?:st|nd|rd|th)?';
	const YEAR = '(\\d{3,4})';
	const MONTH = "([\\p{L}]+\\.?)";
	if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) return day(m[1], +m[2], +m[3]);
	if ((m = /^(\d{4})-(\d{1,2})$/.exec(t)) && +m[2] >= 1 && +m[2] <= 12) return ok(`${m[1]}-${p2(+m[2])}`);
	if ((m = new RegExp(`^${YEAR}$`).exec(t))) return ok(pad4(m[1]));
	// "the 1800s" is the century (18XX), as archives use it; "the 2000s" is the decade 2000–2009 (200X), as people use it
	if ((m = /^(\d{2,3})0'?s$/.exec(t))) return ok(m[1].length === 3 && m[1].endsWith('0') && m[1] !== '200' ? `${m[1].slice(0, 2)}XX` : `${m[1].padStart(3, '0')}X`);
	if ((m = /^(\d{1,2})(?:st|nd|rd|th)\s+(?:century|cent\.?|c\.?)$/.exec(t)) && +m[1] >= 1) return ok(`${p2(+m[1] - 1)}XX`);
	if ((m = /^([a-z-]+)\s+(?:century|cent\.?|c\.?)$/.exec(t)) && WORD_ORDINALS.includes(m[1])) return ok(`${p2(WORD_ORDINALS.indexOf(m[1]))}XX`);
	if ((m = new RegExp(`^(spring|summer|autumn|fall|winter)(?:\\s+of)?\\s+${YEAR}$`).exec(t))) return ok(`${pad4(m[2])}-${SEASON_WORDS[m[1]]}`);
	if ((m = new RegExp(`^q([1-4])\\s+${YEAR}$`).exec(t)) || (m = new RegExp(`^${YEAR}\\s+q([1-4])$`).exec(t))) {
		const [q, y] = /^\d{3,4}$/.test(m[1]) ? [m[2], m[1]] : [m[1], m[2]];
		return ok(`${pad4(y)}-${32 + +q}`);
	}
	if ((m = new RegExp(`^${MONTH}(?:\\s+of)?\\s+${YEAR}$`, 'u').exec(t)) && month(m[1])) return ok(`${pad4(m[2])}-${p2(month(m[1])!)}`);
	if ((m = new RegExp(`^(\\d{1,2})${ORDINAL}(?:\\s+of)?\\s+${MONTH}\\s+${YEAR}$`, 'u').exec(t)) && month(m[2])) return day(m[3], month(m[2])!, +m[1]);
	if ((m = new RegExp(`^${MONTH}\\s+(?:the\\s+)?(\\d{1,2})${ORDINAL}\\s+${YEAR}$`, 'u').exec(t)) && month(m[1])) return day(m[3], month(m[1])!, +m[2]);
	if ((m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{3,4})$/.exec(t))) {
		const a = +m[1], b = +m[2];
		return a > 12 || (order === 'dmy' && b <= 12) ? day(m[3], b, a) : day(m[3], a, b);
	}
	return { code: 'unrecognized', part: raw.trim() };
}

/** The season code groups: [first code, how many]. */
const SEASON_CYCLES: [number, number][] = [[21, 4], [25, 4], [29, 4], [33, 4], [37, 3], [40, 2]];
/** The EDTF date (no qualifier) just before (`dir` -1) or after (+1) `date` at the same precision: a year, month, day, season, decade or century; undefined for other shapes and past 0000 or 9999. */
function shift(date: string, dir: 1 | -1): string | undefined {
	let m: RegExpExecArray | null;
	const inRange = (y: number) => y >= 0 && y <= 9999;
	if (/^\d{4}$/.test(date)) return inRange(+date + dir) ? pad4(String(+date + dir)) : undefined;
	if ((m = /^(\d{4})-(2[1-9]|3\d|4[01])$/.exec(date))) {
		// seasons, hemisphere seasons, quarters, quadrimesters and semesters each cycle through their own codes
		const [first, size] = SEASON_CYCLES.find(([f, n]) => +m![2] >= f && +m![2] < f + n)!;
		const k = +m[1] * size + (+m[2] - first) + dir, y = Math.floor(k / size);
		return inRange(y) ? `${pad4(String(y))}-${first + (k % size)}` : undefined;
	}
	if ((m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(date))) {
		const [y, mm] = addMonths([+m[1], +m[2], 1], dir, false);
		return inRange(y) ? `${pad4(String(y))}-${p2(mm)}` : undefined;
	}
	if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
		const d = fromDayNo(dayNo(date.split('-').map(Number) as Ymd) + dir);
		return inRange(d[0]) ? iso(d) : undefined;
	}
	if ((m = /^(\d{3})X$/.exec(date))) return +m[1] + dir >= 0 && +m[1] + dir <= 999 ? `${String(+m[1] + dir).padStart(3, '0')}X` : undefined;
	if ((m = /^(\d{2})XX$/.exec(date))) return +m[1] + dir >= 0 && +m[1] + dir <= 99 ? `${p2(+m[1] + dir)}XX` : undefined;
	return undefined;
}

/** The day-month order of numeric dates in `locale` (the runtime's when undefined): `dmy` when the day comes before the month. */
function numericOrderOf(locale?: string): 'dmy' | 'mdy' {
	try {
		const parts = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' }).formatToParts(Date.UTC(2000, 11, 31)).map((p) => p.type);
		return parts.indexOf('day') < parts.indexOf('month') ? 'dmy' : 'mdy';
	} catch {
		return 'mdy';
	}
}

const qualified = (s: Single) => s.date + (s.approximate && s.uncertain ? '%' : s.approximate ? '~' : s.uncertain ? '?' : '');
const failed = <X extends object>(x: X | Fail): x is Fail => 'code' in x;

/** Words that qualify a whole date when written before it ("c.", "about", "probably", "~"), as `single` reads them. */
const LEADING = /^(?:(?:circa|about|around|roughly|approximately|approx|abt|ca|c)(?:\.\s*|\s+)?|(?:probably|possibly|perhaps|maybe|likely)\s+|~\s*)+$/;
/** An open range in the words it was typed with: the kind of word and the date as written (EDTF, qualified), for the description. */
type Open = { kind: 'before' | 'after' | 'until' | 'from'; date: string };
type Read = { edtf: string; open?: Open };

/** The free text as EDTF (with the wording of an open range), or a failure. */
function freeText(input: string, months: Map<string, number>, order: 'dmy' | 'mdy'): Read | Fail {
	const t = input.toLowerCase().replace(/[\u2013\u2014\u2212]/g, ' – ').replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
	const one = (s: string): Read | Fail => { const r = single(s, months, order); return failed(r) ? r : { edtf: qualified(r) }; };
	/**
	 * Two ends. An end of one or two digits after a plain year abbreviates it, and takes its qualifier too ("c. 1850-55" is about 1850 to
	 * about 1855: the abbreviation cannot carry its own). The same date at both ends is that date (1850-1850 is 1850).
	 */
	const pair = (a: string, b: string): Read | Fail => {
		const start = single(a, months, order);
		if (failed(start)) return start;
		const bb = b.trim();
		const end = /^\d{4}$/.test(start.date) && /^\d{1,2}$/.test(bb) ? { ...start, date: start.date.slice(0, 4 - bb.length) + bb } : single(bb, months, order);
		if (failed(end)) return end;
		const [s, e] = [qualified(start), qualified(end)];
		return { edtf: s === e ? s : `${s}/${e}` };
	};
	let m: RegExpExecArray | null;
	if ((m = /^between (.+?) and (.+)$/.exec(t))) return pair(m[1], m[2]);
	if ((m = /^from (.+?) (?:to|until|till|through|thru|-|–) (.+)$/.exec(t))) return pair(m[1], m[2]);
	// "before 1900" (and "prior to 1900") ends with 1899 and "after 1900" starts with 1901; "by", "until", "since", "from", "onwards" and
	// "or earlier/later" include the date. Before 0000 or after 9999 is outside the years EDTF can hold here (no BCE years, no five-digit years): an invalid date.
	const open = (s: string, kind: Open['kind']): Read | Fail => {
		const r = single(s, months, order);
		if (failed(r)) return r;
		const dir = kind === 'before' ? -1 : kind === 'after' ? 1 : 0;
		const date = dir ? shift(r.date, dir) : r.date;
		if (date === undefined) return { code: 'invalid-date', part: t };
		const q = qualified({ ...r, date });
		return { edtf: dir < 0 || kind === 'until' ? `../${q}` : `${q}/..`, open: { kind, date: qualified(r) } };
	};
	if ((m = /^(?:(?:since|from) )?(.+?) onwards?$/.exec(t))) return open(m[1], 'from');
	if ((m = /^(?:before|prior to) (.+)$/.exec(t))) return open(m[1], 'before');
	if ((m = /^after (.+)$/.exec(t))) return open(m[1], 'after');
	if ((m = /^(?:by|until|till|up to|no later than|not after) (.+)$/.exec(t))) return open(m[1], 'until');
	if ((m = /^(?:since|from|no earlier than|not before) (.+)$/.exec(t))) return open(m[1], 'from');
	if ((m = /^(.+?) or (?:earlier|before)$/.exec(t))) return open(m[1], 'until');
	if ((m = /^(.+?) or (?:later|after)$/.exec(t))) return open(m[1], 'from');
	if ((m = /^(.+?) (?:to|until|till|through|thru) (.+)$/.exec(t))) return pair(m[1], m[2]);
	if ((m = /^(.+?) [–-] (.+)$/.exec(t))) return pair(m[1], m[2]);
	// 1850-55 and 1850-1855, also after "c." or "about" (not EDTF, so the hyphen is a range). Four digits after the hyphen are always a
	// year (1855-1850 ends before it starts); two are a year when over 12 and after the start's last two digits, else a month or season
	// that does not exist (1850-13).
	if ((m = /^(.*?)(\d{3,4})-(\d{2}|\d{4})$/.exec(t)) && (!m[1] || LEADING.test(m[1]))) {
		const [, q, a, b] = m;
		if (b.length === 4 || (+b > 12 && +(a.padStart(4, '0').slice(0, 2) + b) > +a)) return pair(q + a, b);
		if (q && +b > 12) return { code: +b >= 21 && +b <= 41 ? 'ambiguous' : 'invalid-date', part: t };
	}
	return one(t);
}

/** The longest text `parseHistoricalDate` reads. */
const MAX_INPUT = 200;
/**
 * Reads a date as people write it and returns its EDTF string, its range and a readable description, or an error that names what
 * was not understood. Accepts (case-insensitive, English words; month names also in `locale`):
 *
 * - exact dates: `1850-03-12`, `12 March 1850`, `April 12, 1921`, `12 Apr 1921`, `12th of Mar. 1850`, `March 1850`, `1850`;
 *   numeric `4/12/1921` in the order of `locale` (month first in `en-US`, day first in `en-GB`) unless `numericOrder` says otherwise,
 *   and always day first when the first number is over 12
 * - approximate (near the date): `c. 1850`, `circa 1850`, `ca 1850`, `about 1850`, `around 1850`, `roughly 1850`, `approx. 1850`,
 *   `1850~` (EDTF `1850~`)
 * - uncertain (may be wrong): `1850?`, `probably 1850`, `possibly 1850`, `likely 1850` (`1850?`); both: `c. 1850?` (`1850%`)
 * - seasons and quarters: `spring 1921`, `summer`, `autumn` / `fall`, `winter 1921` (`1921-21` to `1921-24`), `Q1 1921` (`1921-33`)
 * - decades and centuries: `1850s`, `the 1850's` (`185X`), `19th century`, `nineteenth century`, `the 1800s` (`18XX`)
 * - ranges: `1850-1855`, `1850-55`, `1921-24`, `1850–55`, `1850 to 1855`, `from 1850 until 1855`, `between 1850 and 1855` (`1850/1855`); each end may be
 *   any form above (`c. 1850 to spring 1855`). An abbreviated end takes the start's century and qualifier (`c. 1850-55` is `1850~/1855~`);
 *   the same date at both ends is that date (`1850-1850` is `1850`); a range that ends before it starts is a `reversed` error
 *   (`1855-1850`)
 * - open ranges, as the words say: `before 1900`, `prior to 1900` (`../1899`), `by 1900`, `until 1900`, `1900 or earlier` (`../1900`);
 *   `after 1900` (`1901/..`), `since 1900`, `from 1900`, `1900 or later`, `1900 onwards`, `1900 onward` (`1900/..`). "before" and "after" step a month, a day, a season, a decade or
 *   a century the same way (`before March 1900` is `../1900-02`). The description keeps the words typed ("since 1911" is "from 1911",
 *   "before 1900?" stays). Not before 0000 or after 9999 (`invalid-date`).
 * - the 2000s is the decade (`200X`); `the 1800s` and `the 1900s` are centuries (`18XX`, `19XX`)
 * - EDTF itself: `1850~`, `185X`, `1850-03`, `1850/1855`, `../1900`... (see {@link parseEDTF}), except typed `YYYY-NN` with NN over 12:
 *   that is a range of years when it can be one (`1921-24` is 1921 to 1924) and an `ambiguous` error when NN is a season code that
 *   cannot end a range (`1930-24`). Type seasons as words (`winter 1921`). `1921-04` stays April 1921.
 *
 * Text longer than 200 characters (after trimming) is an `unrecognized` error at once, its `part` the first 32 characters and an ellipsis: no date
 * form is that long, and the reader is not run over pasted pages.
 *
 * With `minYear`, a date whose range (not widened for approximation) starts before that year is a `too-early` error
 * (`parseHistoricalDate('0000', { minYear: 1 })`); `c. 1852` passes `minYear: 1850`. With `clampMinYear` too, a date that straddles
 * it is kept and its range starts on 1 January of `minYear` (`1st century` with `minYear: 1` is `00XX`, 0001-01-01 – 0099-12-31).
 *
 * ```ts
 * parseHistoricalDate('c. 1850', { locale: 'en-US' });
 * // { ok: true, edtf: '1850~', range: { earliest: '1845-01-01', latest: '1855-12-31' }, description: 'about 1850' }
 * parseHistoricalDate('30 February 1850');
 * // { ok: false, code: 'invalid-date', part: '30 February 1850', message: '30 February 1850 is not a real date.' }
 * ```
 */
export function parseHistoricalDate(text: string, options: ParseHistoricalDateOptions = {}): HistoricalDate | HistoricalDateError {
	const T = { ...DEFAULTS, ...options.text };
	const input = String(text ?? '').trim();
	const fail = (f: Fail): HistoricalDateError => {
		// the free-text reader works in lowercase: name the part as the user wrote it
		const at = input.toLowerCase().indexOf(f.part);
		if (f.part && at >= 0) f = { ...f, part: input.slice(at, at + f.part.length) };
		const message =
			f.code === 'empty' ? T.empty
			: f.code === 'unrecognized' ? T.unrecognized(f.part)
			: f.code === 'invalid-date' ? T.invalidDate(f.part)
			: f.code === 'ambiguous' ? T.ambiguous(f.part)
			: f.code === 'too-early' ? (T.tooEarly ?? DEFAULTS.tooEarly!)(f.part, String(options.minYear))
			: T.reversed(f.part);
		return { ok: false, code: f.code, part: f.part, message };
	};
	if (!input) return fail({ code: 'empty', part: '' });
	// no date is this long: refused before any pattern runs (the free-text reader is not linear on long input)
	if (input.length > MAX_INPUT) return fail({ code: 'unrecognized', part: `${input.slice(0, 32)}…` });
	const done = (edtf: Edtf, s: string, description?: string): HistoricalDate | HistoricalDateError => {
		let range: EdtfRange;
		try {
			range = limited(edtf, s, approx(options.approximate), options);
		} catch {
			return fail({ code: 'too-early', part: input });
		}
		return { ok: true, edtf: s, range, description: description ?? formatEDTF(edtf, options.locale, options.text) };
	};

	// EDTF as is (x for X is fine)
	const raw = input.replace(/x/g, 'X');
	// typed YYYY-NN with NN over 12 is a range of years when NN is after the year's last two digits (1921-24, 1850-55), and ambiguous
	// when NN is a season code that cannot end a range (1930-24): seasons are typed as words. Stored values never come through here.
	const yn = /^(\d{4})-(\d{2})([?~%])?$/.exec(raw);
	if (yn && +yn[2] > 12) {
		const endYear = yn[1].slice(0, 2) + yn[2];
		if (!yn[3] && +endYear > +yn[1]) { const s = `${yn[1]}/${endYear}`; return done(parseEDTF(s), s); }
		if (+yn[2] >= 21 && +yn[2] <= 41) return fail({ code: 'ambiguous', part: input });
	}
	let held: Fail | undefined;
	if (/^[\dX?~%./-]+$/.test(raw)) {
		try {
			return done(parseEDTF(raw), raw);
		} catch (e) {
			const msg = (e as Error).message;
			if (/real date|season|ends before/.test(msg)) held = { code: /ends before/.test(msg) ? 'reversed' : 'invalid-date', part: input };
		}
	}
	const r = freeText(input, monthNames(options.locale), options.numericOrder ?? numericOrderOf(options.locale));
	if (failed(r)) return fail(held && r.code === 'unrecognized' ? held : r);
	let v: Edtf;
	try {
		v = parseEDTF(r.edtf);
	} catch (e) {
		return fail({ code: /ends before/.test((e as Error).message) ? 'reversed' : 'invalid-date', part: input });
	}
	// an open range is described in the words it was typed with ("since 1911" is "from 1911", not "after 1910"; "before 1857" stays)
	const o = r.open;
	return done(v, r.edtf, o && T[o.kind](formatEDTF(o.date, options.locale, options.text)));
}
