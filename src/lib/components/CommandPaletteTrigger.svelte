<script lang="ts">
	import GeneratedStyle from './GeneratedStyle.svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import Kbd from './Kbd.svelte';
	import { narrowBreakpoint } from '../breakpoints.js';
	import { ariaKeyShortcuts } from '../keys.js';

	let {
		open = $bindable(false),
		placeholder = 'Search…',
		shortcut = 'mod+k',
		collapseBelow = narrowBreakpoint(),
		class: klass = '',
		onclick,
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'type'> & {
		/** Set to `true` on click: bind it to the `open` of a `CommandPalette` (`<CommandPaletteTrigger bind:open />`). */
		open?: boolean;
		/** The search-field text; also the button's accessible name unless you pass `aria-label`. */
		placeholder?: string;
		/** The key combination shown inside the button (display only; the palette binds the key itself). `null` hides it. */
		shortcut?: string | null;
		/** Collapse to an icon-only button below this viewport width in px (the text and shortcut stay in the DOM, visually hidden). `0` never collapses. Defaults to the app-wide narrow breakpoint (640 unless `configureBreakpoints` changed it). */
		collapseBelow?: number;
	} = $props();

	const uid = $props.id();
	const collapseCss = $derived(
		`@media (max-width: ${Math.floor(collapseBelow) - 1}px) { .tr-cpt[data-collapse=${uid}][data-collapse=${uid}] { width: var(--tr-control-h); min-width: 0; padding: 0; justify-content: center; } .tr-cpt[data-collapse=${uid}][data-collapse=${uid}] .text, .tr-cpt[data-collapse=${uid}][data-collapse=${uid}] .kbd { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; } }`
	);
	const click = (e: MouseEvent & { currentTarget: HTMLButtonElement }) => {
		(onclick as ((e: MouseEvent) => void) | undefined)?.(e);
		if (!e.defaultPrevented) open = true;
	};
</script>

<svelte:head>
	{#if collapseBelow > 0}
		<GeneratedStyle css={collapseCss} />
	{/if}
</svelte:head>

<button {...rest} type="button" class="tr-cpt {klass}" data-collapse={collapseBelow > 0 ? uid : undefined} aria-haspopup="dialog" aria-keyshortcuts={shortcut ? ariaKeyShortcuts(shortcut) : undefined} onclick={click}>
	<Icon name="search" />
	<span class="text">{placeholder}</span>
	{#if shortcut}<span class="kbd"><Kbd keys={shortcut} /></span>{/if}
</button>

<style>
	.tr-cpt {
		position: relative; display: inline-flex; align-items: center; gap: 8px; height: var(--tr-control-h); min-width: 14rem; padding: 0 8px 0 10px; box-sizing: border-box;
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container);
		color: var(--tr-on-surface-variant); font: 400 var(--tr-text-md) / 1 var(--tr-font-sans); text-align: start; cursor: pointer;
		transition: background-color var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease);
	}
	.tr-cpt:hover { background: var(--tr-surface-container-high); border-color: var(--tr-outline); }
	.tr-cpt:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.text { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.kbd { flex: none; font-size: var(--tr-text-xs); }
</style>
