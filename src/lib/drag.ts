// One pointer-drag primitive shared by every draggable component, so they all end, cancel and clean up the same way.

export interface DragOptions {
	/** Called for every pointer move once the drag is running, with the offset from where the press began. */
	move(ev: PointerEvent, dx: number, dy: number): void;
	/**
	 * Called exactly once when the gesture finishes (also if it never got past `threshold`).
	 * `cancelled` is true for `pointercancel` and for a lost pointer capture, false for a normal release.
	 * It is not called by the dispose function.
	 */
	end?(ev: PointerEvent, cancelled: boolean): void;
	/** Cursor shown on the whole document while the drag runs. */
	cursor?: string;
	/**
	 * Pixels the pointer must travel before the drag starts (default 0: it starts at once).
	 * Until then nothing is captured and the text stays selectable, so a plain click still reaches the element under the pointer.
	 */
	threshold?: number;
	/**
	 * The element that captures the pointer. Pass it explicitly (the element your handler is attached to): with Svelte 5 event delegation, or a handler
	 * forwarded through a wrapper component, `e.currentTarget` can be an ancestor like `document` or a different element than the one you meant.
	 * When omitted it is `e.currentTarget` if that is an Element, else the element the press landed on (`e.target`).
	 * Only losing the capture on this element cancels the drag; the implicit capture a touch gives the pressed child (a Button's label or icon)
	 * is released when this element takes over, and that handoff is ignored.
	 */
	target?: Element | null;
}

const TYPES = ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'] as const;

// Concurrent drags (two fingers) share one saved style so the last one to finish restores the original.
let active = 0;
let saved = { select: '', cursor: '' };
function lock(cursor: string | undefined) {
	const s = document.documentElement.style;
	if (!active++) saved = { select: s.userSelect, cursor: s.cursor };
	s.userSelect = 'none';
	s.cursor = cursor ?? saved.cursor;
}
function unlock() {
	if (--active) return;
	const s = document.documentElement.style;
	s.userSelect = saved.select;
	s.cursor = saved.cursor;
}

/**
 * Start a pointer drag from a `pointerdown` event. Returns a dispose function that abandons the drag
 * (for a component that unmounts mid-drag), or `undefined` when nothing started: only the primary button,
 * a touch or a pen contact starts a drag.
 *
 * While it runs the pointer is captured, `user-select: none` and `cursor` are set on the document root,
 * and `move` follows the pointer even outside the element. `pointerup`, `pointercancel` and a lost capture end it.
 */
export function startDrag(e: PointerEvent, o: DragOptions): (() => void) | undefined {
	if (e.button !== 0) return undefined;
	const ct = e.currentTarget;
	const target = o.target ?? (ct instanceof Element ? ct : (e.target as Element | null));
	const id = e.pointerId, x0 = e.clientX, y0 = e.clientY, threshold = o.threshold ?? 0;
	let running = false, done = false;

	const begin = () => {
		running = true;
		lock(o.cursor);
		try { target?.setPointerCapture(id); } catch { /* the pointer is no longer active; the window listeners still follow it */ }
	};
	const detach = () => {
		done = true;
		for (const t of TYPES) window.removeEventListener(t, onEvent as EventListener, true);
		if (running) unlock();
		running = false;
	};
	const onEvent = (ev: PointerEvent) => {
		if (ev.pointerId !== id) return;
		// only losing the capture on our own element is a real cancel; the touched child's implicit capture is handed over to `target` and fires its own lostpointercapture first
		if (ev.type === 'lostpointercapture' && target && ev.target !== target) return;
		if (ev.type === 'pointermove') {
			const dx = ev.clientX - x0, dy = ev.clientY - y0;
			if (!running) {
				if (Math.hypot(dx, dy) < threshold) return;
				begin();
			}
			o.move(ev, dx, dy);
			return;
		}
		detach();
		o.end?.(ev, ev.type !== 'pointerup');
	};

	for (const t of TYPES) window.addEventListener(t, onEvent as EventListener, true);
	if (!threshold) begin();
	return () => {
		if (done) return;
		detach();
		try { target?.releasePointerCapture(id); } catch { /* already released */ }
	};
}
