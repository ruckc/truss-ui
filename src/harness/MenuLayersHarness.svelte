<script lang="ts">
	import { MenuButton, ContextMenu } from '#lib';
	import { fn } from './kit';

	/** #218: a multi-select layers menu over a boolean record. */
	let { keepOpen = true }: { keepOpen?: boolean } = $props();
	const layers = ['Roads', 'Rivers', 'Parcels'];
	let state = $state<Record<string, boolean>>({ Roads: true, Rivers: false, Parcels: false });
	const select = fn('layer');
	const items = $derived(layers.map((l) => ({ label: l, checked: state[l], keepOpen, onselect: () => { state[l] = !state[l]; select(l); } })));
</script>

<MenuButton label="Layers" icon="layers" {items} data-testid="mb" />
<ContextMenu {items} label="Layers"><button type="button" data-testid="ctx-target">Map</button></ContextMenu>
<output data-testid="state">{layers.filter((l) => state[l]).join(',')}</output>
