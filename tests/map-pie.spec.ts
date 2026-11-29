import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

/** Multi-colour pie markers, onviewchange / bind:extent, and basemap and empty-click behaviour of the truss-ol Map. */

const FNS = { ...READY, onselect: "(ev) => (s) => ev('select', s)", onviewchange: "(ev) => (v) => ev('view', v)" };
const PIE = { featureStyle: "(ev) => (p) => p.c ? ({ colors: p.c, radius: p.r, stroke: p.s }) : undefined" };
const mount = async (h: Harness, props: Record<string, unknown>, fns: Record<string, string> = {}, extra: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [10, 10], zoom: 5, ...props }, fns: { ...FNS, ...fns }, ...extra });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pt = (id: string, props: object, lon: number, lat: number) => ({ type: 'Feature', id, properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
const fc = (features: object[]) => ({ type: 'FeatureCollection', features });
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);

/**
 * The styles a feature gets on the layer with this zIndex (10 geojson, 15 points, 20 markers): per style, the image's kind, radius and,
 * for an icon, the colour of its canvas at each given clock angle (degrees from 12 o'clock) at 60% of the radius.
 */
const looks = (h: Harness, z: number, id: string, angles: number[] = []) =>
	h.page.evaluate(([z, id, angles]) => {
		const api = (window as any).__api;
		const layer = api.map.getAllLayers().find((l: any) => l.getZIndex() === z);
		const src = layer.getSource();
		const f = src.getFeatureById(id) ?? src.getSource?.()?.getFeatureById(id);
		const st = layer.getStyleFunction()(f, 1);
		return (Array.isArray(st) ? st : [st]).map((s: any) => {
			const img = s.getImage();
			if (!img?.getSrc && !img?.getImage) return { kind: 'none' };
			const cv = img.getImage?.(1);
			if (!(cv instanceof HTMLCanvasElement)) return { kind: 'circle', radius: img.getRadius() };
			const g = cv.getContext('2d')!, c = cv.width / 2;
			const ratio = 1 / img.getScale();
			const radius = (cv.width / ratio - 2) / 2; // upper bound; sample inside it
			const px = (angles as number[]).map((a) => {
				const rad = (a * Math.PI) / 180, d = (radius - 2) * 0.6 * ratio;
				const [r1, g1, b1, a1] = g.getImageData(Math.round(c + Math.sin(rad) * d), Math.round(c - Math.cos(rad) * d), 1, 1).data;
				return a1 === 0 ? 'clear' : '#' + [r1, g1, b1].map((v) => v.toString(16).padStart(2, '0')).join('');
			});
			return { kind: 'icon', width: cv.width / ratio, px, canvas: cv, text: s.getText()?.getText() };
		});
	}, [z, id, angles] as const).then((l) => l.map((s: any) => ({ ...s, canvas: undefined })));

const iconIdentity = (h: Harness, z: number, ids: string[]) =>
	h.page.evaluate(([z, ids]) => {
		const layer = (window as any).__api.map.getAllLayers().find((l: any) => l.getZIndex() === z);
		const src = layer.getSource();
		const imgs = (ids as string[]).map((id) => {
			const f = src.getFeatureById(id) ?? src.getSource().getFeatureById(id);
			const st = layer.getStyleFunction()(f, 1);
			return (Array.isArray(st) ? st.at(-1) : st).getImage();
		});
		return imgs.map((i: any) => imgs.indexOf(i));
	}, [z, ids] as const);

test.describe('pie drawing', () => {
	test('pieStroke and pieKey fill in defaults and key on colours, radius and outline', async ({ h }) => {
		expect(await h.lib('mapUtil.pieStroke', undefined)).toEqual({ color: '#000000', width: 1 });
		expect(await h.lib('mapUtil.pieStroke', '#f00')).toEqual({ color: '#f00', width: 1 });
		expect(await h.lib('mapUtil.pieStroke', '#f00', 3)).toEqual({ color: '#f00', width: 3 });
		expect(await h.lib('mapUtil.pieStroke', { color: '#0f0', width: 2 }, 5)).toEqual({ color: '#0f0', width: 2 });
		expect(await h.lib('mapUtil.pieStroke', { color: '#0f0' }, 5)).toEqual({ color: '#0f0', width: 5 });
		expect(await h.lib('mapUtil.pieStroke', {})).toEqual({ color: '#000000', width: 1 });
		const k = (c: string[], r: number, s = { color: '#000', width: 1 }) => h.lib<string>('mapUtil.pieKey', c, r, s);
		expect(await k(['#f00', '#0f0'], 6)).toBe('#f00,#0f0|6|#000|1');
		expect(await k(['#f00', '#0f0'], 7)).not.toBe(await k(['#f00', '#0f0'], 6));
		expect(await k(['#f00', '#0f0'], 6, { color: '#fff', width: 1 })).not.toBe(await k(['#f00', '#0f0'], 6));
		expect(await k(['1', '2', '3', '4', '5', '6', '7', '8'], 6)).toBe(await k(['1', '2', '3', '4', '5', '6'], 6));
	});

	test('one colour is a filled circle; 2 to 6 are equal slices from 12 o\'clock, clockwise, with an outline', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { drawPie } = (window as any).__h.lib.mapUtil;
			const at = (cv: HTMLCanvasElement, ratio: number, angle: number, frac: number, radius: number) => {
				const rad = (angle * Math.PI) / 180, c = cv.width / 2, d = radius * frac * ratio;
				const [r, g, b, a] = cv.getContext('2d')!.getImageData(Math.round(c + Math.sin(rad) * d), Math.round(c - Math.cos(rad) * d), 1, 1).data;
				return a === 0 ? 'clear' : '#' + [r, g, b].map((v: number) => v.toString(16).padStart(2, '0')).join('');
			};
			const one = drawPie(['#ff0000'], 10, { color: '#000000', width: 1 });
			const four = drawPie(['#ff0000', '#00ff00', '#0000ff', '#ffff00'], 10, { color: '#000000', width: 1 });
			const six = drawPie(['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff', '#123456'], 10, { color: '#000000', width: 1 }, 2);
			const bare = drawPie(['#ff0000', '#00ff00'], 10, { color: '#000000', width: 0 });
			return {
				size: [one.width, six.width, bare.width],
				one: [0, 90, 200, 330].map((a) => at(one, 1, a, 0.6, 10)),
				four: [45, 135, 225, 315].map((a) => at(four, 1, a, 0.6, 10)),
				six: [30, 90, 150, 210, 270, 330].map((a) => at(six, 2, a, 0.6, 10)),
				corner: at(one, 1, 45, 1.25, 10),
				edge: at(one, 1, 90, 1, 10), // the black outline
				bareEdge: at(bare, 1, 270, 0.85, 10)
			};
		});
		expect(out.size).toEqual([23, 46, 22]);
		expect(out.one).toEqual(['#ff0000', '#ff0000', '#ff0000', '#ff0000']);
		expect(out.four).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffff00']);
		expect(out.six).toEqual(['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#00ffff', '#ff00ff']); // the seventh colour is ignored
		expect(out.corner).toBe('clear');
		expect(out.edge).not.toBe('#ff0000');
		expect(out.bareEdge).toBe('#00ff00');
	});
});

test.describe('pie markers on the map', () => {
	test('featureStyle colours draw pies for points and GeoJSON, cached by look; others stay dots', async ({ h }) => {
		const pts = [
			{ lon: 10, lat: 10, code: 'a', c: ['#ff0000', '#00ff00', '#0000ff'], r: 9 },
			{ lon: 11, lat: 10, code: 'b', c: ['#ff0000', '#00ff00', '#0000ff'], r: 9 },
			{ lon: 12, lat: 10, code: 'c', c: ['#ff0000', '#00ff00', '#0000ff'], r: 8 },
			{ lon: 13, lat: 10, code: 'd', c: ['#abcdef'], s: { color: '#ffffff', width: 2 } },
			{ lon: 14, lat: 10, code: 'plain' }
		];
		await mount(h, { points: pts, pointsMode: 'points', idBy: 'code', geojson: fc([pt('g', { c: ['#112233', '#445566'] }, 9, 9)]) }, PIE);
		const a = await looks(h, 15, 'a', [60, 180, 300]);
		expect(a).toHaveLength(1);
		expect(a[0]).toMatchObject({ kind: 'icon', px: ['#ff0000', '#00ff00', '#0000ff'] });
		expect((await looks(h, 15, 'd', [0]))[0]).toMatchObject({ kind: 'icon', px: ['#abcdef'] });
		expect((await looks(h, 15, 'plain'))[0]).toMatchObject({ kind: 'circle', radius: 5 });
		expect((await looks(h, 10, 'g', [90, 270]))[0]).toMatchObject({ kind: 'icon', px: ['#112233', '#445566'] });
		// the same colours, radius and outline share one icon
		expect(await iconIdentity(h, 15, ['a', 'b', 'c', 'd'])).toEqual([0, 0, 2, 3]);
		await h.page.evaluate(() => { (window as any).__api.map.renderSync(); });
		expect(await h.errors).toEqual([]);
	});

	test('a selected pie keeps its look and gains a ring; clicking a pie selects it, and clicking empty map reports null', async ({ h }) => {
		const pts = [{ lon: 10, lat: 10, code: 'a', c: ['#ff0000', '#00ff00'], r: 9 }];
		await mount(h, { points: pts, pointsMode: 'points', idBy: 'code' }, PIE);
		expect(await looks(h, 15, 'a')).toHaveLength(1);
		const p = await pixelOf(h, 10, 10);
		await h.settle(350);
		await h.page.mouse.click(p.x, p.y);
		await h.settle(500);
		expect(await h.val('selected')).toBe('a');
		const sel = await looks(h, 15, 'a', [90, 270]);
		expect(sel).toHaveLength(2);
		expect(sel[0]).toMatchObject({ kind: 'circle' });
		expect(sel[0].radius).toBeGreaterThan(9);
		expect(sel[1]).toMatchObject({ kind: 'icon', px: ['#ff0000', '#00ff00'] });
		expect(((await h.events('select')).at(-1)!.args[0] as any)).toMatchObject({ type: 'feature', id: 'a' });
		// a click on empty map: onselect(null) and the ring goes
		const box = (await h.stage.locator('.trm .map').boundingBox())!;
		await h.settle(350);
		await h.page.mouse.click(box.x + box.width - 40, box.y + box.height - 70);
		await h.settle(500);
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		expect(await h.val('selected')).toBeUndefined();
		expect(await looks(h, 15, 'a')).toHaveLength(1);
	});

	test('markers take colors, radius and stroke; labels and the selection ring still work', async ({ h }) => {
		const markers = [
			{ id: 'm1', lon: 10, lat: 10, label: 'One', colors: ['#ff0000', '#0000ff'], radius: 10 },
			{ id: 'm2', lon: 12, lat: 10, colors: ['#00ff00'], stroke: { color: '#ffffff', width: 2 } },
			{ id: 'm3', lon: 14, lat: 10 }
		];
		await mount(h, { markers, selected: 'm1' }, {}, { bind: ['selected'] });
		const m1 = await looks(h, 20, 'm1', [90, 270]);
		expect(m1).toHaveLength(2); // ring + pie
		expect(m1[1]).toMatchObject({ kind: 'icon', px: ['#ff0000', '#0000ff'], text: 'One' });
		expect((await looks(h, 20, 'm2', [0]))[0]).toMatchObject({ kind: 'icon', px: ['#00ff00'], text: undefined });
		expect((await looks(h, 20, 'm3')).at(-1)).toMatchObject({ kind: 'circle', radius: 7 });
		await h.set('selected', 'm3');
		await h.settle(100);
		expect(await looks(h, 20, 'm1')).toHaveLength(1);
	});

	test('clusters keep their own style; the single points around them are pies', async ({ h }) => {
		const pts = Array.from({ length: 30 }, (_, i) => ({ lon: 10 + i * 0.0001, lat: 10, code: `k${i}`, c: ['#ff0000', '#00ff00'] }));
		pts.push({ lon: 30, lat: 30, code: 'solo', c: ['#0000ff', '#ffff00'] } as any);
		await mount(h, { points: pts, pointsMode: 'cluster', idBy: 'code', zoom: 3, center: [20, 20] }, PIE);
		const kinds = await h.page.evaluate(() => {
			const layer = (window as any).__api.map.getAllLayers().find((l: any) => l.getZIndex() === 15);
			return layer.getSource().getFeatures().map((f: any) => {
				const st = layer.getStyleFunction()(f, 1);
				const s = Array.isArray(st) ? st.at(-1) : st;
				return { count: f.get('_cluster')?.count ?? 1, image: s.getImage().constructor.name, text: s.getText()?.getText() };
			});
		});
		const cluster = kinds.find((k: any) => k.count === 30)!;
		expect(cluster).toMatchObject({ image: 'CircleStyle', text: '30' });
		expect(kinds.find((k: any) => k.count === 1)!.image).toBe('Icon');
	});

	test('beyond the native cluster limit the viewport aggregation still draws pies for single points', async ({ h }) => {
		const n = 20100;
		const pts = Array.from({ length: n }, (_, i) => ({ lon: 10 + (i % 100) * 0.00001, lat: 10 + Math.floor(i / 100) * 0.00001, code: `b${i}`, c: ['#ff0000', '#00ff00'] }));
		pts.push({ lon: 30, lat: 30, code: 'far', c: ['#0000ff', '#ffff00', '#00ffff'] } as any);
		await mount(h, { points: pts, pointsMode: 'cluster', idBy: 'code', zoom: 3, center: [20, 20] }, PIE);
		expect((await looks(h, 15, 'far', [60, 180, 300]))[0]).toMatchObject({ kind: 'icon', px: ['#0000ff', '#ffff00', '#00ffff'] });
	});
});

test.describe('onviewchange and bind:extent', () => {
	test('does not fire for the starting view (#301), then fires on moveend with center, zoom and extent; bind:extent follows', async ({ h }) => {
		await mount(h, { center: [20, 30], zoom: 5 }, {}, { bind: ['extent'] });
		let ev = await h.events('view');
		expect(ev).toHaveLength(0); // nothing moved
		const first = await h.page.evaluate(() => (window as any).__api.getView()) as { center: number[]; zoom: number; extent: number[] };
		expect(first.center[0]).toBeCloseTo(20, 4);
		expect(first.center[1]).toBeCloseTo(30, 4);
		expect(first.zoom).toBeCloseTo(5, 4);
		expect(first.extent[0]).toBeLessThan(20);
		expect(first.extent[2]).toBeGreaterThan(20);
		expect(first.extent[1]).toBeLessThan(30);
		expect(first.extent[3]).toBeGreaterThan(30);
		expect(await h.val('extent')).toEqual(first.extent);
		await h.page.evaluate(() => (window as any).__api.setView({ center: [-40, 10], zoom: 6 }));
		await h.settle(400);
		ev = await h.events('view');
		expect(ev.length).toBeGreaterThanOrEqual(1);
		const last = ev.at(-1)!.args[0] as typeof first;
		expect(last.center[0]).toBeCloseTo(-40, 3);
		expect(last.zoom).toBeCloseTo(6, 3);
		expect(await h.val('extent')).toEqual(last.extent);
		expect(last.extent).toEqual(await h.page.evaluate(() => (window as any).__api.getView().extent));
		// settled: nothing more fires while idle (no loop with center/zoom)
		const n = (await h.events('view')).length;
		await h.settle(600);
		expect((await h.events('view')).length).toBe(n);
	});

	test('bound center and zoom being applied do not make it fire repeatedly', async ({ h }) => {
		await mount(h, { center: [0, 0], zoom: 4 }, {}, { bind: ['center', 'zoom', 'extent'] });
		await h.set('zoom', 6);
		await h.settle(700);
		const n = (await h.events('view')).length;
		expect(n).toBeLessThanOrEqual(4);
		const last = (await h.events('view')).at(-1)!.args[0] as any;
		expect(last.zoom).toBeCloseTo(6, 2);
		await h.settle(700);
		expect((await h.events('view')).length).toBe(n);
	});

	test('a fit that moves the view reports it', async ({ h }) => {
		await mount(h, { center: [0, 0], zoom: 3 });
		const n = (await h.events('view')).length;
		await h.page.evaluate(() => (window as any).__api.fit([100, 30, 102, 32], { duration: 0 }));
		await h.settle(400);
		const evs = await h.events('view');
		expect(evs.length).toBeGreaterThan(n);
		expect((evs.at(-1)!.args[0] as any).center[0]).toBeCloseTo(101, 1);
	});
});

const ARC = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
// a 1x1 transparent PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const mockTiles = async (h: Harness, host: string) => {
	const urls: string[] = [];
	await h.page.route(`https://${host}/**`, (route) => {
		urls.push(route.request().url());
		return route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } });
	});
	return urls;
};
const baseSource = (h: Harness) => h.page.evaluate(() => {
	const l = (window as any).__api.map.getAllLayers().find((l: any) => l.getSource()?.getTileGrid);
	const s = l?.getSource();
	return { urls: s?.getUrls?.() ?? null, kind: s?.constructor.name, layers: (window as any).__api.map.getAllLayers().filter((l: any) => l.getSource()?.getTileGrid).length };
});

test.describe('basemap behaviour', () => {
	test('basemap { url } builds an XYZ source with that template, and tile requests follow z/y/x', async ({ h }) => {
		const urls = await mockTiles(h, 'services.arcgisonline.com');
		try {
			await mount(h, { basemap: { url: ARC }, center: [10, 10], zoom: 4 }, {});
			expect(await baseSource(h)).toEqual({ urls: [ARC], kind: 'XYZ', layers: 1 });
			await expect.poll(() => urls.length).toBeGreaterThan(0);
			const tile = /\/World_Imagery\/MapServer\/tile\/(\d+)\/(\d+)\/(\d+)$/;
			for (const u of urls) expect(u).toMatch(tile);
			const [, z, y, x] = tile.exec(urls[0])!.map(Number);
			expect(z).toBe(4);
			// at z4 the centre [10, 10] lies in column 8 and row 7: the template puts the row (y) before the column (x)
			expect([y, x]).toEqual(expect.arrayContaining([7]));
			expect(urls.every((u) => { const m = tile.exec(u)!; return Number(m[1]) === 4 && Number(m[2]) <= 15 && Number(m[3]) <= 15; })).toBe(true);
			const rows = urls.map((u) => Number(tile.exec(u)![2])), cols = urls.map((u) => Number(tile.exec(u)![3]));
			expect(Math.min(...rows)).toBeLessThanOrEqual(7);
			expect(Math.max(...rows)).toBeGreaterThanOrEqual(7);
			expect(Math.min(...cols)).toBeLessThanOrEqual(8);
			expect(Math.max(...cols)).toBeGreaterThanOrEqual(8);
		} finally {
			await h.page.unroute('https://services.arcgisonline.com/**');
		}
	});

	test('changing basemap at runtime swaps the tiles but keeps the map instance and the view', async ({ h }) => {
		const urls = await mockTiles(h, 'tiles.example.test');
		try {
			await mount(h, { basemap: 'none', center: [25, 40], zoom: 6 }, {}, { bind: ['basemap', 'center', 'zoom'] });
			await h.page.evaluate(() => { const a = (window as any).__api; (window as any).__map0 = a.map; (window as any).__vp0 = a.map.getViewport(); (window as any).__view0 = a.map.getView(); });
			const before = await h.page.evaluate(() => (window as any).__api.getView());
			const readies = await h.page.evaluate(() => document.querySelectorAll('.trm').length);
			await h.set('basemap', { url: 'https://tiles.example.test/{z}/{x}/{y}.png' });
			await h.settle(500);
			expect(await baseSource(h)).toEqual({ urls: ['https://tiles.example.test/{z}/{x}/{y}.png'], kind: 'XYZ', layers: 1 });
			await expect.poll(() => urls.length).toBeGreaterThan(0);
			await h.set('basemap', 'osm');
			await h.settle(300);
			expect((await baseSource(h)).kind).toBe('OSM');
			await h.set('basemap', 'none');
			await h.settle(300);
			expect((await baseSource(h)).layers).toBe(0);
			const same = await h.page.evaluate(() => {
				const a = (window as any).__api;
				return { map: a.map === (window as any).__map0, viewport: a.map.getViewport() === (window as any).__vp0, view: a.map.getView() === (window as any).__view0, maps: document.querySelectorAll('.trm').length };
			});
			expect(same).toEqual({ map: true, viewport: true, view: true, maps: readies });
			const after = await h.page.evaluate(() => (window as any).__api.getView());
			expect(after.center[0]).toBeCloseTo(before.center[0], 5);
			expect(after.center[1]).toBeCloseTo(before.center[1], 5);
			expect(after.zoom).toBeCloseTo(before.zoom, 5);
			expect(await h.val('zoom')).toBeCloseTo(6, 2);
		} finally {
			await h.page.unroute('https://tiles.example.test/**');
		}
	});

	test('a click on empty map fires onselect(null), with nothing selected as well', async ({ h }) => {
		await mount(h, { center: [10, 10], zoom: 5 });
		const box = (await h.stage.locator('.trm .map').boundingBox())!;
		await h.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
		await h.settle(500);
		const ev = await h.events('select');
		expect(ev).toHaveLength(1);
		expect(ev[0].args[0]).toBeNull();
	});
});
