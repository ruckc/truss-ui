import { test, expect, type Harness } from './fixtures';
import { wanted } from './helpers';

// #351: x-axis labels are thinned to fit (time, category and numeric axes) and recomputed on resize, so they never overlap.
// The harness's `hourly: 48` combo is 48 local hourly timestamps from Dec 2 2026 15:00 (crossing the midnights of Dec 3 and Dec 4).

const LINE = { area: false, stacked: false, zeroBaseline: false, directLabels: false, series: 1, nulls: false, dates: false, title: false, subtitle: false, labels: false };
const BAR = { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 40, title: false, labels: false };
const WIDTHS = [390, 1205, 1440, 1920];
const HOUR = 36e5;
const GAP = 10;

type Box = { l: number; r: number; t: number; b: number; text: string; v: number };
const labels = (h: Harness): Promise<Box[]> =>
	h.stage.locator('svg text.xt').evaluateAll((els) =>
		els.map((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, text: e.textContent ?? '', v: Number(e.getAttribute('data-v')) }; }).sort((a, b) => a.l - b.l)
	);
const boxOf = (h: Harness, sel: string) => h.stage.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right }; });

/** Mounts at a viewport and stage width of `width` and waits for the measured (not estimated) layout. */
async function mountAt(h: Harness, name: string, combo: Record<string, unknown>, width: number, props: Record<string, unknown> = {}, fns?: Record<string, string>) {
	await h.page.setViewportSize({ width, height: 900 });
	await h.mount(name, combo, { width, props, fns });
	await h.page.evaluate(() => document.fonts.ready);
	await h.settle(30);
}

/** No two label boxes intersect (they keep `gap` px apart), none leaves the chart's svg, and there is at least a first label. */
async function noOverlap(h: Harness, svg: string, gap = GAP) {
	const ls = await labels(h);
	expect(ls.length).toBeGreaterThan(0);
	const box = await boxOf(h, svg);
	for (let k = 1; k < ls.length; k++) expect(ls[k].l - ls[k - 1].r, `${ls[k - 1].text} | ${ls[k].text}`).toBeGreaterThanOrEqual(gap - 0.5);
	for (const l of ls) {
		expect(l.l, l.text).toBeGreaterThanOrEqual(box.l - 0.5);
		expect(l.r, l.text).toBeLessThanOrEqual(box.r + 0.5);
	}
	return ls;
}

/** Time ticks on nice local boundaries, all one interval apart, with the default texts: date at midnight, date and time on the first. */
function niceHours(ls: Box[]) {
	const step = ls.length > 1 ? ls[1].v - ls[0].v : 24 * HOUR;
	expect([1, 3, 6, 12, 24].map((n) => n * HOUR)).toContain(step);
	ls.forEach((l, k) => {
		if (k) expect(l.v - ls[k - 1].v).toBe(step);
		const d = new Date(l.v);
		expect(d.getMinutes()).toBe(0);
		expect(d.getHours() % (step / HOUR)).toBe(0);
		if (d.getHours() === 0) expect(l.text).toMatch(/^Dec \d{1,2}$/); // a new day shows the date
		else if (k === 0) expect(l.text).toMatch(/^Dec 2, \d{1,2}:00 [AP]M$/); // the first tick carries its date
		else expect(l.text).toMatch(/^\d{1,2}:00 [AP]M$/);
	});
	return step;
}

if (wanted('LineChart')) {
	test.describe('LineChart · 48 hourly points', () => {
		for (const w of WIDTHS) {
			test(`${w}px: labels on nice hour boundaries, no overlap, inside the chart`, async ({ h }) => {
				await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, w);
				const ls = await noOverlap(h, 'svg[role=group]');
				const step = niceHours(ls);
				expect(new Date(ls[0].v) >= new Date(2026, 11, 2, 15)).toBe(true);
				// the densest interval that fits: the next finer one would not
				if (w >= 1440) expect(step).toBeLessThanOrEqual(6 * HOUR);
				// the day boundaries are labelled with their date
				expect(ls.some((l) => /^Dec [34]$/.test(l.text))).toBe(true);
			});
		}

		test('resizing from 1920 to 390 recomputes the ticks', async ({ h }) => {
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1920);
			const wide = await noOverlap(h, 'svg[role=group]');
			await h.page.setViewportSize({ width: 390, height: 900 });
			await h.stage.evaluate((el: HTMLElement) => (el.style.width = '390px'));
			await expect.poll(async () => (await labels(h)).length).toBeLessThan(wide.length);
			const narrow = await noOverlap(h, 'svg[role=group]');
			expect(niceHours(narrow)).toBeGreaterThan(niceHours(wide));
		});

		test('maxTicks caps the count; minLabelGap widens the spacing', async ({ h }) => {
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1920, { maxTicks: 5 });
			const capped = await noOverlap(h, 'svg[role=group]');
			expect(capped.length).toBeLessThanOrEqual(5);
			niceHours(capped);
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205);
			const base = await labels(h);
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205, { minLabelGap: 120 });
			const sparse = await noOverlap(h, 'svg[role=group]', 120);
			expect(sparse.length).toBeLessThan(base.length);
		});

		test('tickFormat receives the chosen interval, index and first', async ({ h }) => {
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205, {}, {
				tickFormat: `(ev) => (d, c) => { ev('fmt', c.interval.name, c.index, c.first, c.boundary); return c.interval.unit === 'hour' ? 'h' + d.getHours() : 'D' + d.getDate(); }`
			});
			const ls = await noOverlap(h, 'svg[role=group]');
			for (const l of ls) expect(l.text).toMatch(/^h\d+$/);
			const calls = (await h.events('fmt')).map((e) => e.args);
			expect(calls.length).toBeGreaterThan(0);
			expect(['1h', '3h', '6h', '12h']).toContain(calls.at(-1)![0]);
			expect(calls.some((a) => a[1] === 0 && a[2] === true)).toBe(true);
			expect(calls.some((a) => a[3] === true)).toBe(true); // a midnight is a boundary
			// at 390px a 1-day step is reported to the formatter
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 390, { maxTicks: 2 }, { tickFormat: `(ev) => (d, c) => (c.interval.unit === 'hour' ? d.getHours() + ':00' : 'Dec ' + d.getDate())` });
			for (const l of await noOverlap(h, 'svg[role=group]')) expect(l.text).toMatch(/^Dec \d+$/);
		});

		test('ticks forces the ticks; xFormat stays on the tooltip with the full date and time', async ({ h }) => {
			const at = [new Date(2026, 11, 3, 0), new Date(2026, 11, 4, 0)];
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 900, { ticks: at });
			const ls = await labels(h);
			expect(ls.map((l) => l.text)).toEqual(['Dec 3', 'Dec 4']);
			await h.stage.locator('svg[role=group]').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(h.stage.locator('.tip .head')).toHaveText(/^Dec 2, 3:00\sPM$/);
		});

		test('rotateLabels: true draws -45° labels with room below; auto rotates only when it shows more', async ({ h }) => {
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205);
			const flat = await labels(h);
			const gridBottom = async () => h.stage.locator('path.axisline').evaluate((p) => p.getBoundingClientRect().bottom);
			const flatBottom = await gridBottom();
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205, { rotateLabels: true });
			await expect(h.stage.locator('svg text.xt').first()).toHaveAttribute('transform', /rotate\(-45/);
			expect((await labels(h)).length).toBeGreaterThan(flat.length);
			expect(await gridBottom()).toBeLessThan(flatBottom - 10); // the plot gives up bottom room
			const svg = await h.stage.locator('svg[role=group]').evaluate((e) => e.getBoundingClientRect().bottom);
			for (const l of await labels(h)) expect(l.b).toBeLessThanOrEqual(svg + 0.5);
			await mountAt(h, 'LineChart', { ...LINE, hourly: 48 }, 1205, { rotateLabels: 'auto' });
			await expect(h.stage.locator('svg text.xt').first()).toHaveAttribute('transform', /rotate\(-45/);
			// a few labels that fit level stay level under 'auto'
			await mountAt(h, 'LineChart', { ...LINE, hourly: 6 }, 1205, { rotateLabels: 'auto' });
			await expect(h.stage.locator('svg text.xt').first()).not.toHaveAttribute('transform', /rotate/);
			expect(await h.axe()).toEqual([]);
		});

		test('no x values draws no x labels; hourly data over more than two days keeps the time in the tooltip', async ({ h }) => {
			await mountAt(h, 'LineChart', LINE, 900, { x: [], series: [{ name: 'A', values: [] }] });
			await expect(h.stage.locator('svg text.xt')).toHaveCount(0);
			await mountAt(h, 'LineChart', { ...LINE, hourly: 72 }, 900);
			niceHours(await noOverlap(h, 'svg[role=group]'));
			await h.stage.locator('svg[role=group]').focus();
			await h.page.keyboard.press('ArrowRight');
			await expect(h.stage.locator('.tip .head')).toHaveText(/^Dec 2, 3:00\sPM$/);
		});

		test('numeric x: nice 1-2-5 steps that fit; few points label each; log axes thin powers of 10', async ({ h }) => {
			const x = Array.from({ length: 60 }, (_, i) => 1000 + i * 1000);
			const series = [{ name: 'A', values: x.map((_, i) => i % 7) }];
			await mountAt(h, 'LineChart', LINE, 390, { x, series });
			let ls = await noOverlap(h, 'svg[role=group]');
			const step = ls[1].v - ls[0].v;
			expect(String(step / 10 ** Math.floor(Math.log10(step)))).toMatch(/^[125]$/);
			for (const l of ls) expect(l.v % step).toBe(0);
			await mountAt(h, 'LineChart', LINE, 390, { x: [1, 2, 3, 4, 5, 6], series: [{ name: 'A', values: [1, 2, 3, 4, 5, 6] }], xFormat: undefined, tickFormat: undefined });
			expect((await labels(h)).map((l) => l.text)).toEqual(['1', '2', '3', '4', '5', '6']);
			const big = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9];
			await mountAt(h, 'LineChart', LINE, 390, { x: big, series: [{ name: 'A', values: big.map((_, i) => i) }], xScale: 'log', minLabelGap: 60 });
			ls = await noOverlap(h, 'svg[role=group]', 60);
			expect(ls.length).toBeLessThan(big.length);
			expect(ls[0].text).toBe('1,000');
		});
	});
}

if (wanted('BarChart')) {
	test.describe('BarChart · thinned category axis', () => {
		for (const w of WIDTHS) {
			test(`${w}px · 40 categories: every Nth, the first kept, no overlap`, async ({ h }) => {
				await mountAt(h, 'BarChart', BAR, w);
				const ls = await noOverlap(h, 'svg[role=img]');
				expect(ls[0].text).toBe('Cat 1');
				const idx = ls.map((l) => Number(l.text.slice(4)) - 1);
				const every = idx[1] - idx[0];
				// every label after the first sits on the step, except a last category squeezed in at the end
				idx.slice(0, -1).forEach((v) => expect(v % every).toBe(0));
				expect(idx.at(-1)! % every === 0 || idx.at(-1) === 39).toBe(true);
				if (w >= 1440) expect(every).toBeLessThanOrEqual(2);
			});

			test(`${w}px · 48 hourly Date bars: nice hour boundaries, no overlap`, async ({ h }) => {
				await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, w);
				const ls = await noOverlap(h, 'svg[role=img]');
				niceHours(ls);
				expect(ls.some((l) => /^Dec [34]$/.test(l.text))).toBe(true);
			});

			test(`${w}px · 48 hour names as strings ("Wed 15:00"): no overlap`, async ({ h }) => {
				await mountAt(h, 'BarChart', { ...BAR, hourNames: 48 }, w);
				const ls = await noOverlap(h, 'svg[role=img]');
				expect(ls[0].text).toBe('Wed 15:00');
			});
		}

		test('Date bars: the tooltip, table and onselect keep the full date and time of every bar', async ({ h }) => {
			await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, 900, {}, { onselect: `(ev) => (d) => ev('select', d.category, d.x instanceof Date)` });
			const bar = h.stage.locator('path.bar').nth(1);
			await expect(bar).toHaveAttribute('aria-label', /^Dec 2, 4:00\sPM, S1: /);
			await bar.focus();
			await expect(h.stage.locator('.tip .head')).toHaveText(/^Dec 2, 4:00\sPM$/);
			await h.page.keyboard.press('Enter');
			expect((await h.events('select'))[0].args).toEqual([expect.stringMatching(/^Dec 2, 4:00\sPM$/), true]);
		});

		test('resize, maxTicks, minLabelGap, tickFormat and ticks on categories', async ({ h }) => {
			await mountAt(h, 'BarChart', BAR, 1920);
			const wide = await labels(h);
			await h.page.setViewportSize({ width: 390, height: 900 });
			await h.stage.evaluate((el: HTMLElement) => (el.style.width = '390px'));
			await expect.poll(async () => (await labels(h)).length).toBeLessThan(wide.length);
			await noOverlap(h, 'svg[role=img]');

			await mountAt(h, 'BarChart', BAR, 1205, { maxTicks: 6 });
			expect((await noOverlap(h, 'svg[role=img]')).length).toBeLessThanOrEqual(7); // six, and the last category when it fits
			await mountAt(h, 'BarChart', BAR, 1205, { minLabelGap: 90 });
			await noOverlap(h, 'svg[role=img]', 90);

			await mountAt(h, 'BarChart', BAR, 1205, {}, { tickFormat: `(ev) => (c, x) => { ev('fmt', x.interval); return c.replace('Cat ', '#'); }` });
			const ls = await noOverlap(h, 'svg[role=img]');
			expect(ls[0].text).toBe('#1');
			expect((await h.events('fmt'))[0].args[0]).toEqual({ kind: 'category', every: expect.any(Number) });

			await mountAt(h, 'BarChart', BAR, 1205, { ticks: ['Cat 5', 'Cat 20', 'nope'] });
			expect((await labels(h)).map((l) => l.text)).toEqual(['Cat 5', 'Cat 20']);
			await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, 1205, { ticks: [new Date(2026, 11, 3)], tickFormat: undefined });
			expect((await labels(h)).map((l) => l.text)).toEqual(['Dec 3']);
			await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, 1205, {}, { tickFormat: `(ev) => (d, x) => x.interval.name + '@' + d.getHours()` });
			for (const l of await labels(h)) expect(l.text).toMatch(/^\d+h@\d+$/);
		});

		test('rotateLabels on categories; horizontal bars keep every name; axe clean', async ({ h }) => {
			await mountAt(h, 'BarChart', BAR, 390, { rotateLabels: true });
			await expect(h.stage.locator('svg text.xt').first()).toHaveAttribute('transform', /rotate\(-45/);
			expect(await h.axe()).toEqual([]);
			await mountAt(h, 'BarChart', { ...BAR, cats: 12, horizontal: true }, 390);
			await expect(h.stage.locator('svg text.cat')).toHaveCount(12);
			await expect(h.stage.locator('svg text.xt')).toHaveCount(0);
			await mountAt(h, 'BarChart', { ...BAR, hourly: 48, horizontal: true }, 900);
			await expect(h.stage.locator('svg text.cat').first()).toHaveText(/^Dec 2, 3:00\sPM/);
			await mountAt(h, 'BarChart', { ...BAR, hourly: 48 }, 1205);
			expect(await h.axe()).toEqual([]);
		});
	});
}

if (wanted('Histogram')) {
	test.describe('Histogram · thinned bin edges', () => {
		for (const w of [390, 1205]) {
			test(`${w}px · 30 bins: no overlap`, async ({ h }) => {
				await mountAt(h, 'Histogram', { bins: 30, domain: false, data: 'many', title: false, range: false, labels: false }, w, {}, { xFormat: `() => (n) => n.toFixed(1) + ' ms'` });
				const ls = await noOverlap(h, 'svg[role=group]');
				expect(ls[0].text).toMatch(/ ms$/);
			});
		}
		test('tickFormat, maxTicks, ticks and rotateLabels', async ({ h }) => {
			const c = { bins: 30, domain: true, data: 'many', title: false, range: false, labels: false };
			await mountAt(h, 'Histogram', c, 900, { maxTicks: 4 }, { tickFormat: `(ev) => (n, x) => { ev('fmt', x.interval.kind); return '<' + n + '>'; }` });
			const ls = await noOverlap(h, 'svg[role=group]');
			expect(ls.length).toBeLessThanOrEqual(5);
			expect(ls[0].text).toBe('<0>');
			expect((await h.events('fmt'))[0].args).toEqual(['category']);
			await mountAt(h, 'Histogram', c, 900, { ticks: [0, 50, 100] });
			expect((await labels(h)).map((l) => l.text)).toEqual(['0', '50', '100']);
			await mountAt(h, 'Histogram', c, 390, { rotateLabels: true });
			await expect(h.stage.locator('svg text.xt').first()).toHaveAttribute('transform', /rotate\(-45/);
			expect(await h.axe()).toEqual([]);
		});
	});
}

if (wanted('ScatterChart')) {
	test.describe('ScatterChart · numeric x', () => {
		const SC = { points: 40, groups: 0, size: false, labels: false, axisLabels: false, title: false, translated: false };
		test('wide labels at 390px: the step grows, no overlap', async ({ h }) => {
			await mountAt(h, 'ScatterChart', SC, 390, {}, { xFormat: `() => (n) => n.toFixed(2) + ' seconds'` });
			const ls = await noOverlap(h, 'svg[role=group]');
			expect(ls.length).toBeGreaterThan(1);
			const step = ls[1].v - ls[0].v;
			expect(step).toBeGreaterThan(20); // the default step (20 for 0–100) does not fit these labels
		});
		test('tickFormat, ticks, maxTicks, rotateLabels and the log axis', async ({ h }) => {
			await mountAt(h, 'ScatterChart', { ...SC, axisLabels: true }, 900, { maxTicks: 3 }, { tickFormat: `(ev) => (n, x) => { ev('fmt', x.interval); return 'x' + n; }` });
			const ls = await noOverlap(h, 'svg[role=group]');
			expect(ls.length).toBeLessThanOrEqual(3);
			expect((await h.events('fmt'))[0].args[0]).toEqual({ kind: 'number', step: expect.any(Number) });
			await mountAt(h, 'ScatterChart', SC, 900, { ticks: [10, 90] });
			expect((await labels(h)).map((l) => l.text)).toEqual(['10', '90']);
			await mountAt(h, 'ScatterChart', SC, 390, { rotateLabels: true, xScale: 'log' });
			await expect(h.stage.locator('svg text.xt').first()).toHaveAttribute('transform', /rotate\(-45/);
			expect(await h.axe()).toEqual([]);
		});
	});
}

test.describe('axis-ticks (pure)', () => {
	const lib = <T>(fn: string, ...a: unknown[]) => (h: Harness) => h.lib<T>(`axisTicks.${fn}`, ...a);
	test('the time ladder and local boundaries', async ({ h }) => {
		const names = await h.page.evaluate(() => (window as any).__h.lib.axisTicks.TIME_LADDER.slice(0, 18).map((i: { name: string }) => i.name));
		expect(names).toEqual(['1s', '5s', '15s', '30s', '1m', '5m', '15m', '30m', '1h', '3h', '6h', '12h', '1d', '2d', '7d', '1mo', '3mo', '1y']);
		const r = await h.page.evaluate(() => {
			const { TIME_LADDER: L, floorTime, nextTime, timeTicks } = (window as any).__h.lib.axisTicks;
			const by = (n: string) => L.find((i: { name: string }) => i.name === n);
			const t = +new Date(2026, 11, 4, 14, 37, 23, 500);
			const iso = (v: number) => { const d = new Date(v); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()} ${d.getHours()}:${d.getMinutes()}:${d.getSeconds()}`; };
			return {
				floors: ['15s', '5m', '3h', '1d', '2d', '7d', '1mo', '3mo', '1y', '10y'].map((n) => iso(floorTime(t, by(n)))),
				nexts: ['30s', '15m', '6h', '1d', '7d', '3mo', '2y'].map((n) => iso(nextTime(floorTime(t, by(n)), by(n)))),
				// a 2-day step restarts each month: Dec 31 is followed by Jan 1
				dec31: iso(nextTime(+new Date(2026, 11, 31), by('2d'))),
				sixHours: timeTicks(+new Date(2026, 11, 2, 15), +new Date(2026, 11, 4, 14), by('6h')).map(iso),
				tooMany: timeTicks(0, 1e12, by('1s'), 100),
				empty: timeTicks(+new Date(2026, 11, 4, 1), +new Date(2026, 11, 4, 2), by('1d'))
			};
		});
		expect(r.floors).toEqual(['2026-12-4 14:37:15', '2026-12-4 14:35:0', '2026-12-4 12:0:0', '2026-12-4 0:0:0', '2026-12-3 0:0:0', '2026-11-30 0:0:0', '2026-12-1 0:0:0', '2026-10-1 0:0:0', '2026-1-1 0:0:0', '2020-1-1 0:0:0']);
		expect(r.nexts).toEqual(['2026-12-4 14:37:30', '2026-12-4 14:45:0', '2026-12-4 18:0:0', '2026-12-5 0:0:0', '2026-12-7 0:0:0', '2027-1-1 0:0:0', '2028-1-1 0:0:0']);
		expect(r.dec31).toBe('2027-1-1 0:0:0');
		expect(r.sixHours).toEqual(['2026-12-2 18:0:0', '2026-12-3 0:0:0', '2026-12-3 6:0:0', '2026-12-3 12:0:0', '2026-12-3 18:0:0', '2026-12-4 0:0:0', '2026-12-4 6:0:0', '2026-12-4 12:0:0']);
		expect(r.tooMany).toBeNull();
		expect(r.empty).toEqual([]);
	});

	test('timeAxis picks the smallest interval whose measured labels fit', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { timeAxis, ESTIMATE } = (window as any).__h.lib.axisTicks;
			const lo = +new Date(2026, 11, 2, 15), hi = +new Date(2026, 11, 4, 14);
			const at = (w: number, extra = {}) => {
				const pos = (t: number) => 40 + ((t - lo) / (hi - lo)) * (w - 50);
				const a = timeAxis(lo, hi, { pos, measure: ESTIMATE, lo: 0, hi: w, gap: 10, ...extra });
				return { name: a.interval?.name, texts: a.ticks.map((t: { text: string }) => t.text), xs: a.ticks.map((t: { x: number; width: number }) => [t.x - t.width / 2, t.x + t.width / 2]), rotated: a.rotated, extent: a.extent };
			};
			const tiny = timeAxis(lo + 1, lo + 100, { pos: () => 10, measure: ESTIMATE, lo: 0, hi: 100, gap: 10 });
			const none = timeAxis(Infinity, -Infinity, { pos: () => 0, measure: ESTIMATE, lo: 0, hi: 100, gap: 10 });
			const months = timeAxis(+new Date(2026, 0, 15), +new Date(2028, 5, 1), { pos: (t: number) => (t - +new Date(2026, 0, 15)) / 4e7, measure: ESTIMATE, lo: 0, hi: 2000, gap: 10 });
			const years = timeAxis(+new Date(1900, 0, 1), +new Date(2026, 0, 1), { pos: (t: number) => (t - +new Date(1900, 0, 1)) / 4e9, measure: ESTIMATE, lo: 0, hi: 1000, gap: 10 });
			const days = timeAxis(+new Date(2026, 11, 1), +new Date(2026, 11, 20), { pos: (t: number) => 40 + (t - +new Date(2026, 11, 1)) / 2e6, measure: ESTIMATE, lo: 0, hi: 900, gap: 10, locale: 'de-DE' });
			const secs = timeAxis(+new Date(2026, 11, 4, 14, 0, 0), +new Date(2026, 11, 4, 14, 0, 40), { pos: (t: number) => 80 + (t - +new Date(2026, 11, 4, 14)) / 40, measure: ESTIMATE, lo: 0, hi: 1100, gap: 10 });
			const forced = timeAxis(lo, hi, { pos: () => 50, measure: ESTIMATE, lo: 0, hi: 100, gap: 10, ticks: [+new Date(2026, 11, 3)] });
			const forced2 = timeAxis(lo, hi, { pos: () => 50, measure: ESTIMATE, lo: 0, hi: 100, gap: 10, ticks: [+new Date(2026, 11, 4), +new Date(2026, 11, 3)] });
			const t = (a: { ticks: { text: string }[] }) => a.ticks.map((x) => x.text);
			// 2,500 years squeezed onto one spot: no interval fits, the sparsest is thinned to its first label
			const squeezed = timeAxis(-60e12, 20e12, { pos: () => 50, measure: ESTIMATE, lo: 0, hi: 1000, gap: 10 });
			const point = timeAxis(lo, lo, { pos: () => 50, measure: ESTIMATE, lo: 0, hi: 100, gap: 10, ticks: [lo] });
			return {
				w390: at(390), w1920: at(1920), capped: at(1920, { maxTicks: 3 }), rot: at(600, { rotate: true }), auto: at(600, { rotate: 'auto' }),
				tiny: [tiny.interval.name, t(tiny)], none: t(none), months: [months.interval.name, t(months)], years: [years.interval.name, t(years).slice(0, 2)],
				days: [days.interval.name, t(days).slice(0, 2)], secs: [secs.interval.name, t(secs).slice(0, 2)],
				forced: [forced.interval.name, t(forced)], forced2: [forced2.interval.name, t(forced2)],
				squeezed: [squeezed.interval.name, squeezed.ticks.length], point: point.interval.name
			};
		});
		expect(r.w390.name).toBe('12h');
		expect(r.w1920.name).toBe('3h');
		expect(r.w1920.texts.slice(0, 4)).toEqual(['Dec 2, 3:00 PM', '6:00 PM', '9:00 PM', 'Dec 3']);
		for (const a of [r.w390, r.w1920]) for (let k = 1; k < a.xs.length; k++) expect(a.xs[k][0] - a.xs[k - 1][1]).toBeGreaterThanOrEqual(10);
		expect(r.capped.texts.length).toBeLessThanOrEqual(3);
		expect(r.rot.rotated).toBe(true);
		expect(r.rot.extent).toBeGreaterThan(30);
		expect(r.auto.rotated).toBe(true);
		expect(r.tiny).toEqual(['1s', ['Dec 2, 3:00:00 PM']]);
		expect(r.none).toEqual([]);
		expect(r.months[0]).toBe('1mo');
		expect(r.months[1].slice(0, 3)).toEqual(['Feb 2026', 'Mar', 'Apr']);
		expect(r.months[1]).toContain('Jan 2027');
		expect(r.years[0]).toMatch(/^\d+y$/);
		expect(r.years[1][0]).toMatch(/^\d{4}$/);
		expect(r.days).toEqual(['2d', ['1. Dez.', '3. Dez.']]); // 43px a day is too tight for "10. Dez."
		expect(r.secs[0]).toBe('5s');
		expect(r.secs[1]).toEqual(['Dec 4, 2:00:00 PM', '2:00:05 PM'].map((s) => s));
		expect(r.forced).toEqual(['2d', ['Dec 3']]); // one forced tick: the interval nearest the span (47 hours)
		expect(r.forced2).toEqual(['1d', ['Dec 3', 'Dec 4']]);
		expect(r.squeezed).toEqual(['1000y', 1]);
		expect(r.point).toBe('1d'); // one forced tick on a zero span
	});

	test('everyAxis, numberAxis, thinning and the helpers', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const A = (window as any).__h.lib.axisTicks;
			const M = A.ESTIMATE;
			const idx = Array.from({ length: 40 }, (_, i) => i);
			const cat = (w: number, extra = {}) => A.everyAxis(idx, { pos: (i: number) => 40 + i * ((w - 50) / 40), measure: M, lo: 0, hi: w, gap: 10, format: (i: number) => `Cat ${i + 1}`, ...extra });
			const texts = (a: { ticks: { text: string }[] }) => a.ticks.map((t) => t.text);
			// candidates that never fit: the sparsest one is thinned greedily
			const crowd = A.everyAxis([0, 1, 2], { pos: () => 50, measure: M, lo: 0, hi: 100, gap: 10, format: (i: number) => `label ${i}` });
			const num = A.numberAxis(0, 1e6, { pos: (v: number) => v / 2500, measure: M, lo: 0, hi: 400, gap: 10, format: (v: number) => v.toLocaleString('en-US'), startStep: 1e5 });
			const numBad = A.numberAxis(0, 5, { pos: (v: number) => v * 10, measure: M, lo: 0, hi: 60, gap: 10, format: String, startStep: NaN });
			const numFixed = A.numberAxis(0, 5, { pos: (v: number) => v * 10, measure: M, lo: 0, hi: 60, gap: 10, format: String, startStep: 1, ticks: [3, 1] });
			const numOne = A.numberAxis(0, 5, { pos: (v: number) => v * 10, measure: M, lo: 0, hi: 60, gap: 10, format: String, startStep: 1, ticks: [2] });
			// nothing fits up to a step past the span (which has no tick): the last candidate with ticks is thinned
			const numThin = A.numberAxis(1, 4, { pos: (v: number) => v * 10, measure: M, lo: 0, hi: 60, gap: 10, format: () => 'a very long label', startStep: 1 });
			const numHuge = A.numberAxis(0, 1e6, { pos: (v: number) => v / 2500, measure: M, lo: 0, hi: 400, gap: 10, format: String, startStep: 1 });
			const empty = A.everyAxis([], { pos: () => 0, measure: M, lo: 0, hi: 100, gap: 10, format: String });
			const wide = A.place([0], { kind: 'category', every: 1 }, { pos: () => 5, measure: M, lo: 0, hi: 10, gap: 10, format: () => 'a very wide label' });
			const rotPlace = A.place([0], { kind: 'category', every: 1 }, { pos: () => 0, measure: M, lo: 0, hi: 300, gap: 10, format: () => 'label' }, true);
			return {
				c390: [cat(390).interval, texts(cat(390))], c1920: cat(1920).interval, max: texts(cat(1920, { maxTicks: 4 })).length,
				crowd: texts(crowd), num: [num.interval, texts(num)], numBad: numBad.interval, numFixed: [numFixed.interval, texts(numFixed)], numOne: numOne.interval,
				empty: empty.ticks.length, numThin: [numThin.interval, numThin.ticks.length], numHuge: numHuge.ticks.length, wide: wide[0].x, rotX: rotPlace[0].x,
				est: A.estimateText('abcd', 10), nice: [1, 2, 5, 10, 0.2].map(A.nextNiceStep), nt: A.numberTicks(0.1, 0.5, 0.1),
				pw: [-1, 0, 5, 10, 20].map(A.piecewise([0, 10], [100, 200])), pw1: A.piecewise([3], [7])(9),
				nearest: [36e5, 2.5 * 36e5, 864e5 * 400].map((ms: number) => A.nearestInterval(ms).name),
				boundary: A.timeBoundary(+new Date(2026, 11, 4), undefined, A.TIME_LADDER[8]),
				fits: A.fits([{ x: 0, width: 10 }, { x: 30, width: 10 }], 10, true, 14),
				thin: A.thin([{ x: 0, width: 10 }, { x: 5, width: 10 }, { x: 30, width: 10 }], 10).map((t: { x: number }) => t.x),
				full: [A.formatDateFull(+new Date(2026, 11, 4, 14), 864e5 / 2, true), A.formatDateFull(+new Date(2026, 11, 4), 864e5 * 400, false)],
				tod: [A.hasTimeOfDay([+new Date(2026, 11, 4)]), A.hasTimeOfDay([+new Date(2026, 11, 4, 0, 0, 1)])]
			};
		});
		expect(r.c390[0]).toEqual({ kind: 'category', every: expect.any(Number) });
		expect(r.c390[1][0]).toBe('Cat 1');
		expect(r.c1920.every).toBeLessThan(r.c390[0].every);
		expect(r.max).toBeLessThanOrEqual(5);
		expect(r.crowd).toEqual(['label 0']);
		expect(r.num[0].step).toBe(5e5); // 200,000 apart, "800,000" and "1,000,000" (shifted in from the edge) collide
		expect(r.num[1]).toEqual(['0', '500,000', '1,000,000']);
		expect(r.numBad.step).toBeGreaterThanOrEqual(1);
		expect(r.numFixed).toEqual([{ kind: 'number', step: 2 }, ['1', '3']]);
		expect(r.numOne).toEqual({ kind: 'number', step: 0 });
		expect(r.empty).toBe(0);
		expect(r.numThin).toEqual([{ kind: 'number', step: 2 }, 1]);
		expect(r.numHuge).toBeGreaterThan(1);
		expect(r.wide).toBe(5); // wider than the box: centred
		expect(r.rotX).toBeGreaterThan(0); // rotated: shifted right so it does not cross the left edge
		expect(r.est).toBe(25);
		expect(r.nice).toEqual([2, 5, 10, 20, 0.5]);
		expect(r.nt).toEqual([0.1, 0.2, 0.3, 0.4, 0.5]);
		expect(r.pw).toEqual([100, 100, 150, 200, 200]);
		expect(r.pw1).toBe(7);
		expect(r.nearest).toEqual(['1h', '3h', '1y']);
		expect(r.boundary).toBe(false);
		expect(r.fits).toBe(true);
		expect(r.thin).toEqual([0, 30]);
		expect(r.full).toEqual([expect.stringMatching(/^2:00\sPM$/), 'Dec 2026']);
		expect(r.tod).toEqual([false, true]);
	});
});
