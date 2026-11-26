<script lang="ts">
	import { Button, Dialog, Tooltip, ChipGroup } from '#lib';

	/** A control with a hover tip that opens a modal Dialog (#270): `kind` picks the tip source. */
	let { kind = 'button', open = $bindable(false) }: { kind?: 'button' | 'tooltip' | 'icon' | 'chips'; open?: boolean } = $props();
</script>

{#if kind === 'button'}
	<Button tooltip="Create a tenant" onclick={() => (open = true)} data-testid="trigger">Create</Button>
{:else if kind === 'tooltip'}
	<Tooltip text="Create a tenant"><button type="button" data-testid="trigger" onclick={() => (open = true)}>Create</button></Tooltip>
{:else if kind === 'icon'}
	<Button icon="plus" aria-label="Create" onclick={() => (open = true)} data-testid="trigger" />
{:else}
	<ChipGroup label="Pick" options={[{ value: 'a', label: 'Alpha', description: 'First one' }, { value: 'b', label: 'Bravo' }]} value="a" />
	<Button onclick={() => (open = true)} data-testid="trigger">Open</Button>
{/if}
<Dialog bind:open title="New tenant"><p>Body</p></Dialog>
