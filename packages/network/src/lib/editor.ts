import { clampTo, endId } from './geometry.js';
import { clampZoom, fitView, nearestInDirection, revealView, snap, zoomAround, type Direction } from './nav.js';
import { handlePoints, type Handle } from './render.js';
import type { Scene } from './scene.js';
import { nearestTime, shiftTime, snapTime, validTime, STEPS, type Step, type Zone } from './time.js';
import type { ChangeAction, ChangeOrigin, ContextMenuEvent, GridOptions, HitTarget, Id, LinkEnd, Mode, NetworkChange, NetworkEntity, NetworkItem, NetworkLink, NetworkOp, Point, Rect, Viewport } from './types.js';

/** What the editor reads from the component, fresh on every use. */
export type EditorProps = {
	readonly: boolean;
	mode: Mode;
	/** A time axis is set: timed items (events with a start) move vertically only, and their moves carry no `x` (unless `timeEditable`). */
	timeAxis: boolean;
	/** On a time axis, horizontal drags and nudges of timed items set their times, and a link end dragged along a theme line sets its `t`. */
	timeEditable: boolean;
	/** The ruler's tick step at the current zoom (proportional axis), for snapping and nudging times; null otherwise. */
	tickStep: () => Step | null;
	/** The time zone ticks and nudges follow. */
	zone: Zone;
	/** Height of the ruler band across the top (0 without one): nothing under it is hit, and a revealed item is kept below it. */
	rulerH: number;
	grid: GridOptions | undefined;
	hidden: (id: Id) => boolean;
	reducedMotion: () => boolean;
	oncreate: (<T extends NetworkItem>(item: T, origin: ChangeOrigin) => T | null) | undefined;
	onactivate: ((t: HitTarget) => void) | undefined;
	oncontextmenu: ((e: ContextMenuEvent) => void) | undefined;
};

export type EditorHost = {
	scene: Scene;
	props(): EditorProps;
	emit(c: NetworkChange): void;
	selection(): Id[];
	select(ids: Id[]): void;
	view(): Viewport;
	setView(v: Viewport): void;
	size(): { width: number; height: number };
	/** Client position of the canvas's top-left corner. */
	origin(): Point;
	invalidate(): void;
	startEdit(id: Id): void;
	/** Keyboard focus changed (the host scrolls the screen-reader list and sets aria-activedescendant). */
	focused(id: Id | null): void;
};

type Pos = { x: number; y: number };
type Times = { start: number; end?: number };
/**
 * `lines`: items that move vertically only. `timed`: items whose horizontal moves set their times (time editing), with their times at the
 * start; `times` their current ones, and `retimed` those the gesture has changed (their `set` ops are reported from then on).
 */
type Drag = { kind: 'drag'; gid: string; started: boolean; at: Point; primary: Id; start: Map<Id, Pos>; now: Map<Id, Pos>; lines: Set<Id>; timed: Map<Id, Times>; times: Map<Id, Times>; retimed: Set<Id> };
/** A link end dragged along its theme line (time editing): `which` end, as it was and as it is now. */
type EndDrag = { kind: 'end'; gid: string; started: boolean; at: Point; id: Id; which: 'from' | 'to'; start: LinkEnd; now: LinkEnd };
type Resize = { kind: 'resize'; gid: string; started: boolean; at: Point; id: Id; handle: Handle; start: Record<string, number>; now: Record<string, number>; orig: Record<string, number | null> };
type Bend = { kind: 'bend'; gid: string; started: boolean; at: Point; id: Id; index: number; insert: boolean; start: Point[] | undefined; now: Point[] };
type Draft = { kind: 'link'; gid: string; started: boolean; at: Point; from: LinkEnd; fromPt: Point; to: Point; origin: ChangeOrigin };
type Pan = { kind: 'pan'; last: Point; vel: Point; t: number; moved: boolean };
type Marquee = { kind: 'marquee'; at: Point; rect: Rect; base: Id[] };
type Press = { kind: 'press'; at: Point; target: HitTarget; wasOnly: boolean; shift: boolean };
type Gesture = Drag | Resize | Bend | Draft | Pan | Marquee | Press | EndDrag;

const ACTION = { drag: 'move', resize: 'resize', bend: 'bend', link: 'add-link', end: 'reconnect' } as const;
const DRAG_PX = 3;
const HIT_PX = 6;
const SLOW_CLICK_MS = 450;
let seq = 0;
/** A fresh id: a gesture's, or a new link's (the app may replace it in `oncreate`). */
export const newId = (prefix: string) => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${prefix}-${Date.now().toString(36)}-${++seq}`);

const entityMove = (e: NetworkEntity, p: Pos, yOnly: boolean): NetworkOp => (yOnly ? { op: 'move', id: e.id, y: p.y } : { op: 'move', id: e.id, x: p.x, y: p.y });
/** An event's times as a `set` patch. */
const timesPatch = (t: Times): Record<string, number> => ({ ...t });
const rectOf = (a: Point, b: Point): Rect => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) });

/**
 * Pointer, wheel and keyboard interaction for a Network, independent of the DOM it is wired to. It turns gestures into the op stream (begin,
 * update, end or cancel with absolute values; `once` for discrete actions), shows them through scene overrides, and keeps them through remote
 * patches: `sync()` is told what a new document changed and drops only what was removed.
 */
export class Editor {
	g: Gesture | null = null;
	/** Pointers down, for pinch. */
	private pointers = new Map<number, Point>();
	private pinch: { dist: number; mid: Point; view: Viewport } | null = null;
	focus: Id | null = null;
	/** A link being drawn from the keyboard (L), its end picked with the arrows and Enter. */
	keyLink: Draft | null = null;
	private slowClick: ReturnType<typeof setTimeout> | undefined;
	private inertia = 0;
	/** Overrides a finished gesture keeps showing until the app hands back the document with its result. */
	private settling = new Set<Id>();
	private settleTimer: ReturnType<typeof setTimeout> | undefined;
	/** Ids the component itself changed lately: their echoes are not announced as remote changes. */
	recent = new Set<Id>();

	constructor(private h: EditorHost) {}

	private get p() {
		return this.h.props();
	}
	private get zoom() {
		return this.h.view().zoom;
	}
	private editable() {
		return !this.p.readonly;
	}
	/**
	 * Whether an entity moves vertically only: a theme line always, and on a time axis a timed event (it is placed by its time) unless times
	 * are editable. Its moves carry `y` alone.
	 */
	private yOnly(e: NetworkEntity) {
		return e.kind === 'themeline' || (this.timedEvent(e) && !this.timesEditable());
	}
	/** An event placed by its time: on a time axis, with a usable start. */
	private timedEvent(e: NetworkEntity) {
		return this.p.timeAxis && e.kind === 'event' && validTime(e.start);
	}
	/** Whether gestures may change times: `timeEditable` on a time axis, and not read-only (read-only wins). */
	timesEditable() {
		return this.p.timeEditable && this.p.timeAxis && !!this.h.scene.time && this.editable();
	}
	/** A time snapped to the ruler: the nearest tick of the current step (proportional) or the nearest of the chart's times (ordered). */
	private snapT(t: number): number {
		const time = this.h.scene.time!;
		if (time.mode === 'ordered') return nearestTime(time, t);
		const st = this.p.tickStep();
		return st ? snapTime(t, st, this.p.zone) : t;
	}
	/** The entity whose links Tab is going through. */
	private tabOwner: Id | null = null;

	toChart(client: Point): Point {
		const o = this.h.origin();
		const v = this.h.view();
		return { x: (client.x - o.x) / v.zoom + v.x, y: (client.y - o.y) / v.zoom + v.y };
	}
	toClient(chart: Point): Point {
		const o = this.h.origin();
		const v = this.h.view();
		return { x: (chart.x - v.x) * v.zoom + o.x, y: (chart.y - v.y) * v.zoom + o.y };
	}

	private emit(phase: NetworkChange['phase'], gid: string | undefined, ops: NetworkOp[], origin: ChangeOrigin, action: ChangeAction) {
		for (const op of ops) this.recent.add(op.op === 'add' ? op.item.id : op.id);
		this.h.emit(gid ? { phase, gesture: gid, ops, origin, action } : { phase, ops, origin, action });
	}

	private hit(p: Point): HitTarget {
		if (this.underRuler(p)) return { type: 'background' };
		return this.h.scene.hit(p, HIT_PX / this.zoom, this.p.hidden);
	}
	/** Whether a chart point is under the ruler band (which takes pointer input as background: a pan). */
	private underRuler(p: Point): boolean {
		// the band's own rows only: a point above the view (a focused item scrolled out, for Shift+F10) is not under it
		const dy = (p.y - this.h.view().y) * this.zoom;
		return this.p.rulerH > 0 && dy >= 0 && dy < this.p.rulerH;
	}

	/** The handle under a chart point, on the item that shows handles. */
	handleAt(p: Point): Handle | null {
		const id = this.handlesFor();
		if (!id || this.underRuler(p)) return null;
		const r = HIT_PX / this.zoom;
		return handlePoints(this.h.scene, id, this.timesEditable()).find((h) => Math.abs(h.x - p.x) <= r && Math.abs(h.y - p.y) <= r) ?? null;
	}

	/** The single selected, unlocked item that shows resize or bend handles (none when read-only or outside select mode). */
	handlesFor(): Id | null {
		const sel = this.h.selection();
		if (!this.editable() || this.p.mode !== 'select' || sel.length !== 1) return null;
		const id = sel[0];
		const item = this.h.scene.entities.get(id) ?? this.h.scene.links.get(id);
		// on a time axis a timed event's size follows its time: no handles (an event without a start keeps them)
		if (item && 'kind' in item && this.timedEvent(item)) return null;
		return item && !item.locked && this.shown(id) ? id : null;
	}

	/* ───────────── pointer ───────────── */

	pointerDown(e: { pointerId: number; clientX: number; clientY: number; button: number; shiftKey: boolean; pointerType: string }) {
		this.stopInertia();
		this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		if (this.pointers.size === 2) return this.startPinch();
		if (this.pointers.size > 2 || (e.button !== 0 && e.button !== 1)) return;
		const at = this.toChart({ x: e.clientX, y: e.clientY });
		const client = { x: e.clientX, y: e.clientY };
		const mode = this.p.mode;
		if (e.button === 1 || mode === 'pan') return this.startPan(client);
		const handle = this.handleAt(at);
		if (handle) return this.pressHandle(handle, at);
		const target = this.hit(at);
		if (target.type === 'background') {
			if (e.shiftKey && mode === 'select') this.g = { kind: 'marquee', at, rect: rectOf(at, at), base: this.h.selection() };
			else this.startPan(client);
			return;
		}
		const id = target.id;
		if (mode === 'link' && target.type !== 'link' && this.editable()) {
			this.g = { kind: 'link', gid: newId('g'), started: false, at, from: this.endAt(target, at), fromPt: this.endPoint(target, at), to: at, origin: 'pointer' };
			return;
		}
		const sel = this.h.selection();
		const wasOnly = sel.length === 1 && sel[0] === id;
		if (e.shiftKey) this.h.select(sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id]);
		else if (!sel.includes(id)) this.h.select([id]);
		this.g = { kind: 'press', at, target, wasOnly, shift: e.shiftKey };
	}

	private endAt(t: HitTarget & { id: Id }, at: Point): LinkEnd {
		return t.type === 'themeline' ? this.lineEnd(t.id, at.x) : t.id;
	}
	/** A new link's end on a theme line: its x, and with time editing on a time axis its time there too. */
	private lineEnd(id: Id, x: number): LinkEnd {
		const at = this.h.scene.lineAt(id, x);
		return this.timesEditable() && at.t !== undefined ? { id, x: Math.round(at.x), t: at.t } : { id, x: Math.round(at.x) };
	}
	private endPoint(t: HitTarget & { id: Id }, at: Point): Point {
		const g = this.h.scene.eg.get(t.id)!;
		return g.line ? { x: clampTo(at.x, g.line.x0, g.line.x1), y: g.line.y } : g.center;
	}

	private startPan(client: Point) {
		this.g = { kind: 'pan', last: client, vel: { x: 0, y: 0 }, t: performance.now(), moved: false };
	}

	private pressHandle(handle: Handle, at: Point) {
		const id = this.handlesFor()!;
		const gid = newId('g');
		if (handle.kind === 'end') {
			const which = handle.index ? 'to' : 'from';
			const end = (this.h.scene.overrides.get(id)?.[which] ?? this.h.scene.links.get(id)![which]) as LinkEnd;
			this.settling.delete(id);
			this.h.scene.freezeTime(true);
			this.g = { kind: 'end', gid, started: false, at, id, which, start: end, now: end };
			return;
		}
		if (handle.kind === 'resize') {
			const e = this.h.scene.shown(id)!;
			const r = this.h.scene.eg.get(id)!.shape;
			const start: Record<string, number> = e.kind === 'icon' || e.kind === 'circle' ? { size: r.width } : e.kind === 'text' ? { width: r.width } : handle.corner === 'se' ? { width: r.width, height: r.height } : handle.corner === 'nw' ? { x: r.x, y: r.y, width: r.width, height: r.height } : handle.corner === 'ne' ? { y: r.y, width: r.width, height: r.height } : { x: r.x, width: r.width, height: r.height };
			// a cancel restores exactly what the item had: `null` for a field it left to the default
			const orig = Object.fromEntries(Object.keys(start).map((k) => [k, (e as unknown as Record<string, number | undefined>)[k] ?? null]));
			this.settling.delete(id);
			this.g = { kind: 'resize', gid, started: false, at, id, handle, start, now: { ...start }, orig };
			return;
		}
		const shown = this.h.scene.overrides.get(id)?.bends ?? this.h.scene.links.get(id)!.bends;
		this.settling.delete(id);
		this.g = { kind: 'bend', gid, started: false, at, id, index: handle.index, insert: handle.kind === 'mid', start: shown, now: (shown ?? []).slice() };
	}

	pointerMove(e: { pointerId: number; clientX: number; clientY: number }) {
		const client = { x: e.clientX, y: e.clientY };
		if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, client);
		if (this.pinch) return this.movePinch();
		const g = this.g;
		if (!g) return;
		const at = this.toChart(client);
		if (g.kind === 'pan') return this.movePan(g, client);
		if (g.kind === 'marquee') {
			g.rect = rectOf(g.at, at);
			this.h.invalidate();
			return;
		}
		if (g.kind !== 'press' && !this.editable()) {
			this.cancel();
			return;
		}
		const far = Math.hypot(at.x - g.at.x, at.y - g.at.y) * this.zoom >= DRAG_PX;
		if (g.kind === 'press') {
			if (far) this.startDrag(g, at);
			return;
		}
		if (!g.started && !far) return;
		if (!g.started) {
			g.started = true;
			this.emit('begin', g.gid, [], 'pointer', ACTION[g.kind]);
		}
		if (g.kind === 'drag') this.moveDrag(g, at);
		else if (g.kind === 'resize') this.moveResize(g, at);
		else if (g.kind === 'bend') this.moveBend(g, at);
		else if (g.kind === 'end') this.moveEnd(g, at);
		else {
			g.to = at;
			this.h.invalidate();
		}
	}

	/** A press that moved: drag the selection's movable entities, or pan from a link or a locked item. */
	private startDrag(press: Press, at: Point) {
		const ids = this.editable() ? this.h.selection().filter((id) => this.movable(id)) : [];
		if (!ids.length) {
			this.startPan(this.toClient(press.at));
			return this.movePan(this.g as Pan, this.toClient(at));
		}
		// from what is shown (a finished gesture's result may still be waiting for the app's echo), which this gesture now owns
		const start = new Map(
			ids.map((id) => {
				const e = this.h.scene.shown(id)!;
				this.settling.delete(id);
				return [id, { x: e.x, y: e.y }];
			})
		);
		const primary = press.target.type === 'entity' && ids.includes(press.target.id) ? press.target.id : ids[0];
		const lines = new Set(ids.filter((id) => this.yOnly(this.h.scene.entities.get(id)!)));
		const timed = new Map<Id, Times>();
		if (this.timesEditable())
			for (const id of ids) {
				const e = this.h.scene.shown(id)!;
				if (e.kind === 'event' && this.timedEvent(e)) timed.set(id, validTime(e.end) ? { start: e.start, end: e.end } : { start: e.start });
			}
		// the mapping stays as it is while times are dragged (a new earliest time would move everything under the pointer)
		if (timed.size) this.h.scene.freezeTime(true);
		const g: Drag = { kind: 'drag', gid: newId('g'), started: true, at: press.at, primary, start, now: new Map(start), lines, timed, times: new Map(timed), retimed: new Set() };
		this.g = g;
		this.emit('begin', g.gid, [], 'pointer', 'move');
		this.moveDrag(g, at);
	}

	private movable(id: Id) {
		const e = this.h.scene.entities.get(id);
		return !!e && !e.locked && !this.p.hidden(id);
	}

	private snapSize() {
		const grid = this.p.grid;
		return grid?.snap ? (grid.size ?? 16) : 0;
	}

	private moveDrag(g: Drag, at: Point) {
		let dx = at.x - g.at.x;
		let dy = at.y - g.at.y;
		const s = this.snapSize();
		const time = this.h.scene.time;
		const lead = g.timed.get(g.primary);
		if (s) {
			const p0 = g.start.get(g.primary)!;
			// a timed primary snaps to the ruler's ticks instead of the grid (below); the rest follow it by the same distance
			dx = g.lines.has(g.primary) || lead ? dx : snap(p0.x + dx, s) - p0.x;
			dy = snap(p0.y + dy, s) - p0.y;
		}
		if (s && lead && time) {
			const x0 = time.x(lead.start);
			dx = time.x(this.snapT(time.t(x0 + dx))) - x0;
		}
		for (const [id, p0] of g.start) {
			const t0 = g.timed.get(id);
			if (t0 && time) {
				// its time follows the horizontal move (through the axis: in ordered mode, between the neighbouring times); `end` keeps the span
				const start = Math.round(time.t(time.x(t0.start) + dx));
				const now = t0.end === undefined ? { start } : { start, end: t0.end + (start - t0.start) };
				if (start !== t0.start) g.retimed.add(id);
				g.times.set(id, now);
				g.now.set(id, { x: p0.x, y: p0.y + dy });
				this.h.scene.override(id, { y: p0.y + dy, ...now });
				continue;
			}
			const p = { x: g.lines.has(id) ? p0.x : p0.x + dx, y: p0.y + dy };
			g.now.set(id, p);
			this.h.scene.override(id, g.lines.has(id) ? { y: p.y } : p);
		}
		this.emit('update', g.gid, this.dragOps(g, g.now, g.times), 'pointer', 'move');
		this.h.invalidate();
	}

	/** A drag's ops: a move per entity (`y` only for those that move vertically only or by time), and a `set` of the times it changed. */
	private dragOps(g: Drag, pos: Map<Id, Pos>, times: Map<Id, Times>): NetworkOp[] {
		return [...pos].filter(([id]) => this.h.scene.entities.has(id)).flatMap(([id, p]): NetworkOp[] => {
			const e = this.h.scene.entities.get(id)!;
			if (!g.timed.has(id)) return [entityMove(e, p, this.yOnly(e))];
			const move: NetworkOp = { op: 'move', id, y: p.y };
			return g.retimed.has(id) ? [move, { op: 'set', id, type: 'entity', patch: timesPatch(times.get(id)!) }] : [move];
		});
	}

	/** A link end slides along its theme line: its time is the time where the pointer is (snapped to the ruler when snapping is on). */
	private moveEnd(g: EndDrag, at: Point) {
		const sc = this.h.scene;
		const time = sc.time;
		// the axis went away mid-drag: the gesture ends as if cancelled
		if (!time) return void this.cancel();
		const line = sc.eg.get(endId(g.start))?.line;
		let x = clampTo(at.x, line?.x0, line?.x1);
		if (this.snapSize()) x = clampTo(time.x(this.snapT(time.t(x))), line?.x0, line?.x1);
		// x and t agree: x (whole units) is where the end is drawn without an axis, t where it is with one
		const t = Math.round(time.t(x));
		g.now = { id: endId(g.start), x: Math.round(x), t };
		sc.override(g.id, { [g.which]: g.now });
		this.emit('update', g.gid, [{ op: 'set', id: g.id, type: 'link', patch: { [g.which]: g.now } }], 'pointer', 'reconnect');
		this.h.invalidate();
	}

	private moveResize(g: Resize, at: Point) {
		const dx = at.x - g.at.x;
		const dy = at.y - g.at.y;
		const s = this.snapSize();
		const sn = (v: number) => (s ? snap(v, s) : v);
		const st = g.start;
		const min = 16;
		const n: Record<string, number> = {};
		if ('size' in st) n.size = Math.max(min, sn(st.size + Math.max(dx, dy)));
		else if (g.handle.corner === 'e') n.width = Math.max(min * 2, sn(st.width + dx));
		else {
			const right = g.handle.corner === 'se' || g.handle.corner === 'ne';
			const bottom = g.handle.corner === 'se' || g.handle.corner === 'sw';
			const r = this.h.scene.eg.get(g.id)!.shape;
			const x0 = st.x ?? r.x;
			const y0 = st.y ?? r.y;
			const x1 = right ? Math.max(x0 + min, sn(x0 + st.width + dx)) : x0 + st.width;
			const y1 = bottom ? Math.max(y0 + min, sn(y0 + st.height + dy)) : y0 + st.height;
			const nx = right ? x0 : Math.min(x1 - min, sn(x0 + dx));
			const ny = bottom ? y0 : Math.min(y1 - min, sn(y0 + dy));
			if ('x' in st) n.x = nx;
			if ('y' in st) n.y = ny;
			n.width = x1 - nx;
			n.height = y1 - ny;
		}
		g.now = n;
		this.h.scene.override(g.id, n);
		this.emit('update', g.gid, [{ op: 'set', id: g.id, type: 'entity', patch: n }], 'pointer', 'resize');
		this.h.invalidate();
	}

	private moveBend(g: Bend, at: Point) {
		const s = this.snapSize();
		const p = s ? { x: snap(at.x, s), y: snap(at.y, s) } : { x: at.x, y: at.y };
		const bends = (g.start ?? []).slice();
		if (g.insert) bends.splice(g.index, 0, p);
		else bends[g.index] = p;
		g.now = bends;
		this.h.scene.override(g.id, { bends });
		this.emit('update', g.gid, [{ op: 'set', id: g.id, type: 'link', patch: { bends } }], 'pointer', 'bend');
		this.h.invalidate();
	}

	private movePan(g: Pan, client: Point) {
		const v = this.h.view();
		const dx = client.x - g.last.x;
		const dy = client.y - g.last.y;
		const t = performance.now();
		const dt = Math.max(1, t - g.t);
		g.vel = { x: (dx / dt) * 0.6 + g.vel.x * 0.4, y: (dy / dt) * 0.6 + g.vel.y * 0.4 };
		g.last = client;
		g.t = t;
		g.moved ||= dx !== 0 || dy !== 0;
		this.h.setView({ x: v.x - dx / v.zoom, y: v.y - dy / v.zoom, zoom: v.zoom });
	}

	pointerUp(e: { pointerId: number; clientX: number; clientY: number; shiftKey: boolean }) {
		this.pointers.delete(e.pointerId);
		if (this.pinch) {
			if (this.pointers.size < 2) this.pinch = null;
			return;
		}
		const g = this.g;
		if (!g) return;
		// turned read-only while the gesture ran: it is cancelled (with its begin values), never ended
		if (((g.kind === 'drag' || g.kind === 'resize' || g.kind === 'bend' || g.kind === 'link' || g.kind === 'end') && !this.editable()) || this.timeLost(g)) {
			this.cancel();
			return;
		}
		this.g = null;
		const at = this.toChart({ x: e.clientX, y: e.clientY });
		switch (g.kind) {
			case 'pan':
				if (!g.moved) this.backgroundClick(e.shiftKey);
				else if (performance.now() - g.t < 80) this.startInertia(g.vel);
				return;
			case 'marquee': {
				const ids = this.h.scene.inRect(g.rect, this.p.hidden);
				this.h.select([...new Set([...g.base, ...ids])]);
				this.h.invalidate();
				return;
			}
			case 'press':
				return this.click(g);
			case 'link':
				return this.finishLink(g, at);
		}
		if (g.kind === 'end' || (g.kind === 'drag' && g.timed.size)) this.h.scene.freezeTime(false);
		if (!g.started) return;
		if (g.kind === 'drag') {
			this.emit('end', g.gid, this.dragOps(g, g.now, g.times), 'pointer', 'move');
			this.settle([...g.now.keys()]);
		} else if (g.kind === 'end') {
			this.emit('end', g.gid, [{ op: 'set', id: g.id, type: 'link', patch: { [g.which]: g.now } }], 'pointer', 'reconnect');
			this.settle([g.id]);
		} else if (g.kind === 'resize') {
			this.emit('end', g.gid, [{ op: 'set', id: g.id, type: 'entity', patch: g.now }], 'pointer', 'resize');
			this.settle([g.id]);
		} else {
			this.emit('end', g.gid, [{ op: 'set', id: g.id, type: 'link', patch: { bends: g.now } }], 'pointer', 'bend');
			this.settle([g.id]);
		}
	}

	/** Keeps a finished gesture's (or a layout animation's) overrides until the next document arrives (or 600 ms), so the result does not flicker back. */
	settle(ids: Id[]) {
		for (const id of ids) this.settling.add(id);
		clearTimeout(this.settleTimer);
		this.settleTimer = setTimeout(() => this.unsettle(), 600);
	}
	private unsettle() {
		clearTimeout(this.settleTimer);
		const busy = this.busy();
		const ids = [...this.settling].filter((id) => !busy.has(id));
		this.settling.clear();
		for (const id of ids) this.h.scene.override(id, null);
		if (ids.length) this.h.invalidate();
	}

	/** Ids a running gesture shows overrides for (its own, whatever else settles); a layout leaves them alone. */
	busy(): Set<Id> {
		const g = this.g;
		if (g?.kind === 'drag') return new Set(g.start.keys());
		if (g?.kind === 'resize' || g?.kind === 'bend' || g?.kind === 'end') return new Set([g.id]);
		return new Set();
	}

	private backgroundClick(shift: boolean) {
		if (!shift && this.h.selection().length) this.h.select([]);
	}

	private click(g: Press) {
		const id = (g.target as { id: Id }).id;
		const sel = this.h.selection();
		if (!g.shift && sel.length > 1) this.h.select([id]);
		this.setFocus(id, false);
		clearTimeout(this.slowClick);
		if (g.wasOnly && !g.shift && this.editable()) this.slowClick = setTimeout(() => this.editLabel(id), SLOW_CLICK_MS);
	}

	/** A double-click: the default action (it also stops a pending slow-click label edit). */
	dblclick(client: Point) {
		clearTimeout(this.slowClick);
		const t = this.hit(this.toChart(client));
		if (t.type !== 'background') this.p.onactivate?.(t);
	}

	private finishLink(g: Draft, at: Point) {
		if (!g.started) return;
		const t = this.hit(at);
		const ok = t.type === 'entity' || t.type === 'themeline';
		this.completeLink(g, ok && t.id !== endId(g.from) ? this.endAt(t, at) : null);
	}

	private completeLink(g: Draft, to: LinkEnd | null) {
		this.keyLink = null;
		const draft: NetworkLink | null = to === null ? null : { id: newId('link'), from: g.from, to };
		const item = draft && this.p.oncreate ? this.p.oncreate(draft, g.origin) : draft;
		if (!item) this.emit('cancel', g.gid, [], g.origin, 'add-link');
		else {
			this.emit('end', g.gid, [{ op: 'add', item, type: 'link' }], g.origin, 'add-link');
			this.h.select([item.id]);
		}
		this.h.invalidate();
	}

	pointerCancel(e: { pointerId: number }) {
		this.pointers.delete(e.pointerId);
		if (this.pointers.size < 2) this.pinch = null;
		this.cancel();
	}

	/** Escape, a lost pointer, or the gesture's last item removed remotely: stop showing it and report its `begin` values. */
	cancel(): boolean {
		const g = this.g;
		const kl = this.keyLink;
		this.g = null;
		this.keyLink = null;
		// a keyboard link and a pointer gesture can both be open: each begin gets its cancel
		if (kl) this.emit('cancel', kl.gid, [], kl.origin, 'add-link');
		if (!g) {
			this.h.invalidate();
			return !!kl;
		}
		if (g.kind === 'drag') {
			for (const id of g.start.keys()) this.h.scene.override(id, null);
			if (g.timed.size) this.h.scene.freezeTime(false);
			this.emit('cancel', g.gid, this.dragOps(g, g.start, g.timed), 'pointer', 'move');
		} else if (g.kind === 'end') {
			this.h.scene.override(g.id, null);
			this.h.scene.freezeTime(false);
			if (g.started) this.emit('cancel', g.gid, this.h.scene.links.has(g.id) ? [{ op: 'set', id: g.id, type: 'link', patch: { [g.which]: g.start } }] : [], 'pointer', 'reconnect');
		} else if (g.kind === 'resize' && g.started) {
			this.h.scene.override(g.id, null);
			this.emit('cancel', g.gid, this.h.scene.entities.has(g.id) ? [{ op: 'set', id: g.id, type: 'entity', patch: g.orig }] : [], 'pointer', 'resize');
		} else if (g.kind === 'bend' && g.started) {
			this.h.scene.override(g.id, null);
			this.emit('cancel', g.gid, this.h.scene.links.has(g.id) ? [{ op: 'set', id: g.id, type: 'link', patch: { bends: g.start ?? null } }] : [], 'pointer', 'bend');
		} else if (g.kind === 'link' && g.started) this.emit('cancel', g.gid, [], g.origin, 'add-link');
		this.h.invalidate();
		return true;
	}

	/* ───────────── pinch, wheel, inertia ───────────── */

	private startPinch() {
		this.cancel();
		const [a, b] = [...this.pointers.values()];
		this.pinch = { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, view: this.h.view() };
	}

	private movePinch() {
		const [a, b] = [...this.pointers.values()];
		const pin = this.pinch!;
		const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
		const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
		const o = this.h.origin();
		const v0 = pin.view;
		// the chart point under the pinch's starting midpoint follows the midpoint
		const anchor = { x: (pin.mid.x - o.x) / v0.zoom + v0.x, y: (pin.mid.y - o.y) / v0.zoom + v0.y };
		const zoom = clampZoom(v0.zoom * (dist / pin.dist));
		this.h.setView({ x: anchor.x - (mid.x - o.x) / zoom, y: anchor.y - (mid.y - o.y) / zoom, zoom });
	}

	/** Wheel: zoom around the pointer (a trackpad pinch arrives as a wheel with Ctrl); Shift+wheel pans. */
	wheel(e: { clientX: number; clientY: number; deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; shiftKey: boolean }) {
		this.stopInertia();
		const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
		const v = this.h.view();
		if (e.shiftKey && !e.ctrlKey) {
			const d = (e.deltaX || e.deltaY) * k;
			this.h.setView({ ...v, x: v.x + d / v.zoom });
			return;
		}
		const f = Math.exp(-e.deltaY * k * (e.ctrlKey ? 0.01 : 0.0015));
		this.h.setView(zoomAround(v, v.zoom * f, this.toChart({ x: e.clientX, y: e.clientY })));
	}

	private startInertia(vel: Point) {
		if (this.p.reducedMotion() || Math.hypot(vel.x, vel.y) < 0.15) return;
		let { x: vx, y: vy } = vel;
		let last = performance.now();
		const step = (t: number) => {
			const dt = Math.min(48, t - last);
			last = t;
			const v = this.h.view();
			this.h.setView({ x: v.x - (vx * dt) / v.zoom, y: v.y - (vy * dt) / v.zoom, zoom: v.zoom });
			vx *= 0.92 ** (dt / 16);
			vy *= 0.92 ** (dt / 16);
			this.inertia = Math.hypot(vx, vy) > 0.02 ? requestAnimationFrame(step) : 0;
		};
		this.inertia = requestAnimationFrame(step);
	}
	stopInertia() {
		cancelAnimationFrame(this.inertia);
		this.inertia = 0;
	}

	/* ───────────── concurrency ───────────── */

	/** A new document arrived: drop from the gesture, selection, focus and edits only what it removed. */
	sync(removed: Id[]) {
		this.unsettle();
		const gone = new Set(removed.filter((id) => !this.h.scene.entities.has(id) && !this.h.scene.links.has(id)));
		const g = this.g;
		if (gone.size && g) {
			if (g.kind === 'drag') {
				for (const id of gone) {
					g.start.delete(id);
					g.now.delete(id);
				}
				if (!g.start.size) this.cancel();
			} else if ((g.kind === 'resize' || g.kind === 'bend' || g.kind === 'end') && gone.has(g.id)) this.cancel();
			else if (g.kind === 'press' && 'id' in g.target && gone.has(g.target.id)) this.g = null;
			else if (g.kind === 'link' && gone.has(endId(g.from))) this.cancel();
		}
		if (this.keyLink && gone.has(endId(this.keyLink.from))) this.cancel();
		// only removed items leave the selection (a link whose end went away stays selected, though it is not drawn)
		const sel = this.h.selection();
		const kept = sel.filter((id) => this.h.scene.entities.has(id) || this.h.scene.links.has(id));
		if (kept.length !== sel.length) this.h.select(kept);
		if (this.focus && !this.h.scene.eg.has(this.focus) && !this.h.scene.drawable(this.focus)) this.setFocus(null, false);
	}

	/* ───────────── keyboard ───────────── */

	centerOf(id: Id): Point {
		const g = this.h.scene.eg.get(id);
		if (!g) return this.h.scene.lg.get(id)!.mid;
		if (!g.line) return g.center;
		const v = this.h.view();
		return { x: clampTo(v.x + this.h.size().width / v.zoom / 2, g.line.x0, g.line.x1), y: g.line.y };
	}

	/** Whether an item is in the picture: `Scene.isShown`, the rule the renderer follows (a link with a hidden end is out too, #447). */
	private shown(id: Id) {
		return this.h.scene.isShown(id, { has: this.p.hidden });
	}

	/** Entities keyboard navigation can reach (not hidden). */
	private reachable(): { id: Id; at: Point }[] {
		return this.h.scene.order.filter((e) => !this.p.hidden(e.id)).map((e) => ({ id: e.id, at: this.centerOf(e.id) }));
	}

	setFocus(id: Id | null, reveal = true) {
		this.focus = id;
		if (id && this.h.scene.eg.has(id)) this.tabOwner = id;
		if (id && reveal) {
			const g = this.h.scene.eg.get(id);
			const { width, height } = this.h.size();
			// a theme line: its point nearest the view's middle (a bounded line off screen is brought into view)
			const r = !g ? this.h.scene.lg.get(id)!.bbox : g.line ? { x: this.centerOf(id).x - 0.5, y: g.bounds.y, width: 1, height: g.bounds.height } : g.bounds;
			// kept below the ruler band: the area under it is left out of the view the item is revealed in
			const v = this.h.view();
			const top = this.p.rulerH / v.zoom;
			const out = revealView({ ...v, y: v.y + top }, r, width, height - this.p.rulerH, 24);
			this.h.setView({ ...out, y: out.y - top });
		}
		if (this.keyLink && id) this.keyLink.to = this.centerOf(id);
		this.h.focused(id);
		this.h.invalidate();
	}

	/** Whether a gesture that edits times lost its time axis (a link end along a line, or a drag carrying times). */
	private timeLost(g: Gesture): boolean {
		return !this.h.scene.time && (g.kind === 'end' || (g.kind === 'drag' && g.timed.size > 0));
	}
	/** The time axis changed: a gesture editing times without one any more is cancelled. */
	axisChanged() {
		if (this.g && this.timeLost(this.g)) this.cancel();
	}

	/** Handles a key on the chart; true when it was used (the caller then prevents the default). */
	key(e: { key: string; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
		// focus on an item that went out of the picture (hidden, or a link whose end was hidden) is dropped: the keys start afresh (#447)
		if (this.focus && !this.shown(this.focus)) this.setFocus(null, false);
		const mod = e.ctrlKey || e.metaKey;
		const dir = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, Direction>)[e.key];
		if (dir && mod) return this.nudge(dir, e.shiftKey);
		if (dir) return this.arrow(dir, e.shiftKey);
		switch (e.key) {
			case 'Escape':
				return this.escape();
			case ' ':
			case 'Spacebar':
				return this.toggleFocused();
			case 'Enter':
				return this.enter();
			case 'Tab':
				return !mod && !e.altKey && this.tab(e.shiftKey);
			case 'F2':
				return this.f2();
			case 'Delete':
			case 'Backspace':
				return this.remove('keyboard');
			case 'a':
			case 'A':
				return mod && !e.altKey && this.selectAll();
			case 'l':
			case 'L':
				return !mod && !e.altKey && this.startKeyLink();
			case '+':
			case '=':
				return this.zoomBy(1.25);
			case '-':
			case '_':
				return this.zoomBy(0.8);
			case '0':
				this.fit(null, 48, false);
				return true;
		}
		return false;
	}

	private arrow(dir: Direction, shift: boolean) {
		const all = this.reachable();
		if (!all.length) return false;
		let next: Id | null;
		if (this.focus && this.h.scene.eg.has(this.focus)) next = nearestInDirection(this.centerOf(this.focus), dir, all.filter((c) => c.id !== this.focus));
		else {
			const v = this.h.view();
			const { width, height } = this.h.size();
			const mid = { x: v.x + width / v.zoom / 2, y: v.y + height / v.zoom / 2 };
			next = all.reduce((b, c) => (Math.hypot(c.at.x - mid.x, c.at.y - mid.y) < Math.hypot(b.at.x - mid.x, b.at.y - mid.y) ? c : b)).id;
		}
		if (!next) return true;
		this.setFocus(next);
		if (shift && !this.keyLink) {
			const sel = this.h.selection();
			if (!sel.includes(next)) this.h.select([...sel, next]);
		}
		return true;
	}

	/**
	 * Tab goes from the focused entity through its links (in paint order), Shift+Tab back; past either end it is not used, so focus leaves the
	 * chart as usual. A focused link can be selected (Space), edited (F2), activated (Enter) and removed (Space, then Delete).
	 */
	private tab(back: boolean) {
		const sc = this.h.scene;
		const owner = this.tabOwner;
		if (!this.focus || !owner || !sc.eg.has(owner) || this.keyLink) return false;
		const links = [...(sc.adj.get(owner) ?? [])].filter((id) => this.shown(id));
		const seq = [owner, ...sc.linkOrder.filter((l) => links.includes(l.id)).map((l) => l.id)];
		const j = seq.indexOf(this.focus) + (back ? -1 : 1);
		if (j < 0 || j >= seq.length) return false;
		this.setFocus(seq[j]);
		return true;
	}

	/** Ctrl/⌘+A: every visible entity and every drawn link between visible entities (the caller stops the page's text selection). */
	selectAll() {
		const sc = this.h.scene;
		const hidden = this.p.hidden;
		const ents = sc.order.filter((e) => !hidden(e.id)).map((e) => e.id);
		const links = sc.linkOrder.filter((l) => this.shown(l.id)).map((l) => l.id);
		this.h.select([...ents, ...links]);
		return true;
	}

	private toggleFocused() {
		const id = this.focus;
		if (!id) return false;
		const sel = this.h.selection();
		this.h.select(sel.includes(id) ? sel.filter((s) => s !== id) : [...sel, id]);
		return true;
	}

	private enter() {
		const id = this.focus;
		if (this.keyLink) {
			const kl = this.keyLink;
			if (!id || id === endId(kl.from)) return true;
			const g = this.h.scene.eg.get(id)!;
			this.completeLink(kl, g.line ? this.lineEnd(id, this.centerOf(endId(kl.from)).x) : id);
			return true;
		}
		if (!id) return false;
		// the same targets a double-click reports
		const sc = this.h.scene;
		const g = sc.eg.get(id);
		const at = this.centerOf(id);
		this.p.onactivate?.(g ? (g.line ? { type: 'themeline', id, at: sc.lineAt(id, at.x) } : { type: 'entity', id }) : { type: 'link', id, segment: 0 });
		return true;
	}

	private f2() {
		const sel = this.h.selection();
		const id = this.focus ?? (sel.length === 1 ? sel[0] : null);
		if (!id || !this.editable() || !this.shown(id)) return false;
		this.editLabel(id);
		return true;
	}

	editLabel(id: Id) {
		clearTimeout(this.slowClick);
		// not for an item out of the picture (hidden, or a link with a hidden end): the editor would float over nothing (#447)
		if (this.editable() && this.shown(id)) this.h.startEdit(id);
	}

	private escape() {
		if (this.cancel()) return true;
		if (this.h.selection().length) {
			this.h.select([]);
			return true;
		}
		return false;
	}

	private startKeyLink() {
		const id = this.focus;
		const g = id ? this.h.scene.eg.get(id) : undefined;
		if (!id || !g || !this.editable() || this.keyLink || this.g) return false;
		const at = this.centerOf(id);
		this.keyLink = { kind: 'link', gid: newId('g'), started: true, at, from: g.line ? this.lineEnd(id, at.x) : id, fromPt: at, to: at, origin: 'keyboard' };
		this.emit('begin', this.keyLink.gid, [], 'keyboard', 'add-link');
		this.h.invalidate();
		return true;
	}

	private nudge(dir: Direction, cell: boolean) {
		if (!this.editable()) return false;
		const ids = this.h.selection().filter((id) => this.movable(id));
		if (!ids.length) return false;
		const step = cell ? (this.p.grid?.size ?? 16) : 1;
		const d = { left: [-step, 0], right: [step, 0], up: [0, -step], down: [0, step] }[dir];
		const editTimes = this.timesEditable();
		const ops = ids.map((id): NetworkOp => {
			const e = this.h.scene.entities.get(id)!;
			// time editing: sideways, a timed event's time moves by one tick of the ruler (its end with it)
			if (editTimes && d[0] && e.kind === 'event' && this.timedEvent(e)) {
				const start = this.shiftT(e.start, Math.sign(d[0]));
				return { op: 'set', id, type: 'entity', patch: timesPatch(validTime(e.end) ? { start, end: e.end + (start - e.start) } : { start }) };
			}
			return entityMove(e, { x: e.x + d[0], y: e.y + d[1] }, this.yOnly(e) || (editTimes && this.timedEvent(e)));
		}).filter((op) => !(op.op === 'move' && op.x === undefined && d[1] === 0));
		if (!ops.length) return true;
		this.emit('once', undefined, ops, 'keyboard', 'nudge');
		return true;
	}

	/** A time moved by `k` ticks of the ruler: calendar steps in the zone (proportional), or to the neighbouring times (ordered). */
	private shiftT(t: number, k: number): number {
		const time = this.h.scene.time!;
		if (time.mode === 'ordered') return Math.round(time.t(time.x(t) + k * time.scale));
		return shiftTime(t, this.p.tickStep() ?? STEPS.find((s) => s.unit === 'day')!, k, this.p.zone);
	}

	/** Removes the selection's unlocked items, and every link attached to a removed entity, in one batch. */
	remove(origin: ChangeOrigin): boolean {
		if (!this.editable()) return false;
		const sc = this.h.scene;
		const sel = this.h.selection().filter((id) => !(sc.entities.get(id) ?? sc.links.get(id))?.locked);
		const ents = sel.filter((id) => sc.entities.has(id));
		const links = new Set(sel.filter((id) => sc.links.has(id)));
		for (const id of ents) for (const l of sc.adj.get(id) ?? []) links.add(l);
		if (!ents.length && !links.size) return false;
		const ops: NetworkOp[] = [...[...links].sort().map((id) => ({ op: 'remove' as const, id, type: 'link' as const })), ...ents.map((id) => ({ op: 'remove' as const, id, type: 'entity' as const }))];
		this.emit('once', undefined, ops, origin, 'remove');
		const left = this.h.selection().filter((id) => !links.has(id) && !ents.includes(id));
		this.h.select(left);
		if (this.focus && ents.includes(this.focus)) this.setFocus(null, false);
		return true;
	}

	/** Reports a committed inline label edit (an empty label deletes the field). */
	commitLabel(id: Id, value: string) {
		const sc = this.h.scene;
		const item = sc.entities.get(id) ?? sc.links.get(id);
		if (!item || (item.label ?? '') === value) return;
		const patch = { label: value === '' ? null : value };
		this.emit('once', undefined, [sc.entities.has(id) ? { op: 'set', id, type: 'entity', patch } : { op: 'set', id, type: 'link', patch }], 'keyboard', 'label');
	}

	/** Reports a layout's result: one `once` batch of absolute moves (nothing when read-only or when nothing moved). */
	layoutResult(ops: NetworkOp[]): boolean {
		if (!this.editable() || !ops.length) return false;
		this.emit('once', undefined, ops, 'layout', 'layout');
		return true;
	}

	/** Changes an entity's kind under the same id (a `replace` op). */
	changeKind(id: Id, item: NetworkEntity, origin: ChangeOrigin) {
		if (!this.editable() || !this.h.scene.entities.has(id)) return;
		this.emit('once', undefined, [{ op: 'replace', id, item: { ...item, id } }], origin, 'change-kind');
	}

	/* ───────────── view ───────────── */

	zoomBy(f: number) {
		const v = this.h.view();
		const { width, height } = this.h.size();
		this.h.setView(zoomAround(v, v.zoom * f, { x: v.x + width / v.zoom / 2, y: v.y + height / v.zoom / 2 }));
		return true;
	}

	private anim = 0;
	/** Shows `ids` (default every visible entity), animated unless reduced motion asks otherwise. */
	fit(ids: Id[] | null, padding: number, animate: boolean) {
		const r = this.h.scene.extent(ids, this.p.hidden);
		if (!r) return;
		const { width, height } = this.h.size();
		this.animateTo(fitView(r, width, height, padding), animate);
	}

	animateTo(to: Viewport, animate: boolean) {
		cancelAnimationFrame(this.anim);
		if (!animate || this.p.reducedMotion()) return this.h.setView(to);
		const from = this.h.view();
		const t0 = performance.now();
		const step = (t: number) => {
			const k = Math.min(1, (t - t0) / 250);
			const e = 1 - (1 - k) ** 3;
			const z = from.zoom * (to.zoom / from.zoom) ** e;
			this.h.setView({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, zoom: z });
			this.anim = k < 1 ? requestAnimationFrame(step) : 0;
		};
		this.anim = requestAnimationFrame(step);
	}

	/** Builds the context-menu event for a client point (the target joins the selection first unless it is in it). */
	contextMenu(client: Point, prevent: () => void): boolean {
		const cb = this.p.oncontextmenu;
		if (!cb) return false;
		const point = this.toChart(client);
		const target = this.hit(point);
		const sel = this.h.selection();
		if ('id' in target && !sel.includes(target.id)) this.h.select([target.id]);
		cb({ target, point, client, selection: this.h.selection(), preventDefault: prevent });
		return true;
	}

	/** Teardown: a running gesture is cancelled first, so every `begin` the app saw gets its `cancel`. */
	destroy() {
		this.cancel();
		clearTimeout(this.slowClick);
		clearTimeout(this.settleTimer);
		this.stopInertia();
		cancelAnimationFrame(this.anim);
	}
}
