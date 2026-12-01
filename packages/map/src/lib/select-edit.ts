import type OLMap from 'ol/Map.js';
import { interactionsNow, loadInteractions } from './edit.js';
import type { GeoJSONFeature, MapDeleteRequest, MapEditEnd } from './types.js';

/**
 * @internal #316: direct editing of the selected feature (`editSelected`, or `editable` on a layer). Selecting a feature of an editable layer
 * attaches OpenLayers' Modify and Translate to that feature alone: a point is dragged, a line or polygon shows its vertices and a "+" at each
 * edge midpoint (drag a vertex to move it, a "+" to insert one, the body to move the whole shape; click a vertex to remove it). A press
 * anywhere else is the map's: it pans. The keyboard (`key`) moves the point or the active vertex, cycles the vertices and removes them.
 * Kept out of Map.svelte, like edit.ts: the component only says which feature is selected and whether its layer is editable.
 */

/** One line, or one ring of a polygon, as a reference into the geometry's own nested coordinate array. */
export type Part = { coords: number[][]; closed: boolean; min: number };

/** The lines and rings of a geometry's coordinates; nothing for a point or any other type (a point is moved whole). */
export function partsOf(type: string, c: any): Part[] {
	const line = (coords: number[][]): Part => ({ coords, closed: false, min: 2 });
	const ring = (coords: number[][]): Part => ({ coords, closed: true, min: 3 });
	if (type === 'LineString') return [line(c)];
	if (type === 'MultiLineString') return c.map(line);
	if (type === 'Polygon') return c.map(ring);
	if (type === 'MultiPolygon') return c.flat(1).map(ring);
	return [];
}

/** A geometry's coordinates; null for one without (a GeometryCollection). */
export const coordsOf = (g: any) => (typeof g.getCoordinates === 'function' ? g.getCoordinates() : null);

/** The real vertices of a part (a ring's closing coordinate repeats its first one). */
export const countOf = (p: Part) => p.coords.length - (p.closed ? 1 : 0);

/** Every vertex, in order: `[part, index]`. */
export function vertexList(parts: Part[]): [number, number][] {
	const out: [number, number][] = [];
	parts.forEach((p, k) => { for (let i = 0; i < countOf(p); i++) out.push([k, i]); });
	return out;
}

/** The midpoint of every edge (a ring's closing edge included). */
export function midpoints(parts: Part[]): number[][] {
	const out: number[][] = [];
	for (const { coords } of parts) for (let i = 0; i < coords.length - 1; i++) out.push([(coords[i][0] + coords[i + 1][0]) / 2, (coords[i][1] + coords[i + 1][1]) / 2]);
	return out;
}

/** Remove vertex `i` of `p` in place; false (and nothing changes) at the minimum: 2 for a line, 3 for a ring. */
export function removeVertex(p: Part, i: number): boolean {
	if (countOf(p) <= p.min) return false;
	p.coords.splice(i, 1);
	if (p.closed && i === 0) p.coords[p.coords.length - 1] = [...p.coords[0]];
	return true;
}

/** Move vertex `i` of `p` by `dx`, `dy` in place (a ring's first vertex takes its closing copy along). */
export function moveVertex(p: Part, i: number, dx: number, dy: number) {
	p.coords[i] = [p.coords[i][0] + dx, p.coords[i][1] + dy];
	if (p.closed && i === 0) p.coords[p.coords.length - 1] = [...p.coords[0]];
}

export type SelectEditLabels = {
	vertex: (n: number, total: number) => string;
	vertexRemoved: (left: number) => string;
	vertexMinimum: (min: number) => string;
	moved: string;
	changed: string;
	noVertex: string;
	deleteRequested: string;
};

export type SelectEditDeps = {
	map: OLMap;
	/** OpenLayers classes (the Map loads them lazily, so this module imports none). */
	ol: { Collection: any; VectorLayer: any; VectorSource: any; Feature: any; Style: any; CircleStyle: any; RegularShape: any; Fill: any; Stroke: any; MultiPoint: any; Point: any };
	/** Theme colours, read when a style is built (`restyle()` after a theme change). */
	tokens(): { primary: string; surface: string };
	labels: SelectEditLabels;
	toGeoJSON(f: any): GeoJSONFeature;
	announce(text: string): void;
	events(): { modifyend?: (e: MapEditEnd) => void; moveend?: (e: MapEditEnd) => void; deleterequest?: (e: MapDeleteRequest) => void };
	/** The feature changed shape or place (the popup follows it). */
	changed(f: any): void;
	/** #331: a vertex or body drag moved the feature (Modify's `modifystart`, Translate's `translating`), not a press alone. */
	dragstart(): void;
	/**
	 * #330: the drag is over: called after `modifyend` / `moveend` went to the app (so an edit it wrote back synchronously is in its data
	 * by now), or after the editor let go of a feature mid-drag. Data held back during the drag is applied here.
	 */
	idle(): void;
};

/** Pixels around a vertex or a "+" handle that a press or click takes as that handle. */
const TOL = 10;
/** A keyboard nudge, in pixels' worth of map units. */
const NUDGE = 5;

export function createSelectEditor(d: SelectEditDeps) {
	const { map, ol } = d;
	let cur: { f: any; layer: string | undefined; ints: any[]; overlay: any; unlisten: () => void } | undefined;
	let token = 0;
	/** The keyboard's vertex, an index into `vertexList`; -1: none. */
	let active = -1;
	/** Modify inserted a vertex on this press: the click that ends it must not remove that vertex again. */
	let inserted = false;
	/** #335: the press in progress selected the feature: its "+" handles were not on show, so this press inserts no vertex there. */
	let fresh = false;
	/** #330: a vertex or body drag is in progress (between Modify's or Translate's start and end events). */
	let dragging = false;
	let styleKey = '';
	let looks: { vertex: any; active: any; mid: any[] } | undefined;

	const geom = () => cur!.f.getGeometry();
	/** The parts of the edited geometry, over a fresh copy of its coordinates (written back with `commit`). */
	const read = () => { const g = geom(); const c = coordsOf(g); return { g, c, parts: partsOf(g.getType(), c) }; };
	const report = (previous: GeoJSONFeature['geometry']): MapEditEnd => {
		const f = cur!.f;
		return { features: [{ ...(f.getId() !== undefined && { id: f.getId() }), feature: d.toGeoJSON(f), olFeature: f, previous }], ...(cur!.layer !== undefined && { layer: cur!.layer }) };
	};
	const prevOf = () => d.toGeoJSON(cur!.f).geometry;
	const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

	function handles() {
		const t = d.tokens();
		const k = `${t.primary}|${t.surface}`;
		if (k !== styleKey || !looks) {
			styleKey = k;
			const { Style, CircleStyle, RegularShape, Fill, Stroke } = ol;
			looks = {
				vertex: new Style({ image: new CircleStyle({ radius: 5, fill: new Fill({ color: t.surface }), stroke: new Stroke({ color: t.primary, width: 2 }) }), zIndex: 2 }),
				active: new Style({ image: new CircleStyle({ radius: 7, fill: new Fill({ color: t.primary }), stroke: new Stroke({ color: t.surface, width: 2.5 }) }), zIndex: 3 }),
				mid: [
					new Style({ image: new CircleStyle({ radius: 6, fill: new Fill({ color: t.surface }), stroke: new Stroke({ color: t.primary, width: 1 }) }), zIndex: 1 }),
					new Style({ image: new RegularShape({ points: 4, radius: 4, radius2: 0, angle: 0, stroke: new Stroke({ color: t.primary, width: 2 }) }), zIndex: 1 })
				]
			};
		}
		return looks;
	}
	/** The overlay's look: every vertex as a handle (the active one stands out) and a "+" at each edge midpoint. Built at each render. */
	const overlayStyle = (f: any) => {
		const g = f.getGeometry();
		const parts = partsOf(g.getType(), coordsOf(g));
		const L = handles();
		const list = vertexList(parts);
		const pt = ([k, i]: [number, number]) => parts[k].coords[i];
		const out = [
			...L.mid.map((s) => { const c = s.clone(); c.setGeometry(new ol.MultiPoint(midpoints(parts))); return c; }),
			(() => { const s = L.vertex.clone(); s.setGeometry(new ol.MultiPoint(list.filter((_, n) => n !== active).map(pt))); return s; })()
		];
		if (list[active]) { const s = L.active.clone(); s.setGeometry(new ol.Point(pt(list[active]))); out.push(s); }
		return out;
	};

	const dist = (pixel: number[], c: number[]) => { const p = map.getPixelFromCoordinate(c); return Math.hypot(p[0] - pixel[0], p[1] - pixel[1]); };
	/** The vertex under `pixel` (`[part, index]`, as an index into `vertexList`), or -1. */
	const vertexAt = (pixel: number[]) => {
		if (!cur) return -1;
		const { parts } = read();
		const list = vertexList(parts);
		let best = -1, bd = TOL;
		list.forEach(([k, i], n) => { const dd = dist(pixel, parts[k].coords[i]); if (dd <= bd) { bd = dd; best = n; } });
		return best;
	};
	const midAt = (pixel: number[]) => !!cur && midpoints(read().parts).some((m) => dist(pixel, m) <= TOL);
	const onDown = () => { inserted = false; fresh = false; };
	const begin = () => { dragging = true; };
	/** The end of a drag, once its event reached the app. */
	const end = () => { dragging = false; d.idle(); };

	function detach() {
		token++;
		// a drag cut short (the selection changed) never sees its end event: what it held back is applied after this
		if (dragging) { dragging = false; queueMicrotask(d.idle); }
		if (!cur) return;
		for (const i of cur.ints) map.removeInteraction(i);
		cur.overlay.setMap(null);
		cur.unlisten();
		cur = undefined;
		active = -1;
	}

	function attach(f: any, layer: string | undefined, mods: { Modify: any; Translate: any }) {
		const g = f.getGeometry();
		const shaped = partsOf(g.getType(), coordsOf(g)).length > 0;
		const ints: any[] = [];
		// Translate first: Modify, added after it, sees a press first and keeps the presses on a handle (OpenLayers runs the last interaction first)
		const tr = new mods.Translate({ features: new ol.Collection([f]), hitTolerance: 6 });
		let before: GeoJSONFeature['geometry'] = null;
		tr.on('translatestart', () => { before = prevOf(); begin(); });
		tr.on('translating', () => d.dragstart());
		tr.on('translateend', () => {
			if (!same(before, prevOf())) { // not a press that moved nothing
				d.events().moveend?.(report(before));
				d.announce(d.labels.moved);
				d.changed(f);
			}
			end();
		});
		ints.push(tr);
		if (shaped) {
			const primary = (e: any) => e.originalEvent.isPrimary !== false && !e.originalEvent.button;
			const mod = new mods.Modify({
				features: new ol.Collection([f]),
				pixelTolerance: TOL,
				// only a press on a vertex or a "+" is Modify's: the rest of the shape is Translate's, the rest of the map pans
				// (#335: on the press that selected the shape, a "+" is not one yet: the body under it moves)
				condition: (e: any) => primary(e) && (vertexAt(e.pixel) >= 0 || (!fresh && midAt(e.pixel))),
				deleteCondition: () => false,
				// the overlay draws the handles; Modify's own pointer dot would suggest any edge point can be dragged
				style: () => undefined
			});
			let start: GeoJSONFeature['geometry'] = null;
			mod.on('modifystart', () => { start = prevOf(); inserted = true; begin(); d.dragstart(); });
			mod.on('modifyend', () => {
				if (!same(start, prevOf())) {
					d.events().modifyend?.(report(start));
					d.announce(d.labels.changed);
					d.changed(f);
				}
				end();
			});
			ints.push(mod);
		}
		for (const i of ints) map.addInteraction(i);
		const overlay = new ol.VectorLayer({ source: new ol.VectorSource(), style: overlayStyle, zIndex: 1000, updateWhileInteracting: true, updateWhileAnimating: true });
		const hf = new ol.Feature(g);
		if (shaped) overlay.getSource().addFeature(hf);
		overlay.setMap(map);
		// a new geometry object (the app's `setGeometry`) moves the handles to it
		const regeo = () => hf.setGeometry(f.getGeometry());
		f.on('change:geometry', regeo);
		const vp = map.getViewport()!;
		vp.addEventListener('pointerdown', onDown, true);
		cur = { f, layer, ints, overlay, unlisten: () => { f.un('change:geometry', regeo); vp.removeEventListener('pointerdown', onDown, true); } };
		active = -1;
	}

	/** Write the edited coordinates back, and report the change as `modifyend` (a vertex) or `moveend` (the whole feature). */
	function commit(previous: GeoJSONFeature['geometry'], kind: 'modifyend' | 'moveend', text: string) {
		d.events()[kind]?.(report(previous));
		d.announce(text);
		d.changed(cur!.f);
		cur!.overlay.changed();
	}

	/** Remove vertex `n` (of `vertexList`), or say why it cannot go. */
	function remove(n: number) {
		const before = prevOf();
		const { g, c, parts } = read();
		const [k, i] = vertexList(parts)[n];
		if (!removeVertex(parts[k], i)) { d.announce(d.labels.vertexMinimum(parts[k].min)); return; }
		g.setCoordinates(c);
		const total = vertexList(parts).length;
		if (active >= 0) active = Math.min(n, total - 1);
		commit(before, 'modifyend', d.labels.vertexRemoved(total));
	}

	return {
		/**
		 * The selection is `f` (in the layer `layer`, by its `id`; undefined for the map's own GeoJSON), and it is `editable` or not. The same
		 * feature keeps its interactions; another one, or none, detaches them.
		 */
		sync(f: any, layer: string | undefined, editable: boolean): void {
			if (!f || !editable) { detach(); return; }
			if (cur?.f === f) { cur!.layer = layer; return; }
			detach();
			// #335: synchronous once the classes are loaded, so a press that selected the feature is dragged by the Translate added here
			const now = interactionsNow();
			if (now) { attach(f, layer, now); return; }
			const t = token;
			void loadInteractions().then((mods) => { if (t === token) attach(f, layer, mods); });
		},
		/**
		 * OpenLayers' single click at `pixel`, before the Map takes it as a selection: a click on a vertex of the edited feature removes it
		 * (not below the minimum). True when the click was the editor's.
		 */
		click(pixel: number[]): boolean {
			if (!cur) return false;
			if (inserted) { inserted = false; return true; } // the lift of a press that inserted (or dragged) a vertex
			const n = vertexAt(pixel);
			if (n < 0) return false;
			active = -1;
			remove(n);
			return true;
		},
		/** The pointer is over a handle or the edited feature: the cursor shows it can be dragged. */
		hover(pixel: number[]): boolean {
			if (!cur) return false;
			return vertexAt(pixel) >= 0 || midAt(pixel) || map.forEachFeatureAtPixel(pixel, (x) => x === cur!.f, { hitTolerance: 6 }) === true;
		},
		/**
		 * The keyboard on the focused map: Alt+arrows move the active vertex (else the whole feature) by a few pixels; `[` and `]` pick the
		 * previous and next vertex; Delete or Backspace removes the active vertex, or asks the app to delete the feature (`ondeleterequest`);
		 * Escape lets go of the active vertex. True when the key was used.
		 */
		key(e: KeyboardEvent): boolean {
			if (!cur) return false;
			const { parts } = read();
			const list = vertexList(parts);
			const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] } as Record<string, number[]>)[e.key];
			const plain = !e.altKey && !e.ctrlKey && !e.metaKey;
			if (arrow && e.altKey) {
				const r = map.getView().getResolution()! * NUDGE * (e.shiftKey ? 4 : 1);
				const before = prevOf();
				if (list[active]) {
					const { g, c, parts: ps } = read();
					const [k, i] = list[active];
					moveVertex(ps[k], i, arrow[0] * r, arrow[1] * r);
					g.setCoordinates(c);
					commit(before, 'modifyend', d.labels.moved);
				} else {
					geom().translate(arrow[0] * r, arrow[1] * r);
					commit(before, 'moveend', d.labels.moved);
				}
			} else if (plain && (e.key === ']' || e.key === '[') && list.length) {
				const dir = e.key === ']' ? 1 : -1;
				active = active < 0 ? (dir > 0 ? 0 : list.length - 1) : (active + dir + list.length) % list.length;
				cur.overlay.changed();
				d.announce(d.labels.vertex(active + 1, list.length));
			} else if (plain && (e.key === 'Delete' || e.key === 'Backspace')) {
				if (list[active]) remove(active);
				else {
					const ev = d.events().deleterequest;
					if (!ev) return false;
					const f = cur.f;
					ev({ ...(cur.layer !== undefined && { layer: cur.layer }), ...(f.getId() !== undefined && { id: f.getId() }), feature: d.toGeoJSON(f), olFeature: f });
					d.announce(d.labels.deleteRequested);
				}
			} else if (e.key === 'Escape' && active >= 0) {
				active = -1;
				cur.overlay.changed();
				d.announce(d.labels.noVertex);
			} else return false;
			e.preventDefault();
			return true;
		},
		/** #335: the selection was made by the press in progress (its pointerdown): until the next press, a "+" handle inserts nothing. */
		pressSelected() { fresh = true; },
		/** #330: a vertex or body drag is in progress: the Map holds data replacements back until `idle`. */
		get dragging() { return dragging; },
		/** The theme changed: the handles take the new tokens. */
		restyle() { looks = undefined; cur?.overlay.changed(); },
		dispose() { detach(); }
	};
}
