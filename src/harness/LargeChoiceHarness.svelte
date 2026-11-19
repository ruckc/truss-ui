<script lang="ts">
	import { Select, Combobox, MultiSelect } from '#lib';

	let {
		kind = 'select',
		count = 500,
		described = false,
		grouped = false,
		virtualizeAbove = 100,
		value = $bindable(undefined as any)
	}: { kind?: 'select' | 'combobox' | 'multiselect'; count?: number; described?: boolean; grouped?: boolean; virtualizeAbove?: number; value?: any } = $props();

	const options = $derived(Array.from({ length: count }, (_, i) => ({ value: `o${i}`, label: `Option ${i}`, description: described ? `About ${i}` : undefined, disabled: i === 3 })));
	const groups = $derived([{ group: 'First', options: options.slice(0, count / 2) }, { group: 'Second', options: options.slice(count / 2) }]);
</script>

{#if kind === 'select'}
	<Select options={grouped ? groups : options} bind:value ariaLabel="Big" {virtualizeAbove} />
{:else if kind === 'combobox'}
	<Combobox {options} bind:value ariaLabel="Big" {virtualizeAbove} />
{:else}
	<MultiSelect {options} bind:value ariaLabel="Big" {virtualizeAbove} />
{/if}
