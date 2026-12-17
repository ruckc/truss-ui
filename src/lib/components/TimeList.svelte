<script module lang="ts">
	export type TimeListLabels = {
		/** Accessible name of the hours column, from the list's label. */
		hours: (label: string) => string;
		/** Accessible name of the minutes column, from the list's label. */
		minutes: (label: string) => string;
		/** Accessible name of the AM/PM column, from the list's label. */
		period: (label: string) => string;
		/** Text of the morning option. */
		am: string;
		/** Text of the afternoon option. */
		pm: string;
	};
	const DEFAULTS: TimeListLabels = { hours: (l) => `${l} hours`, minutes: (l) => `${l} minutes`, period: (l) => `${l} AM or PM`, am: 'AM', pm: 'PM' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { onMount, tick } from 'svelte';
	import { pad } from '../date.js';
	import { splitTime } from '../time.js';

	/** Inline hour / minute (/ AM-PM) columns. Used inside popovers by the time pickers. */
	let {
		value = $bindable(),
		hour12 = false,
		step = 5,
		label = 'Time',
		labels
	}: {
		/** 24h "HH:MM" */
		value?: string;
		hour12?: boolean;
		step?: number;
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TimeListLabels>;
	} = $props();
	const L = useLabels('TimeList', DEFAULTS, () => labels);

	let root: HTMLDivElement;
	const cur = $derived(splitTime(value));
	const hours = $derived(hour12 ? Array.from({ length: 12 }, (_, i) => i + 1) : Array.from({ length: 24 }, (_, i) => i));
	const minutes = $derived(Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step));
	const shownHour = $derived(hour12 ? cur.h % 12 || 12 : cur.h);
	const pm = $derived(cur.h >= 12);

	const set = (h24: number, m: number) => (value = `${pad(h24)}:${pad(m)}`);
	const pickHour = (h: number) => set(hour12 ? (h % 12) + (pm ? 12 : 0) : h, cur.m);
	const pickMinute = (m: number) => set(cur.h, m);
	const pickPeriod = (isPm: boolean) => set((cur.h % 12) + (isPm ? 12 : 0), cur.m);

	function colKey(e: KeyboardEvent) {
		const btns = [...(e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button')];
		const i = btns.indexOf(document.activeElement as HTMLElement);
		const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[Math.max(0, Math.min(btns.length - 1, to))].focus();
	}
	function reveal() {
		root?.querySelectorAll<HTMLElement>('.time-col').forEach((col) => {
			const sel = col.querySelector<HTMLElement>('[aria-selected="true"]');
			if (sel) col.scrollTop = sel.offsetTop - col.clientHeight / 2 + sel.offsetHeight / 2;
		});
	}
	onMount(() => { tick().then(reveal); });
</script>

<div class="time-cols" bind:this={root} role="group" aria-label={label}>
	<div class="time-col" role="listbox" aria-label={L.hours(label)} tabindex="-1" onkeydown={colKey}>
		{#each hours as h}
			<button type="button" role="option" aria-selected={!!value && h === shownHour} onclick={() => pickHour(h)}>{pad(h)}</button>
		{/each}
	</div>
	<div class="time-col" role="listbox" aria-label={L.minutes(label)} tabindex="-1" onkeydown={colKey}>
		{#each minutes as m}
			<button type="button" role="option" aria-selected={!!value && m === cur.m} onclick={() => pickMinute(m)}>{pad(m)}</button>
		{/each}
	</div>
	{#if hour12}
		<div class="time-col short" role="listbox" aria-label={L.period(label)} tabindex="-1" onkeydown={colKey}>
			<button type="button" role="option" aria-selected={!!value && !pm} onclick={() => pickPeriod(false)}>{L.am}</button>
			<button type="button" role="option" aria-selected={!!value && pm} onclick={() => pickPeriod(true)}>{L.pm}</button>
		</div>
	{/if}
</div>

<style>
	/* An option follows the density and, on a touch screen, the 44px targets (--tr-control-h-sm); 26px at the default density and never under 24px.
	   A column shows six options, or fewer on a low screen; reveal() centres on the measured sizes. */
	.time-cols { --_opt: max(24px, calc(var(--tr-control-h-sm) + 2px)); display: flex; gap: 4px; }
	.time-col { position: relative; display: flex; flex-direction: column; gap: 1px; flex: none; width: max(56px, calc(var(--_opt) + 12px)); height: max(168px, min(calc(6 * var(--_opt) + 12px), 50dvh)); overflow-y: auto; padding: 2px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); }
	/* AM/PM grows to fit a localized label (de 'nachm.', es 'p. m.'); the hour and minute columns stay fixed */
	.time-col.short { width: auto; min-width: max(48px, calc(var(--_opt) + 6px)); height: auto; align-self: flex-start; }
	.time-col button { flex: none; height: var(--_opt); padding-inline: 6px; white-space: nowrap; text-align: center; border: 0; border-radius: var(--tr-radius-sm); background: none; color: var(--tr-on-surface); font: inherit; font-variant-numeric: tabular-nums; cursor: pointer; }
	.time-col button:hover { background: var(--tr-surface-container-highest); }
	.time-col button[aria-selected='true'] { background: var(--tr-primary); color: var(--tr-on-primary); font-weight: 700; }
	.time-col button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
