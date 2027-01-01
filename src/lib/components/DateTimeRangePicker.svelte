<script module lang="ts">
	import type { CalendarLabels } from './Calendar.svelte';
	import type { TimeListLabels } from './TimeList.svelte';
	export type DateTimeRangePickerLabels = {
		/** Placeholder of the start input (24-hour). */
		startPlaceholder24: string;
		/** Placeholder of the start input (12-hour). */
		startPlaceholder12: string;
		/** Placeholder of the end input (24-hour). */
		endPlaceholder24: string;
		/** Placeholder of the end input (12-hour). */
		endPlaceholder12: string;
		/** Accessible name of the start input. */
		startDateTime: string;
		/** Accessible name of the end input. */
		endDateTime: string;
		/** Accessible name of the button that opens the popover, and of the popover. */
		chooseRange: string;
		/** Accessible name of the preset list. */
		presets: string;
		/** Preset: the last hour. */
		lastHour: string;
		/** Preset: the last 24 hours. */
		last24Hours: string;
		/** Preset: today. */
		today: string;
		/** Preset: yesterday. */
		yesterday: string;
		/** Preset: the last 7 days. */
		last7Days: string;
		/** Preset: the last 30 days. */
		last30Days: string;
		/** Heading and name of the start time list. */
		startTime: string;
		/** Heading and name of the end time list. */
		endTime: string;
		/** Summary when the staged end is not after the start. */
		endAfterStart: string;
		/** Summary when nothing is staged yet. */
		pickRange: string;
		/** Text of the cancel button. */
		cancel: string;
		/** Text of the apply button. */
		apply: string;
		/** Error for a typed range that is not valid. */
		invalid: string;
		/** Texts of the calendar in the popover. */
		calendar: Partial<CalendarLabels>;
		/** Texts of both time lists in the popover. */
		list: Partial<TimeListLabels>;
	};
	const DEFAULTS: DateTimeRangePickerLabels = {
		startPlaceholder24: 'Start  YYYY-MM-DD HH:MM',
		startPlaceholder12: 'Start  YYYY-MM-DD h:mm AM',
		endPlaceholder24: 'End  YYYY-MM-DD HH:MM',
		endPlaceholder12: 'End  YYYY-MM-DD h:mm AM',
		startDateTime: 'Start date and time',
		endDateTime: 'End date and time',
		chooseRange: 'Choose date and time range',
		presets: 'Presets',
		lastHour: 'Last hour',
		last24Hours: 'Last 24 hours',
		today: 'Today',
		yesterday: 'Yesterday',
		last7Days: 'Last 7 days',
		last30Days: 'Last 30 days',
		startTime: 'Start time',
		endTime: 'End time',
		endAfterStart: 'End must be after start',
		pickRange: 'Pick a start and end date',
		cancel: 'Cancel',
		apply: 'Apply',
		invalid: 'Enter a valid range (end after start), e.g. 2026-03-01 09:00',
		calendar: {},
		list: {}
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Calendar from './Calendar.svelte';
	import Popover from './Popover.svelte';
	import TimeList from './TimeList.svelte';
	import Icon from '../icons/Icon.svelte';
	import { addDays, joinDateTime, pad, parseDateInput, splitDateTime, toISO } from '../date.js';
	import { formatTime, parseTime } from '../time.js';
	import type { DateRange } from '../types.js';
	import { announce } from '../dnd.js';
	import { onFormReset } from '../field.js';

	let {
		value = $bindable({}),
		label,
		min,
		max,
		presets = true,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		weekStart = 0,
		locale = 'en-US',
		labels
	}: {
		/** Local date-times "YYYY-MM-DDTHH:MM". */
		value?: { start?: string; end?: string };
		label?: string;
		/** Date bounds "YYYY-MM-DD". */
		min?: string;
		max?: string;
		/** Quick ranges (last hour, today, last 7 days…) in the popover. */
		presets?: boolean;
		hour12?: boolean;
		step?: number;
		disabled?: boolean;
		error?: string;
		weekStart?: number;
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DateTimeRangePickerLabels>;
	} = $props();
	const L = useLabels('DateTimeRangePicker', DEFAULTS, () => labels);

	const id = $props.id();
	let open = $state(false);
	let a = $state('');
	let b = $state('');
	let bad = $state(false);
	let startInput: HTMLInputElement;
	let endInput: HTMLInputElement;

	// staged edits inside the popover; committed with Apply
	let ds = $state<string>(), de = $state<string>(), ts = $state<string>(), te = $state<string>();

	const fmt = (v?: string) => {
		if (!v) return '';
		const { date, time } = splitDateTime(v);
		return time ? `${date} ${formatTime(time, hour12)}` : v.slice(0, 10);
	};
	$effect(() => { a = fmt(value.start); b = fmt(value.end); bad = false; });
	// #452: a form cannot be submitted while the typed text was not understood (the browser shows the message); the last valid range is kept
	$effect(() => { for (const el of [startInput, endInput]) el.setCustomValidity(bad ? L.invalid : ''); });
	// a form reset empties the texts (Svelte puts the inputs' defaults back) but not `bad`: clear it and show the range again
	$effect(() => onFormReset(() => startInput, () => { bad = false; a = fmt(value.start); b = fmt(value.end); }));

	/** "2026-03-01 14:30", "2026-03-01T14:30", "2026-03-01 2:30 pm", or a bare date. */
	function parseDT(text: string, fallbackTime: string): string | null {
		const t = text.trim();
		const m = /^(\S+?)(?:[ T]+(.+))?$/.exec(t);
		if (!m) return null;
		const d = parseDateInput(m[1]);
		const tm = m[2] ? parseTime(m[2]) : fallbackTime;
		return d && tm ? joinDateTime(d, tm) : null;
	}
	const outOfBounds = (v: string) => (!!min && v.slice(0, 10) < min) || (!!max && v.slice(0, 10) > max);

	/**
	 * Commits the typed range. `checkOrder` is false while focus moves between the two fields (#452): an end before the start may be
	 * half-way through an edit (a later start typed first), so it is only reported once focus leaves the group, or on Enter.
	 */
	function commitText(checkOrder = true) {
		const s = a.trim() ? parseDT(a, '00:00') : undefined;
		const e = b.trim() ? parseDT(b, '23:59') : undefined;
		const unreadable = (a.trim() && !s) || (b.trim() && !e) || [s, e].some((x) => x && outOfBounds(x));
		const misordered = !!s && !!e && e <= s;
		if (!unreadable && misordered && !checkOrder) { bad = false; return; }
		const invalid = unreadable || misordered;
		bad = !!invalid;
		if (invalid) announce(L.invalid); // each failed commit is announced (#452)
		else value = { start: s ?? undefined, end: e ?? undefined };
	}

	function openPopover() {
		({ date: ds, time: ts } = splitDateTime(value.start));
		({ date: de, time: te } = splitDateTime(value.end));
		open = true;
	}
	const toggle = () => (open ? (open = false) : openPopover());

	const draftStart = $derived(ds && ts ? joinDateTime(ds, ts) : undefined);
	const draftEnd = $derived(de && te ? joinDateTime(de, te) : undefined);
	const draftBad = $derived(!!draftStart && !!draftEnd && draftEnd <= draftStart);
	const canApply = $derived(!!draftStart && !!draftEnd && !draftBad);

	function onRange(r: DateRange) {
		ds = r.start; de = r.end;
		if (r.start && !ts) ts = '00:00';
		if (r.end && !te) te = '23:59';
	}
	function apply() {
		if (!canApply) return;
		value = { start: draftStart, end: draftEnd };
		open = false;
		startInput?.focus();
	}

	const now = () => new Date();
	const dt = (d: Date) => `${toISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
	const list = $derived([
		{ label: L.lastHour, r: () => { const n = now(); return { start: dt(new Date(n.getTime() - 3600e3)), end: dt(n) }; } },
		{ label: L.last24Hours, r: () => { const n = now(); return { start: dt(new Date(n.getTime() - 86400e3)), end: dt(n) }; } },
		{ label: L.today, r: () => ({ start: `${toISO(now())}T00:00`, end: `${toISO(now())}T23:59` }) },
		{ label: L.yesterday, r: () => { const y = toISO(addDays(now(), -1)); return { start: `${y}T00:00`, end: `${y}T23:59` }; } },
		{ label: L.last7Days, r: () => ({ start: `${toISO(addDays(now(), -6))}T00:00`, end: `${toISO(now())}T23:59` }) },
		{ label: L.last30Days, r: () => ({ start: `${toISO(addDays(now(), -29))}T00:00`, end: `${toISO(now())}T23:59` }) }
	]);
	const msg = $derived(error?.trim() || (bad ? L.invalid : undefined));
	const invalid = $derived(!!error || bad);
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled} role="group" aria-labelledby={label ? `${id}-label` : undefined}
			onfocusout={(e) => { const leaving = !e.currentTarget.contains(e.relatedTarget as Node | null); if (leaving || e.target instanceof HTMLInputElement) commitText(leaving); }}>
			<input class="tr-bare" bind:this={startInput} bind:value={a} placeholder={hour12 ? L.startPlaceholder12 : L.startPlaceholder24} aria-label={L.startDateTime} {disabled} autocomplete="off" aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined}
				onkeydown={(e) => e.key === 'Enter' && commitText()} />
			<Icon name="chevron-right" />
			<input class="tr-bare" bind:this={endInput} bind:value={b} placeholder={hour12 ? L.endPlaceholder12 : L.endPlaceholder24} aria-label={L.endDateTime} {disabled} autocomplete="off" aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined}
				onkeydown={(e) => e.key === 'Enter' && commitText()} />
			<Button variant="minimal" intent="neutral" size="sm" icon="calendar" aria-label={L.chooseRange} aria-haspopup="dialog" aria-expanded={open} {disabled} onclick={toggle} />
		</div>
		<Popover bind:open fitContent onclose={(r) => r && startInput.focus()}>
			<div class="panel" role="dialog" aria-label={L.chooseRange}>
				<div class="main">
					{#if presets}
						<ul class="presets" aria-label={L.presets}>
							{#each list as p}
								<li><button type="button" onclick={() => { value = p.r(); open = false; }}>{p.label}</button></li>
							{/each}
						</ul>
					{/if}
					<Calendar mode="range" range={{ start: ds, end: de }} onrange={onRange} {min} {max} {weekStart} {locale} labels={L.calendar} />
					<div class="times">
						<div class="tcol"><div class="th">{L.startTime}</div><TimeList bind:value={ts} {hour12} {step} label={L.startTime} labels={L.list} /></div>
						<div class="tcol"><div class="th">{L.endTime}</div><TimeList bind:value={te} {hour12} {step} label={L.endTime} labels={L.list} /></div>
					</div>
				</div>
				<div class="foot">
					<span class="sum" data-bad={draftBad}>
						{#if draftBad}{L.endAfterStart}{:else if draftStart || draftEnd}{fmt(draftStart) || '…'} → {fmt(draftEnd) || '…'}{:else}{L.pickRange}{/if}
					</span>
					<Button variant="minimal" intent="neutral" size="sm" onclick={() => (open = false)}>{L.cancel}</Button>
					<Button size="sm" disabled={!canApply} onclick={apply}>{L.apply}</Button>
				</div>
			</div>
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" id="{id}-msg" data-error="true">{msg}</div>{/if}
</div>

<style>
	/* never taller than the screen (stacked on a phone, with touch targets): the pickers scroll, Cancel and Apply stay in view */
	.panel { display: flex; flex-direction: column; max-height: calc(100dvh - 10px); }
	/* wraps rather than clip when the row (about 740px with presets) is wider than the room the popup has */
	.main { display: flex; flex-wrap: wrap; min-height: 0; overflow-y: auto; }
	.presets { list-style: none; margin: 0; padding: 8px 4px 8px 8px; border-right: 1px solid var(--tr-outline-variant); }
	.presets button { display: block; width: 100%; height: var(--tr-control-h); padding: 0 10px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; white-space: nowrap; cursor: pointer; }
	.presets button:hover { background: var(--tr-surface-container-highest); }
	.presets button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.times { display: flex; gap: 10px; padding: 8px 10px 8px 4px; border-left: 1px solid var(--tr-outline-variant); }
	/* Narrow screens (the full row needs about 740px): the presets become a wrapping row above the calendar and the time
	   lists a row below it, in the same order as the tab order. */
	@media (max-width: 768px) {
		.presets { display: flex; flex-wrap: wrap; flex-basis: 100%; gap: 2px; padding: 6px 8px; border-right: 0; border-bottom: 1px solid var(--tr-outline-variant); }
		.presets button { width: auto; height: max(28px, var(--tr-control-h-sm)); }
		.times { flex-basis: 100%; flex-wrap: wrap; padding: 8px 10px; border-left: 0; border-top: 1px solid var(--tr-outline-variant); }
	}
	.th { margin-bottom: 4px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.foot { flex: none; display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--tr-outline-variant); }
	.sum { flex: 1; font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
	.sum[data-bad='true'] { color: var(--tr-danger); font-family: var(--tr-font-sans); font-weight: 600; }
</style>
