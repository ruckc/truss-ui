<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import Kbd from './Kbd.svelte';
	import { ensureId } from '../popover.js';

	/** The floating bubble behind Tooltip and Button's `shortcut`: positions itself beside `anchor`, flipping to stay on screen. */
	let {
		anchor,
		id,
		text,
		content,
		shortcut,
		textHidden = false,
		placement = 'top'
	}: {
		anchor: HTMLElement;
		id: string;
		text?: string;
		content?: Snippet;
		shortcut?: string;
		/** `text` repeats the anchor's accessible name. With a `shortcut` it is hidden from assistive tech, so the description built from the tip reads only the keys; without one the tip is not referenced by `aria-describedby` and keeps its text, which is the tooltip's accessible name (a `role="tooltip"` with no name fails axe `aria-tooltip-name`). */
		textHidden?: boolean;
		placement?: 'top' | 'bottom' | 'left' | 'right';
	} = $props();

	let ready = $state(false);
	let x = $state(0);
	let y = $state(0);
	let tip = $state<HTMLDivElement>();
	let owner = $state<string>();

	$effect(() => {
		// `bind:this` is always set before effects run, so `tip` exists here
		owner = ensureId(anchor, `${id}-anchor`);
		const r = anchor.getBoundingClientRect();
		const t = tip!.getBoundingClientRect();
		let p = placement;
		if (p === 'top' && r.top < t.height + 10) p = 'bottom';
		else if (p === 'bottom' && r.bottom + t.height + 10 > innerHeight) p = 'top';
		else if (p === 'left' && r.left < t.width + 10) p = 'right';
		else if (p === 'right' && r.right + t.width + 10 > innerWidth) p = 'left';
		const cx = r.left + r.width / 2 - t.width / 2, cy = r.top + r.height / 2 - t.height / 2;
		const pos = { top: [cx, r.top - t.height - 6], bottom: [cx, r.bottom + 6], left: [r.left - t.width - 6, cy], right: [r.right + 6, cy] }[p];
		x = Math.min(Math.max(4, pos[0]), innerWidth - t.width - 4);
		y = Math.max(4, pos[1]);
		ready = true;
	});
</script>

<div class="tip" role="tooltip" {id} data-tr-popover data-tr-owner={owner} bind:this={tip} {@attach cssvars(() => ({ 'left': `${x}px` }))} {@attach cssvars(() => ({ 'top': `${y}px` }))} data-ready={ready}>
	{#if text}<span class="txt" aria-hidden={(textHidden && !!shortcut) || undefined}>{text}</span>{/if}
	{#if content}<span class="rich">{@render content()}</span>{/if}
	{#if shortcut}<Kbd keys={shortcut} />{/if}
</div>

<style>
	.tip {
		position: fixed; z-index: 200; max-width: 260px; padding: 4px 8px; pointer-events: none; visibility: hidden;
		display: flex; align-items: center; flex-wrap: wrap; gap: 4px 8px;
		background: var(--tr-on-surface); color: var(--tr-surface); border-radius: var(--tr-radius-tooltip, var(--tr-radius-sm));
		font: 500 var(--tr-text-sm) / 1.35 var(--tr-font-sans); box-shadow: var(--tr-elevation-2);
	}
	.tip[data-ready='true'] { visibility: visible; animation: fade var(--tr-dur-fast) var(--tr-ease); }
	/* while a touch long-press is pending or showing its tip: no native callout or text selection on the pressed control */
	:global([data-tr-pressing]) { -webkit-touch-callout: none; user-select: none; -webkit-user-select: none; }
	@keyframes fade { from { opacity: 0; } }
</style>
