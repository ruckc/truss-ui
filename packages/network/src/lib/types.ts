/**
 * @ruckc/truss-network: proposed public types (draft 1, for review with analystcraft; truss-ui#447).
 *
 * Principles
 * - Controlled: <Network> never owns the document. It renders `entities` and `links` (plain, serialisable objects keyed by `id`) and reports
 *   what the user did as operations (`onchange`). The app applies them to its own store (a CRDT), and passes the result back.
 * - Reconciled by id: a new `entities` / `links` value is diffed by id and by object identity, so a remote patch mid-gesture changes only the
 *   items it touches, and selection, viewport, the gesture and inline edits survive (see "Concurrency" on NetworkChange).
 * - Absolute values: every operation carries the final value (a position, a field), never a delta, so replaying, merging or dropping
 *   intermediate `update` batches is safe and idempotent.
 * - Undo is the app's: operations are grouped by gesture, with a label, so an undo manager can make one step of each.
 * - Coordinates are chart units (zoom 1 = 1 CSS px), y down. Times are epoch milliseconds (UTC).
 * - Colours go through `safeColor` (truss-ui); anything else is ignored. Icons are truss icon names or the app's own (`icons` prop): no artwork
 *   from other products ships with the package.
 */
import type { IconName } from '@ruckc/truss-ui';

/* ───────────────────────── basics ───────────────────────── */

export type Id = string;
export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };
/** Epoch milliseconds, UTC. */
export type TimeValue = number;
/** A truss icon, or a name registered through the `icons` prop on <Network>. */
export type NetworkIcon = IconName | (string & {});
/** A CSS colour, checked with `safeColor`. */
export type Color = string;
/** Intent colours from the theme, as an alternative to a raw colour (they follow light/dark and contrast rules). */
export type Intent = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

/** One row under an entity's label: a symbol and a value, e.g. a phone icon and a number. */
export type AttributeRow = {
	symbol?: NetworkIcon;
	value: string;
	color?: Color;
};

/** A ring or square drawn around an icon entity's icon. */
export type IconFrame = {
	shape: 'circle' | 'square' | 'rounded';
	color?: Color;
	/** Stroke width in chart units (default 2). */
	width?: number;
	/** Fill inside the frame, behind the icon. */
	fill?: Color;
};

/* ───────────────────────── entities ───────────────────────── */

/** Fields every entity has. */
type EntityBase = {
	id: Id;
	/** Top-left in chart units, except `themeline` (only `y` is used) and items placed by time on a time axis (see `start`). */
	x: number;
	y: number;
	label?: string;
	/** Rows under the label (icon, box, circle, event); a text block has none. */
	attributes?: AttributeRow[];
	color?: Color;
	intent?: Intent;
	/** Paint order; higher is drawn on top (default 0, then by id). Links are always under entities. */
	z?: number;
	/** Not draggable, resizable or deletable through the UI; still selectable (the app may still change it). */
	locked?: boolean;
	/**
	 * The app's own data. Never read or rendered by the component; carried through so a CRDT document can keep one object per item.
	 * Changing only `meta` costs no re-render.
	 */
	meta?: Record<string, unknown>;
};

/** An icon with its label below. Size is the icon's (default 48). */
export type IconEntity = EntityBase & {
	kind: 'icon';
	icon: NetworkIcon;
	/** Icon size in chart units (default 48). Label and rows are laid out under it. */
	size?: number;
	frame?: IconFrame;
	/** A picture shown instead of the icon (a URL the page's CSP img-src allows). The icon is the fallback while it loads or if it fails. */
	picture?: string;
};

export type BoxEntity = EntityBase & {
	kind: 'box';
	width: number;
	height: number;
	/** Corner radius (default 4). */
	radius?: number;
	fill?: Color;
	icon?: NetworkIcon;
	picture?: string;
};

export type CircleEntity = EntityBase & {
	kind: 'circle';
	/** Diameter. */
	size: number;
	fill?: Color;
	icon?: NetworkIcon;
	picture?: string;
};

/** Free text (no outline unless `fill`/`border` set). The label is the text; it wraps at `width`. */
export type TextEntity = EntityBase & {
	kind: 'text';
	width: number;
	fill?: Color;
	border?: Color;
	/** Font size in chart units (default 14). */
	fontSize?: number;
	align?: 'start' | 'center' | 'end';
};

/**
 * A box that carries a date/time (an event). On a time axis, its x comes from `start` (and its width from `end` in proportional mode, never
 * less than `width`); an event whose `start` is not a usable time is placed as untimed, by its own x.
 */
export type EventEntity = EntityBase & {
	kind: 'event';
	start: TimeValue;
	end?: TimeValue;
	width: number;
	height: number;
	/** Format for the date line (Intl.DateTimeFormat options; default date and time, in `timeZone` on <Network>). */
	dateFormat?: Intl.DateTimeFormatOptions;
	fill?: Color;
	icon?: NetworkIcon;
};

/**
 * One entity over time: a horizontal line at `y`. Links attach to it at any x (or, on a time axis, at a time). The label sits at its start.
 * Without `start`/`end` it spans the whole chart.
 */
export type ThemeLineEntity = EntityBase & {
	kind: 'themeline';
	icon?: NetworkIcon;
	start?: TimeValue;
	end?: TimeValue;
	/** Line width (default 3). */
	width?: number;
	style?: LineStyle;
};

export type NetworkEntity = IconEntity | BoxEntity | CircleEntity | TextEntity | EventEntity | ThemeLineEntity;
export type EntityKind = NetworkEntity['kind'];

/* ───────────────────────── links ───────────────────────── */

export type LineStyle = 'solid' | 'dashed' | 'dotted';
export type LinkDirection = 'none' | 'forward' | 'back' | 'both';

/**
 * One end of a link: an entity id, or, for a theme line, the entity plus where on it.
 * Both may be set (charts are often drawn before dates are known): on a time axis `t` wins when present, else `x`; without a time axis `x`
 * is used. With neither, the point on the line nearest the other end.
 */
export type LinkEnd = Id | { id: Id; t?: TimeValue; x?: number };

export type NetworkLink = {
	id: Id;
	from: LinkEnd;
	to: LinkEnd;
	/** Arrowheads: `forward` points at `to` (default `none`). */
	direction?: LinkDirection;
	style?: LineStyle;
	/** Stroke width in chart units (default 1.5). */
	width?: number;
	color?: Color;
	intent?: Intent;
	label?: string;
	/**
	 * Bend points, in chart units, from `from` to `to`. Empty or absent: straight, and parallel links between the same two ends are fanned
	 * out automatically (in id order, unless `lane` is set).
	 */
	bends?: Point[];
	/** Fixed place in a fan of parallel links (0 = centre, ±1, ±2 …); otherwise assigned by id order. */
	lane?: number;
	z?: number;
	locked?: boolean;
	meta?: Record<string, unknown>;
};

export type NetworkItem = NetworkEntity | NetworkLink;

/* ───────────────────────── operations ───────────────────────── */

/** A field-level patch: a value sets the field, `null` deletes it (back to the default). `id` and `kind` never change. */
export type Patch<T> = { [K in Exclude<keyof T, 'id' | 'kind'>]?: T[K] | null };

export type NetworkOp =
	| { op: 'add'; item: NetworkItem; type: 'entity' | 'link' }
	| { op: 'remove'; id: Id; type: 'entity' | 'link' }
	/**
	 * A position change (the most frequent op, kept small). A theme line's moves carry `y` only. With `timeAxis` set, a timed item (an event
	 * with a start) also moves vertically only and its moves carry `y` only. No op from a gesture touches `start`, `end` or a link end's
	 * `t` unless `timeEditable` is set: then a horizontal drag or nudge of an event reports a `set` of `start` (and `end`, shifted by the same
	 * amount) in the same change as its `y` move, and a link end dragged along a theme line a `set` of that end with its new `t`.
	 */
	| { op: 'move'; id: Id; x?: number; y: number }
	| { op: 'set'; id: Id; type: 'entity'; patch: Patch<NetworkEntity> }
	| { op: 'set'; id: Id; type: 'link'; patch: Patch<NetworkLink> }
	/**
	 * An entity changes kind under the same id (icon → theme line, box → icon): links, selection and focus stay on it. The component emits it
	 * from a "change kind" action; an incoming same-id item of another kind is reconciled the same way.
	 */
	| { op: 'replace'; id: Id; item: NetworkEntity };

/** What started a change, for undo labels, telemetry, and for telling local from layout-driven moves. */
export type ChangeOrigin = 'pointer' | 'keyboard' | 'menu' | 'api' | 'layout' | 'paste';

/** The user-visible action, for an undo label ("Move 3 items"). Stable keys; the app localises them. */
export type ChangeAction =
	| 'move' | 'resize' | 'bend' | 'add-entity' | 'add-link' | 'remove' | 'label' | 'style' | 'reconnect' | 'layout' | 'paste' | 'nudge' | 'change-kind';

/**
 * One batch of operations.
 *
 * Gestures: a drag, resize, bend or link-draw is `begin` → `update`* → `end` (or `cancel`), all with the same `gesture` id. `begin` carries no
 * ops; each `update` carries the current absolute values of everything the gesture changed so far; `end` repeats the final values, so an app
 * may ignore `update` (show-only, e.g. broadcast for presence) and commit just `end`, or commit every batch and coalesce them by `gesture`
 * into one undo step. `cancel` (Escape, a lost pointer, or the item deleted remotely) carries the values as they were at `begin` as ops
 * (`move`/`set` of items still present), so peers that saw `update` broadcasts can be restored; the component has already stopped showing it.
 * Removing entities from the UI also removes their attached links, as explicit `remove` ops in the same batch.
 * Discrete actions (delete, a label committed, a style set through the API, a layout result) are one batch with `phase: 'once'`.
 *
 * Concurrency: while a gesture runs, the dragged items show the local gesture and ignore incoming x/y for them (other fields apply);
 * everything else applies at once. If an item in the gesture is removed remotely, it leaves the gesture; if that empties it, `cancel`.
 * A selected item removed remotely leaves the selection (`onselect` fires). An inline label edit on an item removed remotely is dropped.
 * Dangling links (an end that is not in `entities`, e.g. after concurrent edits) are tolerated: not drawn, not hit-tested, not listed for
 * screen readers, no error; they reappear if the end comes back.
 */
export type NetworkChange = {
	phase: 'begin' | 'update' | 'end' | 'cancel' | 'once';
	/** Same for every batch of one gesture; unique per gesture. Absent for `once`. */
	gesture?: string;
	ops: NetworkOp[];
	origin: ChangeOrigin;
	action: ChangeAction;
};

/** Applies operations to plain arrays (a reference for the semantics, and enough for apps without a CRDT). Returns new arrays; unchanged items keep identity. */
export type ApplyOps = (
	doc: { entities: readonly NetworkEntity[]; links: readonly NetworkLink[] },
	ops: readonly NetworkOp[]
) => { entities: NetworkEntity[]; links: NetworkLink[] };

/* ───────────────────────── presence ───────────────────────── */

export type Peer = {
	/** Stable per user/session. */
	peer: string;
	name: string;
	color: Color;
	/** Pointer position in chart units; null or absent hides it. */
	cursor?: Point | null;
	/** Ids this peer has selected: outlined in their colour, with their name on the first. */
	selection?: Id[];
	/** A gesture they are performing, drawn faintly (optional; positions arrive through `entities` anyway). */
	dragging?: Id[];
};

/* ───────────────────────── view state ───────────────────────── */

export type Viewport = { x: number; y: number; zoom: number };
export type Mode = 'select' | 'pan' | 'link';

export type GridOptions = {
	/** Cell size in chart units (default 16). */
	size?: number;
	snap?: boolean;
	visible?: boolean;
};

export type TimeAxis = {
	/**
	 * `proportional`: x is linear in time. `ordered`: distinct times are evenly spaced in order, gaps collapsed (a gap over three times the
	 * median one gets a break marker on the ruler and, faintly, across the chart).
	 */
	mode: 'proportional' | 'ordered';
	/**
	 * Chart units per millisecond at zoom 1 (proportional; default: the chart's time span takes 2,000 units), or units between consecutive
	 * times (ordered; default 120). The defaults follow the chart's times, so set `scale` and `origin` when times are edited.
	 */
	scale?: number;
	/** Where t = origin sits (x = 0). Default: the earliest time in the chart. */
	origin?: TimeValue;
	/** Draw the scale along the top (default true). */
	ruler?: boolean;
};

/** One tick of a time scale: its time, where it is (chart units), its label as the ruler shows it, and the label's width (pixels). */
export type NetworkTimeTick = { t: TimeValue; x: number; label: string; width: number };

/** A collapsed gap on an ordered axis: the break marker's x (chart units), halfway between the times either side of it. */
export type NetworkTimeBreak = { x: number; from: TimeValue; to: TimeValue };

/**
 * The mapping a chart's time axis uses (`timeScale()`, `ontimescale`, the `timeScale()` method): time ⇄ x in chart units (zoom 1), and the
 * ruler's calendar ticks in its zone. An app's own time views built on it line up with the chart's axis.
 */
export type NetworkTimeScale = {
	readonly mode: 'proportional' | 'ordered';
	/** The time at x = 0. */
	readonly origin: TimeValue;
	/** Chart units per millisecond (proportional), or units between consecutive distinct times (ordered). */
	readonly scale: number;
	/** The IANA zone ticks and labels are computed in (undefined: the browser's). */
	readonly timeZone: string | undefined;
	/** Ordered: the chart's distinct times, ascending (empty when proportional). */
	readonly times: readonly TimeValue[];
	/** Ordered: the collapsed gaps, in order (empty when proportional). */
	readonly breaks: readonly NetworkTimeBreak[];
	/** Chart x of a time (ordered: interpolated between the distinct times, extrapolated at the median gap beyond them). */
	x(t: TimeValue): number;
	/** The time at a chart x (the inverse of `x`). */
	t(x: number): TimeValue;
	/**
	 * The ruler's ticks between chart x `x0` and `x1` at `pxPerUnit` pixels per chart unit (the chart's zoom): the same calendar steps and
	 * labels, thinned so no two labels overlap, as the ruler draws for that view. Ordered: the distinct times, thinned to fit.
	 */
	ticks(x0: number, x1: number, pxPerUnit: number): NetworkTimeTick[];
};

/** Per-id emphasis, for search results, filters and find-path. Hidden items take no clicks and are skipped by keyboard navigation and the screen-reader list. */
export type Emphasis = {
	hidden?: ReadonlySet<Id> | readonly Id[];
	dimmed?: ReadonlySet<Id> | readonly Id[];
	highlighted?: ReadonlySet<Id> | readonly Id[];
};

/* ───────────────────────── events ───────────────────────── */

export type HitTarget =
	| { type: 'entity'; id: Id }
	| { type: 'link'; id: Id; /** Index of the segment, for "add a bend here". */ segment: number }
	| { type: 'themeline'; id: Id; at: { x: number; t?: TimeValue } }
	| { type: 'background' };

export type ContextMenuEvent = {
	target: HitTarget;
	/** Chart units. */
	point: Point;
	/** Client (viewport) pixels, to place a menu. */
	client: Point;
	/** The selection at the time (the target is added to it first, as file managers do, unless it was already in it). */
	selection: Id[];
	/** Call to suppress the component's own menu, if any (by default there is none: the app renders a ContextMenu from truss-ui). */
	preventDefault(): void;
};

/** Props of <Network>. Bindable: `selection`, `viewport`, `mode`. */
export type NetworkProps = {
	entities: readonly NetworkEntity[];
	links: readonly NetworkLink[];
	/** Accessible name of the chart (required: it is a labelled application region). */
	label: string;
	selection?: Id[];
	viewport?: Viewport;
	mode?: Mode;
	grid?: GridOptions;
	/**
	 * A time axis: an event's x comes from its `start` (and, proportional, its width from its `end`), a theme line spans its `start`..`end`,
	 * a link end with `t` attaches at that time, and a ruler (`ruler`, default on) runs along the top. Untimed items keep their own x. Timed
	 * items drag vertically only, their moves carry no `x`, and they show no resize handles.
	 */
	timeAxis?: TimeAxis | null;
	/**
	 * Times are evidence: by default no gesture changes `start`, `end` or a link end's `t`. `true`, on a time axis: a horizontal drag or a
	 * Ctrl/⌘+arrow nudge of an event sets its time, and a link end dragged along a theme line sets its `t` (snapped to the ruler's ticks when
	 * the grid snaps). Read-only wins. Without a time axis it has no effect (and logs a warning).
	 */
	timeEditable?: boolean;
	/** IANA zone for dates on event frames and the ruler (default the browser's). */
	timeZone?: string;
	emphasis?: Emphasis;
	peers?: readonly Peer[];
	/** The app's icons: SVG path data per name (single colour, 24×24 viewBox), merged over the truss set. */
	icons?: Record<string, string | string[]>;
	/** Read-only: no editing gestures, ops never emitted; selection, pan/zoom and keyboard browsing still work. */
	readonly?: boolean;
	/** Renderer (default 'auto': WebGL2 if available, else canvas 2D). */
	renderer?: 'auto' | 'webgl' | 'canvas';
	/** Interface strings (truss i18n convention). */
	labels?: Partial<NetworkLabels>;

	onchange?: (change: NetworkChange) => void;
	onselect?: (ids: Id[]) => void;
	onviewport?: (v: Viewport) => void;
	/**
	 * The time scale the chart uses, once mounted and whenever it changes (a new axis, zone or set of times; null when the axis is removed).
	 * Not during a time drag, which keeps the mapping as it was: the new one comes when the drag ends.
	 */
	ontimescale?: (scale: NetworkTimeScale | null) => void;
	/** Own pointer in chart units (null when it leaves), throttled to animation frames: broadcast it as your presence cursor. */
	oncursor?: (p: Point | null) => void;
	/** Double-click or Enter on an item (default action, e.g. open its record). Inline label editing is F2 / a slow second click. */
	onactivate?: (target: HitTarget) => void;
	oncontextmenu?: (e: ContextMenuEvent) => void;
	/**
	 * Called before an add from the UI (draw-link mode, paste, duplicate), to fill app fields (`meta`, style defaults), replace the `id` with
	 * the app's own, or veto by returning null. The returned item, with its id, is what `onchange` reports, what is selected, and what a
	 * following label edit targets. A pasted link whose end ids were replaced is remapped to the new ids.
	 */
	oncreate?: <T extends NetworkItem>(item: T, origin: ChangeOrigin) => T | null;
};

/** Imperative API (bind:this). Everything here that changes the document does so through `onchange`, never directly. */
export interface NetworkApi {
	fit(ids?: Id[], options?: { padding?: number; animate?: boolean }): void;
	zoomTo(zoom: number, around?: Point): void;
	/** Scrolls an item into view and gives it keyboard focus (not selection). */
	focusItem(id: Id): void;
	editLabel(id: Id): void;
	/** Chart ⇄ client coordinates. */
	toChart(client: Point): Point;
	toClient(chart: Point): Point;
	/**
	 * Runs a layout in a worker; reports the result as one `once` change (`origin` and `action` `'layout'`) of absolute moves for what moved,
	 * at the start of the animation to it. Resolves when the animation ends; rejects with an AbortError when cancelled (through `signal`, or by a
	 * newer `layout()`), reporting nothing. Read-only, it resolves without computing or reporting anything.
	 */
	layout(kind: LayoutKind, options?: LayoutOptions): Promise<void>;
	/** A standalone SVG document of the chart, built from its model (not a screenshot). Rejects with an InvalidStateError once unmounted. */
	exportSvg(options?: ExportOptions): Promise<string>;
	/** An image/png of the chart, drawn by the canvas renderer at `scale` (default the pixel ratio, at least 2), lowered to fit canvas limits. */
	exportPng(options?: ExportOptions & { scale?: number }): Promise<Blob>;
	/** Opens the browser's print dialog for the chart, split into pages (orientation chosen for the fewest when omitted); resolves when it closes. */
	print(
		options?: ExportOptions & {
			pageSize?: 'a4' | 'letter' | 'a3';
			orientation?: 'portrait' | 'landscape';
			/** `actual` (default): the chart's own size; `page`: shrunk to one page; a number: shrunk to at most that many pages across. Never more than 100 pages. */
			fit?: 'actual' | 'page' | number;
		}
	): Promise<void>;
	/** Changes an entity's kind under the same id: reports a `replace` op (action `change-kind`, origin `api`); links, selection and focus stay on it. */
	changeKind(id: Id, item: NetworkEntity): void;
	/** The time scale the chart is using now (its ruler's font and zone included), or null without a time axis. The same object until the mapping changes. */
	timeScale(): NetworkTimeScale | null;
}

/* ───────────────────────── layout and export (P2) ───────────────────────── */

export type LayoutKind = 'force' | 'circular' | 'hierarchical' | 'grouped' | 'minimize-crossings' | 'themeline-order';

export type LayoutOptions = {
	/** Only these move (others, and locked ones, are obstacles); default the selected entities if any, else every visible entity. */
	ids?: Id[];
	/** Cancels the layout: the promise rejects with an AbortError and nothing is reported. After the result was reported it only ends the animation. */
	signal?: AbortSignal;
	/**
	 * Animate to the result (default true unless reduced motion, or more than 400 entities move). The change is reported once, with the final
	 * positions, when the animation starts.
	 */
	animate?: boolean;
	/** hierarchical: root ids and direction. */
	roots?: Id[];
	direction?: 'down' | 'up' | 'right' | 'left';
	/** grouped: a group key per id (e.g. from `meta`); each group is laid out as a cluster around its hub (ids without one are groups of their own). */
	groupOf?: (id: Id) => string | undefined;
	/** The gap between neighbours, in chart units (default 48). */
	spacing?: number;
};

export type ExportOptions = {
	/** `all` (default): every entity not hidden; `selection`: the selected entities and the links between them; `viewport`: what is on screen. */
	scope?: 'all' | 'selection' | 'viewport';
	/** Include presence and selection outlines (default false). */
	overlays?: boolean;
	/** `theme` (default): the theme's surface colour; `transparent`: none. */
	background?: 'theme' | 'transparent';
	/** The colours' scheme, whatever the page shows (default `current`; `light` for print). */
	theme?: 'light' | 'dark' | 'current';
};

/* ───────────────────────── accessibility (contract, not types) ─────────────────────────
 * - The canvas is one focusable application region; Tab enters it, arrows move focus between items spatially, Space toggles selection,
 *   Shift+arrows extend it, Ctrl/⌘+arrows move the selection (nudge; Shift for a grid cell), Enter activates, F2 edits the label,
 *   Delete removes, L starts a link from the focused item, Escape cancels, +/− zoom, 0 fits.
 * - A visually hidden, synchronised list (entities, each with its links) is the screen-reader alternative; it follows emphasis and selection
 *   and announces remote changes politely, throttled.
 * - Every keyboard action reports the same ops as the pointer equivalent (origin 'keyboard').
 */

export type NetworkLabels = {
	/** Role description of the chart region ('network chart'). */
	chart: string;
	/** Name of the screen-reader list of entities and their links. */
	itemList: string;
	/** A link in the screen-reader list: '{from} to {to}'. */
	linkFromTo: string;
	/** Announced when the selection changes: '{count} selected'. */
	selectedCount: string;
	/** Peers' selections in the screen-reader list: 'selected by {name}'. */
	peerSelected: string;
	/** Name of the inline label field. */
	editLabel: string;
	/** Name of the time ruler (its screen-reader equivalent states the visible range). */
	timeAxis: string;
	/** Name of the minimap (P2). */
	minimap: string;
	/** Keyboard help, the chart's description. */
	instructions: string;
	/** Marks a selected item in the screen-reader list. */
	selected: string;
	/** Name of an entity without a label. */
	unnamed: string;
	/** Announced (politely, throttled) when others change the chart: '{added} added, {changed} changed, {removed} removed'. */
	remoteChanges: string;
	/** Announced when a link is being drawn from the keyboard: 'Linking from {from}: arrows pick the other end, Enter links, Escape cancels'. */
	linking: string;
};
