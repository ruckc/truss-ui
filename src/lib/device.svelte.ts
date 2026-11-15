import { narrowBreakpoint, onBreakpointsChange } from './breakpoints.js';
import { mediaMatches, watchMedia } from './env.js';

/** The media query behind each flag of `device`. Override any of them once with `configureDevice`. */
export type DeviceQueries = {
	/** Phone-sized viewport. Default: the same width as `narrow`, so it agrees with Shell, BottomNav and Navbar. */
	phone: string;
	/** Narrow viewport (`max-width: NARROW_BREAKPOINT`). */
	narrow: string;
	/** A tablet-sized or smaller viewport, used by `compactEditing` together with `coarse`. */
	compact: string;
	/** The primary pointer is coarse (a finger). */
	coarse: string;
	/** The primary pointer is fine (a mouse, trackpad or pen). */
	fine: string;
	/** The primary input can hover. */
	hover: string;
	/** Any available pointer is coarse: the device has a touch screen. */
	touch: string;
	/** The user asked for reduced motion. */
	reducedMotion: string;
};

/** `phone` and `narrow` follow the app-wide narrow breakpoint (`configureBreakpoints`) unless `configureDevice` overrode them. */
const DEFAULTS: DeviceQueries = {
	get phone() { return `(max-width: ${narrowBreakpoint()}px)`; },
	get narrow() { return `(max-width: ${narrowBreakpoint()}px)`; },
	compact: '(max-width: 1023px)',
	coarse: '(pointer: coarse)',
	fine: '(pointer: fine)',
	hover: '(hover: hover)',
	touch: '(any-pointer: coarse)',
	reducedMotion: '(prefers-reduced-motion: reduce)'
};
const KEYS = Object.keys(DEFAULTS) as (keyof DeviceQueries)[];
/** What the server, and the first client render before it settles, assume: a desktop with a mouse. */
const DESKTOP: Record<keyof DeviceQueries, boolean> = { phone: false, narrow: false, compact: false, coarse: false, fine: true, hover: true, touch: false, reducedMotion: false };

class Device {
	#over: Partial<DeviceQueries> = {};
	/** The query in force: an override from `configureDevice`, else the default (which follows `configureBreakpoints`). */
	#q(k: keyof DeviceQueries): string { return this.#over[k] ?? DEFAULTS[k]; }
	#on = $state({ ...DESKTOP });
	#ready = $state(false);
	#started = false;
	#stops: (() => void)[] = [];

	constructor() {
		// the default narrow breakpoint changed: re-read the queries that follow it
		onBreakpointsChange(() => { if (this.#started) this.#listen(); });
	}
	#start() {
		this.#started = true;
		// after the current (hydration) render, so the first client render matches the server markup and the flags then settle
		queueMicrotask(() => this.#listen());
	}
	#listen() {
		for (const stop of this.#stops) stop();
		this.#stops = [];
		this.#ready = true;
		if (typeof matchMedia !== 'function') return; // no media queries here (jsdom): stay a desktop
		for (const k of KEYS) {
			this.#on[k] = mediaMatches(this.#q(k));
			this.#stops.push(watchMedia(this.#q(k), (m) => (this.#on[k] = m)));
		}
	}
	#get(k: keyof DeviceQueries) {
		if (!this.#started && typeof window !== 'undefined') this.#start();
		return this.#on[k];
	}

	/** Whether the flags have been read from the browser: false on the server and in the first client render, true once they have settled (also true where there are no media queries). */
	get settled() { this.#get('phone'); return this.#ready; }
	/** Phone-sized viewport (default: `max-width: NARROW_BREAKPOINT`). */
	get phone() { return this.#get('phone'); }
	/** Narrow viewport (`max-width: NARROW_BREAKPOINT`), whatever the device. */
	get narrow() { return this.#get('narrow'); }
	/** `(pointer: coarse)`: the primary pointer is a finger. */
	get coarse() { return this.#get('coarse'); }
	/** `(pointer: fine)`: the primary pointer is a mouse, trackpad or pen. */
	get fine() { return this.#get('fine'); }
	/** `(hover: hover)`: the primary input can hover, so hover-only affordances are usable. */
	get hover() { return this.#get('hover'); }
	/** `(any-pointer: coarse)`: the device has a touch screen (it may also have a mouse). */
	get touch() { return this.#get('touch'); }
	/** `(prefers-reduced-motion: reduce)`. */
	get reducedMotion() { return this.#get('reducedMotion'); }
	/** Complex editors are unsupported: a phone, or a coarse pointer on a tablet-sized viewport (under 1024px). */
	get compactEditing() { return this.phone || (this.coarse && this.#get('compact')); }

	/** Replaces the media query of any flag, then re-reads them all (see `configureDevice`). */
	configure(queries: Partial<DeviceQueries>) {
		for (const k of KEYS) if (queries[k]) this.#over[k] = queries[k];
		if (this.#started) this.#listen();
	}
	/** Restores the default queries (for tests). */
	reset() {
		this.#over = {};
		for (const k of KEYS) this.#on[k] = DESKTOP[k];
		this.#ready = false;
		for (const stop of this.#stops) stop();
		this.#stops = [];
		this.#started = false; // the next read starts it again
	}
}

/**
 * A reactive description of the device: `device.phone`, `.narrow`, `.coarse`, `.fine`, `.hover`, `.touch`, `.reducedMotion` and `.compactEditing`.
 * On the server (and in the first client render, so hydration matches) it assumes a desktop; in the browser it settles right after hydration and then follows the media queries live.
 * For layout prefer a CSS media query, which has no flash; use this to decide what to mount or run.
 */
export const device = new Device();

/** Overrides the media query behind any `device` flag, once at startup, e.g. so it agrees with a Shell `breakpoint`: `configureDevice({ phone: '(max-width: 767px)' })`. */
export function configureDevice(queries: Partial<DeviceQueries>): void {
	device.configure(queries);
}

/** Restores the default queries and the desktop values. Meant for tests. */
export function resetDevice(): void {
	device.reset();
}
