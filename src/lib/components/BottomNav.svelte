<script lang="ts">
	import GeneratedStyle from './GeneratedStyle.svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';
	import { narrowBreakpoint } from '../breakpoints.js';

	let {
		items,
		showBelow = narrowBreakpoint(),
		label = 'Primary',
		class: klass,
		...rest
	}: {
		/** Destinations, 2 to 5 for comfortable targets. `current` marks the page being viewed (`aria-current="page"`). */
		items: { label: string; href: string; icon?: IconSource; current?: boolean }[];
		/** Viewport width (px, or any CSS length such as `48rem`) at or below which the bar shows; wider, it is `display: none`. Defaults to the app-wide narrow breakpoint (640 unless `configureBreakpoints` changed it). Pure CSS, so the server render has no layout shift. */
		showBelow?: string | number;
		/** Accessible name of the `<nav>` landmark. */
		label?: string;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class'> = $props();

	const uid = $props.id();
	// The server cannot know the viewport, so a generated media rule shows the bar and publishes its height as `--tr-bottomnav-h` on the root
	// (bar height plus the safe area) only while it is visible. Anything that could end the rule early is stripped from the length.
	const rule = $derived.by(() => {
		const w = (typeof showBelow === 'number' ? `${showBelow}px` : String(showBelow)).replace(/[^\w.%()+*/ -]/g, '');
		const n = `nav[data-bn="${uid}"]`;
		return `${n}{display:none}@media (max-width:${w}){${n}{display:flex}:root{--tr-bottomnav-h:calc(56px + env(safe-area-inset-bottom, 0px))}}@media print{${n}{display:none}:root{--tr-bottomnav-h:0px}}`;
	});
</script>

<GeneratedStyle css={rule} />
<nav {...rest} class={['bn', klass]} aria-label={label} data-bn={uid}>
	{#each items as it (it.href + it.label)}
		<a class="it" href={it.href} aria-current={it.current ? 'page' : undefined}>
			{#if it.icon}<Icon name={it.icon} size={24} />{/if}
			<span class="lb">{it.label}</span>
		</a>
	{/each}
</nav>

<style>
	.bn { position: fixed; inset: auto 0 0 0; z-index: 30; box-sizing: border-box; height: calc(56px + env(safe-area-inset-bottom, 0px)); padding: 0 env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px); background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); font-family: var(--tr-bottom-nav-font, var(--tr-font-display, var(--tr-font-sans))); }
	.it { flex: 1 1 0; min-width: 44px; min-height: 44px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 4px 2px; color: var(--tr-on-surface-variant); text-decoration: none; font-size: var(--tr-text-xs); font-weight: 500; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease); }
	.it:hover { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.it:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.it[aria-current='page'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 700; }
	.lb { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
