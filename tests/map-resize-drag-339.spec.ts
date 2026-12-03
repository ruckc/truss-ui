import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #339: an app that changes its layout in reaction to `onselect` or an edit (a pane opening beside or below the map) resizes the map in
 * the middle of a gesture. During an edit drag, a draw or a held press, the resize keeps the map coordinate under the pointer where it
 * was (the view moves by the difference), so the dragged feature stays under the pointer and its saved geometry is the pointer's move.
 * With no gesture, OpenLayers' own `updateSize` (the centre stays) applies at once, as before.
 */
const GEO = {
	type: 'FeatureCollection',
	features: [
		{ type: 'Feature', id: 'pt', properties: { name: 'Pin' }, geometry: { type: 'Point', coordinates: [-8, 4] } },
		{ type: 'Feature', id: 'zone', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[2, 2], [8, 2], [8, 7], [2, 7], [2, 2]]] } }
	]
};
const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	onselect: "(ev) => (s) => ev('select', s && s.id)",
	onmodifyend: "(ev) => (e) => ev('modify', { coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous) })",
	onmoveend: "(ev) => (e) => ev('move', { coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous) })",
	ondrawend: "(ev) => (e) => ev('draw', e.feature.geometry.coordinates)"
};
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], featurePopup: false, geojson: GEO };
const mount = async (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = { editSelected: true }) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, ...combo }, { props: { ...PROPS, ...props }, fns: FNS, bind: ['selected'] });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** The client position of a lon/lat, in the map as it is now. */
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getViewport().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
/** The lon/lat under a client position, in the map as it is now. */
const lonLatAt = (h: Harness, x: number, y: number) =>
	h.page.evaluate(([x, y]) => {
		const m = (window as any).__api.map, r = m.getViewport().getBoundingClientRect();
		return (window as any).__h.lib.mapUtil.unproject(...m.getCoordinateFromPixel([x - r.left, y - r.top])) as number[];
	}, [x, y] as const);
const res = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getView().getResolution() as number);
const size = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getSize() as number[]);
const viewportH = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getViewport().offsetHeight as number);
const viewCenter = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getView().getCenter() as number[]);
/** The map shrinks to 260px tall (its container's height, as a pane opening below it would do). */
const shrink = (h: Harness, o: { now?: { x: number; y: number }; api?: boolean } = {}) =>
	h.page.evaluate(([now, api]) => {
		(document.querySelector('#stage .trm') as HTMLElement).style.height = '260px';
		// the pointer event that comes in before the ResizeObserver has run (it sees the new layout, OpenLayers the old size)
		if (now) window.dispatchEvent(new PointerEvent('pointermove', { clientX: now.x, clientY: now.y }));
		if (api) (window as any).__api.updateSize();
	}, [o.now ?? null, !!o.api] as const);
/** The planar move between two lon/lat positions, in pixels at resolution `r` (x right, y down). */
const pxMove = (h: Harness, a: number[], b: number[], r: number) =>
	h.page.evaluate(([a, b, r]) => {
		const u = (window as any).__h.lib.mapUtil, p0 = u.project(a[0], a[1]), p1 = u.project(b[0], b[1]);
		return [(p1[0] - p0[0]) / r, -(p1[1] - p0[1]) / r];
	}, [a, b, r] as const);
/** A press at `p`, a drag of +60, +40 in 12 steps with the map shrinking halfway (`during`), then the release. */
const dragShrinking = async (h: Harness, p: { x: number; y: number }, during: (at: { x: number; y: number }) => Promise<unknown>) => {
	await h.page.mouse.move(p.x, p.y);
	await h.page.mouse.down();
	for (let i = 1; i <= 12; i++) {
		const at = { x: p.x + (60 * i) / 12, y: p.y + (40 * i) / 12 };
		await h.page.mouse.move(at.x, at.y);
		if (i === 6) { await during(at); await h.settle(50); }
	}
	await h.page.mouse.up();
	await h.settle(400);
	return { x: p.x + 60, y: p.y + 40 };
};
const last = async (h: Harness, name: string) => (await h.events(name)).at(-1)!.args[0] as any;
const close = (a: number[], b: number[], tol = 1) => { expect(Math.abs(a[0] - b[0])).toBeLessThanOrEqual(tol); expect(Math.abs(a[1] - b[1])).toBeLessThanOrEqual(tol); };

test.describe('#339 a resize during a gesture', () => {
	test('a press-drag on a point with the map shrinking mid-drag: the saved move is the pointer move, and the map has its new size', async ({ h }) => {
		await mount(h);
		const r = await res(h);
		expect((await size(h))[1]).toBe(await viewportH(h));
		const end = await dragShrinking(h, await pixelOf(h, -8, 4), (at) => shrink(h, { now: at }));
		const mv = await last(h, 'move');
		close(await pxMove(h, mv.previous[0].coordinates, mv.coords[0], r), [60, 40]);
		// the point is under the pointer that let go of it
		const p = await pixelOf(h, mv.coords[0][0], mv.coords[0][1]);
		close([p.x, p.y], [end.x, end.y]);
		const s = await size(h);
		expect(s[1]).toBeLessThan(300);
		expect(s[1]).toBe(await viewportH(h));
		expect((await h.events('select')).length).toBe(1);
	});

	test('a polygon body translate and a vertex modify, with the map shrinking mid-drag (and the app calling updateSize)', async ({ h }) => {
		await mount(h, { selected: 'zone' });
		const r = await res(h);
		await dragShrinking(h, await pixelOf(h, 4, 4), () => shrink(h, { api: true }));
		const mv = await last(h, 'move');
		close(await pxMove(h, mv.previous[0].coordinates[0][0], mv.coords[0][0][0], r), [60, 40]);
		close(await pxMove(h, mv.previous[0].coordinates[0][2], mv.coords[0][0][2], r), [60, 40]);
		expect((await size(h))[1]).toBe(await viewportH(h));
		// back to 400px tall, then a vertex drag that shrinks it again
		await h.page.evaluate(() => { (document.querySelector('#stage .trm') as HTMLElement).style.height = '400px'; });
		await h.settle(200);
		const v = mv.coords[0][0][2] as number[]; // the moved (8, 7) corner
		const end = await dragShrinking(h, await pixelOf(h, v[0], v[1]), () => shrink(h));
		const md = await last(h, 'modify');
		close(await pxMove(h, md.previous[0].coordinates[0][2], md.coords[0][0][2], r), [60, 40]);
		const p = await pixelOf(h, md.coords[0][0][2][0], md.coords[0][0][2][1]);
		close([p.x, p.y], [end.x, end.y]);
		// the other corners stayed
		expect(md.coords[0][0][0]).toEqual(md.previous[0].coordinates[0][0]);
		expect((await size(h))[1]).toBeLessThan(300);
	});

	test('a draw with the map shrinking after its first vertex: every vertex lands where it was clicked, and stays under it', async ({ h }) => {
		await mount(h, { drawMode: 'LineString', snap: false }, {});
		const c = await pixelOf(h, 0, 0);
		const clicks = [{ x: c.x - 80, y: c.y - 60 }, { x: c.x + 20, y: c.y - 20 }, { x: c.x + 90, y: c.y + 30 }];
		const want: number[][] = [];
		for (const [i, p] of clicks.entries()) {
			want.push(await lonLatAt(h, p.x, p.y));
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.click(p.x, p.y);
			await h.settle(300);
			if (i === 0) {
				await shrink(h);
				await h.settle(100);
				expect((await size(h))[1]).toBeLessThan(300);
				// the first vertex is still under the place it was clicked
				const v = await pixelOf(h, want[0][0], want[0][1]);
				close([v.x, v.y], [clicks[0].x, clicks[0].y]);
			}
		}
		await h.page.evaluate(() => (window as any).__api.finishDrawing());
		await h.settle(100);
		const got = (await last(h, 'draw')) as number[][];
		expect(got.length).toBe(3);
		const r = await res(h);
		for (let i = 0; i < 3; i++) close(await pxMove(h, want[i], got[i], r), [0, 0]);
	});

	test('a resize with no gesture applies at once, and keeps the centre', async ({ h }) => {
		await mount(h);
		const c0 = await viewCenter(h);
		await shrink(h);
		await expect.poll(async () => (await size(h))[1]).toBe(await viewportH(h));
		expect((await size(h))[1]).toBeLessThan(300);
		close(await viewCenter(h), c0, 1e-6);
	});

	test('refitOnResize: a resize mid-drag refits after the release, not under the pointer', async ({ h }) => {
		await mount(h, { refitOnResize: true });
		const r0 = await res(h);
		let mid = 0;
		await dragShrinking(h, await pixelOf(h, -8, 4), async () => { await shrink(h); await h.settle(80); mid = await res(h); });
		expect(mid).toBe(r0); // no refit while the press was held
		await expect.poll(() => res(h)).not.toBe(r0); // the refit of the smaller map, after the release
		const mv = await last(h, 'move');
		close(await pxMove(h, mv.previous[0].coordinates, mv.coords[0], r0), [60, 40]);
	});
});
