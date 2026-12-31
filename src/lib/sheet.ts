// @internal The snap-point sheet shared by BottomSheet and ResponsivePanel (#215, #304): snap sizes, the handle's drag with velocity snapping,
// tap-to-cycle and the keys. The components own the markup and the `--h` height; this owns the arithmetic and the gesture.
import { startDrag } from './drag.js';

/** A snap point: a number is px, `"50%"` a share of the room above the keyboard and below the top safe area. */
export type Snap = number | `${number}%`;

/** The CSS height of a snap, against `--avail` (the room the sheet may take). */
export const snapCss = (s: Snap): string => (typeof s === 'number' ? `min(${Math.max(0, s)}px, var(--avail))` : `calc(var(--avail) * ${parseFloat(s) / 100})`);

/** The px of each snap for `avail` px of room. */
export const snapSizes = (snaps: Snap[], avail: number): number[] => snaps.map((s) => (typeof s === 'number' ? Math.min(Math.max(0, s), avail) : (avail * parseFloat(s)) / 100));

/** The index of the snap closest to `h` px. */
export function nearestSnap(px: number[], h: number): number {
	let best = 0;
	for (let i = 1; i < px.length; i++) if (Math.abs(px[i] - h) < Math.abs(px[best] - h)) best = i;
	return best;
}

/** The snap the handle's key moves to (ArrowUp raises, ArrowDown lowers, Home is the peek, End the top), or `undefined` for any other key. */
export function snapForKey(key: string, cur: number, last: number): number | undefined {
	return key === 'ArrowUp' ? cur + 1 : key === 'ArrowDown' ? cur - 1 : key === 'Home' ? 0 : key === 'End' ? last : undefined;
}

export type SheetHandleOptions = {
	/** The sheet element (its height is where a drag starts). */
	el: () => HTMLElement;
	/** The px of every snap right now. */
	sizes: () => number[];
	/** The live drag height, `undefined` when the drag ends. */
	drag: (h: number | undefined) => void;
	/** Rest at snap `i` (clamped by the caller). */
	go: (i: number) => void;
};

/** The handle's pointer and click behaviour: a drag follows the pointer between the smallest and largest snap and settles on the nearest one, nudged by the release velocity; a tap (no drag) cycles to the next snap. */
export function sheetHandle(o: SheetHandleOptions) {
	let suppress = false;
	let stop: (() => void) | undefined;
	return {
		pointerdown(e: PointerEvent) {
			if (stop) return;
			const start = o.el().offsetHeight;
			const px = o.sizes();
			const lo = Math.min(...px), hi = Math.max(...px);
			let samples: { t: number; y: number }[] = [];
			let moved = false;
			let h: number | undefined;
			stop = startDrag(e, {
				threshold: 4,
				cursor: 'grabbing',
				move(ev, _dx, dy) {
					moved = true;
					h = Math.min(Math.max(start - dy, lo), hi);
					o.drag(h);
					// every point the browser coalesced into this move (#446): a busy main thread can fold a whole flick into one
					// pointermove, which as a single sample would carry no velocity and settle like a slow drag
					const pts = ev.getCoalescedEvents?.() ?? [];
					for (const c of pts.length ? pts : [ev]) samples.push({ t: c.timeStamp, y: c.clientY });
					samples = samples.filter((s) => ev.timeStamp - s.t <= 100);
				},
				end(ev, cancelled) {
					if (moved) { suppress = true; setTimeout(() => (suppress = false)); }
					// velocity (px/ms, downward positive) over the last 100ms; a pointer that rested before release carries none
					const a = samples[0], b = samples[samples.length - 1];
					const v = !cancelled && a && b && b.t > a.t && ev.timeStamp - b.t < 80 ? (b.y - a.y) / (b.t - a.t) : 0;
					// the velocity nudges at most one snap past where the sheet would settle at rest: a flick goes one snap further,
					// however fast the pointer (a fast machine reports tiny intervals, so an unbounded projection could skip snaps)
					if (moved) {
						const at = h ?? start, rest = nearestSnap(px, at);
						o.go(Math.min(Math.max(nearestSnap(px, at - v * 200), rest - 1), rest + 1));
					}
					stop = undefined;
					o.drag(undefined);
				}
			});
			// a press that is not a drag (a mouse button other than the primary) leaves `stop` unset
		},
		/** A tap on the handle: the next snap, wrapping from the top to the peek. Ignored right after a drag. */
		click(cur: number, last: number) {
			if (!suppress) o.go(cur >= last ? 0 : cur + 1);
		},
		dispose() {
			stop?.();
		}
	};
}
