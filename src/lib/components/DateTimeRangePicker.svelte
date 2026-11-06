<script lang="ts">
	import Button from './Button.svelte';
	import Calendar from './Calendar.svelte';
	import Popover from './Popover.svelte';
	import TimeList from './TimeList.svelte';
	import Icon from '../icons/Icon.svelte';
	import { addDays, joinDateTime, pad, parseDateInput, splitDateTime, toISO } from '../date.js';
	import { formatTime, parseTime } from '../time.js';
	import type { DateRange } from '../types.js';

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
		locale = 'en-US'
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
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let a = $state('');
	let b = $state('');
	let bad = $state(false);
	let startInput: HTMLInputElement;

	// staged edits inside the popover; committed with Apply
	let ds = $state<string>(), de = $state<string>(), ts = $state<string>(), te = $state<string>();

	const fmt = (v?: string) => {
		if (!v) return '';
		const { date, time } = splitDateTime(v);
		return time ? `${date} ${formatTime(time, hour12)}` : (date ?? '');
	};
	$effect(() => { a = fmt(value.start); b = fmt(value.end); bad = false; });

	/** "2026-03-01 14:30", "2026-03-01T14:30", "2026-03-01 2:30 pm", or a bare date. */
	function parseDT(text: string, fallbackTime: string): string | null {
		const t = text.trim();
		if (!t) return null;
		const m = /^(\S+?)(?:[ T]+(.+))?$/.exec(t);
		if (!m) return null;
		const d = parseDateInput(m[1]);
		const tm = m[2] ? parseTime(m[2]) : fallbackTime;
		return d && tm ? joinDateTime(d, tm) : null;
	}
	const outOfBounds = (v: string) => (!!min && v.slice(0, 10) < min) || (!!max && v.slice(0, 10) > max);

	function commitText() {
		const s = a.trim() ? parseDT(a, '00:00') : undefined;
		const e = b.trim() ? parseDT(b, '23:59') : undefined;
		const invalid = (a.trim() && !s) || (b.trim() && !e) || (s && e && e <= s) || [s, e].some((x) => x && outOfBounds(x));
		bad = !!invalid;
		if (!invalid) value = { start: s ?? undefined, end: e ?? undefined };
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
	const list = [
		{ label: 'Last hour', r: () => { const n = now(); return { start: dt(new Date(n.getTime() - 3600e3)), end: dt(n) }; } },
		{ label: 'Last 24 hours', r: () => { const n = now(); return { start: dt(new Date(n.getTime() - 86400e3)), end: dt(n) }; } },
		{ label: 'Today', r: () => ({ start: `${toISO(now())}T00:00`, end: `${toISO(now())}T23:59` }) },
		{ label: 'Yesterday', r: () => { const y = toISO(addDays(now(), -1)); return { start: `${y}T00:00`, end: `${y}T23:59` }; } },
		{ label: 'Last 7 days', r: () => ({ start: `${toISO(addDays(now(), -6))}T00:00`, end: `${toISO(now())}T23:59` }) },
		{ label: 'Last 30 days', r: () => ({ start: `${toISO(addDays(now(), -29))}T00:00`, end: `${toISO(now())}T23:59` }) }
	];
	const msg = $derived(error?.trim() || (bad ? 'Enter a valid range (end after start), e.g. 2026-03-01 09:00' : undefined));
	const invalid = $derived(!!error || bad);
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled} role="group" aria-labelledby={label ? `${id}-label` : undefined}>
			<input class="tr-bare" bind:this={startInput} bind:value={a} placeholder={hour12 ? 'Start  YYYY-MM-DD h:mm AM' : 'Start  YYYY-MM-DD HH:MM'} aria-label="Start date and time" {disabled} autocomplete="off" aria-invalid={invalid || undefined}
				onblur={commitText} onkeydown={(e) => e.key === 'Enter' && commitText()} />
			<Icon name="chevron-right" />
			<input class="tr-bare" bind:value={b} placeholder={hour12 ? 'End  YYYY-MM-DD h:mm AM' : 'End  YYYY-MM-DD HH:MM'} aria-label="End date and time" {disabled} autocomplete="off" aria-invalid={invalid || undefined}
				onblur={commitText} onkeydown={(e) => e.key === 'Enter' && commitText()} />
			<Button variant="minimal" intent="neutral" size="sm" icon="calendar" aria-label="Choose date and time range" aria-haspopup="dialog" aria-expanded={open} {disabled} onclick={toggle} />
		</div>
		<Popover bind:open onclose={(r) => r && startInput.focus()}>
			<div class="panel" role="dialog" aria-label="Choose date and time range">
				<div class="main">
					{#if presets}
						<ul class="presets" aria-label="Presets">
							{#each list as p}
								<li><button type="button" onclick={() => { value = p.r(); open = false; }}>{p.label}</button></li>
							{/each}
						</ul>
					{/if}
					<Calendar mode="range" range={{ start: ds, end: de }} onrange={onRange} {min} {max} {weekStart} {locale} />
					<div class="times">
						<div class="tcol"><div class="th">Start time</div><TimeList bind:value={ts} {hour12} {step} label="Start time" /></div>
						<div class="tcol"><div class="th">End time</div><TimeList bind:value={te} {hour12} {step} label="End time" /></div>
					</div>
				</div>
				<div class="foot">
					<span class="sum" data-bad={draftBad}>
						{#if draftBad}End must be after start{:else if draftStart || draftEnd}{fmt(draftStart) || '…'} → {fmt(draftEnd) || '…'}{:else}Pick a start and end date{/if}
					</span>
					<Button variant="minimal" intent="neutral" size="sm" onclick={() => (open = false)}>Cancel</Button>
					<Button size="sm" disabled={!canApply} onclick={apply}>Apply</Button>
				</div>
			</div>
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>{/if}
</div>

<style>
	.panel { display: flex; flex-direction: column; }
	.main { display: flex; }
	.presets { list-style: none; margin: 0; padding: 8px 4px 8px 8px; border-right: 1px solid var(--tr-outline-variant); }
	.presets button { display: block; width: 100%; height: var(--tr-control-h); padding: 0 10px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; text-align: left; white-space: nowrap; cursor: pointer; }
	.presets button:hover { background: var(--tr-surface-container-highest); }
	.presets button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.times { display: flex; gap: 10px; padding: 8px 10px 8px 4px; border-left: 1px solid var(--tr-outline-variant); }
	.th { margin-bottom: 4px; font-size: var(--tr-text-xs); font-weight: 700; letter-spacing: 0.05em; text-transform: uppercase; color: var(--tr-on-surface-variant); }
	.foot { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-top: 1px solid var(--tr-outline-variant); }
	.sum { flex: 1; font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
	.sum[data-bad='true'] { color: var(--tr-danger); font-family: var(--tr-font-sans); font-weight: 600; }
</style>
