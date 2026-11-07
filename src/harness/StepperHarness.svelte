<script lang="ts">
	import { Stepper } from '#lib';

	type Step = { id: string; label: string; description?: string; optional?: boolean; error?: boolean };

	let {
		steps,
		current = $bindable(0),
		orientation = 'horizontal',
		clickable = true,
		withPanel = false
	}: { steps: Step[]; current?: number; orientation?: 'horizontal' | 'vertical'; clickable?: boolean; withPanel?: boolean } = $props();
</script>

{#if withPanel}
	<Stepper {steps} bind:current {orientation} {clickable}>
		{#snippet panel(i, api)}
			<p data-testid="step-panel" data-first={api.first} data-last={api.last}>Step {i + 1}</p>
			<button type="button" onclick={api.prev}>Back</button>
			<button type="button" onclick={api.next}>Forward</button>
		{/snippet}
	</Stepper>
{:else}
	<Stepper {steps} bind:current {orientation} {clickable} />
{/if}
