import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #405 (follow-up to #403): `--trm-inset-top` also moves the top edge that popup auto-pan and fit keep content inside: a popup near the
 * top ends up at least the inset plus the 24px auto-pan margin below the map's top edge (not under a floating app bar), and a fit
 * (cluster zoom, `api.fit`, `fitOnLoad`, an `initialView` extent) adds the inset to its top padding, cut down on a map too short for it.
 * An inset that resolves after load redoes the load-time fit while the view has not moved. With the inset unset, both behave as before.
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
/** The size of the map's drawing area (OpenLayers' px). */
const mapSize = (h: Harness) => h.stage.locator('.trm .map').evaluate((e) => ({ w: e.clientWidth, h: e.clientHeight }));
/** The lon/lat at pixel `[x, y]` of the map. */
const lonLatAt = (h: Harness, x: number, y: number) =>
	h.page.evaluate(([x, y]) => { const m = (window as any).__api.map, c = m.getCoordinateFromPixel([x, y]); return (window as any).__h.lib.mapUtil.unproject(c[0], c[1]) as [number, number]; }, [x, y] as const);
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
/** The visible popup's box (the overlay element OpenLayers pans into view), in px from the map's top-left corner; null when none shows. */
const popupBox = (h: Harness) =>
	h.stage.locator('.trm').first().evaluate((el) => {
		const p = [...el.querySelectorAll<HTMLElement>('.popup')].find((x) => !x.hidden);
		if (!p) return null;
		const r = p.getBoundingClientRect(), m = el.querySelector('.map')!.getBoundingClientRect();
		return { top: r.top - m.top, bottom: r.bottom - m.top, left: r.left - m.left, right: r.right - m.left };
	});
const popupTop = async (h: Harness) => (await popupBox(h))?.top ?? NaN;
/** Opens an app popup at `ll`; `tall` gives it a 200px body. */
const openAt = (h: Harness, ll: [number, number], o: { autoPan?: boolean; tall?: boolean } = {}) =>
	h.page.evaluate(([ll, o]) => {
		const d = document.createElement('p'); d.textContent = 'Details';
		if (o.tall) d.style.height = '200px';
		(window as any).__api.openPopup(ll, { content: d, focus: false, autoPan: o.autoPan });
	}, [ll, o] as const);
const closePopup = (h: Harness) => h.page.evaluate(() => (window as any).__api.closePopup());
const center = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().center as [number, number]);
const resetView = async (h: Harness) => { await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0], zoom: 5 })); await h.settle(100); };
/** Waits until the view stops moving (the 250ms auto-pan animation, or none). */
const still = async (h: Harness) => {
	let prev = '';
	await expect.poll(async () => { const c = JSON.stringify(await center(h)); const same = c === prev; prev = c; return same; }, { intervals: [150] }).toBe(true);
};
/** The anchor pixel `(x, y)` that puts the top of a popup (of the same content) at `top`, measured once without auto-pan. */
const anchorFor = async (h: Harness, x: number, top: number, tall = false) => {
	await openAt(h, await lonLatAt(h, x, 200), { autoPan: false, tall });
	await expect.poll(() => popupTop(h)).not.toBeNaN();
	const below = 200 - (await popupTop(h)); // anchor y minus popup top
	await closePopup(h);
	return lonLatAt(h, x, top + below);
};

test.describe('#405 --trm-inset-top and popup auto-pan', () => {
	test('openPopup near the top pans the popup below the inset; unset, it pans to the plain 24px margin as before', async ({ h }) => {
		await mount(h);
		const { w } = await mapSize(h);
		// the card's top 30px above the map: it sticks out
		const ll = await anchorFor(h, w / 2, -30);
		await openAt(h, ll);
		await expect.poll(() => popupTop(h)).toBeCloseTo(24, 0);
		await closePopup(h);

		await resetView(h);
		await setInset(h, '60px');
		await openAt(h, ll);
		await expect.poll(() => popupTop(h)).toBeCloseTo(60 + 24, 0);
		await closePopup(h);

		// a popup inside the map but under the inset pans too
		await resetView(h);
		await setInset(h, 'calc(var(--tr-navbar-h) + 52px)'); // as an app writes it: a calc() of a token (48 + 52 = 100px)
		await openAt(h, await anchorFor(h, w / 2, 70));
		await expect.poll(() => popupTop(h)).toBeCloseTo(100 + 24, 0);
		await still(h);
		// one already clear of it does not move the view
		const c = await center(h);
		await closePopup(h);
		await openAt(h, await anchorFor(h, w / 2, 200));
		await expect.poll(() => popupTop(h)).toBeCloseTo(200, 0);
		await h.settle(400);
		expect(await center(h)).toEqual(c);
		expect(h.errors).toEqual([]);
	});

	test('with an inset, a popup past the right or bottom edge pans in by the margin there, and the top stays put', async ({ h }) => {
		await mount(h);
		const { w, h: ht } = await mapSize(h);
		await setInset(h, '60px');
		// right edge: the anchor 20px from it, the card half outside
		await openAt(h, await anchorFor(h, w - 20, 200));
		await expect.poll(async () => (await popupBox(h))?.right).toBeCloseTo(w - 24, 0);
		expect(await popupTop(h)).toBeCloseTo(200, 0);
		await closePopup(h);
		// bottom edge: the card's bottom 30px below the map
		await resetView(h);
		const ll = await anchorFor(h, w / 2, 200);
		const bottom0 = await (async () => { await openAt(h, ll, { autoPan: false }); await expect.poll(() => popupTop(h)).not.toBeNaN(); const b = (await popupBox(h))!; await closePopup(h); return b; })();
		await openAt(h, await anchorFor(h, w / 2, 200 + (ht + 30 - bottom0.bottom)));
		await expect.poll(async () => (await popupBox(h))?.bottom).toBeCloseTo(ht - 24, 0);
		expect(h.errors).toEqual([]);
	});

	test('a popup taller than the room below the inset moves up only until its top is the margin below the inset', async ({ h }) => {
		await mount(h);
		const { w, h: ht } = await mapSize(h);
		await setInset(h, '150px');
		// a 200px body: the card is taller than the 250px below the inset less the margins; its top starts 200px down, its bottom past the map
		const ll = await anchorFor(h, w / 2, 200, true);
		await openAt(h, ll, { autoPan: false, tall: true });
		await expect.poll(() => popupTop(h)).toBeCloseTo(200, 0);
		expect((await popupBox(h))!.bottom).toBeGreaterThan(ht);
		await closePopup(h);
		await openAt(h, ll, { tall: true });
		// the bottom overflow alone would lift it above 150 + 24; it stops there
		await expect.poll(() => popupTop(h)).toBeCloseTo(150 + 24, 0);
		await still(h);
		expect(await popupTop(h)).toBeCloseTo(150 + 24, 0);
		expect(h.errors).toEqual([]);
	});

	for (const inset of [null, '80px'] as const) {
		test(`the selection popup of a feature near the top pans below the inset (${inset ?? 'unset'})`, async ({ h }) => {
			await mount(h, { geojson: { type: 'FeatureCollection', features: [pt('t', 0, 6.6)] } });
			await setInset(h, inset);
			const p = await pixelOf(h, 0, 6.6);
			await h.page.mouse.click(p.x, p.y);
			await expect(h.stage.locator('.trm .card:not(.app)')).toBeVisible();
			await expect.poll(() => popupTop(h)).toBeCloseTo((inset ? 80 : 0) + 24, 0);
			expect(h.errors).toEqual([]);
		});
	}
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
	const zoomOf = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().zoom as number);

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
		const { h: ht } = await mapSize(h);
		// the column fills the height between the padded edges: 120 + 60 from the top, 60 from the bottom
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(120 + 60, 0);
		expect((await spanY(h)).bottom).toBeCloseTo(ht - 60, 0);
		expect(h.errors).toEqual([]);
	});

	test('api.fit adds the inset to its top padding; unset, the padding is as given', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'points' });
		const { h: ht } = await mapSize(h);
		const fit = () => h.page.evaluate(() => (window as any).__api.fit(undefined, { padding: 40, maxZoom: 20, duration: 0 }));
		await fit();
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(40, 0);
		expect((await spanY(h)).bottom).toBeCloseTo(ht - 40, 0);
		await setInset(h, '90px');
		await fit();
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(90 + 40, 0);
		expect((await spanY(h)).bottom).toBeCloseTo(ht - 40, 0);
		expect(h.errors).toEqual([]);
	});

	test('on a map too short for the inset, a fit cuts the inset down so 48px stay for the data', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'points', height: 200 });
		const { h: ht } = await mapSize(h);
		await setInset(h, '150px');
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { duration: 0 })); // the default 56px padding
		const top = 56 + Math.min(150, ht - 56 - 56 - 48);
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(top, 0);
		expect((await spanY(h)).bottom).toBeCloseTo(ht - 56, 0);
		expect((await spanY(h)).bottom - (await spanY(h)).top).toBeCloseTo(48, 0);
		expect(await zoomOf(h)).toBeLessThan(12); // the fit's maxZoom: it did not jump there
		expect(h.errors).toEqual([]);
	});

	test('an initialView extent is fitted with the inset added to its top padding', async ({ h }) => {
		await h.stage.evaluate((el) => el.style.setProperty('--trm-inset-top', '100px'));
		await mount(h, { initialView: { extent: [-10, -10, 10, 10], padding: 20 } });
		const { h: ht } = await mapSize(h);
		const n = await pixelOf(h, 0, 10), s = await pixelOf(h, 0, -10), m = (await h.stage.locator('.trm .map').boundingBox())!;
		expect(n.y - m.y).toBeCloseTo(100 + 20, 0);
		expect(s.y - m.y).toBeCloseTo(ht - 20, 0);
		await h.stage.evaluate((el) => el.style.removeProperty('--trm-inset-top'));
		expect(h.errors).toEqual([]);
	});

	test('an inset that resolves after load redoes the load-time fit, until the view is moved', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'points', fitOnLoad: true });
		const { h: ht } = await mapSize(h);
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(56, 0);
		// the inset arrives late (a Shell measuring its bar): the fit is redone below it
		await setInset(h, '90px');
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(90 + 56, 0);
		expect((await spanY(h)).bottom).toBeCloseTo(ht - 56, 0);
		// and again when it changes, while the view is still where the fit left it
		await setInset(h, '30px');
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(30 + 56, 0);
		// once the view has moved, an inset change leaves it alone
		await h.page.evaluate(() => (window as any).__api.setView({ center: [10, 40.05] }));
		await h.settle(100);
		const c = await center(h);
		await setInset(h, '120px');
		await h.settle(300);
		expect(await center(h)).toEqual(c);
		expect(h.errors).toEqual([]);
	});

	test('with refitOnResize, a late inset refits to the data whatever the view', async ({ h }) => {
		await mount(h, { points: column(), pointsMode: 'points', fitOnLoad: true, refitOnResize: true });
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(56, 0);
		await h.page.evaluate(() => (window as any).__api.setView({ center: [0, 0], zoom: 3 }));
		await h.settle(100);
		await setInset(h, '70px');
		await expect.poll(async () => (await spanY(h)).top).toBeCloseTo(70 + 56, 0);
		expect(h.errors).toEqual([]);
	});
});
