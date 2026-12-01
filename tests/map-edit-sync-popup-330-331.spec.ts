import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #330: under `editSelected`, data replaced during a vertex or body drag (the map's `geojson`, or a `layers` entry) waits for the drag's end
 * event, then the latest data is applied and the editing rebinds to the new feature with the same id (or ends when it is gone).
 * #331: an editable selection's popup does not auto-pan between a press and a drag (it waits for the release, and a drag skips it), and a
 * point's popup sits above its marker (radius, stroke and halo, from the resolved style).
 */

const pt = (id: string, lon: number, lat: number, name = id) => ({ type: 'Feature', id, properties: { name }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const ln = (coords: number[][], name = 'Road') => ({ type: 'Feature', id: 'ln', properties: { name }, geometry: { type: 'LineString', coordinates: coords } });
const fc = (...features: object[]) => ({ type: 'FeatureCollection', features });
const LINE = [[-6, -4], [0, -4], [6, -4]];
const GEO = fc(pt('pt', -8, 4, 'Pin'), ln(LINE));
const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	onselect: "(ev) => (s) => ev('select', s && s.id)",
	onmodifyend: "(ev) => (e) => ev('modify', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })",
	onmoveend: "(ev) => (e) => ev('move', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })"
};
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], featurePopup: false };
const mount = async (h: Harness, props: Record<string, unknown> = {}, o: { bind?: string[]; fns?: Record<string, string>; combo?: Record<string, unknown> } = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, editSelected: true, ...o.combo }, { props: { ...PROPS, geojson: GEO, ...props }, fns: o.fns ?? FNS, bind: ['selected', ...(o.bind ?? [])] });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const clickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.page.mouse.move(p.x, p.y); await h.page.mouse.click(p.x, p.y); await h.settle(450); };
/** Press at lon/lat and move part of the way: the drag is in progress when this returns. */
const press = async (h: Harness, lon: number, lat: number, dx: number, dy: number) => {
	const p = await pixelOf(h, lon, lat);
	await h.page.mouse.move(p.x, p.y);
	await h.page.mouse.down();
	await h.page.mouse.move(p.x + dx, p.y + dy, { steps: 6 });
	return p;
};
const drag = async (h: Harness, lon: number, lat: number, dx: number, dy: number) => {
	const p = await press(h, lon, lat, dx, dy);
	await h.page.mouse.move(p.x + dx * 1.5, p.y + dy * 1.5, { steps: 3 });
	await h.page.mouse.up();
	await h.settle(350);
};
/** The layer holding the feature: the map's own GeoJSON (zIndex 10), or the `layers` entry `layer`. */
const featureOf = `(id, layer) => { const api = window.__api; const l = layer ? api.layer(layer) : api.map.getAllLayers().find((x) => x.getZIndex() === 10); return l.getSource().getFeatureById(id); }`;
/** A feature's lon/lat coordinates and name, and whether it is the object remembered with `mark`. */
const info = (h: Harness, id: string, layer?: string) =>
	h.page.evaluate(([id, layer, fo]) => {
		const f = eval(fo)(id, layer);
		if (!f) return null;
		const g = f.getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
		const round = (v: any): any => (Array.isArray(v) ? v.map(round) : Math.round(v * 1000) / 1000);
		return { coords: round(g.getCoordinates()), name: f.get('name'), same: f === (window as any).__mark };
	}, [id, layer, featureOf] as const);
const mark = (h: Harness, id: string, layer?: string) => h.page.evaluate(([id, layer, fo]) => { (window as any).__mark = eval(fo)(id, layer); }, [id, layer, featureOf] as const);
const interactions = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getInteractions().getLength());
const center = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().center as [number, number]);
const select = async (h: Harness, layer: string | null, id: string | null) => { await h.page.evaluate(([l, i]) => (window as any).__api.select(l, i), [layer, id] as const); await h.settle(250); };
const lastArg = async (h: Harness, name: string) => (await h.events(name)).at(-1)?.args[0] as any;
const baseOf = async (h: Harness) => { await mount(h, { geojson: undefined }); return interactions(h); };

test.describe('#330 data replaced while editing', () => {
	test('mid body drag: the dragged feature stays until release, then the latest data applies and the editing rebinds', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await clickAt(h, -8, 4);
		expect(await h.val('selected')).toBe('pt');
		await mark(h, 'pt');
		const p = await press(h, -8, 4, 30, 0);
		// two remote updates arrive during the drag: neither is applied yet, the dragged feature is still the one on the map
		await h.set('geojson', fc(pt('pt', -9, 5, 'Remote 1'), ln(LINE)));
		await h.settle(80);
		await h.set('geojson', fc(pt('pt', -10, 6, 'Remote 2'), ln(LINE)));
		await h.settle(80);
		let i = (await info(h, 'pt'))!;
		expect(i.same).toBe(true);
		expect(i.name).toBe('Pin');
		expect(i.coords[0]).toBeGreaterThan(-8);
		await h.page.mouse.move(p.x + 50, p.y, { steps: 3 });
		i = (await info(h, 'pt'))!;
		expect(i.same).toBe(true);
		expect(i.coords[0]).toBeGreaterThan(-7);
		await h.page.mouse.up();
		await h.settle(350);
		// the end event went out first (from the old feature), then the latest data applied
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pt']);
		expect(mv.previous).toEqual([{ type: 'Point', coordinates: [-8, 4] }]);
		i = (await info(h, 'pt'))!;
		expect(i).toEqual({ coords: [-10, 6], name: 'Remote 2', same: false });
		expect(await h.val('selected')).toBe('pt');
		expect(await interactions(h)).toBe(base + 1);
		// the editing is on the new feature: a drag moves it from where the data put it
		await drag(h, -10, 6, 40, 0);
		expect((await lastArg(h, 'move')).previous).toEqual([{ type: 'Point', coordinates: [-10, 6] }]);
		expect(((await info(h, 'pt'))!.coords as number[])[0]).toBeGreaterThan(-9);
		expect(h.errors).toEqual([]);
	});

	test('mid vertex drag: the line keeps its handles until release; then the latest data and a new feature to edit', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await select(h, null, 'ln');
		expect(await interactions(h)).toBe(base + 2);
		await mark(h, 'ln');
		await press(h, 0, -4, 0, -30);
		await h.set('geojson', fc(pt('pt', -8, 4), ln([[-6, -6], [0, -6], [6, -6], [8, -2]], 'Remote')));
		await h.settle(120);
		const mid = (await info(h, 'ln'))!;
		expect(mid.same).toBe(true);
		expect((mid.coords as number[][])[1][1]).toBeGreaterThan(-4); // the vertex follows the pointer on the original feature
		await h.page.mouse.up();
		await h.settle(350);
		expect((await lastArg(h, 'modify')).previous).toEqual([{ type: 'LineString', coordinates: LINE }]);
		expect(await info(h, 'ln')).toEqual({ coords: [[-6, -6], [0, -6], [6, -6], [8, -2]], name: 'Remote', same: false });
		expect(await interactions(h)).toBe(base + 2);
		// the handles are the new feature's: its fourth vertex drags
		await drag(h, 8, -2, 0, 30);
		const mod = await lastArg(h, 'modify');
		expect(mod.previous[0].coordinates).toHaveLength(4);
		expect(mod.coords[0][3][1]).toBeLessThan(-2.5);
		expect(h.errors).toEqual([]);
	});

	test('the app writes the edit back in onmoveend: the held remote data is applied after it, so the edit is kept', async ({ h }) => {
		const fns = {
			...FNS,
			onmoveend: `(ev) => (e) => { ev('move', e.features[0].id); const g = window.__latest; window.__h.set('geojson', { ...g, features: g.features.map((f) => f.id === e.features[0].id ? { ...f, geometry: e.features[0].feature.geometry } : f) }); }`
		};
		await mount(h, {}, { bind: ['geojson'], fns });
		await clickAt(h, -8, 4);
		await press(h, -8, 4, 40, 0);
		const remote = fc(pt('pt', -8, 4, 'Renamed remotely'), ln(LINE));
		await h.page.evaluate((g) => { (window as any).__latest = g; }, remote);
		await h.set('geojson', remote);
		await h.settle(80);
		await h.page.mouse.up();
		await h.settle(350);
		const i = (await info(h, 'pt'))!;
		expect(i.name).toBe('Renamed remotely');
		expect((i.coords as number[])[0]).toBeGreaterThan(-7.5);
		expect(await h.val('selected')).toBe('pt');
		expect(h.errors).toEqual([]);
	});

	test('a layers entry replaced mid drag: held, then applied with the editing rebound; the layer events name it', async ({ h }) => {
		const base = await baseOf(h);
		const L = (lon: number, name: string) => [{ id: 'a', editable: true, geojson: fc(pt('a1', lon, 0, name)) }];
		await mount(h, { geojson: undefined, layers: L(-4, 'One') }, { combo: { editSelected: false }, bind: ['layers'] });
		await clickAt(h, -4, 0);
		expect(await h.val('selected')).toBe('a1');
		await mark(h, 'a1', 'a');
		await press(h, -4, 0, 30, 0);
		await h.set('layers', L(-2, 'Two'));
		await h.settle(80);
		await h.set('layers', L(-1, 'Three'));
		await h.settle(80);
		expect((await info(h, 'a1', 'a'))!.same).toBe(true);
		await h.page.mouse.up();
		await h.settle(350);
		expect(await lastArg(h, 'move')).toMatchObject({ ids: ['a1'], layer: 'a' });
		expect(await info(h, 'a1', 'a')).toEqual({ coords: [-1, 0], name: 'Three', same: false });
		expect(await interactions(h)).toBe(base + 1);
		await drag(h, -1, 0, 30, 0);
		expect((await lastArg(h, 'move')).previous).toEqual([{ type: 'Point', coordinates: [-1, 0] }]);
		expect(h.errors).toEqual([]);
	});

	test('a replacement that removes the edited feature ends the editing and clears the selection (mid drag, or not)', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await clickAt(h, -8, 4);
		await press(h, -8, 4, 30, 0);
		await h.set('geojson', fc(ln(LINE)));
		await h.settle(80);
		expect(await info(h, 'pt')).not.toBeNull(); // still there while dragged
		await h.page.mouse.up();
		await h.settle(350);
		expect(await info(h, 'pt')).toBeNull();
		expect(await h.val('selected')).toBeUndefined();
		expect(await lastArg(h, 'select')).toBeNull();
		expect(await interactions(h)).toBe(base);
		// no drag: the line is edited, then the data drops it
		await select(h, null, 'ln');
		expect(await interactions(h)).toBe(base + 2);
		await h.set('geojson', fc(pt('pt', -8, 4)));
		await h.settle(250);
		expect(await h.val('selected')).toBeUndefined();
		expect(await interactions(h)).toBe(base);
		await expect(h.stage.locator('.trm .popup').first()).toBeHidden();
		expect(h.errors).toEqual([]);
	});

	test('a replacement with no drag in progress rebinds the editing to the new feature at once', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await clickAt(h, -8, 4);
		await mark(h, 'pt');
		await h.set('geojson', fc(pt('pt', -6, 2, 'Moved remotely'), ln(LINE)));
		await h.settle(250);
		expect(await info(h, 'pt')).toEqual({ coords: [-6, 2], name: 'Moved remotely', same: false });
		expect(await h.val('selected')).toBe('pt');
		expect(await interactions(h)).toBe(base + 1);
		await drag(h, -6, 2, 0, -30);
		expect((await lastArg(h, 'move')).previous).toEqual([{ type: 'Point', coordinates: [-6, 2] }]);
		expect(h.errors).toEqual([]);
	});

	test('the selection changed mid drag: the editing lets go, and the held data applies without waiting for the release', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await clickAt(h, -8, 4);
		await press(h, -8, 4, 30, 0);
		await h.set('geojson', fc(pt('pt', -9, 5, 'Later'), ln(LINE)));
		await h.settle(80);
		await h.set('selected', undefined);
		await h.settle(200);
		expect(await interactions(h)).toBe(base);
		expect(await info(h, 'pt')).toMatchObject({ coords: [-9, 5], name: 'Later' });
		await h.page.mouse.up();
		await h.settle(200);
		expect(h.errors).toEqual([]);
	});
});

test.describe('#331 selection popup', () => {
	// a point near the top edge: its popup needs a pan to show whole
	const TOP = (editable: boolean) => [{ id: 'a', editable, geojson: fc(pt('a1', 0, 7.6, 'Top')) }];
	const popup = (h: Harness) => h.stage.locator('.trm .popup:not([hidden]) .card').first();

	test('an editable selection does not pan between the press and the drag; a drag skips the pan', async ({ h }) => {
		await mount(h, { geojson: undefined, layers: TOP(true), featurePopup: undefined }, { combo: { editSelected: false } });
		const c0 = await center(h);
		const p = await pixelOf(h, 0, 7.6);
		await h.page.mouse.move(p.x, p.y);
		await h.page.evaluate(() => (window as any).__api.select('a', 'a1'));
		await h.page.mouse.down();
		await h.settle(500); // past the wait for a press: the pointer is still down, so no pan
		await expect(popup(h)).toBeVisible();
		expect(await center(h)).toEqual(c0);
		await h.page.mouse.move(p.x + 40, p.y + 20, { steps: 6 });
		expect(await center(h)).toEqual(c0);
		await h.page.mouse.up();
		await h.settle(500);
		expect(await center(h)).toEqual(c0); // the drag skipped it
		expect(await lastArg(h, 'move')).toMatchObject({ ids: ['a1'], layer: 'a' });
		expect(h.errors).toEqual([]);
	});

	test('a press with no drag: the pan waits for the release; with no press it comes on its own', async ({ h }) => {
		await mount(h, { geojson: undefined, layers: TOP(true), featurePopup: undefined }, { combo: { editSelected: false } });
		const c0 = await center(h);
		const p = await pixelOf(h, 0, 7.6);
		await h.page.mouse.move(p.x, p.y);
		await h.page.evaluate(() => (window as any).__api.select('a', 'a1'));
		await h.page.mouse.down();
		await h.settle(500);
		expect(await center(h)).toEqual(c0);
		await h.page.mouse.up();
		await h.settle(150);
		await expect.poll(async () => (await center(h))[1]).toBeGreaterThan(c0[1] + 0.2);
		// a fresh selection with no press pans after the short wait
		await select(h, null, null);
		await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0] }));
		await h.settle(100);
		await h.page.evaluate(() => (window as any).__api.select('a', 'a1'));
		await h.settle(100);
		expect((await center(h))[1]).toBeCloseTo(0, 3);
		await expect.poll(async () => (await center(h))[1]).toBeGreaterThan(0.2);
		// a layer that is not editable pans at once, as before
		await mount(h, { geojson: undefined, layers: TOP(false), featurePopup: undefined }, { combo: { editSelected: false } });
		await h.page.evaluate(() => (window as any).__api.select('a', 'a1'));
		await h.settle(150);
		expect((await center(h))[1]).toBeGreaterThan(0.2);
		expect(h.errors).toEqual([]);
	});

	/** The rendered marker's reach from its centre (largest image radius plus half its stroke), from the resolved style. */
	const reach = (h: Harness, id: string, layer?: string) =>
		h.page.evaluate(([id, layer, fo]) => {
			const api = (window as any).__api, f = eval(fo)(id, layer), l = layer ? api.layer(layer) : api.map.getAllLayers().find((x: any) => x.getZIndex() === 10);
			const st = [l.getStyleFunction()(f, api.map.getView().getResolution())].flat();
			return Math.max(...st.map((s: any) => { const i = s.getImage(); return i ? i.getRadius() + (i.getStroke()?.getWidth() ?? 0) / 2 : 0; }));
		}, [id, layer, featureOf] as const);
	const bottomAbove = async (h: Harness, lon: number, lat: number, r: number, card = popup(h)) => {
		const box = (await card.boundingBox())!;
		const p = await pixelOf(h, lon, lat);
		expect(box.y + box.height).toBeLessThan(p.y - r);
		expect(box.y + box.height + 8).toBeLessThanOrEqual(p.y - r); // the arrow clears it too
	};

	test("a point's popup sits above its marker and halo; openPopup on the selected point does too", async ({ h }) => {
		const fns = { ...FNS, onselect: "(ev) => (s) => { ev('select', s && s.id); }" };
		await mount(h, { geojson: fc(pt('pt', 0, 0, 'Pin'), ln(LINE)), featurePopup: undefined }, { fns, combo: { editSelected: false } });
		await select(h, null, 'pt');
		await expect(popup(h)).toBeVisible();
		const r = await reach(h, 'pt');
		expect(r).toBeGreaterThan(12); // the selection halo
		await bottomAbove(h, 0, 0, r);
		// openPopup at the selected point's lon/lat takes the same offset; elsewhere the plain 16px
		const offsets = () => h.page.evaluate(() => (window as any).__api.map.getOverlays().getArray().map((o: any) => o.getOffset()[1]));
		await h.page.evaluate(() => { const d = document.createElement('p'); d.textContent = 'App'; (window as any).__api.openPopup([0, 0], { content: d, focus: false, autoPan: false }); });
		await h.settle(150);
		const app = h.stage.locator('.trm .popup:not([hidden]) .card.app');
		await expect(app).toBeVisible();
		await bottomAbove(h, 0, 0, r, app);
		await h.page.evaluate(() => { const d = document.createElement('p'); d.textContent = 'App'; (window as any).__api.openPopup([3, 3], { content: d, focus: false, autoPan: false }); });
		await h.settle(150);
		expect(await offsets()).toContain(-16);
		await h.page.evaluate(() => (window as any).__api.closePopup());
		// a shape keeps the plain offset
		await select(h, null, 'ln');
		expect((await offsets()).filter((v: number) => v !== -14)).toEqual([-16, -16]);
		expect(h.errors).toEqual([]);
	});

	test('a marker, a layer point and a feature with its own style (no image: a fallback) clear their marks', async ({ h }) => {
		await mount(h, { geojson: undefined, markers: [{ id: 'm1', lon: 0, lat: 0, label: 'M' }], layers: [{ id: 'a', geojson: fc(pt('a1', 4, -2, 'A'), pt('a2', -4, -2, 'B')) }], featurePopup: undefined }, { combo: { editSelected: false } });
		await select(h, null, 'm1');
		await expect(popup(h)).toBeVisible();
		await bottomAbove(h, 0, 0, 14); // the selected marker's halo
		await select(h, 'a', 'a1');
		await bottomAbove(h, 4, -2, await reach(h, 'a1', 'a'));
		// a feature style of its own wins over the layer's; with no image, the popup keeps a fallback clearance (8px: a 20px offset)
		await h.page.evaluate(() => {
			const l = (window as any).__api.layer('a'), f = l.getSource().getFeatureById('a2'), s = [l.getStyleFunction()(f, 1)].flat()[0];
			f.setStyle(new s.constructor({}));
		});
		await select(h, 'a', 'a2');
		const off = await h.page.evaluate(() => (window as any).__api.map.getOverlays().getArray()[0].getOffset());
		expect(off).toEqual([0, -20]);
		expect(h.errors).toEqual([]);
	});

	test('markerReach reads circles, shapes and icons, with their stroke and scale', async ({ h }) => {
		await mount(h);
		const out = await h.page.evaluate(() => {
			const { markerReach } = (window as any).__h.lib.mapUtil;
			const circle = (r: number, w?: number, sc = 1) => ({ getImage: () => ({ getRadius: () => r, getStroke: () => (w === undefined ? null : { getWidth: () => w }), getScaleArray: () => [sc, sc] }) });
			const icon = (size: number[] | null, sc = 1) => ({ getImage: () => ({ getSize: () => size, getScaleArray: () => [sc, -sc] }) });
			return [
				markerReach(undefined), markerReach([]), markerReach({ getImage: () => null }),
				markerReach(circle(5, 2)), markerReach([circle(5, 2), circle(13)]), markerReach(circle(4, undefined, 2)),
				markerReach(icon([20, 30], 0.5)), markerReach(icon(null))
			];
		});
		expect(out).toEqual([undefined, undefined, undefined, 6, 13, 8, 7.5, 0]);
	});
});
