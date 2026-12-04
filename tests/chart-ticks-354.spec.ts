import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #354: hour-only en-US labels, 2-digit hours in 24-hour locales, and the same thinning for bar and line charts.

const LINE = { area: false, stacked: false, zeroBaseline: false, directLabels: false, series: 1, nulls: false, dates: false, title: false, subtitle: false, labels: false };
const BAR = { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 40, title: false, labels: false };
const HOUR = 36e5;
const AMPM = /^\d{1,2}\s(AM|PM)$/;
const DATE = /^Dec \d{1,2}$/;

type Box = { l: number; r: number; text: string; v: number };
const labels = (h: Harness): Promise<Box[]> =>
	h.stage.locator('svg text.xt').evaluateAll((els) =>
		els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, text: e.textContent ?? '', v: Number(e.getAttribute('data-v')) }; }).sort((a, b) => a.l - b.l)
	);

async function mountAt(h: Harness, name: string, combo: Record<string, unknown>, width: number, props: Record<string, unknown> = {}, fns?: Record<string, string>) {
	await h.page.setViewportSize({ width, height: 900 });
	await h.mount(name, combo, { width, props, fns });
	await h.page.evaluate(() => document.fonts.ready);
	await h.settle(30);
}

const noOverlap = async (h: Harness, gap = 10) => {
	const ls = await labels(h);
	expect(ls.length).toBeGreaterThan(0);
	for (let k = 1; k < ls.length; k++) expect(ls[k].l - ls[k - 1].r, `${ls[k - 1].text} | ${ls[k].text}`).toBeGreaterThanOrEqual(gap - 0.5);
	return ls;
};

const hours = (n: number, start: Date, minuteStep = 60) => Array.from({ length: n }, (_, i) => new Date(+start + i * minuteStep * 6e4));
const seriesFor = (ts: Date[]) => [{ name: 'A', values: ts.map((_, i) => i % 7) }];
const stepOf = (ls: Box[]) => (ls.length > 1 ? ls[1].v - ls[0].v : 0);

if (wanted('LineChart')) {
	test.describe('LineChart time tick labels (#354)', () => {
		test('en-US: whole-hour ticks drop ":00", so 6-hour ticks fit in a narrow chart (520px)', async ({ h }) => {
			// 48 hours from Dec 2 18:30: the first 6-hour boundary is the Dec 3 midnight, a bare date
			const ts = hours(48, new Date(2026, 11, 2, 18, 30));
			await mountAt(h, 'LineChart', LINE, 520, { x: ts, series: seriesFor(ts) });
			const ls = await noOverlap(h);
			expect(stepOf(ls)).toBe(6 * HOUR);
			for (const l of ls) expect(l.text).toMatch(l.text.startsWith('Dec') ? DATE : AMPM);
			expect(ls.some((l) => /^6\s(AM|PM)$/.test(l.text))).toBe(true);
			expect(ls.some((l) => /^12\sPM$/.test(l.text))).toBe(true);
		});

		test('en-US: the first tick and a midnight keep their date, the rest are hour-only', async ({ h }) => {
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 800);
			const ls = await noOverlap(h);
			expect(ls[0].text).toMatch(/^Dec 2, \d{1,2}\s(AM|PM)$/);
			expect(ls.find((l) => new Date(l.v).getHours() === 0)!.text).toMatch(DATE);
			for (const l of ls.slice(1).filter((l) => new Date(l.v).getHours() !== 0)) expect(l.text).toMatch(AMPM);
		});

		test('en-US: sub-hour ticks keep their minutes', async ({ h }) => {
			const ts = hours(9, new Date(2026, 11, 4, 10, 0), 15);
			await mountAt(h, 'LineChart', LINE, 900, { x: ts, series: seriesFor(ts) });
			const ls = await noOverlap(h);
			expect(stepOf(ls)).toBeLessThan(HOUR);
			expect(ls.some((l) => /:(15|30|45)\s/.test(l.text))).toBe(true);
			for (const l of ls) expect(l.text).toMatch(/^(Dec 4, )?\d{1,2}:\d{2}\s(AM|PM)$/);
		});

		test('en-US: forced ticks off the hour keep their minutes', async ({ h }) => {
			const ts = hours(48, new Date(2026, 11, 2, 15));
			await mountAt(h, 'LineChart', LINE, 900, { x: ts, series: seriesFor(ts), ticks: [new Date(2026, 11, 3, 6, 30), new Date(2026, 11, 3, 12)] });
			expect((await labels(h)).map((l) => l.text.replace(/\s/g, ' '))).toEqual(['Dec 3, 6:30 AM', '12:00 PM']);
		});

		for (const locale of ['en-GB', 'de-DE', 'fr-FR']) {
			test(`${locale}: two-digit 24-hour labels keep ":00"`, async ({ h }) => {
				await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 800, { locale });
				const ls = await noOverlap(h);
				const times = ls.filter((l) => new Date(l.v).getHours() !== 0);
				expect(times.length).toBeGreaterThan(2);
				for (const l of times) expect(l.text, l.text).toMatch(/(^|\s)\d{2}[:h]00$/);
				expect(ls.some((l) => /(^|\s)06[:h]00$/.test(l.text))).toBe(true);
				expect(ls.some((l) => /(^|\s)18[:h]00$/.test(l.text))).toBe(true);
			});
		}

		test('en-GB: 15-minute ticks keep minutes with two-digit hours', async ({ h }) => {
			const ts = hours(9, new Date(2026, 11, 4, 6, 0), 15);
			await mountAt(h, 'LineChart', LINE, 900, { x: ts, series: seriesFor(ts), locale: 'en-GB' });
			const ls = await noOverlap(h);
			expect(ls.some((l) => /06:15$/.test(l.text))).toBe(true);
			for (const l of ls) expect(l.text).toMatch(/(^|, )\d{2}:\d{2}$/);
		});
	});
}

if (wanted('LineChart') && wanted('BarChart')) {
	test.describe('bar and line thin time ticks alike (#354)', () => {
		const ts = hours(48, new Date(2026, 11, 2, 15, 37));
		for (const w of [390, 800, 1205, 1440]) {
			test(`${w}px: the same interval and ticks`, async ({ h }) => {
				const fmt = { tickFormat: `(ev) => (d, c) => { ev('fmt', c.interval.name); return d.getHours() + ':00'; }` };
				await mountAt(h, 'LineChart', LINE, w, { x: ts, series: seriesFor(ts) }, fmt);
				const line = (await labels(h)).map((l) => l.v);
				const lineInterval = (await h.events('fmt')).at(-1)!.args[0];
				await mountAt(h, 'BarChart', BAR, w, { categories: ts, series: seriesFor(ts) }, fmt);
				const bar = (await labels(h)).map((l) => l.v);
				expect((await h.events('fmt')).at(-1)!.args[0]).toBe(lineInterval);
				expect(bar).toEqual(line);
				// and with the default labels
				await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, w);
				const dl = await labels(h);
				await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, w);
				expect((await labels(h)).map((l) => [l.v, l.text])).toEqual(dl.map((l) => [l.v, l.text]));
			});
		}

		test('direct labels take the right-hand room from the line plot, so a line never shows more ticks than bars', async ({ h }) => {
			const sr = [{ name: 'Requests served', values: ts.map((_, i) => i % 7) }, { name: 'Tokens consumed', values: ts.map((_, i) => i % 5) }];
			await mountAt(h, 'LineChart', LINE, 390, { x: ts, series: sr, directLabels: true });
			const withGutter = await noOverlap(h);
			await mountAt(h, 'LineChart', LINE, 390, { x: ts, series: sr, directLabels: false });
			const without = await noOverlap(h);
			await mountAt(h, 'BarChart', BAR, 390, { categories: ts, series: sr });
			const bar = await labels(h);
			expect(withGutter.length).toBeLessThan(without.length);
			expect(without.map((l) => l.v)).toEqual(bar.map((l) => l.v));
		});
	});
}
