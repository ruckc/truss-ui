import { ATTR_FONT, LINE_H, clampTo, endId, endX, entityGeom, fanOffsets, labelPlace, linkGeom, linkHit, outside, positive, union, type Anchor, type EntityGeom, type LinkGeom, type Measure } from './geometry.js';
import { SpatialIndex, contains } from './spatial.js';
import { chartScale, sameScale, validTime, type TimeScale } from './time.js';
import type { HitTarget, Id, LinkEnd, NetworkEntity, NetworkLink, Point, Rect, TimeAxis } from './types.js';

/**
 * Fields a running gesture shows instead of the document's (a drag's position, a resize's size, an event's times while a time is dragged,
 * a link end moved along a theme line).
 */
export type Override = Partial<Record<'x' | 'y' | 'width' | 'height' | 'size' | 'start' | 'end', number>> & { bends?: Point[]; from?: LinkEnd; to?: LinkEnd };

/** The least width of an event whose width comes from its time span (proportional axis) when its own width is not usable. */
export const EVENT_MIN_W = 180;

/** What a new `entities` / `links` value changed, by id. */
export type SyncResult = { added: Id[]; removed: Id[]; changed: Id[] };

const byRank = (a: { z?: number; id: Id }, b: { z?: number; id: Id }) => (a.z ?? 0) - (b.z ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The drawn state of a chart: the app's entities and links reconciled by id and object identity, their geometry (recomputed only for what
 * changed, and for the links attached to it), the gesture's overrides, and spatial indexes for culling and hit testing. It never changes the
 * document: overrides are shown on top of it.
 */
export class Scene {
	entities = new Map<Id, NetworkEntity>();
	links = new Map<Id, NetworkLink>();
	/** Entities in paint order (`z`, then id), theme lines first. */
	order: NetworkEntity[] = [];
	linkOrder: NetworkLink[] = [];
	private rank = new Map<Id, number>();
	private linkRank = new Map<Id, number>();
	eg = new Map<Id, EntityGeom>();
	/** Geometry of the links that can be drawn (both ends present); a dangling link has none. */
	lg = new Map<Id, LinkGeom>();
	/** Entity id → ids of the links that name it as an end. */
	adj = new Map<Id, Set<Id>>();
	themelines: Id[] = [];
	overrides = new Map<Id, Override>();
	/** Counts changes to what is drawn (documents, overrides, relayouts). */
	version = 0;
	/** Counts changes to the document's own geometry (new documents, relayouts), not a gesture's overrides. */
	docVersion = 0;
	/** Counts changes to which items have overrides (a gesture starting or ending), not their values. */
	liveKey = 0;
	private fan = new Map<Id, number>();
	private eIndex = new SpatialIndex();
	private lIndex = new SpatialIndex();
	private prevEntities: readonly NetworkEntity[] = [];
	private prevLinks: readonly NetworkLink[] = [];
	/** Reused per-frame buffers for culling (no allocation while panning or dragging). */
	private eFlags = new Uint8Array(0);
	private lFlags = new Uint8Array(0);
	private eOut: NetworkEntity[] = [];
	private lOut: NetworkLink[] = [];
	/** The time axis, and its mapping for the document's times (null without an axis). */
	axis: TimeAxis | null = null;
	time: TimeScale | null = null;
	/** While a time is dragged, the mapping stays as it was (a new earliest time would shift everything under the pointer). */
	/** Counts changes of the mapping (what the ruler's screen-reader text follows). */
	timeVersion = 0;
	/** Items carrying a time at the last sync (a change in it is a change of the times). */
	private timedCount = 0;
	private frozen = false;
	private stale = false;
	private warned = false;

	constructor(
		/** Text widths in chart units (the chart's font). */
		readonly measure: Measure,
		private format: (e: NetworkEntity & { kind: 'event' }) => string,
		/** Reports an unusable time once (the item is placed as untimed). */
		private warn: (message: string) => void = (m) => console.warn(m)
	) {}

	/** Sets the time axis (null for none) and lays out again whatever it places. */
	setAxis(axis: TimeAxis | null) {
		this.axis = axis && typeof axis === 'object' ? axis : null;
		if (this.retime(this.prevEntities, this.prevLinks, true)) this.relayout();
	}

	/**
	 * Recomputes the time mapping for a document; true when it places anything differently (the timed items are laid out again then). While
	 * frozen (a time is being dragged) it keeps the mapping and recomputes it when thawed.
	 */
	private retime(entities: readonly NetworkEntity[], links: readonly NetworkLink[], force = false): boolean {
		if (this.frozen && !force) {
			this.stale = true;
			return false;
		}
		this.stale = false;
		const prev = this.time;
		if (!this.axis) {
			this.time = null;
			if (prev) this.timeVersion++;
			return prev !== null;
		}
		const { scale: next, bad } = chartScale(this.axis, entities, links);
		if (bad.length && !this.warned) {
			this.warned = true;
			this.warn(`[truss-network] ${bad.length} item(s) carry a time that is not a finite epoch-millisecond value (first: ${JSON.stringify(bad[0])}); they are placed as untimed.`);
		}
		if (sameScale(prev, next)) return false;
		this.time = next;
		this.timeVersion++;
		return true;
	}

	/** Keeps the time mapping as it is (a time drag) or, thawed, brings it up to date with the document (laying out again what it moves). */
	freezeTime(on: boolean) {
		this.frozen = on;
		if (!on && this.stale && this.retime(this.prevEntities, this.prevLinks)) this.relayout();
	}

	/** Where a link end sits on a theme line: at its time on a time axis (`t` wins), else its `x`; undefined for the nearest point. */
	lineX(end: LinkEnd): number | undefined {
		if (typeof end === 'string') return undefined;
		if (this.time && validTime(end.t)) return this.time.x(end.t);
		return endX(end);
	}

	/**
	 * Whether a new document changes any time the mapping is built from (an event's or theme line's start or end, a link end's t, or the
	 * set of items carrying one): the mapping is not rebuilt otherwise. Compares with the objects of the last sync.
	 */
	private timesChanged(entities: readonly NetworkEntity[], links: readonly NetworkLink[]): boolean {
		let changed = false;
		let n = 0;
		const span = (e: NetworkEntity | undefined) => (e && (e.kind === 'event' || e.kind === 'themeline') ? e : undefined);
		for (const e of entities) {
			if (!e) continue;
			const a = span(e);
			if (a && (a.start !== undefined || a.end !== undefined)) n++;
			const p = this.entities.get(e.id);
			if (changed || p === e) continue;
			const b = span(p);
			if ((a || b) && (!a || !b || a.kind !== b.kind || a.start !== b.start || a.end !== b.end)) changed = true;
		}
		const ts = (l: NetworkLink | undefined) => (l ? [l.from, l.to].map((end) => (end && typeof end === 'object' ? end.t : undefined)) : [undefined, undefined]);
		for (const l of links) {
			if (!l) continue;
			const [a0, a1] = ts(l);
			if (a0 !== undefined || a1 !== undefined) n++;
			const p = this.links.get(l.id);
			if (changed || p === l) continue;
			const [b0, b1] = ts(p);
			if (a0 !== b0 || a1 !== b1) changed = true;
		}
		const out = changed || n !== this.timedCount;
		this.timedCount = n;
		return out;
	}

	/** Reconciles a new document. Unchanged objects keep their geometry; returns what changed. */
	sync(entities: readonly NetworkEntity[], links: readonly NetworkLink[]): SyncResult {
		const res: SyncResult = { added: [], removed: [], changed: [] };
		if (entities === this.prevEntities && links === this.prevLinks) return res;
		this.version++;
		const touched = new Set<Id>();
		// a new mapping moves every timed item (and the links at them): they count as touched
		const retimed = !!this.axis && this.timesChanged(entities, links) && this.retime(entities, links);
		if (retimed) for (const e of entities) if (e && typeof e.id === 'string' && (e.kind === 'event' || e.kind === 'themeline')) touched.add(e.id);
		if (entities !== this.prevEntities || touched.size) this.syncEntities(entities, res, touched);
		this.syncLinks(links, res, touched);
		this.prevEntities = entities;
		this.prevLinks = links;
		// the echo of a running gesture (only items it overrides changed) leaves the document's own picture as it was
		const echo = !res.added.length && !res.removed.length && res.changed.every((id) => this.overrides.has(id) && this.entities.has(id));
		if (!echo || retimed) this.docVersion++;
		return res;
	}

	/** Forgets everything (a document that could not be reconciled is then laid out from scratch). Overrides are kept. */
	reset() {
		const { overrides, axis, warned, warn } = this;
		Object.assign(this, new Scene(this.measure, this.format, warn));
		Object.assign(this, { overrides, axis, warned });
		this.docVersion = this.version = this.version + 1;
	}

	private syncEntities(list: readonly NetworkEntity[], res: SyncResult, touched: Set<Id>) {
		const next = new Map<Id, NetworkEntity>();
		for (const e of list) if (e && typeof e.id === 'string') next.set(e.id, e);
		for (const id of this.entities.keys()) {
			if (next.has(id)) continue;
			res.removed.push(id);
			touched.add(id);
			this.eg.delete(id);
			this.eIndex.delete(id);
			this.overrides.delete(id);
		}
		// the paint order is sorted again only when it can change: items came or went, or one changed its z or kind. A document that only
		// moved things (a drag's updates) keeps the order and swaps the objects in place.
		let resort = res.removed.length > 0;
		for (const [id, e] of next) {
			const prev = this.entities.get(id);
			if (prev === e) continue;
			(prev ? res.changed : res.added).push(id);
			if (!prev || prev.z !== e.z || prev.kind !== e.kind) resort = true;
			touched.add(id);
		}
		this.entities = next;
		for (const id of touched) if (next.has(id)) this.layoutEntity(id);
		if (!resort) {
			for (const id of touched) this.order[this.rank.get(id)!] = next.get(id)!;
			return;
		}
		this.order = [...next.values()].sort((a, b) => Number(b.kind === 'themeline') - Number(a.kind === 'themeline') || byRank(a, b));
		this.rank = new Map(this.order.map((e, i) => [e.id, i]));
		this.order.forEach((e, i) => this.eIndex.retag(e.id, i));
		this.themelines = this.order.filter((e) => e.kind === 'themeline').map((e) => e.id);
	}

	private syncLinks(list: readonly NetworkLink[], res: SyncResult, touched: Set<Id>) {
		const relayout = new Set<Id>();
		if (list !== this.prevLinks) {
			const next = new Map<Id, NetworkLink>();
			for (const l of list) if (l && typeof l.id === 'string') next.set(l.id, l);
			for (const id of this.links.keys()) {
				if (next.has(id)) continue;
				res.removed.push(id);
				this.dropLink(id);
			}
			let dirty = next.size !== this.links.size;
			for (const [id, l] of next) {
				const prev = this.links.get(id);
				if (prev === l) continue;
				dirty = true;
				(prev ? res.changed : res.added).push(id);
				if (prev) this.unlinkAdj(prev);
				this.linkAdj(l);
				relayout.add(id);
			}
			this.links = next;
			// order and fan offsets change only with the links themselves: a document that only moved entities keeps them
			if (dirty) {
				this.linkOrder = [...next.values()].sort(byRank);
				this.linkRank = new Map(this.linkOrder.map((l, i) => [l.id, i]));
				this.linkOrder.forEach((l, i) => this.lIndex.retag(l.id, i));
				const fan = fanOffsets(this.linkOrder);
				for (const [id, off] of fan) if (this.fan.get(id) !== off) relayout.add(id);
				this.fan = fan;
			}
		}
		for (const id of touched) for (const l of this.adj.get(id) ?? []) relayout.add(l);
		for (const id of relayout) this.layoutLink(id);
	}

	/** The entities a link names, once each (a self-loop names one). */
	private ends(l: NetworkLink): Id[] {
		const a = endId(l.from);
		const b = endId(l.to);
		return a === b ? [a] : [a, b];
	}
	private linkAdj(l: NetworkLink) {
		for (const id of this.ends(l)) {
			let s = this.adj.get(id);
			if (!s) this.adj.set(id, (s = new Set()));
			s.add(l.id);
		}
	}
	private unlinkAdj(l: NetworkLink) {
		for (const id of this.ends(l)) {
			const s = this.adj.get(id);
			if (!s) continue;
			s.delete(l.id);
			if (!s.size) this.adj.delete(id);
		}
	}
	private dropLink(id: Id) {
		this.unlinkAdj(this.links.get(id)!);
		this.lg.delete(id);
		this.lIndex.delete(id);
	}

	/** The entity as drawn: the document's, with the gesture's overrides on top. */
	shown(id: Id): NetworkEntity | undefined {
		const e = this.entities.get(id);
		const o = this.overrides.get(id);
		return e && o ? ({ ...e, ...o } as NetworkEntity) : e;
	}

	/**
	 * Whether an item is in the picture under `hidden` (`emphasis.hidden`): not hidden itself and, for a link, drawable with neither end hidden
	 * (an entity or a theme line). The one rule for the links layer, overlays, handles, keyboard focus and exports (#447). An unknown id is shown.
	 */
	isShown(id: Id, hidden: { has(id: Id): boolean }): boolean {
		if (hidden.has(id)) return false;
		const l = this.links.get(id);
		return !l || (this.lg.has(id) && !hidden.has(endId(l.from)) && !hidden.has(endId(l.to)));
	}

	private layoutEntity(id: Id) {
		let e = this.shown(id)!;
		let x = Number.isFinite(e.x) ? e.x : 0;
		let span: { x0?: number; x1?: number } | undefined;
		const time = this.time;
		if (time && e.kind === 'event' && validTime(e.start)) {
			// placed by its start; on a proportional axis as wide as its span, never narrower than its own width
			x = time.x(e.start);
			if (time.mode === 'proportional' && validTime(e.end)) {
				const w = positive(e.width, EVENT_MIN_W);
				const span = time.x(e.end) - x;
				if (span > w) e = { ...e, width: span };
			}
		} else if (time && e.kind === 'themeline') {
			span = {};
			if (validTime(e.start)) span.x0 = time.x(e.start);
			if (validTime(e.end)) span.x1 = time.x(e.end);
			if (span.x0 !== undefined && span.x1 !== undefined && span.x1 < span.x0) [span.x0, span.x1] = [span.x1, span.x0];
		}
		const g = entityGeom(e, { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(e.y) ? e.y : 0 }, this.measure, this.format, span);
		this.eg.set(id, g);
		if (e.kind === 'themeline') this.eIndex.delete(id);
		// the index keeps each item's paint order (a new item's is set once the order is sorted again)
		else this.eIndex.set(id, g.bounds, this.rank.get(id) ?? -1);
	}

	private anchor(end: NetworkLink['from']): Anchor | null {
		const id = endId(end);
		const g = this.eg.get(id);
		if (!g) return null;
		return { center: g.center, shape: g.shape, round: g.round, line: g.line ? { y: g.line.y, x: this.lineX(end), x0: g.line.x0, x1: g.line.x1 } : null, parts: outside(g) };
	}

	private layoutLink(id: Id) {
		const l = this.links.get(id);
		const shown = l && this.overrides.has(id) ? { ...l, ...this.overrides.get(id) } : l;
		const a = shown && this.anchor(shown.from);
		const b = shown && this.anchor(shown.to);
		if (!a || !b) {
			this.lg.delete(id);
			this.lIndex.delete(id);
			return;
		}
		const g = linkGeom(shown!, a, b, this.fan.get(id) ?? 0, endId(shown!.from) === endId(shown!.to));
		// the label's place: over a gap, or beside a short line and clear of the ends (painted over links), which culling and hits include
		const avoid = [a, b].flatMap((an) => (an.line ? [] : [an.shape, ...(an.parts ?? [])]));
		if (shown!.label) g.label = labelPlace(g, this.measure(shown!.label, ATTR_FONT), avoid);
		this.lg.set(id, g);
		const w = (shown!.width ?? 1.5) + 12;
		let box = { x: g.bbox.x - w, y: g.bbox.y - w, width: g.bbox.width + 2 * w, height: g.bbox.height + 2 * w };
		if (g.label) box = union(box, g.label);
		this.lIndex.set(id, box, this.linkRank.get(id) ?? -1);
	}

	/** Shows (or, with `null`, stops showing) a gesture's values for an entity or a link; its geometry and its links' follow. */
	override(id: Id, o: Override | null) {
		this.version++;
		if (this.overrides.has(id) !== !!o) this.liveKey++;
		if (o) this.overrides.set(id, o);
		else this.overrides.delete(id);
		if (this.links.has(id)) return this.layoutLink(id);
		if (!this.entities.has(id)) return;
		this.layoutEntity(id);
		for (const l of this.adj.get(id) ?? []) this.layoutLink(l);
	}

	/** Re-lays out everything (after fonts or the date format change). */
	relayout() {
		this.version++;
		this.docVersion++;
		for (const id of this.entities.keys()) this.layoutEntity(id);
		for (const id of this.links.keys()) this.layoutLink(id);
	}

	/**
	 * Entities that intersect `r` (theme lines always), in paint order, less those `skip` names. The array is reused by the next call: read it
	 * before calling again.
	 */
	visibleEntities(r: Rect, skip: (id: Id) => boolean = () => false): NetworkEntity[] {
		const n = this.order.length;
		if (this.eFlags.length < n) this.eFlags = new Uint8Array(n * 2);
		const flags = this.eFlags;
		flags.fill(0, 0, n);
		for (const id of this.themelines) flags[this.rank.get(id)!] = 1;
		this.eIndex.each(r, (_, rank) => (flags[rank] = 1));
		const out = this.eOut;
		out.length = 0;
		for (let i = 0; i < n; i++) if (flags[i] && !skip(this.order[i].id)) out.push(this.order[i]);
		return out;
	}

	/** Drawable links that intersect `r`, in paint order, less those `skip` names (the array is reused, as for `visibleEntities`). */
	visibleLinks(r: Rect, skip: (l: NetworkLink) => boolean = () => false): NetworkLink[] {
		const n = this.linkOrder.length;
		if (this.lFlags.length < n) this.lFlags = new Uint8Array(n * 2);
		const flags = this.lFlags;
		flags.fill(0, 0, n);
		this.lIndex.each(r, (_, rank) => (flags[rank] = 1));
		const out = this.lOut;
		out.length = 0;
		for (let i = 0; i < n; i++) if (flags[i] && !skip(this.linkOrder[i])) out.push(this.linkOrder[i]);
		return out;
	}

	/**
	 * The items a gesture shows somewhere else than the document, in paint order: the overridden entities, and the drawable links that are
	 * overridden or end at an overridden entity. Its cost follows the overrides, not the size of the chart.
	 */
	liveItems(): { entities: NetworkEntity[]; links: NetworkLink[] } {
		const es = new Set<Id>();
		const ls = new Set<Id>();
		for (const id of this.overrides.keys()) {
			if (this.links.has(id)) ls.add(id);
			else if (this.entities.has(id)) {
				es.add(id);
				for (const l of this.adj.get(id) ?? []) ls.add(l);
			}
		}
		const entities = [...es].sort((a, b) => this.rank.get(a)! - this.rank.get(b)!).map((id) => this.entities.get(id)!);
		const links = [...ls].filter((id) => this.lg.has(id)).sort((a, b) => this.linkRank.get(a)! - this.linkRank.get(b)!).map((id) => this.links.get(id)!);
		return { entities, links };
	}

	/** Whether both ends of a link are present (a dangling link is not drawn, hit or listed). */
	drawable(id: Id) {
		return this.lg.has(id);
	}

	/**
	 * What is under a chart point: the topmost entity, else the nearest link within `tol` chart units, else a theme line, else the background.
	 * `skip` leaves out hidden items.
	 */
	hit(p: Point, tol: number, skip: (id: Id) => boolean): HitTarget {
		const box = { x: p.x - tol, y: p.y - tol, width: 2 * tol, height: 2 * tol };
		let top: Id | null = null;
		for (const id of this.eIndex.query(box)) {
			if (skip(id) || !contains(this.eg.get(id)!.bounds, p)) continue;
			if (top === null || this.rank.get(id)! > this.rank.get(top)!) top = id;
		}
		if (top !== null) return { type: 'entity', id: top };
		let link: { id: Id; dist: number; segment: number } | null = null;
		for (const id of this.lIndex.query(box)) {
			const l = this.links.get(id)!;
			if (skip(id) || skip(endId(l.from)) || skip(endId(l.to))) continue;
			const g = this.lg.get(id)!;
			// the label counts as the link (a click on it selects it; a slow second click edits it)
			const h = g.label && contains(g.label, p) ? { dist: 0, segment: 0 } : linkHit(g, p);
			if (h.dist <= Math.max(tol, (l.width ?? 1.5) / 2) && (!link || h.dist < link.dist)) link = { id, ...h };
		}
		if (link) return { type: 'link', id: link.id, segment: link.segment };
		for (const id of [...this.themelines].reverse()) {
			if (skip(id)) continue;
			const g = this.eg.get(id)!;
			const line = g.line!;
			if (p.x < (line.x0 ?? -Infinity) - tol || p.x > (line.x1 ?? Infinity) + tol) continue;
			if (Math.abs(p.y - line.y) <= Math.max(tol, line.width / 2)) return { type: 'themeline', id, at: this.lineAt(id, p.x) };
		}
		return { type: 'background' };
	}

	/** A point on a theme line, as a hit target reports it: its x (kept within the line), and its time on a time axis (whole milliseconds). */
	lineAt(id: Id, x: number): { x: number; t?: number } {
		const line = this.eg.get(id)?.line;
		const at = clampTo(x, line?.x0, line?.x1);
		const t = this.time?.t(at);
		return this.time && validTime(t) ? { x: at, t: Math.round(t) } : { x: at };
	}

	/** Entities (not theme lines) whose shape lies inside `r`, and drawable links with both ends inside it: a marquee selection. */
	inRect(r: Rect, skip: (id: Id) => boolean): Id[] {
		const inside = (b: Rect) => b.x >= r.x && b.y >= r.y && b.x + b.width <= r.x + r.width && b.y + b.height <= r.y + r.height;
		const ids = [...this.eIndex.query(r)].filter((id) => !skip(id) && inside(this.eg.get(id)!.shape));
		const set = new Set(ids);
		const links = [...this.lIndex.query(r)].filter((id) => !skip(id) && set.has(endId(this.links.get(id)!.from)) && set.has(endId(this.links.get(id)!.to)));
		return [...ids.sort((a, b) => this.rank.get(a)! - this.rank.get(b)!), ...links.sort()];
	}

	/**
	 * The items a scope covers, in paint order: the shown entities among `ids` (every one when null) and the drawable links between them.
	 * What `fit` shows and what an `all` or `selection` export draws (truss-ui#461): one scope for both.
	 */
	scope(ids: Iterable<Id> | null, skip: (id: Id) => boolean): { entities: NetworkEntity[]; links: NetworkLink[] } {
		const want = ids ? new Set(ids) : null;
		const entities = this.order.filter((e) => (!want || want.has(e.id)) && !skip(e.id) && this.eg.has(e.id));
		const set = new Set(entities.map((e) => e.id));
		const links = this.linkOrder.filter((l) => this.lg.has(l.id) && !skip(l.id) && set.has(endId(l.from)) && set.has(endId(l.to)));
		return { entities, links };
	}

	/**
	 * The box around items as they are drawn (truss-ui#461): entity bounds (labels and rows included), and each link's path (curves, bends and
	 * loops) with room for its stroke and arrowheads, and its label where it is drawn. A theme line counts by its y and its label (at the left
	 * edge) by its width; a bounded one (time axis) by its ends too. Null when there are no items. `fit` and the exports both measure with it.
	 */
	bounds(entities: readonly NetworkEntity[], links: readonly NetworkLink[]): Rect | null {
		if (!entities.length && !links.length) return null;
		let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
		const add = (r: Rect) => {
			x0 = Math.min(x0, r.x);
			y0 = Math.min(y0, r.y);
			x1 = Math.max(x1, r.x + r.width);
			y1 = Math.max(y1, r.y + r.height);
		};
		let lineLabel = 0;
		const lines: Rect[] = [];
		for (const e of entities) {
			const g = this.eg.get(e.id)!;
			if (!g.line) add(g.bounds);
			else {
				lines.push({ x: 0, y: g.line.y - g.line.width / 2 - 4 - LINE_H, width: 0, height: LINE_H + 4 + g.line.width });
				const label = (g.label?.width ?? 0) + ((e as NetworkEntity & { kind: 'themeline' }).icon ? 18 : 0);
				lineLabel = Math.max(lineLabel, label);
				for (const v of [g.line.x0, g.line.x1]) if (v !== undefined) add({ x: v, y: g.line.y, width: 0, height: 0 });
				// a bounded line's label starts 8 units into the line, wherever that is
				if (g.line.x0 !== undefined) add({ x: g.line.x0, y: g.line.y, width: 8 + label, height: 0 });
			}
		}
		for (const l of links) {
			const g = this.lg.get(l.id)!;
			const head = l.direction && l.direction !== 'none' ? 7 + Math.max(0.5, l.width ?? 1.5) * 2 : Math.max(0.5, l.width ?? 1.5);
			add({ x: g.bbox.x - head, y: g.bbox.y - head, width: g.bbox.width + 2 * head, height: g.bbox.height + 2 * head });
			// the label where the scene placed it (clear of the ends' shapes)
			if (g.label) add(g.label);
		}
		if (x0 === Infinity) [x0, x1] = [0, 0];
		for (const r of lines) add({ ...r, x: x0 });
		x1 = Math.max(x1, x0 + lineLabel);
		return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
	}

	/**
	 * The box `fit` shows: the scope of `ids` (every shown entity when null) with the links between them, as an export of the same items
	 * measures it, and any link named in `ids` as well. Null when none of it is drawn.
	 */
	extent(ids: Iterable<Id> | null, skip: (id: Id) => boolean): Rect | null {
		const list = ids ? [...ids] : null;
		const s = this.scope(list, skip);
		if (list) {
			const have = new Set(s.links.map((l) => l.id));
			for (const id of list) {
				const l = this.links.get(id);
				if (l && !have.has(id) && this.lg.has(id) && !skip(id)) {
					have.add(id);
					s.links.push(l);
				}
			}
		}
		return this.bounds(s.entities, s.links);
	}
}
