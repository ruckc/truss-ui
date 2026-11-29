import type OLMap from 'ol/Map.js';
import type { GeoJSONFeature, MapDrawEnd, MapDrawMode, MapEditEnd } from './types.js';

/**
 * @internal Drawing and editing for the Map (#303): OpenLayers' Draw, Modify, Translate and Snap, loaded on first use.
 * The target is a vector layer found by its `id` property (`editLayer`, an app layer or, later, a `layers` entry of #302), or the
 * Map's own GeoJSON layer. Kept out of Map.svelte so the component only wires props to it.
 */
export type EditDeps = {
	map: OLMap;
	/** The Map's own GeoJSON layer: the target without `editLayer`. */
	own: any;
	/** A vector layer by its `id` property. */
	find(id: string): any;
	/** The sketch style (themed; read at each call). */
	style: () => any;
	toGeoJSON(f: any): GeoJSONFeature;
	/** The current callbacks (props can change after the editor was created). */
	events(): { drawend?: (e: MapDrawEnd) => void; modifyend?: (e: MapEditEnd) => void; moveend?: (e: MapEditEnd) => void };
};

export const isDrawMode = (m: MapDrawMode | null | undefined): m is 'Point' | 'LineString' | 'Polygon' => m === 'Point' || m === 'LineString' || m === 'Polygon';

/** Real vertices of a sketch (the last coordinate follows the pointer; a polygon's ring is closed back to its first vertex as well). */
export function sketchVertices(type: string, coords: any): number {
	return type === 'Polygon' ? Math.max(0, coords[0].length - 2) : coords.length - 1;
}

export function createEditor(d: EditDeps) {
	let mode: MapDrawMode | null = null;
	let ints: any[] = [];
	let draw: any;
	let sketch: any;
	let token = 0;
	let unwait: (() => void) | undefined;

	const teardown = () => {
		for (const i of ints) d.map.removeInteraction(i);
		ints = []; draw = undefined; sketch = undefined;
		unwait?.(); unwait = undefined;
	};

	/** Switch to `m` on the layer `layer` (`undefined`: the Map's own GeoJSON); `null` stops. A layer that is not on the map yet is waited for. */
	async function set(m: MapDrawMode | null, layer: string | undefined, snap: boolean): Promise<void> {
		const t = ++token;
		teardown();
		mode = m;
		if (!m) return;
		const l = layer === undefined ? d.own : d.find(layer);
		if (!l) {
			// a layer the app adds a moment later (created, then added in its own effect): start once it is there
			const coll = d.map.getLayers();
			const on = () => { if (d.find(layer!)) void set(m, layer, snap); };
			coll.on('add', on);
			unwait = () => coll.un('add', on);
			return;
		}
		const [{ default: Draw }, { default: Modify }, { default: Translate }, { default: Snap }] = await Promise.all([
			import('ol/interaction/Draw.js'), import('ol/interaction/Modify.js'), import('ol/interaction/Translate.js'), import('ol/interaction/Snap.js')
		]);
		if (t !== token) return;
		const source = l.getSource();
		const tag = layer === undefined ? {} : { layer };
		const report = (fs: any[]) => fs.map((f) => ({ ...(f.getId() !== undefined && { id: f.getId() }), feature: d.toGeoJSON(f), olFeature: f }));
		if (isDrawMode(m)) {
			// with an editLayer the drawn feature goes into its source; without one it is only reported (the app adds it to `geojson`)
			draw = new Draw({ ...(layer !== undefined && { source }), type: m, style: d.style });
			draw.on('drawstart', (e: any) => { sketch = e.feature; });
			draw.on('drawabort', () => { sketch = undefined; });
			draw.on('drawend', (e: any) => { sketch = undefined; d.events().drawend?.({ feature: d.toGeoJSON(e.feature), olFeature: e.feature, ...tag }); });
			ints.push(draw);
		} else if (m === 'modify') {
			const mod = new Modify({ source, style: d.style });
			mod.on('modifyend', (e: any) => d.events().modifyend?.({ features: report(e.features.getArray()), ...tag }));
			ints.push(mod);
		} else {
			const tr = new Translate({ layers: [l], hitTolerance: 6 });
			tr.on('translateend', (e: any) => d.events().moveend?.({ features: report(e.features.getArray()), ...tag }));
			ints.push(tr);
		}
		// Snap goes last, so it sees the pointer before the interactions above
		if (snap) ints.push(new Snap({ source }));
		for (const i of ints) d.map.addInteraction(i);
	}

	const enough = () => {
		const g = sketch?.getGeometry();
		return !!g && sketchVertices(g.getType(), g.getCoordinates()) >= (mode === 'Polygon' ? 3 : 2);
	};
	const finish = () => { if (draw && sketch && enough()) draw.finishDrawing(); };
	const abort = () => { draw?.abortDrawing(); };
	const undo = () => { if (sketch) draw.removeLastPoint(); };
	/** Add a vertex at `at` (map coordinates), from the keyboard: a point is placed at once, a line or polygon grows. */
	const add = (at: number[]) => {
		draw.appendCoordinates([at]);
		if (mode === 'Point') draw.finishDrawing();
	};

	return {
		set,
		finish, abort, undo,
		/** Whether a draw mode (point, line, polygon) is active. */
		get drawing() { return !!draw; },
		/**
		 * The keyboard on the focused map while drawing: Space adds a vertex at the map centre (`center`), Enter finishes (or places a point),
		 * Backspace removes the last vertex, Escape drops the sketch. Returns whether the key was used.
		 */
		key(e: KeyboardEvent, center: number[]): boolean {
			if (!draw) return false;
			if (e.key === ' ' || (e.key === 'Enter' && mode === 'Point')) add(center);
			else if (e.key === 'Enter') finish();
			else if (e.key === 'Backspace' && sketch) undo();
			else if (e.key === 'Escape' && sketch) abort();
			else return false;
			e.preventDefault();
			return true;
		},
		/** The theme changed: redraw the sketch and the vertex handles (their style reads the tokens when drawn). */
		restyle() { for (const i of ints) i.getOverlay?.().changed(); },
		dispose() { token++; teardown(); mode = null; }
	};
}
