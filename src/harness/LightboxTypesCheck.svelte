<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when Lightbox or Gallery stop taking per-picture actions or item ids (#433), or take wrong ones.
	import { Gallery, Lightbox, type GalleryItem, type LightboxItem } from '#lib';

	const items: LightboxItem[] = [{ id: 1, src: 'a.jpg', alt: 'A' }, { id: 'b', src: 'b.jpg' }, { src: 'c.jpg' }];
	const thumbs: GalleryItem[] = [{ id: 'x', src: 'x.jpg', thumb: 'x-small.jpg' }, ...items];
	// @ts-expect-error an id is a string or a number
	const badId: LightboxItem = { src: 'a.jpg', id: { key: 1 } };
	void badId;
	const remove = (id: string | number | undefined, i: number) => void [id, i];
</script>

{#snippet viewerActions(item: LightboxItem, i: number)}<button type="button" onclick={() => remove(item.id, i)}>Delete</button>{/snippet}
{#snippet thumbActions(item: GalleryItem, i: number)}<button type="button" onclick={() => remove(item.id, i)}>Delete {item.thumb}</button>{/snippet}
{#snippet noArgs()}<span></span>{/snippet}
{#snippet wrongArgs(n: string)}<span>{n}</span>{/snippet}

<Lightbox {items} actions={viewerActions} />
<Gallery label="Photos" items={thumbs} itemActions={thumbActions} lightboxActions={thumbActions} />
<Gallery label="Photos" items={thumbs} lightboxActions={viewerActions} />
<!-- a snippet may ignore its arguments -->
<Lightbox {items} actions={noArgs} />
<!-- @ts-expect-error the first argument is the picture, not a string -->
<Lightbox {items} actions={wrongArgs} />
<!-- @ts-expect-error the first argument is the picture, not a string -->
<Gallery label="Photos" items={thumbs} itemActions={wrongArgs} />
