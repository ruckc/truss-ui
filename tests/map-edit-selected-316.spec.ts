import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';
import { FR } from '../src/harness/french';

/**
 * #316 (from Ruck Maps): `editSelected`, and `editable` per layer: the selected feature is edited in place with no mode to pick. A point is
 * dragged; a line or polygon shows vertex and "+" midpoint handles (drag a vertex, drag a "+" to insert, drag the body to move, click a
 * vertex to remove it); a drag anywhere else pans; the keyboard nudges, cycles and removes vertices, or raises `ondeleterequest`. Changes
 * report through `onmodifyend` / `onmoveend` with the `previous` geometry.
 */

const GEO = {
	type: 'FeatureCollection',
	features: [
		{ type: 'Feature', id: 'pt', properties: { name: 'Pin' }, geometry: { type: 'Point', coordinates: [-8, 4] } },
		{ type: 'Feature', id: 'ln', properties: { name: 'Road' }, geometry: { type: 'LineString', coordinates: [[-6, -4], [0, -4], [6, -4]] } },
		{ type: 'Feature', id: 'zone', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[2, 2], [8, 2], [8, 7], [2, 7], [2, 2]]] } }
	]
};
const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	onselect: "(ev) => (s) => ev('select', s && s.id)",
	onmodifyend: "(ev) => (e) => ev('modify', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })",
	onmoveend: "(ev) => (e) => ev('move', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })",
	ondeleterequest: "(ev) => (e) => ev('delete', { id: e.id, layer: e.layer, type: e.feature.geometry.type, has: !!e.olFeature })",
	ondrawend: "(ev) => (e) => ev('draw', e.feature.geometry.type)"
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
const drag = async (h: Harness, lon: number, lat: number, dx: number, dy: number) => {
	const p = await pixelOf(h, lon, lat);
	await h.page.mouse.move(p.x, p.y);
	await h.page.mouse.down();
	await h.page.mouse.move(p.x + dx, p.y + dy, { steps: 6 });
	await h.page.mouse.up();
	await h.settle(350);
};
/** A feature's lon/lat coordinates, from whichever layer holds it (the map's own GeoJSON, or the `layers` entry `layer`). */
const coords = (h: Harness, id: string, layer?: string) =>
	h.page.evaluate(([id, layer]) => {
		const api = (window as any).__api;
		const l = layer ? api.layer(layer) : api.map.getAllLayers().find((x: any) => x.getZIndex() === 10);
		const g = l.getSource().getFeatureById(id).getGeometry().clone().transform('EPSG:3857', 'EPSG:4326');
		const round = (v: any): any => (Array.isArray(v) ? v.map(round) : Math.round(v * 1000) / 1000);
		return round(g.getCoordinates());
	}, [id, layer] as const);
const interactions = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getInteractions().getLength());
const center = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().center as [number, number]);
const select = async (h: Harness, layer: string | null, id: string | null) => { await h.page.evaluate(([l, i]) => (window as any).__api.select(l, i), [layer, id] as const); await h.settle(250); };
const lastArg = async (h: Harness, name: string) => (await h.events(name)).at(-1)?.args[0] as any;
const sr = (h: Harness) => h.stage.locator('.sr');
const mapEl = (h: Harness) => h.stage.locator('.trm .map');
/** Interactions of a map with nothing selected (OpenLayers' defaults and the wheel). */
const baseOf = async (h: Harness) => { await mount(h, { geojson: undefined }); return interactions(h); };

test.describe('#316 pointer', () => {
	test('a selected point drags to a new place; onmoveend carries the previous geometry; a click on it moves nothing', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, {}, { bind: ['geojson'] });
		await clickAt(h, -8, 4);
		expect(await h.val('selected')).toBe('pt');
		expect(await interactions(h)).toBe(base + 1); // Translate alone for a point
		await expect(sr(h)).toHaveText(/Pin\. Editable: drag it to move it/);
		// the pointer over the selected feature shows it can be dragged
		const p = await pixelOf(h, -8, 4);
		await h.page.mouse.move(p.x + 1, p.y);
		await expect(mapEl(h)).toHaveCSS('cursor', 'move');
		await drag(h, -8, 4, 45, 0);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pt']);
		expect(mv.layer).toBeUndefined();
		expect(mv.previous).toEqual([{ type: 'Point', coordinates: [-8, 4] }]);
		expect(mv.coords[0][0]).toBeGreaterThan(-7);
		const [lon] = (await coords(h, 'pt')) as number[];
		expect(lon).toBeGreaterThan(-7);
		await expect(sr(h)).toHaveText('Moved');
		// the app saves the edit into its geojson: the selection resyncs onto the new feature, still editable, and "Moved" is not talked over
		await h.set('geojson', { ...GEO, features: GEO.features.map((f) => (f.id === 'pt' ? { ...f, geometry: { type: 'Point', coordinates: mv.coords[0] } } : f)) });
		await h.settle(250);
		await expect(sr(h)).toHaveText('Moved');
		expect(await interactions(h)).toBe(base + 1);
		expect(await h.val('selected')).toBe('pt');
		// a press and release in place is no move
		const n = (await h.events('move')).length;
		const q = await pixelOf(h, lon, 4);
		await h.page.mouse.move(q.x, q.y);
		await h.page.mouse.down();
		await h.page.mouse.up();
		await h.settle(450);
		expect(await h.events('move')).toHaveLength(n);
		expect(h.errors).toEqual([]);
	});

	test('a drag on the empty map, or on a feature that is not editable, pans and moves nothing', async ({ h }) => {
		await mount(h, { layers: [{ id: 'ro', editable: false, geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'r1', properties: {}, geometry: { type: 'LineString', coordinates: [[-6, -8], [6, -8]] } }] } }] });
		await clickAt(h, -8, 4);
		const pt = await coords(h, 'pt'), ln = await coords(h, 'ln');
		const c0 = await center(h);
		await drag(h, -3, -8, 60, 30); // a read-only layer's line
		const c1 = await center(h);
		expect(c1[0]).toBeLessThan(c0[0] - 1);
		await drag(h, -3, 10, -40, 0); // empty map (the view moved: lon -3 is now further left)
		expect((await center(h))[0]).toBeGreaterThan(c1[0] + 1);
		expect(await coords(h, 'pt')).toEqual(pt);
		expect(await coords(h, 'ln')).toEqual(ln);
		expect(await h.events('move')).toEqual([]);
		expect(await h.events('modify')).toEqual([]);
		expect(await h.val('selected')).toBe('pt');
		await expect(mapEl(h)).not.toHaveCSS('cursor', 'move');
		// #335: a drag on another editable feature selects it on the press and moves it
		await drag(h, -3, -4, 0, 30);
		expect(await h.val('selected')).toBe('ln');
		expect((await lastArg(h, 'move')).ids).toEqual(['ln']);
		expect(await coords(h, 'pt')).toEqual(pt);
	});

	test('a selected line: drag a vertex, drag a "+" to insert one, click a vertex to remove it, never below two', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h);
		await clickAt(h, -3, -4.05);
		expect(await h.val('selected')).toBe('ln');
		expect(await interactions(h)).toBe(base + 2); // Translate and Modify
		await expect(sr(h)).toHaveText(/Road\. Editable: drag a vertex/);
		// drag the middle vertex up
		await drag(h, 0, -4, 0, -40);
		let mod = await lastArg(h, 'modify');
		expect(mod.ids).toEqual(['ln']);
		expect(mod.previous).toEqual([{ type: 'LineString', coordinates: [[-6, -4], [0, -4], [6, -4]] }]);
		let c = (await coords(h, 'ln')) as number[][];
		expect(c).toHaveLength(3);
		expect(c[1][1]).toBeGreaterThan(-3);
		await expect(sr(h)).toHaveText('Shape changed');
		// drag the "+" between the first two vertices: a fourth vertex
		const midX = (c[0][0] + c[1][0]) / 2, midY = (c[0][1] + c[1][1]) / 2;
		await drag(h, midX, midY, 0, 40);
		c = (await coords(h, 'ln')) as number[][];
		expect(c).toHaveLength(4);
		expect(c[1][1]).toBeLessThan(midY);
		mod = await lastArg(h, 'modify');
		expect(mod.previous[0].coordinates).toHaveLength(3);
		// a click on a "+" inserts a vertex there, and that click does not remove it again
		await clickAt(h, (c[2][0] + c[3][0]) / 2, (c[2][1] + c[3][1]) / 2);
		expect(await coords(h, 'ln')).toHaveLength(5);
		// a click on a vertex removes it; the selection stays, and no new onselect
		const selects = (await h.events('select')).length;
		for (const left of [4, 3, 2]) {
			c = (await coords(h, 'ln')) as number[][];
			await clickAt(h, c[0][0], c[0][1]);
			expect(await coords(h, 'ln')).toHaveLength(left);
			await expect(sr(h)).toHaveText(`Vertex removed, ${left} left`);
		}
		c = (await coords(h, 'ln')) as number[][];
		await clickAt(h, c[0][0], c[0][1]);
		expect(await coords(h, 'ln')).toHaveLength(2);
		await expect(sr(h)).toHaveText('Cannot remove this vertex: the shape needs at least 2');
		expect(await h.events('select')).toHaveLength(selects);
		expect(await h.val('selected')).toBe('ln');
		expect(h.errors).toEqual([]);
	});

	test('a selected polygon: drag its body to move it whole; a vertex click keeps three corners', async ({ h }) => {
		await mount(h);
		await select(h, null, 'zone');
		await drag(h, 5, 4.5, 40, 0);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['zone']);
		expect(mv.previous[0]).toEqual({ type: 'Polygon', coordinates: [[[2, 2], [8, 2], [8, 7], [2, 7], [2, 2]]] });
		const ring = ((await coords(h, 'zone')) as number[][][])[0];
		expect(ring).toHaveLength(5);
		expect(ring[0][0]).toBeGreaterThan(3);
		expect(ring[0][1]).toBeCloseTo(2, 1); // moved east only
		expect(ring[4]).toEqual(ring[0]);
		// remove the first corner: the ring stays closed; then the minimum of three holds
		await clickAt(h, ring[0][0], ring[0][1]);
		let r = ((await coords(h, 'zone')) as number[][][])[0];
		expect(r).toHaveLength(4);
		expect(r[3]).toEqual(r[0]);
		await clickAt(h, r[1][0], r[1][1]);
		r = ((await coords(h, 'zone')) as number[][][])[0];
		expect(r).toHaveLength(4);
		await expect(sr(h)).toHaveText(/at least 3/);
	});

	test('deselecting, or selecting another feature, detaches; the next feature gets its own handles', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h);
		await select(h, null, 'ln');
		expect(await interactions(h)).toBe(base + 2);
		await select(h, null, 'pt');
		expect(await interactions(h)).toBe(base + 1);
		// the line is no longer editable: a drag on its vertex pans
		const ln = await coords(h, 'ln');
		await drag(h, 0, -4, 0, -40);
		expect(await coords(h, 'ln')).toEqual(ln);
		await select(h, null, null);
		expect(await interactions(h)).toBe(base);
		// a click on the empty map clears the selection, which detaches too
		await select(h, null, 'zone');
		expect(await interactions(h)).toBe(base + 2);
		await clickAt(h, -10, -8);
		expect(await h.val('selected')).toBeUndefined();
		expect(await interactions(h)).toBe(base);
		// a marker (not editable) attaches nothing
		await mount(h, { markers: [{ id: 'm', lon: -2, lat: 8 }] });
		await clickAt(h, -2, 8);
		expect(await h.val('selected')).toBe('m');
		expect(await interactions(h)).toBe(base);
		// the selection changing while the editor is still being set up: only the last one is attached
		await h.page.evaluate(() => { const a = (window as any).__api; a.select(null, 'ln'); a.select(null, 'pt'); });
		await h.settle(200);
		expect(await interactions(h)).toBe(base + 1);
	});
});

test.describe('#316 keyboard', () => {
	test('[ and ] pick a vertex, Alt+arrows move it, Delete removes it (not below the minimum), Escape lets go', async ({ h }) => {
		await mount(h);
		await mapEl(h).focus();
		await select(h, null, 'ln');
		await h.page.keyboard.press(']');
		await expect(sr(h)).toHaveText('Vertex 1 of 3');
		await h.page.keyboard.press('Alt+ArrowRight');
		let mod = await lastArg(h, 'modify');
		expect(mod.previous[0].coordinates[0]).toEqual([-6, -4]);
		let c = (await coords(h, 'ln')) as number[][];
		expect(c[0][0]).toBeGreaterThan(-6);
		expect(c[0][1]).toBeCloseTo(-4, 3);
		await expect(sr(h)).toHaveText('Moved');
		await h.page.keyboard.press('Shift+Alt+ArrowUp'); // Shift: four times further
		c = (await coords(h, 'ln')) as number[][];
		expect(c[0][1]).toBeGreaterThan(-3.5);
		await h.page.keyboard.press('[');
		await expect(sr(h)).toHaveText('Vertex 3 of 3');
		await h.page.keyboard.press('[');
		await expect(sr(h)).toHaveText('Vertex 2 of 3');
		await h.page.keyboard.press(']');
		await h.page.keyboard.press(']');
		await expect(sr(h)).toHaveText('Vertex 1 of 3'); // wraps
		await h.page.keyboard.press('Delete');
		await expect(sr(h)).toHaveText('Vertex removed, 2 left');
		expect(await coords(h, 'ln')).toEqual([[0, -4], [6, -4]]);
		mod = await lastArg(h, 'modify');
		expect(mod.coords[0]).toHaveLength(2);
		await h.page.keyboard.press('Backspace');
		await expect(sr(h)).toHaveText('Cannot remove this vertex: the shape needs at least 2');
		expect(await coords(h, 'ln')).toHaveLength(2);
		// Escape lets go of the vertex but keeps the selection; a second Escape clears it
		await h.page.keyboard.press('Escape');
		await expect(sr(h)).toHaveText('No vertex selected');
		expect(await h.val('selected')).toBe('ln');
		// no active vertex: Alt+arrows move the whole line, Delete asks the app
		await h.page.keyboard.press('Alt+ArrowDown');
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['ln']);
		expect(mv.previous[0].coordinates).toEqual([[0, -4], [6, -4]]);
		expect(((await coords(h, 'ln')) as number[][])[0][1]).toBeLessThan(-4);
		await h.page.keyboard.press('Delete');
		expect(await lastArg(h, 'delete')).toEqual({ id: 'ln', type: 'LineString', has: true });
		await expect(sr(h)).toHaveText('Delete requested');
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toBeUndefined();
		expect(h.errors).toEqual([]);
	});

	test('a polygon corner: the first one moves and goes with the ring kept closed', async ({ h }) => {
		await mount(h);
		await mapEl(h).focus();
		await select(h, null, 'zone');
		await h.page.keyboard.press(']');
		await h.page.keyboard.press('Alt+ArrowLeft');
		let r = ((await coords(h, 'zone')) as number[][][])[0];
		expect(r[0][0]).toBeLessThan(2);
		expect(r[4]).toEqual(r[0]);
		await h.page.keyboard.press('Delete');
		r = ((await coords(h, 'zone')) as number[][][])[0];
		expect(r).toEqual([[8, 2], [8, 7], [2, 7], [8, 2]]);
		await expect(sr(h)).toHaveText('Vertex removed, 3 left');
	});

	test('a point: Alt+arrows nudge it, plain arrows still pan, Delete asks the app; nothing to cycle', async ({ h }) => {
		await mount(h);
		await mapEl(h).focus();
		await select(h, null, 'pt');
		await h.page.keyboard.press('Alt+ArrowLeft');
		const mv = await lastArg(h, 'move');
		expect(mv.previous).toEqual([{ type: 'Point', coordinates: [-8, 4] }]);
		const [lon, lat] = (await coords(h, 'pt')) as number[];
		expect(lon).toBeLessThan(-8);
		expect(lat).toBeCloseTo(4, 3);
		const c0 = await center(h);
		await h.page.keyboard.press('ArrowRight');
		await h.settle(400);
		expect((await center(h))[0]).toBeGreaterThan(c0[0]);
		expect(await coords(h, 'pt')).toEqual([lon, lat]);
		await h.page.keyboard.press(']'); // a point has no vertices to pick
		await expect(sr(h)).not.toHaveText(/Vertex/);
		await h.page.keyboard.press('Delete');
		expect(await lastArg(h, 'delete')).toEqual({ id: 'pt', type: 'Point', has: true });
		// without ondeleterequest, Delete does nothing (and is left to the page)
		const { ondeleterequest, ...rest } = FNS;
		await mount(h, {}, { fns: rest });
		await mapEl(h).focus();
		await select(h, null, 'pt');
		await h.page.keyboard.press('Delete');
		await expect(sr(h)).not.toHaveText('Delete requested');
		expect(h.errors).toEqual([]);
	});

	test('the announcements are translatable', async ({ h }) => {
		await mount(h, {}, { combo: { labels: true } });
		await mapEl(h).focus();
		await select(h, null, 'ln');
		await expect(sr(h)).toHaveText(/Modifiable : faites glisser un sommet/);
		await h.page.keyboard.press(']');
		await expect(sr(h)).toHaveText('Sommet 1 sur 3');
		await h.page.keyboard.press('Delete');
		await expect(sr(h)).toHaveText('Sommet supprimé, il en reste 2');
		await h.page.keyboard.press('Delete');
		await expect(sr(h)).toHaveText(/au moins 2/);
		await h.page.keyboard.press('Alt+ArrowUp');
		await expect(sr(h)).toHaveText('Déplacé');
		await h.page.keyboard.press('Escape');
		await expect(sr(h)).toHaveText('Aucun sommet sélectionné');
		await h.page.keyboard.press('Delete');
		await expect(sr(h)).toHaveText('Suppression demandée');
		await select(h, null, 'pt');
		await expect(sr(h)).toHaveText(/Modifiable : faites-le glisser/);
		const fr = FR.Map;
		expect([fr.changed, fr.moved]).toEqual(['Forme modifiée', 'Déplacé']);
	});
});

test.describe('#316 layers and modes', () => {
	const pt = (id: string, lon: number, lat: number) => ({ type: 'Feature', id, properties: { name: id }, geometry: { type: 'Point', coordinates: [lon, lat] } });
	const LAYERS = (a?: boolean, b?: boolean) => [
		{ id: 'a', editable: a, geojson: { type: 'FeatureCollection', features: [pt('a1', -4, 0)] } },
		{ id: 'b', editable: b, geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'b1', properties: {}, geometry: { type: 'LineString', coordinates: [[2, -2], [6, 2]] } }] } }
	];

	test('editable per layer: alone without editSelected, or false to opt a layer out of it; events name the layer', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, { geojson: undefined, layers: LAYERS(true) }, { combo: { editSelected: false }, bind: ['layers'] });
		await clickAt(h, -4, 0);
		expect(await h.val('selected')).toBe('a1');
		expect(await interactions(h)).toBe(base + 1);
		await drag(h, -4, 0, 30, 0);
		const mv = await lastArg(h, 'move');
		expect(mv).toMatchObject({ ids: ['a1'], layer: 'a', previous: [{ type: 'Point', coordinates: [-4, 0] }] });
		expect(((await coords(h, 'a1', 'a')) as number[])[0]).toBeGreaterThan(-4);
		// layer b is not editable: selecting it attaches nothing
		await select(h, 'b', 'b1');
		expect(await interactions(h)).toBe(base);
		// making it editable while selected attaches at once
		await h.set('layers', LAYERS(true, true));
		await h.settle(250);
		expect(await interactions(h)).toBe(base + 2);
		await h.page.evaluate(() => (window as any).__api.map.getTargetElement().focus());
		await h.page.keyboard.press(']');
		await h.page.keyboard.press('Alt+ArrowRight');
		expect(await lastArg(h, 'modify')).toMatchObject({ ids: ['b1'], layer: 'b' });
		// editSelected with editable: false on b: a is editable, b is not
		await mount(h, { geojson: undefined, layers: LAYERS(undefined, false) });
		await select(h, 'b', 'b1');
		expect(await interactions(h)).toBe(base);
		await select(h, 'a', 'a1');
		expect(await interactions(h)).toBe(base + 1);
		// an app layer of its own (trussInteractive) follows editSelected, and its feature can take a new geometry object
		await h.page.evaluate(() => {
			const api = (window as any).__api, src = api.layer('a').getSource(), f0 = src.getFeatureById('a1');
			const f = f0.clone(); f.setId('c1');
			api.map.addLayer(new (api.layer('a').constructor)({ source: new (src.constructor)({ features: [f] }), properties: { id: 'c', trussInteractive: true } }));
		});
		await select(h, 'c', 'c1');
		expect(await interactions(h)).toBe(base + 1);
		await h.page.evaluate(() => { const f = (window as any).__api.map.getAllLayers().find((l: any) => l.get('id') === 'c').getSource().getFeatureById('c1'); const g = f.getGeometry().clone(); g.translate(500000, 0); f.setGeometry(g); });
		await h.settle(200);
		const p = await pixelOf(h, -4 + 500000 / 111319.49, 0);
		await h.page.mouse.move(p.x, p.y);
		await expect(mapEl(h)).toHaveCSS('cursor', 'move');
		expect(h.errors).toEqual([]);
	});

	test('drawMode is unchanged: it turns editSelected off while set, and draws and edits as before', async ({ h }) => {
		const base = await baseOf(h);
		await mount(h, { drawMode: 'Point' }, { bind: ['drawMode'] });
		await clickAt(h, -12, -8);
		expect(await lastArg(h, 'draw')).toBe('Point');
		await select(h, null, 'ln');
		expect(await interactions(h)).toBe(base + 2); // Draw and Snap, no editing of the selection
		// modify: whole-layer editing with previous on each feature
		await h.set('drawMode', 'modify');
		await h.settle(300);
		await drag(h, 0, -4, 0, -30);
		const mod = await lastArg(h, 'modify');
		expect(mod.ids).toContain('ln');
		expect(mod.previous[mod.ids.indexOf('ln')]).toEqual({ type: 'LineString', coordinates: [[-6, -4], [0, -4], [6, -4]] });
		await h.set('drawMode', 'move');
		await h.settle(300);
		await drag(h, -8, 4, 30, 0);
		const mv = await lastArg(h, 'move');
		expect(mv).toMatchObject({ ids: ['pt'], previous: [{ type: 'Point', coordinates: [-8, 4] }] });
		// drawMode off: the selected line is editable again
		await h.set('drawMode', null);
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 2);
		// and editSelected off detaches
		await mount(h, {}, { combo: { editSelected: false } });
		await select(h, null, 'ln');
		expect(await interactions(h)).toBe(base);
		expect(h.errors).toEqual([]);
	});

	test('the handles take the theme tokens, and follow a theme change', async ({ h }) => {
		// a map that failed to load (bad data) and was unmounted no longer hears theme changes
		await h.page.evaluate((combo) => (window as any).__h.mount('Map', combo, { props: { markers: [{ id: 'x', lat: 1, get lon(): number { throw 'bad marker'; } }] } }), MAP);
		await expect(h.stage.getByRole('alert')).toHaveText('Map failed to load: bad marker');
		await mount(h);
		await select(h, null, 'ln');
		const stroke = () => h.page.evaluate(() => {
			const m = (window as any).__api.map;
			// the overlay is an unmanaged layer: find it through the render frame
			const st = m.frameState_.layerStatesArray.map((s: any) => s.layer).find((l: any) => l.getZIndex() === 1000);
			const f = st.getSource().getFeatures()[0];
			const styles = st.getStyleFunction()(f, 1);
			return { n: styles.length, color: styles.at(-1).getImage().getStroke().getColor() };
		});
		const light = await stroke();
		expect(light.n).toBe(3); // the "+" ring, the "+" and the vertices
		await h.theme('dark');
		await h.settle(300);
		const dark = await stroke();
		expect(dark.color).not.toEqual(light.color);
		await h.theme('light');
	});
});

test.describe('#316 vertex helpers', () => {
	test('parts of every shape, midpoints, removal and moves keep rings closed', async ({ h }) => {
		const parts = (type: string, c: unknown) => h.lib('mapEdit.partsOf', type, c);
		expect(await parts('Point', [0, 0])).toEqual([]);
		expect(await parts('GeometryCollection', null)).toEqual([]);
		expect(await parts('MultiLineString', [[[0, 0], [1, 1]], [[2, 2], [3, 3]]])).toEqual([{ coords: [[0, 0], [1, 1]], closed: false, min: 2 }, { coords: [[2, 2], [3, 3]], closed: false, min: 2 }]);
		const mp = await h.lib('mapEdit.partsOf', 'MultiPolygon', [[[[0, 0], [2, 0], [2, 2], [0, 0]]], [[[5, 5], [6, 5], [6, 6], [5, 5]]]]);
		expect(mp).toHaveLength(2);
		expect(await h.lib('mapEdit.vertexList', mp)).toEqual([[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]]);
		expect(await h.lib('mapEdit.midpoints', [mp[0]])).toEqual([[1, 0], [2, 1], [1, 1]]);
		expect(await h.lib('mapEdit.coordsOf', {})).toBeNull();
		const out = await h.page.evaluate(() => {
			const E = (window as any).__h.lib.mapEdit;
			const ring = { coords: [[0, 0], [2, 0], [2, 2], [0, 2], [0, 0]], closed: true, min: 3 };
			E.moveVertex(ring, 0, 1, 1);
			const moved = ring.coords.map((c: number[]) => [...c]);
			const a = E.removeVertex(ring, 0);
			const b = E.removeVertex(ring, 0);
			return { moved, a, b, ring: ring.coords };
		});
		expect(out.moved).toEqual([[1, 1], [2, 0], [2, 2], [0, 2], [1, 1]]);
		expect(out.a).toBe(true);
		expect(out.b).toBe(false);
		expect(out.ring).toEqual([[2, 0], [2, 2], [0, 2], [2, 0]]);
	});
});
