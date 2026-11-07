<script lang="ts">
	import { FloatingTip } from '#lib';

	let { open = true, x = 20, y = 20, text, rich = false, detached = false, id }: { open?: boolean; x?: number; y?: number; text?: string; rich?: boolean; detached?: boolean; id?: string } = $props();
	let el = $state<HTMLDivElement>();
	// `detached` withholds the container so the not-yet-measurable state can be tested
	const box = $derived(detached ? undefined : el);
</script>

<div bind:this={el} data-testid="ft-container" style="position:relative;width:300px;height:200px;margin:40px;border:1px dashed currentColor">container</div>
{#if rich}
	<FloatingTip {open} {x} {y} {id} container={box} {text}><em data-testid="rich">Rich note</em></FloatingTip>
{:else}
	<FloatingTip {open} {x} {y} {id} container={box} {text} />
{/if}
