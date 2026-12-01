<script module lang="ts">
	export type SplitPaneLabels = {
		/** Accessible name of the divider. */
		resize: string;
		/** Accessible name of the button that collapses a pane; `pane` is `first` or `second`. */
		collapse: (pane: 'first' | 'second') => string;
		/** Accessible name of the button that brings a collapsed pane back; `pane` is `first` or `second`. */
		expand: (pane: 'first' | 'second') => string;
	};
	const DEFAULTS: SplitPaneLabels = { resize: 'Resize panes', collapse: (pane) => `Collapse ${pane} pane`, expand: (pane) => `Expand ${pane} pane` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import GeneratedStyle from './GeneratedStyle.svelte';
	import SsrStyle from './SsrStyle.svelte';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import { getContext, setContext, untrack, type Snippet } from 'svelte';
	import { startDrag } from '../drag.js';
	import Icon from '../icons/Icon.svelte';
	import { narrowBreakpoint } from '../breakpoints.js';

	type Len = number | string;
	type Unit = 'px' | '%';

	let {
		orientation = 'horizontal',
		size = $bindable(),
		sizeFrom = 'first',
		max,
		minFirst = 120,
		minSecond = 120,
		defaultSize,
		persist,
		collapsible,
		collapsed = $bindable(false),
		collapsedSize,
		collapsedLabel,
		label,
		narrow,
		only,
		breakpoint = narrowBreakpoint(),
		narrowSize,
		labels,
		first,
		second
	}: {
		/** horizontal = side by side (vertical divider); vertical = stacked. */
		orientation?: 'horizontal' | 'vertical';
		/** Size of the pane named by `sizeFrom` (the first by default; unset, `defaultSize` or 50%): a number is a percentage (0-100); a string is `'280px'` or `'30%'`. The unit you give is the unit written back when you bind it. */
		size?: Len;
		/**
		 * Which pane `size` (and `defaultSize`, `max`, `persist`, the separator's value and the arrow keys' step) belongs to. With `'second'` a right-hand (or bottom) sidebar keeps its px width while the container resizes,
		 * the persisted value is the second pane's size, and the first pane takes the rest. Arrow keys still move the divider the way they point. Pure CSS sizing, so there is no layout shift on the server.
		 */
		sizeFrom?: 'first' | 'second';
		/** Largest size of the pane named by `sizeFrom`: a number is pixels; a string is `'480px'` or `'40%'`. Its smallest is `minFirst` or `minSecond`. Unset, only the other pane's minimum limits it. */
		max?: Len;
		/** Smallest first pane (with `sizeFrom="first"`, the smallest `size`): a number is pixels; a string is `'200px'` or `'20%'`. */
		minFirst?: Len;
		/** Smallest second pane (with `sizeFrom="second"`, the smallest `size`), same units as `minFirst`. */
		minSecond?: Len;
		/** Size used when `size` is unset (and nothing persisted), and that double-click restores (same units as `size`). Defaults to the size the pane had when it mounted, before any persisted value was applied. */
		defaultSize?: Len;
		/** localStorage key: the size and `collapsed` are read on mount and written (as JSON, `{"size":"280px","collapsed":true}`) whenever either changes. A value stored by an earlier version (the bare size, `'280px'` or `35`) still restores the size. Unavailable storage is ignored. */
		persist?: string;
		/** Which pane the divider can collapse: a button on the divider, and Enter on the focused divider toggles it. */
		collapsible?: 'first' | 'second';
		/** Whether the collapsible pane is collapsed. The size is kept, so expanding restores it. */
		collapsed?: boolean;
		/**
		 * With `collapsible`: the size of the bar a collapsed pane leaves behind, a number of pixels or any CSS length (`28`, `'1.75rem'`). The bar holds the expand button (keyboard reachable, named by `labels.expand`) and `collapsedLabel`, and a click anywhere on it expands the pane.
		 * Unset, a collapsed pane leaves only the hairline divider. With `narrow` the bar is dropped along with the divider (a stacked column shows both panes as they are).
		 */
		collapsedSize?: number | string;
		/** Text shown in the collapsed bar (needs `collapsedSize`); a side bar turns it to read top to bottom. Decorative: the button is named by `labels.expand`. */
		collapsedLabel?: string;
		/** Accessible name of the divider (default “Resize panes”). Wins over `labels.resize`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SplitPaneLabels>;
		/**
		 * Layout at or below `breakpoint` (a viewport width): `'stack'` puts the panes one above the other in a scrolling column, each at least `12rem` high (a fill-height pane such as a DataTable keeps a usable height; `narrowSize` sets the first pane's height) and without the divider;
		 * `'first'` or `'second'` shows only that pane, filling the SplitPane's height so a fill-height child such as a DataTable has room (the other stays mounted, hidden, so its state is kept). Unset keeps the split at every width.
		 * Pure CSS (a generated media rule), so the server render has no layout shift. `size`, `collapsed` and `persist` are untouched.
		 */
		narrow?: 'stack' | 'first' | 'second';
		/**
		 * Show just this pane, at the full size of the container: no divider, toggle or collapsed bar, and nothing to focus or resize. The other pane stays mounted but hidden (`display: none`, `inert`), so its state survives.
		 * `size`, `collapsed` and `persist` are untouched (nothing is written while it is set), so clearing it restores the exact previous layout. Wins over `narrow`. Pure CSS through a data attribute, so the server render has no layout shift.
		 */
		only?: 'first' | 'second';
		/** Viewport width (px, or any CSS length such as `48rem`) at or below which `narrow` applies. Defaults to the app-wide narrow breakpoint (`NARROW_BREAKPOINT`, 640, unless `configureBreakpoints` changed it), the width BottomNav and Navbar swap at. */
		breakpoint?: number | string;
		/** With `narrow="stack"`: the first pane's height when stacked, any CSS length (`60dvh`, `24rem`). Unset, each pane is at least `12rem` high and takes its natural height or its share of the free space, so a pane that fills its parent (a DataTable, a graph, a map) is never collapsed. */
		narrowSize?: number | string;
		first: Snippet;
		second: Snippet;
	} = $props();

	const L = useLabels('SplitPane', DEFAULTS, () => labels);

	// Nested inside another SplitPane: drop our own frame so panes don't double up borders/corners.
	const nested = getContext<boolean>('tr-split') === true;
	setContext('tr-split', true);

	const uid = $props.id();
	// the server cannot know the viewport, so the phone layout is a generated media rule (anything that could end it early is stripped from the length)
	const rule = $derived.by(() => {
		if (!narrow || only) return '';
		const len = (v: number | string) => (typeof v === 'number' ? `${v}px` : String(v)).replace(/[^\w.%()+*/ -]/g, '');
		const w = len(breakpoint);
		const h = narrowSize === undefined || narrowSize === '' ? '' : `height:${len(narrowSize)};`;
		const n = `.split[data-sp="${uid}"][data-sp="${uid}"]`;
		const body = narrow === 'stack'
			? `${n}{display:flex;flex-direction:column;overflow:auto}${n}>.pane{flex:1 0 auto;min-height:12rem;overflow:visible}${h ? `${n}>.pane.first{flex:none;${h}overflow:auto}` : ''}${n}>.divider,${n}>.rail{display:none}${n}>.pane[data-rail]{visibility:visible;overflow:auto}`
			: `${n}{display:flex;flex-direction:column;overflow:auto}${n}>.rail{display:none}${n}>.pane[data-rail]{visibility:visible;overflow:auto}${n}>.divider,${n}>.pane.${narrow === 'first' ? 'second' : 'first'}{display:none}${n}>.pane.${narrow}{flex:1 1 auto;min-height:0}`;
		return `@media (max-width:${w}){${body}}`;
	});

	// `size` unset: `defaultSize` (else 50%) applies from the first render, so the server paint has no 50% flash
	const eff = $derived<Len>(size ?? defaultSize ?? 50);
	const initial = untrack(() => eff);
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

	const cur = $derived(parse(eff, '%'));
	const shut = $derived(!!collapsible && collapsed && !only); // `only` suspends the collapsed layout without touching `collapsed`
	const own = $derived(sizeFrom === 'second' ? 1 : 0); // the sized pane
	const sgn = $derived(own ? -1 : 1); // moving the divider forward grows the first pane and shrinks the second
	const minPx = (v: Len) => { const p = parse(v, 'px'); return toPx(p.n, p.u); };
	const lo = $derived(minPx(own ? minSecond : minFirst));
	// the 1px divider is part of what the other pane gives up
	const hi = $derived(Math.min(total - 1 - minPx(own ? minFirst : minSecond), max === undefined ? Infinity : minPx(max)));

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
		minFirst; minSecond; max; horiz; own;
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

	// restore the persisted size (and collapsed) on mount, then write every change. Stored: JSON `{size, collapsed}`, or the bare size an earlier version wrote.
	const SIZE = /^\s*-?\d+(\.\d+)?\s*(px|%)?\s*$/;
	const asLen = (v: unknown): Len | undefined => {
		if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
		if (typeof v !== 'string' || !SIZE.test(v)) return undefined;
		return /^\s*-?[\d.]+\s*$/.test(v) ? Number(v) : v.trim();
	};
	function readSaved(saved: string): { size?: Len; collapsed?: boolean } {
		if (saved.trimStart().startsWith('{')) {
			let o: any; // starts with `{`, so a parse is an object
			try { o = JSON.parse(saved); } catch { return {}; }
			return { size: asLen(o.size), collapsed: typeof o.collapsed === 'boolean' ? o.collapsed : undefined };
		}
		return { size: asLen(saved) };
	}
	let restored: string | undefined;
	$effect(() => {
		const key = persist;
		if (only) return; // the layout is suspended: nothing is read or written until it is cleared
		const now = eff;
		const shutNow = collapsed;
		restored = key ? restored : undefined;
		if (!key) return;
		try {
			if (restored !== key) {
				restored = key;
				const saved = localStorage.getItem(key);
				if (saved !== null) {
					const r = readSaved(saved);
					const sz = r.size !== undefined && r.size !== now;
					const cl = r.collapsed !== undefined && r.collapsed !== shutNow;
					if (sz) size = r.size;
					if (cl) collapsed = r.collapsed!;
					if (sz || cl) return;
				}
			}
			localStorage.setItem(key, JSON.stringify({ size: now, collapsed: shutNow }));
		} catch { /* storage unavailable or unreadable: the state just isn't remembered */ }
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
		const px = own ? total - at : at;
		put(u === '%' ? (px / total) * 100 : px, u);
	}
	function onKey(e: KeyboardEvent) {
		const { n, u } = cur;
		const dec = horiz ? 'ArrowLeft' : 'ArrowUp';
		const inc = horiz ? 'ArrowRight' : 'ArrowDown';
		const step = (u === '%' ? 2 : 16) * (e.shiftKey ? 5 : 1);
		const all = u === '%' ? 100 : total;
		if (e.key === dec) put(n - sgn * step, u);
		else if (e.key === inc) put(n + sgn * step, u);
		else if (e.key === 'Home') put(own ? all : 0, u);
		else if (e.key === 'End') put(own ? 0 : all, u);
		else if (e.key === 'Enter') { if (collapsible) collapsed = !collapsed; else reset(); }
		else return;
		e.preventDefault();
	}

	// the pane that is being sized is the one that collapses to 0; collapsing the other gives the sized pane everything but the divider
	const sizedShut = $derived(shut && (collapsible === 'second') === !!own);
	// with `collapsedSize` the collapsed pane keeps a bar of that size, holding the expand button, instead of nothing
	const bar = $derived(collapsedSize === undefined || collapsedSize === '' ? '' : (typeof collapsedSize === 'number' ? `${collapsedSize}px` : String(collapsedSize)).replace(/[^\w.%()+*/ -]/g, ''));
	const rail = $derived(shut && !!bar);
	const css = $derived(shut ? (sizedShut ? bar || '0px' : `calc(100% - 1px${bar ? ` - ${bar}` : ''})`) : `${cur.n}${cur.u}`);
	// separator values use the unit of `size`: percent, or pixels
	const full = $derived(Math.max(cur.u === '%' ? 100 : total, cur.n));
	const vmin = $derived(sizedShut || !total ? 0 : fromPx(lo, cur.u));
	const vmax = $derived((shut && !sizedShut) || !total ? full : Math.max(vmin, fromPx(hi, cur.u)));
	const vnow = $derived(shut ? (sizedShut ? 0 : vmax) : cur.n);
	// the chevron points the way the collapsing pane moves (or, once collapsed, the way it comes back)
	const arrow = $derived((collapsible !== 'second') !== shut ? (horiz ? 'chevron-left' : 'chevron-up') : horiz ? 'chevron-right' : 'chevron-down');
	const toggleLabel = $derived((shut ? L.expand : L.collapse)(collapsible === 'second' ? 'second' : 'first'));
</script>

<SsrStyle {uid} rules={{ '': { '--size': css, '--rail': rail ? bar : null } }} />
{#if rule}<GeneratedStyle css={rule} />{/if}
<div class="split" bind:this={root} data-sp={narrow && !only ? uid : undefined} data-only={only} data-orientation={orientation} data-sized={sizeFrom} data-dragging={dragging} data-nested={nested} data-collapsed={shut ? collapsible : undefined} data-rail={rail ? '' : undefined} data-sv={uid} {@attach cssvars(() => ({ '--size': css, '--rail': rail ? bar : null }))}>
	<div class="pane first" inert={(shut && collapsible === 'first') || only === 'second'} data-rail={rail && collapsible === 'first' ? '' : undefined} {@attach scrollFocus()}>{@render first()}</div>
	{#if !only}
	<div class="divider">
		<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
		<div
			class="bar" role="separator" tabindex="0" aria-label={label ?? L.resize} aria-orientation={horiz ? 'vertical' : 'horizontal'}
			aria-valuenow={Math.round(vnow)} aria-valuemin={Math.round(vmin)} aria-valuemax={Math.round(vmax)}
			onpointerdown={onDown}
			ondblclick={reset} onkeydown={onKey}
		></div>
		{#if collapsible && !rail}
			<button
				type="button" class="toggle" tabindex="-1" aria-expanded={!shut} aria-label={toggleLabel}
				onpointerdown={(e) => e.stopPropagation()} ondblclick={(e) => e.stopPropagation()} onclick={() => (collapsed = !collapsed)}
			><Icon name={arrow} /></button>
		{/if}
	</div>
	{/if}
	<div class="pane second" inert={(shut && collapsible === 'second') || only === 'first'} data-rail={rail && collapsible === 'second' ? '' : undefined} {@attach scrollFocus()}>{@render second()}</div>
	{#if rail}
		<!-- the button is the keyboard path (its click bubbles here); the bar itself is the larger pointer target -->
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="rail" data-side={collapsible} onclick={() => (collapsed = false)}>
			<button type="button" class="toggle" aria-expanded="false" aria-label={toggleLabel}><Icon name={arrow} /></button>
			{#if collapsedLabel}<span class="label" aria-hidden="true">{collapsedLabel}</span>{/if}
		</div>
	{/if}
</div>

<style>
	.split { position: relative; display: grid; width: 100%; height: 100%; min-height: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); overflow: hidden; background: var(--tr-surface); }
	.split[data-nested='true'] { border: 0; border-radius: 0; background: transparent; }
	.split[data-orientation='horizontal'] { grid-template-columns: var(--size) 1px minmax(0, 1fr); }
	.split[data-orientation='vertical'] { grid-template-rows: var(--size) 1px minmax(0, 1fr); }
	.split[data-sized='second'][data-orientation='horizontal'] { grid-template-columns: minmax(0, 1fr) 1px var(--size); }
	.split[data-sized='second'][data-orientation='vertical'] { grid-template-rows: minmax(0, 1fr) 1px var(--size); }
	/* `only`: one full-size track; the other pane stays mounted, hidden */
	.split[data-only][data-orientation][data-sized] { grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
	.split[data-only='first'] > .pane.second, .split[data-only='second'] > .pane.first { display: none; }
	.pane:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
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
	/* the collapsed bar: laid over the pane's (now bar-sized) track; the pane's own content is hidden, not unmounted */
	.pane[data-rail] { visibility: hidden; overflow: hidden; }
	.rail { position: absolute; z-index: 3; display: flex; align-items: center; gap: var(--tr-space-2); padding: var(--tr-space-1); background: var(--tr-surface-container); color: var(--tr-on-surface-variant); cursor: pointer; overflow: hidden; }
	.rail:hover { background: var(--tr-surface-container-high); }
	.split[data-rail] .rail .toggle { position: static; transform: none; flex: none; opacity: 1; }
	.rail .label { font-size: var(--tr-text-sm); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
	[data-orientation='horizontal'] > .rail { top: 0; bottom: 0; width: var(--rail); flex-direction: column; padding-inline: 0; }
	[data-orientation='horizontal'] > .rail .label { writing-mode: vertical-rl; }
	[data-orientation='vertical'] > .rail { left: 0; right: 0; height: var(--rail); flex-direction: row; padding-block: 0; }
	[data-orientation='horizontal'] > .rail[data-side='first'] { left: 0; }
	[data-orientation='horizontal'] > .rail[data-side='second'] { right: 0; }
	[data-orientation='vertical'] > .rail[data-side='first'] { top: 0; }
	[data-orientation='vertical'] > .rail[data-side='second'] { bottom: 0; }
	@media (hover: none) { .toggle { opacity: 1; } }
</style>
