// Rules the RRuleInput harness mounts (#357), by the symbolic `value` of its spec. Kept out of components.ts so tests can import them in Node.
export const RRULE_SAMPLES: Record<string, string> = {
	weekdays: 'DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',
	hours: 'DTSTART:20261209T000000Z\nRRULE:FREQ=HOURLY;INTERVAL=6',
	daily: 'DTSTART;TZID=Asia/Tokyo:20261209T063000\nRRULE:FREQ=DAILY',
	/** Two times a day: the Daily preset is one time a day (#359), so this loads as a custom rule, kept and editable by zone. */
	twiceDaily: 'DTSTART;TZID=Asia/Tokyo:20261209T060000\nRRULE:FREQ=DAILY;BYHOUR=6,18;BYMINUTE=0',
	monthly: 'DTSTART;TZID=Europe/London:20261201T093000\nRRULE:FREQ=MONTHLY;BYDAY=-1FR',
	/** US Thanksgiving, the fourth Thursday of November (#407). */
	yearly: 'DTSTART;TZID=America/New_York:20261126T120000\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=4TH',
	custom: 'DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;INTERVAL=2;COUNT=10;BYDAY=MO',
	invalid: 'DTSTART:20261209T070000Z\nRRULE:FREQ=SECONDLY'
};
/** The preview starts here in the harness, so the listed runs are fixed. */
export const RRULE_PREVIEW_FROM = '2026-12-09T12:00:00Z';
