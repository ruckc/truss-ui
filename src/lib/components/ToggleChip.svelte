<script lang="ts">
	import { csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { Snippet } from 'svelte';
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import { chipHex, chipStyle } from '../chipcolor.js';
	import type { Intent, IconSource } from '../types.js';

	let {
		pressed = $bindable(false),
		onchange,
		size = 'md',
		intent = 'primary',
		color,
		icon,
		check = false,
		disabled = false,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'type' | 'onchange'> & {
		pressed?: boolean;
		/** Called with the new state after the user toggles the chip. */
		onchange?: (pressed: boolean) => void;
		size?: 'sm' | 'md';
		/** Colour role of the pressed state. */
		intent?: Intent;
		/** A custom colour as `#rrggbb` (or `#rgb`) for the pressed state; it overrides `intent`. The pressed chip is filled with it and its text is black or white, whichever reads at 4.5:1. Anything that is not a hex colour is ignored. */
		color?: string;
		/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. */
		icon?: IconSource;
		/** Shows a check mark while pressed (replaces `icon`). */
		check?: boolean;
		children?: Snippet;
	} = $props();

	function toggle() {
		pressed = !pressed;
		onchange?.(pressed);
	}
</script>

{#if chipHex(color)}<SsrStyle {uid} rules={{ '': chipStyle(color, rest.style)! }} />{/if}
<button {...rest} type="button" class="chip {klass}" aria-pressed={pressed} data-intent={intent} data-size={size} data-color={chipHex(color) ? '' : undefined} data-sv={uid} {@attach csstext(() => chipStyle(color, rest.style))} {disabled} onclick={toggle}>
	{#if check && pressed}<Icon name="tick" />{:else if icon}<Icon name={icon} />{/if}
	{#if children}<span class="t">{@render children()}</span>{/if}
</button>

<style>
	.chip {
		--cc: var(--tr-primary-container); --on: var(--tr-on-primary-container);
		display: inline-flex; align-items: center; gap: 4px; height: calc(var(--tr-control-h) - 4px); padding: 0 10px;
		border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-toggle, var(--tr-radius-pill));
		background: transparent; color: var(--tr-on-surface-variant);
		font: 600 var(--tr-text-sm) var(--tr-chip-font, var(--tr-font-display)); letter-spacing: var(--tr-chip-tracking, var(--tr-display-tracking)); text-transform: var(--tr-chip-transform, var(--tr-display-transform));
		white-space: nowrap; cursor: pointer; user-select: none;
		transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease);
	}
	.chip[data-size='sm'] { height: 22px; padding: 0 8px; font-size: var(--tr-text-xs); }
	.chip[data-intent='secondary'] { --cc: var(--tr-secondary-container); --on: var(--tr-on-secondary-container); }
	.chip[data-intent='neutral'] { --cc: var(--tr-surface-container-highest); --on: var(--tr-on-surface); }
	.chip[data-intent='accent'] { --cc: var(--tr-accent-container); --on: var(--tr-on-accent-container); }
	.chip[data-intent='success'] { --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.chip[data-intent='warning'] { --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.chip[data-intent='danger'] { --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
	.chip[data-color] { --cc: var(--chip-c); --on: var(--chip-on); }
	.chip:hover:not(:disabled) { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	.chip[aria-pressed='true'] { background: var(--cc); color: var(--on); border-color: transparent; }
	.chip[aria-pressed='true']:hover:not(:disabled) { background: color-mix(in srgb, var(--on) 10%, var(--cc)); color: var(--on); }
	.chip:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.chip:disabled { opacity: 0.45; cursor: not-allowed; }
	.chip[data-size='sm'] :global(.tr-icon) { width: 14px; height: 14px; }
</style>
