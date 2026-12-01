import { test, expect, Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #337: an app popup opened from `onselect` (`api.openPopup`) on the press that selects an editable feature (#335) must not auto-pan while
 * that press drags the feature: like the selection popup's (#331), its pan waits for the release, and a drag in the meantime skips it.
 * (A pan mid-drag shifted the view under the pointer and saved the wrong geometry.)
 */
const pt = (id: string, lon: number, lat: number) => ({ type: 'Feature', id, properties: { name: id }, geometry: { type: 'Point', coordinates: [lon, lat] } });
// near the top edge: a popup above it needs an auto-pan to fit
const GEO = { type: 'FeatureCollection', features: [pt('top', 0, 7.5)] };
const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	onselect: "(ev) => (s) => { ev('select', s && s.id); if (s) { const el = document.createElement('p'); el.textContent = 'Details'; window.__api.openPopup(s.lonLat, { label: 'Pop', content: el, focus: false }); } }",
	onmoveend: "(ev) => (e) => ev('move', { coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous) })"
};
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], featurePopup: false, geojson: GEO };
const mount = async (h: Harness) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, editSelected: true }, { props: PROPS, fns: FNS, bind: ['selected'] });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const centerPx = (h: Harness) => h.page.evaluate(() => { const m = (window as any).__api.map; return m.getPixelFromCoordinate(m.getView().getCenter()) as number[]; });
const viewCenter = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getView().getCenter() as number[]);
const res = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getView().getResolution() as number);

test.describe('#337 openPopup auto-pan and the press-select drag', () => {
	test('a quick press-drag on an unselected editable point: no pan during or after the drag, and the saved move matches the pointer', async ({ h }) => {
		await mount(h);
		const c0 = await viewCenter(h), r = await res(h);
		const p = await pixelOf(h, 0, 7.5);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		for (let i = 1; i <= 12; i++) {
			await h.page.mouse.move(p.x + (60 * i) / 12, p.y + (40 * i) / 12);
			if (i === 6) expect(await viewCenter(h)).toEqual(c0); // mid-drag: the view has not moved
		}
		await h.page.mouse.up();
		await h.settle(600);
		expect(await viewCenter(h)).toEqual(c0); // the drag skipped the pan
		await expect(h.page.locator('.trm .popup:visible')).toHaveCount(1); // the app popup is open
		const mv = (await h.events('move')).at(-1)!.args[0] as any;
		const moved = await h.page.evaluate(([a, b]) => { const u = (window as any).__h.lib.mapUtil; const p0 = u.project(a[0], a[1]), p1 = u.project(b[0], b[1]); return [p1[0] - p0[0], p1[1] - p0[1]]; }, [mv.previous[0].coordinates, mv.coords[0]] as const);
		expect(moved[0] / r).toBeCloseTo(60, 0);
		expect(-moved[1] / r).toBeCloseTo(40, 0);
		expect((await h.events('select')).length).toBe(1);
		expect(await centerPx(h)).toBeTruthy();
	});

	test('a tap with no drag: the app popup pans into view after the release', async ({ h }) => {
		await mount(h);
		const c0 = await viewCenter(h);
		const p = await pixelOf(h, 0, 7.5);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.settle(150);
		expect(await viewCenter(h)).toEqual(c0); // not while the press is held
		await h.page.mouse.up();
		await expect.poll(async () => (await viewCenter(h))[1] !== c0[1], { timeout: 3000 }).toBe(true);
	});

	test('an app popup opened with no press pans at once, as before', async ({ h }) => {
		await mount(h);
		const c0 = await viewCenter(h);
		await h.page.evaluate(() => { const el = document.createElement('p'); el.textContent = 'Now'; (window as any).__api.openPopup([0, 7.5], { label: 'Pop', content: el, focus: false }); });
		await expect.poll(async () => (await viewCenter(h))[1] !== c0[1], { timeout: 3000 }).toBe(true);
	});
});
