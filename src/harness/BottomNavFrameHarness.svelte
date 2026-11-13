<script lang="ts">
	import { BottomNav } from '#lib';
	import type { ComponentProps } from 'svelte';

	/**
	 * Hosts a BottomNav. `framed` (the default, used by the docs playground) puts it in a transformed box, which becomes the containing block of
	 * the bar's `position: fixed`, so the demo shows the bar at the bottom of the frame instead of pinning it over the page. Specs that test the real
	 * viewport behaviour pass `framed: false`.
	 */
	let { framed = true, ...rest }: { framed?: boolean } & ComponentProps<typeof BottomNav> = $props();
</script>

{#if framed}
	<div data-testid="frame" style="position: relative; transform: translateZ(0); height: 160px; overflow: hidden; border: 1px solid var(--tr-outline-variant);">
		<BottomNav {...rest} />
	</div>
{:else}
	<BottomNav {...rest} />
{/if}
