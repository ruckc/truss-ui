import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/**
 * #300: the Map's click, hover, tooltip and keyboard selection touch only its own layers and the app layers that opt in with
 * `trussInteractive: true`; `select(layerId, featureId)`; and the OpenLayers attribution keeps its token colours over ol.css in dark mode.
 */

/** onready: keeps the api, takes OpenLayers' classes from the map's own marker layer, then runs `body` (with `m`, `V`, `S`, `F`, `P`, `xy`). */
const READY_WITH = (body: string) => `(ev) => (api) => {
	window.__api = api;
	const m = api.map, own = m.getAllLayers().find((l) => l.getZIndex() === 20), f0 = own.getSource().getFeatures()[0];
	const V = own.constructor, S = own.getSource().constructor, F = f0.constructor, P = f0.getGeometry().constructor;
	const xy = (lon, lat) => window.__h.lib.mapUtil.project(lon, lat);
	${body}
}`;
const mountWith = async (h: Harness, body: string, props: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, {
		props: { height: 400, center: [0, 0], zoom: 5, markers: [{ id: 'm', lon: -6, lat: 0, label: 'Marker' }], ...props },
		fns: { onready: READY_WITH(body), onselect: "(ev) => (s) => ev('select', s)" }
	});
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const clickAt = async (h: Harness, lon: number, lat: number) => { const p = await pixelOf(h, lon, lat); await h.settle(350); await h.page.mouse.click(p.x, p.y); await h.settle(450); };
const cursor = (h: Harness) => h.stage.locator('.trm .map').evaluate((el) => (el as HTMLElement).style.cursor);
const api = <T>(h: Harness, js: string): Promise<T> => h.page.evaluate((src) => new Function('api', `return (${src})`)((window as any).__api), js);

test.describe('#300 hit testing', () => {
	test('the issue repro: a click on a feature of a layer the app added does not throw and selects nothing', async ({ h }) => {
		// <Map onselect={(s) => console.log(s)} onready={({ map }) => map.addLayer(new VectorLayer({ source: new VectorSource({ features: [new Feature(new Point(fromLonLat([0, 0])))] }) }))} />
		await mountWith(h, `m.addLayer(new V({ source: new S({ features: [new F(new P(xy(0, 0)))] }) }));
			const g = new F({ geometry: new P(xy(4, 0)), name: 'Foreign' }); g.setId('g1'); m.addLayer(new V({ source: new S({ features: [g] }) }));`, { tooltip: true });
		for (const [lon, lat] of [[0, 0], [4, 0]]) {
			const p = await pixelOf(h, lon, lat);
			await h.page.mouse.move(p.x, p.y);
			await h.settle(200);
			expect(await cursor(h)).toBe(''); // no pointer cursor...
			await expect(h.stage.locator('.tip')).toBeHidden(); // ...and no tooltip over a foreign feature
			await clickAt(h, lon, lat);
			expect(h.errors).toEqual([]);
			expect(await h.val('selected')).toBeUndefined();
			await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		}
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([null, null]); // a click on empty map clears, as before
		// the keyboard skips them too: Enter reaches the marker, and the next Enter wraps back to it
		await h.stage.locator('.trm .map').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('m');
		await h.page.keyboard.press('Enter');
		expect(await h.val('selected')).toBe('m');
		// the map's own features still respond
		await clickAt(h, 10, 10);
		await clickAt(h, -6, 0);
		expect(await h.val('selected')).toBe('m');
		expect((await h.events('select')).at(-1)!.args[0]).toMatchObject({ type: 'marker', marker: { id: 'm' } });
	});

	test('a trussInteractive layer takes part: click, hover cursor, tooltip, popup, keyboard, with its id in onselect', async ({ h }) => {
		await mountWith(h, `const a = new F({ geometry: new P(xy(4, 0)), name: 'Road one' }); a.setId('r1');
			const b = new F({ geometry: new P(xy(0, 3)), name: 'Same id as the marker' }); b.setId('m');
			const c = new F({ geometry: new P(xy(0, -3)), name: 'No id' });
			m.addLayer(new V({ source: new S({ features: [a, b, c] }), properties: { id: 'roads', trussInteractive: true } }));`, { tooltip: true });
		const p = await pixelOf(h, 4, 0);
		await h.page.mouse.move(p.x, p.y);
		await h.settle(200);
		expect(await cursor(h)).toBe('pointer');
		await expect(h.stage.locator('.tip')).toHaveText('Road one');
		await clickAt(h, 4, 0);
		expect(await h.val('selected')).toBe('r1');
		expect((await h.events('select')).at(-1)!.args[0]).toEqual({ type: 'feature', id: 'r1', properties: { name: 'Road one' }, geometryType: 'Point', layer: 'roads', lonLat: [expect.closeTo(4, 4), expect.closeTo(0, 4)] });
		await expect(h.stage.locator('.popup .t')).toHaveText('Road one');
		// an app feature whose id equals a marker's: the app feature is selected, not the marker (no marker popup, no marker halo)
		await clickAt(h, 0, 3);
		expect(await h.val('selected')).toBe('m');
		expect((await h.events('select')).at(-1)!.args[0]).toMatchObject({ type: 'feature', id: 'm', layer: 'roads' });
		await expect(h.stage.locator('.popup .t')).toHaveText('Same id as the marker');
		// a feature without an id cannot be selected: the click clears
		await clickAt(h, 0, -3);
		expect(await h.val('selected')).toBeUndefined();
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		// keyboard: the map's own features first, then the interactive layer's (the one without an id is skipped)
		await h.stage.locator('.trm .map').focus();
		const seen: string[] = [];
		for (let i = 0; i < 4; i++) { await h.page.keyboard.press('Enter'); seen.push(`${await h.val('selected')}`); }
		expect(seen).toEqual(['m', 'r1', 'm', 'm']);
		await expect(h.stage.locator('.popup .t')).toHaveText('Marker'); // the 4th Enter wrapped to the marker itself
		await h.page.keyboard.press('Shift+Enter');
		await expect(h.stage.locator('.popup .t')).toHaveText('Same id as the marker');
		// hidden: no longer hit nor reachable
		await api(h, `api.map.getAllLayers().find((l) => l.get('id') === 'roads').setVisible(false)`);
		await h.page.keyboard.press('Escape');
		await clickAt(h, 4, 0);
		expect(await h.val('selected')).toBeUndefined();
		expect(h.errors).toEqual([]);
	});

	test('a feature that cannot be found again (null from getFeatureById) clears instead of throwing', async ({ h }) => {
		await mountWith(h, `const a = new F({ geometry: new P(xy(4, 0)) }); a.setId('x'); const s = new S({ features: [a] });
			m.addLayer(new V({ source: s, properties: { id: 'odd', trussInteractive: true } })); s.getFeatureById = () => null;`);
		await clickAt(h, 4, 0);
		expect(h.errors).toEqual([]);
		expect(await h.val('selected')).toBeUndefined();
		expect((await h.events('select')).map((e) => e.args[0])).toEqual([null]);
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
	});

	test('select(layer, id) selects own and app features without firing onselect; unknown layers or ids change nothing', async ({ h }) => {
		await mountWith(h, `const a = new F({ geometry: new P(xy(4, 0)), name: 'Road one' }); a.setId(7);
			m.addLayer(new V({ source: new S({ features: [a] }), properties: { id: 'roads' } }));`, {
			geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'g', properties: { name: 'Geo' }, geometry: { type: 'Point', coordinates: [0, 4] } }] }
		});
		expect(await api(h, `api.select('roads', 7)`)).toBe(true); // any vector layer with an id, interactive or not
		expect(await h.val('selected')).toBe('7');
		await expect(h.stage.locator('.popup .t')).toHaveText('Road one');
		expect(await api(h, `api.select(null, 'g')`)).toBe(true);
		await expect(h.stage.locator('.popup .t')).toHaveText('Geo');
		expect(await api(h, `api.select(null, 'm')`)).toBe(true);
		await expect(h.stage.locator('.popup .t')).toHaveText('Marker');
		expect(await api(h, `api.select('nope', 7)`)).toBe(false);
		expect(await api(h, `api.select('roads', 'missing')`)).toBe(false);
		expect(await api(h, `api.select(null, 'missing')`)).toBe(false);
		expect(await h.val('selected')).toBe('m');
		expect(await api(h, `api.select('roads', null)`)).toBe(true);
		expect(await h.val('selected')).toBeUndefined();
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		expect(await h.events('select')).toEqual([]);
		// setting `selected` yourself names the map's own features again
		await api(h, `api.select('roads', 7)`);
		await h.set('selected', 'g');
		await h.settle(100);
		await expect(h.stage.locator('.popup .t')).toHaveText('Geo');
	});
});

/** Any computed CSS colour (themes use oklch / color-mix) as `rgba(r, g, b, a)` in sRGB, through a 1px canvas, in the page. */
const SRGB = `(c) => { const x = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); x.clearRect(0, 0, 1, 1); x.fillStyle = c; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return 'rgba(' + d[0] + ', ' + d[1] + ', ' + d[2] + ', ' + d[3] / 255 + ')'; }`;
/** sRGB relative luminance and contrast of two `rgba()` strings (alpha must be 1: the background is opaque). */
const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
const lum = (c: string) => { const [r, g, b] = parse(c).slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test.describe('#300 attribution colours over ol.css', () => {
	for (const theme of [null, 'architectural', 'tactile', 'expressive'])
		for (const scheme of ['light', 'dark'] as const)
			test(`${theme ?? 'classic'} ${scheme}: the attribution uses its tokens and its text stays readable`, async ({ h }) => {
				await h.trussTheme(theme);
				await h.theme(scheme);
				await h.page.evaluate(() => { delete (window as any).__api; });
				await h.mount('Map', MAP, { props: { height: 300, center: [0, 0], zoom: 3, basemap: { url: '/__no-tiles/{z}/{x}/{y}.png', attribution: '© Example tiles <a href="https://example.com/">terms</a>' } }, fns: { onready: "(ev) => (api) => { window.__api = api; }" } });
				await h.page.waitForFunction(() => !!(window as any).__api);
				const at = h.stage.locator('.ol-attribution');
				await expect(at).toContainText('Example tiles');
				const c = await at.evaluate((el, srgb) => {
					const rgb = new Function(`return (${srgb})`)();
					const probe = document.createElement('i');
					probe.style.background = 'var(--tr-surface-container-highest)';
					probe.style.color = 'var(--tr-on-surface-variant)';
					el.closest('.trm')!.append(probe);
					const want = getComputedStyle(probe);
					const out = { bg: getComputedStyle(el).backgroundColor, text: getComputedStyle(el.querySelector('ul')!).color, link: getComputedStyle(el.querySelector('a')!).color, wantBg: want.backgroundColor, wantText: want.color };
					probe.remove();
					return { ...out, rgbBg: rgb(out.bg), rgbText: rgb(out.text), rgbLink: rgb(out.link) };
				}, SRGB);
				expect(c.bg).toBe(c.wantBg); // not ol.css's translucent white
				expect(c.text).toBe(c.wantText);
				expect(parse(c.rgbBg)[3]).toBe(1);
				expect(contrast(c.rgbText, c.rgbBg)).toBeGreaterThanOrEqual(4.5);
				expect(contrast(c.rgbLink, c.rgbBg)).toBeGreaterThanOrEqual(4.5);
				expect(await h.axe({ include: '.ol-attribution' })).toEqual([]);
				// the collapse button keeps its token colour on hover and focus (ol.css's .ol-control button:hover/:focus tie, too)
				const btn = at.locator('button');
				await btn.focus();
				const fb = await btn.evaluate((el, srgb) => ({ color: new Function(`return (${srgb})`)()(getComputedStyle(el).color), outline: getComputedStyle(el).outlineStyle }), SRGB);
				expect(fb.outline).toBe('none');
				expect(contrast(fb.color, c.rgbBg)).toBeGreaterThanOrEqual(4.5);
				await btn.hover();
				const hb = await btn.evaluate((el) => getComputedStyle(el).color);
				expect(hb).not.toBe('rgb(51, 51, 51)'); // ol.css's --ol-foreground-color
			});
});
