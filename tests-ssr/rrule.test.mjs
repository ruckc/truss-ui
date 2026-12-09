// #357: the RFC 5545 helper (src/lib/rrule.ts, published as @ruckc/truss-ui/rrule) on a server: no Svelte, no window, Intl only.
// The cases live in src/harness/rrule-cases.ts, which tests/rrule-input-357.spec.ts runs again in the browser.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, R, C;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	R = await vite.ssrLoadModule('/src/lib/rrule.ts');
	C = await vite.ssrLoadModule('/src/harness/rrule-cases.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const iso = (dates) => dates.map((d) => d.toISOString().replace('.000Z', 'Z'));
const loose = (s) => s.replace(/\s+/g, ' ');

describe('rrule helper on the server', () => {
	test('the module imports nothing (plain Node can load it, with no Svelte and no dependency)', () => {
		const src = readFileSync('src/lib/rrule.ts', 'utf8');
		assert.doesNotMatch(src, /^\s*import\s/m);
		assert.doesNotMatch(src, /\bwindow\b|\bdocument\b/);
		const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
		assert.deepEqual(pkg.exports['./rrule'], { types: './dist/rrule.d.ts', default: './dist/rrule.js' });
	});

	test('occurrences: DST in America/New_York and Europe/London, month ends, nth weekdays, COUNT, UNTIL, INTERVAL, WKST', () => {
		for (const c of C.OCCURRENCES) {
			const got = R.nextOccurrences(c.rule, { after: c.after && new Date(c.after), count: c.count, until: c.until && new Date(c.until) });
			assert.deepEqual(iso(got), c.expect, c.name);
			// the typed object expands the same as the text
			assert.deepEqual(iso(R.nextOccurrences(R.parseRRule(c.rule), { after: c.after && new Date(c.after), count: c.count, until: c.until && new Date(c.until) })), c.expect, `${c.name} (object)`);
		}
	});

	test('a rule that never matches gives up quickly', () => {
		const t = Date.now();
		assert.deepEqual(R.nextOccurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MONTHLY;BYMONTHDAY=31;BYDAY=2TU'), []);
		assert.ok(Date.now() - t < 5000);
	});

	test('defaults: five occurrences after now', () => {
		const now = Date.now();
		const got = R.nextOccurrences('DTSTART:20200101T000000Z\nRRULE:FREQ=HOURLY');
		assert.equal(got.length, 5);
		assert.ok(+got[0] > now && +got[0] <= now + 3_600_000);
		for (let i = 1; i < 5; i++) assert.equal(got[i] - got[i - 1], 3_600_000);
	});

	test('unsupported parts and bad values are rejected with a message that names them', () => {
		for (const [text, message] of C.REJECTED) {
			assert.throws(() => R.parseRRule(text), (e) => e instanceof R.RRuleError && e.name === 'RRuleError' && e.message.includes(message), `${JSON.stringify(text)} -> ${message}`);
			assert.throws(() => R.nextOccurrences(text), R.RRuleError);
		}
		for (const [rule, message] of C.REJECTED_OBJECTS) {
			const r = { ...rule, until: rule.until === 'invalid' ? new Date('x') : rule.until };
			assert.throws(() => R.formatRRule(r), (e) => e instanceof R.RRuleError && e.message.includes(message), message);
			assert.throws(() => R.describeRRule(r), R.RRuleError);
		}
	});

	test('parse and format round trips', () => {
		for (const text of C.ROUND_TRIPS) {
			const rule = R.parseRRule(text);
			assert.equal(R.formatRRule(rule), text);
			assert.deepEqual(R.parseRRule(R.formatRRule(rule)), rule);
		}
		for (const [text, canonical] of C.NORMALISED) assert.equal(R.formatRRule(R.parseRRule(text)), canonical);
	});

	test('the typed shape', () => {
		assert.deepEqual(R.parseRRule('DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=MONTHLY;INTERVAL=2;BYDAY=2TU,-1FR,SA;BYHOUR=7;BYMINUTE=0,30;COUNT=6;WKST=SU'), {
			dtstart: '2026-12-09T07:00:00',
			tzid: 'America/New_York',
			freq: 'MONTHLY',
			interval: 2,
			byDay: [{ day: 'TU', n: 2 }, { day: 'FR', n: -1 }, { day: 'SA' }],
			byHour: [7],
			byMinute: [0, 30],
			count: 6,
			wkst: 'SU'
		});
		const utc = R.parseRRule('DTSTART:20261209T070000Z\nRRULE:FREQ=DAILY;UNTIL=20261231T000000Z');
		assert.equal(utc.tzid, 'UTC');
		assert.equal(+utc.until, Date.UTC(2026, 11, 31));
		// a dtstart without seconds is accepted when formatting
		assert.equal(R.formatRRule({ dtstart: '2026-12-09T07:00', tzid: 'Europe/London', freq: 'DAILY' }), 'DTSTART;TZID=Europe/London:20261209T070000\nRRULE:FREQ=DAILY');
	});

	test('descriptions', () => {
		for (const [rule, locale, text] of C.DESCRIPTIONS) assert.equal(loose(R.describeRRule(rule, locale)), text, rule);
		const fr = { weekdays: 'En semaine', at: (t) => `à ${t}` };
		assert.match(loose(R.describeRRule(C.ROUND_TRIPS[0], 'fr-FR', fr)), /^En semaine à 7:00 \S/);
		assert.equal(typeof R.describeRRule(C.ROUND_TRIPS[1]), 'string');
		assert.equal(R.RRULE_TEXT.every(2, 'hour'), 'Every 2 hours');
	});

	test('zone names and local date-times', () => {
		assert.equal(R.zoneName('UTC'), 'UTC');
		assert.equal(R.zoneName('America/New_York', 'en-US', new Date('2026-07-01T00:00:00Z')), 'ET');
		assert.equal(typeof R.zoneName('Europe/London'), 'string');
		assert.equal(R.localDateTime('America/New_York', new Date('2026-12-09T12:00:30Z')), '2026-12-09T07:00:30');
		assert.equal(R.localDateTime('Asia/Tokyo', new Date('2026-12-09T20:00:00Z')), '2026-12-10T05:00:00');
		assert.match(R.localDateTime('UTC'), /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/);
		assert.equal(R.WEEKDAYS.join(), 'MO,TU,WE,TH,FR,SA,SU');
	});
});
