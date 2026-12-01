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
