<script lang="ts">
	import TimePicker from './TimePicker.svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		value = $bindable({}),
		label,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		allowOvernight = false
	}: {
		/** 24h "HH:MM" strings. */
		value?: { start?: string; end?: string };
		label?: string;
		hour12?: boolean;
		step?: number;
		disabled?: boolean;
		error?: string;
		/** Permit end earlier than start (spans midnight). */
		allowOvernight?: boolean;
	} = $props();

	const id = $props.id();
	const overnight = $derived(!!value.start && !!value.end && value.end < value.start);
	const msg = $derived(error ?? (overnight && !allowOvernight ? 'End time must be after start time' : undefined));
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="pair" role="group" aria-labelledby={label ? `${id}-label` : undefined}>
		<TimePicker ariaLabel="Start time" {hour12} {step} {disabled} error={msg ? ' ' : undefined} bind:value={() => value.start, (v) => (value = { ...value, start: v })} />
		<Icon name="chevron-right" />
		<TimePicker ariaLabel="End time" {hour12} {step} {disabled} error={msg ? ' ' : undefined} bind:value={() => value.end, (v) => (value = { ...value, end: v })} />
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>
	{:else if overnight}<div class="tr-hint">Ends the next day</div>{/if}
</div>

<style>
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: start; gap: 8px; }
	.pair :global(svg) { margin-top: 8px; color: var(--tr-on-surface-variant); }
</style>
