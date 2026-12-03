import { test, expect, coverageReport, Harness } from './fixtures';
import { MAP } from './map-helpers';
import type { Browser, Page } from '@playwright/test';

/**
 * #306 (from Ruck Maps): the popup's width (`openPopup`'s `maxWidth`, the `--trm-popup-max-width` custom property, the selection popup too),
 * and `drawMode` latency: the interactions load once, later switches are synchronous, and input given while the first switch loads is
 * buffered and replayed, never dropped.
 */

const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	ondrawend: "(ev) => (e) => ev('draw', e.feature.geometry)",
	onselect: "(ev) => (s) => ev('select', s && s.id)"
};
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [] };
const mount = async (h: Harness, props: Record<string, unknown> = {}, bind: string[] = []) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { ...PROPS, ...props }, fns: FNS, bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const draws = async (h: Harness) => (await h.events('draw')).map((e) => e.args[0] as { type: string; coordinates: any });
const near = (a: number[], b: number[], tol = 0.05) => expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeLessThan(tol);
const hasDraw = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function'));

test.describe('#306 popup width', () => {
	test('260px by default; openPopup maxWidth (px or a CSS length); --trm-popup-max-width for both popups', async ({ h }) => {
		await mount(h, { geojson: { type: 'Feature', id: 'z', properties: { name: 'Zone' }, geometry: { type: 'Point', coordinates: [0, 0] } } });
		const maxW = (sel: string) => h.stage.locator(sel).evaluate((c) => getComputedStyle(c).maxWidth);
		const open = (o: Record<string, unknown>) => h.page.evaluate((o) => { const el = document.createElement('div'); el.textContent = 'Body'; (window as any).__api.openPopup([0, 0], { content: el, ...o }); }, o);
		await open({});
		expect(await maxW('.card.app')).toBe('260px');
		await open({ maxWidth: 400 });
		expect(await maxW('.card.app')).toBe('400px');
		await open({ maxWidth: 'min(360px, 50vw)' });
		expect(await maxW('.card.app')).toBe('360px'); // min(360px, 550px)
		// the custom property on the map (or an ancestor) sets both popups; maxWidth still wins for its popup
		await h.stage.locator('.trm').evaluate((el) => el.style.setProperty('--trm-popup-max-width', '320px'));
		await open({});
		expect(await maxW('.card.app')).toBe('320px');
		await open({ maxWidth: 300 });
		expect(await maxW('.card.app')).toBe('300px');
		await h.page.evaluate(() => (window as any).__api.closePopup());
		await h.page.evaluate(() => (window as any).__api.select(null, 'z'));
		await h.settle(100);
		expect(await maxW('.card:not(.app)')).toBe('320px');
		await h.stage.locator('.trm').evaluate((el) => el.style.removeProperty('--trm-popup-max-width'));
		expect(await maxW('.card:not(.app)')).toBe('260px');
	});
});

test.describe('#306 drawMode switches', () => {
	test('after the first load, a mode switch is synchronous: a click right after it is a vertex', async ({ h }) => {
		await mount(h, { drawMode: 'Point' }, ['drawMode']);
		await h.page.waitForFunction(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function'));
		await h.set('drawMode', null);
		expect(await hasDraw(h)).toBe(false);
		const p = await pixelOf(h, 2, 1);
		// the switch and the click in one go: no frame in between
		await h.set('drawMode', 'Point'); await h.page.mouse.click(p.x, p.y); // the switch first, then the click at once (in parallel the click could land before the switch)
		await h.settle(400);
		const d = await draws(h);
		expect(d.map((g) => g.type)).toEqual(['Point']);
		near(d[0].coordinates, [2, 1]);
		expect(await h.events('select')).toEqual([]);
		// from modify to a line: the Draw is there before the next task
		await h.set('drawMode', 'modify');
		expect(await h.page.evaluate(async () => {
			(window as any).__h.set('drawMode', 'LineString');
			await new Promise((r) => setTimeout(r, 0));
			return (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function');
		})).toBe(true);
	});
});

/**
 * A fresh page (the shared one has loaded the interactions already), with OpenLayers' Draw module held back until `release()`: what the
 * first switch does while the interactions load. Its coverage is written like the shared page's.
 */
async function coldPage(browser: Browser) {
	const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, viewport: { width: 1100, height: 900 } });
	const page: Page = await ctx.newPage();
	const cover = process.env.COVERAGE === '1';
	if (cover) await page.coverage.startJSCoverage({ resetOnNavigation: false });
	const errors: string[] = [];
	page.on('pageerror', (e) => errors.push(e.message));
	let release!: () => void;
	const gate = new Promise<void>((r) => (release = r));
	// Vite serves it prebundled (`ol_interaction_Draw__js.js`) or, before it has optimised it, from node_modules
	await page.route(/ol_interaction_Draw__js\.js|\/ol\/interaction\/Draw\.js/, async (route) => { await gate; await route.continue(); });
	await page.goto('/__harness');
	await page.locator('#stage[data-ready="true"]').waitFor();
	const h = new Harness({ page, errors, warnings: [] });
	const close = async () => {
		if (cover) {
			const mcr = coverageReport(`map-306-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			await mcr.add((await page.coverage.stopJSCoverage()).filter((e) => /\/(src|packages\/[^/]+\/src)\/lib\//.test(e.url) && !/node_modules|\/@vite\//.test(e.url)));
			await mcr.generate();
		}
		await ctx.close();
	};
	return { h, release, close };
}

test.describe('#306 the first switch', () => {
	test('a click and keys given while the interactions load are kept and replayed in order, not dropped or taken as a selection', async ({ browser }) => {
		const { h, release, close } = await coldPage(browser);
		try {
			await mount(h, { geojson: { type: 'Feature', id: 'z', properties: { name: 'Zone' }, geometry: { type: 'Point', coordinates: [2, 1] } } }, ['drawMode']);
			const p = await pixelOf(h, 2, 1); // on a feature: without the buffer the click would select it
			await h.set('drawMode', 'Point'); await h.page.mouse.click(p.x, p.y); // the switch first, then the click at once (in parallel the click could land before the switch)
			await h.settle(400); // OpenLayers' singleclick comes 250ms after the click: still not a selection
			expect(await h.events('select')).toEqual([]);
			expect(await hasDraw(h)).toBe(false);
			release();
			await h.page.waitForFunction(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function'));
			await h.settle(100);
			const d = await draws(h);
			expect(d.map((g) => g.type)).toEqual(['Point']);
			near(d[0].coordinates, [2, 1]);
			expect(h.errors).toEqual([]);
		} finally { await close(); }
	});

	test('keys while loading: Space adds at the centre, Backspace takes the last back, Enter finishes, Escape drops them; Enter places a point', async ({ browser }) => {
		const { h, release, close } = await coldPage(browser);
		try {
			await mount(h, {}, ['drawMode']);
			const map = h.stage.locator('.trm .map');
			await map.focus();
			await h.set('drawMode', 'LineString');
			const space = async (lon: number) => { await h.page.evaluate((lon) => (window as any).__api.setView({ center: [lon, 0] }), lon); await h.page.keyboard.press(' '); };
			await space(0); await space(3); await space(9);
			await h.page.keyboard.press('Backspace'); // drops the vertex at 9
			await h.page.keyboard.press('Enter'); // finishes once live
			await h.page.keyboard.press('a'); // not a drawing key: left to the map
			expect(await draws(h)).toEqual([]);
			release();
			await h.page.waitForFunction(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function'));
			await h.settle(100);
			const d = await draws(h);
			expect(d.map((g) => g.type)).toEqual(['LineString']);
			expect(d[0].coordinates.length).toBe(2);
			near(d[0].coordinates[0], [0, 0]);
			near(d[0].coordinates[1], [3, 0]);
			expect(await h.events('select')).toEqual([]);
			expect(h.errors).toEqual([]);
		} finally { await close(); }
	});

	test('Escape while loading drops the buffered vertices; switching away drops them too; Enter in Point mode places one', async ({ browser }) => {
		const { h, release, close } = await coldPage(browser);
		try {
			await mount(h, {}, ['drawMode']);
			await h.stage.locator('.trm .map').focus();
			await h.set('drawMode', 'Polygon');
			await h.page.keyboard.press(' ');
			await h.page.keyboard.press('Escape');
			await h.set('drawMode', 'LineString');
			await h.page.keyboard.press(' '); // dropped by the next switch
			await h.set('drawMode', 'Point');
			await h.page.keyboard.press('Enter');
			release();
			await h.page.waitForFunction(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.finishDrawing === 'function'));
			await h.settle(100);
			expect((await draws(h)).map((g) => g.type)).toEqual(['Point']);
			expect(h.errors).toEqual([]);
		} finally { await close(); }
	});

	test('an editLayer alone loads the interactions, so even the first drawMode switch is synchronous', async ({ browser }) => {
		const { h, release, close } = await coldPage(browser);
		try {
			release();
			await mount(h, { editLayer: 'places' }, ['drawMode']);
			await h.page.evaluate(() => {
				const api = (window as any).__api, own = api.map.getAllLayers().find((l: any) => l.getZIndex() === 10);
				api.map.addLayer(new own.constructor({ source: new (own.getSource().constructor)(), properties: { id: 'places' } }));
			});
			await h.settle(1000); // the modules arrive in the background
			const p = await pixelOf(h, -3, 2);
			await h.set('drawMode', 'Point'); await h.page.mouse.click(p.x, p.y); // the switch first, then the click at once (in parallel the click could land before the switch)
			await h.settle(400);
			const d = await draws(h);
			expect(d.map((g) => g.type)).toEqual(['Point']);
			near(d[0].coordinates, [-3, 2]);
			expect(h.errors).toEqual([]);
		} finally { await close(); }
	});
});
