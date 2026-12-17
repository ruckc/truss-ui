<script module lang="ts">
	export type SliderLabels = {
		/** Accessible name of the on/off switch of a `nullable` slider, from the slider's label. */
		enable: (label: string) => string;
		/** The label used in `enable` when the slider has none. */
		valueName: string;
		/** Name of a range slider's thumbs when it has no label. */
		rangeName: string;
		/** Accessible name of the lower thumb of a range slider, from the slider's name. */
		minimum: (name: string) => string;
		/** Accessible name of the upper thumb of a range slider, from the slider's name. */
		maximum: (name: string) => string;
		/** Accessible name of the number box when the slider has no label. */
		value: string;
		/** Text shown while a `nullable` slider is off (when no `offLabel` is given). */
		off: string;
	};
	const DEFAULTS: SliderLabels = { enable: (l) => `Enable ${l}`, valueName: 'value', rangeName: 'Range', minimum: (n) => `${n} minimum`, maximum: (n) => `${n} maximum`, value: 'Value', off: 'Off' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import NumberInput from './NumberInput.svelte';
	import { decimalsOf } from '../decimals.js';
	import { startDrag } from '../drag.js';
	import Switch from './Switch.svelte';

	let {
		value = $bindable(0),
		min = 0,
		max = 100,
		step = 1,
		label,
		ariaLabel,
		format = (n: number) => String(n),
		marks = false,
		numberInput = false,
		inputMin,
		inputMax,
		nullable = false,
		offLabel,
		defaultValue,
		disabled = false,
		labels
	}: {
		/** A number for a single thumb, or [low, high] for a range. */
		value?: number | [number, number] | null;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		ariaLabel?: string;
		format?: (n: number) => string;
		/** Show a tick per step (when there are ≤ 50). */
		marks?: boolean;
		/**
		 * Show a number box synced with the slider, inside the same labelled control (the box takes its accessible name from `label` / `ariaLabel`).
		 * Single-value sliders only: a range slider ignores it (use two NumberInputs for exact range entry).
		 */
		numberInput?: boolean;
		/** Lowest number the box accepts. Defaults to `min`; set it lower to let the box go past the track. */
		inputMin?: number;
		/** Highest number the box accepts. Defaults to `max`. The thumb stays on the track while the bound value keeps the typed number. */
		inputMax?: number;
		/**
		 * Let the value be `null` ("off"). A built-in switch named "Enable <label>" is added to the same labelled control; while off, the thumb
		 * rests at the start of the track, the value reads `offLabel` and the slider and number box are inert. Single-value sliders only:
		 * a range slider ignores it.
		 */
		nullable?: boolean;
		/** Text shown instead of the value while a `nullable` slider is off. Defaults to "Off". */
		offLabel?: string;
		/** What switching a `nullable` slider on restores when there is no earlier value to return to. Falls back to `min`. */
		defaultValue?: number;
		disabled?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SliderLabels>;
	} = $props();
	const L = useLabels('Slider', DEFAULTS, () => labels);
	const off0 = $derived(offLabel ?? L.off);

	const id = $props.id();
	const isRange = $derived(Array.isArray(value));
	const clampTrack = (n: number) => Math.min(max, Math.max(min, n));
	/** What the thumbs show: always on the track, even when the bound value (typed into the box) is outside it. */
	const vals = $derived<number[]>((Array.isArray(value) ? value : [value ?? min]).map(clampTrack));
	const hasSwitch = $derived(nullable && !isRange);
	const off = $derived(hasSwitch && value == null);
	const inert = $derived(disabled || off);
	let last: number | null = null;
	$effect(() => { if (typeof value === 'number') last = value; });
	const toggle = (on: boolean) => (value = on ? clampTrack(last ?? defaultValue ?? min) : null);
	const showBox = $derived(numberInput && !isRange);
	let track: HTMLDivElement;
	let thumbs = $state<HTMLElement[]>([]);
	let active = $state<number | null>(null);
	let dragging = $state(false);

	const pct = (v: number) => ((v - min) / (max - min || 1)) * 100;
	// a CSS length built in script so the template binds a plain string (an interpolated attribute adds hidden `?? ''` branches)
	const percent = (n: number) => `${n}%`;
	const decimals = $derived(decimalsOf(step));
	const snap = (v: number) => Number(Math.min(max, Math.max(min, Math.round((v - min) / step) * step + min)).toFixed(decimals));
	const ticks = $derived(marks && (max - min) / step <= 50 ? Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => min + i * step) : []);

	function setThumb(i: number, raw: number) {
		if (off) return;
		const v = snap(raw);
		if (Array.isArray(value)) {
			const [a, b] = value;
			value = i === 0 ? [Math.min(v, b), b] : [a, Math.max(v, a)];
		} else value = v;
	}
	const fromX = (x: number) => {
		const r = track.getBoundingClientRect();
		return min + Math.min(1, Math.max(0, (x - r.left) / r.width)) * (max - min);
	};
	function down(e: PointerEvent) {
		if (inert || e.button !== 0) return;
		const v = fromX(e.clientX);
		let i = 0;
		if (vals.length > 1) i = vals[0] === vals[1] ? (v < vals[0] ? 0 : 1) : Math.abs(v - vals[0]) <= Math.abs(v - vals[1]) ? 0 : 1;
		active = i; dragging = true;
		setThumb(i, v);
		stop?.();
		stop = startDrag(e, { move: (ev) => setThumb(i, fromX(ev.clientX)), end: () => ((stop = undefined), (dragging = false)), cursor: 'grabbing' });
		thumbs[i]?.focus();
	}
	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());

	function key(e: KeyboardEvent, i: number) {
		const big = Math.max(step, (max - min) / 10);
		const d: Record<string, number> = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
		if (e.key in d) setThumb(i, vals[i] + d[e.key]);
		else if (e.key === 'Home') setThumb(i, min);
		else if (e.key === 'End') setThumb(i, max);
		else return;
		e.preventDefault();
	}
	const from = $derived(vals.length > 1 ? pct(vals[0]) : 0);
	const to = $derived(pct(vals.at(-1)!));
</script>

<div class="sl" data-disabled={disabled} data-off={off} data-box={showBox} role={hasSwitch ? 'group' : undefined} aria-labelledby={hasSwitch && label ? `${id}-label` : undefined} aria-label={hasSwitch && !label ? ariaLabel : undefined}>
	{#if label || hasSwitch}
		<div class="head">
			{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
			{#if hasSwitch}<Switch bind:checked={() => !off, toggle} {disabled} aria-label={L.enable(label ?? ariaLabel ?? L.valueName)} />{/if}
			{#if !showBox || off}<span class="val">{off ? off0 : vals.map(format).join(' – ')}</span>{/if}
		</div>
	{/if}
	<div class="row">
	<SsrStyle uid={id} rules={{ ' .fill': { left: percent(from), width: `${to - from}%` }, ...Object.fromEntries(ticks.map((t, j) => [` .tick[data-t='${j}']`, { left: percent(pct(t)) }])), ...Object.fromEntries(vals.map((v, i) => [` .thumb[data-i='${i}']`, { left: percent(pct(v)) }])) }} />
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="track" data-sv={id} bind:this={track} onpointerdown={down} onmousedown={(e) => !inert && e.preventDefault()}>
		<div class="rail"></div>
		<div class="fill" {@attach cssvars(() => ({ 'left': percent(from) }))} {@attach cssvars(() => ({ 'width': `${to - from}%` }))}></div>
		{#each ticks as t, j}<span class="tick" data-t={j} {@attach cssvars(() => ({ 'left': percent(pct(t)) }))}></span>{/each}
		{#each vals as v, i}
			<div
				class="thumb" data-i={i} role="slider" tabindex={inert ? -1 : 0} bind:this={thumbs[i]}
			 {@attach cssvars(() => ({ 'left': percent(pct(v)) }))} data-active={dragging && active === i}
				aria-valuemin={isRange ? (i === 0 ? min : vals[0]) : min} aria-valuemax={isRange ? (i === 0 ? vals[1] : max) : max}
				aria-valuenow={v} aria-valuetext={off ? off0 : format(v)} aria-disabled={inert}
				aria-label={isRange ? (i === 0 ? L.minimum : L.maximum)(label ?? ariaLabel ?? L.rangeName) : (label ? undefined : ariaLabel)}
				aria-labelledby={!isRange && label ? `${id}-label` : undefined}
				onkeydown={(e) => !inert && key(e, i)}
			>
				<span class="bubble">{format(v)}</span>
			</div>
		{/each}
	</div>
	{#if showBox}
		<div class="box">
			<NumberInput
				bind:value={() => value as number | null, (v) => { if (v != null) value = v; }}
				{step} min={inputMin ?? min} max={inputMax ?? max} ariaLabel={label ?? ariaLabel ?? L.value} disabled={inert} placeholder={off ? off0 : undefined}
			/>
		</div>
	{/if}
	</div>
</div>

<style>
	.sl { padding: 2px 8px; }
	.sl[data-disabled='true'] { opacity: 0.5; }
	.sl[data-off='true'] .track, .sl[data-off='true'] .box { opacity: 0.5; }
	.sl[data-off='true'] .track { cursor: not-allowed; }
	.head { align-items: center; gap: 10px; }
	.head .val { margin-left: auto; }
	.head { display: flex; justify-content: space-between; margin: 0 -8px 4px; }
	.head .tr-label { margin: 0; }
	.val { font: 600 var(--tr-text-sm) var(--tr-font-sans); font-variant-numeric: tabular-nums; color: var(--tr-primary-text, var(--tr-primary)); }
	.row { display: flex; align-items: center; gap: 16px; }
	.box { flex: none; width: 9.5rem; margin-right: -8px; }
	.track { flex: 1; min-width: 0; position: relative; height: 24px; cursor: pointer; touch-action: none; }
	.sl[data-disabled='true'] .track { cursor: not-allowed; }
	/* !important is required: the fill's width is set inline (and by the SSR rule), which a plain rule cannot beat */
	.sl[data-off='true'] .fill { width: 0 !important; }
	.rail, .fill { position: absolute; top: 10px; height: 4px; border-radius: var(--tr-slider-rail-radius, 2px); }
	.rail { left: 0; right: 0; background: var(--tr-slider-rail-bg, var(--tr-surface-container-highest)); box-shadow: var(--tr-slider-rail-shadow, inset 0 0 0 1px var(--tr-outline-variant)); }
	.fill { background: var(--tr-slider-fill, var(--tr-primary)); }
	.tick { position: absolute; top: 6px; width: 1px; height: 12px; background: var(--tr-outline-variant); transform: translateX(-0.5px); }
	.thumb { position: absolute; top: 4px; width: 16px; height: 16px; margin-left: -8px; border-radius: var(--tr-slider-thumb-radius, 50%); background: var(--tr-primary); border: 2px solid var(--tr-surface); box-shadow: var(--tr-elevation-1), 0 0 0 1px var(--tr-primary); outline: none; transition: box-shadow var(--tr-dur) var(--tr-ease), transform var(--tr-dur-move-fast) var(--tr-ease); }
	.thumb:hover { transform: scale(calc(1 + 0.1 * var(--tr-motion-distance))); }
	.thumb:focus-visible { box-shadow: var(--tr-elevation-1), 0 0 0 1px var(--tr-primary), var(--tr-focus-ring); }
	.bubble { position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%) scale(calc(1 - 0.1 * var(--tr-motion-distance))); padding: 2px 8px; border-radius: var(--tr-radius-pill); background: var(--tr-on-surface); color: var(--tr-surface); font: 600 var(--tr-text-xs) var(--tr-font-sans); font-variant-numeric: tabular-nums; white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity var(--tr-dur-fast) var(--tr-ease), transform var(--tr-dur-move-fast) var(--tr-ease); }
	.thumb:focus-visible .bubble, .thumb[data-active='true'] .bubble { opacity: 1; transform: translateX(-50%) scale(1); }
</style>
