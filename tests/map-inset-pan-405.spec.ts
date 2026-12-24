import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #405 (follow-up to #403): `--trm-inset-top` also moves the top edge that popup auto-pan and fit keep content inside: a popup near the
 * top ends up at least the inset plus the 24px auto-pan margin below the map's top edge (not under a floating app bar), and a fit
 * (cluster zoom, `api.fit`) adds the inset to its top padding. With the inset unset, both behave as before.
 */

const pt = (id: string, lon: number, lat: number) => ({ type: 'Feature', id, properties: { name: id }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const FNS = { onready: '(ev) => (api) => { window.__api = api; }' };
const mount = async (h: Harness, props: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], ...props }, fns: FNS });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const setInset = (h: Harness, v: string | null) =>
	h.stage.locator('.trm').first().evaluate((el, v) => (v === null ? (el as HTMLElement).style.removeProperty('--trm-inset-top') : (el as HTMLElement).style.setProperty('--trm-inset-top', v)), v);
/** The lon/lat at pixel `[x, y]` of the map. */
const lonLatAt = (h: Harness, x: number, y: number) =>
	h.page.evaluate(([x, y]) => { const m = (window as any).__api.map, c = m.getCoordinateFromPixel([x, y]); return (window as any).__h.lib.mapUtil.unproject(c[0], c[1]) as [number, number]; }, [x, y] as const);
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
/** px from the map's top edge to the top of the visible popup (the overlay element OpenLayers pans into view). */
const popupTop = (h: Harness) =>
	h.stage.locator('.trm').first().evaluate((el) => {
		const p = [...el.querySelectorAll<HTMLElement>('.popup')].find((x) => !x.hidden)!;
		return p.getBoundingClientRect().top - el.querySelector('.map')!.getBoundingClientRect().top;
	});
const openAt = (h: Harness, ll: [number, number]) =>
	h.page.evaluate((ll) => { const d = document.createElement('p'); d.textContent = 'Details'; (window as any).__api.openPopup(ll, { content: d, focus: false }); }, ll);
const resetView = async (h: Harness) => { await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0], zoom: 5 })); await h.settle(100); };

test.describe('#405 --trm-inset-top and popup auto-pan', () => {
	test('openPopup near the top pans the popup below the inset; unset, it pans to the plain 24px margin as before', async ({ h }) => {
		await mount(h);
		// the anchor 40px below the top edge: the card above it sticks out of the map
		const ll = await lonLatAt(h, 300, 40);
		await openAt(h, ll);
		await h.settle(600);
		expect(await popupTop(h)).toBeCloseTo(24, 0);
		await h.page.evaluate(() => (window as any).__api.closePopup());

		await resetView(h);
		await setInset(h, '60px');
		await openAt(h, ll);
		await h.settle(600);
		expect(await popupTop(h)).toBeCloseTo(60 + 24, 0);
		await h.page.evaluate(() => (window as any).__api.closePopup());

		// a popup inside the map but under the inset pans too; one already clear of it does not move
		await resetView(h);
		await setInset(h, 'calc(var(--tr-navbar-h) + 52px)'); // as an app writes it: a calc() of a token (48 + 52 = 100px)
		// first without auto-pan, to place the anchor so the popup's top lands at 70px: inside the map, under the 100px inset
		await h.page.evaluate((ll) => { const d = document.createElement('p'); d.textContent = 'Details'; (window as any).__api.openPopup(ll, { content: d, focus: false, autoPan: false }); }, ll);
		await h.settle(200);
		const below = 40 - (await popupTop(h)); // anchor y minus popup top
		await h.page.evaluate(() => (window as any).__api.closePopup());
		await openAt(h, await lonLatAt(h, 300, 70 + below));
		await h.settle(600);
		expect(await popupTop(h)).toBeCloseTo(100 + 24, 0);
		const c = await h.page.evaluate(() => (window as any).__api.getView().center);
		await h.page.evaluate(() => (window as any).__api.closePopup());
		await openAt(h, (await lonLatAt(h, 300, 380)) as [number, number]);
		await h.settle(600);
		expect(await h.page.evaluate(() => (window as any).__api.getView().center)).toEqual(c);
		expect(h.errors).toEqual([]);
	});

	test('the selection popup of a feature near the top pans below the inset', async ({ h }) => {
		await mount(h, { geojson: { type: 'FeatureCollection', features: [pt('t', 0, 6.6)] } });
		await setInset(h, '80px');
		const p = await pixelOf(h, 0, 6.6);
		await h.page.mouse.click(p.x, p.y);
		await h.settle(900);
		await expect(h.stage.locator('.trm .card:not(.app)')).toBeVisible();
		expect(await popupTop(h)).toBeCloseTo(80 + 24, 0);
		expect(h.errors).toEqual([]);
	});
});

test.describe('#405 --trm-inset-top and fit', () => {
	/** A column of points, taller than wide, so the fit is bound by the top and bottom padding. */
	const column = () => Array.from({ length: 20 }, (_, i) => ({ lon: 10, lat: 40 + i * 0.01, id: `p${i}` }));
	/** px from the map's top edge to the highest and lowest point of the column. */
	const spanY = (h: Harness) =>
		h.page.evaluate(() => {
			const m = (window as any).__api.map, u = (window as any).__h.lib.mapUtil;
			const ys = [40, 40.19].map((lat) => m.getPixelFromCoordinate(u.project(10, lat))[1]);
			return { top: Math.min(...ys), bottom: Math.max(...ys) };
		});

	test('a cluster click fits its members below the inset (the 60px padding is added to it)', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'cluster', center: [10, 40], zoom: 2 });
		await setInset(h, '120px');
		const pos = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getZIndex() === 15);
			const f = l.getSource().getFeatures().find((f: any) => f.get('_cluster')?.count === 20);
			const px = api.map.getPixelFromCoordinate(f.getGeometry().getCoordinates());
			const r = api.map.getTargetElement().getBoundingClientRect();
			return { x: r.left + px[0], y: r.top + px[1] };
		});
		await h.page.mouse.click(pos.x, pos.y);
		await h.settle(900);
		const s = await spanY(h), height = await h.stage.locator('.trm .map').evaluate((e) => e.clientHeight);
		// the column fills the height between the padded edges: 120 + 60 from the top, 60 from the bottom
		expect(s.top).toBeCloseTo(120 + 60, 0);
		expect(s.bottom).toBeCloseTo(height - 60, 0);
		expect(h.errors).toEqual([]);
	});

	test('api.fit adds the inset to its top padding; unset, the padding is as given', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'points' });
		const height = await h.stage.locator('.trm .map').evaluate((e) => e.clientHeight);
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { padding: 40, maxZoom: 20, duration: 0 }));
		await h.settle(200);
		let s = await spanY(h);
		expect(s.top).toBeCloseTo(40, 0);
		expect(s.bottom).toBeCloseTo(height - 40, 0);
		await setInset(h, '90px');
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { padding: 40, maxZoom: 20, duration: 0 }));
		await h.settle(200);
		s = await spanY(h);
		expect(s.top).toBeCloseTo(90 + 40, 0);
		expect(s.bottom).toBeCloseTo(height - 40, 0);
		expect(h.errors).toEqual([]);
	});
});
