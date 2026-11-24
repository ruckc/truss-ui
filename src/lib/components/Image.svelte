<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { Snippet } from 'svelte';
	import type { HTMLImgAttributes } from 'svelte/elements';
	import AspectRatio from './AspectRatio.svelte';
	import Skeleton from './Skeleton.svelte';

	let {
		src,
		alt,
		ratio = 16 / 9,
		fit = 'cover',
		position,
		loading = 'lazy',
		placeholder,
		children,
		class: klass = '',
		...rest
	}: {
		/** The image URL. Unused with `children`, which brings its own source. */
		src?: string;
		/** Required with `src`. Pass `""` only for purely decorative images. Unused with `children`. */
		alt?: string;
		ratio?: number | string;
		fit?: 'cover' | 'contain';
		/** CSS `object-position` of the image inside the frame (e.g. `top` to crop a phone screenshot from the top). Default `center`. */
		position?: string;
		loading?: 'lazy' | 'eager';
		/** Shown until the image has loaded, and when it fails. Defaults to a Skeleton. Appears only once the page is interactive and the image is not yet complete. */
		placeholder?: Snippet;
		/** Replaces the built-in `<img>`, for example an `<enhanced:img>` (a `<picture>`). The component styles its descendant `img` (fill, `fit`, `position`) and watches its `load` and `error`. `src`, `alt`, `loading` and the rest props then go unused. */
		children?: Snippet;
		class?: string;
	} & Omit<HTMLImgAttributes, 'src' | 'alt' | 'loading' | 'children'> = $props();

	// `idle` is the server render and the moment before mount: the image is plainly visible, with no placeholder and no fade.
	// The fade and placeholder start only when the mounted component finds the image still incomplete.
	let status = $state<'idle' | 'loading' | 'loaded' | 'error'>('idle');
	let slot = $state<HTMLElement>();
	$effect(() => {
		src;
		children;
		const img = slot!.querySelector('img');
		if (!img) return;
		// an image that finished before hydration never fires `load`
		if (img.complete) status = img.naturalWidth > 0 ? 'loaded' : 'error';
		else status = 'loading';
		const done = () => (status = 'loaded');
		const fail = () => (status = 'error');
		img.addEventListener('load', done);
		img.addEventListener('error', fail);
		return () => { img.removeEventListener('load', done); img.removeEventListener('error', fail); };
	});
</script>

<SsrStyle {uid} rules={{ '': { '--im-pos': position } }} />
<AspectRatio {ratio} class="im {klass}" data-state={status}>
	{#if status === 'loading' || status === 'error'}
		<div class="ph">{#if placeholder}{@render placeholder()}{:else}<Skeleton variant="rect" height="100%" />{/if}</div>
	{/if}
	<div class="sl" bind:this={slot} data-fit={fit} data-sv={uid} {@attach cssvars(() => ({ '--im-pos': position }))}>
		{#if children}{@render children()}{:else}<img {src} {alt} {loading} data-fit={fit} {...rest} />{/if}
	</div>
</AspectRatio>

<style>
	.ph { position: absolute; inset: 0; display: grid; }
	/* no box of its own: the image positions against the frame */
	.sl { display: contents; }
	.sl :global(img) { position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-position: var(--im-pos, 50% 50%); transition: opacity var(--tr-dur) var(--tr-ease); }
	.sl[data-fit='cover'] :global(img) { object-fit: cover; }
	.sl[data-fit='contain'] :global(img) { object-fit: contain; }
	:global(.im[data-state='loading']) .sl :global(img), :global(.im[data-state='error']) .sl :global(img) { opacity: 0; }
	@media (prefers-reduced-motion: reduce) { .sl :global(img) { transition: none; } }
</style>
