<script module lang="ts">
	export type ImageCompareLabels = {
		/** Name of the before side: image alt text, corner chip and mode button. The `beforeLabel` prop wins for the image and chip. */
		before: string;
		/** Name of the after side. */
		after: string;
		/** Accessible name of the divider slider. */
		comparison: string;
		/** Accessible name of the mode switcher. */
		comparisonMode: string;
		/** Mode button: the divider view. */
		split: string;
		/** Mode button: both sides next to each other. */
		sideBySide: string;
		/** Value text of the divider: how much of each side shows, in percent. */
		position: (beforePercent: number, afterPercent: number, beforeLabel: string, afterLabel: string) => string;
	};
	const DEFAULTS: ImageCompareLabels = {
		before: 'Before',
		after: 'After',
		comparison: 'Comparison',
		comparisonMode: 'Comparison mode',
		split: 'Split',
		sideBySide: 'Side by side',
		position: (b, a, bl, al) => `${b}% ${bl}, ${a}% ${al}`
	};
</script>

<script lang="ts">
	import { csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import AspectRatio from './AspectRatio.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import { useLabels } from '../labels.js';

	type Mode = 'split' | 'side-by-side' | 'before' | 'after';
	let {
		before,
		after,
		beforeLabel,
		afterLabel,
		position = $bindable(50),
		orientation = 'horizontal',
		ratio = 16 / 9,
		fit = 'contain',
		checkerboard = false,
		mode = $bindable('split'),
		toolbar = false,
		label,
		labels,
		class: klass = '',
		...rest
	}: {
		/** An image URL, or a snippet rendering the content. */
		before: string | Snippet;
		after: string | Snippet;
		/** Name of the before side. Wins over `labels.before`. */
		beforeLabel?: string;
		/** Name of the after side. Wins over `labels.after`. */
		afterLabel?: string;
		/** Where the divider sits, 0 to 100 (percent of the frame showing the before side). */
		position?: number;
		orientation?: 'horizontal' | 'vertical';
		ratio?: number | string;
		fit?: 'contain' | 'cover';
		/** A transparency checkerboard behind each side (token-driven, light and dark). */
		checkerboard?: boolean;
		/** `split` shows the divider; `side-by-side` shows both; `before` / `after` show one. */
		mode?: Mode;
		/** Show a built-in switcher for `mode`. */
		toolbar?: boolean;
		/** Name of the divider slider. Wins over `labels.comparison`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ImageCompareLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();

	const L = useLabels('ImageCompare', DEFAULTS, () => labels);
	const bl = $derived(beforeLabel ?? L.before);
	const al = $derived(afterLabel ?? L.after);
	const horizontal = $derived(orientation === 'horizontal');
	const modes = $derived([
		{ value: 'split', label: L.split },
		{ value: 'side-by-side', label: L.sideBySide },
		{ value: 'before', label: L.before },
		{ value: 'after', label: L.after }
	]);
	const uid = $props.id();
	const clamp = (n: number) => Math.min(100, Math.max(0, n));
	const pos = $derived(clamp(position));
	const clip = $derived(horizontal ? `inset(0 ${100 - pos}% 0 0)` : `inset(0 0 ${100 - pos}% 0)`);
	const cls = $derived(`ic ${klass}`);
	const text = $derived(L.position(Math.round(pos), 100 - Math.round(pos), bl, al));
	const handleAt = $derived(horizontal ? `left:${pos}%` : `top:${pos}%`);
	let dragging = $state(false);

	function fromPointer(e: PointerEvent, frame: HTMLElement) {
		const r = frame.getBoundingClientRect();
		const p = horizontal ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height;
		position = clamp(Math.round(p * 1000) / 10);
	}
	function down(e: PointerEvent) {
		const frame = e.currentTarget as HTMLElement;
		stop = startDrag(e, { move: (ev) => fromPointer(ev, frame), end: () => ((stop = undefined), (dragging = false)), cursor: horizontal ? 'col-resize' : 'row-resize' });
		if (!stop) return;
		dragging = true;
		frame.querySelector<HTMLElement>('[role="slider"]')!.focus();
		fromPointer(e, frame);
	}
	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	const steps: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1, PageUp: -10, PageDown: 10 };
	function key(e: KeyboardEvent) {
		if (e.key === 'Home') position = 0;
		else if (e.key === 'End') position = 100;
		else if (e.key in steps) position = clamp(pos + steps[e.key]);
		else return;
		e.preventDefault();
	}
</script>

{#snippet pane(src: string | Snippet, name: string, clipped: boolean)}
	<div class="pane" data-checker={checkerboard} {@attach cssvars(() => ({ 'clip-path': clipped ? clip : undefined }))}>
		{#if typeof src === 'string'}
			<img {src} alt={name} data-fit={fit} draggable="false" />
		{:else}
			<div class="custom" role="group" aria-label={name}>{@render src()}</div>
		{/if}
	</div>
{/snippet}

{#snippet chip(text: string, side: string)}
	<span class="chip" data-side={side} aria-hidden="true">{text}</span>
{/snippet}

<div class={cls} data-mode={mode} data-orientation={orientation} {...rest}>
	{#if toolbar}
		<div class="bar"><SegmentedControl size="sm" label={L.comparisonMode} options={modes} bind:value={() => mode, (v) => (mode = v as Mode)} /></div>
	{/if}
	{#if mode === 'split'}
		<SsrStyle {uid} rules={{ ' .ar > .pane:nth-child(2)': { 'clip-path': clip }, ' .handle': horizontal ? { left: `${pos}%` } : { top: `${pos}%` } }} />
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="frame" data-sv={uid} data-dragging={dragging} onmousedown={(e) => e.preventDefault()} onpointerdown={down}>
			<AspectRatio {ratio}>
				{@render pane(after, al, false)}
				{@render pane(before, bl, true)}
				{@render chip(bl, 'before')}
				{@render chip(al, 'after')}
				<div
					class="handle" role="slider" tabindex="0" aria-label={label ?? L.comparison} aria-orientation={orientation}
					aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round(pos)} aria-valuetext={text}
					{@attach csstext(() => handleAt)} onkeydown={key}
				></div>
			</AspectRatio>
		</div>
	{:else if mode === 'side-by-side'}
		<div class="side">
			<div class="frame"><AspectRatio {ratio}>{@render pane(before, bl, false)}{@render chip(bl, 'before')}</AspectRatio></div>
			<div class="frame"><AspectRatio {ratio}>{@render pane(after, al, false)}{@render chip(al, 'after')}</AspectRatio></div>
		</div>
	{:else}
		<div class="frame"><AspectRatio {ratio}>{@render pane(mode === 'before' ? before : after, mode === 'before' ? bl : al, false)}{@render chip(mode === 'before' ? bl : al, mode)}</AspectRatio></div>
	{/if}
</div>

<style>
	.ic { display: flex; flex-direction: column; gap: 8px; --tr-ic-check-a: var(--tr-surface-container-high); --tr-ic-check-b: var(--tr-surface); }
	.bar { display: flex; }
	.frame { position: relative; border-radius: var(--tr-radius-md); overflow: hidden; outline: 1px solid var(--tr-outline-variant); outline-offset: -1px; user-select: none; touch-action: pan-y; }
	.ic[data-orientation='vertical'] .frame { touch-action: pan-x; }
	.frame[data-dragging='true'] { cursor: grabbing; }
	.side { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
	.ic[data-orientation='vertical'] .side { grid-template-columns: 1fr; }
	.pane { position: absolute; inset: 0; background: var(--tr-surface-container-low); }
	.pane[data-checker='true'] { background-color: var(--tr-ic-check-b); background-image: conic-gradient(var(--tr-ic-check-a) 25%, transparent 0 50%, var(--tr-ic-check-a) 0 75%, transparent 0); background-size: 16px 16px; }
	img { width: 100%; height: 100%; display: block; pointer-events: none; }
	img[data-fit='contain'] { object-fit: contain; }
	img[data-fit='cover'] { object-fit: cover; }
	.custom { width: 100%; height: 100%; }
	.chip { position: absolute; top: 8px; padding: 2px 8px; border-radius: var(--tr-radius-sm); background: color-mix(in srgb, var(--tr-surface) 80%, transparent); color: var(--tr-on-surface); font: 600 var(--tr-text-sm) var(--tr-font-sans); pointer-events: none; }
	.chip[data-side='after'] { right: 8px; }
	.chip:not([data-side='after']) { left: 8px; }
	.ic[data-orientation='vertical'] .chip[data-side='after'] { top: auto; bottom: 8px; }
	.handle { position: absolute; z-index: 1; display: grid; place-items: center; outline: none; }
	.ic[data-orientation='horizontal'] .handle { top: 0; bottom: 0; width: 28px; margin-left: -14px; cursor: ew-resize; }
	.ic[data-orientation='vertical'] .handle { left: 0; right: 0; height: 28px; margin-top: -14px; cursor: ns-resize; }
	.handle::before { content: ''; position: absolute; background: var(--tr-surface); box-shadow: 0 0 0 1px var(--tr-outline); }
	.ic[data-orientation='horizontal'] .handle::before { top: 0; bottom: 0; left: 13px; width: 2px; }
	.ic[data-orientation='vertical'] .handle::before { left: 0; right: 0; top: 13px; height: 2px; }
	.handle::after { content: ''; position: relative; width: 20px; height: 20px; border-radius: 50%; background: var(--tr-primary); border: 2px solid var(--tr-surface); box-shadow: var(--tr-elevation-1); }
	.handle:focus-visible::after { box-shadow: var(--tr-focus-ring); }
</style>
