// #357: the RFC 5545 helper (src/lib/rrule.ts, published as @ruckc/truss-ui/rrule) on a server: no Svelte, no window, Intl only.
// The cases live in src/harness/rrule-cases.ts, which tests/rrule-input-357.spec.ts runs again in the browser.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

// set in the child processes that run this file again under other TZ values
const CHILD = process.env.RRULE_TZ_CHILD === '1';

let vite, R, C;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	R = await vite.ssrLoadModule('/src/lib/rrule.ts');
	C = await vite.ssrLoadModule('/src/harness/rrule-cases.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

const iso = (dates) => dates.map((d) => d.toISOString().replace('.000Z', 'Z'));
const loose = (s) => s.replace(/\s+/g, ' ');
const date = (s) => (s === undefined ? undefined : s === 'invalid' ? new Date('x') : new Date(s));
/** A case as the tests run it: `nextOccurrences` with a count, every item of `occurrences` without. */
const run = (rule, c) => (c.count === undefined ? [...R.occurrences(rule, { after: date(c.after), until: date(c.until) })] : R.nextOccurrences(rule, { after: date(c.after), count: c.count, until: date(c.until) }));
const isRRuleError = (message) => (e) => e instanceof R.RRuleError && e.name === 'RRuleError' && e.message.includes(message);

describe('rrule helper on the server', () => {
	test('the module imports nothing (plain Node can load it, with no Svelte and no dependency)', () => {
		const src = readFileSync('src/lib/rrule.ts', 'utf8');
		assert.doesNotMatch(src, /^\s*import\s/m);
		assert.doesNotMatch(src, /\bwindow\b|\bdocument\b/);
		const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
		assert.deepEqual(pkg.exports['./rrule'], { types: './dist/types/rrule.d.ts', default: './dist/src/rrule.js' });
		// the main entry exports the component only; the helpers are on the subpath
		const index = readFileSync('src/lib/index.ts', 'utf8');
		assert.match(index, /RRuleInput/);
		assert.doesNotMatch(index, /from '\.\/rrule\.js'/);
	});

	test('occurrences: wall-clock DST in New York, London and Lord Howe, Apia, month ends, nth weekdays, COUNT, UNTIL, INTERVAL, WKST', () => {
		for (const c of C.OCCURRENCES) {
			assert.deepEqual(iso(run(c.rule, c)), c.expect, c.name);
			// the typed object expands the same as the text
			assert.deepEqual(iso(run(R.parseRRule(c.rule), c)), c.expect, `${c.name} (object)`);
		}
	});

	test('occurrences() is lazy, starts at DTSTART without `after`, and ends at the `until` option', () => {
		const every = R.occurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MINUTELY');
		assert.equal(every.next().value.toISOString(), '2026-01-01T00:00:00.000Z');
		assert.equal(every.next().value.toISOString(), '2026-01-01T00:01:00.000Z');
		assert.equal([...R.occurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MINUTELY', { after: new Date('2026-01-01T00:00:00Z'), until: new Date('2026-01-02T00:00:00Z') })].length, 1440);
		assert.equal(R.nextOccurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MINUTELY', { after: new Date('2026-01-01T00:00:00Z'), until: new Date('2026-01-02T00:00:00Z'), count: 10_000 }).length, 1440);
		assert.equal(R.nextOccurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=MINUTELY', { after: new Date('2026-01-01T00:00:00Z'), count: 10_000 }).length, 10_000);
	});

	test('nextOccurrences: `after` defaults to now', () => {
		const now = Date.now();
		const got = R.nextOccurrences('DTSTART:20200101T000000Z\nRRULE:FREQ=HOURLY', { count: 5 });
		assert.equal(got.length, 5);
		assert.ok(+got[0] > now && +got[0] <= now + 3_600_000);
		for (let i = 1; i < 5; i++) assert.equal(got[i] - got[i - 1], 3_600_000);
	});

	test('options are validated: count is a whole number from 1 to 10000, after and until valid Dates', () => {
		const rule = 'DTSTART:20260101T000000Z\nRRULE:FREQ=DAILY';
		for (const [o, message] of C.OPTION_REJECTS) {
			const options = o.none ? undefined : { count: o.count, after: date(o.after), until: o.untilText ?? date(o.until) };
			assert.throws(() => R.nextOccurrences(rule, options), isRRuleError(message), message);
		}
		assert.throws(() => R.occurrences(rule, { after: new Date('x') }), isRRuleError('after must be a valid Date'));
	});

	test('a rule that never occurs throws, naming the rule, instead of searching forever', () => {
		for (const [rule, message] of C.NEVER) {
			assert.throws(() => R.nextOccurrences(rule, { count: 1, after: new Date('2026-01-01T00:00:00Z') }), isRRuleError(message), message);
			// occurrences() returns at once and throws while iterating
			const it = R.occurrences(rule);
			assert.throws(() => it.next(), isRRuleError(message));
		}
	});

	// The budget guards against runaway expansion (a bad rule that walks millions of candidates takes seconds), not against a
	// busy machine: take the best of three runs, and allow more on CI, where this runs on a shared runner after V8 coverage (#370).
	const BUDGET = process.env.CI ? 250 : 100;
	test('worst cases answer in well under 100 ms', () => {
		R.nextOccurrences('DTSTART:20260101T000000Z\nRRULE:FREQ=DAILY', { count: 1 }); // warm up Intl
		for (const c of C.TIMED) {
			let got, error, ms = Infinity;
			for (let run = 0; run < 3; run++) {
				const t = performance.now();
				got = error = undefined;
				try { got = R.nextOccurrences(c.rule, { after: new Date(c.after), count: c.count }); } catch (e) { error = e; }
				ms = Math.min(ms, performance.now() - t);
				if (ms < BUDGET) break;
			}
			if (c.throws) assert.ok(error instanceof R.RRuleError && error.message.includes(c.throws), `${c.name}: ${error}`);
			else if (c.expect) assert.deepEqual(iso(got), c.expect, c.name);
			else assert.equal(got.length, c.count, c.name);
			assert.ok(ms < BUDGET, `${c.name} took ${ms.toFixed(1)} ms (best of up to three runs; budget ${BUDGET} ms)`);
		}
	});

	test('unsupported parts and bad values are rejected with a message that names them', () => {
		for (const [text, message] of C.REJECTED) {
			assert.throws(() => R.parseRRule(text), isRRuleError(message), `${JSON.stringify(text)} -> ${message}`);
			assert.throws(() => R.nextOccurrences(text, { count: 1 }), R.RRuleError);
		}
		for (const [rule, message] of C.REJECTED_OBJECTS) {
			const r = { ...rule, until: rule.until === 'invalid' ? new Date('x') : rule.until };
			assert.throws(() => R.formatRRule(r), isRRuleError(message), message);
			assert.throws(() => R.describeRRule(r), R.RRuleError);
			assert.throws(() => R.occurrences(r), R.RRuleError);
		}
	});

	test('parse and format round trips', () => {
		for (const text of C.ROUND_TRIPS) {
			const rule = R.parseRRule(text);
			assert.equal(R.formatRRule(rule), text);
			assert.deepEqual(R.parseRRule(R.formatRRule(rule)), rule);
		}
		for (const [text, canonical] of C.NORMALISED) assert.equal(R.formatRRule(R.parseRRule(text)), canonical, JSON.stringify(text));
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
		assert.equal(R.parseRRule('DTSTART;TZID=UTC:20261209T070000\nRRULE:FREQ=DAILY').tzid, 'UTC');
		assert.equal(R.parseRRule('DTSTART;TZID="america/new_york":20261209T070000\nRRULE:FREQ=DAILY').tzid, 'America/New_York');
		assert.equal(R.parseRRule('DTSTART:20261209T070000Z\nRRULE:FREQ=DAILY;COUNT=10000').count, 10_000);
		// YEARLY with BYMONTH (#407): months are numbers 1 to 12, and an ordinal counts in the month
		assert.deepEqual(R.parseRRule('DTSTART;TZID=America/New_York:20261126T120000\nRRULE:FREQ=YEARLY;BYDAY=4TH;BYMONTH=11'), {
			dtstart: '2026-11-26T12:00:00',
			tzid: 'America/New_York',
			freq: 'YEARLY',
			byMonth: [11],
			byDay: [{ day: 'TH', n: 4 }]
		});
		assert.equal(R.formatRRule({ dtstart: '2026-03-01T09:00', tzid: 'UTC', freq: 'YEARLY', byMonth: [3, 9], byMonthDay: [1] }), 'DTSTART:20260301T090000Z\nRRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=1');
		assert.deepEqual(R.parseRRule('DTSTART:20260101T090000Z\nRRULE:FREQ=YEARLY;BYDAY=-53FR').byDay, [{ day: 'FR', n: -53 }]);
		// a dtstart without seconds is accepted when formatting
		assert.equal(R.formatRRule({ dtstart: '2026-12-09T07:00', tzid: 'Europe/London', freq: 'DAILY' }), 'DTSTART;TZID=Europe/London:20261209T070000\nRRULE:FREQ=DAILY');
	});

	test('descriptions', () => {
		for (const [rule, locale, text] of C.DESCRIPTIONS) assert.equal(loose(R.describeRRule(rule, { locale })), text, rule);
		const fr = { weekdays: 'En semaine', at: (t) => `à ${t}` };
		assert.match(loose(R.describeRRule(C.ROUND_TRIPS[0], { locale: 'fr-FR', text: fr })), /^En semaine à 7:00 \S/);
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

	// The results must not depend on the process's own zone: run this whole file again under three TZ values.
	test('the same results under TZ=UTC, TZ=America/Los_Angeles and TZ=Asia/Kolkata', { skip: CHILD }, async () => {
		const file = fileURLToPath(import.meta.url);
		const runs = ['UTC', 'America/Los_Angeles', 'Asia/Kolkata'].map(
			(tz) =>
				new Promise((resolve) => {
					const child = spawn(process.execPath, ['--test', '--test-reporter=tap', file], { env: { ...process.env, NODE_TEST_CONTEXT: undefined, TZ: tz, RRULE_TZ_CHILD: '1', COVERAGE: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
					let out = '';
					child.stdout.on('data', (d) => (out += d));
					child.stderr.on('data', (d) => (out += d));
					child.on('close', (code) => resolve({ tz, code, out }));
				})
		);
		for (const { tz, code, out } of await Promise.all(runs)) {
			assert.equal(code, 0, `TZ=${tz}:\n${out}`);
			assert.match(out, /^# fail 0$/m, `TZ=${tz}`);
			assert.match(out, /^# pass 12$/m, `TZ=${tz}`);
		}
	});
});
