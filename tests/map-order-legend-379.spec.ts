import { test, expect, type Harness } from './fixtures';
import { MAP, mountMap, styleOf } from './map-helpers';

/** #379: which feature is above which (`FeatureStyle.zIndex`, `renderOrder`), also for clicks; names for categories; data-driven `style` and `legend` per `layers` entry. */

const FNS = { onready: "(ev) => (api) => { window.__api = api; }", onselect: "(ev) => (s) => ev('select', s)" };
const fc = (features: object[]) => ({ type: 'FeatureCollection', features });
const pt = (id: string, properties: object, lon: number, lat: number) => ({ type: 'Feature', id, properties, geometry: { type: 'Point', coordinates: [lon, lat] } });
/** A square `r` degrees around 0,0. */
const square = (id: string, r: number, properties: object = {}) => ({ type: 'Feature', id, properties, geometry: { type: 'Polygon', coordinates: [[[-r, -r], [r, -r], [r, r], [-r, r], [-r, -r]]] } });
const mount = async (h: Harness, props: Record<string, unknown>, fns: Record<string, string> = {}, bind?: string[]) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 4, ...props }, fns: { ...FNS, ...fns }, bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** The feature a click at 0,0 selects. */
const hit = async (h: Harness) => {
	const p = await h.page.evaluate(() => { const m = (window as any).__api.map, px = m.getPixelFromCoordinate([0, 0]), r = m.getTargetElement().getBoundingClientRect(); return { x: r.left + px[0], y: r.top + px[1] }; });
	await h.settle(350); // apart from the last click: no double click
	await h.page.mouse.click(p.x, p.y);
	await h.settle(300);
	return ((await h.events('select')).at(-1)?.args[0] as { id?: string } | null | undefined)?.id;
};
const legend = (h: Harness) => h.stage.getByRole('group', { name: 'Legend' });
const titles = (h: Harness) => legend(h).locator('.lt').allTextContents();
const cats = (h: Harness) => legend(h).locator('.lcat li').evaluateAll((ls) => ls.map((l) => [l.textContent!.trim(), getComputedStyle(l.querySelector('i')!).backgroundColor]));

test.describe('#379 render order', () => {
	// data order: the small square first, so the large one covers it by default
	const data = fc([square('small', 2), square('large', 12), square('mid', 6)]);

	test('geojson: the last feature is hit by default; zIndex puts one above; it is drawn there too', async ({ h }) => {
		await mount(h, { geojson: data });
		expect(await hit(h)).toBe('mid');
		await mount(h, { geojson: data }, { featureStyle: "(ev) => (p, f) => f.id === 'small' ? { zIndex: 2, fill: '#ff0000', opacity: 1 } : { zIndex: f.id === 'large' ? 1 : 0, fill: '#0000ff', opacity: 1 }" });
		expect(await hit(h)).toBe('small');
		const rgb = await h.page.evaluate(() => {
			const m = (window as any).__api.map; m.renderSync();
			const cv = m.getViewport().querySelector('canvas') as HTMLCanvasElement;
			return [...cv.getContext('2d')!.getImageData(cv.width / 2 + 5, cv.height / 2 + 5, 1, 1).data].slice(0, 3);
		});
		expect(rgb).toEqual([255, 0, 0]);
	});

	test("a feature's own style object can carry the zIndex, for shapes and points", async ({ h }) => {
		await mount(h, { geojson: fc([square('small', 2, { style: { zIndex: 5 } }), square('large', 12)]) });
		expect(await hit(h)).toBe('small');
		await mount(h, { geojson: fc([pt('first', { style: { zIndex: 1, radius: 9 } }, 0, 0), pt('second', { style: { radius: 9 } }, 0, 0)]) });
		expect(await hit(h)).toBe('first');
	});

	test("renderOrder 'area': small above large, whatever the data order; a comparator; live changes; zIndex wins", async ({ h }) => {
		await mount(h, { geojson: data, renderOrder: 'area' }, {}, ['renderOrder']);
		expect(await hit(h)).toBe('small');
		await h.page.evaluate(() => (window as any).__h.set('renderOrder', undefined));
		expect(await hit(h)).toBe('mid');
		const ranked = fc([square('a', 5, { rank: 3 }), square('b', 5, { rank: 1 }), square('c', 5, { rank: 2 })]);
		await mount(h, { geojson: ranked }, { renderOrder: "(ev) => (a, b) => a.rank - b.rank" });
		expect(await hit(h)).toBe('a');
		await mount(h, { geojson: fc([square('small', 2), square('large', 12, { style: { zIndex: 1 } })]), renderOrder: 'area' });
		expect(await hit(h)).toBe('large');
	});

	test("renderOrder 'area' measures a collection by its parts; points, lines and features without a geometry have none; comparator ties keep the data order", async ({ h }) => {
		const mixed = fc([
			pt('p', {}, 1, 1),
			{ type: 'Feature', id: 'none', properties: {}, geometry: null },
			{ type: 'Feature', id: 'gc', properties: {}, geometry: { type: 'GeometryCollection', geometries: [square('x', 3).geometry, { type: 'Point', coordinates: [0, 0] }] } },
			square('s', 5),
			{ type: 'Feature', id: 'line', properties: {}, geometry: { type: 'LineString', coordinates: [[-20, 0], [20, 0]] } }
		]);
		const ties = fc([pt('b', { k: 1 }, 0, 0), pt('a', { k: 0 }, 0, 0), pt('c', { k: 1 }, 0, 0)]);
		await mount(h, { layers: [] }, {}, ['layers']);
		await h.page.evaluate(([mixed, ties]) => (window as any).__h.set('layers', [{ id: 'm', renderOrder: 'area', geojson: mixed }, { id: 't', renderOrder: (a: any, b: any) => a.k - b.k, geojson: ties }]), [mixed, ties]);
		await h.settle(300);
		const order = (id: string) => h.page.evaluate((id) => {
			const l = (window as any).__api.layer(id);
			return [...l.getSource().getFeatures()].sort(l.getRenderOrder()).map((f: any) => f.getId());
		}, id);
		// drawn first to last: the largest area first, then the collection (a 6° square), then what has no area, in data order
		expect(await order('m')).toEqual(['s', 'gc', 'p', 'none', 'line']);
		expect(await order('t')).toEqual(['a', 'b', 'c']);
	});

	test("a layers entry: renderOrder 'area' in that layer, equal areas keep the data order", async ({ h }) => {
		await mount(h, { layers: [{ id: 'ds', renderOrder: 'area', geojson: data }] }, {}, ['layers']);
		expect(await hit(h)).toBe('small');
		await h.set('layers', [{ id: 'ds', geojson: data }]);
		expect(await hit(h)).toBe('mid');
		await h.set('layers', [{ id: 'ds', renderOrder: 'area', geojson: fc([square('one', 5), square('two', 5)]) }]);
		expect(await hit(h)).toBe('two');
	});
});

test.describe('#379 category names', () => {
	const color = { by: 'kind', categories: ['lc', 'dem', 'sst'] };
	const geojson = fc([pt('1', { kind: 'lc' }, 0, 0), pt('2', { kind: 'dem' }, 5, 0)]);

	test('a map of names (a missing one shows the value), or a function; the colours stay by value', async ({ h }) => {
		await mountMap(h, { geojson, legend: true, style: { color: { ...color, labels: { lc: 'Land cover', dem: 'Elevation' } } } });
		expect((await cats(h)).map((c) => c[0])).toEqual(['Land cover', 'Elevation', 'sst']);
		const out = await h.page.evaluate(() => {
			const { compileStyle } = (window as any).__h.lib.mapUtil;
			const of = (labels: unknown) => compileStyle({ color: { by: 'k', labels } }, [{ k: 'a' }, { k: 'constructor' }]);
			const fn = of((v: string) => v.toUpperCase());
			return { fn: fn.legend.color.categories.map((c: any) => c.label), color: fn.color({ k: 'a' }), plain: of(undefined).color({ k: 'a' }), inherited: of({}).legend.color.categories[1].label };
		});
		expect(out).toEqual({ fn: ['A', 'CONSTRUCTOR'], color: out.plain, plain: out.plain, inherited: 'constructor' });
	});

	test('two values may have the same name', async ({ h }) => {
		await mountMap(h, { geojson, legend: true, style: { color: { by: 'kind', labels: { lc: 'Raster', dem: 'Raster' } } } });
		expect((await cats(h)).map((c) => c[0])).toEqual(['Raster', 'Raster']);
	});
});

test.describe('#379 data-driven layers', () => {
	const color = { by: 'kind', title: 'Kind' };
	const big = { id: 'big', style: { color, strokeWidth: 1, opacity: 0.1 }, geojson: fc([square('b1', 12, { kind: 'x' }), square('b2', 8, { kind: 'y' })]) };
	const small = { id: 'small', style: { color }, geojson: fc([pt('s1', { kind: 'y' }, 3, 3), pt('s2', { kind: 'z' }, -3, 3)]) };

	test('size and color specs style a layer; its own fields and the features\' simplestyle win', async ({ h }) => {
		await mount(h, { layers: [{ id: 'q', style: { size: { by: 'mag', range: [4, 10] }, color: { by: 'mag', stops: ['#000000', '#ffffff'] }, opacity: 1 }, geojson: fc([pt('lo', { mag: 1 }, 0, 0), pt('hi', { mag: 3 }, 3, 0), pt('own', { mag: 3, 'marker-color': '#00ff00', 'marker-size': 6 }, 6, 0)]) }] });
		expect(await styleOf(h, 'lo')).toMatchObject({ radius: 4, fill: 'rgba(0,0,0,1)' });
		expect(await styleOf(h, 'hi')).toMatchObject({ radius: 10, fill: 'rgba(255,255,255,1)' });
		expect(await styleOf(h, 'own')).toMatchObject({ radius: 6, fill: 'rgba(0,255,0,1)' });
		await mount(h, { layers: [{ id: 'p', style: { color: { by: 'k', stops: ['#112233'] }, stroke: '#ff0000' }, geojson: fc([square('sq', 3, { k: 'a' })]) }] });
		expect(await styleOf(h, 'sq')).toMatchObject({ stroke: '#ff0000', fill: 'rgba(17,34,51,0.14)' });
	});

	test('layers with the same spec share one scale and one legend entry; hiding one keeps the colours', async ({ h }) => {
		await mount(h, { legend: true, layers: [big, { ...small, style: { color: { ...color } } }] }, {}, ['layers']);
		expect(await titles(h)).toEqual(['Kind']);
		const all = await cats(h);
		expect(all.map((c) => c[0])).toEqual(['x', 'y', 'z']);
		const [b2, s1] = [await styleOf(h, 'b2'), await styleOf(h, 's1')];
		expect(b2!.stroke).toBe(s1!.fill); // 'y' in both
		await h.set('layers', [big, { ...small, visible: false }]);
		expect(await cats(h)).toEqual(all);
		await h.set('layers', [{ ...big, visible: false }, { ...small, visible: false }]);
		await expect(legend(h)).toHaveCount(0);
	});

	test('the map\'s own style shares the scale as well', async ({ h }) => {
		await mount(h, { legend: true, style: { color }, geojson: fc([pt('g', { kind: 'w' }, 1, 1)]), layers: [small] });
		expect(await titles(h)).toEqual(['Kind']);
		expect((await cats(h)).map((c) => c[0])).toEqual(['w', 'y', 'z']);
	});

	test('different specs are listed one under the other; a layer opts out, or in without the map\'s legend', async ({ h }) => {
		const depth = { id: 'depth', style: { size: { by: 'd', title: 'Depth' } }, geojson: fc([pt('d1', { d: 1 }, 0, 0), pt('d2', { d: 9 }, 4, 0)]) };
		await mount(h, { legend: true, layers: [big, depth] }, {}, ['layers']);
		expect(await titles(h)).toEqual(['Depth', 'Kind']);
		await h.set('layers', [{ ...big, legend: false }, depth]);
		expect(await titles(h)).toEqual(['Depth']);
		await mount(h, { layers: [{ ...big, legend: true }, depth] });
		expect(await titles(h)).toEqual(['Kind']);
	});

	test('new data, features an app adds to its own source, and a loader\'s answer update the scale and the legend', async ({ h }) => {
		await mount(h, { legend: true, layers: [big] }, {}, ['layers']);
		await h.set('layers', [{ ...big, geojson: fc([square('b1', 12, { kind: 'q' })]) }]);
		expect((await cats(h)).map((c) => c[0])).toEqual(['q']);
		// the layer's own source, changed by the app
		await h.page.evaluate(() => { const src = (window as any).__api.layer('big').getSource(), f = src.getFeatures()[0].clone(); f.setId('n'); f.set('kind', 'r'); src.addFeature(f); });
		await expect.poll(async () => (await cats(h)).map((c) => c[0])).toEqual(['q', 'r']);
		await h.page.evaluate(() => (window as any).__h.set('layers', [{ id: 'l', style: { color: { by: 'kind' } }, loader: async () => ({ type: 'FeatureCollection', features: [{ type: 'Feature', id: 'z', properties: { kind: 'loaded' }, geometry: { type: 'Point', coordinates: [0, 0] } }] }) }]));
		await expect.poll(async () => (await cats(h)).map((c) => c[0])).toEqual(['loaded']);
	});

	test('a layer that goes back to a plain style loses its key and colours', async ({ h }) => {
		await mount(h, { legend: true, layers: [big] }, {}, ['layers']);
		await expect(legend(h)).toBeVisible();
		await h.set('layers', [{ ...big, style: { fill: '#010203', stroke: '#010203' } }]);
		await expect(legend(h)).toHaveCount(0);
		expect((await styleOf(h, 'b1'))!.stroke).toBe('#010203');
	});

	test('a theme change redraws the palette of the layer and its key', async ({ h }) => {
		await mount(h, { legend: true, layers: [big] });
		await h.page.evaluate(() => { const st = document.createElement('style'); st.id = 'pal379'; st.textContent = ':root[data-theme="dark"] { --trc-s1: #123456 !important; }'; document.head.append(st); document.documentElement.dataset.theme = 'dark'; });
		await expect.poll(async () => (await styleOf(h, 'b1'))!.stroke).toBe('#123456');
		expect((await cats(h))[0][1]).toBe('rgb(18, 52, 86)');
	});
});
