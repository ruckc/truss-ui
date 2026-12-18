import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #390: bins counted elsewhere, a time axis with calendar bins and ticks, and a brush that speaks the units of the data.

const combo = { bins: 'auto', domain: false, data: 'empty', title: false, range: false, labels: false };
const DAY = 864e5, HOUR = 36e5;
const utc = (s: string) => Date.parse(`${s}Z`);

type Props = Record<string, unknown>;
const mount = async (h: Harness, props: Props, fns: Record<string, string> = {}) => {
	await h.mount('Histogram', combo, { width: 900, props, fns: { onbrush: '(ev) => (r) => ev("brush", r)', ...fns }, bind: ['range'] });
	await h.page.evaluate(() => document.fonts.ready);
	await h.settle(30);
};
const ticks = (h: Harness) => h.stage.locator('svg text.xt').evaluateAll((els) => els.map((e) => ({ v: Number(e.getAttribute('data-v')), text: e.textContent })));
/** The bars' boxes (px, relative to the plot's hit area). */
const bars = (h: Harness) => h.stage.locator('svg').first().evaluate((svg) => {
	const l = svg.querySelector('.hit')!.getBoundingClientRect().left;
	return [...svg.querySelectorAll('path.bar')].map((b) => { const r = b.getBoundingClientRect(); return { l: r.left - l, w: r.width, h: r.height }; });
});
async function table(h: Harness) {
	await h.stage.locator('button.tv').click();
	const rows = await h.stage.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((td) => (td.textContent ?? '').replace(/[  ]/g, ' '))));
	await h.stage.locator('button.tv').click();
	return rows;
}
/** Drags over the plot between two fractions of its width. */
async function drag(h: Harness, from: number, to: number) {
	const b = (await h.stage.locator('rect.hit').boundingBox())!;
	await h.page.mouse.move(b.x + b.width * from, b.y + 30);
	await h.page.mouse.down();
	await h.page.mouse.move(b.x + b.width * to, b.y + 30, { steps: 3 });
	await h.page.mouse.up();
}
/**
 * Puts the shared page in another time zone while `fn` runs: the override lasts as long as the CDP session. The charts keep their date
 * formatters, which hold on to the zone they were made in, so what runs here uses a locale of its own (`en`).
 */
const inZone = async (h: Harness, timezoneId: string, fn: () => Promise<void>) => {
	const cdp = await h.page.context().newCDPSession(h.page);
	await cdp.send('Emulation.setTimezoneOverride', { timezoneId });
	try { await fn(); } finally { await cdp.detach(); }
};

if (wanted('Histogram'))
	test.describe('Histogram · bins and time', () => {
		test('numeric bins: uneven widths and gaps, the table, hover, keys, select and brush', async ({ h }) => {
			const bins = [{ x0: 20, x1: 50, count: 30 }, { x0: 0, x1: 10, count: 10 }, { x0: 10, x1: 20, count: 40 }, { x0: 80, x1: 100, count: 20 }];
			await mount(h, { bins }, { onselect: '(ev) => (d) => ev("select", d)' });
			const bs = await bars(h);
			expect(bs).toHaveLength(4); // in order of x0, not of the list
			expect(bs[2].w / bs[0].w).toBeCloseTo(3, 0);
			expect(bs[1].h / bs[0].h).toBeCloseTo(4, 1);
			expect(bs[3].l - (bs[2].l + bs[2].w)).toBeGreaterThan(bs[0].w * 2.5); // 50 to 80 is empty
			expect(await table(h)).toEqual([['0 – 10', '10', '10%'], ['10 – 20', '40', '40%'], ['20 – 50', '30', '30%'], ['80 – 100', '20', '20%']]);

			const hit = (await h.stage.locator('rect.hit').boundingBox())!;
			await h.page.mouse.move(hit.x + hit.width * 0.35, hit.y + 30);
			await expect(h.stage.locator('.tip')).toContainText('20 – 50');
			await h.page.mouse.move(hit.x + hit.width * 0.65, hit.y + 30);
			await expect(h.stage.locator('.tip')).toHaveCount(0); // over the gap

			await drag(h, 0.15, 0.6);
			expect(await h.val('range')).toEqual([10, 50]); // the gap adds nothing
			await drag(h, 0.55, 0.7);
			expect(await h.val('range')).toBeNull(); // nothing but the gap

			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowLeft');
			await svg.press('Enter');
			expect(await h.val('range')).toEqual([80, 100]);
			await svg.press('ArrowLeft');
			await svg.press('Shift+Enter');
			expect(await h.val('range')).toEqual([20, 100]);
			expect((await h.events('select')).at(-1)!.args[0]).toEqual({ index: 2, x: 20, x0: 20, x1: 50, value: 30 });
			expect(await h.axe()).toEqual([]);
		});

		test('bins without x1: up to the next one, or one binWidth wide; unusable ones are left out', async ({ h }) => {
			await mount(h, { bins: [{ x0: 0, count: 1 }, { x0: 5, count: 2 }, { x0: 20, count: 1 }] });
			expect((await table(h)).map((r) => r[0])).toEqual(['0 – 5', '5 – 20', '20 – 35']);
			await mount(h, { binWidth: 5, bins: [{ x0: 0, count: 1 }, { x0: 5, count: 2 }, { x0: 20, count: 1 }, { x0: NaN, count: 9 }, { x0: 40, x1: 40, count: 9 }, { x0: 50, count: -1 }] });
			expect((await table(h)).map((r) => r[0])).toEqual(['0 – 5', '5 – 10', '20 – 25']);
			expect(h.warnings.join()).toContain('3 of 6 bins left out');
			h.warnings.length = 0;
		});

		test('bins with the same x0 are added up', async ({ h }) => {
			await mount(h, { bins: [{ x0: 0, count: 3 }, { x0: 10, count: 1 }, { x0: 0, count: 4 }, { x0: 10, x1: 15, count: 2 }] });
			expect((await table(h)).map((r) => r.slice(0, 2))).toEqual([['0 – 10', '7'], ['10 – 15', '3']]);
		});

		test('timestamps as databases print them: a space, and offsets without minutes or a colon', async ({ h }) => {
			const bins = ['2026-01-05 00:00:00+00', '2026-01-06 00:00:00.000000+00', '2026-01-07 05:30:00+0530', '2026-01-07 20:00:00-04', '2026-01-09 00:00:00'].map((x0, i) => ({ x0, count: i + 1 }));
			await mount(h, { locale: 'en', bins, binWidth: 'day', timeZone: 'UTC' });
			expect((await table(h)).map((r) => r.slice(0, 2))).toEqual([['Jan 5, 2026', '1'], ['Jan 6, 2026', '2'], ['Jan 7, 2026', '3'], ['Jan 8, 2026', '4'], ['Jan 9, 2026', '5']]);
			expect(h.warnings).toEqual([]);
			// the same strings as raw values
			await mount(h, { locale: 'en', values: bins.map((b) => b.x0), binWidth: 'day', timeZone: 'UTC' });
			expect((await table(h)).map((r) => r[1])).toEqual(['1', '1', '1', '1', '1']);
			// what still cannot be read is named in the console
			await mount(h, { locale: 'en', bins: [...bins, { x0: 'last week', count: 9 }, { x0: '2026-01-10', x1: '2026-01-10', count: 9 }], binWidth: 'day', timeZone: 'UTC' });
			expect(await bars(h)).toHaveLength(5);
			await expect.poll(() => h.warnings).toHaveLength(1);
			expect(h.warnings[0]).toContain('2 of 7 bins left out');
			h.warnings.length = 0;
		});

		test('bins={null} is an empty chart; a domain leaves out what lies outside and draws a bin across its end in full', async ({ h }) => {
			await mount(h, { bins: null, values: [1, 2, 3] });
			expect(await bars(h)).toEqual([]);
			expect(h.errors).toEqual([]);
			await mount(h, { bins: [0, 10, 20, 30].map((x0) => ({ x0, x1: x0 + 10, count: 5 })), domain: [12, 30] });
			expect(await table(h)).toEqual([['10 – 20', '5', '50%'], ['20 – 30', '5', '50%']]);
		});

		test('server buckets in UTC: ISO strings, month ticks on UTC midnights, ISO strings back', async ({ h }) => {
			await inZone(h, 'America/New_York', async () => {
				const bins = Array.from({ length: 120 }, (_, i) => ({ x0: new Date(utc('2026-01-01T00:00') + i * DAY).toISOString(), count: 1000 + i })).filter((_, i) => i !== 5);
				await mount(h, { locale: 'en', bins, binWidth: 'day', timeZone: 'UTC' });
				expect(await bars(h)).toHaveLength(119);
				const ts = await ticks(h);
				expect(ts.length).toBeGreaterThan(3);
				for (const t of ts) expect(t.v % DAY).toBe(0);
				expect(ts[0].text).toMatch(/^(Jan 5|Jan 1|Jan 2026)$/);
				expect((await table(h))[0][0]).toBe('Jan 1, 2026');
				await drag(h, 0.001, 0.02);
				expect(await h.val('range')).toEqual(['2026-01-01T00:00:00.000Z', '2026-01-04T00:00:00.000Z']);
				// the axis without the zone: the reader's calendar
				await mount(h, { locale: 'en', bins, binWidth: 'day' });
				expect((await table(h))[0][0]).toBe('Dec 31, 2025, 7:00 PM – Jan 1, 2026, 7:00 PM');
			});
		});

		test('local day buckets across the clock changes meet, and the 23-hour day is a day', async ({ h }) => {
			await inZone(h, 'America/New_York', async () => {
				// bare dates: local midnights; the clocks go forward on March 8, 2026
				await mount(h, { locale: 'en', bins: ['2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09', '2026-03-10'].map((x0, i) => ({ x0, count: i + 1 })), binWidth: 'day' });
				expect((await table(h)).map((r) => r[0])).toEqual(['Mar 6, 2026', 'Mar 7, 2026', 'Mar 8, 2026', 'Mar 9, 2026', 'Mar 10, 2026']);
				const bs = await bars(h);
				for (let k = 1; k < 5; k++) expect(bs[k].l - bs[k - 1].l - bs[k - 1].w).toBeCloseTo(2, 0);
				expect(bs[2].w / bs[1].w).toBeCloseTo(23 / 24, 2);
				expect((await ticks(h)).map((t) => t.text)).toEqual(['Mar 6', 'Mar 7', 'Mar 8', 'Mar 9', 'Mar 10', 'Mar 11']);
				const svg = h.stage.locator('svg[role=group]');
				await svg.focus();
				for (let k = 0; k < 3; k++) await svg.press('ArrowRight');
				await svg.press('Enter');
				expect(await h.val('range')).toEqual(['2026-03-08', '2026-03-09']); // bare dates in, bare dates out
				// a width in ms: 24 hours would reach an hour into March 9
				await mount(h, { locale: 'en', bins: ['2026-03-07', '2026-03-08', '2026-03-09'].map((x0) => ({ x0, count: 1 })), binWidth: DAY });
				expect((await table(h))[1][0]).toBe('Mar 8, 2026');
				// raw values by the hour over the repeated hour of November 1: each elapsed hour is its own bin
				const t0 = Date.parse('2026-11-01T04:00:00Z'); // midnight EDT
				await mount(h, { locale: 'en', values: Array.from({ length: 6 }, (_, i) => new Date(t0 + i * HOUR + 60_000)), binWidth: 'hour' });
				expect((await table(h)).map((r) => r[1])).toEqual(['1', '1', '1', '1', '1', '1']);
			});
		});

		test('raw dates: calendar months with binWidth, calendar bins without, Dates back, formatters get Dates', async ({ h }) => {
			const values = Array.from({ length: 365 }, (_, i) => new Date(2026, 0, 1 + i, 12));
			await mount(h, { values, binWidth: 'month' }, { onselect: '(ev) => (d) => ev("select", d)' });
			expect((await table(h)).map((r) => [r[0], r[1]]).slice(0, 4)).toEqual([['Jan 2026', '31'], ['Feb 2026', '28'], ['Mar 2026', '31'], ['Apr 2026', '30']]);
			expect((await ticks(h)).map((t) => t.text)).toEqual(['Jan 2026', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan 2027']);
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			await svg.press('ArrowRight');
			await svg.press('ArrowRight');
			await svg.press('Enter');
			expect(await h.val('range')).toEqual([new Date(2026, 1, 1), new Date(2026, 2, 1)]);
			expect((await h.events('brush')).at(-1)!.args[0]).toEqual([new Date(2026, 1, 1).toISOString(), new Date(2026, 2, 1).toISOString()]); // the harness logs events as JSON
			expect((await h.events('select')).at(-1)!.args[0]).toEqual({ index: 1, x: new Date(2026, 1, 1).toISOString(), x0: +new Date(2026, 1, 1), x1: +new Date(2026, 2, 1), value: 28 });

			await mount(h, { values, domain: [new Date(2026, 0, 1), new Date(2026, 1, 1)] });
			expect((await table(h)).slice(0, 2).map((r) => r.slice(0, 2))).toEqual([['Dec 29, 2025 – Jan 4, 2026', '4'], ['Jan 5 – 11, 2026', '7']]); // whole weeks from Monday

			await mount(h, { values, binWidth: 'month', ticks: [new Date(2026, 6, 1)] }, { xFormat: '() => (d) => "m" + (d.getMonth() + 1)', tickFormat: '() => (d, c) => c.interval.kind + d.getMonth()' });
			expect((await table(h))[0][0]).toBe('m1 – m2');
			expect((await ticks(h)).map((t) => t.text)).toEqual(['time6']);
		});

		test('week buckets keep their own first day; hours read as times; locale', async ({ h }) => {
			const sundays = Array.from({ length: 8 }, (_, i) => ({ x0: new Date(2026, 0, 4 + i * 7), count: i + 1 }));
			await mount(h, { bins: sundays });
			const ts = await ticks(h);
			expect(ts.map((t) => new Date(t.v).getDay())).toEqual(ts.map(() => 0));
			expect((await table(h))[0][0]).toBe('Jan 4 – 10, 2026');
			expect((await table(h))[7][0]).toBe('Feb 22 – 28, 2026'); // the last week is a week
			await mount(h, { bins: [{ x0: new Date(2026, 0, 4, 13), x1: new Date(2026, 0, 4, 14), count: 3 }], locale: 'en-GB' });
			expect((await table(h))[0][0]).toMatch(/^4 Jan 2026, 13:00 ?– ?14:00$/);
		});

		test('empty: no bins draws an empty plot with no labels, a domain still gets its axis, and the keys do nothing', async ({ h }) => {
			await mount(h, { bins: [] });
			expect(await ticks(h)).toEqual([]);
			expect(await bars(h)).toEqual([]);
			const svg = h.stage.locator('svg[role=group]');
			await svg.focus();
			for (const k of ['ArrowRight', 'ArrowLeft', 'Enter']) await svg.press(k);
			await drag(h, 0.2, 0.6);
			expect(await h.val('range')).toBeNull();
			expect(h.errors).toEqual([]);
			await mount(h, { bins: [], domain: [new Date(2026, 0, 1), new Date(2026, 3, 1)] });
			expect((await ticks(h)).length).toBeGreaterThan(2);
			await mount(h, { values: [] }); // raw values keep their 0 to 1 axis
			expect((await ticks(h)).map((t) => t.text)).toContain('0');
		});

		test('two hundred thousand raw values (more than a call can take as arguments)', async ({ h }) => {
			await h.page.evaluate(() => (window as any).__h.mount('Histogram', { bins: 'auto', domain: false, data: 'empty', title: false, range: false, labels: false }, { width: 900, props: { values: Array.from({ length: 200_000 }, (_, i) => i % 100), bins: 10 } }));
			expect(h.errors).toEqual([]);
			expect((await table(h)).map((r) => r[1])).toEqual(Array(10).fill('20000'));
		});
	});

if (wanted('Histogram'))
	test.describe('Histogram · the binning (histogram.ts)', () => {
		const U = (...a: number[]) => Date.UTC(a[0], a[1], a[2] ?? 1, a[3] ?? 0, a[4] ?? 0);
		const cal = { utc: true };
		type G = { bins: { x0: number; x1: number; count: number }[]; min: number; max: number; unread?: number };
		const count = (h: Harness, xs: number[], o: object) => h.lib<G>('chartHistogram.countBins', xs, { cal, bins: 'auto', ...o });
		const read = (h: Harness, bins: object[], o: object) => h.lib<G>('chartHistogram.readBins', bins, { cal, ...o });
		const sum = (g: G) => g.bins.reduce((a, b) => a + b.count, 0);

		test('positions that are not a number, a Date or a string are not read; bare dates come back bare in UTC', async ({ h }) => {
			expect(await h.lib('chartHistogram.readX', null)).toBeNaN();
			expect(await h.lib('chartHistogram.readX', { x: 1 })).toBeNaN();
			const back = await h.page.evaluate(([a, b]) => {
				const w = (window as any).__h.lib.chartHistogram.writer('2026-03-01', () => ['2026-03-01', '2026-03-02'], { utc: true });
				return [w(a), w(b)];
			}, [U(2026, 2, 2), U(2026, 2, 2, 6)]);
			expect(back).toEqual(['2026-03-02', '2026-03-02T06:00:00.000Z']);
		});

		test('bins without an end: an hour of elapsed time, or one unit when the list holds a single bin', async ({ h }) => {
			const g = await read(h, [{ x0: '2026-01-05T10:00Z', count: 1 }, { x0: '2026-01-05T13:00Z', count: 2 }], { time: true, width: 'hour' });
			expect(g.bins.map((b) => [b.x0, b.x1])).toEqual([[U(2026, 0, 5, 10), U(2026, 0, 5, 11)], [U(2026, 0, 5, 13), U(2026, 0, 5, 14)]]);
			expect((await read(h, [{ x0: 5, count: 1 }], { time: false })).bins).toEqual([{ x0: 5, x1: 6, count: 1 }]);
			expect((await read(h, [{ x0: '2026-01-05', count: 2 }], { time: true })).bins).toEqual([{ x0: U(2026, 0, 5), x1: U(2026, 0, 6), count: 2 }]);
		});

		test('raw times: a width in ms, on the ladder or not; too many bins; a domain of one instant; no values; one value', async ({ h }) => {
			const g = await count(h, [U(2026, 0, 5, 0, 10), U(2026, 0, 5, 2)], { time: true, width: 90 * 60e3 });
			expect(g.bins.map((b) => [b.x0, b.x1 - b.x0, b.count])).toEqual([[U(2026, 0, 5), 54e5, 1], [U(2026, 0, 5, 1, 30), 54e5, 1]]);
			const day = await count(h, [U(2026, 0, 5, 12), U(2026, 0, 7, 1)], { time: true, width: 864e5 });
			expect(day.bins.map((b) => [b.x0, b.count])).toEqual([[U(2026, 0, 5), 1], [U(2026, 0, 6), 0], [U(2026, 0, 7), 1]]);
			// 1,001 ms over a year: far more than 2,000 bins, so the width is not used
			const year = await count(h, [U(2026, 0, 1), U(2026, 11, 31)], { time: true, width: 1001 });
			expect(year.bins.length).toBeGreaterThan(1);
			expect(year.bins.length).toBeLessThan(2000);
			expect(year.bins[0].x1 - year.bins[0].x0).toBeGreaterThan(864e5);
			expect(sum(year)).toBe(2);
			const two = [U(2026, 0, 1), U(2026, 0, 3)];
			expect(await count(h, two, { time: true, width: -5 })).toEqual(await count(h, two, { time: true })); // not a width: the chart's own choice
			expect((await count(h, [], { time: true, domain: [U(2026, 0, 5), U(2026, 0, 5)] })).bins).toEqual([{ x0: U(2026, 0, 5), x1: U(2026, 0, 6), count: 0 }]);
			expect(await count(h, [], { time: true })).toEqual({ bins: [], min: 0, max: 1 });
			expect((await count(h, [U(2026, 0, 5, 12)], { time: true })).bins).toEqual([{ x0: U(2026, 0, 5), x1: U(2026, 0, 6), count: 1 }]);
		});

		test('raw numbers: a value on the last edge is counted; widths that cannot be used fall back to round bins; values outside the domain', async ({ h }) => {
			expect((await count(h, [0, 10], { time: false, width: 5 })).bins).toEqual([{ x0: 0, x1: 5, count: 1 }, { x0: 5, x1: 10, count: 1 }]);
			for (const width of [-2, 0.001]) {
				const g = await count(h, [0, 3, 10], { time: false, width });
				expect(g.bins.length, String(width)).toBeLessThan(20);
				expect(sum(g), String(width)).toBe(3);
			}
			const flat = await count(h, [5], { time: false, width: 1, domain: [5, 5] });
			expect(sum(flat)).toBe(1);
			const g = await count(h, [-5, 3, 50], { time: false, domain: [0, 10] });
			expect([g.min, g.max, sum(g)]).toEqual([0, 10, 1]);
		});
	});
