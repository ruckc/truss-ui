<script lang="ts">
	import type { Snippet } from 'svelte';
	import TooltipTip from './TooltipTip.svelte';
	import { registerTip, hoverGate } from '../tipguard.js';
	import { ariaKeyShortcuts } from '../keys.js';
	import { consumeEscape } from '../popover.js';
	import { touchGuard, longPress } from '../tip.js';

	let {
		text,
		content,
		shortcut,
		placement = 'top',
		delay = 350,
		block = false,
		children
	}: {
		/** Plain-text hint. Optional when `content` or `shortcut` is given. */
		text?: string;
		/** Rich (non-interactive) content shown in the tip; the tip is `pointer-events: none`, so put no links or buttons in it. */
		content?: Snippet;
		/** A key combination (`mod+k`, `g h`) shown as keys inside the tip, so it is part of the accessible description. `mod` is ⌘ on Apple platforms and Ctrl elsewhere. */
		shortcut?: string;
		placement?: 'top' | 'bottom' | 'left' | 'right';
		/** ms before showing on hover (focus shows immediately). A tap on a touch screen never opens the tip (a long-press does); keyboard focus still does. */
		delay?: number;
		/** Fill the width of the container (a full-width menu row) instead of shrinking to the content. */
		block?: boolean;
		children: Snippet;
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let host = $state<HTMLSpanElement>();
	let timer: ReturnType<typeof setTimeout>;

	// not on a control that went inert meanwhile: a collapsed sidebar rail item whose focus just opened the peek over it (its tip would linger there and take the first Escape)
	const show = (now = false) => { clearTimeout(timer); timer = setTimeout(() => { if (!host!.closest('[inert]')) open = true; }, now ? 0 : delay); };
	let press: ReturnType<typeof longPress> | undefined;
	const hide = () => { clearTimeout(timer); press?.reset(); open = false; };
	$effect(() => () => clearTimeout(timer));
	// a tap on a touch screen emulates hover and focuses the control; the tip would cover what the tap did, so touch never opens it
	const touch = touchGuard(hide);
	const gate = hoverGate(() => show());
	$effect(() => touch.dispose);
	$effect(() => registerTip(hide));
	// a touch held ~500 ms shows it (the finger lifting hides it after a short delay), and the click after that is swallowed
	$effect(() => {
		press = longPress(host!, () => (open = true), hide);
		return () => { press?.dispose(); press = undefined; };
	});

	// expose the shortcut to assistive tech on the wrapped control
	$effect(() => {
		const el = host?.firstElementChild;
		const v = shortcut ? ariaKeyShortcuts(shortcut) : undefined;
		if (!el || !v || el.hasAttribute('aria-keyshortcuts')) return;
		el.setAttribute('aria-keyshortcuts', v);
		return () => el.removeAttribute('aria-keyshortcuts');
	});
</script>

<!-- Escape closes an open tip (and is consumed), and also cancels one still waiting out its delay, which would otherwise open afterwards (not consumed: nothing visible closed) -->
<svelte:window onkeydown={(e) => { touch.key(); if (e.key !== 'Escape') return; if (open) { consumeEscape(e); hide(); } else clearTimeout(timer); }} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span class="host" bind:this={host} onpointerenter={(e) => { if (!touch.ignores(e) && gate.enter()) show(); }} onpointermove={gate.move} onpointerleave={(e) => { gate.leave(); if (e.pointerType !== 'touch') hide(); }} onfocusin={() => { if (!touch.ignoresFocus(host!)) show(true); }} onfocusout={hide} onpointerdown={(e) => { touch.down(e); hide(); }} aria-describedby={open ? id : undefined} data-block={block || undefined}>
	{@render children()}
</span>
{#if open}
	<TooltipTip anchor={host!} {id} {text} {content} {shortcut} {placement} />
{/if}

<style>
	.host { display: inline-flex; }
	.host[data-block] { display: flex; width: 100%; }
	.host[data-block] > :global(*) { flex: 1 1 auto; min-width: 0; }
</style>
