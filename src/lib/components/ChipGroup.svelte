<script lang="ts">
	import ToggleChip from './ToggleChip.svelte';
	import type { Intent, IconSource } from '../types.js';

	type ChipOption = { value: string; label: string; icon?: IconSource; disabled?: boolean };

	let {
		options,
		multiple = false,
		value = $bindable(),
		allowEmpty,
		label = 'Options',
		size = 'md',
		intent = 'primary',
		check = false,
		onchange
	}: {
		options: ChipOption[];
		/** Several chips can be pressed at once; `value` is then a `string[]`. */
		multiple?: boolean;
		/** `string[]` when `multiple`, otherwise the pressed value or `undefined`. */
		value?: string | string[] | undefined;
		/** Whether the last pressed chip can be released. Defaults to `true` when `multiple`, `false` otherwise. */
		allowEmpty?: boolean;
		/** Accessible name of the group. */
		label?: string;
		size?: 'sm' | 'md';
		intent?: Intent;
		/** Show a check mark on pressed chips. */
		check?: boolean;
		onchange?: (value: string | string[] | undefined) => void;
	} = $props();

	const selected = $derived(multiple ? (Array.isArray(value) ? value : []) : value === undefined || Array.isArray(value) ? [] : [value]);
	const empty = $derived(allowEmpty ?? multiple);

	function set(v: string, on: boolean) {
		if (multiple) {
			const next = on ? [...selected.filter((x) => x !== v), v] : selected.filter((x) => x !== v);
			if (!next.length && !empty) return;
			value = options.map((o) => o.value).filter((x) => next.includes(x)); // keep option order
		} else {
			if (!on && !empty) return;
			value = on ? v : undefined;
		}
		onchange?.(value);
	}
</script>

<div class="group" role="group" aria-label={label}>
	{#each options as o (o.value)}
		<!-- function binding: the chip always reads the group's state, so a refused toggle (last chip, !allowEmpty) snaps back -->
		<ToggleChip bind:pressed={() => selected.includes(o.value), (p) => set(o.value, p)} {size} {intent} {check} icon={o.icon} disabled={o.disabled} data-v={o.value}>{o.label}</ToggleChip>
	{/each}
</div>

<style>
	.group { display: flex; flex-wrap: wrap; gap: var(--tr-space-2); max-width: 100%; }
</style>
