<script lang="ts">
	import { Map as TrussMap } from '@ruckc/truss-ol';
	import { Navbar } from '#lib';

	/**
	 * #403/#404, the wtgc.us layout without a Shell: a full-bleed Map with `--trm-inset-top: var(--tr-chrome-clearance)` and an absolutely
	 * positioned app bar holding a Navbar floating over it. The box stands in for the viewport (its top edge is the page's top edge).
	 * `map: false` leaves the Map out (the Navbar alone).
	 */
	let { map = true, onready }: { map?: boolean; onready?: (api: unknown) => void } = $props();
</script>

<div class="vp" data-testid="viewport">
	{#if map}<div class="full"><TrussMap height="100%" variant="bare" center={[0, 0]} zoom={4} basemap="none" fitOnLoad={false} markers={[]} {onready} /></div>{/if}
	<div class="bar"><Navbar brand={brand} elevated={false} /></div>
</div>

{#snippet brand()}<span>Over the map</span>{/snippet}

<style>
	.vp { position: relative; height: 420px; overflow: hidden; }
	.full { position: absolute; inset: 0; --trm-inset-top: var(--tr-chrome-clearance); }
	.full > :global(.trm) { height: 100%; }
	.bar { position: absolute; top: 0; left: 0; right: 0; z-index: 10; }
</style>
