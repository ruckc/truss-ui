import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #302: truss-ol's `layers` prop (managed vector layers with their own style, visibility, z-order, interactivity and bbox loader),
 * basemap stacks, the `basemaps` list with its switcher and `bind:basemapId`, the `themed` dark-mode filter, the complete simplestyle
 * mapping, and the exported style builders (`createOlStyle`, `createFeatureStyle` from `@ruckc/truss-ol/ol-style`).
 */

const NO_TILES = (k: string) => `/__no-tiles/${k}/{z}/{x}/{y}.png`;
const fc = (features: object[]) => ({ type: 'FeatureCollection', features });
const pt = (id: string | undefined, properties: Record<string, unknown>, lon: number, lat: number) => ({ type: 'Feature', ...(id !== undefined && { id }), properties, geometry: { type: 'Point', coordinates: [lon, lat] } });
const line = (id: string, properties: Record<string, unknown>, coords: number[][]) => ({ type: 'Feature', id, properties, geometry: { type: 'LineString', coordinates: coords } });

const FNS = { onready: "(ev) => (api) => { window.__api = api; }", onselect: "(ev) => (s) => ev('select', s)", onbasemapchange: "(ev) => (id) => ev('basemap', id)" };
type Opts = { bind?: string[]; fns?: Record<string, string>; combo?: Record<string, unknown> };
const mount = async (h: Harness, props: Record<string, unknown>, o: Opts = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; (window as any).__log = []; });
	await h.mount('Map', { ...MAP, ...o.combo }, { props: { height: 400, center: [0, 0], zoom: 4, ...props }, fns: { ...FNS, ...o.fns }, bind: o.bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** Run `js` in the page with `api` (the Map's), `h` (the harness) and `log` (window.__log) in scope. */
const run = <T = any>(h: Harness, js: string): Promise<T> =>
	h.page.evaluate((src) => new Function('api', 'h', 'log', `return (${src})`)((window as any).__api, (window as any).__h, (window as any).__log), js);
/** Replace the bound `layers` with the value of `js` (built in the page, so it may hold functions and OpenLayers objects). */
const setLayers = (h: Harness, js: string) => h.page.evaluate((src) => (window as any).__h.set('layers', new Function('log', `return (${src})`)((window as any).__log)), js);
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const clickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.settle(350); await h.page.mouse.click(p.x, p.y); await h.settle(450); };
/** The first style a feature of an app layer gets now: radius, fill, stroke, stroke width, text, and how many styles. */
const look = (h: Harness, layer: string, id: string) => run(h, `(() => {
	const l = api.layer(${JSON.stringify(layer)}), f = l.getSource().getFeatureById(${JSON.stringify(id)});
	const st = l.getStyleFunction()(f, 1), all = Array.isArray(st) ? st : [st], s = all[all.length > 1 && f.getGeometry().getType() === 'Point' ? 1 : 0];
	const img = s.getImage();
	return { n: all.length, radius: img?.getRadius?.(), fill: img ? img.getFill()?.getColor() : s.getFill()?.getColor(), stroke: img ? img.getStroke()?.getColor() : s.getStroke()?.getColor(), width: img ? img.getStroke()?.getWidth() : s.getStroke()?.getWidth(), text: s.getText()?.getText(), texts: all.map((x) => x.getText()?.getText()).filter(Boolean) };
})()`);
const waitStyles = (h: Harness) => h.page.waitForFunction(() => !!(window as any).__h.lib.mapOlStyle);

test.describe('#302 simplestyle and basemap helpers', () => {
	test('propertyStyle reads all of simplestyle-spec 1.1: marker-color, named and numeric marker-size, marker-symbol, stroke-opacity; values that do not parse are dropped', async ({ h }) => {
		const ps = (p: object) => h.lib('mapUtil.propertyStyle', p);
		expect(await ps({ 'marker-color': '#f00', 'marker-size': 'large', 'marker-symbol': ' 3 ', stroke: '#00f', 'stroke-width': '4', 'stroke-opacity': 2, fill: '#0f0', 'fill-opacity': '-1', title: 'T' }))
			.toEqual({ markerColor: '#f00', radius: 10, symbol: '3', stroke: '#00f', strokeWidth: 4, strokeOpacity: 1, fill: '#0f0', opacity: 0, label: 'T' });
		expect(await ps({ 'marker-size': 'small' })).toEqual({ radius: 5 });
		expect(await ps({ 'marker-size': ' MEDIUM ' })).toEqual({ radius: 7 });
		expect(await ps({ 'marker-size': 12 })).toEqual({ radius: 12 });
		expect(await ps({ 'marker-size': 'huge', 'marker-symbol': '', 'stroke-width': 'abc', fill: '  ', 'marker-color': 5, 'fill-opacity': {} })).toEqual({});
		expect(await ps({ 'marker-symbol': 7, 'stroke-opacity': '0.25' })).toEqual({ symbol: '7', strokeOpacity: 0.25 });
		expect(await ps({ 'marker-color': '#f00', style: { markerColor: '#0f0' } })).toEqual({ markerColor: '#0f0' }); // a style object still wins
		// the default popup leaves every simplestyle key out
		expect(await h.lib('mapUtil.popupEntries', { name: 'A', 'marker-color': '#f00', 'marker-symbol': 'x', 'stroke-opacity': 1, 'marker-size': 'small', n: 1 })).toEqual([['name', 'A'], ['n', '1']]);
	});

	test('drawableSymbol keeps one or two characters (an emoji is one) and numbers up to 999, not Maki icon names', async ({ h }) => {
		const d = (s?: string) => h.lib('mapUtil.drawableSymbol', s);
		expect(await d(undefined)).toBeUndefined();
		expect(await d('')).toBeUndefined();
		for (const s of ['a', 'AB', '7', '42', '999', '🚲', '👩‍👩‍👧']) expect(await d(s)).toBe(s);
		for (const s of ['1000', 'rail', 'abc']) expect(await d(s)).toBeUndefined();
	});

	test('basemapTiles: OSM is themed, tile URLs and stacks are not unless asked; a layer of a stack can override the stack', async ({ h }) => {
		const t = (b: unknown) => h.lib('mapUtil.basemapTiles', b);
		expect(await t('none')).toBe('none');
		expect(await t({ id: 'x', none: true })).toBe('none');
		// #451: OSM tiles carry strict-origin-when-cross-origin unless told otherwise
		expect(await t('osm')).toEqual([{ osm: true, maxZoom: 19, themed: true, referrerPolicy: 'strict-origin-when-cross-origin' }]);
		expect(await t({ osm: true, attribution: 'A', maxZoom: 17, themed: false })).toEqual([{ osm: true, attribution: 'A', maxZoom: 17, themed: false, referrerPolicy: 'strict-origin-when-cross-origin' }]);
		expect(await t({ url: 'u', opacity: 0.5, minZoom: 2 })).toEqual([{ osm: false, url: 'u', maxZoom: 19, minZoom: 2, opacity: 0.5, themed: false }]);
		expect(await t({ url: 'u', themed: true })).toMatchObject([{ themed: true }]);
		const st = await t({ themed: true, layers: [{ url: 'a' }, { url: 'b', themed: false }, { osm: true }] });
		expect(st.map((l: any) => l.themed)).toEqual([true, false, true]);
		expect((await t({ layers: [{ url: 'a' }, { osm: true }] })).map((l: any) => l.themed)).toEqual([false, true]);
		expect(await t(undefined)).toEqual([]);
		expect(await t({})).toEqual([]);
		expect(await t('weird')).toEqual([]);
		expect(await h.lib('mapUtil.pickBasemap', [{ id: 'a' }, { id: 'b' }], 'b')).toEqual({ id: 'b' });
		expect(await h.lib('mapUtil.pickBasemap', [{ id: 'a' }, { id: 'b' }], 'zz')).toEqual({ id: 'a' });
		expect(await h.lib('mapUtil.pickBasemap', undefined, 'a')).toBeUndefined();
	});

	test('esriBasemaps: imagery, streets, topo and imagery with the World_Boundaries_and_Places labels, each with Esri\'s credits and never themed', async ({ h }) => {
		const e = await h.page.evaluate(() => (window as any).__h.lib.mapUtil.esriBasemaps);
		expect(Object.keys(e)).toEqual(['imagery', 'streets', 'topo', 'hybrid']);
		expect(e.imagery.layers[0].url).toContain('/World_Imagery/MapServer/tile/{z}/{y}/{x}');
		expect(e.streets.layers[0].url).toContain('/World_Street_Map/');
		expect(e.topo.layers[0].url).toContain('/World_Topo_Map/');
		expect(e.hybrid.layers.map((l: any) => l.url.split('/services/')[1])).toEqual(['World_Imagery/MapServer/tile/{z}/{y}/{x}', 'Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}']);
		for (const b of Object.values(e) as any[]) {
			expect(b.layers[0].attribution[0]).toMatch(/^Powered by <a href="https:\/\/www\.esri\.com"/);
			expect(b.layers[0].attribution[1]).toContain('GIS User Community');
			expect(b.layers[0].attribution[1]).not.toContain('Powered by');
			expect((await h.lib('mapUtil.basemapTiles', b)).every((l: any) => !l.themed)).toBe(true);
		}
	});
});

test.describe('#302 createOlStyle and createFeatureStyle', () => {
	test('createOlStyle: points use marker-color over fill, symbols, stroke opacity, the selection look, pies, labels and tokens', async ({ h }) => {
		await waitStyles(h);
		const r = await h.page.evaluate(() => {
			const { createOlStyle } = (window as any).__h.lib.mapOlStyle;
			const sum = (st: any[]) => st.map((s) => { const i = s.getImage(); return { r: i?.getRadius?.(), fill: i ? i.getFill?.()?.getColor() : s.getFill()?.getColor(), stroke: i ? i.getStroke?.()?.getColor() : s.getStroke()?.getColor(), w: i ? i.getStroke?.()?.getWidth() : s.getStroke()?.getWidth(), text: s.getText()?.getText(), tfill: s.getText()?.getFill()?.getColor(), off: s.getText()?.getOffsetY() }; });
			const P = { geometryType: 'Point' };
			return {
				marker: sum(createOlStyle({ markerColor: '#ff0000', fill: '#00ff00', radius: 6 }, P)),
				fillOnly: sum(createOlStyle({ fill: '#00ff00' }, P)),
				light: sum(createOlStyle({ symbol: 'A', markerColor: '#ffff00' }, P)),
				dark: sum(createOlStyle({ symbol: '12', markerColor: '#000080', radius: 12 }, P)),
				themed: sum(createOlStyle({ symbol: '🚲' }, { ...P, tokens: { 'on-primary': '#010203' } })),
				colored: sum(createOlStyle({ symbol: 'x' }, { ...P, color: '#ffffff' })),
				maki: sum(createOlStyle({ symbol: 'rail' }, P)),
				both: sum(createOlStyle({ symbol: 'A', label: 'Depot' }, { ...P, selected: true })),
				strokeOp: sum(createOlStyle({ stroke: '#0000ff', strokeOpacity: 0.5 }, P)),
				pie: sum(createOlStyle({ colors: ['#f00', '#00f'], label: 'P' }, { ...P, selected: true })),
				pieLone: createOlStyle({ colors: ['#f00'] }, P).length,
				shape: sum(createOlStyle({ stroke: '#0000ff', strokeOpacity: 0.5, fill: '#ff0000', label: 'Zone' }, { geometryType: 'Polygon' })),
				shapeSel: sum(createOlStyle({ fill: '#ff0000', opacity: 0.9, strokeWidth: 3 }, { geometryType: 'Polygon', selected: true, tokens: { primary: '#123456' } })),
				noType: sum(createOlStyle({}, { tokens: { primary: '#123456' } })),
				pieStroke: sum(createOlStyle({ stroke: { color: '#000000', width: 4 } }, { geometryType: 'LineString' })),
				noLabels: sum(createOlStyle({ label: 'L' }, { geometryType: 'LineString', labels: false })),
				nullLabel: sum(createOlStyle({ label: null }, P))
			};
		});
		expect(r.marker).toEqual([{ r: 6, fill: '#ff0000', stroke: '#ffffff', w: 1.5, text: undefined, tfill: undefined, off: undefined }]);
		expect(r.fillOnly[0]).toMatchObject({ r: 5, fill: '#00ff00' });
		expect(r.light[0]).toMatchObject({ r: 9, fill: '#ffff00', text: 'A', tfill: '#111111' }); // grown to hold the symbol, dark ink on yellow
		expect(r.dark[0]).toMatchObject({ r: 12, text: '12', tfill: '#ffffff' });
		expect(r.themed[0]).toMatchObject({ text: '🚲', tfill: '#010203' }); // on the default (primary) marker: the on-primary token
		expect(r.colored[0]).toMatchObject({ fill: '#ffffff', tfill: '#111111' });
		expect(r.maki).toEqual([{ r: 5, fill: '#1f5f8b', stroke: '#ffffff', w: 1.5, text: undefined, tfill: undefined, off: undefined }]); // a Maki name draws a plain dot
		expect(r.both.map((s: any) => [s.r, s.text, s.off])).toEqual([[17, undefined, undefined], [11, 'A', 0], [undefined, 'Depot', 23]]);
		expect(r.strokeOp[0].stroke).toBe('rgba(0,0,255,0.5)');
		expect(r.pie.map((s: any) => [s.r, s.stroke, s.text])).toEqual([[11, '#1f5f8b', undefined], [undefined, undefined, 'P']]);
		expect(r.pieLone).toBe(1);
		expect(r.shape).toEqual([{ r: undefined, fill: 'rgba(255,0,0,0.14)', stroke: 'rgba(0,0,255,0.5)', w: 2.5, text: 'Zone', tfill: '#1b1c1f', off: 0 }]);
		expect(r.shapeSel[0]).toMatchObject({ fill: 'rgba(255,0,0,1)', stroke: '#123456', w: 4.5 });
		expect(r.noType[0]).toMatchObject({ fill: 'rgba(18,52,86,0.14)', stroke: '#123456' });
		expect(r.pieStroke[0]).toMatchObject({ stroke: '#000000', w: 4 });
		expect(r.noLabels[0].text).toBeUndefined();
		expect(r.nullLabel[0].text).toBeUndefined();
	});

	test('createFeatureStyle: a style object or function under the feature\'s own simplestyle (unless simplestyle: false), selection, labels, tokens and a cache', async ({ h }) => {
		await waitStyles(h);
		const r = await h.page.evaluate(() => {
			const { createFeatureStyle, readMapTokens, DEFAULT_TOKENS } = (window as any).__h.lib.mapOlStyle;
			// a minimal feature: what an OpenLayers style function reads
			const feat = (id: string, type: string | null, props: Record<string, unknown>) => ({ getId: () => id, getGeometry: () => (type ? { getType: () => type } : null), getProperties: () => props });
			let reads = 0;
			const sel = new Set(['b']);
			const fn = createFeatureStyle({
				style: (p: any, f: any) => ({ markerColor: p.kind === 'hot' ? '#ff0000' : '#0000ff', label: f.type === 'Point' ? String(f.id) : undefined }),
				selected: (f: any) => sel.has(f.getId()),
				tokens: () => { reads++; return { primary: '#222222' }; },
				labels: (res: number) => res < 100
			});
			const a = feat('a', 'Point', { kind: 'hot' }), b = feat('b', 'Point', { 'marker-color': '#00ff00' });
			const sa = fn(a, 1), sa2 = fn(a, 1), sb = fn(b, 1), far = fn(a, 1000);
			const readsBefore = reads;
			fn.reset();
			fn(a, 1);
			const flat = createFeatureStyle({ style: { stroke: '#abcdef' }, simplestyle: false });
			const plain = createFeatureStyle();
			const big = createFeatureStyle({ tokens: { primary: '#333333' } });
			for (let i = 0; i < 2001; i++) big(feat(String(i), 'Point', { 'marker-size': i }), 1);
			return {
				a: sa[0].getImage().getFill().getColor(), cached: sa === sa2, label: sa[0].getText().getText(), far: far[0].getText(),
				b: [sb.length, sb[1].getImage().getFill().getColor()], reads: [readsBefore, reads],
				flat: flat(feat('x', 'LineString', { stroke: '#ff0000' }), 1)[0].getStroke().getColor(),
				plain: plain(feat('y', 'LineString', {}), 1)[0].getStroke().getColor(),
				none: plain(feat('z', null, {}), 1),
				big: big(feat('9', 'Point', {}), 1)[0].getImage().getFill().getColor(),
				tokens: Object.keys(readMapTokens(document.body)).sort(), dflt: DEFAULT_TOKENS.primary
			};
		});
		expect(r.a).toBe('#ff0000');
		expect(r.cached).toBe(true); // one Style per distinct look
		expect(r.label).toBe('a');
		expect(r.far).toBeNull(); // labels(resolution) said no
		expect(r.b).toEqual([2, '#00ff00']); // the feature's marker-color beats the layer style; selected: halo + dot
		expect(r.reads).toEqual([1, 2]); // tokens are read when the cache is empty, again after reset()
		expect(r.flat).toBe('#abcdef'); // simplestyle: false ignores the feature's own stroke
		expect(r.plain).toBe('#1f5f8b');
		expect(r.none).toBeUndefined();
		expect(r.big).toBe('#333333'); // past 2000 looks the cache starts over, still with its tokens
		expect(r.tokens).toEqual(['on-primary', 'on-surface', 'outline', 'primary', 'surface']);
		expect(r.dflt).toBe('#1f5f8b');
	});
});

const POIS = fc([pt('p1', { name: 'Depot', 'marker-color': '#ff0000', 'marker-symbol': '1', 'marker-size': 'large' }, -4, 0), pt('p2', { name: 'Gate', 'marker-symbol': 'rail' }, 4, 0), pt(undefined, { id: 'p3', name: 'By prop' }, 0, 4), pt(undefined, { name: 'Anon' }, 0, -4)]);
const ROADS = fc([line('r1', { name: 'Road', 'stroke-opacity': 0.5 }, [[-8, 6], [8, 6]])]);

test.describe('#302 layers', () => {
	test('each entry becomes a vector layer with its own style, z-order, visibility, opacity, label and ids; selection reports its id', async ({ h }) => {
		await mount(h, { layers: [
			{ id: 'pois', label: 'Points of interest', geojson: POIS },
			{ id: 'roads', geojson: ROADS, style: { stroke: '#00aa00', strokeWidth: 5 }, opacity: 0.8 },
			{ id: 'off', geojson: fc([pt('o1', {}, 1, 1)]), visible: false, zIndex: 5, declutter: true }
		] });
		const info = await run(h, `['pois', 'roads', 'off'].map((id) => { const l = api.layer(id); return [l.getZIndex(), l.getVisible(), l.getOpacity(), l.get('label'), l.get('trussInteractive'), !!l.getDeclutter(), l.getSource().getFeatures().map((f) => f.getId()).sort()]; })`);
		expect(info).toEqual([
			[30, true, 1, 'Points of interest', true, false, ['3', 'p1', 'p2', 'p3']],
			[31, true, 0.8, undefined, true, false, ['r1']],
			[5, false, 1, undefined, true, true, ['o1']]
		]);
		expect(await run(h, `api.layer('nope')`)).toBeUndefined();
		expect(await look(h, 'pois', 'p1')).toMatchObject({ n: 1, radius: 10, fill: '#ff0000', text: '1' });
		expect(await look(h, 'pois', 'p2')).toMatchObject({ radius: 5, text: undefined });
		expect(await look(h, 'roads', 'r1')).toMatchObject({ stroke: 'rgba(0,170,0,0.5)', width: 5 });
		// click: the #300 hit testing reports the layer
		await clickAt(h, -4, 0);
		expect(await h.val('selected')).toBe('p1');
		expect((await h.events('select')).at(-1)!.args[0]).toEqual({ type: 'feature', id: 'p1', properties: { name: 'Depot', 'marker-color': '#ff0000', 'marker-symbol': '1', 'marker-size': 'large' }, geometryType: 'Point', layer: 'pois', lonLat: [expect.closeTo(-4, 4), expect.closeTo(0, 4)] });
		expect((await look(h, 'pois', 'p1')).n).toBe(2); // the selection halo
		await expect(h.stage.locator('.popup .card')).toContainText('Depot');
		// select() by layer id and feature id
		expect(await run(h, `api.select('roads', 'r1')`)).toBe(true);
		expect((await look(h, 'roads', 'r1')).width).toBe(6.5);
		expect((await look(h, 'pois', 'p1')).n).toBe(1);
		expect(await run(h, `api.select('roads', 'zz')`)).toBe(false);
		// the component exports the same two helpers
		expect(await h.page.evaluate(() => (window as any).__h.call('layer', 'roads') === (window as any).__api.layer('roads'))).toBe(true);
	});

	test('interactive: false layers take no clicks; hidden layers neither; keyboard selection reaches interactive ones; fit() covers every visible layer', async ({ h }) => {
		await mount(h, { center: [40, 40], zoom: 3, layers: [
			{ id: 'bg', geojson: fc([pt('b1', {}, 0, 0)]), interactive: false },
			{ id: 'far', geojson: fc([pt('f1', {}, 60, 20)]), interactive: false },
			{ id: 'gone', geojson: fc([pt('g1', {}, -60, -20)]), visible: false },
			{ id: 'hit', geojson: fc([pt('h1', { name: 'H' }, 40, 40)]) }
		] });
		await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0], zoom: 5 }));
		await h.settle(200);
		await clickAt(h, 0, 0);
		expect(await h.val('selected')).toBeUndefined();
		await h.page.evaluate(() => (window as any).__api.setView({ center: [40, 40], zoom: 5 }));
		await h.settle(300);
		await h.stage.locator('.trm .map').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('h1');
		expect((await h.events('select')).at(-1)!.args[0]).toMatchObject({ layer: 'hit' });
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { duration: 0 }));
		const ext = (await run(h, `api.getView()`)).extent;
		expect(ext[0] <= 0 && ext[2] >= 60 && ext[3] >= 40).toBe(true); // bg (0,0) and far (60,20) count although not interactive...
		expect(ext[0] > -60).toBe(true); // ...the hidden layer does not
	});

	test('reactive: unchanged layers are kept, changes are applied in place, removed layers go (and their selection), new ones are added', async ({ h }) => {
		await mount(h, { layers: [] }, { bind: ['layers'] });
		await setLayers(h, `[{ id: 'a', geojson: ${JSON.stringify(POIS)} }, { id: 'b', geojson: ${JSON.stringify(ROADS)}, style: { stroke: '#111111' } }]`);
		await h.settle(200);
		await run(h, `(window.__a = api.layer('a'), window.__b = api.layer('b'), 1)`);
		expect(await run(h, `api.select('a', 'p2')`)).toBe(true);
		await h.settle(100);
		await expect(h.stage.locator('.popup .card')).toBeVisible();
		await setLayers(h, `[{ id: 'a', geojson: ${JSON.stringify(POIS)}, visible: false, zIndex: 50, opacity: 0.5, label: 'A', interactive: false }, { id: 'b', geojson: ${JSON.stringify(ROADS)}, style: { stroke: '#222222' } }, { id: 'c', geojson: ${JSON.stringify(fc([pt('c1', {}, 2, 2)]))} }]`);
		await h.settle(200);
		expect(await run(h, `[api.layer('a') === window.__a, api.layer('b') === window.__b, !!api.layer('c')]`)).toEqual([true, true, true]);
		expect(await run(h, `(() => { const l = api.layer('a'); return [l.getVisible(), l.getZIndex(), l.getOpacity(), l.get('label'), l.get('trussInteractive')]; })()`)).toEqual([false, 50, 0.5, 'A', false]);
		expect((await look(h, 'b', 'r1')).stroke).toBe('rgba(34,34,34,0.5)');
		expect(await run(h, `api.layer('c').getZIndex()`)).toBe(32);
		// simplestyle switched off rebuilds the style function; new GeoJSON replaces the features
		await setLayers(h, `[{ id: 'b', geojson: ${JSON.stringify(fc([line('r2', { stroke: '#ff0000' }, [[0, 0], [1, 1]])]))}, style: { stroke: '#333333' }, simplestyle: false }]`);
		await h.settle(200);
		expect(await run(h, `[!!api.layer('a'), api.map.getAllLayers().includes(window.__a), api.layer('b').getSource().getFeatures().map((f) => f.getId())]`)).toEqual([false, false, ['r2']]);
		expect((await look(h, 'b', 'r2')).stroke).toBe('#333333');
		await expect(h.stage.locator('.popup .card')).toHaveCount(0); // the selected feature's layer went
		// and back on: the feature's own colour wins again; no geojson clears the layer
		await setLayers(h, `[{ id: 'b', geojson: ${JSON.stringify(fc([line('r2', { stroke: '#ff0000' }, [[0, 0], [1, 1]])]))}, style: { stroke: '#333333' } }]`);
		await h.settle(150);
		expect((await look(h, 'b', 'r2')).stroke).toBe('#ff0000');
		await setLayers(h, `[{ id: 'b' }]`);
		await h.settle(150);
		expect(await run(h, `api.layer('b').getSource().getFeatures().length`)).toBe(0);
		expect(h.errors).toEqual([]);
	});

	test('a style function and a source of your own: the Map draws, restyles and hit-tests it but leaves the source to you', async ({ h }) => {
		// OpenLayers' classes, taken from the map's own marker layer (the page has no `ol` import of its own)
		// (the harness state holds an OpenLayers source and a function here, so this test reads its events from the page, not h.events)
		await mount(h, { layers: [], markers: [{ id: 'm', lon: 30, lat: 30 }] }, { bind: ['layers'], fns: { onselect: "(ev) => (s) => window.__log.push(s)" } });
		await setLayers(h, `(() => {
			const own = window.__api.map.getAllLayers().find((l) => l.getZIndex() === 20), f0 = own.getSource().getFeatures()[0];
			const src = new (own.getSource().constructor)();
			const f = new f0.constructor({ geometry: new (f0.getGeometry().constructor)(window.__h.lib.mapUtil.project(0, 0)), hot: true }); f.setId('x');
			src.addFeature(f);
			window.__src = src;
			return [{ id: 'own', source: src, style: (p, f) => ({ markerColor: p.hot ? '#ff0000' : '#0000ff', radius: f.type === 'Point' ? 8 : 1 }) }];
		})()`);
		await h.settle(150);
		expect(await run(h, `api.layer('own').getSource() === window.__src`)).toBe(true);
		expect(await look(h, 'own', 'x')).toMatchObject({ radius: 8, fill: '#ff0000' });
		await clickAt(h, 0, 0);
		expect(await run(h, `log.at(-1)`)).toMatchObject({ id: 'x', layer: 'own' });
		// swap the source for another one, then back to the layer's own (no source)
		await setLayers(h, `[{ id: 'own' }]`);
		await h.settle(100);
		expect(await run(h, `api.layer('own').getSource() !== window.__src`)).toBe(true);
		expect(await run(h, `window.__src.getFeatures().length`)).toBe(1); // never cleared
	});

	test('the theme and labelMinZoom reach layer styles', async ({ h }) => {
		await mount(h, { labelMinZoom: 6, layers: [{ id: 'l', geojson: fc([line('r', { title: 'Road' }, [[-8, 0], [8, 0]])]) }] });
		const light = await look(h, 'l', 'r');
		expect(light.text).toBeUndefined(); // zoom 4 < labelMinZoom 6
		await h.page.evaluate(() => (window as any).__api.setView({ zoom: 7 }));
		await h.settle(200);
		expect((await look(h, 'l', 'r')).text).toBe('Road');
		await h.theme('dark');
		await h.settle(400);
		const dark = await look(h, 'l', 'r');
		expect(dark.stroke).not.toBe(light.stroke); // the dark primary token
	});
});

test.describe('#302 bbox loader', () => {
	const LOADER = `(log) => [{ id: 'big', loader: async (r) => {
		log.push(['load', r.bbox.map((v) => Math.round(v)), Math.round(r.zoom)]);
		const mode = window.__mode;
		if (mode === 'fail') throw new Error('boom');
		if (mode === 'failstr') throw 'bad';
		if (mode === 'slowfail') { await new Promise((res) => setTimeout(res, 800)); throw new Error('late'); }
		if (mode === 'slow') { await new Promise((res) => setTimeout(res, 400)); log.push(['aborted', r.signal.aborted]); }
		if (mode === 'null') return null;
		const features = [{ type: 'Feature', id: 'f' + log.length, properties: {}, geometry: { type: 'Point', coordinates: [(r.bbox[0] + r.bbox[2]) / 2, (r.bbox[1] + r.bbox[3]) / 2] } }];
		return mode === 'array' ? features : { geojson: { type: 'FeatureCollection', features }, truncated: !!window.__trunc };
	}, onload: (s) => log.push(['state', s]) }]`;
	const setLoader = (h: Harness) => setLayers(h, `(${LOADER})(log)`);
	const loads = (h: Harness) => h.page.evaluate(() => (window as any).__log.filter((x: any) => x[0] === 'load').length);
	const states = (h: Harness) => h.page.evaluate(() => (window as any).__log.filter((x: any) => x[0] === 'state').map((x: any) => x[1]));
	const move = async (h: Harness, center: [number, number], zoom = 4) => { await h.page.evaluate(([c, z]) => (window as any).__api.setView({ center: c, zoom: z }), [center, zoom] as const); await h.settle(450); };

	test('loads the padded view, skips moves inside it, loads again outside it, when truncated, on reloadLayer, and reports its state', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).__mode = undefined; (window as any).__trunc = false; });
		await mount(h, { layers: [] }, { bind: ['layers'] });
		await setLoader(h);
		await h.settle(400);
		const first = await h.page.evaluate(() => (window as any).__log.find((x: any) => x[0] === 'load'));
		const v = (await run(h, `api.getView()`)).extent;
		expect(first[1][0]).toBeLessThan(v[0]); // padded by a quarter on each side...
		expect(first[1][2]).toBeGreaterThan(v[2]);
		expect(first[2]).toBe(4);
		expect(await states(h)).toEqual([{ loading: true, count: 0, truncated: false }, { loading: false, count: 1, truncated: false }]);
		expect(await run(h, `api.layer('big').getSource().getFeatures().length`)).toBe(1);
		await move(h, [1, 1]);
		expect(await loads(h)).toBe(1); // inside what was loaded
		await move(h, [80, 30]);
		expect(await loads(h)).toBe(2);
		await h.page.evaluate(() => { (window as any).__trunc = true; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(200);
		expect(await loads(h)).toBe(3);
		await move(h, [80.5, 30]);
		expect(await loads(h)).toBe(4); // truncated: any move loads again
		await run(h, `api.reloadLayer('nope')`); // unknown ids are ignored
		expect((await states(h)).at(-1)).toEqual({ loading: false, count: 1, truncated: true });
	});

	test('errors are reported, a request the view outran is aborted and ignored, plain GeoJSON and null answers work, hidden layers wait', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).__mode = 'fail'; (window as any).__trunc = false; });
		await mount(h, { layers: [] }, { bind: ['layers'] });
		await setLoader(h);
		await h.settle(300);
		expect((await states(h)).at(-1)).toEqual({ loading: false, count: 0, truncated: false, error: 'boom' });
		await h.page.evaluate(() => { (window as any).__mode = 'failstr'; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(200);
		expect((await states(h)).at(-1).error).toBe('bad');
		// slow, then outrun by a move: the first answer is dropped
		await h.page.evaluate(() => { (window as any).__mode = 'slow'; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(50);
		await h.page.evaluate(() => (window as any).__api.setView({ center: [100, 40] }));
		await h.settle(1200);
		expect(await h.page.evaluate(() => (window as any).__log.filter((x: any) => x[0] === 'aborted').map((x: any) => x[1]))).toEqual([true, false]);
		const id = await run(h, `api.layer('big').getSource().getFeatures().map((f) => f.getId())`);
		expect(id).toHaveLength(1);
		// a request the view outran fails afterwards (as an aborted fetch does): that error is not reported either
		await h.page.evaluate(() => { (window as any).__mode = 'slowfail'; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(50);
		await h.page.evaluate(() => { (window as any).__mode = undefined; (window as any).__api.setView({ center: [-60, 20] }); });
		await h.settle(1200);
		expect((await states(h)).filter((s: any) => s.error === 'late')).toEqual([]);
		expect((await states(h)).at(-1)).toEqual({ loading: false, count: 1, truncated: false });
		// an array of features, then null (no features)
		await h.page.evaluate(() => { (window as any).__mode = 'array'; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(200);
		expect(await run(h, `api.layer('big').getSource().getFeatures().length`)).toBe(1);
		await h.page.evaluate(() => { (window as any).__mode = 'null'; });
		await run(h, `api.reloadLayer('big')`);
		await h.settle(200);
		expect(await run(h, `api.layer('big').getSource().getFeatures().length`)).toBe(0);
		// hidden: nothing loads until it shows again; dropping the loader stops it
		await h.page.evaluate(() => { (window as any).__mode = undefined; });
		const n = await loads(h);
		await h.page.evaluate((src) => { const l = new Function('log', `return (${src})(log)`)((window as any).__log); l[0].visible = false; (window as any).__L = l; (window as any).__h.set('layers', l); }, LOADER);
		await h.settle(100);
		await run(h, `api.reloadLayer('big')`);
		await move(h, [-100, -40]);
		expect(await loads(h)).toBe(n);
		await h.page.evaluate(() => { const l = (window as any).__L.map((x: any) => ({ ...x, visible: true })); (window as any).__h.set('layers', l); });
		await h.settle(300);
		expect(await loads(h)).toBe(n + 1);
		await h.page.evaluate(() => { (window as any).__h.set('layers', [{ id: 'big' }]); });
		await move(h, [50, -50]);
		expect(await loads(h)).toBe(n + 1);
		await h.page.evaluate(() => { (window as any).__h.set('layers', []); });
		await h.settle(100);
		expect(h.errors).toEqual([]);
	});

	test('a loader on a map without a size waits for one', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).__mode = undefined; });
		await mount(h, { layers: [] }, { bind: ['layers'] });
		await h.page.evaluate(() => (window as any).__api.map.setSize([0, 0]));
		await setLoader(h);
		await h.settle(200);
		expect(await loads(h)).toBe(0);
		await h.page.evaluate(() => (window as any).__api.updateSize());
		await run(h, `api.reloadLayer('big')`);
		await h.settle(200);
		expect(await loads(h)).toBe(1);
	});
});

test.describe('#308 attribution of stacked basemaps', () => {
	const items = (h: Harness) => h.stage.locator('.ol-attribution li').evaluateAll((els) => els.map((e) => e.textContent));
	const hybrid = (h: Harness) => h.page.evaluate(() => (window as any).__h.lib.mapUtil.esriBasemaps.hybrid);

	test('the hybrid shows "Powered by Esri" once and each layer\'s credit as its own item, with a separator', async ({ h }) => {
		const b = await hybrid(h);
		const layers = b.layers.map((l: any) => ({ ...l, url: NO_TILES(l.url.includes('Reference') ? 'ref' : 'img') }));
		await mount(h, { basemap: { layers } }, { combo: { basemap: undefined } });
		const li = await items(h);
		expect(li.length).toBe(3);
		expect(li.filter((t) => t!.includes('Powered by Esri')).length).toBe(1);
		expect(li[1]).toContain('GIS User Community');
		expect(li[2]).toContain('Esri, HERE, Garmin');
		expect((await h.stage.locator('.ol-attribution').innerText()).match(/Powered by Esri/g)?.length).toBe(1);
		expect(await h.stage.locator('.ol-attribution li').first().evaluate((e) => getComputedStyle(e, '::after').content)).toBe('" | "');
		expect(await h.stage.locator('.ol-attribution li').last().evaluate((e) => getComputedStyle(e, '::after').content)).toMatch(/none|normal/);
	});

	test('switching the basemap updates the credits; a custom stack de-duplicates a shared fragment', async ({ h }) => {
		const mk = (k: string, attribution: string | string[]) => ({ url: NO_TILES(k), attribution });
		await mount(h, { basemap: { layers: [mk('a', ['Shared', 'One']), mk('b', ['Shared', 'Two'])] } }, { combo: { basemap: undefined }, bind: ['basemap'] });
		expect(await items(h)).toEqual(['Shared', 'One', 'Two']);
		await h.set('basemap', { layers: [mk('c', 'Only three')] });
		await h.settle(400);
		expect(await items(h)).toEqual(['Only three']);
		await mount(h, { basemaps: [{ id: 'p', layers: [mk('a', ['Shared', 'One'])] }, { id: 'q', layers: [mk('b', ['Shared', 'Two'])] }], basemapId: 'p' }, { combo: { basemap: undefined }, bind: ['basemapId'] });
		expect(await items(h)).toEqual(['Shared', 'One']);
		await h.set('basemapId', 'q');
		await h.settle(400);
		expect(await items(h)).toEqual(['Shared', 'Two']);
	});
});

test.describe('#302 basemaps', () => {
	const tiles = (h: Harness) => run(h, `api.map.getAllLayers().filter((l) => l.getZIndex() === 0 && l.getSource()?.getUrls).map((l) => [l.getClassName(), l.getOpacity(), l.getSource().getUrls()?.[0] ?? 'osm'])`);
	const filters = (h: Harness) => h.stage.locator('.tr-basemap').evaluateAll((els) => els.map((e) => [e.className, getComputedStyle(e).filter]));

	test('a stack draws its layers bottom to top; only themed layers are inverted in dark mode, so imagery keeps its colours', async ({ h }) => {
		await mount(h, { basemap: { layers: [{ url: NO_TILES('img'), opacity: 0.9, minZoom: 1 }, { url: NO_TILES('ref'), attribution: 'Labels' }] } }, { combo: { basemap: undefined } });
		expect(await tiles(h)).toEqual([['tr-basemap tr-basemap-plain', 0.9, NO_TILES('img')], ['tr-basemap tr-basemap-plain', 1, NO_TILES('ref')]]);
		await h.theme('dark');
		await h.settle(300);
		for (const [, f] of await filters(h)) expect(f).toBe('none');
		await mount(h, { basemap: { url: NO_TILES('t'), themed: true } }, { combo: { basemap: undefined } });
		await h.settle(300);
		expect((await filters(h)).map(([, f]) => f)).toEqual([expect.stringContaining('invert(1)')]);
		// a plain URL in the system dark scheme: not themed either
		await h.theme('system');
		await h.page.emulateMedia({ colorScheme: 'dark' });
		await mount(h, { basemap: { url: NO_TILES('u') } }, { combo: { basemap: undefined } });
		expect((await filters(h)).map(([, f]) => f)).toEqual(['none']);
		await h.page.emulateMedia({ colorScheme: 'light' });
	});

	test('OSM stays themed; a theme change keeps the tiles; a new basemap replaces them', async ({ h }) => {
		await h.page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
		await mount(h, { basemap: 'osm' }, { combo: { basemap: undefined }, bind: ['basemap'] });
		expect(await tiles(h)).toEqual([['tr-basemap', 1, expect.stringContaining('openstreetmap')]]);
		await run(h, `(window.__t = api.map.getAllLayers().find((l) => l.getZIndex() === 0), 1)`);
		await h.theme('dark');
		await h.settle(300);
		expect((await filters(h)).map(([, f]) => f)).toEqual([expect.stringContaining('invert(1)')]);
		expect(await run(h, `api.map.getAllLayers().includes(window.__t)`)).toBe(true);
		await h.set('basemap', { osm: true, themed: false });
		await h.settle(300);
		expect(await run(h, `api.map.getAllLayers().includes(window.__t)`)).toBe(false);
		expect((await filters(h)).map(([, f]) => f)).toEqual(['none']);
		await h.set('basemap', 'none');
		await h.settle(200);
		expect(await tiles(h)).toEqual([]);
	});

	const LIST = [
		{ id: 'esri-streets', layers: [{ url: NO_TILES('s') }] },
		{ id: 'esri-hybrid', layers: [{ url: NO_TILES('i') }, { url: NO_TILES('l') }] },
		{ id: 'plain', label: 'Plain', none: true }
	];

	test('the switcher lists the basemaps, marks the current one, switches with the mouse and the keyboard, and binds basemapId', async ({ h }) => {
		await mount(h, { basemaps: LIST, basemap: 'osm' }, { combo: { basemap: undefined }, bind: ['basemapId'] });
		expect(await tiles(h)).toEqual([['tr-basemap tr-basemap-plain', 1, NO_TILES('s')]]); // the first entry, not `basemap`
		const btn = h.stage.getByRole('button', { name: 'Basemap' });
		await expect(btn).toHaveAttribute('aria-haspopup', 'menu');
		await btn.click();
		const items = h.page.getByRole('menuitemcheckbox');
		await expect(items).toHaveText(['Streets', 'Imagery with labels', 'Plain']);
		await expect(items.nth(0)).toHaveAttribute('aria-checked', 'true');
		await items.nth(1).click();
		await h.settle(300);
		expect(await h.val('basemapId')).toBe('esri-hybrid');
		expect((await h.events('basemap')).map((e) => e.args[0])).toEqual(['esri-hybrid']);
		expect((await tiles(h)).map((t: any) => t[2])).toEqual([NO_TILES('i'), NO_TILES('l')]);
		await expect(btn).toBeFocused();
		// keyboard: open, move, choose; Escape closes and returns focus
		await btn.press('Enter');
		await expect(h.page.getByRole('menu')).toBeVisible();
		await h.page.keyboard.press('End');
		await h.page.keyboard.press('Enter');
		await h.settle(300);
		expect(await h.val('basemapId')).toBe('plain');
		expect(await tiles(h)).toEqual([]);
		await btn.press('Enter');
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByRole('menu')).toBeHidden();
		await expect(btn).toBeFocused();
		// set from outside
		await h.set('basemapId', 'esri-streets');
		await h.settle(300);
		expect((await tiles(h)).map((t: any) => t[2])).toEqual([NO_TILES('s')]);
		expect(await h.axe()).toEqual([]);
	});

	test('the switcher hides for one basemap and with controls.basemap: false; French labels', async ({ h }) => {
		await mount(h, { basemaps: LIST.slice(0, 1) }, { combo: { basemap: undefined } });
		await expect(h.stage.getByRole('button', { name: 'Basemap' })).toHaveCount(0);
		await mount(h, { basemaps: LIST, controls: { basemap: false } }, { combo: { basemap: undefined } });
		await expect(h.stage.getByRole('button', { name: 'Basemap' })).toHaveCount(0);
		await mount(h, { basemaps: LIST, controls: { zoom: false, fit: false } }, { combo: { basemap: undefined, labels: true } });
		const btn = h.stage.getByRole('button', { name: 'Fond de carte' });
		await expect(btn).toBeVisible();
		await btn.click();
		await expect(h.page.getByRole('menuitemcheckbox')).toHaveText(['Rues', 'Imagerie avec noms', 'Plain']);
		await h.page.keyboard.press('Escape');
		// the preset ids, osm and none are named; any other id shows as itself
		await mount(h, { basemaps: [{ id: 'custom-x', url: NO_TILES('x') }, { id: 'esri-topo', url: NO_TILES('y') }, { id: 'esri-imagery', url: NO_TILES('z') }, { id: 'osm', url: NO_TILES('o') }, { id: 'none', none: true }] }, { combo: { basemap: undefined } });
		await h.stage.getByRole('button', { name: 'Basemap' }).click();
		await expect(h.page.getByRole('menuitemcheckbox')).toHaveText(['custom-x', 'Topographic', 'Imagery', 'OpenStreetMap', 'None']);
	});

	test('axe: the switcher menu open, in light and dark, for every theme', async ({ h }) => {
		for (const theme of [null, 'architectural', 'tactile', 'expressive']) {
			for (const mode of ['light', 'dark'] as const) {
				await h.page.evaluate((t) => (window as any).__h.trussTheme(t), theme);
				await h.theme(mode);
				await mount(h, { basemaps: LIST, layers: [{ id: 'p', geojson: POIS }] }, { combo: { basemap: undefined } });
				await h.stage.getByRole('button', { name: 'Basemap' }).click();
				await expect(h.page.getByRole('menu')).toBeVisible();
				await h.settle(200);
				expect(await h.axe(), `${theme ?? 'classic'} ${mode}`).toEqual([]);
				await h.page.keyboard.press('Escape');
			}
		}
	});
});
