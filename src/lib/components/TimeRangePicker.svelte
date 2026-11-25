<script module lang="ts">
	import type { TimePickerLabels } from './TimePicker.svelte';
	export type TimeRangePickerLabels = {
		/** Accessible name of the start time input. */
		startTime: string;
		/** Accessible name of the end time input. */
		endTime: string;
		/** Error when the end is before the start and overnight ranges are not allowed. */
		endBeforeStart: string;
		/** Hint when the range ends the next day. */
		endsNextDay: string;
		/** Texts of both time pickers. */
		time: Partial<TimePickerLabels>;
	};
	const DEFAULTS: TimeRangePickerLabels = { startTime: 'Start time', endTime: 'End time', endBeforeStart: 'End time must be after start time', endsNextDay: 'Ends the next day', time: {} };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import TimePicker from './TimePicker.svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		value = $bindable({}),
		label,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		allowOvernight = false,
		labels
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
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TimeRangePickerLabels>;
	} = $props();
	const L = useLabels('TimeRangePicker', DEFAULTS, () => labels);

	const id = $props.id();
	const overnight = $derived(!!value.start && !!value.end && value.end < value.start);
	const msg = $derived(error ?? (overnight && !allowOvernight ? L.endBeforeStart : undefined));
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="pair" role="group" aria-labelledby={label ? `${id}-label` : undefined}>
		<TimePicker ariaLabel={L.startTime} labels={L.time} {hour12} {step} {disabled} error={msg ? ' ' : undefined} bind:value={() => value.start, (v) => (value = { ...value, start: v })} />
		<Icon name="chevron-right" />
		<TimePicker ariaLabel={L.endTime} labels={L.time} {hour12} {step} {disabled} error={msg ? ' ' : undefined} bind:value={() => value.end, (v) => (value = { ...value, end: v })} />
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>
	{:else if overnight}<div class="tr-hint">{L.endsNextDay}</div>{/if}
</div>

<style>
	.pair { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: start; gap: 8px; }
	.pair :global(svg) { margin-top: 8px; color: var(--tr-on-surface-variant); }
</style>
