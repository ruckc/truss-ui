<script module lang="ts">
	export type SidebarLabels = {
		/** Accessible name of the navigation landmark. */
		primary: string;
		/** Accessible name of the button that expands a collapsed sidebar. */
		expand: string;
		/** Accessible name of the button that collapses the sidebar. */
		collapseSidebar: string;
		/** Visible text of the collapse button. */
		collapse: string;
		/** Screen-reader description of an item's shortcut; `keys` is the spoken combination. */
		shortcut: (keys: string) => string;
		/** Word between the steps of a key sequence, in that spoken combination. */
		then: string;
	};
	const DEFAULTS: SidebarLabels = {
		primary: 'Primary',
		expand: 'Expand sidebar',
		collapseSidebar: 'Collapse sidebar',
		collapse: 'Collapse',
		shortcut: (keys) => `Shortcut: ${keys}`,
		then: 'then'
	};

	// #450: link items follow the URL the browser reached, not the click. Shared by every Sidebar, so a click in a peek overlay that closes
	// (unmounts) as the link is followed still reaches the rail's copy.
	/** The link item last clicked and the URL it was clicked on: of several items that match the URL reached from there equally (`href="#"`), it wins. */
	let clicked: { id: string; from: string } | undefined;
	/** Each mounted Sidebar's URL re-read. */
	const readers = new Set<() => void>();
	let stopWatch: (() => void) | undefined;
	/**
	 * Without the Navigation API a router's `pushState` fires no event: after a link click, watch the URL for up to 10 s (a navigation that is
	 * cancelled never changes it; one that completes does, after its data has loaded).
	 */
	function watchUrl() {
		stopWatch?.();
		const from = location.href, until = performance.now() + 10_000;
		let frame = requestAnimationFrame(function tick() {
			if (location.href !== from) { stopWatch = undefined; for (const r of readers) r(); }
			else if (performance.now() < until) frame = requestAnimationFrame(tick);
			else stopWatch = undefined;
		});
		stopWatch = () => cancelAnimationFrame(frame);
	}
	/**
	 * The id of the link that best matches the URL `here`: the same path (a trailing slash aside), else the longest parent path (`/docs` for
	 * `/docs/button`; `/` is never a parent). A link with a `?query` or a `#hash` (its own, or the current one a relative href keeps) also needs the same, and ranks above one without.
	 * Ties go to the first of `prefer` among them, else the first. `undefined` when no link matches.
	 */
	function routed(links: { id: string; href: string }[], here: string, prefer: (string | undefined)[]): string | undefined {
		const cur = new URL(here);
		const trim = (p: string) => p.replace(/\/+$/, '');
		const path = trim(cur.pathname);
		let best = 0, ids: string[] = [];
		for (const { id, href } of links) {
			const u = URL.parse(href, cur);
			if (!u || u.origin !== cur.origin) continue;
			const p = trim(u.pathname);
			let score = 4 * (p === path ? 1e6 : p && path.startsWith(`${p}/`) ? p.length : 0);
			if (!score) continue;
			// a query or #hash the link has (its own, or kept from the current URL by a relative href) must match, and makes it more specific
			if (u.search || href.split('#')[0].includes('?')) { if (u.search !== cur.search) continue; score++; }
			if (u.hash || href.includes('#')) { if (u.hash !== cur.hash) continue; score++; }
			if (score > best) { best = score; ids = [id]; }
			else if (score === best) ids.push(id);
		}
		return prefer.find((id) => id !== undefined && ids.includes(id)) ?? ids[0];
	}
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { getContext, untrack } from 'svelte';
	import { Peek, type PeekDelays } from '../peek.svelte.js';
	import { cssvars } from '../cssvars.js';
	import Icon from '../icons/Icon.svelte';
	import Tooltip from './Tooltip.svelte';
	import Badge from './Badge.svelte';
	import { ariaKeyShortcuts, formatShortcut, isApple } from '../keys.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';

	type Entry =
		| { heading: string }
		| {
				id: string;
				label: string;
				/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
				icon?: IconSource;
				/** Renders the item as a link (unless it has `children`). A link item becomes `active` when the browser reaches its URL, not when it is clicked: see `active`. */
				href?: string;
				badge?: string | number;
				/** A key combination (`mod+k`, `g h`; a sequence is not exposed as aria-keyshortcuts) shown in a tooltip beside the label (expanded and collapsed), never inline, and exposed as `aria-keyshortcuts`. Display only: bind the key with `registerCommand` or `hotkeys`. */
				shortcut?: string;
				/** Extra attributes (`data-testid`, `title`, ...) spread onto the item's link or button. */
				attrs?: Record<string, string>;
				children?: { id: string; label: string; href?: string; attrs?: Record<string, string> }[];
		  };

	let {
		items,
		active = $bindable(),
		collapsed = $bindable(false),
		label,
		collapsible = true,
		peekOnHover = false,
		peekDelays,
		labels,
		class: klass,
		...rest
	}: { items: Entry[];
		/**
		 * The id of the current item (`aria-current="page"`). A button item (no `href`) becomes active when clicked. Link items (`href`, children's too)
		 * follow the URL the browser actually reaches, never the click: a navigation the app cancels (SvelteKit's `beforeNavigate`, an unsaved-changes
		 * guard) leaves the current item as it is, and back/forward or a programmatic `goto` moves it. The best match wins: the link with the same
		 * path (a trailing slash aside), else the longest parent path (`/docs` for `/docs/button`, never `/`); a link with a `?query` or `#hash` needs
		 * that query or hash too. A URL no link matches leaves `active` as it is. Works with any router and without one: it follows the Navigation API
		 * (`currententrychange`), else `popstate`, `hashchange` and the URL after a link click. Set it yourself for the server render.
		 */
		active?: string; collapsed?: boolean;
		/** Accessible name of the navigation landmark (default “Primary”). Wins over `labels.primary`. */
		label?: string;
		/** Show the collapse button at the bottom. `false` hides it (the `collapsed` state still applies, so a fixed icon rail is possible). Inside a Shell's narrow-layout drawer it is hidden automatically: the drawer is always expanded. */
		collapsible?: boolean;
		/**
		 * While `collapsed`, show the expanded sidebar as an overlay beside the page (the rail keeps its width, so nothing reflows) when the pointer rests on the rail
		 * (`peekDelays.open`), keyboard focus enters it (at once, focus moves to the same item in the overlay), or the rail's background is clicked or tapped (a tap on
		 * an item keeps its own action). It closes when the pointer leaves (`peekDelays.close`), focus leaves, on Escape (focus returns to the same rail item), a press
		 * outside, or an item activated. The rail is inert meanwhile and carries `data-peeking`. Inside a Shell use Shell's `peekOnHover` instead (this one then does nothing).
		 * The overlay opens at the rail's scroll position (its item list carries `data-peek-scroll`) and the rail takes the overlay's on close. Escape closes a
		 * popover or menu open inside the overlay first; an HTML5 drag started in it closes it at once.
		 */
		peekOnHover?: boolean;
		/** ms before a hover opens the peek (`open`, default 150) and after the pointer leaves before it closes (`close`, default 300). */
		peekDelays?: PeekDelays;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SidebarLabels>;
	} & Omit<HTMLAttributes<HTMLElement>, 'children'> = $props();

	const L = useLabels('Sidebar', DEFAULTS, () => labels);

	// Shell shares whether the sidebar is currently in its narrow-layout drawer
	const shell = getContext<{ readonly drawer: boolean; readonly peek?: boolean } | undefined>('tr-shell');
	const showToggle = $derived(collapsible && !shell?.drawer);
	// inside Shell's peek overlay the sidebar is shown expanded; the rail copy keeps the real state
	const inPeek = getContext<boolean | undefined>('tr-peek') ?? false;
	const rail = $derived(collapsed && !inPeek);

	const peekable = $derived(peekOnHover && rail && !shell?.drawer && !shell?.peek);
	const peek = new Peek(() => peekable, () => peekDelays);
	const peeking = $derived(peekable && peek.open);
	$effect(() => { if (!peekable) untrack(() => void peek.close()); });

	let expanded = $state<string[]>([]);
	const uid = $props.id();
	/** Plain-text shortcut for the hidden description (the tooltip only exists while shown). */
	const spoken = (sc: string) => formatShortcut(sc, isApple() ? 'apple' : 'other').map((c) => c.join(' ')).join(`, ${L.then} `);
	const toggle = (id: string) => (expanded = expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id]);
	const holdsActive = (e: Entry) => 'children' in e && !!e.children?.some((c) => c.id === active);

	// #450: the link items, and the URL they are matched against (read once mounted, then on every history entry change)
	const links = $derived(items.flatMap((e) => ('heading' in e ? [] : e.children ? e.children.filter((c) => c.href) : e.href ? [e] : [])) as { id: string; href: string }[]);
	let here = $state<string>();
	let watch = false;
	$effect(() => {
		const nav = (globalThis as { navigation?: EventTarget }).navigation;
		const read = () => (here = location.href);
		const events: [EventTarget, string][] = nav ? [[nav, 'currententrychange']] : [[window, 'popstate'], [window, 'hashchange']];
		watch = !nav;
		read();
		readers.add(read);
		for (const [t, e] of events) t.addEventListener(e, read);
		return () => {
			readers.delete(read);
			for (const [t, e] of events) t.removeEventListener(e, read);
			if (!readers.size) stopWatch?.();
		};
	});
	/** What the last run matched, and on which URL: new `items` (an inline array the parent rebuilds) re-match, but only a different match is applied, so a button clicked since stays current. */
	let seen: { at: string; id: string | undefined } | undefined;
	$effect(() => {
		// the effect above runs first and has read the URL
		const at = here!, ls = links;
		untrack(() => {
			const c = clicked && clicked.from !== at ? clicked : undefined;
			const id = routed(ls, at, [c?.id, active]);
			const fresh = !seen || seen.at !== at || seen.id !== id;
			seen = { at, id };
			if (fresh && id !== undefined && id !== active) active = id;
			// every Sidebar reads the same change in this flush; the click is spent after it
			if (c) queueMicrotask(() => { if (clicked === c) clicked = undefined; });
		});
	});
	function follow(id: string) {
		clicked = { id, from: location.href };
		if (watch) watchUrl();
	}
</script>

<nav {...rest} class={['sb', klass]} aria-label={label ?? L.primary} data-collapsed={rail} data-peeking={peeking || undefined} inert={peeking} {@attach peek.rail}>{@render body(rail, uid)}</nav>
{#if peeking}
	<nav class={['sb', 'peek', klass]} aria-label={label ?? L.primary} data-collapsed="false" popover="manual" {@attach cssvars(peek.vars)} {@attach peek.overlay}>{@render body(false, `${uid}-peek`)}</nav>
{/if}

{#snippet body(asRail: boolean, pfx: string)}
	<!-- data-peek-scroll: the peek overlay opens at the rail's scroll (also inside Shell's peek) -->
	<ul data-peek-scroll>
		{#each items as e, i}
			{#if 'heading' in e}
				<!-- the rail keeps the heading's box (its text hidden, a rule drawn over it), so the items below sit at the same y collapsed, expanded and in the peek -->
				<li class="head"><span class="ht" aria-hidden={asRail || undefined}>{e.heading}</span>{#if asRail}<span class="rule"></span>{/if}</li>
			{:else}
				{const open = $derived(expanded.includes(e.id) || holdsActive(e))}
				<li>
					{#snippet row()}
						<!-- svelte-ignore a11y_no_static_element_interactions -->
						<svelte:element
							{...e.attrs}
							this={e.href && !e.children ? 'a' : 'button'} class="item" data-peek-id={e.id}
							href={e.href && !e.children ? e.href : undefined} type={e.href && !e.children ? undefined : 'button'}
							aria-describedby={e.shortcut ? `${pfx}-${e.id}-sc` : undefined} aria-keyshortcuts={e.shortcut ? ariaKeyShortcuts(e.shortcut) : undefined} aria-current={active === e.id ? 'page' : undefined} aria-expanded={e.children ? open : undefined} aria-label={asRail ? e.label : undefined}
							onclick={() => (e.children ? toggle(e.id) : e.href ? follow(e.id) : (active = e.id))}
						>
							{#if e.icon}<span class="ic"><Icon name={e.icon} size={20} /></span>{/if}
							{#if !asRail}
								<span class="lbl">{e.label}</span>
								{#if e.badge != null}<Badge dot={false} intent="primary">{String(e.badge)}</Badge>{/if}
								{#if e.children}<Icon name={open ? 'chevron-down' : 'chevron-right'} />{/if}
							{/if}
						</svelte:element>
					{/snippet}
					{#if e.shortcut}<span id="{pfx}-{e.id}-sc" class="tr-visually-hidden">{L.shortcut(spoken(e.shortcut))}</span>{/if}
					{#if asRail || e.shortcut}<Tooltip text={e.label} shortcut={e.shortcut} placement="right">{@render row()}</Tooltip>{:else}{@render row()}{/if}
					{#if e.children && open && !asRail}
						<ul class="sub">
							{#each e.children as c}
								<!-- svelte-ignore a11y_no_static_element_interactions -->
								<li><svelte:element {...c.attrs} this={c.href ? 'a' : 'button'} class="item child" data-peek-id={c.id} href={c.href} type={c.href ? undefined : 'button'} aria-current={active === c.id ? 'page' : undefined} onclick={() => (c.href ? follow(c.id) : (active = c.id))}><span class="lbl">{c.label}</span></svelte:element></li>
							{/each}
						</ul>
					{/if}
				</li>
			{/if}
		{/each}
	</ul>
	{#if showToggle}
		<button type="button" class="collapse" data-peek-id="tr-collapse" aria-label={collapsed ? L.expand : L.collapseSidebar} onclick={() => (collapsed = !collapsed)}>
			<span class="ic"><Icon name={collapsed ? 'chevrons-right' : 'chevrons-left'} /></span>{#if !asRail}<span>{collapsed ? L.expand : L.collapse}</span>{/if}
		</button>
	{/if}
{/snippet}

<style>
	/*
	 * Geometry (#350): every row's icon box starts --tr-sidebar-icon-inset from the sidebar's inline-start edge and every row is --tr-sidebar-item-h tall, in both states
	 * (the side padding stays 8px, the rows' start padding is the inset less that), so icons keep their x and y and only the labels come and go. The rail is the icon box
	 * with the inset on each side. Headings keep their box in the rail (see the markup).
	 */
	.sb { display: flex; flex-direction: column; width: 232px; height: calc(100% - 2 * var(--tr-chrome-inset, 0px)); margin: var(--tr-chrome-inset, 0px); padding: 8px; border-radius: var(--tr-chrome-radius, 0); box-shadow: var(--tr-chrome-shadow, none); background: var(--tr-chrome-bg, var(--tr-surface-container-low)); -webkit-backdrop-filter: var(--tr-chrome-backdrop, none); backdrop-filter: var(--tr-chrome-backdrop, none); border-inline-end: 1px solid var(--tr-chrome-border-color, var(--tr-outline-variant)); transition: width var(--tr-dur-move) var(--tr-ease); overflow: hidden; }
	/* a glass theme (--tr-chrome-bg translucent + --tr-chrome-backdrop) falls back to its opaque fill without backdrop-filter or under reduced transparency */
	@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
		.sb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); }
	}
	@media (prefers-reduced-transparency: reduce) {
		.sb { background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); -webkit-backdrop-filter: none; backdrop-filter: none; }
	}
	.sb[data-collapsed='true'] { width: var(--tr-sidebar-rail-width, calc(2 * var(--tr-sidebar-icon-inset, 18px) + var(--tr-sidebar-icon-size, 20px))); }
	/* the peek: the expanded sidebar in the top layer over the rail, placed by peek.vars */
	.peek { position: fixed; inset: auto; inset-block-start: var(--peek-top, 0px); inset-inline-start: var(--peek-start, 0px); height: var(--peek-h, 100%); margin: 0; border: 0; color: var(--tr-on-surface); background: var(--tr-chrome-bg-opaque, var(--tr-surface-container-low)); box-shadow: var(--tr-elevation-3); transition: none; }
	.peek:popover-open { display: flex; }
	@media (prefers-reduced-motion: no-preference) {
		.peek:popover-open { animation: peek-in var(--tr-dur) var(--tr-ease); }
	}
	@keyframes peek-in { from { opacity: 0; translate: calc(var(--peek-dir, 1) * -8px) 0; } }
	ul { margin: 0; padding: 0; list-style: none; }
	/* overflow-y: auto alone makes the browser compute overflow-x as auto too, so a 1px rounding overflow showed a scrollbar */
	.sb > ul { flex: 1; overflow-x: hidden; overflow-y: auto; }
	.head { position: relative; padding: 12px 10px 4px; padding-inline-start: calc(var(--tr-sidebar-icon-inset, 18px) - 8px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-family: var(--tr-heading-label-font, var(--tr-label-font, inherit)); font-size: var(--tr-heading-label-size, var(--tr-label-size, var(--tr-text-xs))); font-weight: 700; letter-spacing: var(--tr-heading-label-tracking, var(--tr-label-tracking, 0.06em)); text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.sb[data-collapsed='true'] .ht { visibility: hidden; }
	.rule { position: absolute; inset-inline: 4px; top: 50%; height: 1px; background: var(--tr-outline-variant); }
	.item { display: flex; align-items: center; gap: 10px; width: 100%; height: var(--tr-sidebar-item-h, calc(var(--tr-control-h) + 4px)); padding: 0 10px; padding-inline-start: calc(var(--tr-sidebar-icon-inset, 18px) - 8px); border: 0; border-radius: var(--tr-radius-nav, var(--tr-radius-pill)); background: none; color: var(--tr-on-surface-variant); font: 500 var(--tr-text-md) var(--tr-font-sans); text-decoration: none; text-align: start; cursor: pointer; }
	.ic { display: inline-flex; flex: none; align-items: center; justify-content: center; width: var(--tr-sidebar-icon-size, 20px); height: var(--tr-sidebar-icon-size, 20px); }
	.sb li > :global(.host) { display: flex; }
	.item:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.item[aria-current='page'] { background: var(--tr-nav-current-bg, var(--tr-primary-container)); color: var(--tr-nav-current-color, var(--tr-on-primary-container)); font-weight: var(--tr-nav-current-weight, 700); box-shadow: var(--tr-nav-current-shadow, none); }
	.item:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.lbl { flex: 1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.sub { margin: 2px 0; margin-inline-start: 20px; padding-inline-start: 8px; border-inline-start: 1px solid var(--tr-outline-variant); }
	.child { height: 30px; font-size: var(--tr-text-sm); }
	.collapse { display: flex; align-items: center; gap: 10px; height: var(--tr-sidebar-item-h, calc(var(--tr-control-h) + 4px)); padding: 0 10px; padding-inline-start: calc(var(--tr-sidebar-icon-inset, 18px) - 8px); border: 0; border-top: 1px solid var(--tr-outline-variant); border-radius: 0; background: none; color: var(--tr-on-surface-variant); font: 500 var(--tr-text-sm) var(--tr-font-sans); cursor: pointer; }
	.collapse:hover { color: var(--tr-on-surface); }
	.collapse:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
</style>
