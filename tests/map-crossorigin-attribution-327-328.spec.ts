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

const CREDITS = ['Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>', 'Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, NGCC, and the GIS User Community', 'Second provider credit that is also long enough to need an ellipsis in a one-line strip'];
const SWITCHED = ['Powered by Esri again', 'Other credit text of a different basemap'];
const basemap = (k: string, attribution: string[] = CREDITS) => ({ url: NO_TILES(k), attribution });
/** Geometry of the strip and its list right now. */
const strip = (h: Harness) => h.stage.locator('.ol-attribution').evaluate((a) => {
	const ul = a.querySelector('ul')!, lis = [...ul.querySelectorAll('li')], font = parseFloat(getComputedStyle(lis[0]).fontSize), map = a.closest('.trm')!.getBoundingClientRect();
	return {
		width: a.getBoundingClientRect().width, mapWidth: map.width, ulHeight: ul.getBoundingClientRect().height, line: font * 1.4, font,
		firstFull: lis[0].scrollWidth <= lis[0].clientWidth + 1 && lis[0].getBoundingClientRect().right <= ul.getBoundingClientRect().right + 1,
		truncated: lis.slice(1).some((l) => l.scrollWidth > l.clientWidth + 1), whiteSpace: getComputedStyle(ul).whiteSpace, display: getComputedStyle(ul).display,
		textSize: getComputedStyle(a).fontSize, transition: getComputedStyle(a).transitionDuration
	};
});
const oneLine = (s: { ulHeight: number; line: number }) => s.ulHeight < s.line * 1.6;
const moreBtn = (h: Harness) => h.stage.locator('.ol-attribution .trm-attr-more');
const away = (h: Harness) => h.page.mouse.move(1, 1);
const expanded = (h: Harness) => moreBtn(h).getAttribute('aria-expanded');

test.describe('#328 compact attribution', () => {
	test('one line with an ellipsis, the first credit in full, max-width min(420px, 55%) and tokens for the text', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		await away(h);
		await h.settle(500);
		const s = await strip(h);
		expect(oneLine(s)).toBe(true);
		expect(s.whiteSpace).toBe('nowrap');
		expect(s.firstFull).toBe(true);
		expect(s.truncated).toBe(true);
		expect(s.width).toBeLessThanOrEqual(Math.min(420, s.mapWidth * 0.55) + 1);
		expect(await h.stage.locator('.ol-attribution li').first().innerText()).toBe('Powered by Esri');
		expect(await expanded(h)).toBe('false');
		expect(await h.stage.locator('.ol-attribution').getAttribute('style')).not.toContain('max-width'); // the sizes come from the stylesheet
		// the default is still the wrapping list
		await mount(h, { basemap: basemap('a') });
		await away(h);
		const d = await strip(h);
		expect(d.display).not.toBe('flex');
		expect(await moreBtn(h).isVisible()).toBe(false);
	});

	test('hover expands to the full wrapped list and leaving folds it again', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		await away(h);
		await h.settle(500);
		expect(oneLine(await strip(h))).toBe(true);
		await h.stage.locator('.ol-attribution').hover();
		await h.settle(600);
		const e = await strip(h);
		expect(oneLine(e)).toBe(false);
		expect(e.truncated).toBe(false);
		expect(await expanded(h)).toBe('true');
		await away(h);
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(true);
	});

	test('keyboard: the button is reachable, focus expands, Escape folds, and a tap toggles', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		await away(h);
		await expect(moreBtn(h)).toHaveAccessibleName('Show all attributions');
		await moreBtn(h).focus();
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(false);
		expect(await expanded(h)).toBe('true');
		await h.page.keyboard.press('Escape');
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(true);
		expect(await expanded(h)).toBe('false');
		await moreBtn(h).blur();
		// a tap (a click with no hover or focus on it): first expands, the second folds
		await moreBtn(h).evaluate((b: HTMLElement) => b.click());
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(false);
		expect(await expanded(h)).toBe('true');
		await moreBtn(h).evaluate((b: HTMLElement) => b.click());
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(true);
		// Escape with the pointer over it folds it too, until the pointer leaves
		await h.stage.locator('.ol-attribution').hover();
		await h.settle(500);
		await h.page.keyboard.press('Escape');
		await h.settle(500);
		expect(oneLine(await strip(h))).toBe(true);
		await away(h);
		await h.stage.locator('.ol-attribution').hover();
		await h.settle(500);
		expect(oneLine(await strip(h))).toBe(false);
	});

	test("collapsed still decides: collapsed: true keeps OpenLayers' button, and opening it shows the strip", async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact', collapsed: true } });
		await away(h);
		expect(await moreBtn(h).isVisible()).toBe(false);
		await expect(h.stage.locator('.ol-attribution > button:not(.trm-attr-more)')).toBeVisible();
		await h.stage.locator('.ol-attribution > button:not(.trm-attr-more)').click();
		await away(h);
		await h.settle(600);
		expect(oneLine(await strip(h))).toBe(true);
		expect(await moreBtn(h).isVisible()).toBe(true);
		await expect(h.stage.locator('.ol-attribution > button:not(.trm-attr-more)')).toBeHidden();
	});

	test('labels: the toggle is translated', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } }, { combo: { labels: true } });
		await expect(moreBtn(h)).toHaveAccessibleName('Afficher toutes les sources');
	});

	test('expandFor: full at first, then the strip; a basemap switch opens it again; hover holds it open', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact', expandFor: 1500 } }, { bind: ['basemap'], combo: { basemap: undefined } });
		await away(h);
		expect(oneLine(await strip(h))).toBe(false);
		await h.settle(2000);
		expect(oneLine(await strip(h))).toBe(true);
		await h.set('basemap', basemap('b', SWITCHED));
		await h.settle(150);
		expect(await h.stage.locator('.ol-attribution li').first().innerText()).toBe('Powered by Esri again');
		await expect(h.stage.locator('.ol-attribution')).toHaveClass(/trm-attr-open/); // the short list may fit one line: the state is the class
		await h.settle(2000);
		await expect(h.stage.locator('.ol-attribution')).not.toHaveClass(/trm-attr-open/);
		// hovered through the whole window: it stays open, and folds once the pointer leaves
		await h.set('basemap', basemap('c'));
		await h.settle(150);
		await h.stage.locator('.ol-attribution').hover();
		await h.settle(2200);
		expect(oneLine(await strip(h))).toBe(false);
		await away(h);
		await h.settle(900);
		expect(oneLine(await strip(h))).toBe(true);
	});

	test('expandFor with focus: held open while focused, folds when focus leaves; unset folds at once', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact', expandFor: 400 } });
		await away(h);
		await moreBtn(h).focus();
		await h.settle(1000);
		expect(oneLine(await strip(h))).toBe(false);
		await moreBtn(h).blur();
		await h.settle(700);
		expect(oneLine(await strip(h))).toBe(true);
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		await away(h);
		await h.settle(500);
		expect(oneLine(await strip(h))).toBe(true);
	});

	test('animation: max-width eases over 400ms, and not at all under prefers-reduced-motion', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		expect((await strip(h)).transition).toBe('0.4s');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect((await strip(h)).transition).toBe('0s');
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
	});

	test('axe: compact, folded and expanded, in light and dark', async ({ h }) => {
		await mount(h, { basemap: basemap('a'), attribution: { mode: 'compact' } });
		await away(h);
		await h.settle(500);
		expect(await h.axe({ include: '.ol-attribution' })).toEqual([]);
		await moreBtn(h).focus();
		await h.settle(500);
		expect(await h.axe({ include: '.ol-attribution' })).toEqual([]);
		await h.page.emulateMedia({ colorScheme: 'dark' });
		await h.settle(300);
		expect(await h.axe({ include: '.ol-attribution' })).toEqual([]);
		await h.page.emulateMedia({ colorScheme: 'light' });
	});
});
