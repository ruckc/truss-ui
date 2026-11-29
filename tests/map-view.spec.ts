import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

/** Imperative view control, refit on data change, resizing, OSM attribution and zoom limits of the truss-ol Map. */
const fc = (coords: number[][]) => ({ type: 'FeatureCollection', features: coords.map(([lon, lat], i) => ({ type: 'Feature', id: `f${i}`, properties: {}, geometry: { type: 'Point', coordinates: [lon, lat] } })) });
const mountView = async (h: Harness, props: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 3, ...props }, fns: READY, ...extra });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const api = <T>(h: Harness, js: string, arg?: unknown): Promise<T> => h.page.evaluate(([src, a]) => new Function('api', 'a', `return (${src})`)((window as any).__api, a), [js, arg] as const);
const view = (h: Harness) => api<{ center: number[]; zoom: number; extent: number[] }>(h, 'api.getView()');
const inside = (ext: number[], lon: number, lat: number) => lon >= ext[0] && lon <= ext[2] && lat >= ext[1] && lat <= ext[3];

test.describe('fit, setView and getView', () => {
	test('getView reports the centre, zoom and visible lon/lat extent', async ({ h }) => {
		await mountView(h, { center: [20, 30], zoom: 6 });
		const v = await view(h);
		expect(v.center[0]).toBeCloseTo(20, 4);
		expect(v.center[1]).toBeCloseTo(30, 4);
		expect(v.zoom).toBeCloseTo(6, 4);
		expect(v.extent[0]).toBeLessThan(20);
		expect(v.extent[2]).toBeGreaterThan(20);
		expect(v.extent[1]).toBeLessThan(30);
		expect(v.extent[3]).toBeGreaterThan(30);
	});

	test('setView jumps, or animates with a duration, and takes either field alone', async ({ h }) => {
		await mountView(h, {}, { bind: ['zoom'] });
		await api(h, 'api.setView({ center: [40, 10], zoom: 7 })');
		let v = await view(h);
		expect([v.center[0].toFixed(3), v.center[1].toFixed(3), v.zoom]).toEqual(['40.000', '10.000', 7]);
		await api(h, 'api.setView({ zoom: 5 })');
		v = await view(h);
		expect(v.zoom).toBe(5);
		expect(v.center[0]).toBeCloseTo(40, 3);
		await api(h, 'api.setView({ center: [-10, -20] })');
		v = await view(h);
		expect(v.center[0]).toBeCloseTo(-10, 3);
		expect(v.zoom).toBe(5);
		// animated: not there yet right away, there afterwards
		await api(h, 'api.setView({ center: [60, 0], zoom: 9, duration: 400 })');
		expect((await view(h)).zoom).toBeLessThan(9);
		await expect.poll(async () => (await view(h)).zoom, { timeout: 3000 }).toBe(9);
		expect((await view(h)).center[0]).toBeCloseTo(60, 3);
		// the bound centre/zoom follow
		await h.settle(100);
		expect(await h.val('zoom')).toBe(9);
	});

	test('fit takes a lon/lat extent, points, or GeoJSON; padding and maxZoom change the result; unknown targets do nothing', async ({ h }) => {
		await mountView(h);
		await api(h, 'api.fit([10, 10, 30, 20], { duration: 0 })');
		let v = await view(h);
		expect(inside(v.extent, 10, 10) && inside(v.extent, 30, 20)).toBe(true);
		expect(v.center[0]).toBeCloseTo(20, 1);
		const tight = v.zoom;
		// more padding: zooms out further
		await api(h, 'api.fit([10, 10, 30, 20], { duration: 0, padding: 150 })');
		const padded = (await view(h)).zoom;
		expect(padded).toBeLessThan(tight);
		await api(h, 'api.fit([10, 10, 30, 20], { duration: 0, padding: [0, 0, 0, 0] })');
		expect((await view(h)).zoom).toBeGreaterThan(tight);
		// a single point stops at maxZoom (default 12)
		await api(h, 'api.fit([{ lon: 5, lat: 5 }], { duration: 0 })');
		expect((await view(h)).zoom).toBeCloseTo(12, 3);
		await api(h, 'api.fit([{ lon: 5, lat: 5 }], { duration: 0, maxZoom: 8 })');
		expect((await view(h)).zoom).toBeCloseTo(8, 3);
		// markers-like points
		await api(h, 'api.fit([{ lon: -50, lat: -10 }, { lon: -40, lat: 0 }], { duration: 0 })');
		v = await view(h);
		expect(inside(v.extent, -50, -10) && inside(v.extent, -40, 0)).toBe(true);
		// GeoJSON
		await api(h, `api.fit({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [[100, 40], [120, 50]] } }, { duration: 0 })`);
		v = await view(h);
		expect(inside(v.extent, 100, 40) && inside(v.extent, 120, 50)).toBe(true);
		// nothing valid: the view stays
		const keep = await view(h);
		await api(h, 'api.fit([{ lon: 999, lat: 0 }], { duration: 0 })');
		await api(h, 'api.fit([], { duration: 0 })');
		expect(await view(h)).toEqual(keep);
		// animated by default
		await api(h, 'api.fit([0, 0, 2, 2])');
		await expect.poll(async () => (await view(h)).zoom, { timeout: 3000 }).toBeGreaterThan(7.5);
	});

	test('fit without arguments fits the markers, features and points; with nothing to fit it is a no-op', async ({ h }) => {
		await mountView(h);
		const before = await view(h);
		await api(h, 'api.fit(undefined, { duration: 0 })');
		expect(await view(h)).toEqual(before);
		await mountView(h, { markers: [{ id: 'a', lon: -30, lat: 10 }], geojson: fc([[30, -10]]), points: [{ lon: 0, lat: 40 }, { lon: 1, lat: 41 }] });
		await api(h, 'api.fit(undefined, { duration: 0 })');
		const v = await view(h);
		for (const [lon, lat] of [[-30, 10], [30, -10], [0, 40], [1, 41]]) expect(inside(v.extent, lon, lat)).toBe(true);
	});

	test('the component instance exposes the same methods (bind:this)', async ({ h }) => {
		await h.mount('MapRef', {});
		await h.page.waitForFunction(() => !!(window as any).__mapRef);
		await h.settle(300);
		const out = await h.page.evaluate(async () => {
			const m = (window as any).__mapRef;
			m.setView({ center: [12, 34], zoom: 6 });
			const a = m.getView();
			m.fit([0, 0, 10, 10], { duration: 0 });
			const b = m.getView();
			m.updateSize();
			return { a: [a.center[0].toFixed(2), a.center[1].toFixed(2), a.zoom], bz: b.zoom, sel: [m.select(null, 'nope'), m.select(null, null)] };
		});
		expect(out.a).toEqual(['12.00', '34.00', 6]);
		expect(out.sel).toEqual([false, true]);
		expect(out.bz).toBeGreaterThan(3);
	});
});

test.describe('refit on data change and on resize', () => {
	test('fitOnDataChange refits when markers, GeoJSON or points change; without it the view stays put', async ({ h }) => {
		for (const on of [true, false]) {
			await h.page.evaluate(() => { delete (window as any).__api; });
			await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 3, geojson: fc([[0, 0], [1, 1]]), fitOnDataChange: on }, bind: ['geojson', 'markers', 'points'], fns: READY });
			await h.page.waitForFunction(() => !!(window as any).__api);
			await h.settle(300);
			await api(h, 'api.setView({ center: [0, 0], zoom: 3 })');
			await h.set('geojson', fc([[100, 30], [102, 32]]));
			await h.settle(700);
			const v = await view(h);
			expect(inside(v.extent, 100, 30) && inside(v.extent, 102, 32)).toBe(on);
			if (on) expect(v.zoom).toBeGreaterThan(5);
			else expect(v.zoom).toBeCloseTo(3, 3);
			await api(h, 'api.setView({ center: [0, 0], zoom: 3 })');
			await h.set('markers', [{ id: 'm', lon: -80, lat: -20 }, { id: 'n', lon: -82, lat: -22 }]);
			await h.set('points', [{ lon: 60, lat: 10 }]);
			await h.settle(700);
			const w = await view(h);
			if (on) for (const [lon, lat] of [[-80, -20], [-82, -22], [60, 10], [100, 30]]) expect(inside(w.extent, lon, lat), `${lon},${lat}`).toBe(true);
			else expect(w.zoom).toBeCloseTo(3, 3);
		}
	});

	test('fitOnLoad waits for a container that has no size yet', async ({ h }) => {
		await h.mount('Map', { ...MAP, fitOnLoad: true }, { props: { height: 0, center: [0, 0], zoom: 2, geojson: fc([[10, 10], [14, 12]]) }, fns: READY });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		h.warnings.length = 0; // OpenLayers warns about the zero-size container, which is the point of this test
		// still collapsed: nothing to fit to yet
		expect((await view(h)).zoom).toBe(2);
		await h.stage.locator('.trm').evaluate((el) => ((el as HTMLElement).style.height = '400px'));
		await expect.poll(async () => (await view(h)).zoom, { timeout: 4000 }).toBeGreaterThan(5);
		const v = await view(h);
		expect(inside(v.extent, 10, 10) && inside(v.extent, 14, 12)).toBe(true);
		// later resizes keep the view unless refitOnResize is set
		await h.stage.locator('.trm').evaluate((el) => ((el as HTMLElement).style.height = '300px'));
		await h.settle(400);
		expect((await view(h)).zoom).toBeCloseTo(v.zoom, 3);
	});

	test('a resized container is re-measured (updateSize); refitOnResize also refits', async ({ h }) => {
		for (const refit of [false, true]) {
			await mountView(h, { geojson: fc([[10, 10], [14, 12]]), refitOnResize: refit, height: 300 });
			await api(h, 'api.fit(undefined, { duration: 0 })');
			await api(h, `(() => { const m = api.map; window.__sizes = []; const real = m.updateSize.bind(m); m.updateSize = () => { real(); window.__sizes.push(m.getSize().join('x')); }; })()`);
			const z0 = (await view(h)).zoom;
			await api(h, `void (document.querySelector('.trm').style.height = '600px')`);
			await expect.poll(() => h.page.evaluate(() => (window as any).__sizes.length)).toBeGreaterThan(0);
			const sizes = await h.page.evaluate(() => (window as any).__sizes as string[]);
			expect(Number(sizes.at(-1)!.split('x')[1])).toBeGreaterThanOrEqual(598); // 600 less the border
			await h.settle(300);
			const z1 = (await view(h)).zoom;
			if (refit) expect(z1).toBeGreaterThan(z0);
			else expect(z1).toBeCloseTo(z0, 3);
		}
	});
});

test.describe('OSM attribution and zoom limits', () => {
	test('the OpenStreetMap basemap shows its attribution, visibly', async ({ h }) => {
		await mountView(h, { basemap: 'osm' });
		const at = h.stage.locator('.ol-attribution');
		await expect(at).toContainText('© OpenStreetMap contributors');
		await expect(at.getByRole('link', { name: 'OpenStreetMap' })).toHaveAttribute('href', 'https://www.openstreetmap.org/copyright');
		await expect(at.locator('li').first()).toBeVisible(); // not collapsed behind a button
	});

	test('{ osm: true } overrides the attribution and the tile zoom limit', async ({ h }) => {
		await mountView(h, { basemap: { osm: true, attribution: '© Example maps', maxZoom: 7 } });
		const at = h.stage.locator('.ol-attribution');
		await expect(at).toContainText('© Example maps');
		await expect(at).not.toContainText('OpenStreetMap');
		expect(await api(h, `api.map.getAllLayers().find((l) => l.getSource()?.getTileGrid).getSource().getTileGrid().getMaxZoom()`)).toBe(7);
		await mountView(h, { basemap: { osm: true } });
		await expect(h.stage.locator('.ol-attribution')).toContainText('OpenStreetMap');
		expect(await api(h, `api.map.getAllLayers().find((l) => l.getSource()?.getTileGrid).getSource().getTileGrid().getMaxZoom()`)).toBe(19);
	});

	test('a custom tile source shows the attribution it was given', async ({ h }) => {
		await mountView(h, { basemap: { url: '/__no-tiles/{z}/{x}/{y}.png', attribution: 'Tiles by Example' } });
		await expect(h.stage.locator('.ol-attribution')).toContainText('Tiles by Example');
	});

	test('maxZoom and minZoom bound the view for zoom buttons, setView and fit, and react to changes', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 4, maxZoom: 6, minZoom: 3 }, bind: ['maxZoom', 'minZoom'], fns: READY });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		await api(h, 'api.setView({ zoom: 15 })');
		expect((await view(h)).zoom).toBe(6);
		await api(h, 'api.setView({ zoom: 0 })');
		expect((await view(h)).zoom).toBe(3);
		for (let i = 0; i < 5; i++) { await h.stage.getByRole('button', { name: 'Zoom in' }).click(); await h.settle(250); }
		await expect.poll(async () => (await view(h)).zoom).toBe(6); // OpenLayers eases back from a small overshoot
		await api(h, 'api.fit([{ lon: 5, lat: 5 }], { duration: 0, maxZoom: 15 })');
		expect((await view(h)).zoom).toBe(6);
		// lowering the limit pulls the current zoom in line; raising it allows more
		await h.set('maxZoom', 5);
		await expect.poll(async () => (await view(h)).zoom).toBe(5);
		await h.set('minZoom', 4.5);
		await api(h, 'api.setView({ zoom: 1 })');
		expect((await view(h)).zoom).toBe(4.5);
		await h.set('maxZoom', 10);
		await api(h, 'api.setView({ zoom: 9 })');
		expect((await view(h)).zoom).toBe(9);
	});

	test('the defaults allow zoom up to 19 and down to the world view', async ({ h }) => {
		await mountView(h);
		await api(h, 'api.setView({ zoom: 30 })');
		expect((await view(h)).zoom).toBe(19);
		await api(h, 'api.setView({ zoom: -4 })');
		// the view also keeps the whole world on screen, so in a 400px-high map it stops a little above the minZoom of 1
		const low = (await view(h)).zoom;
		expect(low).toBeGreaterThanOrEqual(1);
		expect(low).toBeLessThan(2);
	});

	test('a cluster click cannot zoom past maxZoom', async ({ h }) => {
		const pts = [{ lon: 30, lat: 30 }, { lon: 30.0004, lat: 30.0004 }, { lon: 30.0008, lat: 30 }];
		await mountView(h, { points: pts, pointsMode: 'cluster', center: [30, 30], zoom: 8, maxZoom: 9 });
		const c = (await h.stage.locator('.trm .map').boundingBox())!;
		await h.settle(300);
		await h.page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
		await h.settle(900);
		expect((await view(h)).zoom).toBeLessThanOrEqual(9);
		expect((await view(h)).zoom).toBeGreaterThan(8);
	});
});
