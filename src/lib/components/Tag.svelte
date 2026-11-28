<script lang="ts">
	import { csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { chipHex, chipStyle } from '../chipcolor.js';
	import type { Intent, IconSource } from '../types.js';

	/** An inline icon button after the label (a toggle such as "direct push", a settings shortcut). */
	type TagAction = {
		icon: IconSource;
		/** The action's name; the button is named `label` followed by the tag's own text (`Remove Billing`). */
		label: string;
		onselect: (e: MouseEvent) => void;
		/** Makes it a toggle button (`aria-pressed`) in this state. */
		pressed?: boolean;
		disabled?: boolean;
	};

	const uid = $props.id();

	let {
		intent = 'neutral',
		variant = 'tonal',
		color,
		icon,
		iconSnippet,
		size = 'md',
		onremove,
		removeLabel = 'Remove',
		onclick,
		href,
		actions,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'onclick'> & {
		intent?: Intent;
		variant?: 'tonal' | 'outlined';
		/**
		 * A custom colour as `#rrggbb` (or `#rgb`); it overrides `intent`. Tonal gets a tint of it, outlined a border in it, and the text is
		 * adjusted to read at 4.5:1 in light and dark themes. Anything that is not a hex colour is ignored. Set through inline CSS variables, so it renders on the server.
		 */
		color?: string;
		/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
		icon?: IconSource;
		/** Custom leading content (e.g. your own `<svg>`); wins over `icon`. */
		iconSnippet?: Snippet;
		size?: 'sm' | 'md';
		/** Shows a remove button. */
		onremove?: () => void;
		/** Accessible name of the remove button. */
		removeLabel?: string;
		/** Makes the whole tag a button. */
		onclick?: (e: MouseEvent) => void;
		/** Makes the whole tag a link. Wins over `onclick`. */
		href?: string;
		/**
		 * Inline icon buttons after the label, before the remove button. Each is a real button, reachable with the keyboard, named by its `label` plus the tag's text.
		 * They are siblings of the tag's link or button, never inside it, so a tag with `href` or `onclick` can have them too.
		 */
		actions?: TagAction[];
		children: Snippet;
	} = $props();
</script>

{#if chipHex(color)}<SsrStyle {uid} rules={{ '': chipStyle(color, rest.style)! }} />{/if}
<span {...rest} class="tag {klass}" data-intent={intent} data-variant={variant} data-size={size} data-color={chipHex(color) ? '' : undefined} data-sv={uid} {@attach csstext(() => chipStyle(color, rest.style))}>
	{#snippet inner()}{#if iconSnippet}<Icon name={iconSnippet} />{:else if icon}<Icon name={icon} />{/if}<span class="t" id="{uid}-t">{@render children()}</span>{/snippet}
	{#if href}<a class="main" {href}>{@render inner()}</a>{:else if onclick}<button type="button" class="main" {onclick}>{@render inner()}</button>{:else}{@render inner()}{/if}
	{#each actions ?? [] as a, i (i)}
		<button type="button" class="x" id="{uid}-a{i}" aria-label={a.label} aria-labelledby="{uid}-a{i} {uid}-t" aria-pressed={a.pressed} disabled={a.disabled} onclick={(e) => { e.stopPropagation(); a.onselect(e); }}><Icon name={a.icon} /></button>
	{/each}
	{#if onremove}
		<button type="button" class="x" aria-label={removeLabel} onclick={(e) => { e.stopPropagation(); onremove(); }}><Icon name="cross" /></button>
	{/if}
</span>

<style>
	.tag { --c: var(--tr-on-surface-variant); --ct: var(--c); --cc: var(--tr-surface-container-high); --on: var(--tr-on-surface); display: inline-flex; align-items: center; gap: 4px; height: var(--tr-control-h-sm); padding: 0 8px; border-radius: var(--tr-radius-chip, var(--tr-radius-sm)); background: var(--cc); color: var(--on); font: 600 var(--tr-text-sm) var(--tr-chip-font, var(--tr-font-display)); letter-spacing: var(--tr-chip-tracking, var(--tr-display-tracking)); text-transform: var(--tr-chip-transform, var(--tr-display-transform)); white-space: nowrap; max-width: 100%; }
	.tag[data-size='sm'] { height: var(--tr-badge-h); padding: 0 6px; font-size: var(--tr-text-xs); }
	.tag[data-intent='primary'] { --c: var(--tr-primary); --ct: var(--tr-primary-text, var(--tr-primary)); --cc: var(--tr-primary-container); --on: var(--tr-on-primary-container); }
	.tag[data-intent='secondary'] { --c: var(--tr-secondary); --ct: var(--tr-secondary-text, var(--tr-secondary)); --cc: var(--tr-secondary-container); --on: var(--tr-on-secondary-container); }
	.tag[data-intent='accent'] { --c: var(--tr-accent); --ct: var(--tr-accent-text, var(--tr-accent)); --cc: var(--tr-accent-container); --on: var(--tr-on-accent-container); }
	.tag[data-intent='success'] { --c: var(--tr-success); --ct: var(--tr-success); --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.tag[data-intent='warning'] { --c: var(--tr-warning); --ct: var(--tr-warning); --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.tag[data-intent='danger'] { --c: var(--tr-danger); --ct: var(--tr-danger); --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
	.tag[data-color] { --c: var(--chip-c); --ct: var(--chip-ot); --cc: var(--chip-tint); --on: var(--chip-text); }
	.tag[data-variant='outlined'] { background: transparent; box-shadow: inset 0 0 0 1px var(--c); color: var(--ct); }
	.t { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
	.main { min-width: 0; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
	.tag:has(.main:hover) { background: color-mix(in srgb, var(--on) 10%, var(--cc)); }
	.main:focus-visible, .x:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	.tag > .x:last-child { margin-right: -4px; }
	.x { display: grid; place-items: center; width: 16px; height: 16px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
	.x :global(svg) { width: 12px; height: 12px; }
	.x:disabled { opacity: 0.45; cursor: not-allowed; }
	.x[aria-pressed='true'] { background: color-mix(in srgb, currentColor 22%, transparent); box-shadow: inset 0 0 0 1px currentColor; }
	.x:hover:not(:disabled) { background: color-mix(in srgb, currentColor 18%, transparent); }
</style>
