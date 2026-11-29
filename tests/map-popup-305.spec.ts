import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #305 (from Ruck Maps): `featurePopup={false}` (and `popup: false` per `layers` entry, `trussPopup: false` on an app layer) turns the
 * built-in selection popup off while selection, its look and `onselect` keep working; `popupAutoPan` pans the built-in popup into view;
 * `onselect` reports `lonLat`, the click position (the anchor from the keyboard), so an app opens its own popup there with `openPopup`.
 */

const ZONE = { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'z', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]] } }] };
const ROAD = { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'r', properties: { name: 'Road' }, geometry: { type: 'LineString', coordinates: [[-8, -4], [-2, -4]] } }] };

const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	// the Ruck Maps pattern: no built-in popup, the app's own at the click
	onselect: `(ev) => (s) => {
		ev('select', s);
		if (s && window.__openOwn) { const el = document.createElement('div'); el.dataset.testid = 'own'; el.textContent = 'Own popup'; window.__api.openPopup(s.lonLat, { content: el }); }
	}`
};
const mount = async (h: Harness, props: Record<string, unknown> = {}, bind: string[] = []) => {
	await h.page.evaluate(() => { delete (window as any).__api; delete (window as any).__openOwn; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], ...props }, fns: FNS, bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const clickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.page.mouse.click(p.x, p.y); await h.settle(450); };
const lastSel = async (h: Harness) => (await h.events('select')).at(-1)?.args[0] as any;
/** The selection popup's card (the app popup's is `.card.app`). */
const selPopup = (h: Harness) => h.stage.locator('.trm .card:not(.app)');
const mapEl = (h: Harness) => h.stage.locator('.trm .map');
const center = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().center as [number, number]);
/** The outline width the feature `id` is drawn with now (a selected shape gets a heavier one). */
const strokeOf = (h: Harness, id: string) =>
	h.page.evaluate((id) => {
		for (const l of (window as any).__api.map.getAllLayers()) {
			const f = l.getSource?.()?.getFeatureById?.(id);
			if (!f) continue;
			const st = l.getStyleFunction()(f, 1000);
			return (Array.isArray(st) ? st : [st]).map((s: any) => s.getStroke()?.getWidth() ?? 0).reduce((a: number, b: number) => Math.max(a, b), 0);
		}
		return null;
	}, id);
const near = (a: number[], b: number[], tol = 0.05) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(tol);

test.describe('#305 featurePopup={false}', () => {
	test('a click selects (look and onselect with the click lonLat) but opens no built-in popup; openPopup at s.lonLat replaces the workaround', async ({ h }) => {
		await mount(h, { geojson: ZONE, featurePopup: false });
		const before = await strokeOf(h, 'z');
		await h.page.evaluate(() => { (window as any).__openOwn = true; });
		await clickAt(h, 1, 3);
		const s = await lastSel(h);
		expect(s).toMatchObject({ type: 'feature', id: 'z', geometryType: 'Polygon', properties: { name: 'Zone' } });
		near(s.lonLat, [1, 3]);
		expect(await strokeOf(h, 'z')).toBeGreaterThan(before!);
		await expect(selPopup(h)).toBeHidden();
		// the app's own popup, where the click landed
		await expect(h.stage.getByTestId('own')).toHaveText('Own popup');
		const card = await h.stage.locator('.card.app').boundingBox(), p = await pixelOf(h, 1, 3);
		expect(Math.abs(card!.x + card!.width / 2 - p.x)).toBeLessThan(3);
		// a click on empty map clears both
		await clickAt(h, -10, 6);
		expect(await lastSel(h)).toBeNull();
		await expect(h.stage.locator('.card.app')).toHaveCount(0);
		expect(h.errors).toEqual([]);
	});

	test('keyboard selection reports the anchor (the extent centre) and opens no popup; Escape clears; markers keep theirs', async ({ h }) => {
		await mount(h, { geojson: ZONE, featurePopup: false, markers: [{ id: 'm', lon: -6, lat: 0, label: 'Marker' }] });
		await mapEl(h).focus();
		await h.page.keyboard.press('Enter'); // the marker comes first
		await h.settle(200);
		expect(await lastSel(h)).toMatchObject({ type: 'marker', marker: { id: 'm' }, lonLat: [-6, 0] });
		await expect(selPopup(h)).toBeVisible();
		await h.page.keyboard.press('Enter');
		await h.settle(200);
		const s = await lastSel(h);
		expect(s).toMatchObject({ type: 'feature', id: 'z' });
		const anchor = await h.page.evaluate(() => {
			const api = (window as any).__api, f = api.map.getAllLayers().find((l: any) => l.getZIndex() === 10).getSource().getFeatureById('z');
			const e = f.getGeometry().getExtent();
			return (window as any).__h.lib.mapUtil.unproject((e[0] + e[2]) / 2, (e[1] + e[3]) / 2) as [number, number];
		});
		near(s.lonLat, anchor, 1e-6);
		await expect(selPopup(h)).toBeHidden();
		await expect(mapEl(h)).toBeFocused();
		await h.page.keyboard.press('Escape');
		expect(await lastSel(h)).toBeNull();
		// a marker click reports the click position
		await clickAt(h, -6, 0);
		near((await lastSel(h)).lonLat, [-6, 0]);
		expect(h.errors).toEqual([]);
	});

	test('select() still selects with the popup off, without onselect', async ({ h }) => {
		await mount(h, { geojson: ZONE, featurePopup: false });
		const before = await strokeOf(h, 'z');
		expect(await h.page.evaluate(() => (window as any).__api.select(null, 'z'))).toBe(true);
		await h.settle(100);
		expect(await strokeOf(h, 'z')).toBeGreaterThan(before!);
		await expect(selPopup(h)).toBeHidden();
		expect(await h.events('select')).toEqual([]);
	});

	test('featurePopup can turn false and back at runtime: the open popup hides and shows again', async ({ h }) => {
		await mount(h, { geojson: ZONE }, ['featurePopup']);
		await h.page.evaluate(() => (window as any).__api.select(null, 'z'));
		await h.settle(100);
		await expect(selPopup(h)).toBeVisible();
		await h.set('featurePopup', false);
		await expect(selPopup(h)).toBeHidden();
		await h.set('featurePopup', undefined);
		await expect(selPopup(h)).toBeVisible();
		await expect(selPopup(h)).toHaveAccessibleName('Zone');
	});
});

test.describe('#305 per layer', () => {
	test("popup: false on a layers entry turns that layer's popup off, others keep theirs; trussPopup: false on an app layer too", async ({ h }) => {
		await mount(h, { layers: [{ id: 'zones', geojson: ZONE, popup: false }, { id: 'roads', geojson: ROAD }] });
		await clickAt(h, 1, 3);
		expect(await lastSel(h)).toMatchObject({ type: 'feature', id: 'z', layer: 'zones' });
		near((await lastSel(h)).lonLat, [1, 3]);
		await expect(selPopup(h)).toBeHidden();
		await clickAt(h, -5, -4);
		expect(await lastSel(h)).toMatchObject({ id: 'r', layer: 'roads' });
		await expect(selPopup(h)).toBeVisible();
		await expect(selPopup(h)).toHaveAccessibleName('Road');
		// an app layer of its own, with the property
		await h.page.evaluate(() => {
			const api = (window as any).__api, roads = api.layer('roads');
			const own = new roads.constructor({ source: new (roads.getSource().constructor)(), properties: { id: 'app', trussInteractive: true, trussPopup: false } });
			const f = roads.getSource().getFeatureById('r').clone(); f.setId('a1'); f.getGeometry().translate(0, 1000000);
			own.getSource().addFeature(f);
			api.map.addLayer(own);
		});
		await h.settle(200);
		const lat = await h.page.evaluate(() => { const u = (window as any).__h.lib.mapUtil, p = u.project(-5, -4); return u.unproject(p[0], p[1] + 1000000)[1] as number; });
		await clickAt(h, -5, lat);
		expect(await lastSel(h)).toMatchObject({ id: 'a1', layer: 'app' });
		await expect(selPopup(h)).toBeHidden();
		expect(h.errors).toEqual([]);
	});

	test('a layers entry shows its popup by default (trussPopup true)', async ({ h }) => {
		await mount(h, { layers: [{ id: 'zones', geojson: ZONE }] });
		await h.page.evaluate(() => (window as any).__api.select('zones', 'z'));
		await h.settle(100);
		await expect(selPopup(h)).toBeVisible();
		expect(await h.page.evaluate(() => (window as any).__api.layer('zones').get('trussPopup'))).toBe(true);
	});
});

test.describe('#305 popupAutoPan', () => {
	// a zone near the top edge: its popup would stick out above the map
	const TOP = { type: 'FeatureCollection', features: [{ type: 'Feature', id: 't', properties: { name: 'Top' }, geometry: { type: 'Point', coordinates: [0, 6.6] } }] };
	test('the built-in popup pans into view by default', async ({ h }) => {
		await mount(h, { geojson: TOP }, ['markers']);
		const c0 = await center(h);
		await clickAt(h, 0, 6.6);
		await h.settle(400);
		await expect(selPopup(h)).toBeVisible();
		const c1 = await center(h);
		expect(c1[1]).toBeGreaterThan(c0[1] + 0.1);
		const card = await selPopup(h).boundingBox(), m = await mapEl(h).boundingBox();
		expect(card!.y).toBeGreaterThanOrEqual(m!.y);
		// a resync of the same selection (here: new markers) does not pan again
		await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0] }));
		await h.settle(200);
		await h.set('markers', [{ id: 'm', lon: -6, lat: 0 }]);
		await h.settle(400);
		near(await center(h), [0, 0], 1e-6);
		await h.page.evaluate(() => (window as any).__api.select(null, 't'));
		await h.settle(400);
		expect((await center(h))[1]).toBeGreaterThan(0.1); // a new select() of the same feature is a new selection: it pans
	});

	test('popupAutoPan={false} leaves the view, and a hidden popup never pans', async ({ h }) => {
		await mount(h, { geojson: TOP, popupAutoPan: false });
		const c0 = await center(h);
		await clickAt(h, 0, 6.6);
		await h.settle(400);
		await expect(selPopup(h)).toBeVisible();
		near(await center(h), c0, 1e-6);
		await mount(h, { geojson: TOP, featurePopup: false });
		const c2 = await center(h);
		await clickAt(h, 0, 6.6);
		await h.settle(400);
		expect((await lastSel(h)).id).toBe('t');
		near(await center(h), c2, 1e-6);
	});
});
