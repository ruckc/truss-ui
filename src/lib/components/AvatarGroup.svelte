<script lang="ts">
	import Avatar from './Avatar.svelte';
	let { people, max = 4, size = 'md' }: { people: { name: string; src?: string }[]; max?: number; size?: 'sm' | 'md' | 'lg' } = $props();
	const shown = $derived(people.slice(0, max));
	const more = $derived(people.length - shown.length);
	// strings built in script: template-string interpolation in markup would add unreachable `?? ''` branches
	const groupLabel = $derived(`${people.length} people`);
	const moreLabel = $derived(`${more} more`);
	const moreText = $derived(`+${more}`);
</script>

<span class="grp" role="group" aria-label={groupLabel}>
	{#each shown as p (p.name)}<span class="slot"><Avatar {...p} {size} /></span>{/each}
	{#if more > 0}<span class="slot"><span class="more" data-size={size} aria-label={moreLabel}>{moreText}</span></span>{/if}
</span>

<style>
	.grp { display: inline-flex; }
	.slot { display: inline-flex; margin-left: -8px; border-radius: 50%; box-shadow: 0 0 0 2px var(--tr-surface); }
	.slot:first-child { margin-left: 0; }
	.more { display: inline-grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--tr-surface-container-highest); color: var(--tr-on-surface); font: 700 var(--tr-text-sm) var(--tr-font-sans); }
	.more[data-size='sm'] { width: 24px; height: 24px; font-size: var(--tr-text-xs); }
	.more[data-size='lg'] { width: 40px; height: 40px; }
</style>
