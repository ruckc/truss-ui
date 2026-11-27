<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import type { Intent, IconSource } from '../types.js';
	import { intentOfStatus, statusIntents } from '../status.js';

	let {
		intent,
		status,
		statusMap = statusIntents,
		dot = true,
		icon,
		iconSnippet,
		class: klass = '',
		children,
		...rest
	}: Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
		/** Colour. Wins over the intent a `status` maps to; `neutral` when neither is set. */
		intent?: Intent;
		/** A lifecycle word (`failed`, `passed`, `running`, `merged`...): sets the intent from `statusMap` (case-insensitive, `neutral` when unknown), shows the dot, and is the label when there are no children. */
		status?: string;
		/** Status word to intent; replaces the built-in map (`statusIntents`), so spread it to extend it. */
		statusMap?: Record<string, Intent>;
		/** Shows a status dot; hidden when an icon is given. */
		dot?: boolean;
		/** A built-in glyph name, a `{ path, viewBox? }` definition or a snippet. Replaces the dot. */
		icon?: IconSource;
		/** Custom leading content (e.g. your own `<svg>`); replaces the dot and wins over `icon`. */
		iconSnippet?: Snippet;
		children?: Snippet;
	} = $props();
</script>

<span {...rest} class="tr-badge {klass}" data-intent={intent ?? (status ? intentOfStatus(status, statusMap) : 'neutral')} data-status={status ? status.trim().toLowerCase() : undefined}>
	{#if iconSnippet}<Icon name={iconSnippet} />{:else if icon}<Icon name={icon} />{:else if dot}<span class="dot" aria-hidden="true"></span>{/if}{#if children}{@render children()}{:else}{status}{/if}
</span>

<style>
	.tr-badge {
		--c: var(--tr-on-surface-variant); --cc: var(--tr-surface-container-high); --on: var(--tr-on-surface);
		display: inline-flex; align-items: center; gap: 5px; height: var(--tr-badge-h); padding: 0 8px;
		border-radius: var(--tr-radius-badge, var(--tr-radius-pill)); background: var(--cc); color: var(--on);
		font-family: var(--tr-badge-font, var(--tr-label-font, var(--tr-font-display))); letter-spacing: var(--tr-badge-tracking, var(--tr-label-tracking, var(--tr-display-tracking))); text-transform: var(--tr-badge-transform, var(--tr-label-transform, var(--tr-display-transform)));
		font-size: var(--tr-badge-size, var(--tr-label-size, var(--tr-text-sm))); font-weight: var(--tr-badge-weight, var(--tr-label-weight, 600)); white-space: nowrap;
	}
	.tr-badge :global(.tr-icon) { width: 12px; height: 12px; }
	/* a theme may light the dot (--tr-badge-dot-shadow) and pulse it (--tr-badge-dot-animation, e.g. on [data-status='running']); never under reduced motion */
	.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c); box-shadow: var(--tr-badge-dot-shadow, none); animation: var(--tr-badge-dot-animation, none); }
	@media (prefers-reduced-motion: reduce) { .dot { animation: none; } }
	.tr-badge[data-intent='primary'] { --c: var(--tr-primary); --cc: var(--tr-primary-container); --on: var(--tr-on-primary-container); }
	.tr-badge[data-intent='secondary'] { --c: var(--tr-secondary); --cc: var(--tr-secondary-container); --on: var(--tr-on-secondary-container); }
	.tr-badge[data-intent='accent'] { --c: var(--tr-accent); --cc: var(--tr-accent-container); --on: var(--tr-on-accent-container); }
	.tr-badge[data-intent='success'] { --c: var(--tr-success); --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.tr-badge[data-intent='warning'] { --c: var(--tr-warning); --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.tr-badge[data-intent='danger'] { --c: var(--tr-danger); --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
</style>
