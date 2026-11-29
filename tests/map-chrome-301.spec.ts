import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/** #301: the Map's chrome. `controls`, `fitTarget`/`onfit`, a responsive attribution the scale line stacks above, `variant="bare"`, `initialView`. */

const FNS = { onready: "(ev) => (api) => { window.__api = api; }", onviewchange: "(ev) => (v) => ev('view', v)" };
type Opts = { width?: number; bind?: string[]; fns?: Record<string, string>; combo?: Record<string, unknown>; omit?: string[] };
const mount = async (h: Harness, props: Record<string, unknown>, o: Opts = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, ...o.combo }, { props: { height: 400, center: [0, 0], zoom: 3, ...props }, fns: o.fns ?? FNS, ...(o.width && { width: o.width }), ...(o.bind && { bind: o.bind }), ...(o.omit && { omit: o.omit }) });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const view = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView()) as Promise<{ center: number[]; zoom: number; extent: number[] }>;
const inside = (ext: number[], lon: number, lat: number) => lon >= ext[0] && lon <= ext[2] && lat >= ext[1] && lat <= ext[3];
const buttons = (h: Harness) => h.stage.locator('.controls button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
const NO_TILES = '/__no-tiles/{z}/{x}/{y}.png';
const ESRI = 'Esri, Maxar, Earthstar Geographics, and the GIS User Community';
const ESRI_REF = 'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, © OpenStreetMap contributors';

test.describe('#301 controls', () => {
	test('zoom and fit show by default; each can be hidden; the toolbar snippet stays; no buttons at all means no toolbar', async ({ h }) => {
		await mount(h, {});
		expect(await buttons(h)).toEqual(['Zoom in', 'Zoom out', 'Fit to data']);
		await mount(h, { controls: { fit: false } });
		expect(await buttons(h)).toEqual(['Zoom in', 'Zoom out']);
		await mount(h, { controls: { zoom: false } }, { combo: { toolbar: true } });
		expect(await buttons(h)).toEqual(['Fit to data', 'Extra']);
		await mount(h, { controls: { zoom: false, fit: false } }, { combo: { toolbar: true } });
		expect(await buttons(h)).toEqual(['Extra']);
		await mount(h, { controls: { zoom: false, fit: false } });
		await expect(h.stage.locator('.controls')).toHaveCount(0);
		// changes apply live
		await mount(h, { controls: { fit: false } }, { bind: ['controls'] });
		await h.set('controls', { zoom: false });
		await expect.poll(() => buttons(h)).toEqual(['Fit to data']);
	});

	test('fitTarget retargets the fit button, fit() and fitOnLoad; a function is called each time and undefined means nothing to fit', async ({ h }) => {
		await mount(h, { fitTarget: [100, 30, 102, 32], markers: [{ id: 'm', lon: -50, lat: -20 }] });
		await h.stage.getByRole('button', { name: 'Fit to data' }).click();
		await expect.poll(async () => (await view(h)).center[0], { timeout: 3000 }).toBeCloseTo(101, 0);
		let v = await view(h);
		expect(inside(v.extent, -50, -20)).toBe(false); // the markers are not "the data" any more
		// fit() without an argument and fitOnLoad use it too
		await mount(h, { fitTarget: [{ lon: 20, lat: 10 }, { lon: 22, lat: 12 }], fitOnLoad: true });
		expect((await view(h)).center[0]).toBeCloseTo(21, 0);
		// a function, read at each fit
		await h.page.evaluate(() => { (window as any).__target = [-10, 40, -8, 42]; });
		await mount(h, {}, { fns: { ...FNS, fitTarget: "(ev) => () => window.__target" } });
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { duration: 0 }));
		expect((await view(h)).center[0]).toBeCloseTo(-9, 0);
		await h.page.evaluate(() => { (window as any).__target = undefined; (window as any).__api.setView({ center: [0, 0], zoom: 3 }); (window as any).__api.fit(undefined, { duration: 0 }); });
		v = await view(h);
		expect([v.center[0], v.zoom]).toEqual([0, 3]); // nothing to fit
	});

	test('onfit replaces what the fit button does', async ({ h }) => {
		await mount(h, { markers: [{ id: 'm', lon: 60, lat: 40 }] }, { fns: { ...FNS, onfit: "(ev) => () => ev('fit')" } });
		const before = await view(h);
		await h.stage.getByRole('button', { name: 'Fit to data' }).click();
		await h.settle(400);
		expect(await h.events('fit')).toHaveLength(1);
		expect((await view(h)).center).toEqual(before.center);
	});

	test('without fitTarget, fit() also covers the trussInteractive layers', async ({ h }) => {
		const ready = `(ev) => (api) => {
			window.__api = api;
			const m = api.map, own = m.getAllLayers().find((l) => l.getZIndex() === 20), f0 = own.getSource().getFeatures()[0];
			const f = new f0.constructor(new (f0.getGeometry().constructor)(window.__h.lib.mapUtil.project(120, -30))); f.setId('x');
			m.addLayer(new own.constructor({ source: new (own.getSource().constructor)({ features: [f] }), properties: { trussInteractive: true } }));
			const g = new f0.constructor(new (f0.getGeometry().constructor)(window.__h.lib.mapUtil.project(-120, 50))); g.setId('y');
			m.addLayer(new own.constructor({ source: new (own.getSource().constructor)({ features: [g] }) }));
		}`;
		await mount(h, { markers: [{ id: 'm', lon: 100, lat: -20 }] }, { fns: { ...FNS, onready: ready } });
		await h.page.evaluate(() => (window as any).__api.fit(undefined, { duration: 0 }));
		const v = await view(h);
		expect(inside(v.extent, 100, -20) && inside(v.extent, 120, -30)).toBe(true);
		expect(inside(v.extent, -120, 50)).toBe(false); // a layer that did not opt in is not "the data"
	});
});

const attrBox = (h: Harness) => h.stage.locator('.trm').evaluate((root) => {
	const a = root.querySelector('.ol-attribution')!.getBoundingClientRect(), s = root.querySelector('.ol-scale-line')!.getBoundingClientRect();
	return { collapsed: root.querySelector('.ol-attribution')!.classList.contains('ol-collapsed'), aTop: a.top, aHeight: a.height, sBottom: s.bottom, bottom: getComputedStyle(root.querySelector('.ol-scale-line')!).bottom, title: root.querySelector('.ol-attribution button')!.getAttribute('title') };
});
const withSecondProvider = `(ev) => (api) => {
	window.__api = api;
	const base = api.map.getAllLayers().find((l) => l.getSource()?.getTileGrid);
	api.map.addLayer(new base.constructor({ source: new (base.getSource().constructor)({ url: '/__no-tiles/ref/{z}/{x}/{y}.png', attributions: ${JSON.stringify(ESRI_REF)} }), zIndex: 1 }));
}`;

test.describe('#301 attribution', () => {
	test('collapsed: false by default, true collapses, and the button tooltip is a label', async ({ h }) => {
		await mount(h, { basemap: { url: NO_TILES, attribution: ESRI } });
		await expect(h.stage.locator('.ol-attribution')).toContainText('Esri');
		let b = await attrBox(h);
		expect(b.collapsed).toBe(false);
		expect(b.title).toBe('Attributions');
		expect(b.bottom).toBe('36px'); // one line: where classic always put the scale line
		await mount(h, { basemap: { url: NO_TILES, attribution: ESRI }, attribution: { collapsed: true } }, { combo: { labels: true } });
		b = await attrBox(h);
		expect(b.collapsed).toBe(true);
		expect(b.title).toBe('Sources');
		await expect(h.stage.locator('.ol-attribution li').first()).toBeHidden();
	});

	test("'auto' collapses on a narrow map (measured on the map), follows resizes across 640px, and keeps a reader's choice in between", async ({ h }) => {
		await mount(h, { basemap: { url: NO_TILES, attribution: ESRI }, attribution: { collapsed: 'auto' } }, { width: 390, bind: ['attribution'] });
		expect((await attrBox(h)).collapsed).toBe(true);
		const width = (w: number) => h.page.evaluate((w) => { document.getElementById('stage')!.style.width = `${w}px`; }, w);
		await width(900);
		await expect.poll(async () => (await attrBox(h)).collapsed).toBe(false);
		await width(500);
		await expect.poll(async () => (await attrBox(h)).collapsed).toBe(true);
		// the reader opens the credits: a resize that stays narrow leaves them open
		await h.stage.locator('.ol-attribution button').click();
		expect((await attrBox(h)).collapsed).toBe(false);
		await width(480);
		await h.settle(300);
		expect((await attrBox(h)).collapsed).toBe(false);
		// the prop changes apply live
		await h.set('attribution', { collapsed: true });
		await expect.poll(async () => (await attrBox(h)).collapsed).toBe(true);
		await h.set('attribution', { collapsed: false });
		await expect.poll(async () => (await attrBox(h)).collapsed).toBe(false);
		await h.set('attribution', { collapsed: 'auto' });
		await expect.poll(async () => (await attrBox(h)).collapsed).toBe(true);
		// the viewport plays no part: a narrow map in a wide window is still narrow, a wide one in the same window is not
		expect(await h.page.evaluate(() => innerWidth)).toBeGreaterThan(640);
	});

	test('at 390px a long multi-provider attribution wraps, and the scale line stacks above it without overlapping', async ({ h }) => {
		await mount(h, { basemap: { url: NO_TILES, attribution: ESRI } }, { width: 390, fns: { ...FNS, onready: withSecondProvider } });
		await expect(h.stage.locator('.ol-attribution')).toContainText('INCREMENT P');
		await expect.poll(async () => (await attrBox(h)).aHeight).toBeGreaterThan(40); // several lines
		const b = await attrBox(h);
		expect(b.collapsed).toBe(false);
		expect(b.sBottom).toBeLessThanOrEqual(b.aTop - 4);
		// collapsing it brings the scale line back down, still clear of the button
		await h.stage.locator('.ol-attribution button').click();
		await expect.poll(async () => (await attrBox(h)).bottom).toBe('36px');
		const c = await attrBox(h);
		expect(c.sBottom).toBeLessThanOrEqual(c.aTop);
		// and 'auto' starts it collapsed there in the first place
		await mount(h, { basemap: { url: NO_TILES, attribution: ESRI }, attribution: { collapsed: 'auto' } }, { width: 390, fns: { ...FNS, onready: withSecondProvider } });
		expect((await attrBox(h)).collapsed).toBe(true);
	});
});

const box = (h: Harness) => h.stage.locator('.trm').evaluate((el) => { const s = getComputedStyle(el); return { h: el.getBoundingClientRect().height, border: s.borderTopWidth, radius: s.borderTopLeftRadius, style: el.getAttribute('style') }; });

test.describe('#301 variant and height', () => {
	test('bare: no border, no radius, the full height of its container; default keeps the frame; any CSS length works', async ({ h }) => {
		await h.page.evaluate(() => { const s = document.getElementById('stage')!; s.style.height = '500px'; s.style.padding = '0'; });
		await mount(h, { variant: 'bare' }, { omit: ['height'] });
		let b = await box(h);
		expect([b.h, b.border, b.radius]).toEqual([500, '0px', '0px']);
		await mount(h, { height: '100%' });
		b = await box(h);
		expect(b.h).toBe(500);
		expect(b.border).toBe('1px');
		expect(b.radius).not.toBe('0px');
		await mount(h, { height: 'calc(200px + 50px)', variant: 'bare' });
		expect((await box(h)).h).toBe(250);
		await mount(h, {}, { omit: ['height'] });
		expect((await box(h)).h).toBe(420); // the default
		// the height is set through the CSSOM, and follows the prop
		await mount(h, { height: 300 }, { bind: ['height'] });
		await h.set('height', '80%');
		await expect.poll(async () => (await box(h)).h).toBe(400);
	});
});

test.describe('#301 initialView and onviewchange', () => {
	test('center and zoom: the map starts there, the bindings follow, and nothing is reported until it moves', async ({ h }) => {
		await mount(h, { initialView: { center: [10, 20], zoom: 6 } }, { bind: ['center', 'zoom', 'extent'] });
		const v = await view(h);
		expect([v.center[0], v.center[1], v.zoom].map((n) => Number(n.toFixed(4)))).toEqual([10, 20, 6]);
		expect(await h.val('center')).toEqual([10, 20]);
		expect(await h.val('zoom')).toBe(6);
		expect(await h.val('extent')).toEqual(v.extent);
		await h.settle(500);
		expect(await h.events('view')).toEqual([]);
		await h.page.evaluate(() => (window as any).__api.setView({ zoom: 7 }));
		await expect.poll(async () => (await h.events('view')).length).toBe(1);
		expect(((await h.events('view'))[0].args[0] as { zoom: number }).zoom).toBe(7);
		// zoom alone keeps the center prop
		await mount(h, { center: [5, 5], initialView: { zoom: 4 } });
		expect((await view(h)).center[0]).toBeCloseTo(5, 4);
		expect((await view(h)).zoom).toBe(4);
	});

	test('an extent is fitted (padding, maxZoom), also when the container gets its size later, without an onviewchange', async ({ h }) => {
		await mount(h, { initialView: { extent: [100, 30, 102, 32] } }, { bind: ['extent'] });
		let v = await view(h);
		expect(inside(v.extent, 100, 30) && inside(v.extent, 102, 32)).toBe(true);
		const tight = v.zoom;
		expect(await h.val('extent')).toEqual(v.extent);
		await mount(h, { initialView: { extent: [100, 30, 102, 32], padding: 100 } });
		expect((await view(h)).zoom).toBeLessThan(tight);
		await mount(h, { initialView: { extent: [100, 30, 102, 32], padding: [10, 10, 10, 10], maxZoom: 4 } });
		expect((await view(h)).zoom).toBe(4);
		await mount(h, { height: 0, initialView: { extent: [100, 30, 102, 32] } });
		h.warnings.length = 0; // OpenLayers warns about the zero-size container, which is the point
		expect((await view(h)).zoom).toBe(3);
		await h.stage.locator('.trm').evaluate((el) => ((el as HTMLElement).style.height = '400px'));
		await expect.poll(async () => (await view(h)).center[0], { timeout: 4000 }).toBeCloseTo(101, 0);
		await h.settle(500);
		expect(await h.events('view')).toEqual([]);
	});

	test('fitOnLoad wins over initialView when there is data, and reports that move once; with no data the initial view stays', async ({ h }) => {
		await mount(h, { fitOnLoad: true, initialView: { center: [-60, -10], zoom: 5 }, markers: [{ id: 'a', lon: 40, lat: 10 }, { id: 'b', lon: 44, lat: 12 }] });
		await h.settle(300);
		const ev = await h.events('view');
		expect(ev).toHaveLength(1);
		expect((ev[0].args[0] as { center: number[] }).center[0]).toBeCloseTo(42, 0);
		await mount(h, { fitOnLoad: true, initialView: { center: [-60, -10], zoom: 5 } });
		expect((await view(h)).center[0]).toBeCloseTo(-60, 4);
		expect(await h.events('view')).toEqual([]);
	});

	test('a view restored in onready (setView) is the first thing onviewchange reports: never the default [0, 20] / 2', async ({ h }) => {
		await mount(h, { center: [0, 20], zoom: 2 }, { fns: { ...FNS, onready: "(ev) => (api) => { window.__api = api; api.setView({ center: [-98.5, 39.5], zoom: 4 }); }" } });
		await h.settle(400);
		const ev = (await h.events('view')).map((e) => e.args[0] as { center: number[]; zoom: number });
		expect(ev.length).toBeGreaterThanOrEqual(1);
		for (const v of ev) expect(v.zoom).toBe(4);
		expect(ev[0].center[0]).toBeCloseTo(-98.5, 3);
	});
});
