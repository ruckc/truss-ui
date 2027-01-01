import { test, expect, type Harness } from './fixtures';
import { mountApp, client, changes, doc, type Pt } from './network-helpers';

/**
 * #447 P2: the time axis of @ruckc/truss-network. The mapping (packages/network/src/lib/time.ts) is tested in the page against the real
 * module; placement, hit testing and layout through a Scene; the ruler, its exports, its screen-reader equivalent and time editing through
 * the NetworkApp harness (a chart wired like an app: every batch applied with applyOps).
 */

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 2, 1);
const call = (h: Harness, m: string, ...a: unknown[]) => h.page.evaluate(([mm, aa]) => (window as any).__h.call(mm, ...(aa as unknown[])), [m, a] as const);

test.describe('the mapping', () => {
	test('proportional: origin and scale default to the chart (its span fits 2,000 units), or are the axis values; x and t round-trip', async ({ h }) => {
		const r = await h.page.evaluate(([t0, day]) => {
			const { timeScale } = (window as any).__h.lib.networkTime;
			const d = timeScale({ mode: 'proportional' }, [t0 + 10 * day, t0, t0 + 4 * day, t0]);
			const set = timeScale({ mode: 'proportional', origin: t0 - day, scale: 0.001 }, [t0]);
			const bad = timeScale({ mode: 'proportional', origin: NaN, scale: -1 }, [t0, t0 + day]);
			const one = timeScale({ mode: 'proportional' }, [t0]);
			const none = timeScale({ mode: 'proportional' }, []);
			const xs = [-5e12, -1, 0, 1, 1234.5, 2000, 3e9].map((x) => +(d.x(d.t(x)) - x).toFixed(6));
			return {
				d: [d.origin === t0, d.scale * 10 * day, d.x(t0), d.x(t0 + 10 * day), d.x(t0 + 5 * day), d.t(1000) - t0, d.min === t0, d.max === t0 + 10 * day],
				set: [set.origin === t0 - day, set.scale, set.x(t0)],
				bad: [bad.origin === t0, bad.scale * day],
				one: [one.origin === t0, one.scale * day, one.x(t0 + day)],
				none: [none.origin, none.scale * day, Number.isNaN(none.min), Number.isNaN(none.max)],
				xs
			};
		}, [T0, DAY]);
		expect(r.d).toEqual([true, 2000, 0, 2000, 1000, 5 * DAY, true, true]);
		expect(r.set).toEqual([true, 0.001, DAY * 0.001]);
		expect(r.bad).toEqual([true, 2000]);
		expect(r.one).toEqual([true, 2000, 2000]);
		expect(r.none).toEqual([0, 2000, true, true]);
		expect(r.xs.every((v: number) => v === 0)).toBe(true);
	});

	test('ordered: distinct times (duplicates once) are scale apart in order, interpolated between and extrapolated beyond; the inverse round-trips', async ({ h }) => {
		const r = await h.page.evaluate(([t0, day]) => {
			const { timeScale, breakX } = (window as any).__h.lib.networkTime;
			const times = [t0 + 3 * day, t0, t0 + day, t0 + day, t0 + 2 * day, t0 + 30 * day];
			const s = timeScale({ mode: 'ordered' }, times);
			const k = timeScale({ mode: 'ordered', scale: 50, origin: t0 + day }, times);
			const one = timeScale({ mode: 'ordered' }, [t0]);
			const none = timeScale({ mode: 'ordered', origin: 5 }, []);
			const round = [-500, -1, 0, 60, 119.5, 240, 480, 481, 900].map((x) => +(s.x(s.t(x)) - x).toFixed(6));
			return {
				times: [...s.times].map((t) => (t - t0) / day),
				xs: [s.x(t0), s.x(t0 + day), s.x(t0 + 1.5 * day), s.x(t0 + 3 * day), s.x(t0 + 30 * day), s.x(t0 - day), s.x(t0 + 31 * day)],
				gap: s.gap / day,
				// the gap from day 3 to day 30 is over three times the median one: a break half way between them
				breaks: [s.breaks, breakX(s, s.breaks[0])],
				k: [k.x(t0 + day), k.x(t0), k.x(t0 + 2 * day), k.scale],
				one: [one.x(t0), one.x(t0 + day), one.t(120) - t0],
				none: [none.x(5 + day), none.t(120)],
				round,
				mid: s.t(60) - t0
			};
		}, [T0, DAY]);
		expect(r.times).toEqual([0, 1, 2, 3, 30]);
		expect(r.xs).toEqual([0, 120, 180, 360, 480, -120, 600]);
		expect(r.gap).toBe(1);
		expect(r.breaks).toEqual([[3], 420]);
		expect(r.k).toEqual([0, -50, 50, 50]);
		expect(r.one).toEqual([0, 120, DAY]);
		expect(r.none).toEqual([120, 5 + DAY]);
		expect(r.round.every((v: number) => v === 0)).toBe(true);
		expect(r.mid).toBe(DAY / 2);
	});

	test('unusable times are skipped and reported by item; centuries map and round-trip; sameScale compares placements', async ({ h }) => {
		const r = await h.page.evaluate(([t0, day]) => {
			const { chartTimes, timeScale, sameScale, validTime } = (window as any).__h.lib.networkTime;
			const entities = [
				null,
				{ id: 'e1', kind: 'event', start: t0, end: t0 + day },
				{ id: 'e2', kind: 'event', start: NaN },
				{ id: 'e3', kind: 'event' },
				{ id: 'e4', kind: 'event', start: t0, end: Infinity },
				{ id: 'tl', kind: 'themeline', start: t0 - day, end: '2026' },
				{ id: 'b', kind: 'box' }
			];
			const links = [undefined, { id: 'l1', from: { id: 'tl', t: t0 + 2 * day }, to: 'e1' }, { id: 'l2', from: 'e1', to: { id: 'tl', t: 9e15 } }, { id: 'l3', from: { id: 'tl', x: 4 }, to: 'e1' }];
			const p = chartTimes(entities, links, 'proportional');
			const o = chartTimes(entities, links, 'ordered');
			const s = timeScale({ mode: 'proportional' }, [NaN, Infinity, t0, -Infinity, t0 + day]);
			const c0 = Date.UTC(1200, 0, 1);
			const c1 = Date.UTC(2026, 0, 1);
			const cent = timeScale({ mode: 'proportional' }, [c0, c1]);
			const ord = timeScale({ mode: 'ordered' }, [c0, c1, Date.UTC(1600, 5, 1)]);
			const a = timeScale({ mode: 'ordered' }, [1, 2, 3]);
			return {
				p: [p.times.map((t: number) => (t - t0) / day).sort(), p.bad],
				o: [o.times.map((t: number) => (t - t0) / day).sort(), o.bad],
				s: [s.origin === t0, s.scale * day],
				cent: [cent.x(c0), Math.round(cent.x(c1)), cent.t(cent.x(Date.UTC(1500, 6, 4))) - Date.UTC(1500, 6, 4), Math.round(cent.x(Date.UTC(1613, 0, 1)))],
				ord: [ord.x(Date.UTC(1600, 5, 1)), Math.abs(ord.t(120) - Date.UTC(1600, 5, 1)) < 1],
				same: [sameScale(a, timeScale({ mode: 'ordered' }, [3, 2, 1, 1])), sameScale(a, timeScale({ mode: 'ordered' }, [1, 2, 4])), sameScale(a, timeScale({ mode: 'ordered' }, [1, 2])), sameScale(a, timeScale({ mode: 'proportional' }, [1, 2, 3])), sameScale(null, null), sameScale(a, null)],
				valid: [validTime(0), validTime(8.64e15), validTime(8.7e15), validTime('1'), validTime(NaN)]
			};
		}, [T0, DAY]);
		// an event without a start is simply untimed (it keeps its x): not reported
		expect(r.p).toEqual([[-1, 0, 0, 1, 2], ['e2', 'e4', 'tl', 'l2']]);
		expect(r.o).toEqual([[-1, 0, 0, 2], ['e2', 'e4', 'tl', 'l2']]);
		expect(r.s).toEqual([true, 2000]);
		expect(r.cent[0]).toBe(0);
		expect(r.cent[1]).toBe(2000);
		expect(Math.abs(r.cent[2])).toBeLessThan(1);
		expect(r.cent[3]).toBe(1000);
		expect(r.ord).toEqual([120, true]);
		expect(r.same).toEqual([true, false, false, false, true, false]);
		expect(r.valid).toEqual([true, true, false, false, false]);
	});
});

test.describe('time zones and ticks', () => {
	test('calendar boundaries are computed through the zone: local midnights across the March DST change in New York, no 02:00 that day', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { Zone, STEPS, boundaries, floorTime, shiftTime, snapTime, tickLabel, addWall, naive, wallOf } = (window as any).__h.lib.networkTime;
			const ny = new Zone('America/New_York');
			const step = (unit: string, n = 1) => STEPS.find((s: any) => s.unit === unit && s.n === n);
			const iso = (t: number) => new Date(t).toISOString();
			const days = boundaries(Date.UTC(2026, 2, 7, 12), Date.UTC(2026, 2, 10, 3), step('day'), ny);
			const hours = boundaries(Date.UTC(2026, 2, 8, 5), Date.UTC(2026, 2, 8, 8, 30), step('hour'), ny);
			const months = boundaries(Date.UTC(2026, 0, 15), Date.UTC(2026, 3, 2), step('month'), ny);
			const weeks = boundaries(Date.UTC(2026, 2, 4), Date.UTC(2026, 2, 20), step('week'), ny);
			const years = boundaries(Date.UTC(1990, 5, 1), Date.UTC(2031, 0, 1), step('year', 10), ny);
			const secs = boundaries(Date.UTC(2026, 0, 1, 0, 0, 7), Date.UTC(2026, 0, 1, 0, 0, 40), step('second', 15), ny);
			const ms = boundaries(1005, 1031, step('ms', 10), ny);
			const utc = new Zone('UTC');
			const bad = new Zone('Not/AZone');
			return {
				days: days.map(iso),
				gaps: days.slice(1).map((t: number, i: number) => (t - days[i]) / 3_600_000),
				hours: hours.map((t: number) => tickLabel(t, step('hour'), ny)),
				months: months.map((t: number) => tickLabel(t, step('month'), ny)),
				weeks: weeks.map((t: number) => new Date(t).getUTCDay()),
				years: years.map((t: number) => tickLabel(t, step('year', 10), ny)),
				secs: secs.map((t: number) => tickLabel(t, step('second', 15), utc)),
				ms: [ms, tickLabel(1010, step('ms', 10), utc)],
				floor: [iso(floorTime(Date.UTC(2026, 2, 8, 7, 30), step('hour', 3), ny)), iso(floorTime(Date.UTC(2026, 4, 17, 15), step('month', 3), ny)), iso(floorTime(Date.UTC(2026, 4, 17, 15, 7, 31), step('minute', 5), utc))],
				// a month later is the same wall-clock time next month, across the change: 09:00 EST, then 09:00 EDT
				shift: [iso(shiftTime(Date.UTC(2026, 1, 10, 14), step('month'), 1, ny)), iso(shiftTime(Date.UTC(2026, 1, 10, 14), step('day'), 30, ny)), shiftTime(1000, step('second', 5), -2, ny), shiftTime(0, step('minute', 15), 1, ny), shiftTime(0, step('ms', 100), 3, ny)],
				snap: [iso(snapTime(Date.UTC(2026, 2, 8, 16, 59), step('day'), ny)), iso(snapTime(Date.UTC(2026, 2, 8, 0), step('day'), ny)), snapTime(1049, step('ms', 100), ny)],
				labels: [tickLabel(Date.UTC(2026, 2, 8, 6), step('hour'), ny), tickLabel(Date.UTC(2026, 0, 1, 5), step('day'), ny), tickLabel(Date.UTC(2026, 0, 5, 5), step('day'), ny), tickLabel(Date.UTC(2026, 0, 1, 5), step('month'), ny), tickLabel(naive(-43, 3, 15), step('year'), utc)],
				wall: [wallOf(naive(44, 3, 15, 1, 2, 3, 4)), wallOf(addWall(naive(2026, 1, 31), step('month'), 1)), wallOf(addWall(naive(2024, 2, 29), step('year'), 1)), wallOf(ny.wall(naive(-100, 6, 1)))],
				zones: [utc.name, bad.name, ny.name, ny.instant(naive(2026, 7, 4, 12)) === Date.UTC(2026, 6, 4, 16)]
			};
		});
		expect(r.days).toEqual(['2026-03-07T05:00:00.000Z', '2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z', '2026-03-10T04:00:00.000Z']);
		expect(r.gaps).toEqual([24, 23, 24]);
		expect(r.hours).toEqual(['Mar 8', '01:00', '03:00', '04:00', '05:00']);
		expect(r.months).toEqual(['2026', 'Feb', 'Mar', 'Apr', 'May']);
		expect(r.weeks.slice(0, 3)).toEqual([1, 1, 1]);
		expect(r.years).toEqual(['1990', '2000', '2010', '2020', '2030', '2040']);
		expect(r.secs).toEqual(['00:00:00', '00:00:15', '00:00:30', '00:00:45']);
		expect(r.ms[0]).toEqual([1000, 1010, 1020, 1030, 1040]);
		expect(r.ms[1]).toBe('00:00:01.010');
		expect(r.floor).toEqual(['2026-03-08T07:00:00.000Z', '2026-04-01T04:00:00.000Z', '2026-05-17T15:05:00.000Z']);
		expect(r.shift).toEqual(['2026-03-10T13:00:00.000Z', '2026-03-12T13:00:00.000Z', -9000, 900_000, 300]);
		expect(r.snap).toEqual(['2026-03-09T04:00:00.000Z', '2026-03-08T05:00:00.000Z', 1000]);
		expect(r.labels[0]).toBe('01:00');
		expect(r.labels[1]).toBe('Jan 1, 2026');
		expect(r.labels[2]).toBe('Jan 5');
		expect(r.labels[3]).toBe('2026');
		expect(r.labels[4]).toMatch(/44.*BC/);
		expect(r.wall).toEqual([[44, 3, 15, 1, 2, 3, 4], [2026, 2, 28, 0, 0, 0, 0], [2025, 2, 28, 0, 0, 0, 0], [-100, 5, 31, 19, 3, 58, 0]]);
		expect(r.zones).toEqual(['UTC', undefined, 'America/New_York', true]);
	});

	test('the ruler: granularity follows the zoom, labels never overlap, work is bounded by what is visible; ordered ticks thin out, with break markers', async ({ h }) => {
		const r = await h.page.evaluate(([t0, day]) => {
			const { timeScale, ruler, Zone, rangeText, nearestTime, orderedFormat } = (window as any).__h.lib.networkTime;
			const ctx = document.createElement('canvas').getContext('2d')!;
			ctx.font = '11px sans-serif';
			const measure = (t: string) => ctx.measureText(t).width;
			const utc = new Zone('UTC');
			// a year in 2,000 units
			const s = timeScale({ mode: 'proportional' }, [t0, t0 + 365 * day]);
			const at = (zoom: number) => ruler(s, utc, { x: 0, zoom, width: 1000 }, measure);
			const zooms = [0.02, 0.1, 0.5, 2, 12, 16, 128, 2048, 65536, 4e6, 4e8];
			const runs = zooms.map((z) => at(z));
			const overlap = runs.map((run: any) => run.ticks.some((t: any, i: number) => i > 0 && t.x + 4 < run.ticks[i - 1].x + 4 + run.ticks[i - 1].width));
			const inView = runs.map((run: any) => run.ticks.filter((t: any) => !(t.x >= -1 && t.x <= 1001)).map((t: any) => [t.x, t.label]));
			const counts = runs.map((run: any) => run.ticks.length);
			// centuries: 800 years in 2,000 units
			const c = timeScale({ mode: 'proportional' }, [Date.UTC(1200, 0, 1), Date.UTC(2000, 0, 1)]);
			const cr = ruler(c, utc, { x: -100, zoom: 1, width: 2200 }, measure);
			// ordered: a time a day for 40 days, then a gap of a year before the last
			const times = [...Array.from({ length: 40 }, (_, i) => t0 + i * day), t0 + 400 * day];
			const o = timeScale({ mode: 'ordered' }, times);
			const near = ruler(o, utc, { x: -60, zoom: 1, width: 5200 }, measure);
			const far = ruler(o, utc, { x: -60, zoom: 0.25, width: 1300 }, measure);
			const empty = ruler(timeScale({ mode: 'ordered' }, []), utc, { x: 0, zoom: 1, width: 500 }, measure);
			const timed = orderedFormat(Float64Array.from([t0, t0 + 3_600_000]), utc);
			const secs = orderedFormat(Float64Array.from([t0 + 1500]), utc);
			return {
				units: runs.map((run: any) => `${run.step.unit}${run.step.n}`),
				overlap,
				inView,
				counts,
				first: runs[2].ticks.map((t: any) => t.label),
				cent: [`${cr.step.unit}${cr.step.n}`, cr.ticks[0].label, cr.ticks.length],
				near: [near.ticks.length, near.ticks[0].x, near.ticks[1].x - near.ticks[0].x, near.breaks.length, Math.round(near.breaks[0])],
				far: [far.ticks.length < near.ticks.length, far.ticks.every((t: any, i: number) => i === 0 || t.x - far.ticks[i - 1].x >= far.ticks[i - 1].width)],
				empty,
				formats: [orderedFormat(o.times, utc), timed, secs],
				near2: [nearestTime(o, t0 + 0.4 * day) - t0, nearestTime(o, t0 + 0.6 * day) - t0, nearestTime(o, t0 - 50 * day) - t0, nearestTime(timeScale({ mode: 'ordered' }, []), 7)],
				range: [rangeText(s, utc, { x: 0, zoom: 1, width: 1000 }, runs[2].step), rangeText(s, utc, { x: 0, zoom: 64, width: 1000 }, { unit: 'second', n: 1, min: 1000 }), rangeText(o, utc, { x: 0, zoom: 1, width: 600 }, null), rangeText(s, utc, { x: 0, zoom: 8, width: 100 }, null)]
			};
		}, [T0, DAY]);
		// zoomed out: years, then months; further in weeks, days, hours, minutes, seconds and milliseconds
		expect(r.units).toEqual(['year1', 'month3', 'month1', 'week1', 'day1', 'hour12', 'hour3', 'minute15', 'second15', 'second1', 'ms10']);
		expect(r.overlap.every((o: boolean) => !o)).toBe(true);
		expect(r.inView.every((v: unknown[]) => !v.length)).toBe(true);
		for (const n of r.counts) expect(n).toBeLessThan(40);
		// a month a tick, and the year at its January
		expect(r.first).toEqual(['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec', '2027', 'Feb', 'Mar']);
		expect(r.cent[0]).toBe('year25');
		expect(r.cent[1]).toBe('1175');
		expect(r.near[0]).toBe(41);
		expect(r.near[1]).toBe(60);
		expect(r.near[2]).toBe(120);
		expect(r.near[3]).toBe(1);
		expect(r.near[4]).toBe(60 + 39.5 * 120);
		expect(r.far).toEqual([true, true]);
		expect(r.empty).toEqual({ ticks: [], step: null, breaks: [] });
		expect(r.formats).toEqual([{ dateStyle: 'medium' }, { dateStyle: 'short', timeStyle: 'short' }, { dateStyle: 'short', timeStyle: 'medium' }]);
		expect(r.near2).toEqual([0, DAY, 0, 7]);
		expect(r.range[0]).toBe('Mar 1 – Aug 30, 2026');
		expect(r.range[1]).toMatch(/\d\d:\d\d:\d\d/);
		expect(r.range[2]).toMatch(/Mar 1.*2026/);
		expect(r.range[3]).toBe('Mar 1 – 3, 2026');
	});
});

test.describe('placement', () => {
	test('events take x from start and a proportional width from end (never under their own); theme lines span start..end; a link end t wins over x; untimed items keep x', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(([t0, day]) => {
			const lib = (window as any).__h.lib;
			const warned: string[] = [];
			const sc = new lib.networkScene.Scene((t: string, s: number) => t.length * s * 0.5, () => 'date', (m: string) => warned.push(m));
			const entities = [
				{ id: 'a', kind: 'event', x: 5, y: 0, start: t0, label: 'A' },
				{ id: 'b', kind: 'event', x: 5, y: 100, start: t0 + day, end: t0 + 10 * day, label: 'B' },
				{ id: 'c', kind: 'event', x: 5, y: 200, start: t0 + 2 * day, end: t0 + 2 * day + 3_600_000, width: 150, label: 'C' },
				{ id: 'd', kind: 'event', x: 77, y: 300, start: Number.NaN, label: 'D' },
				{ id: 'box', kind: 'box', x: 2500, y: 0, width: 50, height: 20, label: 'Box' },
				{ id: 'L', kind: 'themeline', x: 0, y: 500, start: t0 + 20 * day, end: t0 + day, label: 'L' },
				{ id: 'M', kind: 'themeline', x: 0, y: 600, start: t0 + 5 * day, label: 'M' },
				{ id: 'N', kind: 'themeline', x: 0, y: 700, label: 'N' }
			];
			const links = [
				{ id: 'k1', from: { id: 'L', t: t0 + 4 * day, x: 3 }, to: 'a' },
				{ id: 'k2', from: { id: 'L', x: 3 }, to: 'b' },
				{ id: 'k3', from: { id: 'L', t: t0 + day / 2 }, to: 'c' },
				{ id: 'k4', from: { id: 'N', x: 42 }, to: 'box' }
			];
			const before = (() => {
				const s0 = new lib.networkScene.Scene((t: string, s: number) => t.length * s * 0.5, () => 'date');
				s0.sync(entities, links);
				return [s0.eg.get('a').shape.x, s0.eg.get('L').line.x0, s0.lineX(links[0].from), s0.time];
			})();
			sc.setAxis({ mode: 'proportional', scale: 100 / day });
			sc.sync(entities, links);
			const shape = (id: string) => sc.eg.get(id).shape;
			const line = (id: string) => sc.eg.get(id).line;
			const out = {
				before,
				a: [shape('a').x, shape('a').width],
				b: [shape('b').x, shape('b').width],
				c: [shape('c').x, shape('c').width],
				d: shape('d').x,
				box: shape('box').x,
				L: [line('L').x0, line('L').x1],
				M: [line('M').x0, line('M').x1],
				N: [line('N').x0, line('N').x1],
				ends: [sc.lg.get('k1').a.x, sc.lg.get('k2').a.x, sc.lg.get('k3').a.x, sc.lg.get('k4').a.x],
				warned: [...warned],
				hits: [sc.hit({ x: 300, y: 500 }, 4, () => false), sc.hit({ x: 50, y: 500 }, 4, () => false), sc.hit({ x: 3000, y: 500 }, 4, () => false), sc.hit({ x: 3000, y: 700 }, 4, () => false)],
				extent: sc.extent(['L'], () => false)
			};
			// a new document with a new earliest time retimes everything (and warns no more)
			const moved = entities.map((e) => (e.id === 'a' ? { ...e, start: t0 - day } : e));
			const dv = sc.docVersion;
			sc.sync(moved, links);
			const after = [sc.eg.get('b').shape.x, sc.time.origin === t0 - day, sc.docVersion > dv, warned.length];
			// frozen (a time drag), the mapping holds until thawed
			sc.freezeTime(true);
			sc.sync(entities, links);
			const frozen = sc.eg.get('b').shape.x;
			sc.freezeTime(false);
			const thawed = sc.eg.get('b').shape.x;
			sc.freezeTime(true);
			sc.freezeTime(false);
			// reset keeps the axis; no axis, nothing timed
			sc.reset();
			sc.sync(entities, links);
			const reset = [sc.axis.mode, sc.eg.get('b').shape.x];
			sc.setAxis(null);
			const none = [sc.eg.get('b').shape.x, sc.eg.get('L').line.x0, sc.time];
			sc.setAxis('nonsense');
			return { ...out, after, frozen, thawed, reset, none, nonsense: sc.axis };
		}, [T0, DAY]);
		expect(r.before).toEqual([5, undefined, 3, null]);
		// a day is 100 units from the earliest time (the start of a)
		expect(r.a).toEqual([0, 180]);
		expect(r.b).toEqual([100, 900]);
		// an hour is narrower than its own 150
		expect(r.c).toEqual([200, 150]);
		expect(r.d).toBe(77);
		expect(r.box).toBe(2500);
		// reversed start and end are swapped; an open end runs on
		expect(r.L).toEqual([100, 2000]);
		expect(r.M).toEqual([500, undefined]);
		expect(r.N).toEqual([undefined, undefined]);
		// t at 4 days; x 3 kept within the line (from 100); a t before the line clamps to its start; an untimed line keeps x
		expect(r.ends).toEqual([400, 100, 100, 42]);
		expect(r.warned).toHaveLength(1);
		expect(r.warned[0]).toContain('1 item(s) carry a time that is not a finite epoch-millisecond value (first: "d")');
		expect(r.hits[0]).toEqual({ type: 'themeline', id: 'L', at: { x: 300, t: T0 + 3 * DAY } });
		expect(r.hits[1]).toEqual({ type: 'background' });
		expect(r.hits[2]).toEqual({ type: 'background' });
		expect(r.hits[3]).toEqual({ type: 'themeline', id: 'N', at: { x: 3000, t: T0 + 30 * DAY } });
		expect(r.extent).toMatchObject({ x: 100, width: 1900 });
		expect(r.after).toEqual([200, true, true, 1]);
		expect(r.frozen).toBe(200);
		expect(r.thawed).toBe(100);
		expect(r.reset).toEqual(['proportional', 100]);
		expect(r.none).toEqual([5, undefined, null]);
		expect(r.nonsense).toBe(null);
	});

	test('layout requests: timed events and theme lines move only vertically on a time axis, and a theme-line end with t is given at its time', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(([t0, day]) => {
			const lib = (window as any).__h.lib;
			const sc = new lib.networkScene.Scene((t: string, s: number) => t.length * s * 0.5, () => 'date', () => {});
			sc.setAxis({ mode: 'proportional', scale: 100 / day });
			sc.sync(
				[
					{ id: 'a', kind: 'event', x: 0, y: 0, start: t0, label: 'A' },
					{ id: 'u', kind: 'event', x: 0, y: 0, label: 'untimed (no start: placed by x, with a warning)' },
					{ id: 'b', kind: 'box', x: 0, y: 0, width: 10, height: 10 },
					{ id: 'L', kind: 'themeline', x: 0, y: 50, label: 'L' }
				],
				[{ id: 'k', from: { id: 'L', t: t0 + 2 * day }, to: 'a' }, { id: 'k2', from: 'L', to: { id: 'L', x: 9 } }]
			);
			const req = (timeAxis: boolean) => lib.networkLayoutClient.layoutRequest(sc, 'force', {}, { selection: [], hidden: () => false, timeAxis });
			const on = req(true);
			const off = req(false);
			const ids = (q: any) => q.nodes.map((n: any) => [n.id, n.move]).sort((x: any, y: any) => (x[0] < y[0] ? -1 : 1));
			return { on: ids(on), off: ids(off), edges: on.edges.map((e: any) => [e.id, e.ax, e.bx]) };
		}, [T0, DAY]);
		expect(r.on).toEqual([['L', 2], ['a', 2], ['b', 1], ['u', 1]]);
		expect(r.off).toEqual([['L', 2], ['a', 1], ['b', 1], ['u', 1]]);
		expect(r.edges).toEqual([['k', 200, undefined], ['k2', undefined, 9]]);
	});
});

/** A small timed chart: one unit is 864 seconds (a day is 100 units) from T0, so e1 sits at x 0, e2 at x 100 and the theme line runs 0..1000. */
const HOUR = 3_600_000;
const timeline = () => ({
	entities: [
		{ id: 'e1', kind: 'event', x: 500, y: 0, width: 180, height: 60, start: T0, label: 'First' },
		{ id: 'e2', kind: 'event', x: 500, y: 120, width: 180, height: 60, start: T0 + DAY, end: T0 + 3 * DAY, label: 'Second' },
		{ id: 'L', kind: 'themeline', x: 0, y: 300, start: T0, end: T0 + 10 * DAY, label: 'Line' }
	],
	links: [{ id: 'k', from: { id: 'L', t: T0 + DAY }, to: 'e2' }]
});
const axis = (extra: Record<string, unknown> = {}) => ({ mode: 'proportional', origin: T0, scale: 100 / DAY, ...extra });
// pinned to UTC: ticks, snapping and labels do not follow the machine's zone
const mountTimed = (h: Harness, props: Record<string, unknown> = {}) => mountApp(h, {}, { ...timeline(), viewport: { x: -50, y: -80, zoom: 1 }, timeAxis: axis(), timeZone: 'UTC', ...props });
async function hold(h: Harness, from: Pt, to: Pt) {
	const a = await client(h, from);
	const b = await client(h, to);
	await h.page.mouse.move(a.x, a.y);
	await h.page.mouse.down();
	for (let i = 1; i <= 4; i++) await h.page.mouse.move(a.x + ((b.x - a.x) * i) / 4, a.y + ((b.y - a.y) * i) / 4);
}
async function drag(h: Harness, from: Pt, to: Pt) {
	await hold(h, from, to);
	await h.page.mouse.up();
}
const last = async (h: Harness) => (await changes(h)).at(-1)!;
/** The top rows of the chart canvas (where the ruler is drawn), summed. */
const band = (h: Harness) =>
	h.page.evaluate(() => {
		const c = document.querySelector('[role="application"] canvas') as HTMLCanvasElement;
		const d = c.getContext('2d')!.getImageData(0, 0, c.width, Math.round(26 * devicePixelRatio)).data;
		let s = 0;
		for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2];
		return s;
	});

test.describe('the ruler in the chart', () => {
	test('drawn across the top (not with ruler: false), in every export, with a screen-reader equivalent named by labels.timeAxis that follows the view', async ({ h }) => {
		await mountTimed(h, { labels: {} });
		const on = await band(h);
		const group = h.stage.getByRole('group', { name: 'Time axis' });
		await expect(group).toHaveText(/Mar.*2026/);
		const first = await group.textContent();
		await expect(h.stage.locator('[role="application"]')).toHaveAttribute('aria-describedby', /-axis$/);
		await call(h, 'zoomTo', 40, { x: 0, y: 0 });
		await expect.poll(() => group.textContent()).not.toBe(first);
		await call(h, 'zoomTo', 1, { x: 0, y: 0 });
		// the SVG carries the band and its ticks, each with its time
		const svg = ((await call(h, 'exportSvg')) as any).value as string;
		expect(svg).toContain('data-ruler="true"');
		expect(svg).toContain('aria-label="Time axis"');
		const ts = [...svg.matchAll(/data-t="(-?\d+)"/g)].map((m) => Number(m[1]));
		expect(ts.length).toBeGreaterThan(3);
		expect(ts.every((t, i) => i === 0 || t > ts[i - 1])).toBe(true);
		const view = ((await call(h, 'exportSvg', { scope: 'viewport' })) as any).value as string;
		expect(view).toContain('data-ruler="true"');
		const png = ((await call(h, 'exportPng')) as any).value;
		// ruler: false: no band, no group, exports without it (28 units shorter)
		await h.set('timeAxis', axis({ ruler: false }));
		await expect(group).toHaveCount(0);
		await expect.poll(() => band(h)).not.toBe(on);
		const bare = ((await call(h, 'exportSvg')) as any).value as string;
		expect(bare).not.toContain('data-ruler');
		const height = (s: string) => Number(/<svg[^>]* height="([\d.]+)"/.exec(s)![1]);
		expect(height(svg) - height(bare)).toBe(28);
		const png2 = ((await call(h, 'exportPng')) as any).value;
		expect(png.height - png2.height).toBe(56);
		// named in the chart language
		await h.set('timeAxis', axis());
		await h.set('labels', { timeAxis: 'Axe du temps' });
		await expect(h.stage.getByRole('group', { name: 'Axe du temps' })).toHaveText(/2026/);
	});

	test('ordered: break markers where times jump, faint across the chart (the ruler marks them too: see the ruler unit test)', async ({ h }) => {
		const doc = timeline();
		doc.entities.push({ id: 'e3', kind: 'event', x: 0, y: 200, width: 180, height: 60, start: T0 + 400 * DAY, label: 'Much later' });
		await mountTimed(h, { ...doc, timeAxis: { mode: 'ordered' }, selection: [] });
		const svg = ((await call(h, 'exportSvg')) as any).value as string;
		expect(svg).toContain('data-breaks="true"');
		await h.set('timeAxis', { mode: 'ordered', ruler: false });
		const bare = ((await call(h, 'exportSvg')) as any).value as string;
		// a selection clear of the gap: no break line in its picture
		await h.set('selection', ['e1']);
		const part = ((await call(h, 'exportSvg', { scope: 'selection' })) as any).value as string;
		expect(part).not.toContain('data-breaks');
		await h.set('selection', []);
		// the faint lines stay without the ruler
		expect(bare).toContain('data-breaks="true"');
		expect(bare).not.toContain('data-ruler');
	});

	test('an item with an unusable time is placed as untimed, after one console warning', async ({ h }) => {
		const doc = timeline();
		doc.entities.push({ id: 'odd', kind: 'event', x: 640, y: 200, width: 180, height: 60, start: 'soon' as any, label: 'Odd' });
		await mountTimed(h, doc);
		await expect.poll(() => h.warnings.join('|')).toContain('1 item(s) carry a time that is not a finite epoch-millisecond value (first: "odd")');
		expect(h.warnings).toHaveLength(1);
		h.warnings.length = 0;
		const box = await h.page.evaluate(() => (window as any).__h.call('toClient', { x: 700, y: 230 }));
		await h.page.mouse.click(box.x, box.y);
		expect(await h.val('selection')).toEqual(['odd']);
	});

	test('print: the ruler heads the first row of pages only', async ({ h }) => {
		const doc = timeline();
		doc.entities.push({ id: 'far', kind: 'box', x: 3000, y: 1400, width: 100, height: 60, label: 'Far' } as any);
		await mountTimed(h, doc);
		await h.page.evaluate(() => {
			const w = window as any;
			w.__realPrint ??= w.print;
			w.__printed = [];
			w.print = () => {
				w.__printed.push([...document.querySelectorAll('body > .trn-print .trn-print-page svg')].map((s) => [s.getAttribute('viewBox'), !!s.querySelector('[data-ruler]')]));
				setTimeout(() => dispatchEvent(new Event('afterprint')), 10);
			};
		});
		try {
			expect(((await call(h, 'print', { pageSize: 'a5', orientation: 'portrait' })) as any).ok).toBe(true);
			const [pages] = await h.page.evaluate(() => (window as any).__printed);
			expect(pages.length).toBeGreaterThan(2);
			const top = Math.min(...pages.map((p: any) => Number(p[0].split(' ')[1])));
			for (const [vb, ruled] of pages) expect(ruled).toBe(Number(vb.split(' ')[1]) === top);
		} finally {
			await h.page.evaluate(() => { const w = window as any; if (w.__realPrint) w.print = w.__realPrint; });
		}
	});
});

test.describe('time editing', () => {
	test('timeEditable: a sideways drag sets start (and end, by the same amount) with the y move in one change; Escape restores; readonly wins; without it, vertical only', async ({ h }) => {
		await mountTimed(h, { timeEditable: true, readonly: false });
		// e1 (no end) a day later and 20 lower
		await drag(h, { x: 90, y: 30 }, { x: 190, y: 50 });
		expect((await last(h)).ops).toEqual([{ op: 'move', id: 'e1', y: 20 }, { op: 'set', id: 'e1', type: 'entity', patch: { start: T0 + DAY } }]);
		expect((await changes(h)).every((c) => c.action === 'move')).toBe(true);
		// e2 keeps its span; a level drag keeps its y
		await drag(h, { x: 200, y: 150 }, { x: 250, y: 150 });
		expect((await last(h)).ops).toEqual([{ op: 'move', id: 'e2', y: 120 }, { op: 'set', id: 'e2', type: 'entity', patch: { start: T0 + 1.5 * DAY, end: T0 + 3.5 * DAY } }]);
		expect((await doc(h)).entities.find((e) => e.id === 'e2')).toMatchObject({ start: T0 + 1.5 * DAY, end: T0 + 3.5 * DAY, x: 500 });
		// a cancelled drag sends the times it began with
		await hold(h, { x: 200, y: 150 }, { x: 400, y: 150 });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		const c = await last(h);
		expect(c.phase).toBe('cancel');
		expect(c.ops).toEqual([{ op: 'move', id: 'e2', y: 120 }, { op: 'set', id: 'e2', type: 'entity', patch: { start: T0 + 1.5 * DAY, end: T0 + 3.5 * DAY } }]);
		// without timeEditable: y only, whatever the sideways move
		await h.set('timeEditable', false);
		await h.settle(30);
		await drag(h, { x: 200, y: 150 }, { x: 300, y: 170 });
		const [only, ...rest] = (await last(h)).ops;
		expect(rest).toEqual([]);
		expect(Object.keys(only).sort()).toEqual(['id', 'op', 'y']);
		expect(only.y).toBe(140);
		// read-only wins over timeEditable: nothing
		await h.set('timeEditable', true);
		await h.set('readonly', true);
		await h.settle(30);
		const n = (await changes(h)).length;
		await drag(h, { x: 200, y: 150 }, { x: 300, y: 170 });
		expect(await changes(h)).toHaveLength(n);
	});

	test('timeEditable: a multiple selection drags its events together; snapping goes to the ruler ticks; Ctrl+arrows nudge by one tick (ordered: to the neighbouring time)', async ({ h }) => {
		await mountTimed(h, { timeEditable: true, grid: { snap: true, size: 20 }, selection: ['e1', 'e2'] });
		// the ruler ticks every 12 hours at this zoom: 130 units (31.2 hours) snaps to 36 hours
		await drag(h, { x: 90, y: 30 }, { x: 220, y: 30 });
		const ops = (await last(h)).ops;
		expect(ops).toEqual([
			{ op: 'move', id: 'e1', y: 0 },
			{ op: 'set', id: 'e1', type: 'entity', patch: { start: T0 + 36 * HOUR } },
			{ op: 'move', id: 'e2', y: 120 },
			{ op: 'set', id: 'e2', type: 'entity', patch: { start: T0 + DAY + 36 * HOUR, end: T0 + 3 * DAY + 36 * HOUR } }
		]);
		await h.set('selection', ['e1']);
		await call(h, 'focusItem', 'e1');
		await h.page.keyboard.press('Control+ArrowRight');
		expect((await last(h)).ops).toEqual([{ op: 'set', id: 'e1', type: 'entity', patch: { start: T0 + 48 * HOUR } }]);
		await h.page.keyboard.press('Control+ArrowLeft');
		expect((await last(h)).ops).toEqual([{ op: 'set', id: 'e1', type: 'entity', patch: { start: T0 + 36 * HOUR } }]);
		// up and down still move it (a unit; with Shift a grid cell)
		await h.page.keyboard.press('Control+ArrowDown');
		expect((await last(h)).ops).toEqual([{ op: 'move', id: 'e1', y: 1 }]);
		// ordered: one step is the next distinct time
		await h.set('timeAxis', { mode: 'ordered', ruler: false });
		await h.set('selection', ['e2']);
		await call(h, 'focusItem', 'e2');
		await h.page.keyboard.press('Control+ArrowLeft');
		expect((await last(h)).ops).toEqual([{ op: 'set', id: 'e2', type: 'entity', patch: { start: T0 + 36 * HOUR, end: T0 + 2 * DAY + 36 * HOUR } }]);
	});

	test('timeEditable: a theme-line end of a selected link drags along the line and sets its t (snapped with the grid); a double click on a line reports its time', async ({ h }) => {
		await mountTimed(h, { timeEditable: true, grid: { snap: false, size: 20 } });
		await h.set('selection', ['k']);
		await h.settle(30);
		// the end handle sits at the link end on the line (x 100, a day in)
		await drag(h, { x: 100, y: 300 }, { x: 437, y: 340 });
		const c = await last(h);
		expect(c.action).toBe('reconnect');
		expect(c.ops).toEqual([{ op: 'set', id: 'k', type: 'link', patch: { from: { id: 'L', x: 437, t: T0 + 4.37 * DAY } } }]);
		// before the start of the line: held at its start
		await drag(h, { x: 437, y: 300 }, { x: -40, y: 300 });
		expect((await last(h)).ops[0].patch.from).toEqual({ id: 'L', x: 0, t: T0 });
		// with the grid snapping, to the nearest tick (12 hours)
		await h.set('grid', { snap: true, size: 20 });
		await h.settle(30);
		await drag(h, { x: 0, y: 300 }, { x: 240, y: 300 });
		expect((await last(h)).ops[0].patch.from).toEqual({ id: 'L', x: 250, t: T0 + 2.5 * DAY });
		// a cancel puts the end back
		await hold(h, { x: 250, y: 300 }, { x: 600, y: 300 });
		await h.page.keyboard.press('Escape');
		await h.page.mouse.up();
		expect((await last(h)).ops[0].patch.from).toEqual({ id: 'L', x: 250, t: T0 + 2.5 * DAY });
		// the activate of a theme line says when
		await h.set('selection', []);
		const at = await client(h, { x: 700, y: 300 });
		await h.page.mouse.dblclick(at.x, at.y);
		const act = (await h.events('activate')).at(-1)!.args[0] as any;
		expect(act).toMatchObject({ type: 'themeline', id: 'L', at: { x: 700, t: T0 + 7 * DAY } });
	});
});

test.describe('layouts on a time axis', () => {
	test('every layout keeps events at their times (their moves carry no x) and theme lines along; untimed items still move freely', async ({ h }) => {
		const chart = timeline();
		chart.entities.push({ id: 'b', kind: 'box', x: 40, y: 40, width: 80, height: 40, label: 'Untimed' } as any, { id: 'M', kind: 'themeline', x: 0, y: 320, label: 'Other' } as any);
		chart.links.push({ id: 'kb', from: 'b', to: 'e1' } as any, { id: 'km', from: { id: 'M', t: T0 + 2 * DAY } as any, to: 'e1' });
		await mountTimed(h, chart);
		const kinds = ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings', 'themeline-order'];
		for (const kind of kinds) {
			const r = (await call(h, 'layout', kind, { animate: false, roots: ['b'] })) as { result: string };
			expect(r.result, kind).toBe('ok');
		}
		const byKind = (await changes(h)).filter((c) => c.origin === 'layout');
		expect(byKind.length).toBeGreaterThan(0);
		const ops = byKind.flatMap((c) => c.ops);
		for (const op of ops) {
			expect(op.op, JSON.stringify(op)).toBe('move');
			if (op.id !== 'b') expect(op.x, JSON.stringify(op)).toBeUndefined();
		}
		// somebody moved, and the events are still where their times put them
		expect(ops.some((op) => op.id === 'b' && op.x !== undefined)).toBe(true);
		const d = await doc(h);
		expect(d.entities.find((e) => e.id === 'e1')).toMatchObject({ start: T0, x: 500 });
		expect(d.entities.find((e) => e.id === 'e2')).toMatchObject({ start: T0 + DAY, end: T0 + 3 * DAY, x: 500 });
	});
});

test.describe('review: the ends of time, DST overlaps, calendar nudges', () => {
	test('deep time: the ruler at the farthest zoom-out, panned to either end of a Date, in UTC and New York, gives finite ticks and never throws', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { timeScale, ruler, Zone, naive, wallOf, floorTime, addWall, boundaries, shiftTime, STEPS, TIME_MAX, YEAR_MIN, YEAR_MAX } = (window as any).__h.lib.networkTime;
			const measure = (t: string) => t.length * 6;
			const s = timeScale({ mode: 'proportional' }, [naive(-100000, 1), naive(2000, 1)]);
			const out: unknown[] = [];
			for (const name of ['UTC', 'America/New_York']) {
				const z = new Zone(name);
				for (const zoom of [1, 0.1, 0.02]) {
					for (const t of [-TIME_MAX * 1.5, s.origin, TIME_MAX * 1.5]) {
						const x = s.x(t) - 500 / zoom;
						try {
							const rr = ruler(s, z, { x, zoom, width: 1000 }, measure);
							out.push([name, zoom, rr.ticks.length > 0 || t !== s.origin, rr.ticks.every((k: any) => Number.isFinite(k.t) && Math.abs(k.t) <= TIME_MAX && k.label.length > 0)]);
						} catch (e) {
							out.push([name, zoom, String(e)]);
						}
					}
				}
			}
			const year = STEPS.find((st: any) => st.unit === 'year' && st.n === 100000);
			const ny = new Zone('America/New_York');
			return {
				out,
				naive: [Number.isNaN(naive(-300000, 1)), Number.isNaN(naive(300000, 1)), Number.isFinite(naive(YEAR_MIN, 1)), Number.isFinite(naive(YEAR_MAX, 12, 31))],
				wall: [Number.isNaN(ny.wall(Number.NaN)), Number.isNaN(ny.wall(TIME_MAX * 2)), Number.isNaN(ny.wall(-TIME_MAX)), Number.isNaN(ny.instant(Number.NaN)), Number.isFinite(ny.wall(TIME_MAX))],
				floor: [wallOf(floorTime(-TIME_MAX + 1e13, year, new Zone('UTC')))[0], Number.isNaN(addWall(naive(YEAR_MAX, 6), year, 1))],
				edge: [boundaries(-TIME_MAX, -TIME_MAX + 1e15, year, ny, 400).every(Number.isFinite), boundaries(TIME_MAX - 1e15, TIME_MAX, STEPS.find((st: any) => st.unit === 'day'), ny, 5).every(Number.isFinite)],
				// a nudge at either end of the range stays in it
				shift: [shiftTime(-TIME_MAX, STEPS.find((st: any) => st.unit === 'day'), -1, ny), shiftTime(TIME_MAX, STEPS.find((st: any) => st.unit === 'year' && st.n === 1), 1, ny)]
			};
		});
		for (const o of r.out as any[]) expect(o.slice(2), JSON.stringify(o)).toEqual([true, true]);
		expect(r.naive).toEqual([true, true, true, true]);
		expect(r.wall).toEqual([true, true, true, true, true]);
		expect(r.floor).toEqual([-200000, true]);
		expect(r.edge).toEqual([true, true]);
		expect(r.shift).toEqual([-8.64e15, 8.64e15]);
	});

	test('a deep-time chart (an event at the first instant a Date holds, in New York) draws and exports at the farthest zoom-out; the SVG ticks carry exact times', async ({ h }) => {
		const MAX = 8.64e15;
		await mountApp(h, {}, {
			entities: [
				{ id: 'first', kind: 'event', x: 0, y: 0, width: 180, height: 60, start: -MAX, label: 'First instant' },
				{ id: 'now', kind: 'event', x: 0, y: 100, width: 180, height: 60, start: Date.UTC(2026, 0, 1), label: 'Now' },
				{ id: 'last', kind: 'event', x: 0, y: 200, width: 180, height: 60, start: MAX, label: 'Last instant' }
			],
			links: [],
			viewport: { x: 0, y: -50, zoom: 1 },
			timeAxis: { mode: 'proportional' },
			timeZone: 'America/New_York'
		});
		for (const zoom of [0.02, 1]) {
			await call(h, 'zoomTo', zoom, { x: 0, y: 0 });
			for (const x of [-3000, 1000, 2000, 5000]) {
				await h.set('viewport', { x, y: -50, zoom });
				await h.settle(30);
			}
		}
		await call(h, 'fit');
		const svg = ((await call(h, 'exportSvg')) as any).value as string;
		expect(svg).toContain('data-ruler="true"');
		// every tick a year boundary in New York, to the millisecond: no rounding of large times
		const ts = [...svg.matchAll(/data-t="(-?\d+)"/g)].map((m) => Number(m[1]));
		expect(ts.length).toBeGreaterThan(1);
		const walls = await h.page.evaluate((list) => {
			const { Zone, wallOf } = (window as any).__h.lib.networkTime;
			const z = new Zone('America/New_York');
			return list.map((t: number) => wallOf(z.wall(t)).slice(1).join(','));
		}, ts);
		for (const w of walls) expect(w).toBe('1,1,0,0,0,0');
		expect(((await call(h, 'exportPng')) as any).ok).toBe(true);
	});

	test('DST fall-back and half-hour changes: no tick goes missing, a repeated hour has its own ticks, snapping and nudges stay in instants', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { Zone, boundaries, snapTime, shiftTime, tickLabel, ruler, timeScale, STEPS } = (window as any).__h.lib.networkTime;
			const st = (u: string, n: number) => STEPS.find((s: any) => s.unit === u && s.n === n);
			const iso = (t: number) => new Date(t).toISOString().slice(11, 16);
			const ny = new Zone('America/New_York');
			const lh = new Zone('Australia/Lord_Howe');
			const at = (h: number, m = 0) => Date.UTC(2026, 10, 1, h, m);
			// a view of 06:05Z to 06:55Z (01:05 to 01:55 EST, the repeated hour) at a minute a unit
			const s = timeScale({ mode: 'proportional', origin: at(6, 5), scale: 1 / 60_000 }, []);
			const view = ruler(s, ny, { x: 0, zoom: 20, width: 1000 }, (t: string) => t.length * 6);
			return {
				hours: boundaries(at(4), at(8), st('hour', 1), ny).map(iso),
				threes: boundaries(at(3), at(12), st('hour', 3), ny).map((t: number) => tickLabel(t, st('hour', 3), ny)),
				repeated: boundaries(at(6, 5), at(6, 55), st('minute', 5), ny).map(iso),
				view: [view.step.unit, view.ticks.length, view.ticks[0] && iso(view.ticks[0].t)],
				snap: [iso(snapTime(at(6, 12), st('minute', 5), ny)), iso(snapTime(at(5, 40), st('hour', 1), ny)), iso(snapTime(at(6, 20), st('hour', 1), ny))],
				nudge: [iso(shiftTime(at(5, 30), st('hour', 1), 1, ny)), iso(shiftTime(at(6, 30), st('hour', 1), -1, ny)), iso(shiftTime(at(5, 30), st('minute', 15), 2, ny))],
				lordHowe: boundaries(Date.UTC(2026, 3, 4, 14), Date.UTC(2026, 3, 4, 15, 30), st('minute', 15), lh).map((t: number) => `${iso(t)} ${tickLabel(t, st('minute', 15), lh)}`),
				lordHoweHours: boundaries(Date.UTC(2026, 3, 4, 13), Date.UTC(2026, 3, 4, 17), st('hour', 1), lh).map((t: number) => tickLabel(t, st('hour', 1), lh))
			};
		});
		// 01:00 EDT (05Z) and 01:00 EST (06Z) both tick
		expect(r.hours).toEqual(['04:00', '05:00', '06:00', '07:00', '08:00', '09:00']);
		// three-hour ticks on the wall clock, though 00:00 to 03:00 that night is four hours
		expect(r.threes).toEqual(['21:00', 'Nov 1', '03:00', '06:00', '09:00']);
		expect(r.repeated).toEqual(['06:05', '06:10', '06:15', '06:20', '06:25', '06:30', '06:35', '06:40', '06:45', '06:50', '06:55', '07:00']);
		expect(r.view[0]).toBe('minute');
		expect(r.view[1]).toBeGreaterThan(3);
		expect(r.view[2]).toBe('06:05');
		expect(r.snap).toEqual(['06:10', '06:00', '06:00']);
		expect(r.nudge).toEqual(['06:30', '05:30', '06:00']);
		// 02:00 daylight time becomes 01:30 standard time at 15:00Z: quarter hours on both sides, each once
		expect(r.lordHowe).toEqual(['14:00 01:00', '14:15 01:15', '14:30 01:30', '14:45 01:45', '15:00 01:30', '15:15 01:45', '15:30 02:00', '15:45 02:15']);
		expect(r.lordHoweHours).toEqual(['Apr 5', '01:00', '02:00', '03:00', '04:00']);
	});

	test('month and year steps keep the day within the month; the ordered break rule uses the lower median; the label-width memo can be cleared', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { Zone, shiftTime, STEPS, timeScale, rulerStep, clearRulerWidths } = (window as any).__h.lib.networkTime;
			const st = (u: string, n: number) => STEPS.find((s: any) => s.unit === u && s.n === n);
			const u = new Zone('UTC');
			const day = (t: number) => new Date(t).toISOString().slice(0, 10);
			let t = Date.UTC(2026, 0, 31, 9);
			const months: string[] = [];
			for (let i = 0; i < 3; i++) months.push(day((t = shiftTime(t, st('month', 1), 1, u))));
			const D = 86_400_000;
			let calls = 0;
			const measure = (s: string) => (calls++, s.length * 6);
			const sc = timeScale({ mode: 'proportional' }, [0, D]);
			rulerStep(sc, u, 1, measure);
			const first = calls;
			rulerStep(sc, u, 1, measure);
			const again = calls;
			clearRulerWidths();
			rulerStep(sc, u, 1, measure);
			return {
				months,
				back: day(shiftTime(Date.UTC(2026, 2, 31), st('month', 1), -1, u)),
				quarter: day(shiftTime(Date.UTC(2025, 10, 30), st('month', 3), 1, u)),
				leap: [day(shiftTime(Date.UTC(2024, 1, 29), st('year', 1), 1, u)), day(shiftTime(Date.UTC(2024, 1, 29), st('year', 1), 4, u))],
				breaks: [timeScale({ mode: 'ordered' }, [0, D, 1000 * D]).breaks, timeScale({ mode: 'ordered' }, [0, D, 2 * D, 1000 * D]).breaks, timeScale({ mode: 'ordered' }, [0, D, 2 * D]).breaks],
				memo: [first > 0, again === first, calls > again]
			};
		});
		expect(r.months).toEqual(['2026-02-28', '2026-03-28', '2026-04-28']);
		expect(r.back).toBe('2026-02-28');
		expect(r.quarter).toBe('2026-02-28');
		expect(r.leap).toEqual(['2025-02-28', '2028-02-29']);
		expect(r.breaks).toEqual([[1], [2], []]);
		expect(r.memo).toEqual([true, true, true]);
	});
});

test.describe('review: the chart on a time axis', () => {
	test('a bounded theme line off screen: focus brings it into view, and Shift+F10 opens its context menu', async ({ h }) => {
		const chart = timeline();
		chart.entities.push({ id: 'M', kind: 'themeline', x: 0, y: 400, start: T0 + 30 * DAY, end: T0 + 31 * DAY, label: 'Short' } as any);
		await mountTimed(h, chart);
		await call(h, 'focusItem', 'M');
		await h.settle(60);
		const box = await h.stage.locator('canvas').boundingBox();
		const at = await client(h, { x: 3000, y: 400 });
		expect(at.x).toBeGreaterThan(box!.x);
		expect(at.x).toBeLessThan(box!.x + box!.width);
		await h.page.keyboard.press('Shift+F10');
		const menu = (await h.events('contextmenu')).at(-1)!.args[0] as any;
		expect(menu.target).toMatchObject({ type: 'themeline', id: 'M' });
	});

	test('the ruler band takes no clicks on what is under it, and a focused item is revealed below it', async ({ h }) => {
		await mountTimed(h, { viewport: { x: -50, y: 0, zoom: 1 } });
		await h.settle(30);
		// e1 spans y 0..60: its top 28 pixels are under the band
		const under = await client(h, { x: 90, y: 10 });
		await h.page.mouse.click(under.x, under.y);
		expect(await h.val('selection')).toEqual([]);
		const below = await client(h, { x: 90, y: 45 });
		await h.page.mouse.click(below.x, below.y);
		expect(await h.val('selection')).toEqual(['e1']);
		await h.set('selection', []);
		// focus: e1 is moved clear of the band (its top at least the band plus the 24-pixel margin down)
		await h.set('viewport', { x: -50, y: 10, zoom: 1 });
		await h.settle(30);
		await call(h, 'focusItem', 'e1');
		await h.settle(60);
		const box = await h.stage.locator('canvas').boundingBox();
		const top = await client(h, { x: 0, y: 0 });
		expect(top.y - box!.y).toBeGreaterThanOrEqual(28 + 24 - 0.5);
		// without a ruler, the usual margin
		await h.set('timeAxis', axis({ ruler: false }));
		await h.set('viewport', { x: -50, y: 10, zoom: 1 });
		await h.settle(30);
		await call(h, 'focusItem', 'e2');
		await call(h, 'focusItem', 'e1');
		await h.settle(60);
		const top2 = await client(h, { x: 0, y: 0 });
		expect(top2.y - box!.y).toBeCloseTo(24, 0);
	});

	test('a link end: x and t agree, the snapped time stays within the line, and removing the axis mid-drag cancels the gesture', async ({ h }) => {
		const chart = timeline();
		chart.entities[2] = { ...chart.entities[2], end: T0 + 9.9 * DAY } as any;
		await mountTimed(h, { ...chart, timeEditable: true, grid: { snap: true, size: 20 }, viewport: { x: 400, y: -80, zoom: 1 } });
		await h.set('selection', ['k']);
		await h.settle(30);
		// a day in is at x 100: off screen here, so bring the end to 600 first (snapping to 12-hour ticks)
		await h.set('viewport', { x: -50, y: -80, zoom: 1 });
		await h.settle(30);
		await drag(h, { x: 100, y: 300 }, { x: 598, y: 300 });
		expect((await last(h)).ops[0].patch.from).toEqual({ id: 'L', x: 600, t: T0 + 6 * DAY });
		await h.set('viewport', { x: 400, y: -80, zoom: 1 });
		await h.settle(30);
		// 9.85 days snaps to 10, past the line end at 9.9: held at the end
		await drag(h, { x: 600, y: 300 }, { x: 985, y: 300 });
		expect((await last(h)).ops[0].patch.from).toEqual({ id: 'L', x: 990, t: T0 + 9.9 * DAY });
		// the axis goes while the end is held: cancelled, with the end it began with
		await hold(h, { x: 990, y: 300 }, { x: 700, y: 300 });
		await h.set('timeAxis', null);
		await h.settle(30);
		const p = await client(h, { x: 650, y: 300 });
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.up();
		const c = await last(h);
		expect(c.phase).toBe('cancel');
		expect(c.ops).toEqual([{ op: 'set', id: 'k', type: 'link', patch: { from: { id: 'L', x: 990, t: T0 + 9.9 * DAY } } }]);
		// (timeEditable without an axis says so)
		expect(h.warnings.join('|')).toContain('needs a `timeAxis`');
		h.warnings.length = 0;
	});

	test('exports fit a bounded theme line label; an event without a start keeps its x and its resize handles (no warning)', async ({ h }) => {
		const chart = timeline();
		chart.entities.push(
			{ id: 'N', kind: 'themeline', x: 0, y: 420, start: T0 + 5 * DAY, end: T0 + 5.1 * DAY, label: 'A theme line whose label runs on well past its end' } as any,
			{ id: 'u', kind: 'event', x: 640, y: 0, width: 100, height: 50, label: 'Undated' } as any
		);
		await mountTimed(h, chart);
		// with e1 (at x 0) in the picture, the content's left edge is not the line's start: the label is counted from the line
		await h.set('selection', ['e1', 'N']);
		const one = ((await call(h, 'exportSvg', { scope: 'selection' })) as any).value as string;
		const [vx, , vw] = /viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+)/.exec(one)!.slice(1).map(Number);
		expect(vx + vw).toBeGreaterThan(500 + 8 + 250);
		// the undated event is where its x puts it (a click there selects it), with no warning, and resizes
		expect(h.warnings).toEqual([]);
		await h.set('selection', []);
		await h.settle(30);
		const at = await client(h, { x: 690, y: 25 });
		await h.page.mouse.click(at.x, at.y);
		expect(await h.val('selection')).toEqual(['u']);
		await h.settle(30);
		await drag(h, { x: 740, y: 50 }, { x: 780, y: 70 });
		const c = await last(h);
		expect(c.action).toBe('resize');
	});

	test('the mapping is rebuilt only when a time changes; the screen-reader range is not held back by remote edits that place nothing differently', async ({ h }) => {
		await mountTimed(h);
		const r = await h.page.evaluate(([t0, day]) => {
			const lib = (window as any).__h.lib;
			const sc = new lib.networkScene.Scene((t: string, s: number) => t.length * s * 0.5, () => 'date');
			sc.setAxis({ mode: 'ordered' });
			const a = [{ id: 'e', kind: 'event', x: 0, y: 0, width: 100, height: 40, start: t0, label: 'E' }, { id: 'f', kind: 'event', x: 0, y: 0, width: 100, height: 40, start: t0 + day, label: 'F' }, { id: 'b', kind: 'box', x: 0, y: 0, width: 10, height: 10 }];
			sc.sync(a, []);
			const first = sc.time;
			const v0 = sc.timeVersion;
			// a label, a box moved, a box added: the same mapping object
			sc.sync([{ ...a[0], label: 'Renamed' }, a[1], { ...a[2], x: 5 }, { id: 'c', kind: 'box', x: 0, y: 0, width: 10, height: 10 }], []);
			const same = [sc.time === first, sc.timeVersion === v0];
			// a time moved, an event removed, a link end given a time: rebuilt each time
			sc.sync([{ ...a[0], start: t0 - day }, a[1]], []);
			const moved = sc.timeVersion;
			sc.sync([a[1]], []);
			const removed = sc.timeVersion;
			sc.sync([a[1]], [{ id: 'k', from: { id: 'f', t: t0 + 5 * day }, to: 'f' }]);
			return { same, changes: [moved > v0, removed > moved, sc.timeVersion > removed] };
		}, [T0, DAY]);
		expect(r.same).toEqual([true, true]);
		expect(r.changes).toEqual([true, true, true]);
		// remote label edits every 50 ms, faster than the 120 ms the range text waits for: it still follows a zoom
		const group = h.stage.getByRole('group', { name: 'Time axis' });
		await expect(group).toHaveText(/2026/);
		const before = await group.textContent();
		await call(h, 'zoomTo', 40, { x: 0, y: 0 });
		const texts = await h.page.evaluate(async () => {
			const w = window as any;
			const out: string[] = [];
			for (let i = 0; i < 16; i++) {
				w.__h.set('remote', [{ op: 'set', id: 'e1', type: 'entity', patch: { label: `Edit ${i}` } }]);
				await new Promise((r) => setTimeout(r, 50));
				out.push(document.querySelector('#stage [role="group"]')!.textContent!);
			}
			return out;
		});
		expect(texts.at(-1)).not.toBe(before);
	});
});

test.describe('review: time helpers at their edges', () => {
	test('memos stay bounded; floors across a half-hour change and at the ends; snapping at every unit; nudges at the ends of the range', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { Zone, floorTime, addWall, snapTime, shiftTime, tickLabel, timeScale, naive, wallOf, STEPS, TIME_MAX } = (window as any).__h.lib.networkTime;
			const st = (u: string, n = 1) => STEPS.find((s: any) => s.unit === u && s.n === n);
			const iso = (t: number) => new Date(t).toISOString();
			const ny = new Zone('America/New_York');
			const lh = new Zone('Australia/Lord_Howe');
			const utc = new Zone('UTC');
			// past the memos' sizes: still right after they empty
			const base = Date.UTC(2026, 0, 1);
			for (let i = 0; i < 9000; i++) ny.wall(base + i * 60_000);
			for (let i = 0; i < 4200; i++) ny.instant(base + i * 60_000);
			for (let i = 0; i < 4200; i++) tickLabel(base + i, st('ms'), utc);
			const after = [iso(ny.wall(base)), iso(ny.instant(naive(2026, 1, 1))), tickLabel(base + 5, st('ms'), utc)];
			return {
				after,
				// 15:10Z is 01:40 standard time, just after 02:00 daylight time became 01:30: the hour starts at 01:00 daylight time
				lh: iso(floorTime(Date.UTC(2026, 3, 4, 15, 10), st('hour'), lh)),
				edge: [Number.isNaN(floorTime(-TIME_MAX, st('day'), ny)), Number.isNaN(ny.instant(-TIME_MAX + 1000))],
				add: [wallOf(addWall(naive(2026, 1, 1, 23), st('hour', 3), 1)), wallOf(addWall(naive(2026, 1, 1), st('second', 15), -1)), wallOf(addWall(naive(2026, 1, 1), st('ms', 100), 1))],
				snap: [iso(snapTime(Date.UTC(2026, 2, 5), st('week'), utc)), iso(snapTime(Date.UTC(2026, 4, 20), st('month', 3), utc)), iso(snapTime(Date.UTC(2026, 8, 20), st('year'), utc)), iso(snapTime(Date.UTC(2026, 2, 5, 13), st('day'), utc))],
				shift: [shiftTime(TIME_MAX - 1000, st('hour'), 1, utc), shiftTime(TIME_MAX - 1000, st('year'), 1, utc), shiftTime(0, st('hour'), 2, ny)],
				week: tickLabel(Date.UTC(2024, 0, 1), st('week'), utc),
				empty: timeScale({ mode: 'ordered', origin: 5000 }, []).t(120)
			};
		});
		expect(r.after).toEqual(['2025-12-31T19:00:00.000Z', '2026-01-01T05:00:00.000Z', '00:00:00.005']);
		expect(r.lh).toBe('2026-04-04T14:00:00.000Z');
		expect(r.edge).toEqual([true, true]);
		expect(r.add).toEqual([[2026, 1, 2, 2, 0, 0, 0], [2025, 12, 31, 23, 59, 45, 0], [2026, 1, 1, 0, 0, 0, 100]]);
		expect(r.snap).toEqual(['2026-03-02T00:00:00.000Z', '2026-07-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z', '2026-03-06T00:00:00.000Z']);
		expect(r.shift).toEqual([8.64e15, 8.64e15 - 1000, 7_200_000]);
		expect(r.week).toBe('Jan 1, 2024');
		expect(r.empty).toBe(5000 + 86_400_000);
	});
});

test.describe('review: local mean time, tick nudges, Shift+F10 above the view', () => {
	test('local mean time with odd seconds (New York before 18 November 1883, Monrovia before 1972): ticks are contiguous and on the wall clock, and quick', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { Zone, boundaries, STEPS, wallOf } = (window as any).__h.lib.networkTime;
			const st = (u: string, n: number) => STEPS.find((s: any) => s.unit === u && s.n === n);
			const check = (zone: any, a: number, b: number, s: any) => {
				const t0 = performance.now();
				const ticks: number[] = boundaries(a, b, s, zone);
				const ms = performance.now() - t0;
				const len = s.n * (s.unit === 'hour' ? 3_600_000 : s.unit === 'minute' ? 60_000 : 1000);
				const walls = ticks.map((t) => wallOf(zone.wall(t)));
				const onWall = walls.every(([, , , hh, mi, sec, msec]: number[]) => msec === 0 && (s.unit === 'second' ? sec % s.n === 0 : sec === 0 && (s.unit === 'minute' ? mi % s.n === 0 : mi === 0)));
				// no gap wider than a step plus the change itself (Monrovia skipped 44.5 minutes; clocks set back make one shorter)
				const widest = Math.max(...ticks.slice(1).map((t, i) => t - ticks[i]));
				return { n: ticks.length, onWall, contiguous: widest <= len + 45 * 60_000, covers: ticks[0] <= a && ticks[ticks.length - 1] > b, ms };
			};
			const ny = new Zone('America/New_York');
			const mo = new Zone('Africa/Monrovia');
			const at = (hh: number, mi = 0) => Date.UTC(1883, 10, 18, hh, mi);
			return [
				check(ny, at(14), at(20), st('hour', 1)),
				check(ny, at(16, 30), at(17, 30), st('minute', 1)),
				check(ny, at(16, 58), at(17, 2), st('second', 5)),
				check(mo, Date.UTC(1972, 0, 6, 23, 30), Date.UTC(1972, 0, 7, 1), st('minute', 5))
			];
		});
		for (const c of r) {
			expect(c.onWall).toBe(true);
			expect(c.contiguous).toBe(true);
			expect(c.covers).toBe(true);
			expect(c.ms).toBeLessThan(100);
		}
	});

	test('an hour-step nudge from a tick lands on a tick across the March DST change in New York (3, 6 and 12 hours)', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { Zone, shiftTime, tickLabel, STEPS } = (window as any).__h.lib.networkTime;
			const st = (n: number) => STEPS.find((s: any) => s.unit === 'hour' && s.n === n);
			const ny = new Zone('America/New_York');
			const midnight = Date.UTC(2026, 2, 8, 5);
			const label = (t: number) => tickLabel(t, st(1), ny);
			const noon = shiftTime(midnight, st(12), 1, ny);
			return {
				up: [3, 6, 12].map((n) => label(shiftTime(midnight, st(n), 1, ny))),
				twice: label(shiftTime(midnight, st(6), 2, ny)),
				back: [label(shiftTime(noon, st(6), -1, ny)), label(shiftTime(noon, st(12), -1, ny))],
				// off a tick: instants
				off: (shiftTime(midnight + 60_000, st(3), 1, ny) - midnight) / 60_000
			};
		});
		expect(r.up).toEqual(['03:00', '06:00', '12:00']);
		expect(r.twice).toBe('12:00');
		expect(r.back).toEqual(['06:00', 'Mar 8']);
		expect(r.off).toBe(181);
	});

	test('Shift+F10 on a focused item scrolled above the view opens its menu (only the band itself takes points as background)', async ({ h }) => {
		await mountTimed(h);
		await call(h, 'focusItem', 'e2');
		await h.settle(60);
		// e2 (y 120..180) scrolled up out of the view
		await h.set('viewport', { x: -50, y: 400, zoom: 1 });
		await h.settle(60);
		await h.page.keyboard.press('Shift+F10');
		const menu = (await h.events('contextmenu')).at(-1)!.args[0] as any;
		expect(menu.target).toMatchObject({ type: 'entity', id: 'e2' });
	});
});
