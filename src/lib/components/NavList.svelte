<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import NavLink from './NavLink.svelte';
	import { narrowBreakpoint } from '../breakpoints.js';
	import { observeResize } from '../env.js';
	import type { IconSource } from '../types.js';

	let {
		label,
		orientation = 'horizontal',
		variant = 'default',
		collapseLabelBelow,
		items,
		children,
		class: klass,
		...rest
	}: {
		/** Accessible name of the navigation landmark. */
		label: string;
		orientation?: 'horizontal' | 'vertical';
		/**
		 * `inline` renders compact links (no padding or minimum height) with the list gap removed; for footers.
		 * `tab` renders a row of tab-style links for an app's main sections (`AppShell`'s `navRow`). When they do not fit, the row scrolls sideways, and it keeps the current page's link in view.
		 * Pass the same `variant` to custom `<NavLink>` children too.
		 */
		variant?: 'default' | 'inline' | 'tab';
		/**
		 * Below this viewport width in px (`true` is the app-wide narrow breakpoint, 640 unless `configureBreakpoints` changed it) links with an `icon` show only the icon. The label stays their
		 * accessible name and becomes a tooltip. Plain CSS, so the server render does not shift. Links without an icon keep their label.
		 */
		collapseLabelBelow?: number | true;
		/** Shorthand: one `<NavLink>` per entry. */
		items?: { label: string; href: string; current?: boolean; icon?: IconSource }[];
		/** Custom list content: `<li>` elements, usually wrapping a `<NavLink>`. */
		children?: Snippet;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class' | 'aria-label'> = $props();

	const uid = $props.id();
	const collapse = $derived(collapseLabelBelow ? Math.floor(collapseLabelBelow === true ? narrowBreakpoint() : collapseLabelBelow) : 0);
	const collapseCss = $derived.by(() => {
		const a = `nav[data-nl="${uid}"][data-nl="${uid}"] a[data-icon]`; // doubled: above NavLink's own variant rules
		return `@media (max-width:${collapse - 1}px){${a}{position:relative;justify-content:center;min-width:var(--tr-control-h);padding-inline:10px}${a}>.lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}}`;
	});

	let list = $state<HTMLUListElement>();
	let fade = $state<string>();
	// the tab row scrolls sideways: bring the current page's link into view, at first and whenever the current page changes. Only this row scrolls, never the page.
	$effect(() => {
		const ul = list;
		if (!ul || variant !== 'tab' || orientation !== 'horizontal') return;
		const reveal = () => {
			const a = ul.querySelector('[aria-current]');
			if (!a || ul.scrollWidth <= ul.clientWidth) return;
			const r = a.getBoundingClientRect(), v = ul.getBoundingClientRect(), edge = 32; // leaves part of the neighbour visible
			const by = r.left < v.left + edge ? r.left - v.left - edge : r.right > v.right - edge ? r.right - v.right + edge : 0;
			if (by) ul.scrollLeft += by; // physical in both directions: scrollLeft is negative in a right-to-left row
		};
		// which sides have more links, for the edge fade. Physical sides: scrollLeft counts down from 0 in a right-to-left row
		const edges = () => {
			const max = ul.scrollWidth - ul.clientWidth, before = getComputedStyle(ul).direction === 'rtl' ? max + ul.scrollLeft : ul.scrollLeft;
			fade = [max > 1 && before > 1 && 'left', before < max - 1 && 'right'].filter(Boolean).join(' ') || undefined;
		};
		const update = () => { reveal(); edges(); };
		update();
		ul.addEventListener('scroll', edges, { passive: true });
		const ro = observeResize(ul, edges);
		const mo = new MutationObserver(update);
		mo.observe(ul, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-current'] });
		return () => { mo.disconnect(); ro(); ul.removeEventListener('scroll', edges); fade = undefined; };
	});
</script>

{#if collapse}<GeneratedStyle css={collapseCss} />{/if}
<nav {...rest} class={['nav', klass]} aria-label={label} data-orientation={orientation} data-variant={variant === 'default' ? undefined : variant} data-nl={collapse ? uid : undefined}>
	<ul bind:this={list} data-fade={fade}>
		{#if items}{#each items as it (it.href)}<li><NavLink href={it.href} current={it.current} icon={it.icon} {variant}>{it.label}</NavLink></li>{/each}{/if}
		{#if children}{@render children()}{/if}
	</ul>
</nav>

<style>
	ul { display: flex; align-items: center; gap: 4px; margin: 0; padding: 0; list-style: none; }
	[data-orientation='vertical'] ul { flex-direction: column; align-items: stretch; }
	[data-orientation='vertical'] ul :global(a) { display: flex; }
	[data-variant='inline'] ul { gap: 0 24px; flex-wrap: wrap; }
	[data-variant='inline'][data-orientation='vertical'] ul { gap: 8px 0; }
	.nav[data-variant='tab'] { min-width: 0; }
	/* the tab track of the Tabs component, where a theme has one (a segmented pill); the rule under the row is the container's */
	[data-variant='tab'] ul { gap: 2px; box-sizing: border-box; width: var(--tr-tabs-track-width, auto); max-width: 100%; padding: var(--tr-tabs-track-padding, 0); border-radius: var(--tr-tabs-track-radius, 0); background: var(--tr-tabs-track-bg, none); box-shadow: var(--tr-tabs-track-shadow, none); }
	[data-variant='tab'][data-orientation='horizontal'] ul { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; scroll-padding-inline: 32px; }
	/* a side with more links fades out; scroll-padding keeps a focused link clear of it */
	[data-variant='tab'] ul[data-fade] { --_l: 0px; --_r: 0px; -webkit-mask-image: linear-gradient(to right, transparent, #000 var(--_l), #000 calc(100% - var(--_r)), transparent); mask-image: linear-gradient(to right, transparent, #000 var(--_l), #000 calc(100% - var(--_r)), transparent); }
	[data-variant='tab'] ul[data-fade~='left'] { --_l: 24px; }
	[data-variant='tab'] ul[data-fade~='right'] { --_r: 24px; }
	[data-variant='tab'][data-orientation='horizontal'] ul > :global(li) { flex: none; }
</style>
