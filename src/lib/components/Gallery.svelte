<script lang="ts" module>
	import type { LightboxItem } from './Lightbox.svelte';

	export type GalleryLabels = {
		/** Accessible name of a thumbnail that has neither `alt` nor `caption`; `n` is 1-based. */
		image: (n: number) => string;
		/** Accessible name of the viewer that opens from the gallery; `label` is the gallery's own `label`. */
		viewer: (label: string) => string;
	};
	const DEFAULTS: GalleryLabels = { image: (n) => `Image ${n}`, viewer: (label) => `${label}, image viewer` };

	export interface GalleryItem extends LightboxItem {
		/** A smaller image for the grid. Defaults to `src`. */
		thumb?: string;
	}
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { HTMLAttributes } from 'svelte/elements';
	import { tick, type Snippet } from 'svelte';
	import Lightbox, { type LightboxLabels } from './Lightbox.svelte';

	/**
	 * A grid of thumbnails that open a Lightbox at the picture you pick. Each thumbnail is a button named by its picture's `alt` (else its caption, else "Image 3"); closing the viewer
	 * puts focus back on the thumbnail that opened it. The viewer's index is the grid's too, so paging in the viewer and closing leaves
	 * `index` on the last picture seen. Give items an `id` and removing one leaves the other thumbnails (and their loaded images) in place.
	 * `itemActions` overlays your controls on each thumbnail's corner (shown on hover and keyboard focus, always on touch screens), and `lightboxActions` puts them in the viewer's bar.
	 */
	let {
		items,
		label,
		columns = '10rem',
		ratio = 1,
		captions = false,
		loop = false,
		zoomable = true,
		open = $bindable(false),
		index = $bindable(0),
		labels,
		lightboxLabels,
		itemActions,
		lightboxActions,
		class: klass,
		...rest
	}: {
		items: GalleryItem[];
		/** Accessible name of the list of thumbnails, for example "Trip photos". */
		label: string;
		/** The smallest thumbnail width, any CSS length. Thumbnails share the row equally. */
		columns?: string;
		/** Thumbnail aspect ratio (width over height). Pictures are cropped to fill it. */
		ratio?: number;
		/** Show each caption under its thumbnail. */
		captions?: boolean;
		/** Passed to the viewer: wrap from the last picture to the first. */
		loop?: boolean;
		/** Passed to the viewer: allow zooming. */
		zoomable?: boolean;
		/** Whether the viewer is open. Bindable. */
		open?: boolean;
		/** The picture the viewer shows or last showed. Bindable. */
		index?: number;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<GalleryLabels>;
		/** Replaces the built-in texts of the viewer that opens from the gallery (see `Lightbox`). */
		lightboxLabels?: Partial<LightboxLabels>;
		/**
		 * Your controls for one picture, overlaid on its thumbnail's top corner: shown while the thumbnail is hovered or has keyboard focus inside, and always on a
		 * screen that can be touched (`any-pointer: coarse`), where buttons in them also grow to a 36px touch target. They sit beside the thumbnail button, not in it, so
		 * pressing them never opens the viewer. Use small (`size="sm"`) icon-only buttons. A deleted thumbnail passes keyboard focus to the one that takes its place.
		 */
		itemActions?: Snippet<[item: GalleryItem, index: number]>;
		/** Passed to the viewer as its `actions`: your controls for the shown picture, in the viewer's top bar (see `Lightbox`). */
		lightboxActions?: Snippet<[item: GalleryItem, index: number]>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children'> = $props();

	const L = useLabels('Gallery', DEFAULTS, () => labels);

	function show(i: number, e: MouseEvent) {
		// some browsers (Safari) do not focus a button when it is clicked: the viewer returns focus to what had it when it opened
		opener = e.currentTarget as HTMLElement;
		opener.focus();
		index = i;
		open = true;
	}
	const idKey = (it: GalleryItem) => `${typeof it.id}:${it.id}`;
	/** Whether the ids can key the thumbnails: two equal ids would break a keyed list, so then every thumbnail is keyed by position. */
	const byId = $derived.by(() => {
		const keys = items.filter((it) => it.id !== undefined).map(idKey);
		return new Set(keys).size === keys.length;
	});
	/** Keys each thumbnail by the item's `id` when it has one (and the ids are unique), else by its position. */
	const keyOf = (it: GalleryItem, i: number) => (byId && it.id !== undefined ? idKey(it) : i);
	let list: HTMLUListElement;
	let opener: HTMLElement | undefined;

	/** Focuses the thumbnail at position `i` (the last one past the end), or the list itself once it is empty. */
	function focusAt(i: number) {
		const ths = list.querySelectorAll<HTMLElement>(':scope > li > .th');
		const th = ths[Math.min(i, ths.length - 1)];
		if (th) th.focus();
		else {
			list.tabIndex = -1;
			list.focus();
		}
	}
	// A thumbnail deleted while focus was in it (its ⋯ menu, say) takes the focus with it: note where it was before the list changes,
	// and once it has, hand focus to the thumbnail now at that position.
	$effect.pre(() => {
		items;
		const pos = [...(list?.children ?? [])].findIndex((li) => li.contains(document.activeElement));
		if (pos < 0) return;
		tick().then(() => {
			const a = document.activeElement;
			if (list && (!a || a === document.body || !a.isConnected)) focusAt(pos);
		});
	});
	// The viewer returns focus to the thumbnail that opened it. If that picture was deleted meanwhile, focus goes to the thumbnail of the last picture seen.
	function closed() {
		const o = opener;
		opener = undefined;
		if (o && !o.isConnected) focusAt(index);
	}
</script>

<SsrStyle {uid} rules={{ '': { '--_min': columns, '--_ratio': ratio } }} />
<ul class="g {klass}" aria-label={label} data-sv={uid} bind:this={list} {@attach cssvars(() => ({ '--_min': columns }))} {@attach cssvars(() => ({ '--_ratio': ratio }))} {...rest}>
	{#each items as it, i (keyOf(it, i))}
		<li>
			<button type="button" class="th" aria-haspopup="dialog" aria-label={it.alt || it.caption || L.image(i + 1)} onclick={(e) => show(i, e)}>
				<img src={it.thumb ?? it.src} alt="" loading="lazy" />
			</button>
			{#if itemActions}<div class="ia">{@render itemActions(it, i)}</div>{/if}
			{#if captions && it.caption}<span class="c">{it.caption}</span>{/if}
		</li>
	{/each}
</ul>
<Lightbox {items} bind:open bind:index {loop} {zoomable} label={L.viewer(label)} labels={lightboxLabels} actions={lightboxActions} onclose={closed} />

<style>
	.g { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--_min), 1fr)); gap: var(--tr-space-3); }
	li { position: relative; min-width: 0; display: flex; flex-direction: column; gap: var(--tr-space-1); }
	.th { padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); overflow: hidden; cursor: zoom-in; aspect-ratio: var(--_ratio); display: block; width: 100%; }
	.th:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.th img { width: 100%; height: 100%; display: block; object-fit: cover; transition: transform var(--tr-dur-move) var(--tr-ease); }
	.th:hover img { transform: scale(calc(1 + 0.04 * var(--tr-motion-distance))); }
	.ia { position: absolute; inset-block-start: var(--tr-space-1); inset-inline-end: var(--tr-space-1); display: flex; gap: var(--tr-space-1); padding: var(--tr-space-1); border-radius: var(--tr-radius-md); background: var(--tr-surface); box-shadow: var(--tr-elevation-1); opacity: 0; transition: opacity var(--tr-dur-fast) var(--tr-ease); }
	li:hover .ia, li:focus-within .ia { opacity: 1; }
	/* a screen that can be touched (a phone, or a laptop with a touch screen) shows them always, with touch-sized buttons (as Menu's row actions) */
	@media (any-pointer: coarse) {
		.ia { opacity: 1; gap: var(--tr-space-2); }
		.ia :global(.tr-btn) { min-width: 36px; min-height: 36px; }
	}
	.c { font: 400 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface-variant); }
</style>
