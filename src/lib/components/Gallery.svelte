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
	import Lightbox, { type LightboxLabels } from './Lightbox.svelte';

	/**
	 * A grid of thumbnails that open a Lightbox at the picture you pick. Each thumbnail is a button named by its picture's `alt` (else its caption, else "Image 3"); closing the viewer
	 * puts focus back on the thumbnail that opened it. The viewer's index is the grid's too, so paging in the viewer and closing leaves
	 * `index` on the last picture seen.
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
		class?: string;
	} & Omit<HTMLAttributes<HTMLUListElement>, 'children'> = $props();

	const L = useLabels('Gallery', DEFAULTS, () => labels);

	function show(i: number, e: MouseEvent) {
		// some browsers (Safari) do not focus a button when it is clicked: the viewer returns focus to what had it when it opened
		(e.currentTarget as HTMLElement).focus();
		index = i;
		open = true;
	}
</script>

<SsrStyle {uid} rules={{ '': { '--_min': columns, '--_ratio': ratio } }} />
<ul class="g {klass}" aria-label={label} data-sv={uid} {@attach cssvars(() => ({ '--_min': columns }))} {@attach cssvars(() => ({ '--_ratio': ratio }))} {...rest}>
	{#each items as it, i (i)}
		<li>
			<button type="button" class="th" aria-haspopup="dialog" aria-label={it.alt || it.caption || L.image(i + 1)} onclick={(e) => show(i, e)}>
				<img src={it.thumb ?? it.src} alt="" loading="lazy" />
			</button>
			{#if captions && it.caption}<span class="c">{it.caption}</span>{/if}
		</li>
	{/each}
</ul>
<Lightbox {items} bind:open bind:index {loop} {zoomable} label={L.viewer(label)} labels={lightboxLabels} />

<style>
	.g { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--_min), 1fr)); gap: var(--tr-space-3); }
	li { min-width: 0; display: flex; flex-direction: column; gap: var(--tr-space-1); }
	.th { padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); overflow: hidden; cursor: zoom-in; aspect-ratio: var(--_ratio); display: block; width: 100%; }
	.th:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: 2px; }
	.th img { width: 100%; height: 100%; display: block; object-fit: cover; transition: transform var(--tr-dur) var(--tr-ease); }
	.th:hover img { transform: scale(1.04); }
	.c { font: 400 var(--tr-text-sm) var(--tr-font-sans); color: var(--tr-on-surface-variant); }
	@media (prefers-reduced-motion: reduce) { .th img { transition: none; } .th:hover img { transform: none; } }
</style>
