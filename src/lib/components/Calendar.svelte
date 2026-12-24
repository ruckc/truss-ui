<script module lang="ts">
	export type CalendarLabels = {
		/** Accessible name of the previous-year button. */
		previousYear: string;
		/** Accessible name of the previous-month button. */
		previousMonth: string;
		/** Accessible name of the next-month button. */
		nextMonth: string;
		/** Accessible name of the next-year button. */
		nextYear: string;
		/** Text of the button that jumps to today. */
		today: string;
	};
	const DEFAULTS: CalendarLabels = { previousYear: 'Previous year', previousMonth: 'Previous month', nextMonth: 'Next month', nextYear: 'Next year', today: 'Today' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { tick } from 'svelte';
	import Button from './Button.svelte';
	import { addDays, addMonths, monthGrid, parseISO, startOfMonth, toISO, today } from '../date.js';
	import type { DateRange } from '../types.js';

	let {
		mode = 'single',
		value = $bindable(),
		range = $bindable({}),
		min,
		max,
		weekStart = 0,
		locale = 'en-US',
		disabledDate,
		onpick,
		onrange,
		labels
	}: {
		mode?: 'single' | 'range';
		value?: string;
		range?: DateRange;
		min?: string;
		max?: string;
		/** 0 = Sunday … 6 = Saturday */
		weekStart?: number;
		locale?: string;
		disabledDate?: (iso: string) => boolean;
		/** Fires when a selection is complete (single pick, or range end chosen). */
		onpick?: () => void;
		/** Called with every range change (including the in-progress first click), for controlled use. */
		onrange?: (r: DateRange) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<CalendarLabels>;
	} = $props();
	const L = useLabels('Calendar', DEFAULTS, () => labels);

	const seed = () => parseISO((mode === 'range' ? range.start : value) ?? '') ?? new Date();
	let view = $state(startOfMonth(seed()));
	let focused = $state(toISO(seed()));
	let pending = $state<string>();
	let hover = $state<string>();
	let grid: HTMLDivElement;

	// Follow external changes (typed input, presets)
	$effect(() => {
		const d = parseISO((mode === 'range' ? range.start : value) ?? '');
		if (d) { view = startOfMonth(d); focused = toISO(d); }
	});

	const weeks = $derived(monthGrid(view.getFullYear(), view.getMonth(), weekStart));
	const monthLabel = $derived(new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(view));
	const dayLabel = $derived(new Intl.DateTimeFormat(locale, { dateStyle: 'full' }));
	const weekdays = $derived(
		Array.from({ length: 7 }, (_, i) =>
			new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2023, 0, 1 + ((weekStart + i) % 7)))
		)
	);
	const now = today();

	const bounds = $derived.by(() => {
		if (mode !== 'range') return { lo: undefined, hi: undefined };
		if (pending) {
			const o = hover ?? pending;
			return o < pending ? { lo: o, hi: pending } : { lo: pending, hi: o };
		}
		return { lo: range.start, hi: range.end };
	});
	const isOff = (iso: string) => (!!min && iso < min) || (!!max && iso > max) || !!disabledDate?.(iso);

	function pick(iso: string) {
		if (isOff(iso)) return;
		focused = iso;
		if (mode === 'single') { value = iso; onpick?.(); return; }
		if (!pending) { pending = iso; range = { start: iso }; onrange?.(range); return; }
		const [s, e] = iso < pending ? [iso, pending] : [pending, iso];
		range = { start: s, end: e };
		onrange?.(range);
		pending = hover = undefined;
		onpick?.();
	}

	function jump(next: string, focus = false) {
		focused = next;
		view = startOfMonth(parseISO(next)!);
		if (focus) tick().then(() => grid.querySelector<HTMLElement>(`[data-iso="${next}"]`)?.focus());
	}
	const shift = (months: number) => jump(toISO(addMonths(parseISO(focused)!, months)));

	function onKey(e: KeyboardEvent) {
		const d = parseISO(focused)!;
		const weekOffset = (d.getDay() - weekStart + 7) % 7;
		const moves: Record<string, Date> = {
			ArrowLeft: addDays(d, -1), ArrowRight: addDays(d, 1), ArrowUp: addDays(d, -7), ArrowDown: addDays(d, 7),
			Home: addDays(d, -weekOffset), End: addDays(d, 6 - weekOffset),
			PageUp: addMonths(d, e.shiftKey ? -12 : -1), PageDown: addMonths(d, e.shiftKey ? 12 : 1)
		};
		if (!(e.key in moves)) return;
		e.preventDefault();
		jump(toISO(moves[e.key]), true);
	}
</script>

<div class="cal">
	<div class="head">
		<Button variant="minimal" intent="neutral" size="sm" icon="chevrons-left" aria-label={L.previousYear} onclick={() => shift(-12)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="chevron-left" aria-label={L.previousMonth} onclick={() => shift(-1)} />
		<div class="title" aria-live="polite">{monthLabel}</div>
		<Button variant="minimal" intent="neutral" size="sm" icon="chevron-right" aria-label={L.nextMonth} onclick={() => shift(1)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="chevrons-right" aria-label={L.nextYear} onclick={() => shift(12)} />
	</div>

	<div class="grid" role="grid" aria-label={monthLabel} bind:this={grid} onkeydown={onKey} tabindex="-1">
		<div class="row" role="row">
			{#each weekdays as w}<div class="dow" role="columnheader">{w}</div>{/each}
		</div>
		{#each weeks as week}
			<div class="row" role="row">
				{#each week as iso (iso)}
					{const inRange = $derived(!!bounds.lo && !!bounds.hi && iso >= bounds.lo && iso <= bounds.hi)}
					{const edge = $derived(iso === bounds.lo || iso === bounds.hi)}
					{const sel = $derived(mode === 'single' ? iso === value : edge)}
					<div role="gridcell" aria-selected={sel}>
						<button
							type="button"
							class="day"
							data-iso={iso}
							data-outside={iso.slice(0, 7) !== toISO(view).slice(0, 7)}
							data-today={iso === now}
							data-selected={sel}
							data-range={inRange && !edge}
							tabindex={iso === focused ? 0 : -1}
							disabled={isOff(iso)}
							aria-label={dayLabel.format(parseISO(iso)!)}
							aria-current={iso === now ? 'date' : undefined}
							onclick={() => pick(iso)}
							onpointerenter={() => pending && (hover = iso)}
						>{+iso.slice(8)}</button>
					</div>
				{/each}
			</div>
		{/each}
	</div>

	<div class="foot">
		<Button variant="minimal" size="sm" onclick={() => jump(now, true)}>{L.today}</Button>
	</div>
</div>

<style>
	.cal { width: 252px; padding: 8px; }
	/* the nav buttons sit at least 24px apart centre to centre (WCAG 2.5.8 spacing): 2px apart, 4px once compact makes them 20px (#292) */
	.head { display: flex; align-items: center; gap: max(2px, calc(24px - var(--tr-control-h-sm))); margin-bottom: 6px; }
	.title { flex: 1; text-align: center; font-weight: 600; }
	.grid { outline: none; }
	.row { display: grid; grid-template-columns: repeat(7, 1fr); }
	.dow { height: var(--tr-control-h-sm); display: grid; place-items: center; font-size: var(--tr-text-xs); font-weight: 700; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	[role='gridcell'] { display: contents; }
	.day {
		height: var(--tr-control-h); border: 0; background: none; color: var(--tr-on-surface); font: inherit; font-variant-numeric: tabular-nums;
		border-radius: var(--tr-radius-sm); cursor: pointer; position: relative;
	}
	.day:hover:not(:disabled) { background: var(--tr-surface-container-highest); }
	.day[data-outside='true'] { color: var(--tr-placeholder); }
	.day[data-today='true'] { box-shadow: inset 0 0 0 1px var(--tr-outline); }
	.day[data-range='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); border-radius: 0; }
	.day[data-selected='true'] { background: var(--tr-primary); color: var(--tr-on-primary); font-weight: 700; }
	.day:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); z-index: 1; }
	.day:disabled { opacity: 0.35; cursor: not-allowed; }
	.foot { display: flex; justify-content: flex-end; margin-top: 4px; border-top: 1px solid var(--tr-outline-variant); padding-top: 6px; }
</style>
