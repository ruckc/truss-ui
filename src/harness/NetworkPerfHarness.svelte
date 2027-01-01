<script lang="ts">
	// #447: the performance fixture wired as an app with a large document would wire it: the arrays are raw state (immutable items, new
	// arrays from applyOps), not deep proxies, so what is timed is the chart. `touchAll` hands it a document in which every item changed.
	import { untrack } from 'svelte';
	import { Network, applyOps, type NetworkChange, type NetworkEntity, type NetworkLink, type Id, type LayoutKind, type LayoutOptions, type TimeAxis } from '@ruckc/truss-network';
	import { large, timedLarge } from './network-fixtures';

	// `timed`: the time-axis fixture instead (events placed by time on a proportional axis, n events and m links)
	let { n = 5000, m = 10000, timed = false, mode = 'proportional', timeZone, selection = $bindable([]) }: { n?: number; m?: number; timed?: boolean; mode?: 'proportional' | 'ordered'; timeZone?: string; selection?: Id[] } = $props();
	const doc = untrack(() => (timed ? timedLarge(n, m) : large(n, m)));
	// ordered: the default spacing between distinct times
	const timeAxis: TimeAxis | null = 'scale' in doc ? (untrack(() => mode) === 'ordered' ? { mode: 'ordered' } : { mode: 'proportional', scale: doc.scale as number }) : null;
	let entities = $state.raw<NetworkEntity[]>(doc.entities);
	let links = $state.raw<NetworkLink[]>(doc.links);
	let net = $state<ReturnType<typeof Network>>();

	let moved = 0;
	function onchange(c: NetworkChange) {
		if (c.origin === 'layout') moved = c.ops.length;
		({ entities, links } = applyOps({ entities, links }, c.ops));
	}
	/** Runs a layout: resolves to how long it took (ms) and how many entities it moved. */
	export async function layout(kind: LayoutKind, options: LayoutOptions = {}) {
		const t0 = performance.now();
		await net!.layout(kind, options);
		return { ms: performance.now() - t0, moved };
	}
	export const fit = (...a: Parameters<ReturnType<typeof Network>['fit']>) => net!.fit(...a);
	export const zoomTo = (...a: Parameters<ReturnType<typeof Network>['zoomTo']>) => net!.zoomTo(...a);
	export const toClient = (p: { x: number; y: number }) => net!.toClient(p);
	/** Where an entity is in the document. */
	export const position = (id: Id) => entities.find((e) => e.id === id);
	/** Every entity moved by one unit and every link a new object: a remote batch that touches everything. */
	export function touchAll() {
		entities = entities.map((e) => ({ ...e, x: e.x + 1 }));
		links = links.map((l) => ({ ...l }));
	}
</script>

<Network bind:this={net} label="Large chart" {entities} {links} {timeAxis} {timeZone} bind:selection viewport={{ x: 0, y: 0, zoom: 1 }} {onchange} />
