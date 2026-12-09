// Expected behaviour of src/lib/rrule.ts (#357), as data: tests-ssr/rrule.test.mjs runs it in Node and tests/rrule-input-357.spec.ts runs
// it again in the browser (the browser run is what the per-file coverage floor counts). Instants are UTC ISO strings.

const NY = (local: string, rule: string) => `DTSTART;TZID=America/New_York:${local}\nRRULE:${rule}`;
const LDN = (local: string, rule: string) => `DTSTART;TZID=Europe/London:${local}\nRRULE:${rule}`;
const Z = (utc: string, rule: string) => `DTSTART:${utc}Z\nRRULE:${rule}`;

export type OccurrenceCase = { name: string; rule: string; after?: string; count?: number; until?: string; expect: string[] };

export const OCCURRENCES: OccurrenceCase[] = [
	// ───── America/New_York, spring forward (2026-03-08 02:00 EST -> 03:00 EDT)
	{ name: 'NY daily 07:00 keeps its wall time across the March change', rule: NY('20260305T070000', 'FREQ=DAILY'), after: '2026-03-06T00:00:00Z', count: 4, expect: ['2026-03-06T12:00:00Z', '2026-03-07T12:00:00Z', '2026-03-08T11:00:00Z', '2026-03-09T11:00:00Z'] },
	{ name: 'NY daily 02:30 moves forward by the gap on the March change day (03:30 EDT)', rule: NY('20260301T023000', 'FREQ=DAILY'), after: '2026-03-07T00:00:00Z', count: 3, expect: ['2026-03-07T07:30:00Z', '2026-03-08T07:30:00Z', '2026-03-09T06:30:00Z'] },
	{ name: 'NY every 6 hours stays 6 hours apart across the March change', rule: NY('20260307T000000', 'FREQ=HOURLY;INTERVAL=6'), after: '2026-03-07T00:00:00Z', count: 6, expect: ['2026-03-07T05:00:00Z', '2026-03-07T11:00:00Z', '2026-03-07T17:00:00Z', '2026-03-07T23:00:00Z', '2026-03-08T05:00:00Z', '2026-03-08T11:00:00Z'] },
	{ name: 'NY hourly through the March gap', rule: NY('20260308T000000', 'FREQ=HOURLY;COUNT=4'), after: '2026-01-01T00:00:00Z', count: 10, expect: ['2026-03-08T05:00:00Z', '2026-03-08T06:00:00Z', '2026-03-08T07:00:00Z', '2026-03-08T08:00:00Z'] },
	{ name: 'NY monthly on the 8th at 02:30 lands at 03:30 EDT in March', rule: NY('20260208T023000', 'FREQ=MONTHLY'), after: '2026-02-01T00:00:00Z', count: 3, expect: ['2026-02-08T07:30:00Z', '2026-03-08T07:30:00Z', '2026-04-08T06:30:00Z'] },
	// ───── America/New_York, fall back (2026-11-01 02:00 EDT -> 01:00 EST)
	{ name: 'NY daily 01:30 takes the first of the two 01:30s in November', rule: NY('20261001T013000', 'FREQ=DAILY'), after: '2026-10-31T00:00:00Z', count: 3, expect: ['2026-10-31T05:30:00Z', '2026-11-01T05:30:00Z', '2026-11-02T06:30:00Z'] },
	{ name: 'NY hourly through the November overlap (01:00 twice)', rule: NY('20261101T000000', 'FREQ=HOURLY;COUNT=4'), after: '2026-01-01T00:00:00Z', expect: ['2026-11-01T04:00:00Z', '2026-11-01T05:00:00Z', '2026-11-01T06:00:00Z', '2026-11-01T07:00:00Z'] },
	{ name: 'NY weekdays at 07:00 across the November change', rule: NY('20261009T070000', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'), after: '2026-10-29T00:00:00Z', count: 4, expect: ['2026-10-29T11:00:00Z', '2026-10-30T11:00:00Z', '2026-11-02T12:00:00Z', '2026-11-03T12:00:00Z'] },
	// ───── Europe/London (2026-03-29 01:00 GMT -> 02:00 BST; 2026-10-25 02:00 BST -> 01:00 GMT)
	{ name: 'London daily 01:30 moves to 02:30 BST on the March change day', rule: LDN('20260301T013000', 'FREQ=DAILY'), after: '2026-03-28T00:00:00Z', count: 3, expect: ['2026-03-28T01:30:00Z', '2026-03-29T01:30:00Z', '2026-03-30T00:30:00Z'] },
	{ name: 'London daily 01:30 takes the BST 01:30 in October', rule: LDN('20261001T013000', 'FREQ=DAILY'), after: '2026-10-24T00:00:00Z', count: 3, expect: ['2026-10-24T00:30:00Z', '2026-10-25T00:30:00Z', '2026-10-26T01:30:00Z'] },
	{ name: 'London weekly on Monday 09:00 across the October change', rule: LDN('20261005T090000', 'FREQ=WEEKLY;BYDAY=MO'), after: '2026-10-18T00:00:00Z', count: 2, expect: ['2026-10-19T08:00:00Z', '2026-10-26T09:00:00Z'] },
	// ───── month ends
	{ name: 'BYMONTHDAY=31 skips the short months', rule: LDN('20260131T090000', 'FREQ=MONTHLY;BYMONTHDAY=31'), after: '2026-01-01T00:00:00Z', count: 5, expect: ['2026-01-31T09:00:00Z', '2026-03-31T08:00:00Z', '2026-05-31T08:00:00Z', '2026-07-31T08:00:00Z', '2026-08-31T08:00:00Z'] },
	{ name: 'a MONTHLY rule from the 31st without BYMONTHDAY skips the short months too', rule: Z('20260131T120000', 'FREQ=MONTHLY'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-31T12:00:00Z', '2026-03-31T12:00:00Z', '2026-05-31T12:00:00Z'] },
	{ name: 'BYMONTHDAY=-1 is the last day of each month', rule: Z('20260101T120000', 'FREQ=MONTHLY;BYMONTHDAY=-1'), after: '2026-01-01T00:00:00Z', count: 4, expect: ['2026-01-31T12:00:00Z', '2026-02-28T12:00:00Z', '2026-03-31T12:00:00Z', '2026-04-30T12:00:00Z'] },
	{ name: 'BYMONTHDAY=30 skips February, and BYMONTHDAY=1,15 gives two days', rule: Z('20260101T000000', 'FREQ=MONTHLY;BYMONTHDAY=30,1'), after: '2026-01-02T00:00:00Z', count: 4, expect: ['2026-01-30T00:00:00Z', '2026-02-01T00:00:00Z', '2026-03-01T00:00:00Z', '2026-03-30T00:00:00Z'] },
	{ name: 'BYMONTHDAY=-31 exists only in 31-day months', rule: Z('20260101T000000', 'FREQ=MONTHLY;BYMONTHDAY=-31'), after: '2025-12-01T00:00:00Z', count: 2, expect: ['2026-01-01T00:00:00Z', '2026-03-01T00:00:00Z'] },
	// ───── nth weekday
	{ name: 'BYDAY=2TU is the second Tuesday', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=2TU'), after: '2026-01-01T00:00:00Z', count: 4, expect: ['2026-01-13T09:00:00Z', '2026-02-10T09:00:00Z', '2026-03-10T09:00:00Z', '2026-04-14T09:00:00Z'] },
	{ name: 'BYDAY=-1FR is the last Friday', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=-1FR'), after: '2026-01-01T00:00:00Z', count: 4, expect: ['2026-01-30T09:00:00Z', '2026-02-27T09:00:00Z', '2026-03-27T09:00:00Z', '2026-04-24T09:00:00Z'] },
	{ name: 'BYDAY=5FR skips months with four Fridays', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=5FR'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-30T09:00:00Z', '2026-05-29T09:00:00Z', '2026-07-31T09:00:00Z'] },
	{ name: 'BYDAY=-5FR is the first Friday of the months with five', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=-5FR'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-02T09:00:00Z', '2026-05-01T09:00:00Z', '2026-07-03T09:00:00Z'] },
	{ name: 'two ordinals in one month, in time order', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=-1FR,2TU;COUNT=4'), after: '2020-01-01T00:00:00Z', count: 10, expect: ['2026-01-13T09:00:00Z', '2026-01-30T09:00:00Z', '2026-02-10T09:00:00Z', '2026-02-27T09:00:00Z'] },
	{ name: 'MONTHLY BYDAY=MO without an ordinal is every Monday', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=MO'), after: '2026-01-01T00:00:00Z', count: 5, expect: ['2026-01-05T09:00:00Z', '2026-01-12T09:00:00Z', '2026-01-19T09:00:00Z', '2026-01-26T09:00:00Z', '2026-02-02T09:00:00Z'] },
	{ name: 'BYMONTHDAY=13 with BYDAY=FR is Friday the 13th', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYMONTHDAY=13;BYDAY=FR'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-02-13T09:00:00Z', '2026-03-13T09:00:00Z', '2026-11-13T09:00:00Z'] },
	{ name: 'a rule that can never match gives nothing (and gives up)', rule: Z('20260101T090000', 'FREQ=MONTHLY;BYMONTHDAY=31;BYDAY=2TU'), after: '2026-01-01T00:00:00Z', expect: [] },
	// ───── COUNT and UNTIL
	{ name: 'COUNT counts from DTSTART, also before `after`', rule: Z('20260101T090000', 'FREQ=DAILY;COUNT=5'), after: '2026-01-03T12:00:00Z', count: 10, expect: ['2026-01-04T09:00:00Z', '2026-01-05T09:00:00Z'] },
	{ name: 'nothing after the last COUNT', rule: Z('20260101T090000', 'FREQ=DAILY;COUNT=2'), after: '2026-02-01T00:00:00Z', expect: [] },
	{ name: 'UNTIL is inclusive', rule: Z('20260101T090000', 'FREQ=DAILY;UNTIL=20260104T090000Z'), after: '2025-01-01T00:00:00Z', count: 10, expect: ['2026-01-01T09:00:00Z', '2026-01-02T09:00:00Z', '2026-01-03T09:00:00Z', '2026-01-04T09:00:00Z'] },
	{ name: 'a date-only UNTIL includes its whole day in the zone', rule: NY('20260101T220000', 'FREQ=DAILY;UNTIL=20260102'), after: '2025-01-01T00:00:00Z', count: 10, expect: ['2026-01-02T03:00:00Z', '2026-01-03T03:00:00Z'] },
	{ name: 'a local UNTIL is read in the zone', rule: NY('20260101T090000', 'FREQ=DAILY;UNTIL=20260102T090000'), after: '2025-01-01T00:00:00Z', count: 10, expect: ['2026-01-01T14:00:00Z', '2026-01-02T14:00:00Z'] },
	{ name: 'the `until` option stops the list (inclusive), with no count it lists them all', rule: Z('20260101T000000', 'FREQ=HOURLY;INTERVAL=12'), after: '2025-12-31T00:00:00Z', until: '2026-01-02T12:00:00Z', expect: ['2026-01-01T00:00:00Z', '2026-01-01T12:00:00Z', '2026-01-02T00:00:00Z', '2026-01-02T12:00:00Z'] },
	{ name: 'count 0 lists nothing', rule: Z('20260101T000000', 'FREQ=DAILY'), after: '2025-12-31T00:00:00Z', count: 0, expect: [] },
	// ───── INTERVAL
	{ name: 'DAILY INTERVAL=3', rule: Z('20260101T080000', 'FREQ=DAILY;INTERVAL=3'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-01T08:00:00Z', '2026-01-04T08:00:00Z', '2026-01-07T08:00:00Z'] },
	{ name: 'MONTHLY INTERVAL=5 far from DTSTART', rule: Z('20200115T080000', 'FREQ=MONTHLY;INTERVAL=5'), after: '2026-12-09T00:00:00Z', count: 2, expect: ['2027-02-15T08:00:00Z', '2027-07-15T08:00:00Z'] },
	{ name: 'DAILY far from DTSTART', rule: NY('20000101T070000', 'FREQ=DAILY;INTERVAL=2'), after: '2026-12-09T00:00:00Z', count: 2, expect: ['2026-12-10T12:00:00Z', '2026-12-12T12:00:00Z'] },
	{ name: 'MINUTELY INTERVAL=15 limited to 09:xx', rule: Z('20260101T000000', 'FREQ=MINUTELY;INTERVAL=15;BYHOUR=9'), after: '2026-01-01T00:00:00Z', count: 5, expect: ['2026-01-01T09:00:00Z', '2026-01-01T09:15:00Z', '2026-01-01T09:30:00Z', '2026-01-01T09:45:00Z', '2026-01-02T09:00:00Z'] },
	{ name: 'MINUTELY far from DTSTART keeps its phase', rule: Z('20200101T000700', 'FREQ=MINUTELY;INTERVAL=10'), after: '2026-12-09T12:00:00Z', count: 2, expect: ['2026-12-09T12:07:00Z', '2026-12-09T12:17:00Z'] },
	{ name: 'MINUTELY with BYMINUTE, BYDAY and BYMONTHDAY limits', rule: Z('20260101T000000', 'FREQ=MINUTELY;INTERVAL=5;BYMINUTE=0,30;BYHOUR=6;BYDAY=FR;BYMONTHDAY=2,9'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-02T06:00:00Z', '2026-01-02T06:30:00Z', '2026-01-09T06:00:00Z'] },
	{ name: 'HOURLY BYMINUTE expands within each hour', rule: Z('20260101T000000', 'FREQ=HOURLY;INTERVAL=2;BYMINUTE=30,0'), after: '2026-01-01T00:00:00Z', count: 4, expect: ['2026-01-01T00:30:00Z', '2026-01-01T02:00:00Z', '2026-01-01T02:30:00Z', '2026-01-01T04:00:00Z'] },
	{ name: 'HOURLY limited by BYDAY and BYHOUR', rule: Z('20260101T001500', 'FREQ=HOURLY;BYDAY=MO;BYHOUR=9,10'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-05T09:15:00Z', '2026-01-05T10:15:00Z', '2026-01-12T09:15:00Z'] },
	{ name: 'DAILY limited by BYDAY', rule: Z('20260101T100000', 'FREQ=DAILY;BYDAY=MO,WE'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-05T10:00:00Z', '2026-01-07T10:00:00Z', '2026-01-12T10:00:00Z'] },
	{ name: 'DAILY limited by BYMONTHDAY, with two hours', rule: Z('20260101T100000', 'FREQ=DAILY;BYMONTHDAY=15;BYHOUR=6,18;BYMINUTE=5'), after: '2026-01-01T00:00:00Z', count: 3, expect: ['2026-01-15T06:05:00Z', '2026-01-15T18:05:00Z', '2026-02-15T06:05:00Z'] },
	// ───── WEEKLY and WKST (the RFC 5545 example)
	{ name: 'WKST=MO, INTERVAL=2 (RFC 5545)', rule: NY('19970805T090000', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=MO'), after: '1990-01-01T00:00:00Z', expect: ['1997-08-05T13:00:00Z', '1997-08-10T13:00:00Z', '1997-08-19T13:00:00Z', '1997-08-24T13:00:00Z'] },
	{ name: 'WKST=SU, INTERVAL=2 (RFC 5545)', rule: NY('19970805T090000', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU'), after: '1990-01-01T00:00:00Z', expect: ['1997-08-05T13:00:00Z', '1997-08-17T13:00:00Z', '1997-08-19T13:00:00Z', '1997-08-31T13:00:00Z'] },
	{ name: 'WEEKLY without BYDAY repeats the weekday of DTSTART', rule: Z('20260107T080000', 'FREQ=WEEKLY'), after: '2026-01-01T00:00:00Z', count: 2, expect: ['2026-01-07T08:00:00Z', '2026-01-14T08:00:00Z'] },
	{ name: 'a DTSTART that does not match BYDAY is not an occurrence', rule: Z('20260104T080000', 'FREQ=WEEKLY;BYDAY=MO'), after: '2026-01-01T00:00:00Z', count: 2, expect: ['2026-01-05T08:00:00Z', '2026-01-12T08:00:00Z'] },
	{ name: 'WEEKLY INTERVAL=3 far from DTSTART', rule: Z('20200106T080000', 'FREQ=WEEKLY;INTERVAL=3'), after: '2026-12-09T00:00:00Z', count: 2, expect: ['2026-12-21T08:00:00Z', '2027-01-11T08:00:00Z'] }
];

/** Texts that must be rejected, with a fragment of the message (which names the part). */
export const REJECTED: [text: string, message: string][] = [
	[Z('20260101T000000', 'FREQ=YEARLY'), 'FREQ=YEARLY is not supported'],
	[Z('20260101T000000', 'FREQ=SECONDLY'), 'FREQ=SECONDLY is not supported'],
	[Z('20260101T000000', 'FREQ=MONTHLY;BYSETPOS=-1;BYDAY=MO,TU'), 'BYSETPOS is not supported'],
	[Z('20260101T000000', 'FREQ=DAILY;BYMONTH=1'), 'BYMONTH is not supported'],
	[Z('20260101T000000', 'FREQ=DAILY;BYWEEKNO=1'), 'BYWEEKNO is not supported'],
	[Z('20260101T000000', 'FREQ=DAILY;BYYEARDAY=1'), 'BYYEARDAY is not supported'],
	[Z('20260101T000000', 'FREQ=DAILY;BYSECOND=1'), 'BYSECOND is not supported'],
	[Z('20260101T000000', 'FREQ=DAILY;FOO=1'), 'Unknown RRULE part FOO'],
	[Z('20260101T000000', 'FREQ=DAILY') + '\nEXDATE:20260102T000000Z', 'EXDATE is not supported'],
	['RDATE:20260102T000000Z\n' + Z('20260101T000000', 'FREQ=DAILY'), 'RDATE is not supported'],
	['DTSTART:20260101T000000\nRRULE:FREQ=DAILY', 'floating times are not supported'],
	['DTSTART:20260101T000000Z', 'no RRULE line'],
	['RRULE:FREQ=DAILY', 'no DTSTART line'],
	['DTSTART;TZID=America/New_York:20260101T000000Z\nRRULE:FREQ=DAILY', 'both a TZID and a UTC'],
	['DTSTART;VALUE=DATE:20260101\nRRULE:FREQ=DAILY', 'DTSTART parameter "VALUE=DATE"'],
	['DTSTART;TZID=America/New_York:20260101\nRRULE:FREQ=DAILY', 'must be a date-time'],
	['DTSTART;TZID=Mars/Olympus_Mons:20260101T000000\nRRULE:FREQ=DAILY', 'Unknown time zone "Mars/Olympus_Mons"'],
	['DTSTART;TZID=America/New_York:20260230T000000\nRRULE:FREQ=DAILY', 'not a local date-time'],
	['not a rule', 'Cannot read the line'],
	[Z('20260101T000000', 'FREQ=DAILY;COUNT=2;UNTIL=20260105T000000Z'), 'COUNT and UNTIL'],
	[Z('20260101T000000', 'FREQ=WEEKLY;BYDAY=2MO'), 'needs FREQ=MONTHLY'],
	[Z('20260101T000000', 'FREQ=WEEKLY;BYMONTHDAY=1'), 'BYMONTHDAY cannot be used with FREQ=WEEKLY'],
	[Z('20260101T000000', 'FREQ=DAILY;BYHOUR=24'), 'BYHOUR=24'],
	[Z('20260101T000000', 'FREQ=DAILY;BYMINUTE=60'), 'BYMINUTE=60'],
	[Z('20260101T000000', 'FREQ=MONTHLY;BYMONTHDAY=0'), '(not 0)'],
	[Z('20260101T000000', 'FREQ=MONTHLY;BYDAY=6MO'), '"6" is not a whole number from -5 to 5'],
	[Z('20260101T000000', 'FREQ=MONTHLY;BYDAY=XX'), 'not a weekday'],
	[Z('20260101T000000', 'FREQ=MONTHLY;BYDAY=M'), 'is not a weekday like MO or 2TU'],
	[Z('20260101T000000', 'FREQ=DAILY;INTERVAL=0'), 'INTERVAL=0'],
	[Z('20260101T000000', 'FREQ=DAILY;COUNT=x'), 'COUNT=X'],
	[Z('20260101T000000', 'FREQ=DAILY;FREQ=WEEKLY'), 'FREQ twice'],
	[Z('20260101T000000', 'FREQ=DAILY;BYHOUR'), 'is not KEY=VALUE'],
	[Z('20260101T000000', 'FREQ=DAILY;UNTIL=tomorrow'), 'UNTIL=TOMORROW is not a date'],
	[Z('20260101T000000', 'FREQ=WEEKLY;WKST=XX'), 'WKST=XX: not a weekday']
];

/** Objects that formatRRule must reject (the same checks guard nextOccurrences and describeRRule). */
export const REJECTED_OBJECTS: [rule: Record<string, unknown>, message: string][] = [
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'YEARLY' }, 'freq "YEARLY" is not supported'],
	[{ dtstart: '2026-13-01T00:00:00', tzid: 'UTC', freq: 'DAILY' }, 'not a local date-time'],
	[{ dtstart: 'tomorrow', tzid: 'UTC', freq: 'DAILY' }, 'not a local date-time'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'DAILY', interval: 1.5 }, 'interval 1.5 is out of range'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'DAILY', count: 0 }, 'count 0 is out of range'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'DAILY', until: 'invalid' }, 'until is not a valid date'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'DAILY', byHour: [25] }, 'byHour 25 is out of range'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'MONTHLY', byDay: [{ day: 'XX' }] }, 'byDay "XX" is not a weekday'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'MONTHLY', byDay: [{ day: 'MO', n: 0 }] }, 'byDay ordinal 0 is out of range'],
	[{ dtstart: '2026-01-01T00:00:00', tzid: 'UTC', freq: 'DAILY', wkst: 'XX' }, 'wkst "XX" is not a weekday']
];

/** Canonical texts: `formatRRule(parseRRule(t))` gives `t` back. */
export const ROUND_TRIPS: string[] = [
	NY('20261209T070000', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'),
	Z('20261209T000000', 'FREQ=HOURLY;INTERVAL=6'),
	LDN('20260131T090000', 'FREQ=MONTHLY;BYMONTHDAY=31,-1'),
	Z('20260101T090000', 'FREQ=MONTHLY;INTERVAL=2;COUNT=12;BYDAY=2TU,-1FR'),
	NY('20260101T090000', 'FREQ=DAILY;UNTIL=20261231T235959Z;BYHOUR=6,18;BYMINUTE=0,30'),
	NY('19970805T090000', 'FREQ=WEEKLY;INTERVAL=2;COUNT=4;BYDAY=TU,SU;WKST=SU'),
	Z('20260101T000000', 'FREQ=MINUTELY;INTERVAL=15')
];

/** Texts that parse to the canonical text on the right: separators, case, parameters and UNTIL forms. */
export const NORMALISED: [text: string, canonical: string][] = [
	['DTSTART;TZID=America/New_York:20261209T070000\r\nRRULE:FREQ=DAILY\r\n', NY('20261209T070000', 'FREQ=DAILY')],
	['  dtstart;tzid=America/New_York:20261209T070000\n\n rrule:freq=weekly;byday=mo,fr;wkst=su ', NY('20261209T070000', 'FREQ=WEEKLY;BYDAY=MO,FR;WKST=SU')],
	['DTSTART;VALUE=DATE-TIME;TZID=Europe/London:20260601T080000\nRRULE:FREQ=DAILY;UNTIL=20260610T080000', LDN('20260601T080000', 'FREQ=DAILY;UNTIL=20260610T070000Z')],
	['RRULE:FREQ=MONTHLY;BYDAY=+2TU\nDTSTART:20260101T090000Z', Z('20260101T090000', 'FREQ=MONTHLY;BYDAY=2TU')]
];

/** `describeRRule(rule, locale)`; whitespace is compared loosely (Intl puts a narrow no-break space before AM/PM). */
export const DESCRIPTIONS: [rule: string, locale: string, text: string][] = [
	[NY('20261209T070000', 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'), 'en-US', 'Weekdays at 7:00 AM ET'],
	[NY('20261209T070000', 'FREQ=DAILY;BYDAY=MO,TU,WE,TH,FR'), 'en-US', 'Weekdays at 7:00 AM ET'],
	[Z('20261209T000000', 'FREQ=HOURLY;INTERVAL=6'), 'en-US', 'Every 6 hours from 12:00 AM UTC'],
	[Z('20261209T001500', 'FREQ=HOURLY'), 'en-US', 'Every hour from 12:15 AM UTC'],
	[Z('20261209T000000', 'FREQ=HOURLY;BYMINUTE=30,0'), 'en-US', 'Every hour at minutes 0 and 30 past the hour UTC'],
	[Z('20261209T000000', 'FREQ=MINUTELY'), 'en-US', 'Every minute from 12:00 AM UTC'],
	[Z('20261209T000000', 'FREQ=MINUTELY;INTERVAL=15;BYHOUR=17,9'), 'en-US', 'Every 15 minutes during the 9 AM and 5 PM hours from 12:00 AM UTC'],
	[Z('20261209T060000', 'FREQ=DAILY;BYHOUR=18,6;BYMINUTE=0'), 'en-US', 'Daily at 6:00 AM and 6:00 PM UTC'],
	[Z('20261209T060000', 'FREQ=DAILY;INTERVAL=2'), 'en-US', 'Every 2 days at 6:00 AM UTC'],
	[Z('20261209T090000', 'FREQ=WEEKLY;BYDAY=WE,MO'), 'en-US', 'Weekly on Monday and Wednesday at 9:00 AM UTC'],
	[Z('20261209T090000', 'FREQ=WEEKLY'), 'en-US', 'Weekly on Wednesday at 9:00 AM UTC'],
	[Z('20261209T090000', 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TU,WE,TH,FR'), 'en-US', 'Every 2 weeks on Monday, Tuesday, Wednesday, Thursday, and Friday at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY'), 'en-US', 'Monthly on day 15 at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY;BYMONTHDAY=-1'), 'en-US', 'Monthly on the last day at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY;BYMONTHDAY=-2,-3,-4'), 'en-US', 'Monthly on the 2nd-to-last day, the 3rd-to-last day, and the 4th-to-last day at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY;BYDAY=2TU,-1FR'), 'en-US', 'Monthly on the second Tuesday and the last Friday at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY;INTERVAL=3;BYDAY=-2MO'), 'en-US', 'Every 3 months on the second-to-last Monday at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=MONTHLY;BYDAY=FR'), 'en-US', 'Monthly on Friday at 9:00 AM UTC'],
	[Z('20261215T090000', 'FREQ=DAILY;COUNT=1'), 'en-US', 'Daily at 9:00 AM UTC, once'],
	[Z('20261215T090000', 'FREQ=DAILY;COUNT=10'), 'en-US', 'Daily at 9:00 AM UTC, 10 times'],
	[NY('20261215T090000', 'FREQ=DAILY;UNTIL=20261231T235959Z'), 'en-US', 'Daily at 9:00 AM ET, until Dec 31, 2026'],
	[Z('20261209T090000', 'FREQ=WEEKLY;BYDAY=WE,MO'), 'fr-FR', 'Weekly on lundi et mercredi at 9:00 UTC']
];
