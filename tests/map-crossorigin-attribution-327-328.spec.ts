import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/** #327: `crossOrigin` on tile sources (anonymous for the esriBasemaps presets). #328: `attribution={{ mode: 'compact' }}`. */

const NO_TILES = (k: string) => `/__no-tiles/${k}/{z}/{x}/{y}.png`;
const FNS = { onready: "(ev) => (api) => { window.__api = api; }" };
const mount = async (h: Harness, props: Record<string, unknown>, o: { width?: number; combo?: Record<string, unknown>; bind?: string[] } = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, ...o.combo }, { props: { height: 400, center: [0, 0], zoom: 4, ...props }, fns: FNS, bind: o.bind, ...(o.width && { width: o.width }) } as any);
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
/** The `crossOrigin` of every tile source the map draws, bottom to top. */
const crossOrigins = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getAllLayers().filter((l: any) => l.getSource()?.getTileGrid).map((l: any) => l.getSource().crossOrigin));
/** An `esriBasemaps` preset with its tile URLs pointed at the offline stub (everything else, crossOrigin included, kept). */
const offline = (h: Harness, key: string) => h.page.evaluate((k) => {
	const b = (window as any).__h.lib.mapUtil.esriBasemaps[k];
	return { ...b, layers: b.layers.map((l: any, i: number) => ({ ...l, url: `/__no-tiles/${k}-${i}/{z}/{x}/{y}.png` })) };
}, key);

test.describe('#327 crossOrigin', () => {
	test('the esriBasemaps presets default to anonymous, in every layer of a stack', async ({ h }) => {
		await mount(h, { basemap: await offline(h, 'imagery') });
		expect(await crossOrigins(h)).toEqual(['anonymous']);
		await mount(h, { basemap: await offline(h, 'hybrid') });
		expect(await crossOrigins(h)).toEqual(['anonymous', 'anonymous']);
		const e = await h.page.evaluate(() => (window as any).__h.lib.mapUtil.esriBasemaps);
		expect([e.imagery, e.streets, e.topo, e.hybrid].flatMap((b: any) => b.layers).every((l: any) => l.crossOrigin === 'anonymous')).toBe(true);
	});

	test('a custom tile source honours the option, and keeps the OpenLayers default (none) when it is not set', async ({ h }) => {
		await mount(h, { basemap: { url: NO_TILES('a') } });
		expect(await crossOrigins(h)).toEqual([null]);
		await mount(h, { basemap: { url: NO_TILES('a'), crossOrigin: 'use-credentials' } });
		expect(await crossOrigins(h)).toEqual(['use-credentials']);
		await mount(h, { basemap: { layers: [{ url: NO_TILES('a'), crossOrigin: 'anonymous' }, { url: NO_TILES('b') }] } });
		expect(await crossOrigins(h)).toEqual(['anonymous', null]);
		await mount(h, { basemap: { url: NO_TILES('a'), crossOrigin: null } });
		expect(await crossOrigins(h)).toEqual([null]);
	});

	test('a preset can opt out, and changing crossOrigin rebuilds the source', async ({ h }) => {
		const b = await offline(h, 'imagery');
		await mount(h, { basemap: { ...b, layers: [{ ...b.layers[0], crossOrigin: null }] } });
		expect(await crossOrigins(h)).toEqual([null]);
		await mount(h, { basemap: { url: NO_TILES('c') } }, { bind: ['basemap'], combo: { basemap: undefined } });
		await h.set('basemap', { url: NO_TILES('c'), crossOrigin: 'anonymous' });
		await h.settle(300);
		expect(await crossOrigins(h)).toEqual(['anonymous']);
	});

	test('basemapTiles carries crossOrigin for URL layers and never for OSM', async ({ h }) => {
		expect((await h.lib('mapUtil.basemapTiles', { url: 'x/{z}/{x}/{y}', crossOrigin: 'anonymous' }))[0].crossOrigin).toBe('anonymous');
		expect((await h.lib('mapUtil.basemapTiles', { osm: true }))[0].crossOrigin).toBeUndefined();
	});
});
