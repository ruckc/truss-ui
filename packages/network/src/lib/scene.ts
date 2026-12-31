import { endId, endX, entityGeom, fanOffsets, linkGeom, linkHit, type Anchor, type EntityGeom, type LinkGeom, type Measure } from './geometry.js';
import { SpatialIndex, contains } from './spatial.js';
import type { HitTarget, Id, NetworkEntity, NetworkLink, Point, Rect } from './types.js';

/** Fields a running gesture shows instead of the document's (a drag's position, a resize's size). */
export type Override = Partial<Record<'x' | 'y' | 'width' | 'height' | 'size', number>> & { bends?: Point[] };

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
	private fan = new Map<Id, number>();
	private eIndex = new SpatialIndex();
	private lIndex = new SpatialIndex();
	private prevEntities: readonly NetworkEntity[] = [];
	private prevLinks: readonly NetworkLink[] = [];

	constructor(
		private measure: Measure,
		private format: (e: NetworkEntity & { kind: 'event' }) => string
	) {}

	/** Reconciles a new document. Unchanged objects keep their geometry; returns what changed. */
	sync(entities: readonly NetworkEntity[], links: readonly NetworkLink[]): SyncResult {
		const res: SyncResult = { added: [], removed: [], changed: [] };
		if (entities === this.prevEntities && links === this.prevLinks) return res;
		this.version++;
		const touched = new Set<Id>();
		if (entities !== this.prevEntities) this.syncEntities(entities, res, touched);
		this.syncLinks(links, res, touched);
		this.prevEntities = entities;
		this.prevLinks = links;
		return res;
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
		for (const [id, e] of next) {
			const prev = this.entities.get(id);
			if (prev === e) continue;
			(prev ? res.changed : res.added).push(id);
			touched.add(id);
		}
		this.entities = next;
		for (const id of touched) if (next.has(id)) this.layoutEntity(id);
		this.order = [...next.values()].sort((a, b) => Number(b.kind === 'themeline') - Number(a.kind === 'themeline') || byRank(a, b));
		this.rank = new Map(this.order.map((e, i) => [e.id, i]));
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
			for (const [id, l] of next) {
				const prev = this.links.get(id);
				if (prev === l) continue;
				(prev ? res.changed : res.added).push(id);
				if (prev) this.unlinkAdj(prev);
				this.linkAdj(l);
				relayout.add(id);
			}
			this.links = next;
			this.linkOrder = [...next.values()].sort(byRank);
			this.linkRank = new Map(this.linkOrder.map((l, i) => [l.id, i]));
			const fan = fanOffsets(this.linkOrder);
			for (const [id, off] of fan) if (this.fan.get(id) !== off) relayout.add(id);
			this.fan = fan;
		}
		for (const id of touched) for (const l of this.adj.get(id) ?? []) relayout.add(l);
		for (const id of relayout) this.layoutLink(id);
	}

	private linkAdj(l: NetworkLink) {
		for (const id of [endId(l.from), endId(l.to)]) {
			let s = this.adj.get(id);
			if (!s) this.adj.set(id, (s = new Set()));
			s.add(l.id);
		}
	}
	private unlinkAdj(l: NetworkLink) {
		for (const id of [endId(l.from), endId(l.to)]) {
			const s = this.adj.get(id)!;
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

	private layoutEntity(id: Id) {
		const e = this.shown(id)!;
		const g = entityGeom(e, { x: Number.isFinite(e.x) ? e.x : 0, y: Number.isFinite(e.y) ? e.y : 0 }, this.measure, this.format);
		this.eg.set(id, g);
		if (e.kind === 'themeline') this.eIndex.delete(id);
		else this.eIndex.set(id, g.bounds);
	}

	private anchor(end: NetworkLink['from']): Anchor | null {
		const id = endId(end);
		const g = this.eg.get(id);
		if (!g) return null;
		return { center: g.center, shape: g.shape, round: g.round, line: g.line ? { y: g.line.y, x: endX(end) } : null };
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
		this.lg.set(id, g);
		const w = (shown!.width ?? 1.5) + 12;
		this.lIndex.set(id, { x: g.bbox.x - w, y: g.bbox.y - w, width: g.bbox.width + 2 * w, height: g.bbox.height + 2 * w });
	}

	/** Shows (or, with `null`, stops showing) a gesture's values for an entity or a link; its geometry and its links' follow. */
	override(id: Id, o: Override | null) {
		this.version++;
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
		for (const id of this.entities.keys()) this.layoutEntity(id);
		for (const id of this.links.keys()) this.layoutLink(id);
	}

	/** Entities that intersect `r` (theme lines always), in paint order. */
	visibleEntities(r: Rect): NetworkEntity[] {
		const flags = new Uint8Array(this.order.length);
		for (const id of this.themelines) flags[this.rank.get(id)!] = 1;
		this.eIndex.each(r, (id) => (flags[this.rank.get(id)!] = 1));
		return this.order.filter((_, i) => flags[i]);
	}

	/** Drawable links that intersect `r`, in paint order. */
	visibleLinks(r: Rect): NetworkLink[] {
		const flags = new Uint8Array(this.linkOrder.length);
		this.lIndex.each(r, (id) => (flags[this.linkRank.get(id)!] = 1));
		return this.linkOrder.filter((_, i) => flags[i]);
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
			const h = linkHit(this.lg.get(id)!, p);
			if (h.dist <= Math.max(tol, (l.width ?? 1.5) / 2) && (!link || h.dist < link.dist)) link = { id, ...h };
		}
		if (link) return { type: 'link', id: link.id, segment: link.segment };
		for (const id of [...this.themelines].reverse()) {
			if (skip(id)) continue;
			const g = this.eg.get(id)!;
			if (Math.abs(p.y - g.line!.y) <= Math.max(tol, g.line!.width / 2)) return { type: 'themeline', id, at: { x: p.x } };
		}
		return { type: 'background' };
	}

	/** Entities (not theme lines) whose shape lies inside `r`, and drawable links with both ends inside it: a marquee selection. */
	inRect(r: Rect, skip: (id: Id) => boolean): Id[] {
		const inside = (b: Rect) => b.x >= r.x && b.y >= r.y && b.x + b.width <= r.x + r.width && b.y + b.height <= r.y + r.height;
		const ids = [...this.eIndex.query(r)].filter((id) => !skip(id) && inside(this.eg.get(id)!.shape));
		const set = new Set(ids);
		const links = [...this.lIndex.query(r)].filter((id) => !skip(id) && set.has(endId(this.links.get(id)!.from)) && set.has(endId(this.links.get(id)!.to)));
		return [...ids.sort((a, b) => this.rank.get(a)! - this.rank.get(b)!), ...links.sort()];
	}

	/** The box around every visible entity (theme lines count by their y only); null for an empty chart. */
	extent(ids: Iterable<Id> | null, skip: (id: Id) => boolean): Rect | null {
		let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
		const pick = ids ? [...ids] : [...this.entities.keys()];
		for (const id of pick) {
			const g = this.eg.get(id) ?? (this.lg.get(id) && { bounds: this.lg.get(id)!.bbox, line: null });
			if (!g || skip(id)) continue;
			const b = g.bounds;
			if (!g.line) {
				x0 = Math.min(x0, b.x);
				x1 = Math.max(x1, b.x + b.width);
			}
			y0 = Math.min(y0, b.y - (g.line ? 20 : 0));
			y1 = Math.max(y1, b.y + b.height);
		}
		if (y0 === Infinity) return null;
		if (x0 === Infinity) [x0, x1] = [0, 0];
		return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
	}
}
