<script lang="ts">
	import DatePicker from './DatePicker.svelte';
	import TimePicker from './TimePicker.svelte';

	let {
		value = $bindable(),
		label,
		ariaLabelPrefix,
		min,
		max,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		weekStart = 0,
		locale = 'en-US'
	}: {
		/** Local date-time "YYYY-MM-DDTHH:MM". */
		value?: string;
		label?: string;
		/** Accessible name prefix for the inner date/time fields (defaults to `label`). */
		ariaLabelPrefix?: string;
		/** Date bounds "YYYY-MM-DD". */
		min?: string;
		max?: string;
		hour12?: boolean;
		step?: number;
		disabled?: boolean;
		error?: string;
		weekStart?: number;
		locale?: string;
	} = $props();

	const id = $props.id();
	const prefix = $derived(ariaLabelPrefix ?? label ?? 'Date and time');
	const date = $derived(value?.slice(0, 10));
	const time = $derived(value?.slice(11, 16) || undefined);
	let pendingTime = $state<string>();

	function setDate(d?: string) {
		if (!d) { value = undefined; return; }
		value = `${d}T${time ?? pendingTime ?? '00:00'}`;
		pendingTime = undefined;
	}
	function setTime(t?: string) {
		if (date) value = `${date}T${t ?? '00:00'}`;
		else pendingTime = t;
	}
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="dt" role="group" aria-labelledby={label ? `${id}-label` : undefined}>
		<DatePicker ariaLabel="{prefix}: date" {min} {max} {disabled} {weekStart} {locale} error={error ? ' ' : undefined} bind:value={() => date, setDate} />
		<TimePicker ariaLabel="{prefix}: time" {hour12} {step} {disabled} error={error ? ' ' : undefined} bind:value={() => time ?? pendingTime, setTime} />
	</div>
	{#if error}<div class="tr-hint" data-error="true">{error}</div>{/if}
</div>

<style>
	.dt { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 8px; align-items: start; }
</style>
