<script lang="ts">
	import { getContext, setContext, untrack, type Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import Icon from '../icons/Icon.svelte';
	import { NARROW_BREAKPOINT } from '../breakpoints.js';

	type Len = number | string;
	type Unit = 'px' | '%';

	let {
		orientation = 'horizontal',
		size = $bindable(50),
		minFirst = 120,
		minSecond = 120,
		defaultSize,
		persist,
		collapsible,
		collapsed = $bindable(false),
		label = 'Resize panes',
		narrow,
		breakpoint = NARROW_BREAKPOINT,
		narrowSize,
		first,
		second
	}: {
		/** horizontal = side by side (vertical divider); vertical = stacked. */
		orientation?: 'horizontal' | 'vertical';
		/** Size of the first pane: a number is a percentage (0-100); a string is `'280px'` or `'30%'`. The unit you give is the unit written back when you bind it. */
		size?: Len;
		/** Smallest first pane: a number is pixels; a string is `'200px'` or `'20%'`. */
		minFirst?: Len;
		/** Smallest second pane, same units as `minFirst`. */
		minSecond?: Len;
		/** Size that double-click restores (same units as `size`). Defaults to the size the pane had when it mounted, before any persisted value was applied. */
		defaultSize?: Len;
		/** localStorage key: the size is read on mount and written whenever it changes. Unavailable storage is ignored. */
		persist?: string;
		/** Which pane the divider can collapse: a button on the divider, and Enter on the focused divider toggles it. */
		collapsible?: 'first' | 'second';
		/** Whether the collapsible pane is collapsed. The size is kept, so expanding restores it. */
		collapsed?: boolean;
		label?: string;
		/**
		 * Layout at or below `breakpoint` (a viewport width): `'stack'` puts the panes one above the other in a scrolling column, each at least `12rem` high (a fill-height pane such as a DataTable keeps a usable height; `narrowSize` sets the first pane's height) and without the divider;
		 * `'first'` or `'second'` shows only that pane (the other stays mounted, hidden, so its state is kept). Unset keeps the split at every width.
		 * Pure CSS (a generated media rule), so the server render has no layout shift. `size`, `collapsed` and `persist` are untouched.
		 */
		narrow?: 'stack' | 'first' | 'second';
		/** Viewport width (px, or any CSS length such as `48rem`) at or below which `narrow` applies. Defaults to `NARROW_BREAKPOINT` (640), the width BottomNav and Navbar swap at. */
		breakpoint?: number | string;
		/** With `narrow="stack"`: the first pane's height when stacked, any CSS length (`60dvh`, `24rem`). Unset, each pane is at least `12rem` high and takes its natural height or its share of the free space, so a pane that fills its parent (a DataTable, a graph, a map) is never collapsed. */
		narrowSize?: number | string;
		first: Snippet;
		second: Snippet;
	} = $props();

	// Nested inside another SplitPane: drop our own frame so panes don't double up borders/corners.
	const nested = getContext<boolean>('tr-split') === true;
	setContext('tr-split', true);

	const uid = $props.id();
	// the server cannot know the viewport, so the phone layout is a generated media rule (anything that could end it early is stripped from the length)
	const rule = $derived.by(() => {
		if (!narrow) return '';
		const len = (v: number | string) => (typeof v === 'number' ? `${v}px` : String(v)).replace(/[^\w.%()+*/ -]/g, '');
		const w = len(breakpoint);
		const h = narrowSize === undefined || narrowSize === '' ? '' : `height:${len(narrowSize)};`;
		const n = `.split[data-sp="${uid}"]`;
		const body = narrow === 'stack'
			? `${n}{display:flex;flex-direction:column;overflow:auto}${n}>.pane{flex:1 0 auto;min-height:12rem;overflow:visible}${h ? `${n}>.pane.first{flex:none;${h}overflow:auto}` : ''}${n}>.divider{display:none}`
			: `${n}{display:block;overflow:auto}${n}>.divider,${n}>.pane.${narrow === 'first' ? 'second' : 'first'}{display:none}`;
		return `@media (max-width:${w}){${body}}`;
	});

	const initial = untrack(() => size);
	let root: HTMLDivElement;
	let total = $state(0);
	let dragging = $state(false);
	const horiz = $derived(orientation === 'horizontal');

	function parse(v: Len, bare: Unit): { n: number; u: Unit } {
		if (typeof v === 'number') return { n: v, u: bare };
		const m = /^\s*(-?\d+(?:\.\d+)?)\s*(px|%)?\s*$/.exec(v);
		return m ? { n: Number(m[1]), u: (m[2] as Unit | undefined) ?? bare } : { n: 50, u: '%' };
	}
	const toPx = (n: number, u: Unit) => (u === '%' ? (n / 100) * total : n);
	const fromPx = (p: number, u: Unit) => (u === '%' ? (p / total) * 100 : p);
	const write = (n: number, u: Unit): Len => (u === '%' ? n : `${Math.round(n * 100) / 100}px`);

	const cur = $derived(parse(size, '%'));
	const shut = $derived(!!collapsible && collapsed);
	const lo = $derived(toPx(parse(minFirst, 'px').n, parse(minFirst, 'px').u));
	// the 1px divider is part of what the second pane gives up
	const hi = $derived(total - 1 - toPx(parse(minSecond, 'px').n, parse(minSecond, 'px').u));

	/** Keep `n` (in unit `u`) within the minimums; with no measurable container there is nothing to clamp against. */
	function clamp(n: number, u: Unit) {
		if (!total) return n;
		return fromPx(Math.min(Math.max(toPx(n, u), lo), Math.max(lo, hi)), u);
	}
	function put(n: number, u: Unit) {
		collapsed = false;
		size = write(clamp(n, u), u);
	}
	function reset() {
		const t = parse(defaultSize ?? initial, '%');
		put(t.n, t.u);
	}

	// keep the size within the minimums when the container (or the minimums) change
	$effect(() => {
		minFirst; minSecond; horiz;
		const fit = () => {
			total = (horiz ? root.clientWidth : root.clientHeight) || 0;
			const { n, u } = untrack(() => cur);
			const c = clamp(n, u);
			if (Math.abs(c - n) > 0.01) size = write(c, u);
		};
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(root);
		return () => ro.disconnect();
	});

	// restore the persisted size on mount, then write every change
	let restored: string | undefined;
	$effect(() => {
		const key = persist;
		const now = size;
		restored = key ? restored : undefined;
		if (!key) return;
		try {
			if (restored !== key) {
				restored = key;
				const saved = localStorage.getItem(key);
				if (saved !== null && /^\s*-?\d+(\.\d+)?\s*(px|%)?\s*$/.test(saved)) {
					const v: Len = /^\s*-?[\d.]+\s*$/.test(saved) ? Number(saved) : saved.trim();
					if (v !== now) { size = v; return; }
				}
			}
			localStorage.setItem(key, String(now));
		} catch { /* storage unavailable: the size just isn't remembered */ }
	});

	let stop: (() => void) | undefined;
	$effect(() => () => stop?.());
	function onDown(e: PointerEvent) {
		stop = startDrag(e, { move: onMove, end: () => ((stop = undefined), (dragging = false)), cursor: horiz ? 'col-resize' : 'row-resize' });
		dragging = !!stop;
	}
	function onMove(e: PointerEvent) {
		const r = root.getBoundingClientRect();
		const at = horiz ? e.clientX - r.left - root.clientLeft : e.clientY - r.top - root.clientTop;
		const { u } = cur;
		put(u === '%' ? (at / total) * 100 : at, u);
	}
	function onKey(e: KeyboardEvent) {
		const { n, u } = cur;
		const dec = horiz ? 'ArrowLeft' : 'ArrowUp';
		const inc = horiz ? 'ArrowRight' : 'ArrowDown';
		const step = (u === '%' ? 2 : 16) * (e.shiftKey ? 5 : 1);
		if (e.key === dec) put(n - step, u);
		else if (e.key === inc) put(n + step, u);
		else if (e.key === 'Home') put(0, u);
		else if (e.key === 'End') put(u === '%' ? 100 : total, u);
		else if (e.key === 'Enter') { if (collapsible) collapsed = !collapsed; else reset(); }
		else return;
		e.preventDefault();
	}

	const css = $derived(shut ? (collapsible === 'first' ? '0px' : 'calc(100% - 1px)') : `${cur.n}${cur.u}`);
	// separator values use the unit of `size`: percent, or pixels
	const full = $derived(Math.max(cur.u === '%' ? 100 : total, cur.n));
	const vmin = $derived((shut && collapsible === 'first') || !total ? 0 : fromPx(lo, cur.u));
	const vmax = $derived((shut && collapsible === 'second') || !total ? full : Math.max(vmin, fromPx(hi, cur.u)));
	const vnow = $derived(shut ? (collapsible === 'first' ? 0 : vmax) : cur.n);
	// the chevron points the way the collapsing pane moves (or, once collapsed, the way it comes back)
	const arrow = $derived((collapsible !== 'second') !== shut ? (horiz ? 'chevron-left' : 'chevron-up') : horiz ? 'chevron-right' : 'chevron-down');
	const toggleLabel = $derived(`${shut ? 'Expand' : 'Collapse'} ${collapsible === 'second' ? 'second' : 'first'} pane`);
</script>

{#if rule}<svelte:element this={'style'}>{rule}</svelte:element>{/if}
<div class="split" bind:this={root} data-sp={narrow ? uid : undefined} data-orientation={orientation} data-dragging={dragging} data-nested={nested} data-collapsed={shut ? collapsible : undefined} style:--size={css}>
	<div class="pane first" inert={shut && collapsible === 'first'}>{@render first()}</div>
	<div class="divider">
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="bar" role="separator" tabindex="0" aria-label={label} aria-orientation={horiz ? 'vertical' : 'horizontal'}
			aria-valuenow={Math.round(vnow)} aria-valuemin={Math.round(vmin)} aria-valuemax={Math.round(vmax)}
			onpointerdown={onDown}
			ondblclick={reset} onkeydown={onKey}
		></div>
		{#if collapsible}
			<button
				type="button" class="toggle" tabindex="-1" aria-expanded={!shut} aria-label={toggleLabel}
				onpointerdown={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onclick={() => (collapsed = !collapsed)}
			><Icon name={arrow} /></button>
		{/if}
	</div>
	<div class="pane second" inert={shut && collapsible === 'second'}>{@render second()}</div>
</div>

<style>
	.split { display: grid; width: 100%; height: 100%; min-height: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface); }
	.split[data-nested='true'] { border: 0; border-radius: 0; background: transparent; }
	.split[data-orientation='horizontal'] { grid-template-columns: var(--size) 1px minmax(0, 1fr); }
	.split[data-orientation='vertical'] { grid-template-rows: var(--size) 1px minmax(0, 1fr); }
	.pane { min-width: 0; min-height: 0; overflow: auto; }

	/* 1px hairline with a generous invisible hit area; accent line appears on hover/focus/drag */
	.divider { position: relative; z-index: 2; background: var(--tr-outline-variant); }
	.bar { position: absolute; inset: 0; touch-action: none; outline: none; }
	.bar::before { content: ''; position: absolute; }
	.bar::after { content: ''; position: absolute; background: var(--tr-primary); border-radius: 2px; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease); pointer-events: none; }
	[data-orientation='horizontal'] .bar { cursor: col-resize; }
	[data-orientation='horizontal'] .bar::before { inset: 0 -4px; }
	[data-orientation='horizontal'] .bar::after { top: 0; bottom: 0; left: -0.5px; width: 2px; }
	[data-orientation='vertical'] .bar { cursor: row-resize; }
	[data-orientation='vertical'] .bar::before { inset: -4px 0; }
	[data-orientation='vertical'] .bar::after { left: 0; right: 0; top: -0.5px; height: 2px; }
	.bar:hover::after, .bar:focus-visible::after, .split[data-dragging='true'] .bar::after { opacity: 1; }
	.bar:hover::after { transition-delay: 120ms; }
	.split[data-dragging='true'] { user-select: none; }

	.toggle {
		position: absolute; z-index: 1; top: 50%; left: 50%; transform: translate(-50%, -50%); display: inline-flex; align-items: center; justify-content: center;
		width: 20px; height: 20px; padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-pill); background: var(--tr-surface-container-high);
		color: var(--tr-on-surface-variant); font-size: 12px; cursor: pointer; opacity: 0; transition: opacity var(--tr-dur) var(--tr-ease);
	}
	.divider:hover .toggle, .divider:focus-within .toggle, .toggle:focus-visible, .split[data-collapsed] .toggle { opacity: 1; }
	/* a collapsed divider sits on the container edge: keep the button inside it */
	[data-orientation='horizontal'][data-collapsed='first'] .toggle { transform: translate(0, -50%); }
	[data-orientation='horizontal'][data-collapsed='second'] .toggle { transform: translate(-100%, -50%); }
	[data-orientation='vertical'][data-collapsed='first'] .toggle { transform: translate(-50%, 0); }
	[data-orientation='vertical'][data-collapsed='second'] .toggle { transform: translate(-50%, -100%); }
	.toggle:hover { background: var(--tr-surface-container-highest); color: var(--tr-on-surface); }
	.toggle:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	@media (hover: none) { .toggle { opacity: 1; } }
</style>
