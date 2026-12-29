import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

/** #430: `scaleUnits` picks the units of the Map's scale line (`'metric'` by default, `'imperial'`, `'us'`, `'nautical'`), live; `false` hides it. */
const mount = async (h: Harness, props: Record<string, unknown> = {}, bind: string[] = []) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [0, 40], zoom: 8, ...props }, fns: READY, bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(250);
};
const line = (h: Harness) => h.stage.locator('.trm .ol-scale-line');
/** The scale line's text ("20 km", "10 mi", "5 NM"), once OpenLayers has drawn it. */
const text = (h: Harness) => h.stage.locator('.trm .ol-scale-line-inner').innerText();
/** Which OpenLayers controls the map holds, in order, by their element's class. */
const controls = (h: Harness) =>
	h.page.evaluate(() => (window as any).__api.map.getControls().getArray().map((c: any) => c.element.className as string));
const units = (h: Harness) =>
	h.page.evaluate(() => (window as any).__api.map.getControls().getArray().find((c: any) => c.element.classList.contains('ol-scale-line'))?.getUnits());

test.describe('#430 scaleUnits', () => {
	test('the default is unchanged: a metric scale line after the attribution, with the themed styles', async ({ h }) => {
		await mount(h);
		await expect(line(h)).toHaveCount(1);
		await expect.poll(() => text(h)).toMatch(/^\d+ (km|m)$/);
		expect(await units(h)).toBe('metric');
		const ctls = await controls(h);
		expect(ctls).toHaveLength(2);
		expect(ctls[0]).toContain('ol-attribution');
		expect(ctls[1]).toContain('ol-scale-line');
		const s = await line(h).evaluate((e) => { const c = getComputedStyle(e); return { right: c.right, radius: c.borderTopLeftRadius, padding: c.paddingLeft }; });
		expect(s).toEqual({ right: '8px', radius: expect.stringMatching(/px$/), padding: '8px' });
		expect(h.errors).toEqual([]);
	});

	test("'imperial' shows feet or miles, 'nautical' nautical miles, 'us' feet or miles", async ({ h }) => {
		await mount(h, { scaleUnits: 'imperial' });
		await expect.poll(() => text(h)).toMatch(/^\d+ (ft|mi)$/);
		expect(await units(h)).toBe('imperial');
		await mount(h, { scaleUnits: 'nautical' });
		await expect.poll(() => text(h)).toMatch(/^[\d.]+ NM$/);
		await mount(h, { scaleUnits: 'us' });
		await expect.poll(() => text(h)).toMatch(/^\d+ (ft|mi)$/);
		expect(await units(h)).toBe('us');
		expect(h.errors).toEqual([]);
	});

	test('a change applies live, on the same control', async ({ h }) => {
		await mount(h, { scaleUnits: 'metric' }, ['scaleUnits']);
		await expect.poll(() => text(h)).toMatch(/ (km|m)$/);
		const tag = () => line(h).evaluate((e) => ((e as any).__tag ??= Math.random()));
		const first = await tag();
		await h.set('scaleUnits', 'imperial');
		await expect.poll(() => text(h)).toMatch(/^\d+ (ft|mi)$/);
		await h.set('scaleUnits', 'nautical');
		await expect.poll(() => text(h)).toMatch(/ NM$/);
		expect(await tag()).toBe(first);
		expect(await controls(h)).toHaveLength(2);
		expect(h.errors).toEqual([]);
	});

	test('false hides it; units bring the same control back after the attribution, styled as before', async ({ h }) => {
		await mount(h, { scaleUnits: 'imperial' }, ['scaleUnits']);
		await expect(line(h)).toHaveCount(1);
		const before = await line(h).evaluate((e) => { (e as any).__tag = 'mine'; const c = getComputedStyle(e); return { right: c.right, bottom: c.bottom, bg: c.backgroundColor }; });
		await h.set('scaleUnits', false);
		await expect(line(h)).toHaveCount(0);
		expect(await controls(h)).toEqual([expect.stringContaining('ol-attribution')]);
		await h.set('scaleUnits', 'metric');
		await expect(line(h)).toHaveCount(1);
		await expect.poll(() => text(h)).toMatch(/^\d+ (km|m)$/);
		const ctls = await controls(h);
		expect(ctls).toHaveLength(2);
		expect(ctls[1]).toContain('ol-scale-line');
		const after = await line(h).evaluate((e) => { const c = getComputedStyle(e); return { tag: (e as any).__tag, right: c.right, bottom: c.bottom, bg: c.backgroundColor }; });
		expect(after).toEqual({ tag: 'mine', ...before });
		expect(h.errors).toEqual([]);
	});

	test('false on mount: no scale line until units are set', async ({ h }) => {
		await mount(h, { scaleUnits: false }, ['scaleUnits']);
		await expect(line(h)).toHaveCount(0);
		expect(await controls(h)).toHaveLength(1);
		// setting false again changes nothing
		await h.set('scaleUnits', false);
		await h.settle(100);
		await expect(line(h)).toHaveCount(0);
		await h.set('scaleUnits', 'us');
		await expect.poll(() => text(h)).toMatch(/^\d+ (ft|mi)$/);
		expect(h.errors).toEqual([]);
	});
});

test.describe('#430 review follow-ups', () => {
	/** The classes of the controls' elements in the map's control container (overlays left out), in DOM order. */
	const dom = (h: Harness) =>
		h.page.evaluate(() => [...document.querySelector('#stage .trm .ol-overlaycontainer-stopevent')!.children].filter((e) => !e.classList.contains('ol-overlay-container')).map((e) => e.className as string));

	test('units after false put the scale line back right after the attribution in the DOM too, before a control the app added', async ({ h }) => {
		await mount(h, { scaleUnits: 'metric' }, ['scaleUnits']);
		await h.page.evaluate(() => {
			const m = (window as any).__api.map, attr = m.getControls().item(0);
			const Control = Object.getPrototypeOf(attr.constructor); // Attribution extends ol/control/Control
			const el = document.createElement('div');
			el.className = 'app-ctl ol-unselectable ol-control';
			m.addControl(new Control({ element: el }));
		});
		const order = (a: string[]) => a.map((c) => (c.includes('ol-attribution') ? 'attribution' : c.includes('ol-scale-line') ? 'scale' : c.includes('app-ctl') ? 'app' : c));
		expect(order(await dom(h))).toEqual(['attribution', 'scale', 'app']);
		expect(order(await controls(h))).toEqual(['attribution', 'scale', 'app']);
		await h.set('scaleUnits', false);
		await expect(line(h)).toHaveCount(0);
		expect(order(await dom(h))).toEqual(['attribution', 'app']);
		expect(order(await controls(h))).toEqual(['attribution', 'app']);
		await h.set('scaleUnits', 'nautical');
		await expect.poll(() => text(h)).toMatch(/ NM$/);
		expect(order(await dom(h))).toEqual(['attribution', 'scale', 'app']);
		expect(order(await controls(h))).toEqual(['attribution', 'scale', 'app']);
		expect(h.errors).toEqual([]);
	});
});
