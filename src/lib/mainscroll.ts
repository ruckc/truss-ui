import type { Attachment } from 'svelte/attachments';

/**
 * #358: Shell's `<main>` scrolls, not the window, so a router's scroll handling (which moves the window) never reaches it. The app tells the shell
 * when a navigation has rendered, with `shellNavigated` (in SvelteKit: `afterNavigate(shellNavigated)` in a layout that stays mounted with the Shell),
 * and the outermost mounted Shell scrolls its `main` as the router would scroll the window. Same-document entry changes (shallow routing, `#hash`
 * entries), which routers do not report, are followed through the Navigation API (`currententrychange`), else `popstate`/`hashchange`.
 */

/** What `shellNavigated` accepts: SvelteKit's `AfterNavigate` as is, or `{ type, to: { url } }` from any other router. */
export type ShellNavigation = {
	/** SvelteKit: `'enter' | 'link' | 'goto' | 'popstate' | 'form'`. Other routers: `'push' | 'replace' | 'traverse' | 'reload'`. Anything else is ignored (with a warning in dev). */
	type: 'enter' | 'link' | 'goto' | 'popstate' | 'form' | 'push' | 'replace' | 'traverse' | 'reload' | (string & {});
	/** The URL now shown. Defaults to `location`. */
	to?: { url: URL | string } | null;
};

const STORE = 'truss:main-scroll';
const MAX = 100;
/** How long a restore waits for late content to make room for (or to render) its target. */
const CAP = 3000;

type Entry = { key: string; url: URL; doc: string; reset: number | undefined };
type Shell = { el: HTMLElement; on: () => boolean; go: (to: number | string, fallback?: number) => number | undefined; capture: (key: string) => void; settle: (key: string, y: number | undefined) => void };
type NavLike = EventTarget & { currentEntry: { key: string } | null };

const shells: Shell[] = [];
/** The outermost mounted Shell: the first in document order (with sibling Shells, the earlier one). Updated as Shells mount and unmount. */
let outermost: Shell | undefined;
const positions = new Map<string, number>();
/** Keys changed in this document since the last save: only these are written, merged into what is stored (other documents, frames). */
const dirty = new Set<string>();
/** The entry whose page `main` shows. */
let cur: Entry | undefined;
/**
 * A same-page entry change seen before the router reports it (SvelteKit pushes, replaces and shallow-routes before it renders): the entry it
 * replaced, for the `shellNavigated` call with the same key that follows, which compares against it (reset counter, #hash).
 */
let stash: { key: string; prev: Entry } | undefined;
/** Nothing is recorded or scrolled before the app's first `shellNavigated` call. */
let started = false;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

const nav = () => (globalThis as { navigation?: NavLike }).navigation;
const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
/**
 * The current history entry. Key: the Navigation API's entry key, else SvelteKit's history index (3.x `sveltekit:metadata.historyIndex`, 2.x
 * `sveltekit:history`), else the URL. `doc` is the page that entry renders: a shallow SvelteKit entry renders `pageUrl`. `reset` is SvelteKit 3's reset counter.
 */
function entry(url?: string): Entry {
	const st = history.state as Record<string, unknown> | null;
	const m = st?.['sveltekit:metadata'] as { historyIndex?: unknown; resetIndex?: unknown; pageUrl?: unknown } | undefined;
	const u = new URL(url ?? location.href, location.href);
	const i = num(m?.historyIndex) ?? num(st?.['sveltekit:history']);
	const page = typeof m?.pageUrl === 'string' ? new URL(m.pageUrl, location.href) : u;
	return { key: nav()?.currentEntry?.key ?? (i !== undefined ? `sk:${i}` : u.href), url: u, doc: page.pathname + page.search, reset: num(m?.resetIndex) };
}

function persist() {
	clearTimeout(saveTimer);
	if (!dirty.size) return;
	try {
		const stored: Record<string, number> = JSON.parse(sessionStorage.getItem(STORE) ?? '{}') ?? {};
		for (const k of dirty) { delete stored[k]; const v = positions.get(k); if (v !== undefined) stored[k] = v; }
		const keys = Object.keys(stored);
		for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) delete stored[k];
		sessionStorage.setItem(STORE, JSON.stringify(stored));
		dirty.clear();
	} catch { /* storage unavailable: kept in memory only */ }
}
const onVisibility = () => { if (document.visibilityState === 'hidden') persist(); };
function remember(key: string, top: number | undefined) {
	positions.delete(key);
	if (top !== undefined) positions.set(key, Math.round(top));
	while (positions.size > MAX) positions.delete(positions.keys().next().value!);
	dirty.add(key);
	clearTimeout(saveTimer);
	saveTimer = setTimeout(persist, 150);
}
/** The driven Shell: the outermost one, if its `scrollRestoration` is on (an outer Shell that is off leaves every Shell alone). */
const live = () => (outermost?.on() ? outermost : undefined);
const keepsScroll = (a: Entry, b: Entry) => a.reset !== undefined && b.reset !== undefined && a.reset === b.reset;

/**
 * An entry change the router has not reported (yet): follow it now if it keeps the page (shallow routing, `#hash` entries, back/forward between them).
 * With the Navigation API the outgoing entry's position is captured first, as SvelteKit captures the window's.
 */
function entryChanged(traverse: boolean, captured: boolean) {
	if (!started || !cur) return;
	const shell = live();
	if (captured) shell?.capture(cur.key);
	const next = entry();
	stash = undefined;
	if (next.doc !== cur.doc) return; // another page: `shellNavigated` takes over once it has rendered
	const prev = cur;
	cur = next;
	if (traverse) {
		if (shell && !keepsScroll(prev, next) && (captured || positions.has(next.key))) shell.go(positions.get(next.key) ?? 0);
		return;
	}
	stash = { key: next.key, prev };
	if (captured) return;
	// without the Navigation API a #hash entry is seen once the browser has scrolled to its target: that is the new entry's position
	shell?.capture(next.key);
	// SvelteKit re-keys it from its URL (popstate) to its history index (hashchange): drop the URL-keyed leftover
	if (prev.key === prev.url.href && prev.key !== next.key && prev.url.href === next.url.href) remember(prev.key, undefined);
}
const onEntry = (e: Event) => entryChanged((e as Event & { navigationType?: string }).navigationType === 'traverse', true);
const onPop = () => entryChanged(true, false);
// after the other hashchange listeners: SvelteKit's, registered later than a hydrated Shell's, writes the entry's history index in its own
const onHash = () => setTimeout(() => entryChanged(false, false));

/**
 * Call once per navigation, after the new page has rendered. In SvelteKit, in a layout that stays mounted with the Shell (the root `+layout.svelte`):
 * `afterNavigate(shellNavigated)`. Another router: `shellNavigated({ type: 'push' | 'replace' | 'traverse' | 'reload', to: { url } })`, also after a
 * `history.pushState` that keeps the page (so the new entry gets its own position) when the browser lacks the Navigation API.
 */
export function shellNavigated(n: ShellNavigation): void {
	if (typeof window === 'undefined') return;
	const t = n.type;
	const kind = t === 'enter' || t === 'reload' ? 'enter' : t === 'popstate' || t === 'traverse' ? 'traverse' : t === 'replace' ? 'replace' : t === 'push' || t === 'link' || t === 'goto' || t === 'form' ? 'push' : undefined;
	if (!kind) {
		if ((import.meta as { env?: { DEV?: boolean } }).env?.DEV) console.warn(`shellNavigated: unknown navigation type "${t}", ignored`);
		return;
	}
	started = true;
	const raw = n.to?.url;
	const next = entry(raw === undefined ? undefined : String(raw));
	// a same-page change already followed (and its outgoing position captured) when the entry changed: compare with the entry it replaced
	const early = kind !== 'enter' && kind !== 'traverse' && stash?.key === next.key ? stash.prev : undefined;
	stash = undefined;
	const prev = early ?? cur ?? next;
	const shell = live();
	// without the Navigation API, a same-page push or replace is first seen here: the page still shows the outgoing entry's position
	if (shell && !early && kind !== 'enter' && next.doc === prev.doc && next.key !== prev.key) shell.capture(prev.key);
	cur = next;
	if (!shell) return;
	if (kind === 'enter') { const y = positions.get(next.key); if (y !== undefined) shell.go(y); return; }
	if (kind === 'traverse') { if (!keepsScroll(prev, next)) shell.go(positions.get(next.key) ?? 0); return; }
	const counters = prev.reset !== undefined && next.reset !== undefined;
	const hash = next.url.hash.slice(1);
	let y: number | undefined;
	if (next.doc === prev.doc) {
		// same page: a new #hash scrolls to its target (pushState never does); a reset (SvelteKit's link to the page itself, goto with reset) goes to the top
		if (hash && next.url.hash !== prev.url.hash) y = shell.go(hash);
		else if (counters && next.reset !== prev.reset) y = shell.go(0);
	} else {
		const replace = kind === 'replace' || (t !== 'push' && next.key === prev.key);
		if (counters ? next.reset !== prev.reset : !replace || next.url.pathname !== prev.url.pathname) y = shell.go(hash || 0, 0);
	}
	// the entry starts from what it shows now: a key reused after back + a new push must not bring back an older page's position
	shell.settle(next.key, y);
}

/** @internal Registers Shell's `<main>` for `shellNavigated`; `on` is Shell's `scrollRestoration`. */
export function mainScroll(on: () => boolean): Attachment<HTMLElement> {
	return (el) => {
		if (!shells.length && !cur) {
			try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem(STORE) ?? '{}') ?? {})) if (typeof v === 'number') positions.set(k, v); } catch { /* none */ }
			cur = entry();
		}
		/** No box (`hidden`, `display: none`, as in narrow panel mode): `scrollTop` cannot be set; a scroll is queued until it has one. */
		const boxless = () => el.hidden || el.getClientRects().length === 0;
		/** Not shown (no box, or `visibility: hidden` as a maximized aside sets it): reflow or scroll anchoring meanwhile is nobody's scroll, so nothing is recorded. */
		const unseen = () => boxless() || (typeof el.checkVisibility === 'function' && !el.checkVisibility({ visibilityProperty: true }));
		let pending: (() => void) | undefined;
		let expected = 0;
		/** The last position a real scroll left `main` at (content shrinking under it does not count). */
		let last = { y: el.scrollTop, h: el.scrollHeight };
		/** Content shrank under `main` (a spinner, a shorter page) and clamped it: nobody scrolled. */
		const clamped = (y: number, h: number) => y < last.y && h < last.h && y >= h - el.clientHeight - 1;
		/** A new baseline: this code scrolled, a page was settled, or the user is about to scroll. */
		const base = () => { last = { y: el.scrollTop, h: el.scrollHeight }; };

		/** Scroll to `to` (px, or the id of an element in `main`; `fallback` while it is missing); while the content has no room for it yet, again as it grows. */
		const go = (to: number | string, fallback?: number): number | undefined => {
			pending?.();
			if (boxless()) {
				// applied once `main` has a box again (panel mode closed)
				const ro = new ResizeObserver(() => { if (!boxless()) { ro.disconnect(); if (pending === cancel) pending = undefined; go(to, fallback); } });
				const cancel = () => { ro.disconnect(); pending = undefined; };
				ro.observe(el);
				pending = cancel;
				return typeof to === 'number' ? to : fallback;
			}
			const want = () => {
				if (typeof to === 'number') return to;
				let id = to;
				try { id = decodeURIComponent(to); } catch { /* raw */ }
				const t = document.getElementById(id);
				return t && el.contains(t) ? el.scrollTop + t.getBoundingClientRect().top - el.getBoundingClientRect().top : undefined;
			};
			/** One attempt: the target as measured before scrolling, and whether it was reached. */
			const step = () => {
				const w = want();
				const max = el.scrollHeight - el.clientHeight;
				const top = w ?? fallback;
				if (top !== undefined) {
					const y = Math.max(0, Math.min(top, max));
					if (Math.abs(el.scrollTop - y) > 1) el.scrollTo({ top: y, behavior: 'instant' });
					expected = el.scrollTop;
					base();
				}
				return { target: top, done: w !== undefined && w <= max + 1 };
			};
			const first = step();
			if (first.done) return first.target;
			const ro = new ResizeObserver(() => { if (step().done) pending?.(); });
			const watch = () => { ro.disconnect(); for (const k of el.children) ro.observe(k); if (step().done) pending?.(); };
			const mo = new MutationObserver(watch);
			mo.observe(el, { childList: true, subtree: typeof to === 'string' });
			const timer = setTimeout(() => pending?.(), CAP);
			pending = () => { ro.disconnect(); mo.disconnect(); clearTimeout(timer); pending = undefined; };
			watch();
			return first.target;
		};
		const capture = (key: string) => {
			if (pending || unseen() || clamped(el.scrollTop, el.scrollHeight)) return;
			remember(key, el.scrollTop);
		};
		/** The entry's starting position: the target applied (or queued), else where `main` is (its last real position while it has no box). */
		const settle = (key: string, y: number | undefined) => { remember(key, y ?? (boxless() ? last.y : el.scrollTop)); if (!boxless()) base(); };

		const onScroll = () => {
			const y = el.scrollTop, h = el.scrollHeight;
			const c = clamped(y, h);
			if (!c) last = { y, h };
			if (pending) { if (Math.abs(y - expected) > 1 && !c) pending(); else return; } // a scroll by the app or the user wins over a restore
			if (c || !started || !cur || unseen() || live() !== self) return;
			remember(cur.key, y);
		};
		/** User input: whatever scroll follows is real. */
		const stop = () => { pending?.(); base(); };
		const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
		el.addEventListener('scroll', onScroll, { passive: true });
		for (const i of inputs) el.addEventListener(i, stop, { passive: true });
		const self: Shell = { el, on, go, capture, settle };
		const pick = () => { outermost = shells.reduce<Shell | undefined>((a, s) => (!a || a.el.compareDocumentPosition(s.el) & Node.DOCUMENT_POSITION_PRECEDING ? s : a), undefined); };
		shells.push(self);
		pick();
		if (shells.length === 1) {
			const n = nav();
			if (n) n.addEventListener('currententrychange', onEntry);
			else { addEventListener('popstate', onPop); addEventListener('hashchange', onHash); }
			addEventListener('pagehide', persist);
			document.addEventListener('visibilitychange', onVisibility);
		}
		return () => {
			stop();
			el.removeEventListener('scroll', onScroll);
			for (const i of inputs) el.removeEventListener(i, stop);
			shells.splice(shells.indexOf(self), 1);
			pick();
			if (!shells.length) {
				nav()?.removeEventListener('currententrychange', onEntry);
				removeEventListener('popstate', onPop);
				removeEventListener('hashchange', onHash);
				removeEventListener('pagehide', persist);
				document.removeEventListener('visibilitychange', onVisibility);
				persist();
			}
		};
	};
}
