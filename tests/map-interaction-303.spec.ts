import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * Whether the next native `contextmenu` was default-prevented. The listener is installed by an awaited evaluate before the click (an un-awaited
 * one could still be pending when the click fires, leaving a promise that never settles: the test then timed out and the page closed under it).
 */
const armContextMenu = (h: { page: import('@playwright/test').Page }) =>
	h.page.evaluate(() => { delete (window as any).__ctxPrevented; document.addEventListener('contextmenu', (e) => { (window as any).__ctxPrevented = e.defaultPrevented; }, { once: true }); });
const contextMenuPrevented = async (h: { page: import('@playwright/test').Page }) => {
	await h.page.waitForFunction(() => (window as any).__ctxPrevented !== undefined, undefined, { timeout: 5000 });
	return h.page.evaluate(() => (window as any).__ctxPrevented as boolean);
};

/**
 * #303 (from Ruck Maps): the Map's imperative popup (`openPopup` / `closePopup`), drawing and editing (`drawMode`, `editLayer`, `ondrawend`,
 * `onmodifyend`, `onmoveend`), the locate control (`controls.locate`, `onlocate`, `onlocateerror`) and the context-menu hook (`oncontextmenu`).
 */

/** onready: keeps the api, takes OpenLayers' classes from the map's own marker layer, then runs `body` (with `m`, `V`, `S`, `F`, `P`, `xy`). */
const READY_WITH = (body = '') => `(ev) => (api) => {
	window.__api = api;
	const m = api.map, own = m.getAllLayers().find((l) => l.getZIndex() === 20), f0 = own.getSource().getFeatures()[0];
	const V = own.constructor, S = own.getSource().constructor, F = f0.constructor, P = f0.getGeometry().constructor;
	const xy = (lon, lat) => window.__h.lib.mapUtil.project(lon, lat);
	window.__ol = { V, S, F, P, xy };
	${body}
}`;
const FNS = {
	onselect: "(ev) => (s) => ev('select', s)",
	ondrawend: "(ev) => (e) => ev('draw', { feature: e.feature, layer: e.layer, inSource: !!window.__api.map.getAllLayers().find((l) => l.get('id') === e.layer)?.getSource().hasFeature?.(e.olFeature), has: !!e.olFeature })",
	onmodifyend: "(ev) => (e) => ev('modify', { ids: e.features.map((f) => f.id), types: e.features.map((f) => f.feature.geometry.type), layer: e.layer })",
	onmoveend: "(ev) => (e) => ev('move', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), layer: e.layer })",
	onlocate: "(ev) => (l) => ev('locate', l)",
	onlocateerror: "(ev) => (e) => ev('locateerror', e)"
};
/** Mounts the harness Map (`selected` bound), or with `ref` the MapRef harness (component methods on `window.__mapRef`, a snippet on `window.__mapSnippet`). */
const mountWith = async (h: Harness, body = '', props: Record<string, unknown> = {}, fns: Record<string, string> = {}, opts: { ref?: boolean } = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount(opts.ref ? 'MapRef' : 'Map', opts.ref ? {} : MAP, {
		props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [{ id: 'm', lon: -6, lat: 0, label: 'Marker' }], ...props },
		fns: { onready: READY_WITH(body), ...FNS, ...fns }
	});
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const clickAt = async (h: Harness, lon: number, lat: number, o: { button?: 'right' } = {}) => { const p = await pixelOf(h, lon, lat); await h.page.mouse.click(p.x, p.y, o); await h.settle(450); };
const api = <T>(h: Harness, js: string): Promise<T> => h.page.evaluate((src) => new Function('api', `return (${src})`)((window as any).__api), js);
const lastArg = async (h: Harness, name: string) => (await h.events(name)).at(-1)?.args[0] as any;
const mapEl = (h: Harness) => h.stage.locator('.trm .map');
const appCard = (h: Harness) => h.stage.locator('.card.app');
const center = (h: Harness) => api<[number, number]>(h, 'api.getView().center');

test.describe('#303 popup', () => {
	test('openPopup shows app content in the themed card with the arrow, takes focus, and Escape closes it and gives focus back', async ({ h }) => {
		await mountWith(h);
		await mapEl(h).focus();
		await h.page.evaluate(() => {
			const el = document.createElement('div');
			el.dataset.testid = 'app-body';
			el.textContent = 'Directions to here';
			(window as any).__closed = 0;
			(window as any).__api.openPopup([2, 1], { content: el, onclose: () => (window as any).__closed++ });
		});
		await h.settle(100);
		const card = appCard(h);
		await expect(card).toBeVisible();
		await expect(card).toHaveAttribute('role', 'dialog');
		await expect(card).toHaveAccessibleName('Details');
		await expect(card.getByTestId('app-body')).toHaveText('Directions to here');
		// the same card as the selection popup, with its arrow
		expect(await card.evaluate((c) => [getComputedStyle(c).borderRadius !== '0px', getComputedStyle(c, '::after').content])).toEqual([true, '""']);
		// nothing focusable inside: the dialog itself takes focus
		await expect(card).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(card).toHaveCount(0);
		await expect(mapEl(h)).toBeFocused();
		expect(await h.page.evaluate(() => (window as any).__closed)).toBe(1);
		// the element was detached again
		expect(await h.page.evaluate(() => !!document.querySelector('[data-testid="app-body"]'))).toBe(false);
		expect(h.errors).toEqual([]);
	});

	test('a snippet, focus on its first control, the close button, label, and closePopup', async ({ h }) => {
		await mountWith(h, '', {}, {}, { ref: true });
		await h.stage.locator('button[aria-label="Zoom in"]').focus();
		await h.page.evaluate(() => (window as any).__mapRef.openPopup([1, 1], { content: (window as any).__mapSnippet, label: "What's here" }));
		await h.settle(100);
		await expect(appCard(h)).toHaveAccessibleName("What's here");
		await expect(h.stage.getByTestId('snippet-action')).toBeFocused();
		// Enter on a control inside the popup is the control's: it does not cycle the map's selection
		await h.page.keyboard.press('Enter');
		expect(await h.events('select')).toEqual([]);
		await appCard(h).locator('.x').click();
		await expect(appCard(h)).toHaveCount(0);
		await expect(h.stage.locator('button[aria-label="Zoom in"]')).toBeFocused();
		// closeButton: false, then closePopup() from code
		await h.page.evaluate(() => (window as any).__mapRef.openPopup([1, 1], { content: (window as any).__mapSnippet, closeButton: false, autoPan: false }));
		await h.settle(100);
		await expect(appCard(h).locator('.x')).toHaveCount(0);
		await expect(appCard(h)).toHaveClass(/nox/);
		await api(h, 'api.closePopup()');
		await expect(appCard(h)).toHaveCount(0);
		await api(h, 'api.closePopup()'); // nothing open: nothing happens
		// an invalid position opens nothing
		await api(h, "api.openPopup([500, 1], { content: document.createElement('div') })");
		await h.settle(50);
		await expect(appCard(h)).toHaveCount(0);
		// the component method is safe before the map exists too
		expect(h.errors).toEqual([]);
	});

	test('one popup at a time: it replaces the selection popup until the selection changes, a second replaces the first, a map click closes it', async ({ h }) => {
		await mountWith(h, `const a = new F({ geometry: new P(xy(4, 0)), name: 'Road one' }); a.setId('r1'); m.addLayer(new V({ source: new S({ features: [a] }), properties: { id: 'roads', trussInteractive: true } }));`);
		await clickAt(h, -6, 0);
		await expect(h.stage.locator('.popup .card:not(.app)')).toBeVisible();
		await h.page.evaluate(() => { (window as any).__closed = []; (window as any).__api.openPopup([-6, 0], { content: document.createElement('p'), onclose: () => (window as any).__closed.push('first') }); });
		await h.settle(100);
		await expect(h.stage.locator('.popup .card:not(.app)')).toBeHidden();
		expect(await h.val('selected')).toBe('m'); // the selection (its halo) stays
		await h.page.evaluate(() => (window as any).__api.openPopup([-5, 0], { content: document.createElement('p'), onclose: () => (window as any).__closed.push('second') }));
		await h.settle(100);
		await expect(appCard(h)).toHaveCount(1);
		await h.page.keyboard.press('Escape');
		expect(await h.page.evaluate(() => (window as any).__closed)).toEqual(['first', 'second']);
		// closed: the selection popup it replaced does not come back by itself...
		await expect(h.stage.locator('.popup .card:not(.app)')).toBeHidden();
		// ...but a new selection shows its own popup again
		await clickAt(h, 4, 0);
		await expect(h.stage.locator('.popup .t')).toHaveText('Road one');
		// a new selection closes it
		await api(h, "api.openPopup([4, 0], { content: document.createElement('p') })");
		await h.settle(100);
		await clickAt(h, -6, 0);
		await expect(appCard(h)).toHaveCount(0);
		await expect(h.stage.locator('.popup .card:not(.app)')).toBeVisible();
		// a click on empty map closes it too (once the auto-pan is over)
		await api(h, "api.openPopup([1, 1], { content: document.createElement('p') })");
		await h.settle(500);
		await clickAt(h, 8, -6);
		await expect(appCard(h)).toHaveCount(0);
		// so does a selection the app sets, and select()
		await api(h, "api.openPopup([1, 1], { content: document.createElement('p') })");
		await h.settle(100);
		await h.set('selected', 'm');
		await h.settle(100);
		await expect(appCard(h)).toHaveCount(0);
		await api(h, "api.openPopup([1, 1], { content: document.createElement('p') })");
		await h.settle(100);
		await api(h, "api.select(null, null)");
		await expect(appCard(h)).toHaveCount(0);
		await api(h, "api.openPopup([1, 1], { content: document.createElement('p') })");
		await h.settle(100);
		await api(h, "api.select('roads', 'r1')");
		await expect(appCard(h)).toHaveCount(0);
		expect(h.errors).toEqual([]);
	});

	test('autoPan brings a popup at the edge into view; Escape in the selection popup closes it and focuses the map', async ({ h }) => {
		await mountWith(h);
		const before = await center(h);
		// near the top edge: the card above the anchor would be cut off
		const ll = await api<[number, number]>(h, 'window.__h.lib.mapUtil.unproject(...api.map.getCoordinateFromPixel([300, 12]))');
		await api(h, `api.openPopup([${ll[0]}, ${ll[1]}], { content: Object.assign(document.createElement('p'), { textContent: 'Tall content' }) })`);
		await h.settle(600);
		expect((await center(h))[1]).toBeGreaterThan(before[1]);
		await api(h, 'api.closePopup()');
		// the selection popup: Tab into it, Escape closes it and returns to the map
		await mapEl(h).focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('m');
		await h.stage.locator('.popup .card .x').first().focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toBeUndefined();
		await expect(mapEl(h)).toBeFocused();
		// Escape somewhere else in a popup (not the card's Escape) is left alone
		expect(h.errors).toEqual([]);
	});
});

/** An app layer `places` (id property) with one point `p1` at (3, 3), the editLayer of the draw tests. */
const PLACES = `const p1 = new F({ geometry: new P(xy(3, 3)), name: 'Cafe' }); p1.setId('p1'); window.__places = new S({ features: [p1] }); m.addLayer(new V({ source: window.__places, properties: { id: 'places' } }));`;
const interactions = (h: Harness) => api<number>(h, 'api.map.getInteractions().getLength()');
const placesCount = (h: Harness) => h.page.evaluate(() => (window as any).__places.getFeatures().length);
const GEO = { type: 'FeatureCollection', features: [
	{ type: 'Feature', id: 'zone', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[-2, -2], [2, -2], [2, 2], [-2, 2], [-2, -2]]] } },
	{ type: 'Feature', id: 'pin', properties: { name: 'Pin' }, geometry: { type: 'Point', coordinates: [6, 4] } }
] };
/** The interactions a plain map has (OpenLayers' defaults), to count what a drawMode adds. */
const baseInteractions = async (h: Harness) => { await mountWith(h); return interactions(h); };

test.describe('#303 draw and edit', () => {
	test('Point into an editLayer: a click draws (and does not select), Enter places one at the centre, the sketch style comes from the tokens', async ({ h }) => {
		const base = await baseInteractions(h);
		await mountWith(h, PLACES, { drawMode: 'Point', editLayer: 'places' });
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 2); // Draw + Snap
		await expect(h.stage.locator('.trm')).toHaveClass(/drawing/);
		await expect(h.stage.locator('.sr')).toHaveText(/Drawing a point/);
		await clickAt(h, -6, 0); // on the marker: draws there, does not select it
		expect(await h.events('select')).toEqual([]);
		const d = await lastArg(h, 'draw');
		expect(d.layer).toBe('places');
		expect(d.has).toBe(true);
		expect(d.feature.type).toBe('Feature');
		expect(d.feature.geometry.type).toBe('Point');
		expect(d.feature.geometry.coordinates[0]).toBeCloseTo(-6, 0);
		expect(d.feature.geometry.coordinates[1]).toBeCloseTo(0, 0);
		expect(await placesCount(h)).toBe(2);
		// keyboard: Enter places a point at the map centre; the crosshair shows on the focused map
		await mapEl(h).focus();
		await h.page.keyboard.press('Enter');
		await h.settle(100);
		const k = await lastArg(h, 'draw');
		expect(k.feature.geometry.coordinates[0]).toBeCloseTo(0, 3);
		expect(k.feature.geometry.coordinates[1]).toBeCloseTo(0, 3);
		expect(await placesCount(h)).toBe(3);
		expect(await mapEl(h).evaluate((e) => getComputedStyle(e, '::after').content)).toBe('""');
		// the themed sketch style: the primary token, not the fallback
		const st = await api<{ fill: string; stroke: string }>(h, `(() => {
			const d = api.map.getInteractions().getArray().find((i) => typeof i.finishDrawing === 'function');
			const s = d.getOverlay().getStyleFunction()(null, 1);
			const one = Array.isArray(s) ? s[0] : s;
			return { fill: String(one.getImage().getFill().getColor()), stroke: String(one.getStroke().getColor()) };
		})()`);
		expect(st.fill).toBe(st.stroke);
		expect(st.fill).not.toBe('#888888');
		// it follows the theme
		await h.theme('dark');
		await h.settle(300);
		expect(await api<string>(h, `(() => { const d = api.map.getInteractions().getArray().find((i) => typeof i.finishDrawing === 'function'); const s = d.getOverlay().getStyleFunction()(null, 1); return String(s.getStroke().getColor()); })()`)).not.toBe(st.stroke);
		expect(h.errors).toEqual([]);
	});

	test('LineString from the keyboard: Space adds at the centre, Backspace undoes, Enter finishes once there are enough vertices, Escape cancels', async ({ h }) => {
		await mountWith(h, PLACES, { drawMode: 'LineString', editLayer: 'places' }, {}, { ref: true });
		await h.settle(300);
		await mapEl(h).focus();
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Enter'); // one vertex: not enough for a line
		expect(await h.events('draw')).toEqual([]);
		await h.page.keyboard.press('ArrowRight');
		await h.settle(400);
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('ArrowRight');
		await h.settle(400);
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Backspace'); // drops the third
		await h.page.keyboard.press('Enter');
		await h.settle(100);
		const line = await lastArg(h, 'draw');
		expect(line.feature.geometry.type).toBe('LineString');
		expect(line.feature.geometry.coordinates).toHaveLength(2);
		expect(line.feature.geometry.coordinates[1][0]).toBeGreaterThan(line.feature.geometry.coordinates[0][0]);
		// Escape drops a sketch; Enter with no sketch does nothing
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('Escape');
		await h.page.keyboard.press('Enter');
		expect(await h.events('draw')).toHaveLength(1);
		// the api and the component methods do the same
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('ArrowDown');
		await h.settle(400);
		await h.page.keyboard.press('Space');
		await h.page.keyboard.press('ArrowDown');
		await h.settle(400);
		await h.page.keyboard.press('Space');
		await api(h, 'api.undoLastPoint()');
		await h.page.evaluate(() => (window as any).__mapRef.finishDrawing());
		expect(await h.events('draw')).toHaveLength(2);
		expect((await lastArg(h, 'draw')).feature.geometry.coordinates).toHaveLength(2);
		await h.page.keyboard.press('Space');
		await h.page.evaluate(() => { (window as any).__mapRef.undoLastPoint(); (window as any).__mapRef.abortDrawing(); });
		await api(h, 'api.finishDrawing()'); // nothing to finish
		await api(h, 'api.undoLastPoint()');
		expect(await h.events('draw')).toHaveLength(2);
		expect(h.errors).toEqual([]);
	});

	test('Polygon without an editLayer is only reported (added nowhere), with snap off', async ({ h }) => {
		const base = await baseInteractions(h);
		await mountWith(h, '', { geojson: GEO, drawMode: 'Polygon', snap: false });
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 1); // Draw, no Snap
		await mapEl(h).focus();
		for (const k of ['Space', 'ArrowRight', 'Space', 'ArrowUp', 'Space', 'Enter']) { await h.page.keyboard.press(k); await h.settle(k.startsWith('Arrow') ? 400 : 50); }
		await h.settle(100);
		const poly = await lastArg(h, 'draw');
		expect(poly.feature.geometry.type).toBe('Polygon');
		expect(poly.feature.geometry.coordinates[0]).toHaveLength(4); // three corners, closed
		expect(poly.layer).toBeUndefined();
		expect(poly.has).toBe(true);
		expect(await api(h, 'api.map.getAllLayers().filter((l) => l.getSource()?.getFeatures?.().length === 3).length')).toBe(0); // the GeoJSON layer still has its two
		expect(h.errors).toEqual([]);
	});

	test('modify drags a vertex of the map GeoJSON, move drags a feature', async ({ h }) => {
		const base = await baseInteractions(h);
		await mountWith(h, '', { geojson: GEO, drawMode: 'modify' });
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 2); // Modify + Snap
		await expect(h.stage.locator('.sr')).toHaveText(/Editing shapes/);
		const a = await pixelOf(h, 2, 2);
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.page.mouse.move(a.x + 20, a.y - 20, { steps: 5 });
		await h.page.mouse.up();
		await h.settle(300);
		const mod = await lastArg(h, 'modify');
		expect(mod.ids).toContain('zone');
		expect(mod.layer).toBeUndefined();

		await mountWith(h, '', { geojson: GEO, drawMode: 'move' });
		await h.settle(300);
		const p = await pixelOf(h, 6, 4);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x + 30, p.y + 10, { steps: 5 });
		await h.page.mouse.up();
		await h.settle(300);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pin']);
		expect(mv.coords[0][0]).toBeGreaterThan(6);
		expect(h.errors).toEqual([]);
	});

	test('an editLayer added later is waited for; modify and move on it report its id; null removes the interactions', async ({ h }) => {
		const base = await baseInteractions(h);
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, fitOnLoad: false, drawMode: 'Point', editLayer: 'later', markers: [{ id: 'm', lon: -6, lat: 0 }] }, fns: { onready: READY_WITH(), ...FNS }, bind: ['drawMode'] });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		expect(await interactions(h)).toBe(base);
		await api(h, `(() => { const { V, S } = window.__ol; api.map.addLayer(new V({ source: new S(), properties: { id: 'other' } })); })()`);
		await h.settle(200);
		expect(await interactions(h)).toBe(base);
		await api(h, `(() => { const { V, S, F, P, xy } = window.__ol; const f = new F(new P(xy(3, -3))); f.setId('q1'); window.__later = new S({ features: [f] }); api.map.addLayer(new V({ source: window.__later, properties: { id: 'later' } })); })()`);
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 2);
		await clickAt(h, 1, 1);
		expect(await h.page.evaluate(() => (window as any).__later.getFeatures().length)).toBe(2);
		expect((await lastArg(h, 'draw')).layer).toBe('later');
		// move on the app layer
		await h.set('drawMode', 'move');
		await h.settle(300);
		const p = await pixelOf(h, 3, -3);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x - 30, p.y, { steps: 5 });
		await h.page.mouse.up();
		await h.settle(300);
		expect(await lastArg(h, 'move')).toMatchObject({ ids: ['q1'], layer: 'later' });
		// drawMode null removes the interactions, and clicks select again
		await h.set('drawMode', null);
		await h.settle(200);
		expect(await interactions(h)).toBe(base);
		await expect(h.stage.locator('.trm')).not.toHaveClass(/drawing/);
		await clickAt(h, -6, 0);
		expect((await lastArg(h, 'select')).marker.id).toBe('m');
		// switching modes quickly: only the last one is set up
		await h.set('drawMode', 'Polygon');
		await h.set('drawMode', 'modify');
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 2);
		expect(h.errors).toEqual([]);
	});
});

const locateBtn = (h: Harness) => h.stage.getByTestId('trm-locate');
const locFeatures = (h: Harness) => api<number>(h, 'api.map.getAllLayers().filter((l) => l.getZIndex() === 30).reduce((n, l) => n + l.getSource().getFeatures().length, 0)');

test.describe('#303 locate', () => {
	test.afterEach(async ({ h }) => { await h.page.context().clearPermissions(); });

	test('with permission: the dot and accuracy circle, the view centres and zooms, onlocate, an announcement; a second press stops', async ({ h }) => {
		const ctx = h.page.context();
		await ctx.grantPermissions(['geolocation']);
		await ctx.setGeolocation({ longitude: 2.35, latitude: 48.85, accuracy: 40 });
		await mountWith(h, '', { controls: { locate: { follow: true, zoom: 13 } } });
		await expect(locateBtn(h)).toHaveAccessibleName('Show my location');
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'false');
		await locateBtn(h).click();
		await expect.poll(() => h.events('locate').then((e) => e.length)).toBeGreaterThan(0);
		await h.settle(600);
		const l = await lastArg(h, 'locate');
		expect(l.lonLat[0]).toBeCloseTo(2.35, 3);
		expect(l.lonLat[1]).toBeCloseTo(48.85, 3);
		expect(l.accuracy).toBe(40);
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'true');
		await expect(h.stage.locator('.sr')).toHaveText('Showing your location, accurate to about 40 metres');
		expect(await locFeatures(h)).toBe(2);
		const v = await api<{ center: number[]; zoom: number }>(h, 'api.getView()');
		expect(v.center[0]).toBeCloseTo(2.35, 2);
		expect(v.zoom).toBeGreaterThanOrEqual(13);
		// the dot is themed: the primary token
		const dot = await api<string>(h, `(() => { const l = api.map.getAllLayers().find((x) => x.getZIndex() === 30); const f = l.getSource().getFeatures().find((x) => !x.get('acc')); return String(l.getStyleFunction()(f, 1)[1].getImage().getFill().getColor()); })()`);
		expect(dot).not.toBe('#888888');
		// pressed again while centred: off, the dot goes
		await locateBtn(h).click();
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'false');
		expect(await locFeatures(h)).toBe(0);
		expect(h.errors).toEqual([]);
	});

	test('follow: each update re-centres until the reader drags or pans with the keys; the next press re-centres and resumes', async ({ h }) => {
		// Chromium does not push setGeolocation to a running watch: a stub hands out the positions instead
		await h.page.evaluate(() => {
			const w = window as any;
			w.__geo = navigator.geolocation;
			w.__push = (lon: number, lat: number) => w.__ok?.({ coords: { longitude: lon, latitude: lat, accuracy: 30, heading: 90, speed: 1.5 }, timestamp: Date.now() });
			Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: (ok: unknown) => { w.__ok = ok; return 1; }, clearWatch: () => { w.__ok = undefined; } } });
		});
		const push = async (lon: number, lat: number) => { await h.page.evaluate(([lon, lat]) => (window as any).__push(lon, lat), [lon, lat]); await h.settle(600); };
		await mountWith(h, '', { controls: { locate: { follow: true } } });
		await locateBtn(h).click();
		await h.page.waitForFunction(() => !!(window as any).__ok); // the watch starts once the accuracy-circle geometry has loaded
		await push(2.35, 48.85);
		expect((await api<{ zoom: number }>(h, 'api.getView()')).zoom).toBeGreaterThanOrEqual(15);
		expect(await lastArg(h, 'locate')).toMatchObject({ heading: 90, speed: 1.5 });
		await push(2.36, 48.86);
		expect((await center(h))[0]).toBeCloseTo(2.36, 3);
		// a drag pauses following
		const box = (await mapEl(h).boundingBox())!;
		await h.page.mouse.move(box.x + 200, box.y + 200);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 320, box.y + 260, { steps: 6 });
		await h.page.mouse.up();
		await h.settle(300);
		await push(2.37, 48.87);
		expect((await center(h))[0]).not.toBeCloseTo(2.37, 3);
		// the next press re-centres and resumes
		await locateBtn(h).click();
		await h.settle(600);
		expect((await center(h))[0]).toBeCloseTo(2.37, 3);
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'true');
		await push(2.38, 48.87);
		expect((await center(h))[0]).toBeCloseTo(2.38, 3);
		// arrow keys pause it too
		await mapEl(h).focus();
		await h.page.keyboard.press('ArrowLeft');
		await h.settle(400);
		await push(2.39, 48.87);
		expect((await center(h))[0]).not.toBeCloseTo(2.39, 3);
		await locateBtn(h).click();
		await h.settle(600);
		expect((await center(h))[0]).toBeCloseTo(2.39, 3);
		// centred: the press turns it off
		await locateBtn(h).click();
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'false');
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
		expect(h.errors).toEqual([]);
	});

	test('permission denied: an accessible notice through MapLabels, onlocateerror, and the control resets', async ({ h }) => {
		await h.page.context().clearPermissions();
		await mountWith(h, '', { controls: { locate: true, fit: false } });
		await locateBtn(h).click();
		const alert = h.stage.locator('.notice[role="alert"]');
		await expect(alert).toContainText('Location access was denied');
		expect(await lastArg(h, 'locateerror')).toEqual({ code: 'denied', message: 'Location access was denied. Allow it in the browser to show where you are.' });
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'false');
		expect(await h.axe()).toEqual([]);
		await alert.locator('.x').click();
		await expect(alert).toHaveCount(0);
		expect(h.errors).toEqual([]);
	});

	test('no Geolocation API, a timeout and no position; French labels; turning the control off stops it', async ({ h }) => {
		await mountWith(h, '', { controls: { locate: true } });
		await h.page.evaluate(() => { (window as any).__geo = navigator.geolocation; Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }); });
		await locateBtn(h).click();
		await expect(h.stage.locator('.notice')).toContainText('This browser cannot share its location.');
		expect((await lastArg(h, 'locateerror')).code).toBe('unsupported');
		// a timeout, then no position: stubbed watchers that fail
		for (const code of [3, 2]) {
			await h.page.evaluate((code) => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: (_ok: unknown, err: (e: { code: number }) => void) => { setTimeout(() => err({ code }), 20); return 7; }, clearWatch: () => {} } }), code);
			await locateBtn(h).click();
			await expect.poll(() => lastArg(h, 'locateerror').then((e) => e.code)).toBe(code === 3 ? 'timeout' : 'unavailable');
			await expect(h.stage.locator('.notice')).toContainText('Your location could not be found.');
		}
		// a watcher that never answers: turning the control off stops it
		await h.page.evaluate(() => { (window as any).__cleared = 0; Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: () => 9, clearWatch: () => (window as any).__cleared++ } }); });
		await locateBtn(h).click();
		await expect(locateBtn(h)).toHaveAttribute('aria-pressed', 'true');
		await locateBtn(h).click(); // nothing found yet: a second press stops
		expect(await h.page.evaluate(() => (window as any).__cleared)).toBe(1);
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
		// French
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }));
		await h.mount('Map', { ...MAP, labels: true }, { props: { height: 400, controls: { locate: true }, markers: [{ id: 'm', lon: 0, lat: 0 }] }, fns: { onready: READY_WITH(), ...FNS } });
		await h.settle(300);
		await expect(locateBtn(h)).toHaveAccessibleName('Afficher ma position');
		await locateBtn(h).click();
		await expect(h.stage.locator('.notice')).toContainText('Ce navigateur ne peut pas partager sa position.');
		await expect(h.stage.locator('.notice .x')).toHaveAccessibleName('Fermer');
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
		expect(h.errors).toEqual([]);
	});

	test('switching the control off while it tracks stops watching and removes the button', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).__cleared = 0; (window as any).__geo = navigator.geolocation; Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: () => 9, clearWatch: () => (window as any).__cleared++ } }); });
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, controls: { locate: true }, markers: [{ id: 'm', lon: 0, lat: 0 }] }, fns: { onready: READY_WITH(), ...FNS }, bind: ['controls'] });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await locateBtn(h).click();
		await h.settle(200);
		await h.set('controls', { locate: false });
		await h.settle(100);
		await expect(locateBtn(h)).toHaveCount(0);
		expect(await h.page.evaluate(() => (window as any).__cleared)).toBe(1);
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
	});
});

/** A touch long-press on the map at (x, y), from dispatched pointer events (Playwright's touchscreen only taps). */
const longPressAt = (h: Harness, x: number, y: number, ms = 650) => h.page.evaluate(async ([x, y, ms]) => {
	const t = document.querySelector('#stage .trm .map canvas') ?? document.querySelector('#stage .trm .map')!;
	const o = { pointerType: 'touch', isPrimary: true, pointerId: 11, clientX: x, clientY: y, bubbles: true, cancelable: true, button: 0, buttons: 1 };
	t.dispatchEvent(new PointerEvent('pointerdown', o));
	await new Promise((r) => setTimeout(r, ms));
	t.dispatchEvent(new PointerEvent('pointerup', { ...o, buttons: 0 }));
}, [x, y, ms] as const);

test.describe('#303 context menu', () => {
	const CTX = { oncontextmenu: "(ev) => (e) => ev('ctx', e)" };

	test('a right-click reports where (lonLat, map pixel, viewport x/y) and the feature there, and suppresses the browser menu', async ({ h }) => {
		await mountWith(h, `const a = new F({ geometry: new P(xy(4, 0)), name: 'Road one' }); a.setId('r1'); m.addLayer(new V({ source: new S({ features: [a] }), properties: { id: 'roads', trussInteractive: true } }));`, {}, CTX);
		const p = await pixelOf(h, 2, 1);
		await armContextMenu(h);
		await h.page.mouse.click(p.x, p.y, { button: 'right' });
		expect(await contextMenuPrevented(h)).toBe(true);
		const e = await lastArg(h, 'ctx');
		expect(e.source).toBe('mouse');
		expect(e.lonLat[0]).toBeCloseTo(2, 1);
		expect(e.lonLat[1]).toBeCloseTo(1, 1);
		expect(Math.abs(e.x - p.x)).toBeLessThan(1);
		expect(Math.abs(e.y - p.y)).toBeLessThan(1);
		const box = (await mapEl(h).boundingBox())!;
		expect(Math.abs(e.pixel[0] - (p.x - box.x))).toBeLessThan(1);
		expect(e.feature).toBeUndefined();
		// on a feature: the map's own marker, an app layer's feature
		const mk = await pixelOf(h, -6, 0);
		await h.page.mouse.click(mk.x, mk.y, { button: 'right' });
		expect((await lastArg(h, 'ctx')).feature).toMatchObject({ id: 'm', geometryType: 'Point', lonLat: [-6, expect.any(Number)] });
		const rd = await pixelOf(h, 4, 0);
		await h.page.mouse.click(rd.x, rd.y, { button: 'right' });
		expect((await lastArg(h, 'ctx')).feature).toMatchObject({ id: 'r1', layer: 'roads', properties: { name: 'Road one' } });
		expect(await h.events('select')).toEqual([]); // a right-click does not select
		expect(h.errors).toEqual([]);
	});

	test('the keyboard: Shift+F10 and the ContextMenu key on the focused map, at the centre or the selected feature', async ({ h }) => {
		await mountWith(h, '', { geojson: GEO }, CTX);
		await mapEl(h).focus();
		await h.page.keyboard.press('Shift+F10');
		const c = await lastArg(h, 'ctx');
		expect(c.source).toBe('keyboard');
		expect(c.lonLat[0]).toBeCloseTo(0, 3);
		const box = (await mapEl(h).boundingBox())!;
		expect(c.x).toBeCloseTo(box.x + box.width / 2, 0);
		expect(c.feature).toBeUndefined();
		// the selected marker, then a selected GeoJSON feature
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('ContextMenu');
		expect((await lastArg(h, 'ctx')).feature).toMatchObject({ id: 'm', lonLat: [-6, expect.any(Number)] });
		await h.page.keyboard.press('Enter');
		await h.page.keyboard.press('ContextMenu');
		const f = await lastArg(h, 'ctx');
		expect(f.feature.id).not.toBe('m');
		expect(f.lonLat).toEqual(f.feature.lonLat);
		// only one report per key, whatever native event follows it
		expect((await h.events('ctx')).length).toBe(3);
		expect(h.errors).toEqual([]);
	});

	test('a touch long-press reports once and its lift neither selects nor clears; not while drawing; without the handler the browser menu stays', async ({ h }) => {
		await mountWith(h, '', {}, CTX);
		await mapEl(h).focus();
		await h.page.keyboard.press('Enter'); // select the marker
		const before = (await h.events('select')).length;
		const p = await pixelOf(h, 3, 2);
		await longPressAt(h, p.x, p.y);
		await h.settle(500);
		const e = await lastArg(h, 'ctx');
		expect(e.source).toBe('touch');
		expect(e.lonLat[0]).toBeCloseTo(3, 1);
		expect((await h.events('select')).length).toBe(before); // the lift did not clear the selection
		expect(await h.val('selected')).toBe('m');
		// the native contextmenu event a long-press may also raise is not reported again
		await h.page.evaluate(([x, y]) => { const t = document.querySelector('#stage .trm .map')!; t.setAttribute('data-tr-pressing', ''); t.dispatchEvent(new MouseEvent('contextmenu', { clientX: x, clientY: y, bubbles: true, cancelable: true })); t.removeAttribute('data-tr-pressing'); }, [p.x, p.y]);
		expect((await h.events('ctx')).length).toBe(1);
		// a short tap is a click as before
		await h.page.mouse.click(p.x, p.y);
		await h.settle(400);
		expect(await h.val('selected')).toBeUndefined();

		// while drawing, a long-press is the drawing's
		await mountWith(h, '', { drawMode: 'Point' }, CTX);
		await longPressAt(h, p.x, p.y);
		await h.settle(400);
		expect(await h.events('ctx')).toEqual([]);

		// without oncontextmenu nothing is wired: the browser's menu is not suppressed
		await mountWith(h);
		await armContextMenu(h);
		await h.page.mouse.click(p.x, p.y, { button: 'right' });
		expect(await contextMenuPrevented(h)).toBe(false);
		expect(h.errors).toEqual([]);
	});

	test('adding and removing the handler after mount wires and unwires it', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, fitOnLoad: false, markers: [{ id: 'm', lon: -6, lat: 0 }] }, fns: { onready: READY_WITH() }, bind: ['oncontextmenu'] });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.page.evaluate(() => (window as any).__h.set('oncontextmenu', (e: unknown) => ((window as any).__ctx = e)));
		await h.settle(100);
		const box = (await mapEl(h).boundingBox())!;
		await h.page.mouse.click(box.x + 100, box.y + 100, { button: 'right' });
		expect(await h.page.evaluate(() => (window as any).__ctx?.source)).toBe('mouse');
		await h.page.evaluate(() => { (window as any).__h.set('oncontextmenu', undefined); delete (window as any).__ctx; });
		await h.settle(100);
		await armContextMenu(h);
		await h.page.mouse.click(box.x + 100, box.y + 100, { button: 'right' });
		expect(await contextMenuPrevented(h)).toBe(false);
		expect(await h.page.evaluate(() => (window as any).__ctx)).toBeUndefined();
	});
});

test.describe('#303 axe', () => {
	for (const scheme of ['light', 'dark'] as const) {
		test(`the app popup, the locate button and notice, and the drawing map pass axe (${scheme})`, async ({ h }) => {
			await h.theme(scheme);
			await mountWith(h, '', { controls: { locate: true }, drawMode: 'LineString', geojson: GEO });
			await api(h, "api.openPopup([1, 1], { content: Object.assign(document.createElement('p'), { textContent: 'What is here' }) })");
			await h.settle(400);
			expect(await h.axe()).toEqual([]);
			await h.page.evaluate(() => { (window as any).__geo = navigator.geolocation; Object.defineProperty(navigator, 'geolocation', { value: undefined, configurable: true }); });
			await locateBtn(h).click();
			await expect(h.stage.locator('.notice')).toBeVisible();
			expect(await h.axe()).toEqual([]);
			await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
		});
	}
});

test.describe('#303 edges', () => {
	test('the component methods are safe before the map has loaded', async ({ h }) => {
		await h.mount('MapRef', {}, { props: { height: 300, basemap: 'none' } });
		const r = await h.page.evaluate(() => {
			const m = (window as any).__mapRef;
			m.openPopup([0, 0], { content: document.createElement('p') }); m.closePopup(); m.finishDrawing(); m.abortDrawing(); m.undoLastPoint();
			return 'ok';
		});
		expect(r).toBe('ok');
		expect(h.errors).toEqual([]);
	});

	test('two openPopup calls in one go show the second; a right-click on a shape anchors at the click; a key right after Shift+F10 is not reported twice', async ({ h }) => {
		await mountWith(h, '', { geojson: GEO }, { oncontextmenu: "(ev) => (e) => ev('ctx', e)" });
		await h.page.evaluate(() => {
			const a = Object.assign(document.createElement('p'), { textContent: 'first' }), b = Object.assign(document.createElement('p'), { textContent: 'second' });
			(window as any).__api.openPopup([1, 1], { content: a }); (window as any).__api.openPopup([1, 1], { content: b, autoPan: false });
		});
		await h.settle(150);
		await expect(appCard(h)).toHaveText(/second/);
		await api(h, 'api.closePopup()');
		const p = await pixelOf(h, 1, -1);
		await h.page.mouse.click(p.x, p.y, { button: 'right' });
		const e = await lastArg(h, 'ctx');
		expect(e.feature).toMatchObject({ id: 'zone', geometryType: 'Polygon' });
		expect(e.feature.lonLat[0]).toBeCloseTo(1, 1);
		await mapEl(h).focus();
		await h.page.keyboard.press('Shift+F10');
		await h.page.evaluate(() => document.querySelector('#stage .trm .map')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
		expect((await h.events('ctx')).length).toBe(2);
		expect(h.errors).toEqual([]);
	});

	test('a long-press tip lingers and ends; the theme changes the location dot; a double press while loading starts nothing', async ({ h }) => {
		await mountWith(h, '', {}, { oncontextmenu: "(ev) => (e) => ev('ctx', e)" });
		const p = await pixelOf(h, 3, 2);
		await longPressAt(h, p.x, p.y);
		await h.settle(1800); // the long-press linger ends
		expect(await mapEl(h).evaluate((e) => e.hasAttribute('data-tr-pressing'))).toBe(false);
		await h.page.evaluate(() => {
			const w = window as any;
			w.__geo = navigator.geolocation; w.__watches = 0;
			Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: (ok: (p: unknown) => void) => { w.__watches++; ok({ coords: { longitude: 1, latitude: 1, accuracy: 10 }, timestamp: 1 }); return 3; }, clearWatch: () => {} } });
		});
		await mountWith(h, '', { controls: { locate: true } });
		await h.page.evaluate(() => { const b = document.querySelector<HTMLButtonElement>('[data-testid="trm-locate"]')!; b.click(); b.click(); });
		await h.settle(300);
		expect(await h.page.evaluate(() => (window as any).__watches)).toBe(0);
		await locateBtn(h).click();
		await h.settle(600);
		expect(await h.page.evaluate(() => (window as any).__watches)).toBe(1);
		const dotColor = () => api<string>(h, `(() => { const l = api.map.getAllLayers().find((x) => x.getZIndex() === 30); const f = l.getSource().getFeatures().find((x) => !x.get('acc')); return String(l.getStyleFunction()(f, 1)[1].getImage().getFill().getColor()); })()`);
		const light = await dotColor();
		await h.theme('dark');
		await h.settle(300);
		expect(await dotColor()).not.toBe(light);
		await h.page.evaluate(() => Object.defineProperty(navigator, 'geolocation', { configurable: true, value: (window as any).__geo }));
		expect(h.errors).toEqual([]);
	});

	test('the same mode on another layer re-targets without a new announcement; quick changes set up only the last; unmounting removes the interactions', async ({ h }) => {
		const base = await baseInteractions(h);
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, fitOnLoad: false, drawMode: 'Point', editLayer: 'places', markers: [{ id: 'm', lon: -6, lat: 0 }] }, fns: { onready: READY_WITH(PLACES + `window.__b = new S(); m.addLayer(new V({ source: window.__b, properties: { id: 'b' } }));`), ...FNS }, bind: ['drawMode', 'editLayer', 'snap'] });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		await expect(h.stage.locator('.sr')).toHaveText(/Drawing a point/);
		await h.page.evaluate(() => { (window as any).__h.set('drawMode', 'LineString'); (window as any).__h.set('drawMode', 'Point'); });
		await h.settle(100);
		await h.set('editLayer', 'b');
		await h.set('snap', false);
		await h.settle(300);
		expect(await interactions(h)).toBe(base + 1);
		await clickAt(h, 2, 2);
		expect(await h.page.evaluate(() => (window as any).__b.getFeatures().length)).toBe(1);
		const map = await h.page.evaluateHandle(() => (window as any).__api.map);
		await h.clear();
		expect(await map.evaluate((m: any) => m.getInteractions().getLength())).toBe(base);
		expect(h.errors).toEqual([]);
	});
});
