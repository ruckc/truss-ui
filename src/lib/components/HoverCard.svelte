<script module lang="ts">
	export type HoverCardLabels = {
		/** Message shown in the card when `load` fails and no `error` snippet is given. */
		loadFailed: string;
		/** Accessible name of the placeholder shown while `load` runs and no `loading` snippet is given. */
		loading: string;
	};
	const DEFAULTS: HoverCardLabels = { loadFailed: 'Could not load this preview.', loading: 'Loading preview' };
</script>

<script lang="ts" generics="T = unknown">
	import { useLabels } from '../labels.js';
	import type { Snippet } from 'svelte';
	import Popover from './Popover.svelte';
	import Skeleton from './Skeleton.svelte';

	/**
	 * A preview card for a trigger (a link, a record reference…). Opens on hover intent, keyboard (focused trigger +
	 * Enter or Space) or touch long-press; closes on Escape, outside press, or once the pointer has left both the
	 * trigger and the card for `closeDelay`. It is a non-modal dialog, so interactive content works, and it never takes
	 * focus on hover. A keyboard open moves focus into the card; Escape returns it to the trigger.
	 */
	let {
		open = $bindable(false),
		label,
		trigger,
		children,
		load,
		loading,
		error,
		placement = 'bottom',
		openDelay = 500,
		closeDelay = 200,
		openKeys = ['Enter', ' '],
		labels
	}: {
		open?: boolean;
		/** Accessible name of the card (it is announced as a dialog, not a tooltip). */
		label: string;
		/** The element the card previews. Its first focusable element (else the wrapper) gets `aria-haspopup`/`aria-expanded`. */
		trigger: Snippet;
		/** Card content; receives the value resolved by `load` (undefined without one). */
		children: Snippet<[value: T]>;
		/** Fetches the card's data when it opens; a Skeleton shows meanwhile. A successful result is kept. */
		load?: () => Promise<T>;
		/** Replaces the default Skeleton while `load` is pending. */
		loading?: Snippet;
		/** Shown when `load` rejects (default: a short message); reopening retries. */
		error?: Snippet<[reason: unknown]>;
		placement?: 'top' | 'bottom' | 'left' | 'right';
		/** ms the pointer must rest on the trigger before the card opens. */
		openDelay?: number;
		/** ms grace after the pointer leaves, so it can travel from the trigger into the card. */
		closeDelay?: number;
		/** Keys that open the card while the trigger is focused. A key that opens the card does not also activate the trigger. */
		openKeys?: string[];
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<HoverCardLabels>;
	} = $props();
	const L = useLabels('HoverCard', DEFAULTS, () => labels);

	const id = $props.id();
	const LONG_PRESS = 500;
	const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])';
	let wrap = $state<HTMLSpanElement>();
	let card = $state<HTMLDivElement>();
	let hostEl = $state<HTMLSpanElement>();
	let timer: ReturnType<typeof setTimeout>;
	let press: ReturnType<typeof setTimeout> | undefined;
	let pressAt = { x: 0, y: 0 };
	let swallowClick = false;
	let pinned = false;
	let value = $state<T>();
	let loaded = $state(false);
	let failure = $state<{ reason: unknown } | undefined>();
	let token = 0;

	const target = () => (hostEl?.querySelector<HTMLElement>(FOCUSABLE) ?? hostEl) as HTMLElement | undefined;
	const clear = () => { clearTimeout(timer); clearTimeout(press); press = undefined; };
	const show = (delay: number) => { clearTimeout(timer); if (open) return; timer = setTimeout(() => (open = true), delay); };
	const hide = (delay: number) => { clearTimeout(timer); if (!open) return; timer = setTimeout(() => (open = false), delay); };
	$effect(() => () => clear());

	// Trigger semantics live on the real focusable element so assistive tech announces "dialog popup, expanded".
	$effect(() => {
		const el = target();
		if (!el) return;
		el.setAttribute('aria-haspopup', 'dialog');
		el.setAttribute('aria-expanded', String(open));
		if (open) el.setAttribute('aria-controls', id); else el.removeAttribute('aria-controls');
		if (el === hostEl && !el.hasAttribute('tabindex')) el.tabIndex = 0;
	});

	$effect(() => {
		if (!open) { pinned = false; return; }
		if (!load || loaded) return;
		const mine = ++token;
		failure = undefined;
		load().then(
			(v) => { if (mine === token) { value = v; loaded = true; } },
			(reason) => { if (mine === token) failure = { reason }; }
		);
		return () => { token++; };
	});

	function onclose(refocus: boolean) {
		clear();
		if (refocus) target()?.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.target !== target() || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || !openKeys.includes(e.key)) return;
		if (open) return; // already open: let the key activate the trigger
		e.preventDefault();
		clear();
		pinned = true;
		open = true;
		// the card renders on the next frame; move focus into it so keyboard users can reach its content
		requestAnimationFrame(() => (card?.querySelector<HTMLElement>(FOCUSABLE) ?? card)?.focus());
	}

	function onpointerenter(e: PointerEvent) { if (e.pointerType !== 'touch') show(openDelay); }
	function onpointerleave(e: PointerEvent) { if (e.pointerType !== 'touch' && !pinned) hide(closeDelay); else clearTimeout(timer); }
	function onpointerdown(e: PointerEvent) {
		if (e.pointerType !== 'touch' || !hostEl?.contains(e.target as Node)) return;
		pressAt = { x: e.clientX, y: e.clientY };
		clearTimeout(press);
		press = setTimeout(() => { press = undefined; swallowClick = true; pinned = true; open = true; }, LONG_PRESS);
	}
	function onpointermove(e: PointerEvent) {
		if (press && Math.hypot(e.clientX - pressAt.x, e.clientY - pressAt.y) > 10) { clearTimeout(press); press = undefined; }
	}
	const endPress = () => { clearTimeout(press); press = undefined; };
	// a long-press must not also follow the link (click) or raise the browser's context menu
	function onclickcapture(e: MouseEvent) { if (swallowClick) { swallowClick = false; e.preventDefault(); e.stopPropagation(); } }
	function oncontextmenu(e: MouseEvent) { if (press || swallowClick) e.preventDefault(); }
	// The card is not always inside the wrapper: a host that renders its content in a transformed layer (Graph's custom nodes)
	// lifts the `fixed` popover out to a layer of its own. The card therefore follows the pointer and focus itself, and
	// "inside" means the wrapper or the card.
	// Not covered: a popover opened from content inside a lifted card (a Select's list, a menu) that the host lifts again, as a
	// sibling layer outside the card. The pointer or focus moving into it counts as leaving the card. Cards hold previews, not forms.
	const inside = (n: EventTarget | null) => n instanceof Node && (!!wrap?.contains(n) || !!card?.contains(n));
	// a touch never hovers: the card it opened (long-press) closes on an outside press or Escape, not when the finger lifts
	function oncardleave(e: PointerEvent) { if (e.pointerType !== 'touch' && !inside(e.relatedTarget)) onpointerleave(e); }
	function onfocusout(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		const left = () => { open = false; clear(); };
		if (to) { if (!inside(to)) left(); }
		else setTimeout(() => { if (!inside(document.activeElement)) left(); }); // focus went to the page chrome or nowhere
	}
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
	class="tr-hovercard" bind:this={wrap}
	{onpointerenter} {onpointerleave} {onpointerdown} {onpointermove} onpointerup={endPress} onpointercancel={endPress}
	{onclickcapture} {oncontextmenu} {onkeydown} {onfocusout}
>
	<span class="host" bind:this={hostEl}>{@render trigger()}</span>
	<Popover bind:open fixed anchor={hostEl} {placement} {onclose}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="card" role="dialog" aria-label={label} {id} tabindex="-1" bind:this={card} {onpointerenter} onpointerleave={oncardleave} {onfocusout}>
			{#if load && !loaded}
				{#if failure}
					{#if error}{@render error(failure.reason)}{:else}<p class="msg" role="alert">{L.loadFailed}</p>{/if}
				{:else if loading}{@render loading()}{:else}<Skeleton lines={3} label={L.loading} />{/if}
			{:else}
				{@render children(value as T)}
			{/if}
		</div>
	</Popover>
</span>

<style>
	.tr-hovercard { display: inline-flex; }
	.host { display: inline-flex; -webkit-touch-callout: none; }
	.card {
		box-sizing: border-box; min-width: 12rem; max-width: min(24rem, calc(100vw - 16px)); padding: var(--tr-space-3);
		color: var(--tr-on-surface); font: 400 var(--tr-text-sm) / 1.45 var(--tr-font-sans); outline: none;
	}
	.msg { margin: 0; color: var(--tr-danger); }
</style>
