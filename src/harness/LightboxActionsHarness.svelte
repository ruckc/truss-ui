<script lang="ts">
	import { Button, Lightbox, MenuButton, type LightboxItem } from '#lib';
	import { fn } from './kit';
	import { pic } from './media-fixtures';

	/**
	 * #433: a viewer whose bar carries per-picture actions: an icon-only download button (the primary action) and a ⋯ menu (edit, then a
	 * divider and a danger delete). `count` can be driven from outside (bind it) to grow or shrink the list while the viewer is open.
	 */
	let { count = 3, open = false, index = 0, actions = true, field = false, ...rest }: { count?: number; open?: boolean; index?: number; actions?: boolean; field?: boolean; [k: string]: any } = $props();
	const make = (n: number): LightboxItem[] => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}`, src: pic(i + 1), alt: `Picture ${i + 1}`, caption: `Caption ${i + 1}` }));
	// svelte-ignore state_referenced_locally
	let items = $state(make(count));
	// svelte-ignore state_referenced_locally
	let isOpen = $state(open);
	// svelte-ignore state_referenced_locally
	let at = $state(index);
	$effect(() => { items = make(count); });
	$effect(() => { isOpen = open; });
	$effect(() => { at = index; });
	const downloaded = fn('download');
	const edited = fn('edit');
	const removed = fn('remove');
	const closed = fn('close');
	const changed = fn('change');
	function remove(i: number) {
		removed(items[i].alt);
		items = items.filter((_, j) => j !== i);
	}
</script>

<Button onclick={() => (isOpen = true)} data-testid="opener">Open viewer</Button>
<span data-testid="state">{isOpen ? 'open' : 'closed'}:{at}:{items.length}</span>

{#snippet bar(item: LightboxItem, i: number)}
	<Button variant="minimal" intent="neutral" size="sm" icon="download" aria-label="Download" onclick={() => downloaded(item.alt, i)} data-testid="download" />
	<MenuButton
		label="More actions" icon="more" iconOnly variant="minimal" size="sm" data-testid="more"
		items={[
			{ label: 'Edit caption', icon: 'edit', onselect: () => edited(item.alt, i) },
			{ divider: true },
			{ label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(i) }
		]}
	/>
	{#if field}<input aria-label="Caption" data-testid="field" />{/if}
{/snippet}

<Lightbox {items} bind:open={isOpen} bind:index={at} actions={actions ? bar : undefined} onclose={() => closed()} onchange={(i) => changed(i)} data-testid="lb" {...rest} />
