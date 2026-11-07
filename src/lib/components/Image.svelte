<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLImgAttributes } from 'svelte/elements';
	import AspectRatio from './AspectRatio.svelte';
	import Skeleton from './Skeleton.svelte';

	let {
		src,
		alt,
		ratio = 16 / 9,
		fit = 'cover',
		loading = 'lazy',
		placeholder,
		class: klass = '',
		...rest
	}: {
		src: string;
		/** Required. Pass `""` only for purely decorative images. */
		alt: string;
		ratio?: number | string;
		fit?: 'cover' | 'contain';
		loading?: 'lazy' | 'eager';
		/** Shown until the image has loaded, and when it fails. Defaults to a Skeleton. */
		placeholder?: Snippet;
		class?: string;
	} & Omit<HTMLImgAttributes, 'src' | 'alt' | 'loading'> = $props();

	let status = $state<'loading' | 'loaded' | 'error'>('loading');
	let img = $state<HTMLImageElement>();
	$effect(() => {
		src;
		status = 'loading';
		// an image that finished before hydration never fires `load`
		if (img?.complete) status = img.naturalWidth > 0 ? 'loaded' : 'error';
	});
</script>

<AspectRatio {ratio} class="im {klass}" data-state={status}>
	{#if status !== 'loaded'}
		<div class="ph">{#if placeholder}{@render placeholder()}{:else}<Skeleton variant="rect" height="100%" />{/if}</div>
	{/if}
	<img bind:this={img} {src} {alt} {loading} data-fit={fit} onload={() => (status = 'loaded')} onerror={() => (status = 'error')} {...rest} />
</AspectRatio>

<style>
	.ph { position: absolute; inset: 0; display: grid; }
	img { position: absolute; inset: 0; width: 100%; height: 100%; display: block; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); }
	img[data-fit='cover'] { object-fit: cover; }
	img[data-fit='contain'] { object-fit: contain; }
	:global([data-state='loaded']) > img { opacity: 1; }
	@media (prefers-reduced-motion: reduce) { img { transition: none; } }
</style>
