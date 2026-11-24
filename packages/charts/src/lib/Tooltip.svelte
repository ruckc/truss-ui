<script lang="ts">
	import type { Snippet } from 'svelte';
	import { csstext } from './cssvars.js';

	/** Positioned inside a `position: relative` host. Values lead, names follow, line keys not boxes. */
	let { x, y, width, children }: { x: number; y: number; width: number; children: Snippet } = $props();
	// built in script: template-string interpolation in markup would add unreachable `?? ''` branches
	const pos = $derived(`left: ${x}px; top: ${y}px`);
</script>

<div class="tip" role="status" {@attach csstext(() => pos)} data-flip={x > width * 0.6}>{@render children()}</div>

<style>
	.tip { position: absolute; z-index: 5; transform: translate(12px, -50%); min-width: 120px; padding: 6px 10px; pointer-events: none; background: var(--tr-surface-container-highest); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); font-size: var(--tr-text-sm); white-space: nowrap; }
	.tip[data-flip='true'] { transform: translate(calc(-100% - 12px), -50%); }
</style>
