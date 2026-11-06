<script lang="ts">
	import { getContext, setContext, type Snippet } from 'svelte';

	let {
		orientation = 'horizontal',
		size = $bindable(50),
		minFirst = 120,
		minSecond = 120,
		defaultSize = 50,
		label = 'Resize panes',
		first,
		second
	}: {
		/** horizontal = side by side (vertical divider); vertical = stacked. */
		orientation?: 'horizontal' | 'vertical';
		/** Size of the first pane as a percentage (0–100). */
		size?: number;
		minFirst?: number;
		minSecond?: number;
		defaultSize?: number;
		label?: string;
		first: Snippet;
		second: Snippet;
	} = $props();

	// Nested inside another SplitPane: drop our own frame so panes don't double up borders/corners.
	const nested = getContext<boolean>('tr-split') === true;
	setContext('tr-split', true);

	let root: HTMLDivElement;
	let dragging = $state(false);
	const horiz = $derived(orientation === 'horizontal');

	function clamp(pct: number) {
		const total = (horiz ? root?.clientWidth : root?.clientHeight) || 0;
		if (!total) return pct;
		const lo = (minFirst / total) * 100;
		const hi = 100 - (minSecond / total) * 100;
		return Math.min(Math.max(pct, lo), Math.max(lo, hi));
	}
	// keep the size within the minimums when the container (or the minimums) change
	$effect(() => {
		if (!root) return;
		minFirst; minSecond; horiz;
		const fit = () => { const n = clamp(size); if (Math.abs(n - size) > 0.01) size = n; };
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(root);
		return () => ro.disconnect();
	});
	function onDown(e: PointerEvent) {
		(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		dragging = true;
	}
	function onMove(e: PointerEvent) {
		if (!dragging) return;
		const r = root.getBoundingClientRect();
		size = clamp(horiz ? ((e.clientX - r.left) / r.width) * 100 : ((e.clientY - r.top) / r.height) * 100);
	}
	function onKey(e: KeyboardEvent) {
		const dec = horiz ? 'ArrowLeft' : 'ArrowUp';
		const inc = horiz ? 'ArrowRight' : 'ArrowDown';
		const step = e.shiftKey ? 10 : 2;
		if (e.key === dec) size = clamp(size - step);
		else if (e.key === inc) size = clamp(size + step);
		else if (e.key === 'Home') size = clamp(0);
		else if (e.key === 'End') size = clamp(100);
		else if (e.key === 'Enter') size = clamp(defaultSize);
		else return;
		e.preventDefault();
	}
</script>

<div class="split" bind:this={root} data-orientation={orientation} data-dragging={dragging} data-nested={nested} style:--size="{size}%">
	<div class="pane first">{@render first()}</div>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="bar" role="separator" tabindex="0" aria-label={label} aria-orientation={horiz ? 'vertical' : 'horizontal'}
		aria-valuenow={Math.round(size)} aria-valuemin={0} aria-valuemax={100}
		onpointerdown={onDown} onpointermove={onMove} onpointerup={() => (dragging = false)} onpointercancel={() => (dragging = false)}
		ondblclick={() => (size = clamp(defaultSize))} onkeydown={onKey}
	></div>
	<div class="pane second">{@render second()}</div>
</div>

<style>
	.split { display: grid; width: 100%; height: 100%; min-height: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface); }
	.split[data-nested='true'] { border: 0; border-radius: 0; background: transparent; }
	.split[data-orientation='horizontal'] { grid-template-columns: var(--size) 1px minmax(0, 1fr); }
	.split[data-orientation='vertical'] { grid-template-rows: var(--size) 1px minmax(0, 1fr); }
	.pane { min-width: 0; min-height: 0; overflow: auto; }

	/* 1px hairline with a generous invisible hit area; accent line appears on hover/focus/drag */
	.bar { position: relative; z-index: 2; background: var(--tr-outline-variant); touch-action: none; outline: none; }
	.bar::before { content: ''; position: absolute; }
	.bar::after { content: ''; position: absolute; background: var(--tr-primary); border-radius: 2px; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); pointer-events: none; }
	[data-orientation='horizontal'] > .bar { cursor: col-resize; }
	[data-orientation='horizontal'] > .bar::before { inset: 0 -4px; }
	[data-orientation='horizontal'] > .bar::after { top: 0; bottom: 0; left: -0.5px; width: 2px; }
	[data-orientation='vertical'] > .bar { cursor: row-resize; }
	[data-orientation='vertical'] > .bar::before { inset: -4px 0; }
	[data-orientation='vertical'] > .bar::after { left: 0; right: 0; top: -0.5px; height: 2px; }
	.bar:hover::after, .bar:focus-visible::after, .split[data-dragging='true'] > .bar::after { opacity: 1; }
	.bar:hover::after { transition-delay: 120ms; }
	.split[data-dragging='true'] { user-select: none; }
</style>
