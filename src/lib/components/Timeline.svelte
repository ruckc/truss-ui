<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/paths.js';

	type Item = { id: string; time: string; title: string; description?: string; kind?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger'; icon?: IconName };
	let { items, body }: { items: Item[]; /** Custom body under each title. */ body?: Snippet<[item: Item]> } = $props();
</script>

<ol class="tl" aria-label="Timeline">
	{#each items as it (it.id)}
		<li data-kind={it.kind ?? 'neutral'}>
			<time class="when">{it.time}</time>
			<span class="mk">{#if it.icon}<Icon name={it.icon} />{/if}</span>
			<div class="what">
				<div class="t">{it.title}</div>
				{#if it.description}<div class="d">{it.description}</div>{/if}
				{#if body}{@render body(it)}{/if}
			</div>
		</li>
	{/each}
</ol>

<style>
	.tl { margin: 0; padding: 0; list-style: none; }
	li { --c: var(--tr-outline); position: relative; display: grid; grid-template-columns: 96px 20px minmax(0, 1fr); gap: 12px; padding-bottom: 18px; }
	li[data-kind='primary'] { --c: var(--tr-primary); }
	li[data-kind='success'] { --c: var(--tr-success); }
	li[data-kind='warning'] { --c: var(--tr-warning); }
	li[data-kind='danger'] { --c: var(--tr-danger); }
	li:not(:last-child)::before { content: ''; position: absolute; left: calc(96px + 12px + 9px); top: 20px; bottom: 0; width: 2px; background: var(--tr-outline-variant); }
	.when { text-align: right; padding-top: 1px; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	.mk { z-index: 1; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; background: var(--c); border: 3px solid var(--tr-surface); box-shadow: 0 0 0 1px var(--c); color: var(--tr-surface); }
	.mk :global(svg) { width: 12px; height: 12px; stroke-width: 2; }
	.t { font-weight: 600; }
	.d { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); margin-top: 2px; }
	@media (max-width: 520px) { li { grid-template-columns: 20px minmax(0, 1fr); } .when { grid-column: 2; text-align: left; order: 3; } li:not(:last-child)::before { left: 9px; } }
</style>
