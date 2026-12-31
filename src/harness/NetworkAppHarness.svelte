<script lang="ts">
	// #447: a Network wired like an app would wire it: the document lives here, every change is applied with applyOps (all batches, only the
	// committed ones, or none), and `remote` (a bound prop tests write) applies a batch "from another user" to the current document.
	import { untrack } from 'svelte';
	import { Network, applyOps, type NetworkEntity, type NetworkLink, type NetworkChange, type NetworkOp, type NetworkItem, type ChangeOrigin, type Id, type Mode, type Viewport } from '@ruckc/truss-network';
	import { hs } from './state.svelte';

	let {
		entities = $bindable([]),
		links = $bindable([]),
		selection = $bindable([]),
		mode = $bindable('select'),
		viewport = $bindable(),
		remote = [],
		apply = 'all',
		reid = false,
		veto = false,
		...rest
	}: { entities?: NetworkEntity[]; links?: NetworkLink[]; selection?: Id[]; mode?: Mode; viewport?: Viewport; remote?: NetworkOp[]; apply?: 'all' | 'end' | 'none'; reid?: boolean; veto?: boolean; [k: string]: unknown } = $props();

	let net = $state<ReturnType<typeof Network>>();
	function onchange(c: NetworkChange) {
		hs.event('change', [c]);
		if (apply === 'none' || (apply === 'end' && (c.phase === 'begin' || c.phase === 'update'))) return;
		({ entities, links } = applyOps({ entities, links }, c.ops));
	}
	// the app's own ids and defaults (or a veto)
	function oncreate<T extends NetworkItem>(item: T, origin: ChangeOrigin): T | null {
		hs.event('create', [item, origin]);
		if (veto) return null;
		return reid ? { ...item, id: `app-${item.id.length}`, meta: { by: 'app' } } : item;
	}
	$effect(() => {
		const ops = remote;
		if (!ops.length) return;
		untrack(() => ({ entities, links } = applyOps({ entities, links }, ops)));
	});

	export const fit = (...a: Parameters<ReturnType<typeof Network>['fit']>) => net!.fit(...a);
	export const zoomTo = (...a: Parameters<ReturnType<typeof Network>['zoomTo']>) => net!.zoomTo(...a);
	export const focusItem = (id: Id) => net!.focusItem(id);
	export const editLabel = (id: Id) => net!.editLabel(id);
	export const toClient = (p: { x: number; y: number }) => net!.toClient(p);
	export const toChart = (p: { x: number; y: number }) => net!.toChart(p);
	export const changeKind = (id: Id, item: NetworkEntity) => net!.changeKind(id, item);
	export const later = (what: 'layout' | 'exportSvg' | 'exportPng' | 'print') =>
		(what === 'layout' ? net!.layout('force') : net![what]()).then(() => 'ok', (e: DOMException) => `${e.name}: ${e.message}`);
</script>

<Network bind:this={net} label="Case chart" {entities} {links} bind:selection bind:mode bind:viewport {onchange} {oncreate} {...rest} />
