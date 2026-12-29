<script module lang="ts">
	export type AvatarGroupLabels = {
		/** Accessible name of the group: how many people it holds. */
		people: (n: number) => string;
		/** Accessible name of the “+N” overflow chip. */
		more: (n: number) => string;
	};
	const DEFAULTS: AvatarGroupLabels = { people: (n) => `${n} people`, more: (n) => `${n} more` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Avatar from './Avatar.svelte';
	import type { AvatarSource } from '../types.js';
	let { people, max = 4, size = 'md', labels }: { /** The people, in order, each an `AvatarSource` (`{ name, src?, referrerpolicy?, crossorigin? }`). `name` keys each one, so keep names unique. */ people: AvatarSource[]; max?: number; size?: 'sm' | 'md' | 'lg'; /** Replaces the built-in texts (translation). Missing keys keep the defaults. */ labels?: Partial<AvatarGroupLabels> } = $props();
	const L = useLabels('AvatarGroup', DEFAULTS, () => labels);
	const shown = $derived(people.slice(0, max));
	const more = $derived(people.length - shown.length);
	// strings built in script: template-string interpolation in markup would add unreachable `?? ''` branches
	const groupLabel = $derived(L.people(people.length));
	const moreLabel = $derived(L.more(more));
	const moreText = $derived(`+${more}`);
</script>

<span class="grp" role="group" aria-label={groupLabel}>
	{#each shown as p (p.name)}<span class="slot"><Avatar {...p} {size} /></span>{/each}
	{#if more > 0}<span class="slot"><span class="more" data-size={size} aria-label={moreLabel}>{moreText}</span></span>{/if}
</span>

<style>
	.grp { display: inline-flex; }
	.slot { display: inline-flex; margin-left: -8px; border-radius: var(--tr-radius-avatar, 50%); box-shadow: 0 0 0 2px var(--tr-surface); }
	.slot:first-child { margin-left: 0; }
	.more { display: inline-grid; place-items: center; width: 32px; height: 32px; border-radius: var(--tr-radius-avatar, 50%); background: var(--tr-surface-container-highest); color: var(--tr-on-surface); font: 700 var(--tr-text-sm) var(--tr-font-sans); }
	.more[data-size='sm'] { width: 24px; height: 24px; font-size: var(--tr-text-xs); }
	.more[data-size='lg'] { width: 40px; height: 40px; }
</style>
