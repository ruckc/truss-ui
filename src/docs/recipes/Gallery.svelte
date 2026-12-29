<script lang="ts">
	import { Button, Gallery, MenuButton, type GalleryItem } from '@ruckc/truss-ui';

	const pic = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="hsl(${n * 55} 50% 42%)"/><text x="600" y="430" text-anchor="middle" font-size="160" fill="#fff">${n}</text></svg>`)}`;
	const items = [1, 2, 3, 4, 5, 6].map((n) => ({ src: pic(n), alt: `Trip photo ${n}`, caption: `Day ${n}` }));

	const code = `<Gallery label="Trip photos" items={[{ src: '/trip/1.jpg', thumb: '/trip/1-small.jpg', alt: 'The harbour', caption: 'Day 1' }, ...]} captions />`;

	const fresh = () => [1, 2, 3, 4, 5, 6].map((n) => ({ id: `photo-${n}`, src: pic(n + 3), alt: `Feature photo ${n}` }));
	let photos = $state<GalleryItem[]>(fresh());
	let last = $state('');
	const remove = (id: GalleryItem['id']) => (photos = photos.filter((p) => p.id !== id));

	const actionsCode = `{#snippet more(photo: GalleryItem)}
  <!-- pressing the thumbnail (opening the viewer) is the primary action: the overlay holds the rest -->
  <MenuButton label="Actions for {photo.alt}" icon="more" iconOnly variant="minimal" size="sm" items={[
    { label: 'Download', icon: 'download', onselect: () => download(photo) },
    { label: 'Edit caption', icon: 'edit', onselect: () => editCaption(photo) },
    { divider: true },
    { label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(photo.id) }
  ]} />
{/snippet}
{#snippet viewerActions(photo: GalleryItem)}
  <Button variant="minimal" intent="neutral" size="sm" icon="trash" aria-label="Delete" onclick={() => remove(photo.id)} />
{/snippet}

<!-- every photo has a stable id: deleting one leaves the other thumbnails (and their loaded images) in place -->
<Gallery label="Feature photos" items={photos} itemActions={more} lightboxActions={viewerActions} />`;
</script>

<h2>Recipe: a thumbnail grid that opens a viewer</h2>
<p>
	Each thumbnail is a button. Pressing one opens a <code>Lightbox</code> at that picture, and closing it puts focus back on the thumbnail. Give each item a smaller <code>thumb</code> to keep the grid light;
	<code>columns</code> sets the smallest thumbnail width and <code>ratio</code> the crop.
</p>
<div class="demo">
	<div class="cell"><Gallery label="Trip photos" {items} captions ratio={4 / 3} /></div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: per-photo actions and stable keys</h2>
<p>
	<code>itemActions</code> overlays your controls on each thumbnail's top corner. They show while the thumbnail is hovered or has keyboard focus inside, and always on a
	screen that can be touched (any coarse pointer, touch laptops included), where the buttons in them grow to a 36px touch target: use <code>size="sm"</code> buttons and
	let the overlay size them. They sit beside the thumbnail button rather than inside it, so pressing them never opens the viewer. Opening the viewer is the
	thumbnail's own primary action, so the overlay is just a <code>MenuButton</code> with <code>icon="more"</code> and <code>iconOnly</code>, each item with an icon and
	the destructive one last, marked <code>danger</code>, after a divider. <code>lightboxActions</code> puts actions in the viewer's bar (see <code>Lightbox</code>).
</p>
<p>
	Give every item a unique <code>id</code> (<code>1</code> and <code>'1'</code> count as different): the grid is keyed by it, so removing a photo leaves the other
	thumbnails and their loaded images alone. Without ids, or if two are equal, items are keyed by position. A thumbnail deleted from its own menu hands keyboard focus to the
	thumbnail now in its place (the list itself once it is empty). If the photo that opened the viewer is deleted there, closing the viewer focuses the thumbnail of the last
	photo shown instead.
</p>
<div class="demo">
	<div class="cell">
		{#snippet more(photo: GalleryItem)}
			<MenuButton
				label="Actions for {photo.alt}" icon="more" iconOnly variant="minimal" size="sm"
				items={[
					{ label: 'Download', icon: 'download', onselect: () => (last = `Download ${photo.alt}`) },
					{ label: 'Edit caption', icon: 'edit', onselect: () => (last = `Edit the caption of ${photo.alt}`) },
					{ divider: true },
					{ label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(photo.id) }
				]}
			/>
		{/snippet}
		{#snippet viewerActions(photo: GalleryItem)}
			<Button variant="minimal" intent="neutral" size="sm" icon="trash" aria-label="Delete" onclick={() => remove(photo.id)} />
		{/snippet}
		<Gallery label="Feature photos" items={photos} itemActions={more} lightboxActions={viewerActions} columns="8rem" />
		<p>
			<Button variant="minimal" icon="refresh" aria-label="Restore the photos" onclick={() => (photos = fresh())} />
			{last}
		</p>
	</div>
</div>
<pre><code>{actionsCode}</code></pre>
