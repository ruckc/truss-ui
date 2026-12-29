import { test, expect, withFreshPage, originOf, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #432 (from knoxmap): the press that finishes a draw (a click placing a point, the click that closes a polygon or ends a line on its last
 * vertex, the double-click that ends a line) is never taken as a selection click afterwards, even when `ondrawend` sets `drawMode` to null:
 * an `api.select` of the new feature made in a microtask sticks. `selectDrawn` selects the drawn feature itself.
 */

/** onready: keeps the api and adds the app's editable layer "gc" (`trussInteractive` unless `interactive` is false). */
const READY = (interactive: boolean) => `(ev) => (api) => {
	window.__api = api;
	window.__n = 0;
	const m = api.map, own = m.getAllLayers().find((l) => l.getZIndex() === 20);
	const V = own.constructor, S = own.getSource().constructor;
	m.addLayer(new V({ source: new S(), properties: { id: 'gc', trussInteractive: ${interactive}, trussEditable: true } }));
}`;
/** knoxmap's ondrawend: one feature per tool press (drawMode back to null), an id for the new feature, and its selection in a microtask. */
const KNOX = `(ev) => (e) => {
	ev('drawend', e.layer);
	window.__h.set('drawMode', null);
	const id = 'new' + ++window.__n;
	e.olFeature.setId(id);
	queueMicrotask(() => window.__api.select('gc', id));
}`;
const ONSELECT = "(ev) => (s) => ev('select', s ? { id: s.id, layer: s.layer, type: s.geometryType } : null)";

const mount = async (h: Harness, o: { drawMode: string; interactive?: boolean; ondrawend?: string; props?: Record<string, unknown> }) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, {
		props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, drawMode: o.drawMode, editLayer: 'gc', ...o.props },
		fns: { onready: READY(o.interactive ?? true), onselect: ONSELECT, ondrawend: o.ondrawend ?? KNOX },
		bind: ['drawMode']
	});
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(500); // the draw interactions load
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
/** A click, then a pause past OpenLayers' 250ms single-click delay. */
const clickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.page.mouse.click(p.x, p.y); await h.settle(450); };
const dblclickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.page.mouse.dblclick(p.x, p.y); await h.settle(450); };
const selection = (h: Harness) => h.val('selected');
const features = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getAllLayers().find((l: any) => l.get('id') === 'gc').getSource().getFeatures().length);

test.describe('#432 the press that finishes a draw is not a selection click', () => {
	for (const interactive of [false, true]) {
		test(`Point (knoxmap's flow, ${interactive ? '' : 'non-'}interactive layer): drawMode goes null in ondrawend and the microtask's api.select sticks`, async ({ h }) => {
			await mount(h, { drawMode: 'Point', interactive });
			await clickAt(h, 4, 2);
			await h.settle(300); // well past the singleclick
			expect((await h.events('drawend')).map((e) => e.args[0])).toEqual(['gc']);
			expect(await h.val('drawMode')).toBe(null);
			expect(await selection(h)).toBe('new1');
			expect(await h.events('select')).toEqual([]); // neither select(null) nor a second report of the point
			await expect(h.stage.locator('.trm')).not.toHaveClass(/drawing/);
			// the next click is a selection click again
			await clickAt(h, -8, -4);
			expect((await h.events('select')).map((e) => e.args[0])).toEqual([null]);
			expect(await selection(h)).toBe(undefined);
			expect(h.errors).toEqual([]);
		});
	}

	test('Polygon closed by a click on its first vertex, and LineString ended on its last vertex: the selection sticks', async ({ h }) => {
		await mount(h, { drawMode: 'Polygon', interactive: false });
		await clickAt(h, -4, -4);
		await clickAt(h, 4, -4);
		await clickAt(h, 4, 4);
		await clickAt(h, -4, -4); // closes the ring
		await h.settle(300);
		expect(await h.events('drawend')).toHaveLength(1);
		expect(await selection(h)).toBe('new1');
		expect(await h.events('select')).toEqual([]);

		await mount(h, { drawMode: 'LineString', interactive: false });
		await clickAt(h, -6, 0);
		await clickAt(h, 6, 0);
		await clickAt(h, 6, 0); // a second click on the last vertex ends the line
		await h.settle(300);
		expect(await h.events('drawend')).toHaveLength(1);
		expect(await selection(h)).toBe('new1');
		expect(await h.events('select')).toEqual([]);
		expect(h.errors).toEqual([]);
	});

	test('LineString and Polygon ended by a double-click: the selection sticks, and the map does not zoom', async ({ h }) => {
		for (const drawMode of ['LineString', 'Polygon']) {
			await mount(h, { drawMode, interactive: false });
			await clickAt(h, -6, -3);
			await clickAt(h, 6, -3);
			await dblclickAt(h, 0, 5);
			await h.settle(300);
			expect(await h.events('drawend')).toHaveLength(1);
			expect(await selection(h)).toBe('new1');
			expect(await h.events('select')).toEqual([]);
			expect(await h.page.evaluate(() => (window as any).__api.getView().zoom)).toBe(5);
		}
		expect(h.errors).toEqual([]);
	});

	test('a draw finished from the keyboard leaves the next real click a selection click', async ({ h }) => {
		await mount(h, { drawMode: 'Point', interactive: false });
		await h.stage.locator('.trm .map').focus();
		await h.page.keyboard.press('Enter'); // places a point at the centre: no click follows it
		await h.settle(100);
		expect(await selection(h)).toBe('new1');
		await clickAt(h, 8, 4); // an empty spot
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([null]);
		expect(await selection(h)).toBe(undefined);
		expect(h.errors).toEqual([]);
	});

	test('a draw that stays on (drawMode unchanged) keeps drawing on the next clicks', async ({ h }) => {
		await mount(h, { drawMode: 'Point', interactive: false, ondrawend: "(ev) => (e) => { e.olFeature.setId('p' + ++window.__n); ev('drawend', e.layer); }" });
		await clickAt(h, 1, 1);
		await clickAt(h, 3, 3);
		expect(await h.events('drawend')).toHaveLength(2);
		expect(await h.events('select')).toEqual([]);
		expect(await features(h)).toBe(2);
		expect(h.errors).toEqual([]);
	});
});

/** ondrawend for selectDrawn: an id for the new feature, and drawMode back to null when `off` (the selection must survive the finishing click). */
const NAME = (off: boolean) => `(ev) => (e) => { ev('drawend', e.layer); e.olFeature.setId('d' + ++window.__n); ${off ? "window.__h.set('drawMode', null);" : ''} }`;

test.describe('#432 selectDrawn', () => {
	test('a finished Point is selected and reported through onselect, drawMode on or off', async ({ h }) => {
		for (const off of [true, false]) {
			await mount(h, { drawMode: 'Point', ondrawend: NAME(off), props: { selectDrawn: true } });
			await clickAt(h, 4, 2);
			await h.settle(300);
			expect((await h.events('select')).map((e) => e.args[0])).toEqual([{ id: 'd1', layer: 'gc', type: 'Point' }]);
			expect(await selection(h)).toBe('d1');
			await expect(h.stage.locator('.card[role="dialog"]')).toBeVisible(); // its popup, as a click would open
		}
		expect(h.errors).toEqual([]);
	});

	test('a finished Polygon is selected; a LineString ended by a double-click too', async ({ h }) => {
		await mount(h, { drawMode: 'Polygon', ondrawend: NAME(true), props: { selectDrawn: true } });
		for (const [lon, lat] of [[-4, -4], [4, -4], [4, 4], [-4, -4]]) await clickAt(h, lon, lat);
		await h.settle(300);
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([{ id: 'd1', layer: 'gc', type: 'Polygon' }]);
		expect(await selection(h)).toBe('d1');

		await mount(h, { drawMode: 'LineString', ondrawend: NAME(true), props: { selectDrawn: true } });
		await clickAt(h, -6, 0);
		await dblclickAt(h, 6, 0);
		await h.settle(300);
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([{ id: 'd1', layer: 'gc', type: 'LineString' }]);
		expect(h.errors).toEqual([]);
	});

	test('nothing is selected for a feature without an id, one the app dropped, a layer the app removed, or a draw without editLayer', async ({ h }) => {
		const cases = [
			"(ev) => (e) => ev('drawend', e.layer)",
			"(ev) => (e) => { e.olFeature.setId('x'); ev('drawend', e.layer); queueMicrotask(() => window.__api.map.getAllLayers().find((l) => l.get('id') === 'gc').getSource().removeFeature(e.olFeature)); }",
			"(ev) => (e) => { e.olFeature.setId('x'); ev('drawend', e.layer); queueMicrotask(() => { const m = window.__api.map; m.removeLayer(m.getAllLayers().find((l) => l.get('id') === 'gc')); }); }"
		];
		for (const ondrawend of cases) {
			await mount(h, { drawMode: 'Point', ondrawend, props: { selectDrawn: true } });
			await clickAt(h, 4, 2);
			expect(await h.events('drawend')).toHaveLength(1);
			expect(await h.events('select')).toEqual([]);
			expect(await selection(h)).toBe(undefined);
		}
		await mount(h, { drawMode: 'Point', ondrawend: "(ev) => (e) => ev('drawend', e.layer ?? 'own')", props: { selectDrawn: true, editLayer: undefined } });
		await clickAt(h, 4, 2);
		expect((await h.events('drawend')).map((e) => e.args[0])).toEqual(['own']);
		expect(await h.events('select')).toEqual([]);
		expect(h.errors).toEqual([]);
	});
});

test.describe('#432 review follow-ups', () => {
	test("a touch tap finishing a Point draw (knoxmap's flow): the selection sticks, as with a mouse click", async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (t) => {
			await mount(t, { drawMode: 'Point', interactive: true });
			const p = await pixelOf(t, 4, 2);
			await t.page.touchscreen.tap(p.x, p.y);
			await t.settle(750); // well past the singleclick
			expect((await t.events('drawend')).map((e) => e.args[0])).toEqual(['gc']);
			expect(await t.val('drawMode')).toBe(null);
			expect(await selection(t)).toBe('new1');
			expect(await t.events('select')).toEqual([]);
			// the next tap is a selection tap again
			const q = await pixelOf(t, -8, -4);
			await t.page.touchscreen.tap(q.x, q.y);
			await t.settle(450);
			expect((await t.events('select')).map((e) => e.args[0])).toEqual([null]);
			expect(await selection(t)).toBe(undefined);
		}, { hasTouch: true });
	});

	test("selectDrawn with the app's own api.select in a microtask (knoxmap's flow): selected once, onselect not called a second time", async ({ h }) => {
		await mount(h, { drawMode: 'Point', props: { selectDrawn: true } });
		await clickAt(h, 4, 2);
		await h.settle(300);
		expect(await h.events('drawend')).toHaveLength(1);
		expect(await selection(h)).toBe('new1');
		// the app's select came first and reports nothing; selectDrawn saw the feature already selected and did not select or report it again
		expect(await h.events('select')).toEqual([]);
		expect(h.errors).toEqual([]);
	});

	test('selectDrawn when ondrawend unmounts the Map: nothing is selected or reported after it is gone', async ({ h }) => {
		await mount(h, {
			drawMode: 'Point',
			props: { selectDrawn: true },
			ondrawend: "(ev) => (e) => { e.olFeature.setId('gone'); window.__gone = true; window.__h.clear(); }"
		});
		await h.page.evaluate(() => { delete (window as any).__gone; });
		await clickAt(h, 4, 2);
		await h.settle(300);
		expect(await h.page.evaluate(() => (window as any).__gone)).toBe(true);
		await expect(h.stage.locator('.trm')).toHaveCount(0);
		expect(await h.events('select')).toEqual([]);
		expect(h.errors).toEqual([]);
	});
});
