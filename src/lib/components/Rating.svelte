<script module lang="ts">
	import { defaultRatingText } from '../rating.js';
	export type RatingLabels = {
		/** Accessible name of the rating (when no `label` is given). */
		label: string;
		/** The spoken value, e.g. "3.5 of 5". */
		text: (value: number, max: number) => string;
	};
	const DEFAULTS: RatingLabels = { label: 'Rating', text: defaultRatingText };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { clampRating, ratingFromFraction, ratingKey, ratingText, starFill } from '../rating.js';

	/**
	 * A star rating. Interactive, it is one `role="slider"` (0 to `max`, in steps of 1 or, with `half`, 0.5) so a screen reader announces
	 * "3.5 of 5": Left / Right / Up / Down change it by a step, Page Up / Page Down by a whole star, Home clears it and End gives the
	 * most. Click or tap a star (its left half with `half`) to choose; clicking the current value again clears it (`clearable`).
	 * The pointer previews the value while it hovers. `readonly` renders a non-interactive `role="img"` that shows any fractional
	 * value exactly (an average of 4.3); `disabled` dims it and takes it out of the tab order. A right-to-left page mirrors the stars.
	 * With `name` a hidden input carries the value into a native form. The server render is complete, with no pointer state.
	 */
	let {
		value = $bindable(0),
		max = 5,
		half = false,
		readonly = false,
		disabled = false,
		clearable = true,
		size = 'md',
		label,
		labels,
		name,
		onchange,
		class: klass = ''
	}: {
		/** The rating, `0` for none. Bindable; snapped to a step on change. */
		value?: number;
		/** Number of stars. */
		max?: number;
		/** Allow half stars. */
		half?: boolean;
		/** Display only: not focusable, any fractional value is drawn as is. */
		readonly?: boolean;
		disabled?: boolean;
		/** Clicking the current value sets it back to 0. */
		clearable?: boolean;
		size?: 'sm' | 'md' | 'lg';
		/** Accessible name. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<RatingLabels>;
		/** Name of a hidden input that submits the value with a native form. */
		name?: string;
		/** Called with the new value after the user changes it. */
		onchange?: (value: number) => void;
		class?: string;
	} = $props();

	const L = useLabels('Rating', DEFAULTS, () => labels);
	const name_ = $derived(label ?? L.label);
	const text = (v: number) => ratingText(v, max, L.text);
	const step = $derived(half ? 0.5 : 1);
	let hover = $state<number | null>(null);
	let root = $state<HTMLElement>();
	const shown = $derived(hover ?? (Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : 0));
	const interactive = $derived(!readonly && !disabled);

	function set(v: number) {
		if (v === value) return;
		value = v;
		onchange?.(v);
	}
	function at(e: PointerEvent | MouseEvent): number {
		const r = root!.getBoundingClientRect();
		const rtl = getComputedStyle(root!).direction === 'rtl';
		const f = (e.clientX - r.left) / (r.width || 1);
		return ratingFromFraction(rtl ? 1 - f : f, max, step);
	}
	function onclick(e: MouseEvent) {
		if (!interactive) return;
		const v = at(e);
		set(clearable && v === clampRating(value, max, step) ? 0 : v);
	}
	function onkeydown(e: KeyboardEvent) {
		if (!interactive || e.altKey || e.ctrlKey || e.metaKey) return;
		const v = ratingKey(e.key, clampRating(value, max, step), max, step, getComputedStyle(root!).direction === 'rtl');
		if (v === null) return;
		e.preventDefault();
		set(v);
	}
</script>

<SsrStyle {uid} rules={Object.fromEntries(Array.from({ length: max }, (_, i) => [` .star[data-i='${i}'] .fg`, { width: `${starFill(shown, i) * 100}%` }]))} />
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<span
	bind:this={root}
	data-sv={uid}
	class={['rt', klass]}
	data-size={size}
	data-disabled={disabled || undefined}
	data-readonly={readonly || undefined}
	role={readonly ? 'img' : 'slider'}
	aria-label={readonly ? `${name_}: ${text(value)}` : name_}
	aria-valuemin={readonly ? undefined : 0}
	aria-valuemax={readonly ? undefined : max}
	aria-valuenow={readonly ? undefined : clampRating(value, max, step)}
	aria-valuetext={readonly ? undefined : text(clampRating(value, max, step))}
	aria-disabled={disabled || undefined}
	tabindex={interactive ? 0 : undefined}
	{onclick}
	{onkeydown}
	onpointermove={(e) => { if (interactive && e.pointerType === 'mouse') hover = at(e); }}
	onpointerleave={() => (hover = null)}
>
	{#each { length: max } as _, i (i)}
		<span class="star" data-i={i} aria-hidden="true">
			<svg viewBox="0 0 16 16" class="bg"><path d="M8 1.6l1.9 4.6 5 .4-3.8 3.3 1.2 4.8L8 11.9 3.7 14.7l1.2-4.8L1.1 6.6l5-.4z" /></svg>
			<span class="fg" {@attach cssvars(() => ({ 'width': `${starFill(shown, i) * 100}%` }))}>
				<svg viewBox="0 0 16 16"><path d="M8 1.6l1.9 4.6 5 .4-3.8 3.3 1.2 4.8L8 11.9 3.7 14.7l1.2-4.8L1.1 6.6l5-.4z" /></svg>
			</span>
		</span>
	{/each}
	{#if name}<input type="hidden" {name} value={value} />{/if}
</span>

<style>
	.rt { --sz: 22px; display: inline-flex; vertical-align: middle; border-radius: var(--tr-radius-sm); touch-action: manipulation; }
	.rt[data-size='sm'] { --sz: 16px; }
	.rt[data-size='lg'] { --sz: 30px; }
	.rt[tabindex] { cursor: pointer; }
	.rt:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.rt[data-disabled] { opacity: 0.5; cursor: not-allowed; }
	.star { position: relative; display: inline-block; width: var(--sz); height: var(--sz); }
	svg { display: block; width: var(--sz); height: var(--sz); }
	.bg { fill: none; stroke: var(--tr-outline); stroke-width: 1; stroke-linejoin: round; }
	.fg { position: absolute; inset-block: 0; inset-inline-start: 0; overflow: hidden; }
	.fg svg { fill: var(--tr-warning); stroke: var(--tr-warning); stroke-width: 1; stroke-linejoin: round; }
	@media (forced-colors: active) {
		.bg { stroke: CanvasText; }
		.fg svg { fill: Highlight; stroke: Highlight; }
	}
</style>
