<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import type { DockContentState } from '#lib';
	import { hs } from './state.svelte';

	// #456: tab content that counts its own instances (a remount would make a second one) and shows the flags it was given
	let { id, state }: { id: string; state: DockContentState } = $props();
	// per harness mount: hs.gen changes with every mount
	const w = globalThis as unknown as { __dockMounts?: { gen: number; n: Record<string, number> } };
	if (w.__dockMounts?.gen !== hs.gen) w.__dockMounts = { gen: hs.gen, n: {} };
	const mounts = w.__dockMounts.n;
	// an instance keeps the id it was created for (a keyed layer never hands it another)
	const own = untrack(() => id);
	mounts[own] = (mounts[own] ?? 0) + 1;
	onMount(() => {
		hs.event('mount', [own]);
		return () => hs.event('unmount', [own]);
	});
</script>

<div class="probe" data-testid="c-{id}" data-instances={mounts[id]} data-active={state.active} data-visible={state.visible} data-w={Math.round(state.size.width)} data-h={Math.round(state.size.height)}>
	<label>Note for {id} <input data-testid="in-{id}" /></label>
</div>

<style>
	.probe { padding: 8px; }
</style>
