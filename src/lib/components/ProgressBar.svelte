<script module lang="ts">
	export type ProgressBarLabels = {
		/** Accessible name of a `role="meter"` bar without a `label`. */
		meter: string;
		/** Accessible name of a progress bar without a `label`. */
		progress: string;
	};
	const DEFAULTS: ProgressBarLabels = { meter: 'Meter', progress: 'Progress' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		value,
		indeterminate = false,
		intent = 'primary',
		label,
		showValue = false,
		size = 'md',
		role = 'progressbar',
		valueText,
		labels,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role'> & {
		/** Extra class for the root element (merged with `pb`). Other attributes (`data-*`, `id`, `style`, `aria-*`, ...) go to the root `<div>`; the inner bar keeps its own `role` and `aria-*`. */
		class?: string;
		/** Percent complete (0-100, clamped). Unset or `null` means indeterminate. */
		value?: number | null;
		/** Explicit indeterminate state: an animated bar without `aria-valuenow` and with `aria-busy`. Wins over `value`. Under `prefers-reduced-motion` it is a static striped full-width fill instead of a sliding one. */
		indeterminate?: boolean;
		intent?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral';
		label?: string;
		showValue?: boolean;
		size?: 'sm' | 'md';
		/** `meter` for a quantity within a known range (disk or context-window usage) rather than the progress of a task. A meter always has a value: without one (or when `indeterminate`) the bar stays a `progressbar`. */
		role?: 'progressbar' | 'meter';
		/** Human-readable value for assistive tech (`aria-valuetext`), e.g. "12,000 of 200,000 tokens". */
		valueText?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ProgressBarLabels>;
	} = $props();
	const L = useLabels('ProgressBar', DEFAULTS, () => labels);
	const pct = $derived(indeterminate || value == null ? undefined : Math.min(100, Math.max(0, value)));
	const barRole = $derived(role === 'meter' && pct != null ? 'meter' : 'progressbar');
	const pctLabel = (p: number) => `${Math.round(p)}%`;
	const id = $props.id();
</script>

<div {...rest} class={['pb', klass]} data-intent={intent} data-size={size}>
	{#if label || showValue}
		<div class="meta"><span id="{id}-l">{label}</span>{#if showValue && pct != null}<span class="num">{pctLabel(pct)}</span>{/if}</div>
	{/if}
	<div class="bar" role={barRole} aria-labelledby={label ? `${id}-l` : undefined} aria-label={label ? undefined : barRole === 'meter' ? L.meter : L.progress} aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} aria-valuetext={valueText} aria-busy={pct == null ? 'true' : undefined}>
		<SsrStyle uid={id} rules={{ '': { width: pct == null ? undefined : `${pct}%` } }} />
		<div class="fill" data-indeterminate={pct == null} data-sv={id} {@attach cssvars(() => ({ 'width': pct == null ? undefined : `${pct}%` }))}></div>
	</div>
</div>

<style>
	.pb { --c: var(--tr-primary); }
	.pb[data-intent='success'] { --c: var(--tr-success); }
	.pb[data-intent='warning'] { --c: var(--tr-warning); }
	.pb[data-intent='danger'] { --c: var(--tr-danger); }
	.pb[data-intent='neutral'] { --c: var(--tr-on-surface-variant); }
	.meta { display: flex; justify-content: space-between; margin-bottom: 4px; font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	.num { font-variant-numeric: tabular-nums; color: var(--tr-on-surface); }
	.bar { position: relative; height: 6px; overflow: hidden; border-radius: var(--tr-radius-progress, 3px); background: var(--tr-surface-container-highest); box-shadow: var(--tr-track-shadow, none); }
	.pb[data-size='sm'] .bar { height: 4px; }
	.fill { height: 100%; border-radius: inherit; background: var(--c); transition: width var(--tr-dur) var(--tr-ease); }
	.fill[data-indeterminate='true'] { position: absolute; width: 40%; animation: slide 1.2s var(--tr-ease) infinite; }
	@keyframes slide { from { left: -40%; } to { left: 100%; } }
	/* the global reduced-motion rule shrinks animation-duration to 0.01ms, which would park the sliding fill off-screen: show a static striped fill instead */
	@media (prefers-reduced-motion: reduce) {
		.fill[data-indeterminate='true'] {
			animation: none;
			transition: none;
			left: 0;
			width: 100%;
			opacity: 0.55;
			background: repeating-linear-gradient(135deg, var(--c) 0 6px, transparent 6px 12px);
		}
	}
</style>
