<script module lang="ts">
	import type { CalendarLabels } from './Calendar.svelte';
	export type DateRangePickerLabels = {
		/** Placeholder of the start input. */
		start: string;
		/** Placeholder of the end input. */
		end: string;
		/** Accessible name of the start input. */
		startDate: string;
		/** Accessible name of the end input. */
		endDate: string;
		/** Accessible name of the button that opens the calendar. */
		chooseRange: string;
		/** Accessible name of the preset list. */
		presets: string;
		/** Preset: today. */
		today: string;
		/** Preset: the last 7 days. */
		last7Days: string;
		/** Preset: the last 30 days. */
		last30Days: string;
		/** Preset: the current month. */
		thisMonth: string;
		/** Preset: the previous month. */
		lastMonth: string;
		/** Error for a typed range that is not valid. */
		invalid: string;
		/** Texts of the calendar in the popover. */
		calendar: Partial<CalendarLabels>;
	};
	const DEFAULTS: DateRangePickerLabels = {
		start: 'Start',
		end: 'End',
		startDate: 'Start date',
		endDate: 'End date',
		chooseRange: 'Choose date range',
		presets: 'Presets',
		today: 'Today',
		last7Days: 'Last 7 days',
		last30Days: 'Last 30 days',
		thisMonth: 'This month',
		lastMonth: 'Last month',
		invalid: 'Enter a valid range (start ≤ end) as YYYY-MM-DD',
		calendar: {}
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Calendar from './Calendar.svelte';
	import Popover from './Popover.svelte';
	import Icon from '../icons/Icon.svelte';
	import { addDays, parseDateInput, parseISO, toISO } from '../date.js';
	import type { DateRange } from '../types.js';

	let {
		value = $bindable({}),
		label,
		min,
		max,
		presets = true,
		disabled = false,
		error,
		weekStart = 0,
		locale = 'en-US',
		labels
	}: {
		value?: DateRange;
		label?: string;
		min?: string;
		max?: string;
		presets?: boolean;
		disabled?: boolean;
		error?: string;
		weekStart?: number;
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DateRangePickerLabels>;
	} = $props();
	const L = useLabels('DateRangePicker', DEFAULTS, () => labels);

	const id = $props.id();
	let open = $state(false);
	let a = $state('');
	let b = $state('');
	let bad = $state(false);
	let startInput: HTMLInputElement;

	$effect(() => { a = value.start ?? ''; b = value.end ?? ''; bad = false; });

	function commit() {
		const s = a.trim() ? parseDateInput(a) : undefined;
		const e = b.trim() ? parseDateInput(b) : undefined;
		const invalid = (a.trim() && !s) || (b.trim() && !e) || (s && e && s > e) || [s, e].some((x) => x && ((min && x < min) || (max && x > max)));
		bad = !!invalid;
		if (!invalid) value = { start: s ?? undefined, end: e ?? undefined };
	}

	const now = new Date();
	const iso = (d: Date) => toISO(d);
	const list = $derived([
		{ label: L.today, r: () => ({ start: iso(now), end: iso(now) }) },
		{ label: L.last7Days, r: () => ({ start: iso(addDays(now, -6)), end: iso(now) }) },
		{ label: L.last30Days, r: () => ({ start: iso(addDays(now, -29)), end: iso(now) }) },
		{ label: L.thisMonth, r: () => ({ start: iso(new Date(now.getFullYear(), now.getMonth(), 1)), end: iso(new Date(now.getFullYear(), now.getMonth() + 1, 0)) }) },
		{ label: L.lastMonth, r: () => ({ start: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), end: iso(new Date(now.getFullYear(), now.getMonth(), 0)) }) }
	]);
	const msg = $derived(error ?? (bad ? L.invalid : undefined));
	void parseISO;
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={!!msg} data-disabled={disabled} role="group" aria-labelledby={label ? `${id}-label` : undefined}>
			<input class="tr-bare" bind:this={startInput} bind:value={a} placeholder={L.start} aria-label={L.startDate} {disabled} autocomplete="off" onblur={commit} onkeydown={(e) => e.key === 'Enter' && commit()} />
			<Icon name="chevron-right" />
			<input class="tr-bare" bind:value={b} placeholder={L.end} aria-label={L.endDate} {disabled} autocomplete="off" onblur={commit} onkeydown={(e) => e.key === 'Enter' && commit()} />
			<Button variant="minimal" intent="neutral" size="sm" icon="calendar" aria-label={L.chooseRange} {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && startInput.focus()}>
			<div class="panel">
				{#if presets}
					<ul class="presets" aria-label={L.presets}>
						{#each list as p}
							<li><button type="button" onclick={() => { value = p.r(); open = false; }}>{p.label}</button></li>
						{/each}
					</ul>
				{/if}
				<Calendar mode="range" bind:range={value} {min} {max} {weekStart} {locale} labels={L.calendar} onpick={() => (open = false)} />
			</div>
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>{/if}
</div>

<style>
	.panel { display: flex; }
	.presets { list-style: none; margin: 0; padding: 8px 4px 8px 8px; border-right: 1px solid var(--tr-outline-variant); }
	.presets button { display: block; width: 100%; height: var(--tr-control-h); padding: 0 10px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; white-space: nowrap; cursor: pointer; }
	.presets button:hover { background: var(--tr-surface-container-highest); }
	.presets button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
