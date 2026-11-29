<script lang="ts">
	import { ContextMenu, type ContextMenuOpenEvent, type MenuEntry } from '#lib';
	import { fn } from './kit';

	/** #304: a map-like target with a touch long-press, position-dependent entries from `onopen`, and the imperative `open()` / `close()`. */
	let { longPress = true, dynamic = true, empty = false, noItems = false }: { longPress?: boolean | number; dynamic?: boolean; empty?: boolean; noItems?: boolean } = $props();
	let cm = $state<ReturnType<typeof ContextMenu>>();
	let last = $state('');
	const opened = fn('open');
	const closed = fn('close');
	const items: MenuEntry[] = [
		{ label: 'Static item', onselect: fn('static') },
		{ label: 'More', items: [{ label: 'Nested one', onselect: fn('nested') }, { label: 'Nested two', onselect: fn('nested2') }] }
	];
	function onopen(e: ContextMenuOpenEvent): MenuEntry[] | void {
		last = `${e.source} ${Math.round(e.x)},${Math.round(e.y)} ${e.target?.getAttribute('data-testid') ?? 'none'} ${e.rect ? 'rect' : 'norect'} ${e.event ? e.event.type : 'noevent'}`;
		opened(e.source);
		if (empty) return [];
		if (!dynamic) return;
		return [
			{ type: 'header', label: "What's here", description: `${Math.round(e.x)}, ${Math.round(e.y)}` },
			{ label: 'Directions to here', href: 'https://www.google.com/maps/dir/?api=1', target: '_blank', onselect: fn('directions') },
			{ label: 'Copy coordinates', onselect: fn('copy') },
			{ label: 'More', items: [{ label: 'Nested one', onselect: fn('nested') }, { label: 'Deeper', items: [{ label: 'Deep one', onselect: fn('deep') }] }] }
		];
	}
</script>

<ContextMenu bind:this={cm} items={noItems ? undefined : items} {longPress} {onopen} onclose={() => closed()} label="Map location">
	<div data-testid="map" style="width:100%;height:420px;background:#cde;color:#123;touch-action:none">
		<span data-testid="inner">Map</span>
	</div>
	<button type="button" data-testid="focusable">Focusable</button>
</ContextMenu>
<button type="button" data-testid="api-open" onclick={(e) => cm?.open(e.clientX + 10000, e.clientY + 10000, e.currentTarget)}>Open at a far point</button>
<button type="button" data-testid="api-open-near" onclick={() => cm?.open(20, 20)}>Open near the corner</button>
<button type="button" data-testid="api-close" onpointerdown={(e) => e.stopPropagation()} onclick={() => cm?.close()}>Close</button>
<output data-testid="last">{last}</output>
