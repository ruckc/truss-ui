<script lang="ts" module>
	export type DrawerLabels = {
		/** Accessible name of the close button. */
		close: string;
	};
	const DEFAULTS: DrawerLabels = { close: 'Close drawer' };
	// Escape keydowns a docked drawer has already claimed, so a docked drawer around it leaves them alone
	const claimed = new WeakSet<Event>();
</script>

<script lang="ts">
	import { setPageNav } from '../page-nav.js';
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import SsrStyle from './SsrStyle.svelte';
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import { escapeConsumed } from '../popover.js';
	import { trackOverlay } from '../viewport.js';
	import { openModal, closeModal } from '../env.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	let {
		open = $bindable(false),
		title,
		position = 'right',
		size = 'md',
		modal = true,
		width,
		height,
		bottomBelow,
		closeOnEscape = true,
		flush = false,
		children,
		footer,
		labels,
		onclose,
		onresize
	}: {
		open?: boolean;
		title: string;
		position?: 'left' | 'right' | 'bottom';
		size?: 'sm' | 'md' | 'lg';
		/**
		 * `true` (default): a native modal dialog with a scrim, a focus trap and an inert page.
		 * `false`: a docked panel, an in-flow `<aside role="complementary">` that is a flex/grid sibling of your content: no scrim, no focus trap, the page stays interactive.
		 * Place it inside a flex (or grid) parent; `bind:open` collapses and expands it. When `position` is `bottom` the parent should stack its children (`flex-direction: column`).
		 */
		modal?: boolean;
		/** CSS width of a left/right drawer; overrides the `size` preset (e.g. `"22rem"`). */
		width?: string;
		/**
		 * CSS height of a bottom drawer; overrides the `size` preset. A percentage (`"42%"`) resolves against the docked drawer's parent, whose height must be definite (a fixed height, or a flex/grid track),
		 * and against the viewport for a modal drawer. The body scrolls whatever the height.
		 */
		height?: string;
		/**
		 * Viewport breakpoint below which the drawer moves to the bottom whatever `position` says (so a right-hand panel becomes a bottom sheet on a narrow or portrait screen).
		 * A number is pixels; a string is any CSS length (`"48rem"`). It matches the viewport width, not the width of a container.
		 */
		bottomBelow?: number | string;
		/** Docked only: Escape closes the drawer while focus is inside it. */
		closeOnEscape?: boolean;
		/** Remove the body's padding and its own scroll so the content (a chat thread and composer) lays out edge to edge and owns its scrolling; the body becomes a `min-height: 0` flex column. */
		flush?: boolean;
		children: Snippet;
		footer?: Snippet;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DrawerLabels>;
		onclose?: () => void;
		/** Docked only: called with the panel's size in px whenever it changes (also while it animates open or closed), e.g. to call `map.updateSize()`. */
		onresize?: (size: { width: number; height: number }) => void;
	} = $props();

	const L = useLabels('Drawer', DEFAULTS, () => labels);
	let el = $state<HTMLDialogElement>();
	let aside = $state<HTMLElement>();
	let narrow = $state(false);
	const uid = $props.id();
	// A percentage size is the aside's own: the frame then fills the aside instead of taking the percentage a second time
	const relW = $derived(width?.endsWith('%'));
	const relH = $derived(height?.endsWith('%'));
	const pos = $derived(narrow ? 'bottom' : position);
	const vars = $derived({ '--w': width, '--h': height });

	$effect(() => {
		if (!modal || !el) return;
		if (open && !el.open) openModal(el);
		else if (!open && el.open) closeModal(el);
	});

	// while a modal drawer is open: follow the visual viewport (on-screen keyboard) and keep the focused control visible
	$effect(() => (modal && open && el ? trackOverlay(el) : undefined));

	$effect(() => {
		if (bottomBelow === undefined) { narrow = false; return; }
		const len = typeof bottomBelow === 'number' ? `${bottomBelow}px` : bottomBelow;
		const mq = matchMedia(`(width < ${len})`);
		const sync = () => (narrow = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});

	$effect(() => {
		if (modal || !aside) return;
		const ro = new ResizeObserver(() => onresize?.({ width: aside!.offsetWidth, height: aside!.offsetHeight }));
		ro.observe(aside, { box: 'border-box' });
		return () => ro.disconnect();
	});

	/**
	 * Escape closes only the topmost layer. A layer above the drawer (a Dialog, Popover, Select, Menu, Tooltip, ...) marks
	 * the Escape it uses, but the ones on `window` run after this element's handler, so the decision is made once the event
	 * has bubbled all the way up. A modal dialog the key came from closes itself, which also happens after the dispatch.
	 */
	function onEscape(e: KeyboardEvent) {
		if (!closeOnEscape || e.key !== 'Escape' || escapeConsumed(e) || claimed.has(e)) return;
		const t = e.target as Element; // a keydown's target is always an element
		if (t.closest('dialog[open], [data-tr-popover]')) return;
		claimed.add(e);
		// (an event stopped on the way never reaches window; the next keydown then just removes the listener)
		const settle = (ev: Event) => {
			window.removeEventListener('keydown', settle);
			if (ev === e && !escapeConsumed(e)) dismiss();
		};
		window.addEventListener('keydown', settle);
	}

	const dismiss = () => { open = false; if (!modal) onclose?.(); };
</script>

{#snippet frame()}
	<div class="frame">
		<header>
			<h2 id="{uid}-t">{title}</h2>
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={L.close} onclick={dismiss} />
		</header>
		<div class="body" data-flush={flush} {@attach scrollFocus(() => ({ labelledby: `${uid}-t` }))}>{@render children()}</div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
{/snippet}

<SsrStyle {uid} rules={{ '': vars }} />
{#if modal}
	<dialog
		bind:this={el} class="tr-drawer" data-pos={pos} data-size={size} data-sv={uid} {@attach cssvars(() => vars)} aria-labelledby="{uid}-t"
		onclose={() => { if (el?.open) return; open = false; onclose?.(); }}
		onclick={(e) => e.target === el && (open = false)}
	>
		{@render frame()}
	</dialog>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions: Escape is a shortcut on top of the always-available close button -->
	<aside
		bind:this={aside} class="tr-drawer docked" data-pos={pos} data-size={size} data-open={open} data-rel-w={relW} data-rel-h={relH} data-sv={uid} {@attach cssvars(() => vars)} inert={!open}
		aria-labelledby="{uid}-t"
		onkeydown={onEscape}
	>
		{@render frame()}
	</aside>
{/if}

<style>
	.tr-drawer { margin: 0; padding: 0; border: 1px solid var(--tr-outline-variant); background: var(--tr-overlay-bg, var(--tr-surface-container-low)); color: var(--tr-on-surface); box-shadow: var(--tr-elevation-4); overflow: hidden; max-width: 100vw; max-height: 100vh; }
	.tr-drawer::backdrop { background: var(--tr-scrim); backdrop-filter: blur(3px); }
	.tr-drawer[data-pos='right'], .tr-drawer[data-pos='left'] { top: 0; bottom: 0; height: 100vh; width: var(--w, 420px); border-radius: var(--tr-radius-dialog, var(--tr-radius-lg)) 0 0 var(--tr-radius-dialog, var(--tr-radius-lg)); }
	.tr-drawer[data-pos='right'] { left: auto; right: 0; animation: in-r var(--tr-dialog-enter-dur, var(--tr-dur)) var(--tr-dialog-enter-ease, var(--tr-ease)); }
	.tr-drawer[data-pos='left'] { left: 0; right: auto; border-radius: 0 var(--tr-radius-dialog, var(--tr-radius-lg)) var(--tr-radius-dialog, var(--tr-radius-lg)) 0; animation: in-l var(--tr-dialog-enter-dur, var(--tr-dur)) var(--tr-dialog-enter-ease, var(--tr-ease)); }
	.tr-drawer[data-pos='bottom'] { top: auto; bottom: 0; left: 0; right: 0; width: 100vw; height: var(--h, 320px); border-radius: var(--tr-radius-dialog, var(--tr-radius-lg)) var(--tr-radius-dialog, var(--tr-radius-lg)) 0 0; animation: in-b var(--tr-dialog-enter-dur, var(--tr-dur)) var(--tr-dialog-enter-ease, var(--tr-ease)); }
	.tr-drawer[data-size='sm'] { --w: 320px; --h: 220px; }
	.tr-drawer[data-size='lg'] { --w: 640px; --h: 480px; }
	.frame { display: flex; flex-direction: column; height: 100%; }
	/* Docked: an ordinary flex/grid item; it collapses to nothing when closed while the frame keeps its size, so the content does not reflow mid-animation */
	.docked { position: static; display: flex; flex: none; box-sizing: border-box; box-shadow: none; border-radius: 0; max-width: none; max-height: none; animation: none; transition: width var(--tr-dur-move) var(--tr-ease), height var(--tr-dur-move) var(--tr-ease), border-width var(--tr-dur-move) var(--tr-ease), visibility 0s; }
	.docked[data-pos='right'] { border-width: 0 0 0 1px; }
	.docked[data-pos='left'] { border-width: 0 1px 0 0; }
	.docked[data-pos='bottom'] { border-width: 1px 0 0; }
	.docked[data-pos='right'], .docked[data-pos='left'] { width: var(--w, 420px); height: auto; align-self: stretch; }
	.docked[data-pos='bottom'] { width: 100%; height: var(--h, 320px); }
	.docked .frame { flex: none; min-height: 0; }
	.docked[data-pos='right'] .frame, .docked[data-pos='left'] .frame { width: var(--w, 420px); height: auto; }
	.docked[data-pos='bottom'] .frame { width: 100%; height: var(--h, 320px); }
	.docked[data-pos='right'][data-rel-w='true'] .frame, .docked[data-pos='left'][data-rel-w='true'] .frame { width: 100%; }
	.docked[data-pos='bottom'][data-rel-h='true'] .frame { height: 100%; }
	.docked[data-open='false'] { border-width: 0; visibility: hidden; transition: width var(--tr-dur-move) var(--tr-ease), height var(--tr-dur-move) var(--tr-ease), border-width var(--tr-dur-move) var(--tr-ease), visibility 0s var(--tr-dur); }
	.docked[data-open='false'][data-pos='right'], .docked[data-open='false'][data-pos='left'] { width: 0; }
	.docked[data-open='false'][data-pos='bottom'] { height: 0; }
	header { display: flex; align-items: center; justify-content: space-between; height: var(--tr-header-h); flex: none; padding: 0 8px 0 16px; background: var(--tr-dialog-header-bg, var(--tr-surface-container)); border-bottom: 1px solid var(--tr-outline-variant); }
	h2 { margin: 0; font-size: var(--tr-text-lg); }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { flex: 1; min-height: 0; padding: 16px; overflow: auto; overscroll-behavior: contain; }
	.body[data-flush='true'] { display: flex; flex-direction: column; padding: 0; overflow: hidden; }
	footer { display: flex; justify-content: flex-end; gap: 8px; flex: none; padding: 10px 16px; background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); }
	/* Narrow screens: a modal drawer shrinks to the visual viewport (--tr-vvh / --tr-vv-top come from viewport.ts while open; 100dvh and 0 otherwise) */
	@media (max-width: 600px) {
		.tr-drawer:not(.docked) { max-height: calc(var(--tr-vvh, 100dvh) - env(safe-area-inset-top, 0px)); }
		.tr-drawer:not(.docked)[data-pos='right'], .tr-drawer:not(.docked)[data-pos='left'] { top: var(--tr-vv-top, 0px); bottom: auto; height: var(--tr-vvh, 100dvh); }
		.tr-drawer:not(.docked)[data-pos='bottom'] { bottom: max(0px, calc(100dvh - var(--tr-vvh, 100dvh) - var(--tr-vv-top, 0px))); height: min(var(--h, 320px), calc(var(--tr-vvh, 100dvh) - env(safe-area-inset-top, 0px))); }
		.tr-drawer:not(.docked) footer { padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px)); }
	}
	@keyframes in-r{ from { transform: translateX(calc(24px * var(--tr-motion-distance))); opacity: 0; } }
	@keyframes in-l { from { transform: translateX(calc(-24px * var(--tr-motion-distance))); opacity: 0; } }
	@keyframes in-b { from { transform: translateY(calc(24px * var(--tr-motion-distance))); opacity: 0; } }
</style>
