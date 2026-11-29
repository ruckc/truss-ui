import { test, expect, type Harness } from './fixtures';
import { mountMap, styleOf, MAP, READY } from './map-helpers';

/** Per-feature GeoJSON styles, popups and selection in the truss-ol Map. */
const fc = (features: object[]) => ({ type: 'FeatureCollection', features });
const poly = (id: string | undefined, props: object, lon = 10, lat = 10, d = 4) => ({
	type: 'Feature', ...(id ? { id } : {}), properties: props,
	geometry: { type: 'Polygon', coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] }
});
const pt = (id: string | undefined, props: object, lon: number, lat: number) => ({ type: 'Feature', ...(id ? { id } : {}), properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
const FNS = { ...READY, onselect: "(ev) => (s) => ev('select', s)" };
const mountSel = async (h: Harness, props: Record<string, unknown>) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [10, 10], zoom: 5, ...props }, fns: FNS });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(250);
};
/** Page position of a lon/lat. */
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
// the pause before keeps a click that follows another quickly from being read as a double click (which zooms)
const clickAt = async (h: Harness, p: { x: number; y: number }) => { await h.settle(350); await h.page.mouse.click(p.x, p.y); await h.settle(450); };

test.describe('popup content helpers', () => {
	test('featureTitle prefers name, title, label, id', async ({ h }) => {
		expect(await h.lib('mapUtil.featureTitle', { name: 'N', title: 'T' })).toBe('N');
		expect(await h.lib('mapUtil.featureTitle', { name: '', title: 'T' })).toBe('T');
		expect(await h.lib('mapUtil.featureTitle', { label: 'L', id: 4 })).toBe('L');
		expect(await h.lib('mapUtil.featureTitle', { id: 4 })).toBe('4');
		expect(await h.lib('mapUtil.featureTitle', { name: null })).toBe('Feature');
	});
	test('popupEntries drops styling keys and empties, stringifies objects, and caps the count', async ({ h }) => {
		expect(await h.lib('mapUtil.popupEntries', { name: 'A', kind: 'x', fill: '#f00', style: {}, _cluster: {}, geometry: 1, e: '', n: null, u: undefined, pop: 12, obj: { a: 1 }, ok: true })).toEqual([['name', 'A'], ['pop', '12'], ['obj', '{"a":1}'], ['ok', 'true']]);
		const many = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, i]));
		expect((await h.lib('mapUtil.popupEntries', many)).length).toBe(8);
		expect((await h.lib('mapUtil.popupEntries', many, 3)).length).toBe(3);
	});
});

test.describe('per-feature GeoJSON styles', () => {
	const data = fc([
		poly('plain', {}, 0, 0),
		poly('own', { style: { fill: '#ff0000', stroke: '#00ff00', strokeWidth: 6, opacity: 0.6, label: 'Own' } }, 20, 0),
		poly('simple', { fill: '#0000ff', stroke: '#111111', 'stroke-width': 4, 'fill-opacity': 0.3, title: 'Simple' }, 40, 0),
		pt('dot', { style: { radius: 11, fill: '#ff00ff', stroke: '#000000', strokeWidth: 3, label: 'Dot' } }, 10, 20),
		pt('simpledot', { 'marker-size': 9, fill: '#00ffff' }, 12, 20)
	]);

	test('a style object and simplestyle keys in the properties set fill, stroke, width, opacity, radius and label', async ({ h }) => {
		await mountMap(h, { geojson: data });
		const plain = await styleOf(h, 'plain');
		expect(plain!.stroke).not.toBe('#00ff00');
		expect(await styleOf(h, 'own')).toMatchObject({ fill: 'rgba(255,0,0,0.6)', stroke: '#00ff00' });
		expect(await styleOf(h, 'simple')).toMatchObject({ fill: 'rgba(0,0,255,0.3)', stroke: '#111111' });
		const widths = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getSource()?.getFeatureById?.('own'));
			const w = (id: string) => { const f = l.getSource().getFeatureById(id); const s = l.getStyleFunction()(f, 1); return [s.getStroke().getWidth(), s.getText()?.getText()]; };
			return { plain: w('plain'), own: w('own'), simple: w('simple') };
		});
		expect(widths).toEqual({ plain: [2.5, undefined], own: [6, 'Own'], simple: [4, 'Simple'] });
		const dot = await styleOf(h, 'dot');
		expect(dot).toMatchObject({ radius: 11, fill: '#ff00ff', stroke: '#000000' });
		expect(await styleOf(h, 'simpledot')).toMatchObject({ radius: 9, fill: '#00ffff' });
		const dotText = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getSource()?.getFeatureById?.('dot'));
			const s = l.getStyleFunction()(l.getSource().getFeatureById('dot'), 1);
			return [s.getText().getText(), s.getImage().getStroke().getWidth()];
		});
		expect(dotText).toEqual(['Dot', 3]);
	});

	test('a featureStyle function wins over the feature properties and the data-driven style', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.page.evaluate(([combo, data, fns]) => (window as any).__h.mount('Map', combo, {
			props: {
				height: 400, center: [10, 10], zoom: 5, geojson: data, style: { color: '#123456', size: 3 },
				featureStyle: (p: any, f: any) => (f.id === 'own' ? { fill: '#abcdef', strokeWidth: 9 } : f.type === 'Point' && f.id === 'dot' ? { radius: 20 } : undefined)
			}, fns
		}), [MAP, data, READY] as const);
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(250);
		const own = await styleOf(h, 'own');
		expect(own!.fill).toBe('rgba(171,205,239,0.6)'); // function fill, the feature's own opacity
		expect(own!.stroke).toBe('#00ff00'); // the feature's own stroke survives
		expect((await styleOf(h, 'dot'))!.radius).toBe(20);
		expect((await styleOf(h, 'dot'))!.fill).toBe('#ff00ff'); // the feature's own fill beats the data-driven colour
		expect((await styleOf(h, 'simpledot'))!.radius).toBe(9);
		const plain = await styleOf(h, 'plain');
		expect(plain!.stroke).toBe('#123456'); // untouched features still take the data-driven style
	});
});

test.describe('GeoJSON popups and selection', () => {
	const data = fc([
		poly('zone', { name: 'Zone A', pop: 1200, kind: 'warning', owner: { id: 7 }, style: { fill: '#f00' } }, 10, 10, 3),
		poly(undefined, { id: 'byprop', name: 'Prop id' }, 40, 10, 3),
		poly(undefined, { name: 'Anon' }, 70, 10, 3),
		pt('p1', { name: 'Point one', mag: 5 }, 10, 16)
	]);

	test('clicking a shape selects it, opens a popup listing its properties at the click, and reports it', async ({ h }) => {
		await mountSel(h, { geojson: data });
		const p = await pixelOf(h, 11, 11);
		await clickAt(h, p);
		expect(await h.val('selected')).toBe('zone');
		const card = h.stage.locator('.popup .card');
		await expect(card).toBeVisible();
		await expect(card).toHaveAttribute('aria-label', 'Zone A');
		await expect(card.locator('.t')).toHaveText('Zone A');
		await expect(card.locator('.kv dt')).toHaveText(['name', 'pop', 'owner']);
		await expect(card.locator('.kv dd')).toHaveText(['Zone A', '1200', '{"id":7}']);
		// anchored where the pointer landed, not at the shape's centre
		const box = (await card.boundingBox())!;
		expect(Math.abs(box.x + box.width / 2 - p.x)).toBeLessThan(12);
		const last = (await h.events('select')).at(-1)!.args[0] as any;
		expect(last).toMatchObject({ type: 'feature', id: 'zone', properties: { name: 'Zone A', pop: 1200 } });
		expect(await h.audit()).toEqual([]);
		// the close button clears it and tells the app
		await h.stage.getByRole('button', { name: 'Close' }).click();
		expect(await h.val('selected')).toBeUndefined();
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		await expect(card).toHaveCount(0);
		// clicking empty space clears too
		await clickAt(h, p);
		await expect(card).toBeVisible();
		const box2 = (await h.stage.locator('.trm .map').boundingBox())!;
		await clickAt(h, { x: box2.x + box2.width - 30, y: box2.y + box2.height - 60 });
		expect(await h.val('selected')).toBeUndefined();
		await expect(card).toHaveCount(0);
	});

	test('features without an id are selectable by properties.id or a generated geo:<n>', async ({ h }) => {
		await mountSel(h, { geojson: data, zoom: 3, center: [40, 15] });
		await clickAt(h, await pixelOf(h, 40, 10));
		expect(await h.val('selected')).toBe('byprop');
		await clickAt(h, await pixelOf(h, 70, 10));
		expect(await h.val('selected')).toBe('geo:2');
		await expect(h.stage.locator('.popup .t')).toHaveText('Anon');
	});

	test('a point feature opens its popup above it; the selected one is drawn heavier', async ({ h }) => {
		await mountSel(h, { geojson: data });
		const before = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getSource()?.getFeatureById?.('p1'));
			const s = l.getStyleFunction()(l.getSource().getFeatureById('p1'), 1);
			return { arr: Array.isArray(s), r: (Array.isArray(s) ? s[1] : s).getImage().getRadius() };
		});
		expect(before).toEqual({ arr: false, r: 5 });
		await clickAt(h, await pixelOf(h, 10, 16));
		expect(await h.val('selected')).toBe('p1');
		await expect(h.stage.locator('.popup .t')).toHaveText('Point one');
		const after = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getSource()?.getFeatureById?.('p1'));
			const s = l.getStyleFunction()(l.getSource().getFeatureById('p1'), 1);
			return { arr: Array.isArray(s), halo: s[0].getImage().getRadius(), r: s[1].getImage().getRadius() };
		});
		expect(after).toEqual({ arr: true, halo: 13, r: 7 });
		// a selected polygon has a heavier outline and a stronger fill
		await clickAt(h, await pixelOf(h, 10, 10));
		const poly = await h.page.evaluate(() => {
			const api = (window as any).__api;
			const l = api.map.getAllLayers().find((l: any) => l.getSource()?.getFeatureById?.('zone'));
			const s = l.getStyleFunction()(l.getSource().getFeatureById('zone'), 1);
			return s.getStroke().getWidth();
		});
		expect(poly).toBe(4);
	});

	test('bind:selected selects from outside, including features and points; unknown ids select nothing', async ({ h }) => {
		await mountSel(h, { geojson: data, points: [{ lon: 20, lat: 20, id: 'q1', name: 'Quake' }], pointsMode: 'points', center: [15, 20] });
		await h.set('selected', 'zone');
		await expect(h.stage.locator('.popup .t')).toHaveText('Zone A');
		await h.set('selected', 'q1');
		await expect(h.stage.locator('.popup .t')).toHaveText('Quake');
		await h.set('selected', 'p1');
		await expect(h.stage.locator('.popup .t')).toHaveText('Point one');
		await h.set('selected', 'nope');
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		await h.set('selected', undefined);
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		// a point from the point set is selectable by click, too (once the popups' auto-pan, #305, has come to rest)
		await h.settle(400);
		await clickAt(h, await pixelOf(h, 20, 20));
		expect(await h.val('selected')).toBe('q1');
		expect(((await h.events('select')).at(-1)!.args[0] as any).properties).toMatchObject({ name: 'Quake', lon: 20 });
	});

	test('a custom featurePopup replaces the property list', async ({ h }) => {
		await h.mount('Map', { ...MAP, geojson: true, popup: true, selected: null }, { props: { height: 320, selected: 'geo:1' } });
		await h.settle(500);
		await expect(h.stage.getByTestId('feature-popup-body')).toHaveText('geo:1');
		await expect(h.stage.locator('.popup .kv')).toHaveCount(0);
	});

	test('keyboard: Enter walks the visible features, Shift+Enter walks back, Escape clears, and the choice is announced', async ({ h }) => {
		await mountSel(h, {
			markers: [{ id: 'm1', lon: 10, lat: 11, label: 'Marker One' }],
			geojson: fc([pt('k1', { name: 'Key one' }, 11, 10), pt('k2', { name: 'Key two' }, 9, 10), pt('far', { name: 'Far away' }, 150, -60)]),
			zoom: 6
		});
		const map = h.stage.locator('.trm .map');
		await map.focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('m1');
		await expect(h.stage.locator('.popup .t')).toHaveText('Marker One');
		await expect(h.stage.locator('.sr')).toHaveText('Marker One');
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('k1');
		await expect(h.stage.locator('.popup .t')).toHaveText('Key one');
		await expect(h.stage.locator('.sr')).toHaveText('Key one');
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('k2');
		await h.page.keyboard.press('Enter'); // the feature out of view is skipped: wraps to the marker
		expect(await h.val('selected')).toBe('m1');
		await h.page.keyboard.press('Shift+Enter');
		expect(await h.val('selected')).toBe('k2');
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toBeUndefined();
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		await h.page.keyboard.press('Escape'); // nothing selected: no extra event
		const n = (await h.events('select')).length;
		await h.page.keyboard.press('Shift+Enter'); // from nothing, backwards starts at the end
		expect(await h.val('selected')).toBe('k2');
		expect((await h.events('select')).length).toBe(n + 1);
		await h.page.keyboard.press('a'); // other keys are left to the map
		expect(await h.val('selected')).toBe('k2');
		await h.page.keyboard.press(' ');
		expect(await h.val('selected')).toBe('m1');
	});

	test('keyboard selection with nothing in view does nothing', async ({ h }) => {
		await mountSel(h, { geojson: fc([pt('far', {}, 150, -60)]), zoom: 6 });
		await h.stage.locator('.trm .map').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBeUndefined();
		expect(await h.events('select')).toEqual([]);
	});

	test('hover turns the cursor into a pointer over a shape and back on empty map; the graticule does not count', async ({ h }) => {
		await mountSel(h, { geojson: fc([poly('z', {}, 10, 10, 2)]), zoom: 5 });
		const map = h.stage.locator('.trm .map');
		const cursor = () => map.evaluate((el) => (el as HTMLElement).style.cursor);
		const inside = await pixelOf(h, 10, 10);
		await h.page.mouse.move(inside.x, inside.y);
		await expect.poll(cursor).toBe('pointer');
		// a graticule line far from the shape
		const line = await h.page.evaluate(() => {
			const m = (window as any).__api.map;
			const gl = m.getAllLayers().find((l: any) => l.constructor.name === 'Graticule');
			const size = m.getSize();
			for (const f of gl.getSource().getFeatures()) {
				const g = f.getGeometry();
				for (let t = 0.05; t < 1; t += 0.05) {
					const px = m.getPixelFromCoordinate(g.getCoordinateAt(t));
					if (px && px[0] > 30 && px[1] > 30 && px[0] < size[0] - 30 && px[1] < size[1] - 30 && Math.hypot(px[0] - size[0] / 2, px[1] - size[1] / 2) > 120) {
						const r = m.getTargetElement().getBoundingClientRect();
						return { x: r.left + px[0], y: r.top + px[1], hit: m.hasFeatureAtPixel(px, { hitTolerance: 6 }) };
					}
				}
			}
			return null;
		});
		expect(line).not.toBeNull();
		expect(line!.hit).toBe(true); // the unfiltered query sees the graticule...
		await h.page.mouse.move(line!.x, line!.y);
		await h.settle(150);
		expect(await cursor()).toBe(''); // ...the map ignores it
	});

	test('markers with an invalid coordinate are not drawn', async ({ h }) => {
		await mountSel(h, { markers: [{ id: 'ok', lon: 10, lat: 10 }, { id: 'bad1', lon: 10, lat: 95 }, { id: 'bad2', lon: 200, lat: 0 }, { id: 'bad3', lon: NaN, lat: 0 }] });
		const ids = await h.page.evaluate(() => (window as any).__api.map.getAllLayers().find((l: any) => l.getZIndex() === 20).getSource().getFeatures().map((f: any) => f.getId()));
		expect(ids).toEqual(['ok']);
	});
});
