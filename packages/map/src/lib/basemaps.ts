/** Basemap descriptions (pure data, no OpenLayers): the `basemap` and `basemaps` props, their normalisation, and the Esri presets. */

/** An XYZ tile layer: `url` with `{z}`, `{x}`, `{y}` (or `{-y}`) placeholders. */
export type BasemapTiles = {
	url: string;
	/**
	 * Credits shown in the attribution control (HTML is allowed, as OpenLayers renders it). A list gives one item per entry; identical
	 * entries across the layers of a stack (a shared "Powered by Esri") are shown once.
	 */
	attribution?: string | string[];
	/** The deepest zoom the source serves; the map upsamples beyond it. Default 19. */
	maxZoom?: number;
	/** The shallowest zoom the source serves. Default 0. */
	minZoom?: number;
	/**
	 * The CORS mode the tile `<img>` requests use: `'anonymous'`, `'use-credentials'`, or `null` (the default, no CORS: the tiles load as
	 * opaque responses, which a service worker cannot measure and which count for about 7 MB of storage quota each in Chromium). CORS tiles
	 * need a server that answers with `Access-Control-Allow-Origin`, and let the map canvas be exported. The `esriBasemaps` presets set `'anonymous'`.
	 */
	crossOrigin?: 'anonymous' | 'use-credentials' | null;
	/**
	 * The referrer policy of the tile `<img>` requests (`'strict-origin-when-cross-origin'`, `'no-referrer'`, ...). It wins over the page's own
	 * `Referrer-Policy` header or `<meta name="referrer">`. Default: unset, so the page's policy applies. Needs OpenLayers 10.8 or later:
	 * older 10.x versions ignore it.
	 */
	referrerPolicy?: ReferrerPolicy;
	/** 0 to 1. Default 1. */
	opacity?: number;
	/**
	 * Tint this layer to the dark theme (a CSS invert and hue-rotate filter on `.tr-basemap`). Default `false` for tile URLs, so imagery,
	 * hillshades and label overlays keep their real colours. In a stack, a layer's own `themed` wins over the stack's.
	 */
	themed?: boolean;
};
/** OpenStreetMap's own tiles with your `attribution` and/or `maxZoom`. Themed (inverted in dark mode) unless `themed: false`. */
export type BasemapOsm = {
	osm: true;
	attribution?: string | string[];
	maxZoom?: number;
	opacity?: number;
	themed?: boolean;
	/**
	 * The referrer policy of the tile `<img>` requests. Default `'strict-origin-when-cross-origin'` (for `basemap="osm"` too): OpenStreetMap's
	 * tile usage policy refuses requests without a valid `Referer`, and the image's own policy wins over a stricter page policy
	 * (`Referrer-Policy: no-referrer`, `<meta name="referrer" content="no-referrer">`), so the tiles load there too, sending only the origin.
	 * Needs OpenLayers 10.8 or later. Older 10.x versions ignore it: OpenLayers 10.7 sends OSM tiles with `'origin-when-cross-origin'` itself,
	 * and 10.0 to 10.6 leave them to the page's policy.
	 */
	referrerPolicy?: ReferrerPolicy;
};
/** One layer of a basemap stack. */
export type BasemapLayer = BasemapTiles | BasemapOsm;
/** Several tile layers drawn bottom to top: imagery first, then label or boundary overlays. `themed` is the default for its layers. */
export type BasemapStack = { layers: BasemapLayer[]; themed?: boolean };

/**
 * Basemap: OpenStreetMap tiles (`'osm'`), none (themed graticule, works offline), any XYZ tile source (`{ url }`), OSM tiles with your own
 * `attribution`/`maxZoom` (`{ osm: true }`), or a stack of tile layers (`{ layers: [...] }`). Only OSM tiles are themed (inverted in dark mode)
 * by default; set `themed` to choose.
 */
export type Basemap = 'osm' | 'none' | BasemapTiles | BasemapOsm | BasemapStack;

/**
 * One entry of the `basemaps` list the built-in switcher offers: an `id` (what `bind:basemapId` holds) and a `label`, plus the basemap itself
 * (`{ url }`, `{ osm: true }`, `{ layers }`, or `{ none: true }` for the plain graticule). Without a `label` the switcher shows the
 * `basemapName` text of `MapLabels` for the `id` (it names the `esriBasemaps` presets, `osm` and `none`).
 */
export type BasemapOption = { id: string; label?: string } & (BasemapTiles | BasemapOsm | BasemapStack | { none: true });

/** A basemap layer as the map builds it. */
export type TileSpec = { osm: boolean; url?: string; attribution?: string | string[]; maxZoom: number; minZoom?: number; crossOrigin?: 'anonymous' | 'use-credentials' | null; referrerPolicy?: ReferrerPolicy; opacity?: number; themed: boolean };

/** #451: the referrer policy of OpenStreetMap's tiles unless a layer sets its own, so they load on a `no-referrer` page (OSM refuses requests without a `Referer`). */
export const OSM_REFERRER_POLICY: ReferrerPolicy = 'strict-origin-when-cross-origin';

const tile = (l: BasemapLayer, themed?: boolean): TileSpec => {
	const osm = 'osm' in l && l.osm === true;
	const t = l as BasemapTiles;
	return { osm, url: osm ? undefined : t.url, attribution: l.attribution, maxZoom: l.maxZoom ?? 19, minZoom: osm ? undefined : t.minZoom, crossOrigin: osm ? undefined : t.crossOrigin, referrerPolicy: l.referrerPolicy ?? (osm ? OSM_REFERRER_POLICY : undefined), opacity: l.opacity, themed: l.themed ?? themed ?? osm };
};

/** The tile layers a basemap (or a `basemaps` entry) draws, bottom to top, or `'none'` for the graticule. Anything unrecognised draws nothing. */
export function basemapTiles(b: Basemap | BasemapOption | undefined): TileSpec[] | 'none' {
	if (b === 'none' || (typeof b === 'object' && 'none' in b && b.none)) return 'none';
	if (b === 'osm') return [tile({ osm: true })];
	if (!b || typeof b !== 'object') return [];
	if ('layers' in b) return b.layers.map((l) => tile(l, b.themed));
	if ('url' in b || 'osm' in b) return [tile(b as BasemapLayer)];
	return [];
}

/** The `basemaps` entry `id` names, else the first; `undefined` for an empty list. */
export function pickBasemap(list: BasemapOption[] | undefined, id: string | undefined): BasemapOption | undefined {
	return list?.find((b) => b.id === id) ?? list?.[0];
}

const ARC = 'https://server.arcgisonline.com/ArcGIS/rest/services';
const tiles = (service: string) => `${ARC}/${service}/MapServer/tile/{z}/{y}/{x}`;
const POWERED = 'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>';
// The credits are each service's own `copyrightText` (its REST endpoint, `?f=json`), as Esri asks them to be shown. "Powered by Esri" is its
// own item, identical across the presets, so a stack (the hybrid) shows it once and each layer's credit as its own item.
const IMAGERY_CREDIT = `Source: Esri, Vantor, Earthstar Geographics, and the GIS User Community`;
const STREETS_CREDIT = `Sources: Esri, HERE, Garmin, USGS, Intermap, INCREMENT P, NRCan, Esri Japan, METI, Esri China (Hong Kong), Esri Korea, Esri (Thailand), NGCC, © OpenStreetMap contributors, and the GIS User Community`;
const TOPO_CREDIT = `Sources: Esri, HERE, Garmin, Intermap, increment P Corp., GEBCO, USGS, FAO, NPS, NRCAN, GeoBase, IGN, Kadaster NL, Ordnance Survey, Esri Japan, METI, Esri China (Hong Kong), © OpenStreetMap contributors, and the GIS User Community`;
const PLACES_CREDIT = 'Esri, HERE, Garmin, © OpenStreetMap contributors, and the GIS user community';

/** Esri's place-name and boundary overlay (Reference/World_Boundaries_and_Places), to stack over imagery. */
export const esriLabels: BasemapTiles = { url: tiles('Reference/World_Boundaries_and_Places'), attribution: [POWERED, PLACES_CREDIT], maxZoom: 19, crossOrigin: 'anonymous' };

/**
 * Esri ArcGIS Online basemaps as `basemaps` entries (each also works as `basemap`): World_Imagery, World_Street_Map, World_Topo_Map, and
 * World_Imagery with the World_Boundaries_and_Places labels on top. Each carries the attribution Esri's service publishes. None is themed,
 * so dark mode never inverts them.
 *
 * These are Esri's services, used under Esri's terms (the Esri Master License Agreement and the ArcGIS Online terms of use), not under this
 * package's licence: the tiles load without an API key, but whether your use is allowed (commercial use, traffic, an ArcGIS account) is
 * between you and Esri. Esri asks for the attribution to stay visible and does not allow bulk tile download or offline caching from these
 * services. See https://goto.arcgisonline.com/maps/World_Imagery and the other services' pages.
 */
export const esriBasemaps = {
	imagery: { id: 'esri-imagery', layers: [{ url: tiles('World_Imagery'), attribution: [POWERED, IMAGERY_CREDIT], maxZoom: 19, crossOrigin: 'anonymous' }] },
	streets: { id: 'esri-streets', layers: [{ url: tiles('World_Street_Map'), attribution: [POWERED, STREETS_CREDIT], maxZoom: 19, crossOrigin: 'anonymous' }] },
	topo: { id: 'esri-topo', layers: [{ url: tiles('World_Topo_Map'), attribution: [POWERED, TOPO_CREDIT], maxZoom: 19, crossOrigin: 'anonymous' }] },
	hybrid: { id: 'esri-hybrid', layers: [{ url: tiles('World_Imagery'), attribution: [POWERED, IMAGERY_CREDIT], maxZoom: 19, crossOrigin: 'anonymous' }, esriLabels] }
} satisfies Record<string, BasemapOption & BasemapStack>;
