<script module lang="ts">
	export type DialogLabels = {
		/** Accessible name of the header close (X) button. */
		close: string;
	};
	const DEFAULTS: DialogLabels = { close: 'Close dialog' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { setPageNav } from '../page-nav.js';
	import { csstext } from '../cssvars.js';
	import { scrollFocus } from '../scrollfocus.js';
	import type { Snippet } from 'svelte';
	import type { HTMLDialogAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { consumeEscape, escapeConsumed } from '../popover.js';
	import { openModal, closeModal } from '../env.js';
	import { trackOverlay } from '../viewport.js';
	setPageNav(null); // a Page inside does not inherit the layout's nav line

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, ...) is forwarded to the `<dialog>` element itself. */
	let {
		open = $bindable(false),
		title,
		alert = false,
		size = 'md',
		width,
		children,
		footer,
		onclose,
		closable = true,
		closeOnBackdrop = true,
		closeOnEscape = true,
		beforeclose,
		labels,
		class: cls,
		style: userStyle,
		...rest
	}: {
		open?: boolean;
		title: string;
		/** Use role=alertdialog (confirmations that need a response). */
		alert?: boolean;
		/** `xl` is 1100px; `full` fills the viewport (width and height) minus a margin, for previews. Every width is capped to the viewport. */
		size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
		/** Any CSS width (`"900px"`, `"60vw"`); overrides the width `size` gives (a `full` dialog keeps its height). Still capped to the viewport. */
		width?: string;
		children: Snippet;
		footer?: Snippet;
		onclose?: () => void;
		/** Show the header close (X) button. Default true. Hide it for an `alert` dialog whose footer carries explicit actions. */
		closable?: boolean;
		/** Whether a click on the backdrop closes the dialog. Default true. */
		closeOnBackdrop?: boolean;
		/** Whether Escape closes the dialog. Default true. Either way the Escape is used up by the dialog, so a Drawer or Shell sheet underneath stays open (see `consumeEscape`). */
		closeOnEscape?: boolean;
		/** Asked before the user closes the dialog (Escape, the close button, a backdrop click): return `false` to veto it and keep the dialog open (no flicker, `open` stays true). Not asked when the owner sets `open = false` itself. */
		beforeclose?: (reason: 'escape' | 'backdrop' | 'close-button') => boolean | void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DialogLabels>;
	} & Omit<HTMLDialogAttributes, 'open' | 'title' | 'children' | 'role' | 'onclose' | 'onclick'> = $props();

	const L = useLabels('Dialog', DEFAULTS, () => labels);
	let el: HTMLDialogElement;
	const uid = $props.id();
	const sty = $derived([width && `--w:${width}`, userStyle].filter(Boolean).join(';') || undefined);

	/** A user-initiated close: the `beforeclose` veto is asked first. */
	function requestClose(reason: 'escape' | 'backdrop' | 'close-button') {
		if (beforeclose?.(reason) !== false) open = false;
	}

	// Escape: the browser closes a modal dialog itself (a `cancel` event, then `close`), and that native path must stay for
	// the allowed case so layers around the dialog see the same sequence as before. A veto or `closeOnEscape={false}` is
	// enforced on the keydown, because a native close that was cancelled once cannot be cancelled again without a user
	// activation. Without native modal support (jsdom) the keydown closes the dialog itself. The keydown is always marked as
	// used up, so a docked Drawer or Shell sheet around the dialog stays open; a layer inside the dialog (a Select listbox)
	// that already used the Escape is left alone.
	let nativeClose = false;
	$effect(() => {
		const onkey = (e: KeyboardEvent) => {
			if (e.key !== 'Escape' || escapeConsumed(e)) return;
			if (!closeOnEscape || beforeclose?.('escape') === false) {
				consumeEscape(e);
			} else if (typeof el.showModal === 'function') {
				consumeEscape(e, true);
				nativeClose = true;
				setTimeout(() => (nativeClose = false));
			} else {
				consumeEscape(e);
				open = false;
			}
		};
		el.addEventListener('keydown', onkey);
		return () => el.removeEventListener('keydown', onkey);
	});

	$effect(() => {
		if (open && !el.open) openModal(el);
		else if (!open && el.open) closeModal(el);
	});

	// while open: follow the visual viewport (on-screen keyboard) and keep the focused control visible
	$effect(() => (open ? trackOverlay(el) : undefined));
</script>

<!-- `close` fires asynchronously: when the dialog was reopened meanwhile, the event is stale and must not close it again -->
<dialog
	bind:this={el}
	class={['tr-dialog', cls]}
	{...rest}
	role={alert ? 'alertdialog' : undefined}
	data-size={size}
	{@attach csstext(() => sty)}
	aria-labelledby="{uid}-title"
	onclose={() => { if (el?.open) return; open = false; onclose?.(); }}
	oncancel={(e) => { if (nativeClose) nativeClose = false; else if (!closeOnEscape || beforeclose?.('escape') === false) e.preventDefault(); }}
	onclick={(e) => { if (e.target === el && closeOnBackdrop) requestClose('backdrop'); }}
>
	<div class="frame">
		<header>
			<h2 id="{uid}-title">{title}</h2>
			{#if closable}<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={L.close} onclick={() => requestClose('close-button')} />{/if}
		</header>
		<div class="body" {@attach scrollFocus(() => ({ labelledby: `${uid}-title` }))}>{@render children()}</div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</dialog>

<style>
	.tr-dialog {
		max-width: none;
		width: min(var(--w, 480px), calc(100vw - 32px)); max-height: calc(100vh - 64px);
		padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-dialog, var(--tr-radius-lg));
		background: var(--tr-overlay-bg, var(--tr-surface-container-low)); color: var(--tr-on-surface);
		box-shadow: var(--tr-elevation-4); overflow: hidden;
	}
	.tr-dialog[data-size='sm'] { --w: 360px; }
	.tr-dialog[data-size='lg'] { --w: 720px; }
	.tr-dialog[data-size='xl'] { --w: 1100px; }
	.tr-dialog[data-size='full'] { --w: 100vw; height: calc(100vh - 64px); }
	.tr-dialog[data-size='full'] .frame { height: 100%; }
	.tr-dialog[data-size='full'] .body { flex: 1; min-height: 0; }
	.tr-dialog[open] { animation: pop var(--tr-dialog-enter-dur, var(--tr-dur)) var(--tr-dialog-enter-ease, var(--tr-ease)); }
	.tr-dialog::backdrop { background: var(--tr-scrim); backdrop-filter: blur(4px); }
	.frame { display: flex; flex-direction: column; max-height: var(--tr-max-h, calc(100vh - 64px)); }
	/* Blueprint-style hard divisions between header / body / footer */
	header { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: var(--tr-header-h); padding: 0 8px 0 16px; background: var(--tr-dialog-header-bg, var(--tr-surface-container)); border-bottom: 1px solid var(--tr-outline-variant); }
	h2 { margin: 0; font-size: var(--tr-text-lg); font-weight: var(--tr-display-weight, 600); font-variation-settings: var(--tr-display-axes, normal); }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { padding: 16px; overflow: auto; overscroll-behavior: contain; }
	footer { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); }
	/* Narrow screens: sit inside the visual viewport (--tr-vvh / --tr-vv-top come from viewport.ts while open; 100dvh and 0 otherwise), so the on-screen keyboard does not cover the dialog */
	@media (max-width: 600px) {
		.tr-dialog {
			--tr-max-h: calc(var(--tr-vvh, 100dvh) - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px));
			inset: var(--tr-vv-top, 0px) 0 max(0px, calc(100dvh - var(--tr-vvh, 100dvh) - var(--tr-vv-top, 0px))) 0;
			margin: auto; height: fit-content; max-height: var(--tr-max-h);
		}
		.tr-dialog[data-size='full'] { height: var(--tr-max-h); }
		footer { padding-bottom: calc(10px + env(safe-area-inset-bottom, 0px)); }
	}
	@keyframes pop { from { opacity: 0; transform: translateY(calc(var(--tr-dialog-enter-y, 8px) * var(--tr-motion-distance))) scale(calc(1 - var(--tr-dialog-enter-scale, 0.02) * var(--tr-motion-distance))); } }
</style>
