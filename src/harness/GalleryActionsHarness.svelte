<script lang="ts">
	import { Button, Gallery, MenuButton, type GalleryItem } from '#lib';
	import { fn } from './kit';
	import { pic } from './media-fixtures';

	/**
	 * #433: a gallery whose thumbnails carry a ⋯ menu (download, then a divider and a danger delete) and whose viewer carries an icon-only
	 * delete button. `ids` gives every item a stable `id`; without it the thumbnails are keyed by position. `ids: "types"` uses 1, '1', 2, '2' (all different);
	 * `ids: "dupe"` repeats one id, which falls back to position keys. `deleteMode` makes the viewer's delete also close it at once (`close`), or close it first
	 * and delete a moment later (`late`, a delete that resolves after the close).
	 */
	let { count = 4, ids = true, itemActions = true, lightboxActions = true, deleteMode = 'stay', ...rest }: { count?: number; ids?: boolean | 'types' | 'dupe'; deleteMode?: 'stay' | 'close' | 'late'; itemActions?: boolean; lightboxActions?: boolean; [k: string]: any } = $props();
	const idOf = (i: number) => (ids === 'types' ? (i % 2 ? String((i + 1) >> 1) : (i >> 1) + 1) : ids === 'dupe' ? (i < 2 ? 'same' : `p${i + 1}`) : ids ? `p${i + 1}` : undefined);
	// svelte-ignore state_referenced_locally
	let items = $state<GalleryItem[]>(Array.from({ length: count }, (_, i) => ({ id: idOf(i), src: pic(i + 1), alt: `Picture ${i + 1}` })));
	let open = $state(false);
	let index = $state(0);
	const downloaded = fn('download');
	const removed = fn('remove');
	function viewerDelete(i: number) {
		if (deleteMode === 'stay') return remove(i);
		open = false;
		if (deleteMode === 'close') remove(i);
		else setTimeout(() => remove(i), 60);
	}
	function remove(i: number) {
		removed(items[i].alt);
		items = items.filter((_, j) => j !== i);
	}
</script>

<span data-testid="state">{open ? 'open' : 'closed'}:{index}:{items.length}</span>

{#snippet thumb(item: GalleryItem, i: number)}
	<MenuButton
		label="Actions for {item.alt}" icon="more" iconOnly variant="minimal" size="sm"
		items={[
			{ label: 'Download', icon: 'download', onselect: () => downloaded(item.alt, i) },
			{ divider: true },
			{ label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(i) }
		]}
	/>
{/snippet}
{#snippet viewer(item: GalleryItem, i: number)}
	<Button variant="minimal" intent="danger" size="sm" icon="trash" aria-label="Delete {item.alt}" onclick={() => viewerDelete(i)} data-testid="delete" />
{/snippet}

<Gallery label="Trip photos" {items} bind:open bind:index itemActions={itemActions ? thumb : undefined} lightboxActions={lightboxActions ? viewer : undefined} {...rest} />
