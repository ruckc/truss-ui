// A small drag-and-drop protocol shared by DataTable rows and Tree nodes (and anything else that wants to join):
// a payload, a registry of drop zones, hit-testing, a drag ghost, a cut / paste clipboard for the keyboard and live announcements.
// The pointer part sits on `startDrag`, so a payload drag ends, cancels and cleans up like every other drag.

import { startDrag } from './drag.js';

/** What a drag carries. `label` is the drag image text, e.g. "3 items". */
export interface DragPayload {
	type: string;
	items: unknown[];
	label: string;
}

export type DropPosition = 'before' | 'after' | 'inside';

/** What a zone found under the pointer: `key` names the target (a row id, a node id), `position` where in it. */
export interface DropHit {
	key: string;
	position?: DropPosition;
}

/** A region that accepts payloads. Register it with `registerDropZone`. */
export interface DropZone<H extends DropHit = DropHit> {
	/** The region's root: the pointer must be inside it for the zone to be asked. */
	el: Element;
	/** The target under the pointer, or null when this payload cannot be dropped there. `under` is the element at the pointer; `source` is the identity the drag started with. */
	hit(x: number, y: number, under: Element, payload: DragPayload, source: unknown): H | null;
	/** Show (or with null, clear) the drop indicator. */
	indicate(hit: H | null): void;
	/** The payload was released on `hit`. */
	drop(payload: DragPayload, hit: H, source: unknown): void;
}

const zones = new Set<DropZone<any>>();

/** Make a region a drop target. Returns the function that unregisters it (return it from an `$effect`). */
export function registerDropZone<H extends DropHit>(zone: DropZone<H>): () => void {
	zones.add(zone);
	return () => void zones.delete(zone);
}

/** The innermost registered zone that contains `el`. */
function zoneAt(el: Element | null): DropZone | undefined {
	let best: DropZone | undefined;
	if (el) for (const z of zones) if (z.el.contains(el) && (!best || best.el.contains(z.el))) best = z;
	return best;
}

// ---------- live announcements: one polite region for the whole page
let region: HTMLElement | undefined;
let flip = false;
/** Announce a drag-and-drop outcome to screen readers. */
export function announce(message: string) {
	if (typeof document === 'undefined') return;
	if (!region?.isConnected) {
		region = document.createElement('div');
		region.setAttribute('role', 'status');
		region.setAttribute('aria-live', 'polite');
		region.className = 'tr-visually-hidden';
		region.dataset.trDndLive = '';
		region.style.cssText = 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
		document.body.append(region);
	}
	region.textContent = message + ((flip = !flip) ? '' : ' '); // a repeated message is still announced
}

// ---------- keyboard alternative: cut a payload, then paste it on a target
let cut: { payload: DragPayload; source: unknown; clear?: () => void } | null = null;
/** Put a payload on the cut clipboard (Ctrl+X). `clear` runs when it is replaced or cleared, so the source can drop its "cut" styling. */
export function cutPayload(payload: DragPayload, source: unknown, clear?: () => void) {
	clearCut();
	cut = { payload, source, clear };
}
/** The cut payload waiting to be pasted, if any. */
export function peekCut(): { payload: DragPayload; source: unknown } | null {
	return cut;
}
/** Forget the cut payload (after a paste, or Escape). */
export function clearCut() {
	const c = cut;
	cut = null;
	c?.clear?.();
}

// ---------- the drag itself
function swallowClick(pending: boolean) {
	const eat = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); };
	window.addEventListener('click', eat, true);
	const off = () => setTimeout(() => window.removeEventListener('click', eat, true));
	if (pending) window.addEventListener('pointerup', off, { capture: true, once: true });
	else off();
}

export interface PayloadDragOptions {
	/** Who started the drag (the component instance). Zones receive it, so a component can tell its own drags from foreign ones. */
	source: unknown;
	/** Called once, when the pointer has travelled far enough to start. Return null to abort (nothing is dragged and the press stays a click). */
	payload(): DragPayload | null;
	/** The drag started. */
	onstart?(payload: DragPayload): void;
	/** Every pointer move while dragging (for edge auto-scroll, say). */
	onmove?(ev: PointerEvent): void;
	/** The drag is over: `dropped` when a zone took it, `cancelled` for Escape, pointercancel or a lost capture. Not called by the dispose function; announce a cancel here. */
	onend?(dropped: boolean, cancelled: boolean): void;
	/** Pixels before the drag starts (default 5). */
	threshold?: number;
	/** The element that captures the pointer; defaults to `e.currentTarget`. */
	target?: Element | null;
}

/**
 * Start dragging a payload from a `pointerdown`. Follows the pointer with a ghost labelled `payload.label`, asks the registered
 * drop zones what is under it (showing their indicator), and on release calls the zone's `drop`. Escape, `pointercancel` and a lost
 * capture cancel it. Returns a dispose function (for unmounting mid-drag), or `undefined` when nothing started (see `startDrag`).
 */
export function startPayloadDrag(e: PointerEvent, o: PayloadDragOptions): (() => void) | undefined {
	let payload: DragPayload | null = null;
	let ghost: HTMLElement | undefined;
	let zone: DropZone | undefined;
	let hit: DropHit | null = null;
	let stop: (() => void) | undefined;

	const clear = () => {
		window.removeEventListener('keydown', onKey, true);
		ghost?.remove();
		ghost = undefined;
		zone?.indicate(null);
		zone = undefined;
		hit = null;
	};
	function onKey(ev: KeyboardEvent) {
		if (ev.key !== 'Escape') return;
		ev.preventDefault();
		ev.stopPropagation();
		stop?.();
		clear();
		swallowClick(true);
		o.onend?.(false, true);
	}
	const move = (ev: PointerEvent) => {
		if (!payload) {
			payload = o.payload();
			if (!payload) { stop?.(); return; }
			ghost = document.createElement('div');
			ghost.setAttribute('aria-hidden', 'true');
			ghost.setAttribute('data-tr-drag-ghost', '');
			ghost.textContent = payload.label;
			ghost.style.cssText = 'position:fixed;z-index:400;pointer-events:none;padding:2px 10px;border-radius:var(--tr-radius-sm);background:var(--tr-surface-container-highest);color:var(--tr-on-surface);box-shadow:0 2px 8px rgb(0 0 0 / 0.3);font-size:0.85em;white-space:nowrap';
			document.body.append(ghost);
			window.addEventListener('keydown', onKey, true);
			o.onstart?.(payload);
		}
		ghost!.style.left = `${ev.clientX + 12}px`;
		ghost!.style.top = `${ev.clientY + 12}px`;
		const under = document.elementFromPoint(ev.clientX, ev.clientY);
		const z = zoneAt(under);
		const h = z && under ? z.hit(ev.clientX, ev.clientY, under, payload, o.source) : null;
		if (z !== zone) zone?.indicate(null);
		if (z !== zone || h?.key !== hit?.key || h?.position !== hit?.position) z?.indicate(h);
		zone = z;
		hit = h;
		o.onmove?.(ev);
	};
	stop = startDrag(e, {
		threshold: o.threshold ?? 5,
		cursor: 'grabbing',
		target: o.target,
		move,
		end: (ev, cancelled) => {
			if (!payload) return;
			const z = zone, h = hit, p = payload;
			clear();
			swallowClick(cancelled && ev.pointerType === 'mouse'); // a cancelled mouse is still held: eat the click its release makes
			if (!cancelled && z && h) z.drop(p, h, o.source);
			o.onend?.(!cancelled && !!z && !!h, cancelled);
		}
	});
	if (!stop) return undefined;
	return () => {
		stop?.();
		clear();
	};
}
