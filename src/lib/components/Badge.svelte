<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		intent = 'neutral',
		dot = true,
		children
	}: { intent?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger'; dot?: boolean; children: Snippet } = $props();
</script>

<span class="tr-badge" data-intent={intent}>
	{#if dot}<span class="dot" aria-hidden="true"></span>{/if}{@render children()}
</span>

<style>
	.tr-badge {
		--c: var(--tr-on-surface-variant); --cc: var(--tr-surface-container-high); --on: var(--tr-on-surface);
		display: inline-flex; align-items: center; gap: 5px; height: 20px; padding: 0 8px;
		border-radius: var(--tr-radius-pill); background: var(--cc); color: var(--on);
		font-size: var(--tr-text-sm); font-weight: 600; white-space: nowrap;
	}
	.dot { width: 6px; height: 6px; border-radius: 50%; background: var(--c); }
	.tr-badge[data-intent='primary'] { --c: var(--tr-primary); --cc: var(--tr-primary-container); --on: var(--tr-on-primary-container); }
	.tr-badge[data-intent='success'] { --c: var(--tr-success); --cc: var(--tr-success-container); --on: var(--tr-on-success-container); }
	.tr-badge[data-intent='warning'] { --c: var(--tr-warning); --cc: var(--tr-warning-container); --on: var(--tr-on-warning-container); }
	.tr-badge[data-intent='danger'] { --c: var(--tr-danger); --cc: var(--tr-danger-container); --on: var(--tr-on-danger-container); }
</style>
