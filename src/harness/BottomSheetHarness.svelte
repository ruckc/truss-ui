<script lang="ts">
	import { BottomSheet } from '#lib';
	import type { ComponentProps } from 'svelte';

	/** A BottomSheet over a page that pads itself by the sheet's `inset`, with an input inside for the on-screen keyboard. */
	let {
		snap = $bindable(0),
		height = $bindable(0),
		inset = $bindable(0),
		field = false,
		...rest
	}: { field?: boolean } & Omit<ComponentProps<typeof BottomSheet>, "children"> = $props();
</script>

<main data-testid="behind" style="padding-bottom:{inset}px;min-height:300px">Content behind the sheet</main>
<BottomSheet bind:snap bind:height bind:inset {...rest}>
	<p>Sheet body</p>
	{#if field}<input aria-label="Message" style="width:100%;box-sizing:border-box" />{/if}
	<ul style="margin:0;padding:0;list-style:none">{#each Array.from({ length: 30 }, (_, i) => i) as i (i)}<li style="height:28px">Row {i}</li>{/each}</ul>
</BottomSheet>
