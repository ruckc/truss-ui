// #408: the EDTF helper (src/lib/edtf.ts, published as @ruckc/truss-ui/edtf) on a server: no Svelte, no window, Intl only.
// The cases live in src/harness/edtf-cases.ts, which tests/historical-date-input-408.spec.ts runs again in the browser.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startCoverage, stopCoverage } from './coverage.mjs';
import { createServer } from 'vite';

let vite, E, C;
before(async () => {
	await startCoverage();
	vite = await createServer({ root: process.cwd(), cacheDir: `node_modules/.vite/ssr-${new URL(import.meta.url).pathname.split("/").pop()}`, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' });
	E = await vite.ssrLoadModule('/src/lib/edtf.ts');
	C = await vite.ssrLoadModule('/src/harness/edtf-cases.ts');
});
after(async () => {
	await vite?.close();
	await stopCoverage();
});

describe('parseHistoricalDate', () => {
	test('every accepted form gives its EDTF, range and description', () => {
		assert.ok(C.PARSED.length > 100);
		for (const c of C.PARSED) {
			const r = E.parseHistoricalDate(c.text, { locale: 'en-US', ...c.options });
			assert.deepEqual(r, { ok: true, edtf: c.edtf, range: { earliest: c.earliest, latest: c.latest }, description: c.description }, JSON.stringify(c.text));
			// what it stores is EDTF the module reads back, to the same range (with the same minYear and clampMinYear, #423)
			assert.ok(E.isEDTF(r.edtf), r.edtf);
			assert.deepEqual(E.edtfRange(r.edtf, { approximate: c.options?.approximate, minYear: c.options?.minYear, clampMinYear: c.options?.clampMinYear }), r.range, r.edtf);
			assert.deepEqual(E.parseEDTF(r.edtf, c.options), E.parseEDTF(r.edtf), r.edtf);
		}
	});
	test('text it cannot read fails with a code, the part as written and a message', () => {
		for (const c of C.PARSE_ERRORS) assert.deepEqual(E.parseHistoricalDate(c.text, c.options), { ok: false, code: c.code, part: c.part, message: c.message }, JSON.stringify(c.text));
	});
	test('the English description of each value reads back to the same value', () => {
		for (const c of C.PARSED) {
			if (/X/.test(c.edtf) && !/^\d{2,3}X+$/.test(c.edtf.replace(/[~?%]$/, ''))) continue; // "sometime in ..." is not an input form
			if (/-(2[5-9]|3[0-2]|3[7-9]|4[01])/.test(c.edtf) || c.edtf.startsWith('/') || c.edtf.endsWith('/') || c.options?.locale || /^000/.test(c.edtf)) continue;
			const back = E.parseHistoricalDate(c.description, { locale: 'en-US' });
			assert.equal(back.ok && back.edtf, c.edtf, `${c.description} (${c.edtf})`);
		}
	});
	test('text over 200 characters is refused at once, without running the reader', () => {
		assert.ok(C.PARSED.every((c) => c.text.length <= 200));
		for (const text of ['~ '.repeat(50000) + '1850', 'x'.repeat(100000), `${'between '.repeat(12500)}1850 and 1855`]) {
			const t = performance.now();
			const r = E.parseHistoricalDate(text);
			assert.ok(performance.now() - t < 50, `${text.length} characters took ${performance.now() - t} ms`);
			assert.equal(r.ok, false);
			assert.equal(r.code, 'unrecognized');
			assert.equal(r.part, `${text.slice(0, 32)}…`);
			assert.ok(r.message.length < 100);
		}
		// 200 characters (padding included) are still read
		assert.equal(E.parseHistoricalDate(`${' '.repeat(100)}c. 1850${' '.repeat(100)}`).edtf, '1850~');
	});
	test('translated messages', () => {
		const r = E.parseHistoricalDate('zzz', { text: { unrecognized: (p) => `« ${p} » ?` } });
		assert.equal(r.message, '« zzz » ?');
		const early = E.parseHistoricalDate('0000', { minYear: 1, text: { tooEarly: (p, y) => `${p} : pas avant l’an ${y}` } });
		assert.equal(early.message, '0000 : pas avant l’an 1');
		// a label set without tooEarly (as in 1.85) keeps the English message
		assert.equal(E.parseHistoricalDate('0000', { minYear: 1, text: { tooEarly: undefined } }).message, '0000 is too early: the earliest year accepted is 1.');
		const ok = E.parseHistoricalDate('c. 1850', { text: { approximate: (d) => `vers ${d}` } });
		assert.equal(ok.description, 'vers 1850');
	});
});

describe('parseEDTF, isEDTF, edtfRange', () => {
	test('rejects what it does not support, with an EdtfError', () => {
		for (const s of C.EDTF_REJECTED) {
			assert.throws(() => E.parseEDTF(s), (e) => e instanceof E.EdtfError && e.name === 'EdtfError', JSON.stringify(s));
			assert.equal(E.isEDTF(s), false, s);
			assert.throws(() => E.edtfRange(s), E.EdtfError);
		}
		assert.throws(() => E.parseEDTF(undefined), E.EdtfError);
	});
	test('the typed value', () => {
		assert.deepEqual(E.parseEDTF('1850~/1855-03'), { type: 'interval', start: { year: '1850', approximate: true, uncertain: false }, end: { year: '1855', month: '03', approximate: false, uncertain: false } });
		assert.deepEqual(E.parseEDTF(' 1850-03-12% '), { type: 'date', date: { year: '1850', month: '03', day: '12', approximate: true, uncertain: true } });
		assert.deepEqual(E.parseEDTF('../1900'), { type: 'interval', start: 'open', end: { year: '1900', approximate: false, uncertain: false } });
		assert.deepEqual(E.parseEDTF('/1900').start, 'unknown');
	});
	test('ranges, with approximation and leap years', () => {
		for (const c of C.RANGES) assert.deepEqual(E.edtfRange(c.edtf, c.approximate), { earliest: c.earliest, latest: c.latest }, c.edtf);
		// a typed value works too
		assert.deepEqual(E.edtfRange(E.parseEDTF('1850')), { earliest: '1850-01-01', latest: '1850-12-31' });
	});
});

describe('formatEDTF, formatHistoricalRange, formatDateRange', () => {
	test('readable text', () => {
		for (const c of C.FORMATS) assert.equal(E.formatEDTF(c.edtf, c.locale), c.expect, c.edtf);
		assert.equal(E.formatEDTF(E.parseEDTF('1850?'), 'en-US'), '1850?');
		assert.equal(E.formatEDTF(undefined), '');
		assert.equal(E.formatEDTF('1921-21', 'en-US', { season: (c, y) => `saison ${c} ${y}` }), 'saison 21 1921');
	});
	test('two values as one string', () => {
		for (const c of C.HISTORICAL_RANGES) assert.equal(E.formatHistoricalRange(c.start, c.end, 'en-US'), c.expect, `${c.start} ${c.end}`);
		assert.equal(E.formatHistoricalRange('1850', '1855', 'en-US', { range: (a, b) => `${a}..${b}` }), '1850..1855');
	});
	test('a start and an end labelled for a span or a lifespan (historicalRangeLabel)', () => {
		for (const c of C.RANGE_LABELS) assert.equal(E.historicalRangeLabel(c.start, c.end, { context: c.context, spaced: c.spaced, locale: 'en-US' }), c.expect, `${c.context} ${c.spaced} ${c.start} ${c.end}`);
		assert.equal(E.historicalRangeLabel('1850', null), 'from 1850');
		const fr = { born: (a) => `né en ${a}`, died: (b) => `mort en ${b}`, from: (a) => `depuis ${a}`, until: (b) => `jusqu’en ${b}`, range: (a, b) => `${a}-${b}` };
		assert.equal(E.historicalRangeLabel('1850', null, { context: 'lifespan', text: fr }), 'né en 1850');
		assert.equal(E.historicalRangeLabel(null, '1857', { context: 'lifespan', text: fr }), 'mort en 1857');
		assert.equal(E.historicalRangeLabel(null, '1790', { text: fr }), 'jusqu’en 1790');
		assert.equal(E.historicalRangeLabel('1768', '1790', { text: fr }), '1768-1790');
		// #418: a range wording of your own wins over spaced; a point uses no from / until / born / died wording
		assert.equal(E.historicalRangeLabel('1768', '1790', { text: fr, spaced: true }), '1768-1790');
		assert.equal(E.historicalRangeLabel(null, '1790', { context: 'point', text: fr }), '1790');
		// a lone open range reads in the wording given, once: not "depuis depuis 1850"
		assert.equal(E.historicalRangeLabel('1850/..', null, { text: fr }), 'depuis 1850');
		assert.equal(E.historicalRangeLabel(null, '../1900', { text: fr }), 'jusqu’en 1900');
	});
	test('wording of your own for historicalRangeLabel, through the optional keys (#423)', () => {
		for (const c of C.CUSTOM_RANGE_LABELS) assert.equal(E.historicalRangeLabel(c.start, c.end, { context: c.context, locale: 'en-US', text: C.CUSTOM_RANGE_TEXT }), c.expect, `${c.context} ${c.start} ${c.end}`);
		// the defaults are unchanged without the keys (the same six values)
		const plain = [['1850', null, 'span', 'from 1850'], ['1850', '1850', 'span', '1850'], ['1850/..', '1860', 'span', '1850–1860'], ['../1899', null, 'lifespan', 'born before 1900'], [null, '1850/1855', 'lifespan', 'died 1850 to 1855'], [null, '1857', 'point', '1857']];
		for (const [a, b, context, expect] of plain) assert.equal(E.historicalRangeLabel(a, b, { context, locale: 'en-US' }), expect, `${a} ${b}`);
		for (const k of ['same', 'pairOpen', 'spanStart', 'spanEnd', 'lifespanStart', 'lifespanEnd', 'pointStart', 'pointEnd']) assert.equal(E.EDTF_TEXT[k], undefined, k);
		// each lone-value key is given the text and what the value is
		const seen = [];
		const spy = (name) => (d, v) => { seen.push([name, d, v]); return `<${d}>`; };
		const text = { spanStart: spy('spanStart'), spanEnd: spy('spanEnd'), lifespanStart: spy('lifespanStart'), lifespanEnd: spy('lifespanEnd'), pointStart: spy('pointStart'), pointEnd: spy('pointEnd') };
		assert.equal(E.historicalRangeLabel(' 1850/.. ', null, { text, locale: 'en-US' }), '<from 1850>');
		assert.equal(E.historicalRangeLabel(null, '1850/1855', { text, locale: 'en-US' }), '<1850 to 1855>');
		assert.equal(E.historicalRangeLabel('../1899', null, { context: 'lifespan', text, locale: 'en-US' }), '<before 1900>');
		assert.equal(E.historicalRangeLabel(null, 'sometime', { context: 'lifespan', text }), '<sometime>');
		assert.equal(E.historicalRangeLabel('1850', '', { context: 'point', text, locale: 'en-US' }), '<1850>');
		assert.equal(E.historicalRangeLabel(null, '1901/..', { context: 'point', text, locale: 'en-US' }), '<after 1900>');
		assert.deepEqual(seen, [
			['spanStart', 'from 1850', { edtf: '1850/..', interval: true, open: 'from' }],
			['spanEnd', '1850 to 1855', { edtf: '1850/1855', interval: true }],
			['lifespanStart', 'before 1900', { edtf: '../1899', interval: true, open: 'before' }],
			['lifespanEnd', 'sometime', { edtf: 'sometime', interval: false }],
			['pointStart', '1850', { edtf: '1850', interval: false }],
			['pointEnd', 'after 1900', { edtf: '1901/..', interval: true, open: 'after' }]
		]);
		// pairOpen is given the reading, the closed end and the word, for either side of a pair
		const pairs = [];
		const pairOpen = (reading, closed, word) => { pairs.push([reading, closed, word]); return `[${reading}]`; };
		assert.equal(E.historicalRangeLabel('1901/..', '../1950', { text: { pairOpen }, locale: 'en-US' }), '[after 1900] – [until 1950]');
		assert.deepEqual(pairs, [['after 1900', '1901', 'after'], ['until 1950', '1950', 'until']]);
		// same: one value given twice, also when an open range in a pair reads as the other value
		assert.equal(E.historicalRangeLabel('1850~', '1850~', { text: { same: (d) => `${d} (both)` }, locale: 'en-US' }), 'about 1850 (both)');
		assert.equal(E.historicalRangeLabel('1850/..', '1850', { text: { same: (d) => `${d} (both)` }, locale: 'en-US' }), '1850 (both)');
	});
	test('an unspecified month or day has its own wording when the labels give one (#418)', () => {
		const text = { unknownMonth: (y) => `${y} (month unknown)`, unknownDay: (m) => `${m} (day unknown)` };
		const cases = [
			['1850-XX', '1850 (month unknown)', '1850'],
			['1850-XX-XX', '1850 (month unknown)', '1850'],
			['1850-04-XX', 'April 1850 (day unknown)', 'April 1850'],
			['1850-XX~', 'about 1850 (month unknown)', 'about 1850'],
			['1850-04-XX?', 'April 1850 (day unknown)?', 'April 1850?'],
			['1850-XX/1860', '1850 (month unknown) to 1860', '1850 to 1860'],
			// other unspecified digits keep their wording
			['1850-1X', 'sometime in October – December 1850', 'sometime in October – December 1850'],
			['185X', '1850s', '1850s'],
			['1850-XX-12', 'sometime in Jan 12 – Dec 12, 1850', 'sometime in Jan 12 – Dec 12, 1850']
		];
		for (const [edtf, worded, plain] of cases) {
			assert.equal(E.formatEDTF(edtf, 'en-US', text), worded, edtf);
			// without the keys, as in 1.85
			assert.equal(E.formatEDTF(edtf, 'en-US'), plain, edtf);
		}
		assert.equal(E.EDTF_TEXT.unknownMonth, undefined);
		assert.equal(E.EDTF_TEXT.unknownDay, undefined);
		// the wording follows through parseHistoricalDate and historicalRangeLabel
		assert.equal(E.parseHistoricalDate('1850-XX', { locale: 'en-US', text }).description, '1850 (month unknown)');
		assert.equal(E.historicalRangeLabel('1850-XX', null, { context: 'lifespan', locale: 'en-US', text }), 'born 1850 (month unknown)');
		assert.equal(E.formatEDTF('1850-04-XX', 'fr-FR', { unknownDay: (m) => `${m} (jour inconnu)` }), 'avril 1850 (jour inconnu)');
	});
	test('typed YYYY-NN is a range of years, a stored one an EDTF season', () => {
		assert.equal(E.parseHistoricalDate('1921-24').edtf, '1921/1924');
		assert.equal(E.parseHistoricalDate('1930-24').code, 'ambiguous');
		assert.equal(E.formatEDTF('1921-24', 'en-US'), 'winter 1921');
		assert.deepEqual(E.edtfRange('1921-24'), { earliest: '1921-12-01', latest: '1922-02-28' });
		// the description of a stored season reads back as the same season
		assert.equal(E.parseHistoricalDate(E.formatEDTF('1921-24', 'en-US')).edtf, '1921-24');
	});
	test('open ranges match their words: ../1899 and ../1900 read differently', () => {
		const pairs = [['before 1900', '../1899'], ['after 1900', '1901/..'], ['by 1900', '../1900'], ['1900 or earlier', '../1900'], ['until 1900', '../1900'], ['since 1900', '1900/..'], ['1900 or later', '1900/..'], ['from 1900', '1900/..']];
		for (const [t, edtf] of pairs) {
			const r = E.parseHistoricalDate(t, { locale: 'en-US' });
			assert.equal(r.edtf, edtf, t);
			assert.equal(E.parseHistoricalDate(r.description, { locale: 'en-US' }).edtf, edtf, `${t} -> ${r.description}`);
		}
		assert.notEqual(E.formatEDTF('../1899', 'en-US'), E.formatEDTF('../1900', 'en-US'));
	});
	test('minYear refuses year 0 and earlier years, wherever the date comes from (#418)', () => {
		// without minYear, year 0 is accepted as before
		assert.equal(E.parseHistoricalDate('0000').edtf, '0000');
		for (const t of ['0000', '0000-03', '0000-03-12', '0000~', '00XX', '000X', '1st century', 'spring 0000', '0000/0005', 'before 0001', 'since 0000'])
			assert.equal(E.parseHistoricalDate(t, { minYear: 1 }).code, 'too-early', t);
		for (const t of ['0001', 'after 0000', '0001/0005', 'since 1900', 'before 1900', '2nd century'])
			assert.equal(E.parseHistoricalDate(t, { minYear: 1 }).ok, true, t);
		// an approximate date counts by the year it names, not by its widened range (review of #418)
		const c = E.parseHistoricalDate('c. 1852', { minYear: 1850 });
		assert.equal(c.ok, true);
		assert.deepEqual(c.range, { earliest: '1847-01-01', latest: '1857-12-31' });
		assert.equal(E.parseHistoricalDate('c. 1850', { minYear: 1848 }).ok, true);
		assert.equal(E.parseHistoricalDate('c. 1849', { minYear: 1850 }).code, 'too-early');
		assert.equal(E.parseHistoricalDate('0001~', { minYear: 1 }).ok, true);
	});
	test('clampMinYear keeps a value that straddles minYear, its range starting on 1 January of it (#423)', () => {
		for (const t of ['00XX', '000X', '1st century', '0000/0005', 'since 0000'])
			assert.equal(E.parseHistoricalDate(t, { minYear: 1, clampMinYear: true }).range.earliest, '0001-01-01', t);
		for (const t of ['0000', '0000-03', '0000-03-12', '0000~', 'spring 0000', 'before 0001'])
			assert.equal(E.parseHistoricalDate(t, { minYear: 1, clampMinYear: true }).code, 'too-early', t);
		// winter 0000 runs into year 1: it straddles
		assert.deepEqual(E.parseHistoricalDate('winter 0000', { minYear: 1, clampMinYear: true }).range, { earliest: '0001-01-01', latest: '0001-02-28' });
		// the translated too-early message is used under clampMinYear too
		assert.equal(E.parseHistoricalDate('0000', { minYear: 1, clampMinYear: true, text: { tooEarly: (p, y) => `${p} < ${y}` } }).message, '0000 < 1');
	});
	test('minYear and clampMinYear on stored values: parseEDTF and edtfRange (#423)', () => {
		for (const c of C.MIN_YEAR_RANGES) {
			const o = { minYear: c.minYear, clampMinYear: c.clampMinYear };
			if (c.expect === 'too-early') {
				const tooEarly = (e) => e instanceof E.EdtfError && e.code === 'too-early' && e.message.includes(String(c.minYear));
				assert.throws(() => E.edtfRange(c.edtf, o), tooEarly, c.edtf);
				assert.throws(() => E.parseEDTF(c.edtf, o), tooEarly, c.edtf);
				// a typed value is refused the same way
				assert.throws(() => E.edtfRange(E.parseEDTF(c.edtf), o), tooEarly, c.edtf);
			} else {
				assert.deepEqual(E.edtfRange(c.edtf, o), c.expect, c.edtf);
				assert.deepEqual(E.edtfRange(E.parseEDTF(c.edtf), o), c.expect, c.edtf);
				assert.deepEqual(E.parseEDTF(c.edtf, o), E.parseEDTF(c.edtf), c.edtf);
			}
		}
		// an EdtfError for a string that is not EDTF has no code
		assert.throws(() => E.parseEDTF('abc', { minYear: 1 }), (e) => e instanceof E.EdtfError && e.code === undefined);
		// the approximation still applies, and its widened start is clamped too
		assert.deepEqual(E.edtfRange('0001~', { approximate: { years: 2 }, minYear: 1, clampMinYear: true }), { earliest: '0001-01-01', latest: '0003-12-31' });
		assert.deepEqual(E.edtfRange('0001~', { approximate: { years: 2 }, minYear: 1 }), { earliest: '0000-01-01', latest: '0003-12-31' });
	});
	test('edtfRange takes an approximation (as in 1.86) or an options object; no third argument (#423)', () => {
		// the 1.86 form: the approximation itself, or nothing
		assert.deepEqual(E.edtfRange('1850~', { years: 2 }), { earliest: '1848-01-01', latest: '1852-12-31' });
		assert.deepEqual(E.edtfRange('1850~', undefined), { earliest: '1845-01-01', latest: '1855-12-31' });
		assert.deepEqual(E.edtfRange('1850~', {}), { earliest: '1845-01-01', latest: '1855-12-31' });
		// the options form, by any one of its keys
		assert.deepEqual(E.edtfRange('1850~', { approximate: { years: 2 } }), { earliest: '1848-01-01', latest: '1852-12-31' });
		assert.deepEqual(E.edtfRange('1850~', { approximate: undefined }), { earliest: '1845-01-01', latest: '1855-12-31' });
		assert.deepEqual(E.edtfRange('1852~', { minYear: 1850 }), { earliest: '1847-01-01', latest: '1857-12-31' });
		assert.deepEqual(E.edtfRange('1852~', { clampMinYear: true }), { earliest: '1847-01-01', latest: '1857-12-31' });
		assert.deepEqual(E.edtfRange('1852~', { minYear: 1850, clampMinYear: true }), { earliest: '1850-01-01', latest: '1857-12-31' });
		// a third argument is not read: the signature takes two
		assert.equal(E.edtfRange.length, 2);
		assert.deepEqual(E.edtfRange('0000', undefined, { minYear: 1 }), { earliest: '0000-01-01', latest: '0000-12-31' });
		// clampMinYear has no earliest day to clamp on an open start
		assert.deepEqual(E.edtfRange('../0150', { minYear: 100, clampMinYear: true }), { earliest: null, latest: '0150-12-31' });
	});
	test('approximate: 0 means no widening, and the EDTF stays plain', () => {
		const r = E.parseHistoricalDate('c. 1850', { approximate: { years: 0, months: 0, days: 0 } });
		assert.equal(r.edtf, '1850~');
		assert.deepEqual(r.range, { earliest: '1850-01-01', latest: '1850-12-31' });
		assert.deepEqual(E.edtfRange('1850-03-12~', { days: 0 }), { earliest: '1850-03-12', latest: '1850-03-12' });
		assert.deepEqual(E.edtfRange('1850~', { years: undefined }), { earliest: '1845-01-01', latest: '1855-12-31' });
	});
	test('a span of days', () => {
		const norm = (s) => s.replace(/[\u2009\u202f]/g, ' ');
		for (const c of C.DATE_RANGES) assert.equal(norm(E.formatDateRange(c.earliest, c.latest, 'en-US')), c.expect, `${c.earliest} ${c.latest}`);
	});
	test('EDTF_TEXT holds the English wording', () => {
		assert.equal(E.EDTF_TEXT.approximate('1850'), 'about 1850');
		assert.equal(E.EDTF_TEXT.season(24, '1921'), 'winter 1921');
	});
});

test('runs in plain Node with no DOM (csra parses MCP input on its server)', () => {
	assert.equal(typeof globalThis.window, 'undefined');
	assert.equal(typeof globalThis.document, 'undefined');
	for (const t of ['c. 1850', 'circa 1850', 'about 1850', 'spring 1921', '1850s', 'April 12, 1921', '12 Apr 1921', '1850/1855', 'before 1900', 'after 1900']) assert.equal(E.parseHistoricalDate(t).ok, true, t);
	assert.equal(E.parseHistoricalDate('4/12/1921', { locale: 'en-US' }).edtf, '1921-04-12');
	assert.equal(E.historicalRangeLabel('1850', null, { context: 'lifespan' }), 'born 1850');
});

test('the module imports nothing (it runs on any server)', () => {
	const src = readFileSync('src/lib/edtf.ts', 'utf8');
	assert.doesNotMatch(src, /^\s*import\s/m);
	assert.doesNotMatch(src, /\b(window|document|navigator)\b/);
	const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
	assert.deepEqual(pkg.exports['./edtf'], { types: './dist/types/edtf.d.ts', default: './dist/src/edtf.js' });
	// the main entry exports the component only; the helpers are on the subpath
	const index = readFileSync('src/lib/index.ts', 'utf8');
	assert.match(index, /HistoricalDateInput/);
	assert.doesNotMatch(index, /from '\.\/edtf\.js'/);
});
