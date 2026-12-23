<script module lang="ts">
	export type ShellLabels = {
		/** Accessible name of the sidebar drawer (below the breakpoint). */
		navigation: string;
		/** Name of the aside: its landmark, its drawer or sheet title, and the base of the resize handle's name. */
		details: string;
		/** Accessible name of the aside's resize handle, given the aside's name. */
		resize: (name: string) => string;
	};
	const DEFAULTS: ShellLabels = { navigation: 'Navigation', details: 'Details', resize: (name) => `Resize ${name.toLowerCase()} panel` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import { mainScroll } from '../mainscroll.js';
	import SsrStyle from './SsrStyle.svelte';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import { setContext, untrack, type Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import { closeOnEscape } from '../popover.js';
	import Drawer from './Drawer.svelte';
	import SkipLink from './SkipLink.svelte';
	import { readPrefs, writePrefs, PREFS_KEY } from '../prefs.js';
	import { Peek, type PeekDelays } from '../peek.svelte.js';
	import PeekLayer from './internal/PeekLayer.svelte';

	export type ShellApi = {
		/** Narrow viewport: the sidebar lives in a drawer. */
		narrow: boolean;
		/** Below `breakpoint`: opens or closes the drawer (`sidebarOpen`). At or above it: collapses or expands the docked sidebar (`sidebarCollapsed`). */
		toggleSidebar: () => void;
		/** The `id` of the docked sidebar region (above `breakpoint`), for a toggle's `aria-controls`. */
		sidebarId: string;
		theme: 'system' | 'light' | 'dark';
		toggleTheme: () => void;
		density: 'compact' | 'default' | 'comfortable' | undefined;
		setDensity: (d: 'compact' | 'default' | 'comfortable') => void;
		/** `asideMaximized` as it applies now: true only at or above `breakpoint` with an open aside. Show a maximize toggle only while `!narrow`. */
		asideMaximized: boolean;
	};

	const uid = $props.id();
	/** Below `breakpoint` the sidebar lives in a drawer and `api.toggleSidebar` opens it; at or above it the sidebar is docked, `api.toggleSidebar` collapses it, and its region has the id `api.sidebarId`. */
	let {
		header,
		sidebar,
		aside,
		footer,
		bottomNav,
		children,
		sidebarCollapsed = $bindable(false),
		sidebarOpen = $bindable(false),
		asideOpen = $bindable(true),
		asideWidth = $bindable(320),
		asideHeight = $bindable(),
		asideFlush = false,
		asideMaximized = $bindable(false),
		theme = $bindable('system'),
		density = $bindable(),
		touchTargets = false,
		persistPrefs = false,
		breakpoint = 840,
		sidebarSide = 'left',
		peekOnHover = false,
		peekDelays,
		navLabel,
		asideLabel,
		asideNarrow = 'drawer',
		asideCloseOnEscape = false,
		asideReturnFocus = false,
		storageKey,
		scrollRestoration = true,
		labels
	}: {
		/**
		 * Top bar; usually a `<Navbar>`. Its measured height, margins included (a floating bar's inset, AppShell's nav row), becomes
		 * `--tr-chrome-clearance` inside the shell once mounted.
		 */
		header?: Snippet<[api: ShellApi]>;
		/**
		 * Left navigation; usually a `<Sidebar bind:collapsed>`. On narrow screens it renders in a drawer.
		 * With `peekOnHover` it is rendered a second time, in the peek overlay, with `collapsed: false` and `peeking: true` (the rail keeps `peeking: false`).
		 */
		sidebar?: Snippet<[api: ShellApi & { collapsed: boolean; peeking: boolean }]>;
		/** Inspector panel at the inline end. Resizable by its inline-start edge. */
		aside?: Snippet<[api: ShellApi]>;
		/** Status bar. */
		footer?: Snippet<[api: ShellApi]>;
		/** A `<BottomNav>` (fixed to the viewport bottom on narrow screens). Rendered outside the grid; the shell reserves its height through `--tr-bottomnav-h`, so `main` and the footer end above the bar. */
		bottomNav?: Snippet<[api: ShellApi]>;
		children: Snippet;
		sidebarCollapsed?: boolean;
		/** Drawer state on narrow screens. */
		sidebarOpen?: boolean;
		/**
		 * Whether the aside is shown.
		 *
		 * With `asideNarrow="drawer"` (the default), narrowing below `breakpoint` closes the aside (the drawer would cover the page),
		 * and widening again reopens it if it was open when the viewport narrowed.
		 * With `asideNarrow="panel"`, narrowing and widening leave `asideOpen` alone: an open aside replaces the page and stays open
		 * on widening, a closed one stays closed. The header toggles it, so the user is never stuck on the aside.
		 * `asideNarrow="sheet"` behaves like `"panel"` here: narrowing and widening leave `asideOpen` alone.
		 */
		asideOpen?: boolean;
		/** px */
		asideWidth?: number;
		/**
		 * px height of the bottom sheet (`asideNarrow="sheet"`). Unset it is about 45% of the viewport; it is clamped to 120 px up to the viewport minus the header and footer minus 120 px
		 * for `main`, set by the sheet's top grip, and saved under `${storageKey}:height`.
		 */
		asideHeight?: number;
		/** Remove the aside body's padding and outer scroll (column, sheet and panel), so a child such as a chat thread plus composer can fill it edge to edge and scroll its own log. The body becomes a `min-height: 0` flex column. */
		asideFlush?: boolean;
		/**
		 * At or above `breakpoint`, with an `aside` and `asideOpen`: the aside fills the area under the header in place of `main` (sidebar, header and footer stay),
		 * like `asideNarrow="panel"` below it, and its resize handle is hidden. `main` keeps its exact box under the aside (the aside column's width is held), hidden
		 * with `visibility` (no clicks, no tab stops, out of the accessibility tree), so its state, layout and scroll position are untouched. A popover open in it is
		 * closed and a truss one (`[data-tr-popover]`) opened later stays hidden; a dialog opened from it still works. Any other descendant with its own
		 * `visibility: visible` shows through.
		 * Closing the aside leaves `asideMaximized` alone, so reopening it restores the maximized layout. Below `breakpoint` it has no effect (`asideNarrow`
		 * decides); `api.asideMaximized` says whether it applies. Shell renders no toggle: put your own in the aside or the header. Focus moves only if it would be lost:
		 * from `main` (or <body>) into the aside when it takes over, and back to `main` if the aside closes. The skip link targets the aside meanwhile.
		 * The shell root carries `data-aside-maximized="true"` while it applies. The layout is set through the CSSOM (fine under a strict CSP); the server render adds
		 * a nonced rule gated on `breakpoint`, so the first paint is right at any width. Driven from the URL in SvelteKit: `goto(url, { replace: true, reset: false })`.
		 */
		asideMaximized?: boolean;
		/** 'system' follows the OS; otherwise forces data-theme on <html>. */
		theme?: 'system' | 'light' | 'dark';
		/** Global density: sets `data-density` on <html>. Leave unset to keep the default (or your own attribute). */
		density?: 'compact' | 'default' | 'comfortable';
		/** Sets `data-touch-targets` on <html>: on coarse-pointer (touch) devices controls and rows grow to 44-48px whatever the density. Desktop is unchanged. */
		touchTargets?: boolean;
		/**
		 * Remember `theme` and `density` across visits (localStorage, restored on mount). `true` uses the key `truss:prefs`; a string names the key.
		 * To avoid a flash of the wrong theme before this runs, also apply them before first paint with `prefsInitScript()` (see the Utilities docs).
		 * A saved value wins over the prop's initial value. Unavailable storage is ignored.
		 */
		persistPrefs?: boolean | string;
		/** px below which the sidebar becomes a drawer. */
		breakpoint?: number;
		/** Which side the sidebar drawer opens from below `breakpoint`. `'left'` (default): always the physical left. `'start'`: the start side, the right in a right-to-left page. */
		sidebarSide?: 'left' | 'start';
		/**
		 * With `sidebarCollapsed`, at or above `breakpoint` only: show the expanded sidebar as an overlay above `main` (the rail keeps its width, so `main` never reflows)
		 * when the pointer rests on the rail (`peekDelays.open`), keyboard focus enters it (at once, focus moves to the matching item in the overlay), or the rail's
		 * background is clicked or tapped (a tap on a rail item keeps its own action). It closes when the pointer leaves (`peekDelays.close`), focus leaves, on Escape
		 * (focus returns to the matching rail item), a press outside, or a link or plain button activated inside it. The rail is inert meanwhile; the shell root
		 * carries `data-peeking`. A `<Sidebar>` in the overlay shows its expanded layout whatever its `collapsed` prop.
		 * The overlay opens at the rail's scroll position, so its rows sit over the rail's, and the rail takes the overlay's on close. A `<Sidebar>` does this
		 * itself; in a custom snippet mark the scrolling element with `data-peek-scroll` (elements are paired between the two copies in document order).
		 * Escape closes a popover, menu or list open inside the overlay first; an HTML5 drag started in it closes it at once.
		 */
		peekOnHover?: boolean;
		/** ms before a hover opens the peek (`open`, default 150) and after the pointer leaves before it closes (`close`, default 300). */
		peekDelays?: PeekDelays;
		/** Accessible name of the sidebar drawer (default “Navigation”). Wins over `labels.navigation`. */
		navLabel?: string;
		/** Name of the aside (default “Details”). Wins over `labels.details`. */
		asideLabel?: string;
		/**
		 * How the aside appears below `breakpoint`. `'drawer'` (default): a modal bottom-sheet drawer.
		 * `'panel'`: when `asideOpen`, the aside replaces `main` under the header at full height, non-modal and without a backdrop
		 * or resize grip, so the header stays usable. `main` stays mounted (hidden), so its state is kept.
		 * `'sheet'`: a docked, non-modal bottom Drawer in a row under `main` (no scrim, no focus trap): the page keeps scrolling and stays interactive above it,
		 * and a top grip (`role="separator"`, Up/Down keys) resizes it (`asideHeight`). See `asideOpen` for how
		 * narrowing and widening are handled in each mode.
		 */
		asideNarrow?: 'drawer' | 'panel' | 'sheet';
		/**
		 * Escape closes the aside (`asideOpen` becomes false) while focus is inside it, also where it is a column, maximized or a narrow `panel`; the narrow `drawer` and `sheet`
		 * close on Escape either way. Only the topmost layer closes: an Escape used by a dialog, menu, popover or tooltip opened from the aside, one whose `keydown` was
		 * `preventDefault()`ed, and one that cancels an IME composition leave the aside open. Default false.
		 */
		asideCloseOnEscape?: boolean;
		/**
		 * When the aside closes while it holds focus (by Escape, a button in it, or the app), give focus back: `true` to the element that had it when the aside opened (opened from a dialog, menu or command palette:
		 * to where focus went as that closed), a function to the
		 * element it returns (for an aside that is open from the start, one opened as a narrow modal `drawer` while a dialog closes, or in Safari, where clicking a button does not focus it). Without a usable target focus goes to `main`.
		 * Focus elsewhere on the page is never moved. Default false. The narrow modal `drawer` already returns focus to the opener.
		 */
		asideReturnFocus?: boolean | (() => HTMLElement | null | undefined);
		/** localStorage key under which `asideWidth` is saved (clamped to 240-720 px when restored on mount). Unavailable storage is ignored. */
		storageKey?: string;
		/**
		 * The page scrolls in `main`, not the window, so a router's own scroll handling (SvelteKit's, the browser's) cannot reach it. Call `shellNavigated` once per
		 * navigation after the page has rendered (SvelteKit: `afterNavigate(shellNavigated)` in any layout that stays mounted with the Shell, e.g. the root `+layout.svelte`)
		 * and the outermost mounted Shell (with sibling Shells, the first in the document) scrolls `main` as SvelteKit scrolls the window: a new page opens at the top (or its
		 * `#hash` target), back and forward restore the entry's position (0 if never scrolled), the first load and a reload restore it from sessionStorage, and same-page
		 * entries (shallow routing, `#hash` links) are followed as SvelteKit 3's `reset` counter says. Without any `shellNavigated` call nothing is recorded or scrolled.
		 * With this `false` on the outermost Shell, no Shell is scrolled. Focus is not touched. See the Shell and AppShell recipes for the details and limits.
		 */
		scrollRestoration?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ShellLabels>;
	} = $props();
	const L = useLabels('Shell', DEFAULTS, () => labels);
	const navText = $derived(navLabel ?? L.navigation);
	const asideText = $derived(asideLabel ?? L.details);

	const clampW = (n: number) => Math.min(720, Math.max(240, n));
	let narrow = $state(false);
	// a Sidebar reads this: below `breakpoint` it lives in an always-expanded drawer, so its collapse button is hidden
	setContext('tr-shell', { get drawer() { return narrow; }, get peek() { return peekOnHover; } });
	/** Drawer mode closed the aside on narrowing; reopen it on widening. */
	let reopenAside = false;
	$effect(() => {
		const mq = matchMedia(`(max-width: ${breakpoint}px)`);
		const sync = () => {
			narrow = mq.matches;
			untrack(() => {
				if (narrow) {
					if (asideNarrow === 'drawer' && asideOpen) { reopenAside = true; asideOpen = false; }
				} else {
					sidebarOpen = false;
					if (reopenAside) { reopenAside = false; asideOpen = true; }
				}
			});
		};
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	// restore the persisted width on mount, then write every change
	let restoredKey: string | undefined;
	$effect(() => {
		const key = storageKey;
		const w = asideWidth;
		if (!key) { restoredKey = undefined; return; }
		try {
			if (restoredKey !== key) {
				restoredKey = key;
				const raw = localStorage.getItem(key);
				const n = raw === null ? NaN : parseFloat(raw);
				if (Number.isFinite(n)) {
					const v = Math.round(clampW(n));
					if (v !== w) { asideWidth = v; return; }
				}
			}
			localStorage.setItem(key, String(w));
		} catch { /* storage unavailable: the width just isn't remembered */ }
	});

	// restore the saved theme and density on mount, then write every change
	let prefsReady = false;
	$effect(() => {
		const key = persistPrefs === true ? PREFS_KEY : persistPrefs || undefined;
		const t = theme;
		const d = density;
		if (!key) { prefsReady = false; return; }
		if (!prefsReady) {
			prefsReady = true;
			const saved = readPrefs(key);
			if ((saved.theme && saved.theme !== t) || (saved.density && saved.density !== d)) {
				if (saved.theme) theme = saved.theme;
				if (saved.density) density = saved.density;
				return;
			}
		}
		writePrefs(d ? { theme: t, density: d } : { theme: t }, key);
	});

	$effect(() => {
		const el = document.documentElement;
		if (!touchTargets) return;
		el.dataset.touchTargets = '';
		return () => { delete el.dataset.touchTargets; };
	});

	$effect(() => {
		const el = document.documentElement;
		if (theme === 'system') delete el.dataset.theme;
		else el.dataset.theme = theme;
	});

	$effect(() => {
		if (!density) return;
		const el = document.documentElement;
		const prev = el.dataset.density;
		el.dataset.density = density;
		return () => { if (prev === undefined) delete el.dataset.density; else el.dataset.density = prev; };
	});

	// `start` flips in a right-to-left page; read when the drawer opens
	let rtl = $state(false);
	$effect(() => { if (sidebarOpen && sidebarSide === 'start') rtl = getComputedStyle(document.documentElement).direction === 'rtl'; });
	const toggleSidebar = () => (narrow ? (sidebarOpen = !sidebarOpen) : (sidebarCollapsed = !sidebarCollapsed));
	const toggleTheme = () => {
		const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
		theme = dark ? 'light' : 'dark';
	};
	const peekable = $derived(peekOnHover && sidebarCollapsed && !narrow && !!sidebar);
	const peek = new Peek(() => peekable, () => peekDelays);
	const peeking = $derived(peekable && peek.open);
	$effect(() => { if (!peekable) untrack(() => void peek.close()); });
	// collapsing under the pointer (a toggle pressed by keyboard, the Sidebar's own button) must not open a peek until the pointer has left the rail
	let wasCollapsed = untrack(() => sidebarCollapsed);
	$effect(() => {
		const c = sidebarCollapsed;
		if (c && !wasCollapsed) untrack(() => peek.hold());
		wasCollapsed = c;
	});
	const sidebarId = `${uid}-sb`;
	const panel = $derived(narrow && asideNarrow === 'panel' && !!aside && asideOpen);
	const sheet = $derived(narrow && asideNarrow === 'sheet' && !!aside);
	/** `asideMaximized` in effect: wide, with an open aside. */
	const maxed = $derived(asideMaximized && !narrow && !!aside && asideOpen);
	/** The aside stands in for `main` (maximized, or the narrow panel). */
	const takeover = $derived(maxed || panel);
	const api = $derived<ShellApi>({ narrow, toggleSidebar, sidebarId, theme, toggleTheme, density, setDensity: (d) => (density = d), asideMaximized: maxed });
	const asideId = `${uid}-as`;
	let mainEl = $state<HTMLElement>();
	let asideEl = $state<HTMLElement>();
	let sheetEl = $state<HTMLElement>();
	// The maximized layout: the aside spans main's column and its own, whose width is held at --aside-w, so main keeps its exact box under it, hidden.
	// In the browser it is applied through the CSSOM (not subject to style-src, so it works under a strict CSP without a nonce), following `maxed`.
	let shellEl = $state<HTMLElement>();
	const MAX_STYLE: [el: 'shell' | 'aside' | 'main', prop: string, value: string][] = [
		['shell', 'grid-template-columns', 'auto minmax(0,1fr) var(--aside-w)'],
		['aside', 'grid-column', '2 / -1'],
		['aside', 'grid-row', '2'],
		['aside', 'width', 'auto'],
		['aside', 'border-inline-start', '0'],
		['main', 'visibility', 'hidden']
	];
	$effect(() => {
		const els = { shell: shellEl, aside: asideEl, main: mainEl };
		if (!maxed || !els.shell || !els.aside || !els.main) return;
		for (const [k, prop, v] of MAX_STYLE) els[k]!.style.setProperty(prop, v);
		return () => { for (const [k, prop] of MAX_STYLE) els[k]!.style.removeProperty(prop); };
	});
	// `asideReturnFocus`: what had focus as the aside opened, and whether the aside had it as it closed. Both are read before the DOM changes (an app may focus a
	// field of the aside as it mounts, and closing removes the focused element). Nothing is recorded for an aside that is open from the start.
	let opener: Element | null = null;
	let stopLanding: (() => void) | undefined;
	/** A dialog, menu or popover that `el` is in, which closes before the aside does (not one around the whole shell). */
	const layerOf = (el: Element) => { const l = el.closest('dialog, [data-tr-popover]'); return l && !l.contains(shellEl!) ? l : null; };
	/** Opened from a button in such a layer: what to return to is where focus lands as the layer closes (usually the button that opened it). */
	function followLayer() {
		stopLanding?.();
		if (!opener || !layerOf(opener)) return;
		const land = (e: FocusEvent) => {
			const t = e.target as Element, layer = layerOf(t);
			if (layer?.parentElement === shellEl) return; // the aside's own modal drawer
			if (!(asideEl ?? sheetEl)?.contains(t)) opener = t;
			if (!layer) stopLanding!();
		};
		stopLanding = () => { document.removeEventListener('focusin', land); stopLanding = undefined; };
		document.addEventListener('focusin', land);
	}
	$effect(() => () => stopLanding?.());
	let heldFocus = false;
	let asideWas = untrack(() => asideOpen && !!aside);
	$effect.pre(() => {
		const open = asideOpen && !!aside;
		untrack(() => {
			if (open === asideWas) return;
			const a = document.activeElement;
			if (open) { opener = a === document.body ? null : a; followLayer(); }
			else {
				stopLanding?.();
				const box = asideEl ?? sheetEl;
				heldFocus = box ? box.contains(a) : true; // neither: the modal drawer, which holds focus while it is open
			}
		});
	});
	let wasTakeover: boolean | undefined;
	// Focus follows the layout only when it would otherwise be lost: when the aside takes over, focus in `main` (now hidden) or on <body> moves to the aside;
	// focus anywhere else (a header toggle, the aside itself) stays, so a toggle press, history traversal or a URL-driven flip never steals it. When main comes
	// back, focus lost with the aside (it closed) moves to `main`. Never on mount.
	$effect(() => {
		const t = takeover;
		const m = maxed;
		untrack(() => {
			const first = wasTakeover === undefined;
			if (t === wasTakeover) return;
			wasTakeover = t;
			if (first) return;
			const a = document.activeElement;
			const lost = !a || a === document.body;
			if (t) {
				// a popover opened from the page (a menu, a tooltip) would float over the aside, cut off from its hidden anchor
				// (main is bound by now: this never runs on mount). Engines without :popover-open (older Safari/Firefox, jsdom) throw a
				// SyntaxError here, so the guard is kept narrow and focus still moves below.
				if (m) {
					try {
						for (const el of mainEl!.querySelectorAll<HTMLElement>(':popover-open')) el.hidePopover();
					} catch {
						/* no :popover-open support: nothing to close */
					}
				}
				if (asideEl && (lost || !!mainEl?.contains(a))) asideEl.focus({ preventScroll: true });
			} else if (lost && mainEl) {
				// the layout effect's cleanup may not have run yet in this flush, and a visibility-hidden element cannot take focus
				mainEl.style.removeProperty('visibility');
				mainEl.focus({ preventScroll: true });
			}
		});
	});
	// after the takeover effect above, whose fallback (main) is only for focus that would otherwise be lost
	$effect(() => {
		const open = asideOpen && !!aside;
		untrack(() => {
			if (open === asideWas) return;
			asideWas = open;
			if (open || !asideReturnFocus || !heldFocus) return;
			const to = typeof asideReturnFocus === 'function' ? asideReturnFocus() : (opener as HTMLElement | null);
			to?.focus();
			// no target, or one that is gone or hidden: main, rather than <body>
			if (!to || document.activeElement !== to) mainEl?.focus({ preventScroll: true });
		});
	});
	/**
	 * The same layout for the server render, which cannot know the viewport: a nonced rule gated as the exact complement of `narrow`'s query,
	 * so a phone paints the usual markup and a wide screen the takeover before hydration. Server-only, like SsrStyle (hydration drops it).
	 */
	const server = typeof window === 'undefined';
	const maxRule = $derived.by(() => {
		const root = `[data-sv="${uid}"][data-aside-maximized="true"]`;
		const decl = (k: string) => MAX_STYLE.filter(([e]) => e === k).map(([, p, v]) => `${p}:${v}`).join(';');
		return `@media not all and (max-width:${Number(breakpoint) || 0}px){${root}{${decl('shell')}}${root}>.as{${decl('aside')}}${root}>main{${decl('main')}}}`;
	});
	const gripLabel = $derived(L.resize(asideText));

	let vh = $state(0);
	/** The header's border box (one ResizeObserver binding), sub-pixel: #404 `--tr-chrome-clearance` inside the shell, the whole top chrome */
	let hdBox = $state<ResizeObserverSize[]>();
	const hdBlock = $derived(header ? (hdBox?.[0]?.blockSize ?? 0) : 0);
	/** whole px, as clientHeight measured it, for the sheet's height limits */
	const hdH = $derived(Math.round(hdBlock));
	const clearance = $derived(hdBlock ? `${hdBlock}px` : null);
	let ftH = $state(0);
	const maxH = $derived(Math.max(120, vh - hdH - ftH - 120));
	const clampH = (n: number) => Math.min(maxH, Math.max(120, n));
	const sheetH = $derived(Math.round(clampH(asideHeight ?? vh * 0.45)));

	// the sheet's height is saved next to the width, under its own key
	let restoredHKey: string | undefined;
	$effect(() => {
		const key = storageKey ? `${storageKey}:height` : undefined;
		const h = asideHeight;
		if (!key) { restoredHKey = undefined; return; }
		try {
			if (restoredHKey !== key) {
				restoredHKey = key;
				const raw = localStorage.getItem(key);
				const n = raw === null ? NaN : parseFloat(raw);
				if (Number.isFinite(n)) {
					const v = Math.round(untrack(() => clampH(n)));
					if (v !== h) { asideHeight = v; return; }
				}
			}
			if (h !== undefined) localStorage.setItem(key, String(h));
		} catch { /* storage unavailable: the height just isn't remembered */ }
	});

	function startSheetResize(e: PointerEvent) {
		const h0 = sheetH;
		stop?.();
		stop = startDrag(e, { move: (_, __, dy) => (asideHeight = Math.round(clampH(h0 - dy))), end: endResize, cursor: 'row-resize' });
		resizing = !!stop;
	}
	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	function endResize() { stop = undefined; resizing = false; }
	function sheetKey(e: KeyboardEvent) {
		const d = e.key === 'ArrowUp' ? 16 : e.key === 'ArrowDown' ? -16 : 0;
		if (!d) return;
		e.preventDefault();
		asideHeight = Math.round(clampH(sheetH + d));
	}

	let resizing = $state(false);
	const isRtl = (el: Element) => getComputedStyle(el).direction === 'rtl';
	function startResize(e: PointerEvent) {
		const w0 = asideWidth;
		// the grip is on the aside's inline-start edge: dragging toward inline-start widens it
		const dir = isRtl(e.currentTarget as Element) ? -1 : 1;
		stop?.();
		stop = startDrag(e, { move: (_, dx) => (asideWidth = Math.round(clampW(w0 - dir * dx))), end: endResize, cursor: 'col-resize' });
		resizing = !!stop;
	}
	function resizeKey(e: KeyboardEvent) {
		const grow = isRtl(e.currentTarget as Element) ? 'ArrowRight' : 'ArrowLeft';
		const shrink = grow === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
		const d = e.key === grow ? 16 : e.key === shrink ? -16 : 0;
		if (!d) return;
		e.preventDefault();
		asideWidth = clampW(asideWidth + d);
	}
</script>

<svelte:window bind:innerHeight={vh} />

<SsrStyle {uid} rules={{ '': { '--aside-w': `${asideWidth}px` } }} />
{#if server && maxed}<GeneratedStyle css={maxRule} />{/if}
<div class="shell" bind:this={shellEl} data-narrow={narrow} data-sheet={sheet} data-aside-maximized={maxed} data-peeking={peeking} data-resizing={resizing} data-sv={uid} data-chrome-clearance={header ? '' : undefined} {@attach cssvars(() => ({ '--aside-w': `${asideWidth}px` }))} {@attach cssvars(() => ({ '--tr-chrome-clearance': clearance }))}>
	<SkipLink href={takeover ? `#${asideId}` : '#tr-main'} />

	{#if header}<div class="hd" bind:borderBoxSize={hdBox}>{@render header(api)}</div>{/if}

	{#if sidebar && !narrow}
		<div class="sb" id={sidebarId} role="presentation" inert={peeking} {@attach peek.rail}>{@render sidebar({ ...api, collapsed: sidebarCollapsed, peeking: false })}</div>
		{#if peeking}
			<div class="peek" popover="manual" {@attach cssvars(peek.vars)} {@attach peek.overlay}><PeekLayer>{@render sidebar({ ...api, collapsed: false, peeking: true })}</PeekLayer></div>
		{/if}
	{/if}

	<main id="tr-main" tabindex="-1" hidden={panel} bind:this={mainEl} {@attach scrollFocus(() => ({ role: false }))} {@attach mainScroll(() => scrollRestoration)}>{@render children()}</main>

	{#if sheet}
		<div class="as-sheet" bind:this={sheetEl}>
			{#if asideOpen}
				<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
				<div class="vgrip" role="separator" tabindex="0" aria-orientation="horizontal" aria-label={gripLabel} aria-valuenow={sheetH} aria-valuemin={120} aria-valuemax={maxH} onpointerdown={startSheetResize} onkeydown={sheetKey}></div>
			{/if}
			<Drawer bind:open={asideOpen} modal={false} position="bottom" title={asideText} height="{sheetH}px" flush={asideFlush}>{@render aside!(api)}</Drawer>
		</div>
	{:else if aside && asideOpen}
		{#if !narrow || panel}
			<!-- one element for the column, the maximized aside and the narrow panel, so switching between them keeps the aside's content (a draft, a log's scroll) -->
			<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions: Escape is a shortcut on top of the app's own close control -->
			<aside class="as" id={asideId} data-panel={panel} aria-label={asideText} tabindex="-1" bind:this={asideEl} onkeydown={asideCloseOnEscape ? (e) => closeOnEscape(e, () => (asideOpen = false)) : undefined}>
				{#if !takeover}
					<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
					<div class="grip" role="separator" tabindex="0" aria-orientation="vertical" aria-label={gripLabel} aria-valuenow={asideWidth} aria-valuemin={240} aria-valuemax={720} onpointerdown={startResize} onkeydown={resizeKey}></div>
				{/if}
				<div class="as-body" data-flush={asideFlush} {@attach scrollFocus()}>{@render aside(api)}</div>
			</aside>
		{:else}
			<Drawer open={true} title={asideText} position="bottom" onclose={() => (asideOpen = false)}>{@render aside(api)}</Drawer>
		{/if}
	{/if}

	{#if footer}<footer class="ft" bind:clientHeight={ftH}>{@render footer(api)}</footer>{/if}
	{#if bottomNav}{@render bottomNav(api)}{/if}
</div>

{#if sidebar && narrow}
	<Drawer bind:open={sidebarOpen} title={navText} position={sidebarSide === 'start' && rtl ? 'right' : 'left'} size="sm">{@render sidebar({ ...api, collapsed: false, peeking: false })}</Drawer>
{/if}

<style>
	.shell {
		box-sizing: border-box; padding-bottom: var(--tr-bottomnav-h, 0px);
		display: grid; height: 100vh; height: 100dvh; min-height: 0; background: var(--tr-canvas, var(--tr-surface)); color: var(--tr-on-surface);
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-rows: auto minmax(0, 1fr) auto;
		grid-template-areas: 'hd hd hd' 'sb main as' 'ft ft ft';
	}
	.shell[data-narrow='true'] { grid-template-columns: minmax(0, 1fr); grid-template-areas: 'hd' 'main' 'ft'; }
	.shell[data-sheet='true'] { grid-template-rows: auto minmax(0, 1fr) auto auto; grid-template-areas: 'hd' 'main' 'sheet' 'ft'; }
	.as-sheet { grid-area: sheet; position: relative; min-width: 0; min-height: 0; display: flex; flex-direction: column; }
	.vgrip { position: absolute; left: 0; right: 0; top: -4px; height: 8px; cursor: row-resize; z-index: 5; touch-action: none; }
	.vgrip::after { content: ''; position: absolute; top: 3px; left: 0; right: 0; height: 2px; background: transparent; transition: background-color var(--tr-dur) var(--tr-ease); }
	.vgrip:hover::after, .vgrip:focus-visible::after, .shell[data-resizing='true'] .vgrip::after { background: var(--tr-primary); }
	.vgrip:focus-visible { outline: none; }
	.shell[data-resizing='true'] .as-sheet :global(.docked) { transition: none; }
	.hd { grid-area: hd; min-width: 0; }
	.sb { grid-area: sb; min-height: 0; overflow: hidden; }
	main[hidden] { display: none; }
	/* the peek: the expanded sidebar in the top layer over the rail (escapes .sb's overflow and any containing block), placed by peek.vars */
	.peek { position: fixed; inset: auto; inset-block-start: var(--peek-top, 0px); inset-inline-start: var(--peek-start, 0px); height: var(--peek-h, 100%); max-width: calc(100vw - var(--peek-start, 0px)); margin: 0; padding: 0; border: 0; overflow: hidden; background: var(--tr-surface-container-low); color: var(--tr-on-surface); box-shadow: var(--tr-elevation-3); }
	.peek:popover-open { display: flex; flex-direction: column; }
	@media (prefers-reduced-motion: no-preference) {
		.peek:popover-open { animation: peek-in var(--tr-dur) var(--tr-ease); }
	}
	@keyframes peek-in { from { opacity: 0; translate: calc(var(--peek-dir, 1) * -8px) 0; } }
	main:focus-visible, .as-body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	main { grid-area: main; position: relative; min-width: 0; min-height: 0; overflow: auto; outline: none; }
	.as { grid-area: as; position: relative; width: var(--aside-w); min-height: 0; background: var(--tr-surface-container-low); border-inline-start: 1px solid var(--tr-outline-variant); }
	/* maximized (MAX_STYLE / maxRule): main is hidden with visibility (no hit-testing, no tab stops, out of the accessibility tree), layout and scroll untouched;
	   a truss popover opened in it (base.css makes [data-tr-popover] visible) stays hidden too, instead of floating over the aside (one inside a page dialog stays visible) */
	.shell[data-aside-maximized='true'] > main :global([data-tr-popover]:not(dialog *)) { visibility: hidden; }
	.as[data-panel='true'] { grid-area: main; width: auto; min-width: 0; border-inline-start: 0; }
	.as:focus { outline: none; }
	.as:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.as-body { position: relative; height: 100%; overflow: auto; padding: 12px; }
	.as-body[data-flush='true'] { padding: 0; overflow: hidden; display: flex; flex-direction: column; min-height: 0; }
	.ft { grid-area: ft; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: var(--tr-control-h-sm); padding: 0 var(--tr-space-3); background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.grip { position: absolute; inset-inline-start: -4px; top: 0; bottom: 0; width: 8px; cursor: col-resize; z-index: 5; touch-action: none; }
	.grip::after { content: ''; position: absolute; inset-inline-start: 3px; top: 0; bottom: 0; width: 2px; background: transparent; transition: background-color var(--tr-dur) var(--tr-ease); }
	.grip:hover::after, .grip:focus-visible::after, .shell[data-resizing='true'] .grip::after { background: var(--tr-primary); }
	.grip:focus-visible { outline: none; }
	.shell[data-resizing='true'] { user-select: none; }
</style>
