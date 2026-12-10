<script lang="ts">
	import { Carousel } from '#lib';
	import { fn } from './kit';
	import { pic } from './media-fixtures';

	let { count = 3, linked = true, width = 480, ...rest }: { count?: number; linked?: boolean; width?: number; [k: string]: any } = $props();
	const items = $derived(Array.from({ length: count }, (_, i) => i + 1));
	const changed = fn('change');
</script>

{#snippet slide(n: number)}
	<div data-slide={n} style="position:relative">
		<img src={pic(n)} alt="Scene {n}" style="display:block;width:100%;height:auto" />
		{#if linked}<a href="#slide-{n}" data-link={n} style="position:absolute;left:8px;bottom:8px;background:var(--tr-surface);padding:2px 6px">Read story {n}</a>{/if}
	</div>
{/snippet}
<div style="width:{width}px;max-width:100%">
	<Carousel {items} {slide} label="Stories" onchange={(i) => changed(i)} data-testid="car" {...rest} />
</div>
<button type="button" data-testid="outside">outside</button>
