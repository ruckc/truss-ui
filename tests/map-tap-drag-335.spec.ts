import { test, expect, coverageReport, Harness } from './fixtures';
import { MAP } from './map-helpers';
import type { Browser, Page } from '@playwright/test';

/**
 * #335: under `editSelected` (or `editable` on a layer), a press on an editable feature that is not the selection selects it at once (on
 * pointerdown, not on OpenLayers' `singleclick` 250ms later), so a drag that starts with that same press moves it: a quick tap and drag on a
 * phone, or a mouse press-and-drag, Google-My-Maps style. `onselect` fires once. Other presses (empty map, a feature that is not editable)
 * still pan, and still select on `singleclick`.
 */

const pt = (id: string, lon: number, lat: number, name = id) => ({ type: 'Feature', id, properties: { name }, geometry: { type: 'Point', coordinates: [lon, lat] } });
const ln = (coords: number[][]) => ({ type: 'Feature', id: 'ln', properties: { name: 'Road' }, geometry: { type: 'LineString', coordinates: coords } });
const POLY = [[[2, 0], [8, 0], [8, 6], [2, 6], [2, 0]]];
const pg = () => ({ type: 'Feature', id: 'pg', properties: { name: 'Field' }, geometry: { type: 'Polygon', coordinates: POLY } });
const fc = (...features: object[]) => ({ type: 'FeatureCollection', features });
const LINE = [[-6, -4], [0, -4], [6, -4]];
const GEO = fc(pt('pt', -8, 4, 'Pin'), ln(LINE), pg());
const FNS = {
	onready: '(ev) => (api) => { window.__api = api; }',
	onselect: "(ev) => (s) => ev('select', s && s.id)",
	onmodifyend: "(ev) => (e) => ev('modify', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })",
	onmoveend: "(ev) => (e) => ev('move', { ids: e.features.map((f) => f.id), coords: e.features.map((f) => f.feature.geometry.coordinates), previous: e.features.map((f) => f.previous), layer: e.layer })"
};
const PROPS = { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, markers: [], featurePopup: false };
const mount = async (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, editSelected: true, ...combo }, { props: { ...PROPS, geojson: GEO, ...props }, fns: FNS, bind: ['selected'] });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const center = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().center as [number, number]);
const zoomOf = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView().zoom as number);
const lastArg = async (h: Harness, name: string) => (await h.events(name)).at(-1)?.args[0] as any;
const selects = async (h: Harness) => (await h.events('select')).map((e) => e.args[0]);

/** A finger on h.page, through the DevTools protocol: pointer events with `pointerType: 'touch'`. */
const finger = async (h: Harness) => {
	const cdp = await h.page.context().newCDPSession(h.page);
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
	const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x = 0, y = 0) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
	return {
		/** Put the finger down at lon/lat and, with no pause, drag it by dx, dy (the finger stays down). */
		async pressDrag(lon: number, lat: number, dx: number, dy: number, steps = 8) {
			const p = await pixelOf(h, lon, lat);
			await send('touchStart', p.x, p.y);
			for (let i = 1; i <= steps; i++) await send('touchMove', p.x + (dx * i) / steps, p.y + (dy * i) / steps);
			return p;
		},
		down: async (lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await send('touchStart', p.x, p.y); },
		up: () => send('touchEnd'),
		async drag(lon: number, lat: number, dx: number, dy: number) { await this.pressDrag(lon, lat, dx, dy); await send('touchEnd'); await h.settle(350); },
		async tap(lon: number, lat: number) { await this.down(lon, lat); await send('touchEnd'); await h.settle(450); },
		dispose: async () => { await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp.detach(); }
	};
};

test.describe('#335 a press on an unselected editable feature', () => {
	test('touch: an immediate press-drag moves a point; onselect fires once, the map does not pan', async ({ h }) => {
		await mount(h);
		const f = await finger(h);
		const c0 = await center(h);
		const pointerTypes = await h.page.evaluate(() => { const t: string[] = []; (window as any).__pt = t; addEventListener('pointerdown', (e) => t.push(e.pointerType), true); return t; });
		expect(pointerTypes).toEqual([]);
		await f.drag(-8, 4, 60, -20);
		expect(await h.page.evaluate(() => (window as any).__pt)).toEqual(['touch']);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pt']);
		expect(mv.previous).toEqual([{ type: 'Point', coordinates: [-8, 4] }]);
		expect(mv.coords[0][0]).toBeGreaterThan(-7);
		expect(mv.coords[0][1]).toBeGreaterThan(4.3);
		expect(await center(h)).toEqual(c0);
		expect(await h.val('selected')).toBe('pt');
		await h.settle(300); // past OpenLayers' singleclick delay: no second onselect
		expect(await selects(h)).toEqual(['pt']);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test("touch: a press-drag on a polygon's body moves the whole polygon", async ({ h }) => {
		await mount(h);
		const f = await finger(h);
		const c0 = await center(h);
		await f.drag(4, 2, 40, 0);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pg']);
		expect(mv.previous).toEqual([{ type: 'Polygon', coordinates: POLY }]);
		const ring = mv.coords[0][0] as number[][];
		expect(ring[0][0]).toBeGreaterThan(2.5);
		expect(ring[0][1]).toBeCloseTo(0, 3);
		expect(await center(h)).toEqual(c0);
		expect(await selects(h)).toEqual(['pg']);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test('touch: from one editable feature straight to another; a press on a vertex of an unselected line drags that vertex', async ({ h }) => {
		await mount(h);
		const f = await finger(h);
		await f.drag(-8, 4, 30, 0);
		await f.drag(4, 2, 0, 30);
		expect((await lastArg(h, 'move')).ids).toEqual(['pg']);
		await f.drag(6, -4, 0, -30);
		const mod = await lastArg(h, 'modify');
		expect(mod.ids).toEqual(['ln']);
		expect(mod.previous).toEqual([{ type: 'LineString', coordinates: LINE }]);
		expect(mod.coords[0][2][1]).toBeGreaterThan(-3.5);
		expect(mod.coords[0][0]).toEqual([-6, -4]);
		await h.settle(300);
		expect(await selects(h)).toEqual(['pt', 'pg', 'ln']);
		// a "+" of a line that is not selected yet (its handles were not on show) inserts nothing: the press moves the line whole
		await f.tap(-8, 4);
		await f.drag(-3, -4, 0, 30);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['ln']);
		expect(mv.coords[0]).toHaveLength(3);
		expect(mv.coords[0][0][1]).toBeLessThan(-4.5);
		expect((await h.events('modify')).length).toBe(1);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test('touch: a press-drag on a feature that is not editable, or on the empty map, pans', async ({ h }) => {
		await mount(h, { geojson: undefined, layers: [{ id: 'a', editable: false, geojson: fc(pt('a1', -8, 4)) }, { id: 'b', geojson: fc(pt('b1', 4, 4)) }] }, { editSelected: false });
		const f = await finger(h);
		let c = await center(h);
		await f.drag(-8, 4, 60, 0);
		expect((await center(h))[0]).toBeLessThan(c[0] - 0.5);
		c = await center(h);
		await f.drag(4, 4, 60, 0); // a layer that is not editable at all
		expect((await center(h))[0]).toBeLessThan(c[0] - 0.5);
		c = await center(h);
		await f.drag(-2, -6, 0, -60); // empty map
		expect((await center(h))[1]).toBeLessThan(c[1] - 0.5);
		expect(await h.events('move')).toEqual([]);
		expect(await selects(h)).toEqual([]);
		// a tap still selects them, on singleclick
		await f.tap(4, 4);
		expect(await selects(h)).toEqual(['b1']);
		// editSelected: an empty-map press still pans, and a tap there clears
		await mount(h);
		c = await center(h);
		await f.drag(-2, -8, 0, -60);
		expect((await center(h))[1]).toBeLessThan(c[1] - 0.5);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test('touch: a tap with no drag selects (once); the auto-pan waits for the release, then comes', async ({ h }) => {
		await mount(h, { geojson: undefined, featurePopup: undefined, layers: [{ id: 'a', editable: true, geojson: fc(pt('a1', 0, 7.6, 'Top')) }] }, { editSelected: false });
		const f = await finger(h);
		const c0 = await center(h);
		await f.down(0, 7.6);
		await h.settle(150);
		expect(await h.val('selected')).toBe('a1'); // selected on the press
		await h.settle(400);
		expect(await center(h)).toEqual(c0); // the finger is still down: no pan
		await f.up();
		await expect.poll(async () => (await center(h))[1]).toBeGreaterThan(c0[1] + 0.2);
		await h.settle(300);
		expect(await selects(h)).toEqual(['a1']);
		expect(await h.events('move')).toEqual([]);
		// a tap on the empty map clears; a tap on the feature selects it again, once more
		const c1 = await center(h);
		await f.tap(c1[0] - 6, c1[1] - 3);
		expect(await selects(h)).toEqual(['a1', null]);
		await f.tap(0, 7.6);
		expect(await selects(h)).toEqual(['a1', null, 'a1']);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test("touch: an already-selected line's handles still drag, and a tap on a vertex still removes it", async ({ h }) => {
		await mount(h);
		const f = await finger(h);
		await f.tap(-3, -4); // on the line's body, between handles
		expect(await selects(h)).toEqual(['ln']);
		await f.drag(0, -4, 0, -30);
		const mod = await lastArg(h, 'modify');
		expect(mod.previous).toEqual([{ type: 'LineString', coordinates: LINE }]);
		expect(mod.coords[0][1][1]).toBeGreaterThan(-3.5);
		await f.tap(6, -4);
		const del = await lastArg(h, 'modify');
		expect(del.coords[0]).toHaveLength(2);
		expect(await selects(h)).toEqual(['ln']);
		await f.dispose();
		expect(h.errors).toEqual([]);
	});

	test('mouse: press-and-drag on an unselected editable feature moves it at once; a plain click selects once', async ({ h }) => {
		await mount(h);
		const c0 = await center(h);
		const p = await pixelOf(h, -8, 4);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x + 50, p.y, { steps: 6 });
		await h.page.mouse.up();
		await h.settle(400);
		const mv = await lastArg(h, 'move');
		expect(mv.ids).toEqual(['pt']);
		expect(mv.previous).toEqual([{ type: 'Point', coordinates: [-8, 4] }]);
		expect(await center(h)).toEqual(c0);
		expect(await selects(h)).toEqual(['pt']);
		const q = await pixelOf(h, 4, 2);
		await h.page.mouse.click(q.x, q.y);
		await h.settle(450);
		expect(await selects(h)).toEqual(['pt', 'pg']);
		// a secondary-button press selects nothing at once
		const r = await pixelOf(h, 0, -4);
		await h.page.mouse.move(r.x, r.y);
		await h.page.mouse.down({ button: 'right' });
		await h.page.mouse.up({ button: 'right' });
		await h.settle(400);
		expect(await h.val('selected')).toBe('pg');
		// Escape still clears
		await h.stage.locator('.trm').first().focus();
		await h.page.keyboard.press('Escape');
		await h.settle(100);
		expect(await h.val('selected')).toBeUndefined();
		expect(h.errors).toEqual([]);
	});

	test('double-click zoom still works on the empty map and on an unselected editable feature (selected once)', async ({ h }) => {
		await mount(h);
		const z0 = await zoomOf(h);
		const e = await pixelOf(h, -3, 6);
		await h.page.mouse.dblclick(e.x, e.y);
		await h.settle(600);
		const z1 = await zoomOf(h);
		expect(z1).toBeGreaterThan(z0 + 0.5);
		expect(await selects(h)).toEqual([]);
		const p = await pixelOf(h, 4, 2);
		await h.page.mouse.dblclick(p.x, p.y);
		await h.settle(600);
		expect(await zoomOf(h)).toBeGreaterThan(z1 + 0.5);
		expect(await selects(h)).toEqual(['pg']);
		expect(await h.events('move')).toEqual([]);
		expect(h.errors).toEqual([]);
	});

	test('drawMode: a press on an editable feature selects nothing at once', async ({ h }) => {
		await mount(h, { drawMode: 'modify' });
		const p = await pixelOf(h, -8, 4);
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.settle(50);
		expect(await h.val('selected')).toBeFalsy();
		await h.page.mouse.up();
		await h.settle(400);
		expect(h.errors).toEqual([]);
	});
});

/**
 * A fresh page (the shared one has loaded the interactions already), with OpenLayers' Translate module held back until `release()`: a press
 * before the interactions load. Its coverage is written like the shared page's (as in map-306).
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
	await page.route(/ol_interaction_Translate__js\.js|\/ol\/interaction\/Translate\.js/, async (route) => { await gate; await route.continue(); });
	await page.goto('/__harness');
	await page.locator('#stage[data-ready="true"]').waitFor();
	const h = new Harness({ page, errors, warnings: [] });
	const close = async () => {
		if (cover) {
			const mcr = coverageReport(`map-335-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`);
			await mcr.add((await page.coverage.stopJSCoverage()).filter((e) => /\/(src|packages\/[^/]+\/src)\/lib\//.test(e.url) && !/node_modules|\/@vite\//.test(e.url)));
			await mcr.generate();
		}
		await ctx.close();
	};
	return { h, release, close };
}

test.describe('#335 before the interactions load', () => {
	test('a press selects on singleclick, as before; once loaded, a press-drag moves the feature at once', async ({ browser }) => {
		const { h, release, close } = await coldPage(browser);
		try {
			await mount(h);
			const p = await pixelOf(h, -8, 4);
			await h.page.mouse.click(p.x, p.y);
			await h.settle(450);
			expect(await h.val('selected')).toBe('pt'); // on singleclick: the editing waits for the classes
			expect(await selects(h)).toEqual(['pt']);
			await h.page.evaluate(() => (window as any).__api.select(null, 'pg')); // a newer selection while they load: only it is edited
			release();
			await h.page.waitForFunction(() => (window as any).__api.map.getInteractions().getArray().some((i: any) => typeof i.getHitTolerance === 'function'));
			await h.settle(200);
			const n = await h.page.evaluate(() => (window as any).__api.map.getInteractions().getArray().filter((i: any) => typeof i.getHitTolerance === 'function').length);
			expect(n).toBe(1);
			await h.page.mouse.move(p.x, p.y);
			await h.page.mouse.down();
			await h.page.mouse.move(p.x + 40, p.y, { steps: 6 });
			await h.page.mouse.up();
			await h.settle(400);
			expect((await lastArg(h, 'move')).ids).toEqual(['pt']);
			expect(await selects(h)).toEqual(['pt', 'pt']);
			expect(h.errors).toEqual([]);
		} finally { await close(); }
	});
});
