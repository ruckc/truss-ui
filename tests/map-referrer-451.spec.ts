import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

// #451: `referrerPolicy` on basemap tile layers. OpenStreetMap refuses tile requests without a valid Referer, so its tiles default to
// 'strict-origin-when-cross-origin', which the tile <img> carries and which wins over a `no-referrer` page. Tile requests are intercepted and
// answered by a stub: nothing reaches the real tile servers.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const XYZ = 'https://tiles.example.test/451/{z}/{x}/{y}.png';

/** Answers every tile request (OSM's and the test host's) with a pixel, recording the Referer each one carried (`null`: none). */
async function stubTiles(h: Harness) {
	const seen: { url: string; referer: string | null }[] = [];
	await h.page.route(/tile\.openstreetmap\.org|tiles\.example\.test/, async (r) => {
		seen.push({ url: r.request().url(), referer: (await r.request().headerValue('referer')) ?? null });
		await r.fulfill({ status: 200, contentType: 'image/png', headers: { 'cache-control': 'no-store' }, body: PNG });
	});
	return seen;
}
/** A zoom of its own per mount, so no tile URL repeats one an earlier test (same page) may have left in the image cache. */
let zoom = 3;
async function mount(h: Harness, basemap: unknown) {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, basemap: undefined }, { props: { height: 300, center: [0, 0], zoom: zoom++, basemap }, fns: READY } as any);
	await h.page.waitForFunction(() => !!(window as any).__api);
}
/** The `referrerPolicy` of every tile source the map draws, bottom to top. */
const policies = (h: Harness) => h.page.evaluate(() => (window as any).__api.map.getAllLayers().filter((l: any) => l.getSource()?.getTileGrid).map((l: any) => l.getSource().referrerPolicy ?? null));
/** Runs `body` on a page whose own policy is `no-referrer` (a `<meta name="referrer">`, as a strict site sets), then removes it. */
async function onNoReferrerPage(h: Harness, body: () => Promise<void>) {
	await h.page.evaluate(() => { const m = document.createElement('meta'); m.name = 'referrer'; m.content = 'no-referrer'; m.id = 'meta-451'; document.head.append(m); });
	try { await body(); } finally { await h.page.evaluate(() => document.getElementById('meta-451')?.remove()); }
}

test.describe('truss-map referrerPolicy (#451)', () => {
	test.afterEach(async ({ h }) => { await h.page.unroute(/tile\.openstreetmap\.org|tiles\.example\.test/); });

	test('OSM tiles send the origin on a no-referrer page, as osm and as { osm: true }', async ({ h }) => {
		const seen = await stubTiles(h);
		const origin = new URL(h.page.url()).origin + '/';
		await onNoReferrerPage(h, async () => {
			// the page's policy is in force: a plain request from it carries no Referer
			expect(await h.page.evaluate(() => fetch('https://tiles.example.test/probe.png', { mode: 'no-cors' }).then(() => 1))).toBe(1);
			await expect.poll(() => seen.find((s) => s.url.endsWith('/probe.png'))?.referer).toBeNull();

			await mount(h, 'osm');
			expect(await policies(h)).toEqual(['strict-origin-when-cross-origin']);
			await expect.poll(() => seen.filter((s) => s.url.includes('openstreetmap')).length).toBeGreaterThan(0);
			expect(seen.filter((s) => s.url.includes('openstreetmap')).map((s) => s.referer)).toEqual(expect.arrayContaining([origin]));
			expect(seen.filter((s) => s.url.includes('openstreetmap')).every((s) => s.referer === origin)).toBe(true);

			seen.length = 0;
			await mount(h, { osm: true, attribution: '© OSM' });
			expect(await policies(h)).toEqual(['strict-origin-when-cross-origin']);
			await expect.poll(() => seen.length).toBeGreaterThan(0);
			expect(seen.every((s) => s.url.includes('openstreetmap') && s.referer === origin)).toBe(true);
		});
	});

	test('a layer\'s own policy is honoured, for OSM and for tile URLs; without one a tile URL follows the page', async ({ h }) => {
		const seen = await stubTiles(h);
		const origin = new URL(h.page.url()).origin;
		await onNoReferrerPage(h, async () => {
			// unset on a tile URL: the page's no-referrer applies
			await mount(h, { url: XYZ });
			expect(await policies(h)).toEqual([null]);
			await expect.poll(() => seen.length).toBeGreaterThan(0);
			expect(seen.every((s) => s.referer === null)).toBe(true);

			// a tile URL's own policy wins over the page's: the full page URL
			seen.length = 0;
			await mount(h, { url: XYZ, referrerPolicy: 'unsafe-url' });
			expect(await policies(h)).toEqual(['unsafe-url']);
			await expect.poll(() => seen.length).toBeGreaterThan(0);
			expect(seen.every((s) => s.referer?.startsWith(`${origin}/__harness`))).toBe(true);

			// and in a stack, layer by layer, OSM included
			seen.length = 0;
			await mount(h, { layers: [{ osm: true, referrerPolicy: 'origin' }, { url: XYZ, referrerPolicy: 'strict-origin-when-cross-origin' }] });
			expect(await policies(h)).toEqual(['origin', 'strict-origin-when-cross-origin']);
			await expect.poll(() => seen.filter((s) => s.url.includes('openstreetmap')).length).toBeGreaterThan(0);
			await expect.poll(() => seen.filter((s) => s.url.includes('example.test')).length).toBeGreaterThan(0);
			expect(seen.every((s) => s.referer === `${origin}/`)).toBe(true);
		});
		// OSM told to send nothing sends nothing, on an ordinary page too
		seen.length = 0;
		await mount(h, { osm: true, referrerPolicy: 'no-referrer' });
		expect(await policies(h)).toEqual(['no-referrer']);
		await expect.poll(() => seen.length).toBeGreaterThan(0);
		expect(seen.every((s) => s.referer === null)).toBe(true);
	});

	test('the tile <img> carries the policy before it loads', async ({ h }) => {
		await stubTiles(h);
		await mount(h, { url: XYZ, referrerPolicy: 'same-origin' });
		const img = await h.page.evaluate(() => {
			const l = (window as any).__api.map.getAllLayers().find((x: any) => x.getSource()?.getTileGrid);
			const t = l.getSource().getTile(0, 0, 0, 1, l.getSource().getProjection());
			return t.getImage().referrerPolicy;
		});
		expect(img).toBe('same-origin');
	});
});
