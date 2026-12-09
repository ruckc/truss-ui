<script lang="ts">
	import { Button, Tooltip } from '#lib';
	import { fn } from './kit';

	let { mode = 'form' }: { mode?: 'form' | 'tooltip' | 'link' | 'loading-link' | 'loading-form' } = $props();
	const submit = fn('submit');
	const click = fn('click');
</script>

{#if mode === 'tooltip'}
	<Tooltip text="Waiting for the load"><Button aria-disabled="true" onclick={() => click()}>Re-backfill</Button></Tooltip>
{:else if mode === 'loading-link'}
	<Button href="#nav-target" loading focusableWhenDisabled onclick={() => click()}>Open</Button>
{:else if mode === 'loading-form'}
	<form onsubmit={(e) => { e.preventDefault(); submit(); }}>
		<input aria-label="Name" value="x" />
		<Button type="submit" loading focusableWhenDisabled onclick={() => click()}>Save</Button>
	</form>
{:else if mode === 'link'}
	<Button href="#nav-target" disabled disabledReason="No access" onclick={() => click()}>Open</Button>
{:else}
	<form onsubmit={(e) => { e.preventDefault(); submit(); }}>
		<input aria-label="Name" value="x" />
		<Button type="submit" disabled disabledReason="Fill in everything first" onclick={() => click()}>Save</Button>
	</form>
{/if}
