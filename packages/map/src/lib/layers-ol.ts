/**
 * #302: the `layers` prop. Keeps one OpenLayers vector layer per `MapLayer` in step with the list: adds, removes and updates only what
 * changed, loads bbox `loader` layers as the view moves, and styles every feature with `createFeatureStyle`. Loaded lazily by the Map.
 */
import type OLMap from 'ol/Map.js';
import VectorLayer from 'ol/layer/Vector.js';
import VectorSource from 'ol/source/Vector.js';
import GeoJSON from 'ol/format/GeoJSON.js';
import type { FeatureLike } from 'ol/Feature.js';
import { transformExtent } from 'ol/proj.js';
import { containsExtent } from 'ol/extent.js';
import { createFeatureStyle, type FeatureStyleFunction, type MapTokens } from './ol-style.js';
import type { Compiled, MapRenderOrder, MapStyle, Props } from './style.js';
import type { MapLayer, MapLayerData } from './types.js';

type Entry = {
	spec: MapLayer;
	layer: VectorLayer<VectorSource>;
	own: VectorSource;
	style: FeatureStyleFunction;
	/** lon/lat box the last loader answer covered, and whether it was truncated */
	loaded?: number[];
	truncated: boolean;
	abort?: AbortController;
	/** #379: the compiled `size` and `color` of a data-driven `style` */
	look?: Compiled;
	/** the `renderOrder` applied */
	order?: MapRenderOrder;
	/** stops listening to the source */
	unlisten: () => void;
};

export type LayerHost = {
	map: OLMap;
	tokens: () => Partial<MapTokens>;
	/** Whether a feature of this layer is the selected one. */
	selected: (layer: VectorLayer<VectorSource>, f: FeatureLike) => boolean;
	/** Labels drawn at this resolution (`labelMinZoom`). */
	labels: (resolution: number) => boolean;
	/** A layer (or the selected feature in it) went away: the Map rechecks its selection. */
	changed: () => void;
	/** #379: the data or the spec of a layer with a data-driven `style` changed: the Map compiles `styles()` again and hands each to `look()`. */
	compile: () => void;
};

const fmt = new GeoJSON();
const DEBOUNCE = 250;

/** GeoJSON (lon/lat) to features with ids: the GeoJSON `id`, else `properties.id`, else the index. */
export function readGeo(data: object) {
	const fs = fmt.readFeatures(Array.isArray(data) ? { type: 'FeatureCollection', features: data } : data, { featureProjection: 'EPSG:3857' });
	fs.forEach((f, i) => { if (f.getId() === undefined) f.setId(String(f.get('id') ?? i)); });
	return fs;
}

/** A lon/lat box `pad` larger on each side, clamped to the world. */
export function padBox(ext: number[], pad: number): [number, number, number, number] {
	const w = (ext[2] - ext[0]) * pad, h = (ext[3] - ext[1]) * pad;
	return [Math.max(-180, ext[0] - w), Math.max(-90, ext[1] - h), Math.min(180, ext[2] + w), Math.min(90, ext[3] + h)];
}

/** The data-driven part of a layer's style, if it has one. */
const dataStyle = (l: MapLayer): MapStyle | undefined => {
	const s = l.style;
	return s && typeof s === 'object' && (s.size !== undefined || s.color !== undefined) ? s : undefined;
};

const uid = (f: FeatureLike) => Number((f as unknown as { ol_uid?: string }).ol_uid);
/** A geometry's area in the map's projection: 0 for points and lines. */
function areaOf(g: any): number {
	if (!g) return 0;
	if (typeof g.getArea === 'function') return g.getArea();
	if (typeof g.getGeometriesArray === 'function') return g.getGeometriesArray().reduce((t: number, x: any) => t + areaOf(x), 0);
	return 0;
}
/** #379: a `renderOrder` as OpenLayers' feature comparator (which also orders its hit detection); ties keep the order the features were added in. */
export function orderFn(r: MapRenderOrder | undefined): ((a: FeatureLike, b: FeatureLike) => number) | undefined {
	if (!r) return undefined;
	if (typeof r === 'function') return (a, b) => r(a.getProperties(), b.getProperties()) || uid(a) - uid(b);
	// the area is computed once per geometry state (an edit bumps the revision)
	const areas = new WeakMap<object, { rev: number; area: number }>();
	const area = (f: FeatureLike) => {
		const g: any = f.getGeometry();
		if (!g) return 0;
		const rev = g.getRevision?.() ?? 0;
		let c = areas.get(g);
		if (!c || c.rev !== rev) areas.set(g, (c = { rev, area: areaOf(g) }));
		return c.area;
	};
	return (a, b) => area(b) - area(a) || uid(a) - uid(b);
}

export class LayerManager {
	#host: LayerHost;
	#entries = new Map<string, Entry>();
	#timer: ReturnType<typeof setTimeout> | undefined;
	#stale = false;
	#dead = false;
	#onMove = () => { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.#loadAll(), DEBOUNCE); };

	constructor(host: LayerHost) {
		this.#host = host;
		host.map.on('moveend', this.#onMove);
	}

	/** The OpenLayers layer of an entry. */
	layer(id: string) { return this.#entries.get(id)?.layer; }
	/** Whether an OpenLayers layer is one of ours. */
	owns(l: unknown) { for (const e of this.#entries.values()) if (e.layer === l) return true; return false; }

	/** Apply the list: remove what left, create what is new, update only what changed. */
	sync(list: MapLayer[]) {
		const ids = new Set(list.map((l) => l.id));
		let gone = false;
		for (const [id, e] of this.#entries) if (!ids.has(id)) { this.#drop(e); this.#entries.delete(id); gone = true; }
		list.forEach((spec, i) => {
			const e = this.#entries.get(spec.id);
			if (e) this.#update(e, spec, i);
			else this.#entries.set(spec.id, this.#create(spec, i));
		});
		this.#flush();
		if (gone) this.#host.changed();
	}

	/** #379: the layers with a data-driven style, with their features' properties. */
	styles(): { id: string; style: MapStyle; rows: Props[] }[] {
		return [...this.#entries.values()].flatMap((e) => {
			const style = dataStyle(e.spec);
			return style ? [{ id: e.spec.id, style, rows: this.#source(e).getFeatures().map((f) => f.getProperties()) }] : [];
		});
	}
	/** The compiled style of a layer `styles()` listed. */
	look(id: string, c: Compiled) { const e = this.#entries.get(id); if (e) { e.look = c; e.layer.changed(); } }

	#flush() { if (this.#stale && !this.#dead) { this.#stale = false; this.#host.compile(); } }
	/** Features came or went: their scales are found again before the next frame, once however many they are. */
	#data(e: Entry) {
		if (!dataStyle(e.spec) || this.#stale) return;
		this.#stale = true;
		queueMicrotask(() => this.#flush());
	}
	#listen(e: Entry) {
		e.unlisten?.();
		const src: any = this.#source(e), on = () => this.#data(e), types = ['addfeature', 'removefeature', 'clear'] as const;
		for (const t of types) src.on(t, on);
		e.unlisten = () => { for (const t of types) src.un(t, on); };
	}

	/** New theme tokens or label zoom: drop the cached styles and redraw. */
	restyle() { for (const e of this.#entries.values()) { e.style.reset(); e.layer.changed(); } }
	/** The selection moved: redraw (cached styles carry the selection in their key). */
	redraw() { for (const e of this.#entries.values()) e.layer.changed(); }

	/** Load a loader layer again now. */
	reload(id: string) { const e = this.#entries.get(id); if (e) { e.loaded = undefined; void this.#load(e); } }

	destroy() {
		this.#dead = true;
		clearTimeout(this.#timer);
		this.#host.map.un('moveend', this.#onMove);
		for (const e of this.#entries.values()) this.#drop(e);
		this.#entries.clear();
	}

	#create(spec: MapLayer, i: number): Entry {
		const own = new VectorSource();
		const entry = { spec: { ...spec }, own, truncated: false } as Entry;
		entry.style = this.#styleOf(entry);
		entry.layer = new VectorLayer({ source: spec.source ?? own, style: entry.style, declutter: spec.declutter ?? false, properties: { id: spec.id, trussLayer: true } });
		this.#apply(entry, spec, i);
		if (spec.geojson) own.addFeatures(readGeo(spec.geojson));
		this.#listen(entry);
		if (dataStyle(spec)) this.#stale = true;
		this.#host.map.addLayer(entry.layer);
		if (spec.loader) void this.#load(entry);
		return entry;
	}

	#update(e: Entry, spec: MapLayer, i: number) {
		const was = e.spec;
		e.spec = { ...spec }; // a copy: a `$state` entry changed in place still differs from what was applied
		if (dataStyle(spec) ? spec.style !== was.style || spec.source !== was.source || spec.geojson !== was.geojson : dataStyle(was)) this.#stale = true;
		if (!dataStyle(spec)) e.look = undefined;
		if (spec.source !== was.source) { e.layer.setSource(spec.source ?? e.own); this.#listen(e); }
		if (spec.geojson !== was.geojson) { e.own.clear(true); if (spec.geojson) e.own.addFeatures(readGeo(spec.geojson)); e.own.changed(); this.#host.changed(); }
		// simplestyle is read when the style function is built, so a change rebuilds it; a new `style` only drops the cached looks
		if (spec.simplestyle !== was.simplestyle) { e.style = this.#styleOf(e); e.layer.setStyle(e.style); }
		else if (spec.style !== was.style) { e.style.reset(); e.layer.changed(); }
		this.#apply(e, spec, i);
		if (spec.loader && (spec.loader !== was.loader || (spec.visible !== false && was.visible === false))) { if (spec.loader !== was.loader) e.loaded = undefined; void this.#load(e); }
		if (!spec.loader && was.loader) { e.abort?.abort(); e.loaded = undefined; }
	}

	#styleOf(e: Entry) {
		return createFeatureStyle({
			style: (p, f) => {
				const s = e.spec.style;
				if (typeof s === 'function' || !s || !e.look) return typeof s === 'function' ? s(p, f) : s;
				// #379: the scales give the base colour and radius; the layer's own fields, then the feature's, win over them
				const { size, color, ...rest } = s;
				const c = e.look.color?.(p);
				if (f.type !== 'Point' && f.type !== 'MultiPoint') return { ...rest, fill: rest.fill ?? c, stroke: rest.stroke ?? c };
				return { ...rest, fill: rest.fill ?? c, radius: rest.radius ?? e.look.size?.(p) };
			},
			simplestyle: e.spec.simplestyle,
			selected: (f) => this.#host.selected(e.layer, f),
			tokens: this.#host.tokens,
			labels: this.#host.labels
		});
	}

	#apply(e: Entry, spec: MapLayer, i: number) {
		// OpenLayers' setters only fire a change (and a redraw) when the value differs
		const l = e.layer;
		l.setVisible(spec.visible !== false);
		l.setZIndex(spec.zIndex ?? 30 + i);
		l.setOpacity(spec.opacity ?? 1);
		if (e.order !== spec.renderOrder) { e.order = spec.renderOrder; l.setRenderOrder(orderFn(spec.renderOrder) as any); l.changed(); }
		l.set('trussInteractive', spec.interactive !== false);
		l.set('trussPopup', spec.popup !== false);
		l.set('label', spec.label);
		l.set('trussEditable', spec.editable);
	}

	#drop(e: Entry) {
		e.abort?.abort();
		e.unlisten();
		if (dataStyle(e.spec)) this.#stale = true;
		this.#host.map.removeLayer(e.layer);
		e.style.reset();
	}

	#loadAll() { for (const e of this.#entries.values()) if (e.spec.loader) void this.#load(e); }

	async #load(e: Entry) {
		const loader = e.spec.loader;
		const map = this.#host.map;
		const size = map.getSize();
		if (!loader || e.spec.visible === false || !size || !size[0] || !size[1]) return;
		const view = transformExtent(map.getView().calculateExtent(size), 'EPSG:3857', 'EPSG:4326');
		if (e.loaded && !e.truncated && containsExtent(e.loaded, padBox(view, 0))) return;
		e.abort?.abort();
		const ac = (e.abort = new AbortController());
		const bbox = padBox(view, 0.25);
		const report = e.spec.onload;
		report?.({ loading: true, count: this.#source(e).getFeatures().length, truncated: e.truncated });
		try {
			const r = await loader({ bbox, zoom: map.getView().getZoom() ?? 0, signal: ac.signal });
			if (ac.signal.aborted || e.abort !== ac) return;
			const data: MapLayerData | null | undefined = r;
			const wrapped = !!data && 'geojson' in data;
			const geo = wrapped ? (data as { geojson: object }).geojson : (data as object | null | undefined);
			const fs = geo ? readGeo(geo) : [];
			const src = this.#source(e);
			src.clear(true);
			src.addFeatures(fs);
			src.changed();
			e.loaded = bbox;
			e.truncated = wrapped && !!(data as { truncated?: boolean }).truncated;
			this.#host.changed();
			report?.({ loading: false, count: fs.length, truncated: e.truncated });
		} catch (err) {
			if (ac.signal.aborted || e.abort !== ac) return;
			report?.({ loading: false, count: this.#source(e).getFeatures().length, truncated: e.truncated, error: err instanceof Error ? err.message : String(err) });
		}
	}

	#source(e: Entry) { return (e.layer.getSource() ?? e.own) as VectorSource; }
}
