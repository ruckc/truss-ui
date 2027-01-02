import { test, expect, type Harness } from './fixtures';
import { mountApp } from './network-helpers';

/**
 * #461: @ruckc/truss-network exports its time scale (`timeScale()`, the `ontimescale` callback and the `timeScale()` method), and `fit()`
 * counts links. The exported scale is compared, in the page, with the chart's live one and with the ruler an export draws, for both axis
 * modes, in New York (pinned, so the test does not follow the machine's zone). Fit is compared with the export bounds of the same items.
 */

const DAY = 86_400_000;
// across the March DST change in New York (8 March 2026)
const T0 = Date.UTC(2026, 2, 1, 5);
const ZONE = 'America/New_York';
const call = (h: Harness, m: string, ...a: unknown[]) => h.page.evaluate(([mm, aa]) => (window as any).__h.call(mm, ...(aa as unknown[])), [m, a] as const);

const timeline = () => ({
	entities: [
		{ id: 'e1', kind: 'event', x: 0, y: 0, width: 180, height: 60, start: T0, label: 'First' },
		{ id: 'e2', kind: 'event', x: 0, y: 120, width: 180, height: 60, start: T0 + 4 * DAY, end: T0 + 9 * DAY, label: 'Second' },
		{ id: 'e3', kind: 'event', x: 0, y: 240, width: 180, height: 60, start: T0 + 6.5 * DAY, label: 'Third' },
		{ id: 'L', kind: 'themeline', x: 0, y: 360, start: T0 - DAY, end: T0 + 12 * DAY, label: 'Line' }
	],
	links: [{ id: 'k', from: { id: 'L', t: T0 + 2 * DAY }, to: 'e2' }]
});

/**
 * In the page: the live scale and the last one reported, a scale built with the exported function from the same items and zone (measuring
 * labels in the chart's font, as the chart does), and the ticks of both for a few views; with the ruler of an `all` SVG export.
 */
function compare(h: Harness, axis: Record<string, unknown>) {
	return h.page.evaluate(
		async ([axis, zone, day, t0]) => {
			const w = window as any;
			const live = w.__h.call('timeScale');
			const reported = w.__h.call('scales');
			const font = getComputedStyle(document.querySelector('.trn')!).fontFamily;
			const ctx = document.createElement('canvas').getContext('2d')!;
			const measure = (text: string) => {
				ctx.font = `11px ${font}`;
				return ctx.measureText(text).width;
			};
			const doc = w.__doc as { entities: unknown[]; links: unknown[] };
			const pub = w.__h.lib.networkTimescale.timeScale(axis, doc, { timeZone: zone, measure });
			const times = [t0 - 3 * day, t0, t0 + 1.25 * day, t0 + 7 * day + 3_600_000, t0 + 40 * day];
			const xs = [-900, -1, 0, 333.3, 1200, 5000];
			const views: [number, number, number][] = [[-200, 2200, 1], [-20000, 20000, 0.05], [300, 700, 8], [700, 300, 2]];
			const ticks = (s: any) => views.map(([a, b, z]) => s.ticks(a, b, z));
			const res = await w.__h.call('exportSvg', {});
			const svg = new DOMParser().parseFromString(res.value, 'image/svg+xml');
			const [vx, , vw] = svg.documentElement.getAttribute('viewBox')!.split(' ').map(Number);
			const drawn = [...svg.querySelectorAll('[data-ruler] text')].map((t) => ({ t: Number(t.getAttribute('data-t')), x: Number(t.getAttribute('x')), label: t.textContent }));
			const mine = pub.ticks(vx, vx + vw, 1);
			const wall = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
			return {
				same: reported.at(-1) === live && w.__h.call('timeScale') === live,
				fields: [pub.mode === live.mode, pub.origin === live.origin, pub.scale === live.scale, pub.timeZone, live.timeZone],
				times: [JSON.stringify(pub.times) === JSON.stringify(live.times), pub.times.length],
				breaks: [pub.breaks, live.breaks],
				x: times.map((t) => pub.x(t) - live.x(t)),
				t: xs.map((x) => pub.t(x) - live.t(x)),
				round: xs.map((x) => Math.abs(pub.x(pub.t(x)) - x) < 1e-6),
				ticks: JSON.stringify(ticks(pub)) === JSON.stringify(ticks(live)),
				diff: ticks(pub).map((k: any[], i: number) => { const l = ticks(live)[i]; const j = k.findIndex((tk, n) => JSON.stringify(tk) !== JSON.stringify(l[n])); return j < 0 && k.length === l.length ? null : [i, j, k[j], l[j], k.length, l.length]; }),
				counts: ticks(pub).map((k: unknown[]) => k.length),
				ordered: ticks(pub).every((k: any[]) => k.every((tk, i) => i === 0 || tk.t > k[i - 1].t)),
				// the week ticks (zoomed far out) fall on local midnights in New York, not in UTC
				midnights: ticks(pub)[1].map((k: any) => wall.format(k.t)),
				drawn: drawn.map((d) => [d.t, d.label]),
				mine: mine.map((k: any) => [Math.round(k.t), k.label]),
				at: mine.map((k: any, i: number) => Math.abs(k.x + 4 - drawn[i]?.x) < 0.01),
				bad: [pub.ticks(0, 100, 0), pub.ticks(0, NaN, 1), pub.ticks(0, 100, -1)].map((k: unknown[]) => k.length)
			};
		},
		[axis, ZONE, DAY, T0] as const
	);
}

const mountTimed = async (h: Harness, doc: ReturnType<typeof timeline>, props: Record<string, unknown>) => {
	// the chart keeps the label widths it measured: the font is loaded first, so the chart and the test measure the same glyphs
	await h.page.evaluate(async () => {
		await document.fonts.load('11px "Inter Variable"');
		await document.fonts.ready;
	});
	await mountApp(h, {}, { ...doc, viewport: { x: -50, y: -80, zoom: 1 }, timeZone: ZONE, ...props });
	await h.page.evaluate((d) => ((window as any).__doc = d), doc);
};

/** The last scale `ontimescale` reported (its fields), or undefined before any. */
const lastScale = async (h: Harness) => (await h.events('timescale')).at(-1)?.args[0] as { mode: string; origin: number; timeZone?: string } | null | undefined;

test.describe('the exported time scale', () => {
	test('proportional: timeScale() from the chart items is the mapping and ruler the chart uses, in New York', async ({ h }) => {
		const axis = { mode: 'proportional' };
		await mountTimed(h, timeline(), { timeAxis: axis });
		const r = await compare(h, axis);
		expect(r.same).toBe(true);
		expect(r.fields).toEqual([true, true, true, ZONE, ZONE]);
		expect(r.times).toEqual([true, 0]);
		expect(r.breaks).toEqual([[], []]);
		expect(r.x.every((d) => d === 0)).toBe(true);
		expect(r.t.every((d) => d === 0)).toBe(true);
		expect(r.round.every(Boolean)).toBe(true);
		expect(r.diff).toEqual([null, null, null, null]);
		expect(r.ticks).toBe(true);
		expect(r.counts.every((n) => n > 1)).toBe(true);
		expect(r.ordered).toBe(true);
		expect(r.midnights.length).toBeGreaterThan(20);
		expect(r.midnights.every((s: string) => s === '00:00' || s === '24:00')).toBe(true);
		// the ruler an export draws: the same ticks, labels and places
		expect(r.drawn.length).toBeGreaterThan(3);
		expect(r.mine).toEqual(r.drawn);
		expect(r.at.every(Boolean)).toBe(true);
		expect(r.bad).toEqual([0, 0, 0]);
	});

	test('ordered: the distinct times, breaks and thinned ticks match the chart, in New York', async ({ h }) => {
		const doc = timeline();
		doc.entities.push({ id: 'e4', kind: 'event', x: 0, y: 480, width: 180, height: 60, start: T0 + 200 * DAY, label: 'Much later' });
		const axis = { mode: 'ordered', scale: 90 };
		await mountTimed(h, doc, { timeAxis: axis });
		const r = await compare(h, axis);
		expect(r.same).toBe(true);
		expect(r.fields).toEqual([true, true, true, ZONE, ZONE]);
		// e1, e2 (start only: ordered), e3, e4, the line's two ends and the link end's t
		expect(r.times).toEqual([true, 7]);
		const [pub, live] = r.breaks as { x: number; from: number; to: number }[][];
		expect(pub).toEqual(live);
		expect(pub.length).toBe(1);
		expect([pub[0].from, pub[0].to]).toEqual([T0 + 12 * DAY, T0 + 200 * DAY]);
		expect(pub[0].x).toBe(5.5 * 90);
		expect(r.x.every((d) => d === 0)).toBe(true);
		expect(r.t.every((d) => d === 0)).toBe(true);
		expect(r.round.every(Boolean)).toBe(true);
		expect(r.ticks).toBe(true);
		expect(r.ordered).toBe(true);
		expect(r.drawn.length).toBeGreaterThan(1);
		expect(r.mine).toEqual(r.drawn);
		expect(r.at.every(Boolean)).toBe(true);
	});

	test('ontimescale reports the scale once mounted and whenever it changes, null without an axis; the method returns the same object', async ({ h }) => {
		await mountTimed(h, timeline(), { timeAxis: { mode: 'proportional' } });
		const first = (await h.events('timescale')).map((e) => e.args[0]);
		expect(first.length).toBe(1);
		expect(first[0]).toMatchObject({ mode: 'proportional', origin: T0 - DAY, timeZone: ZONE });
		// a remote edit that places nothing differently reports nothing
		await h.set('remote', [{ op: 'set', id: 'e1', type: 'entity', patch: { label: 'Renamed' } }]);
		await h.settle(30);
		expect((await h.events('timescale')).length).toBe(1);
		// a new earliest time, a new zone, a new axis: each a new scale
		await h.set('remote', [{ op: 'set', id: 'L', type: 'entity', patch: { start: T0 - 2 * DAY } }]);
		await expect.poll(async () => (await lastScale(h))?.origin).toBe(T0 - 2 * DAY);
		await h.set('timeZone', 'Europe/London');
		await expect.poll(async () => (await lastScale(h))?.timeZone).toBe('Europe/London');
		await h.set('timeAxis', { mode: 'ordered' });
		await expect.poll(async () => (await lastScale(h))?.mode).toBe('ordered');
		const same = await h.page.evaluate(() => (window as any).__h.call('scales').at(-1) === (window as any).__h.call('timeScale'));
		expect(same).toBe(true);
		await h.set('timeAxis', null);
		await expect.poll(() => lastScale(h)).toBeNull();
		expect(await call(h, 'timeScale')).toBeNull();
	});

	test('timeScale() on its own: defaults, a bad axis or zone, no items; the default measure', async ({ h }) => {
		await mountTimed(h, timeline(), {});
		const r = await h.page.evaluate(
			([day, t0]) => {
				const { timeScale, defaultMeasure } = (window as any).__h.lib.networkTimescale;
				const a = timeScale({ mode: 'proportional' }, { entities: [{ id: 'e', kind: 'event', x: 0, y: 0, start: t0 }, { id: 'f', kind: 'event', x: 0, y: 0, start: t0 + 10 * day }] });
				const none = timeScale(null, {});
				const zone = timeScale({ mode: 'ordered' }, { links: [{ id: 'k', from: { id: 'L', t: t0 }, to: 'x' }] }, { timeZone: 'Not/AZone' });
				const frozen = Object.isFrozen(a) && Object.isFrozen(a.times) && Object.isFrozen(a.breaks);
				return {
					a: [a.mode, a.origin === t0, a.scale * 10 * day, a.x(t0 + 5 * day), a.timeZone],
					none: [none.mode, none.origin, none.times.length],
					zone: [zone.mode, zone.timeZone, zone.times.length, zone.x(t0)],
					ticks: a.ticks(0, 2000, 1).length > 2,
					frozen,
					measure: defaultMeasure('00:00') > 0
				};
			},
			[DAY, T0] as const
		);
		expect(r.a).toEqual(['proportional', true, 2000, 1000, undefined]);
		expect(r.none).toEqual(['proportional', 0, 0]);
		expect(r.zone).toEqual(['ordered', undefined, 1, 0]);
		expect(r.ticks).toBe(true);
		expect(r.frozen).toBe(true);
		expect(r.measure).toBe(true);
	});
});

test.describe('fit counts links', () => {
	type Box = { x: number; y: number; width: number; height: number };
	/** A box entity with a tall labelled loop above it, and a fan of two links to a second box, one bowed far out below. */
	const chart = () => ({
		entities: [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 40, label: 'A' },
			{ id: 'b', kind: 'box', x: 400, y: 0, width: 120, height: 40, label: 'B' },
			{ id: 'c', kind: 'box', x: 900, y: 600, width: 60, height: 40, label: 'C' }
		],
		links: [
			{ id: 'loop', from: 'a', to: 'a', lane: 6, direction: 'forward', label: 'a loop with a long label, wider than its entity' },
			{ id: 'p1', from: 'a', to: 'b' },
			{ id: 'p2', from: 'a', to: 'b', lane: -8, label: 'bowed' }
		]
	});
	/** The chart rectangle on screen. */
	const shown = async (h: Harness): Promise<Box> => {
		const v = await h.val('viewport');
		const size = (await h.stage.locator('.trn').boundingBox())!;
		return { x: v.x, y: v.y, width: size.width / v.zoom, height: size.height / v.zoom };
	};
	/** The content an export measures (its viewBox less the margin, a unit either way for rounding). */
	const content = async (h: Harness, options: Record<string, unknown> = {}): Promise<Box> => {
		const res = (await call(h, 'exportSvg', options)) as { value: string };
		const [x, y, width, height] = /viewBox="([^"]+)"/.exec(res.value)![1].split(' ').map(Number);
		return { x: x + 24, y: y + 24, width: width - 48, height: height - 48 };
	};
	const inside = (inner: Box, outer: Box) => inner.x >= outer.x - 1 && inner.y >= outer.y - 1 && inner.x + inner.width <= outer.x + outer.width + 1 && inner.y + inner.height <= outer.y + outer.height + 1;

	test('the whole chart: loops, curves, arrowheads and link labels outside the entities are in view, as the export bounds them', async ({ h }) => {
		await mountApp(h, {}, { ...chart(), viewport: { x: 0, y: 0, zoom: 1 }, emphasis: {} });
		const all = await content(h);
		await call(h, 'fit', undefined, { animate: false, padding: 0 });
		const view = await shown(h);
		expect(inside(all, view)).toBe(true);
		// without the links the content is smaller: the loop and its label stick out above, the bowed link below
		await h.set('links', []);
		await h.settle(30);
		const bare = await content(h);
		expect(all.y).toBeLessThan(bare.y - 60);
		expect(all.x).toBeLessThan(bare.x - 20);
		await call(h, 'fit', undefined, { animate: false, padding: 0 });
		expect(inside(all, await shown(h))).toBe(false);
	});

	test('a selection: its entities and the links between them, as a selection export; a link named on its own counts too', async ({ h }) => {
		await mountApp(h, {}, { ...chart(), viewport: { x: 0, y: 0, zoom: 1 }, emphasis: {} });
		await h.set('selection', ['a']);
		const sel = await content(h, { scope: 'selection' });
		await call(h, 'fit', ['a'], { animate: false, padding: 0 });
		const view = await shown(h);
		expect(inside(sel, view)).toBe(true);
		// the loop is in it: far above the box, and its label wider than it
		expect(sel.y).toBeLessThan(-80);
		expect(sel.width).toBeGreaterThan(200);
		// a and b: the bowed link between them too
		await h.set('selection', ['a', 'b']);
		const ab = await content(h, { scope: 'selection' });
		await call(h, 'fit', ['a', 'b'], { animate: false, padding: 0 });
		expect(inside(ab, await shown(h))).toBe(true);
		expect(ab.y + ab.height).toBeGreaterThan(100);
		// a link alone: its own path
		await call(h, 'fit', ['p2'], { animate: false, padding: 0 });
		const link = await shown(h);
		expect(link.y + link.height).toBeGreaterThan(100);
		expect(link.x + link.width).toBeLessThan(900);
		// hidden and unknown ids: nothing to fit, the view stays
		await h.set('emphasis', { hidden: ['c'] });
		const before = await h.val('viewport');
		await call(h, 'fit', ['c', 'nothing'], { animate: false });
		expect(await h.val('viewport')).toEqual(before);
	});
});
