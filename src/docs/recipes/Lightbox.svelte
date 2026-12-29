<script lang="ts">
	import { Button, Lightbox, MenuButton, type LightboxItem } from '@ruckc/truss-ui';

	const pic = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="hsl(${n * 70} 50% 42%)"/><text x="600" y="430" text-anchor="middle" font-size="160" fill="#fff">${n}</text></svg>`)}`;
	const items = [1, 2, 3, 4].map((n) => ({ src: pic(n), alt: `Sample picture ${n}`, caption: `Picture ${n} of 4: a caption is shown and announced.` }));
	let open = $state(false);
	let index = $state(0);

	const code = `<Lightbox {items} bind:open bind:index loop />
<Button onclick={() => (open = true)}>Open viewer</Button>`;

	// per-picture actions: a list the viewer's actions can delete from
	const fresh = () => [1, 2, 3, 4, 5].map((n) => ({ id: n, src: pic(n + 2), alt: `Photo ${n}`, caption: `Photo ${n}` }));
	let photos = $state<LightboxItem[]>(fresh());
	let managing = $state(false);
	let shown = $state(0);
	let last = $state('');
	const remove = (id: LightboxItem['id']) => (photos = photos.filter((p) => p.id !== id));

	const actionsCode = `<script lang="ts">
  import { Button, Lightbox, MenuButton, type LightboxItem } from '@ruckc/truss-ui';
  let photos = $state<LightboxItem[]>(await loadPhotos()); // each with an id
  let open = $state(false);
  const remove = (id: LightboxItem['id']) => (photos = photos.filter((p) => p.id !== id));
<\/script>

{#snippet actions(photo: LightboxItem, i: number)}
  <!-- the one primary action: an icon-only button (its name shows as a tooltip) -->
  <Button variant="minimal" intent="neutral" size="sm" icon="download" aria-label="Download" href={photo.src} download />
  <!-- everything else in a ⋯ menu; destructive items last, after a divider -->
  <MenuButton label="More actions" icon="more" iconOnly variant="minimal" size="sm" items={[
    { label: 'Edit caption', icon: 'edit', onselect: () => editCaption(photo) },
    { label: 'Share', icon: 'share', onselect: () => share(photo) },
    { divider: true },
    { label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(photo.id) }
  ]} />
{/snippet}

<Lightbox items={photos} bind:open {actions} />`;
</script>

<h2>Recipe: a picture viewer</h2>
<p>
	<code>Lightbox</code> is a native modal <code>&lt;dialog&gt;</code>, so the page behind is inert and focus returns to the button that opened it.
	Arrow keys, a swipe or the side buttons move between pictures. The mouse wheel, a two-finger pinch, double-click, the zoom buttons and <kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd> zoom;
	a zoomed picture is dragged, or moved with the arrow keys. Escape, the close button or a swipe down closes it. Bind <code>open</code> and <code>index</code> to drive it.
</p>
<div class="demo">
	<div class="cell">
		<Button onclick={() => (open = true)}>Open viewer</Button>
		<p>Last shown: picture {index + 1}</p>
		<Lightbox {items} bind:open bind:index loop />
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: actions for the shown picture (delete, edit, share)</h2>
<p>
	The <code>actions</code> snippet gets the shown picture and its index and renders in the viewer's top bar, before the zoom and close buttons. Keep to the bar's look:
	one primary action as an icon-only <code>Button</code> (<code>variant="minimal"</code>, <code>size="sm"</code>, an <code>aria-label</code> that also shows as its tooltip),
	and everything else in a <code>MenuButton</code> with <code>icon="more"</code> and <code>iconOnly</code>, each item with an icon and destructive ones last, marked
	<code>danger</code>, after a divider. Tab reaches the actions. On a plain button among them, the left and right arrows, <kbd>Home</kbd> and <kbd>End</kbd> still
	page (so after a delete you can move on without leaving the button), while the zoom keys do nothing. A text field, a control with its own keyboard role, or a menu one
	opened keeps every key to itself, and Escape in an open menu closes only the menu.
</p>
<p>
	Deleting a picture just shrinks <code>items</code>. The viewer stays on the same position (or the new last picture, reporting the new <code>index</code> through
	<code>onchange</code>), announces it, keeps focus inside, and closes itself, returning focus to what opened it, when no picture is left.
</p>
<div class="demo">
	<div class="cell">
		<Button icon="image" onclick={() => (managing = true)} disabled={!photos.length}>Manage photos ({photos.length})</Button>
		<Button variant="minimal" icon="refresh" aria-label="Restore the photos" onclick={() => (photos = fresh())} />
		{#if last}<p>{last}</p>{/if}
		{#snippet actions(photo: LightboxItem, i: number)}
			<Button variant="minimal" intent="neutral" size="sm" icon="download" aria-label="Download" onclick={() => (last = `Download ${photo.alt}`)} />
			<MenuButton
				label="More actions" icon="more" iconOnly variant="minimal" size="sm"
				items={[
					{ label: 'Edit caption', icon: 'edit', onselect: () => (last = `Edit the caption of ${photo.alt} (position ${i + 1})`) },
					{ label: 'Share', icon: 'share', onselect: () => (last = `Share ${photo.alt}`) },
					{ divider: true },
					{ label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(photo.id) }
				]}
			/>
		{/snippet}
		<Lightbox items={photos} bind:open={managing} bind:index={shown} {actions} />
	</div>
</div>
<pre><code>{actionsCode}</code></pre>
