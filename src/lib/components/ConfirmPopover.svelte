<script lang="ts" module>
	/** What the `trigger` snippet spreads onto its button. */
	export type ConfirmTriggerProps = { onclick: () => void; 'aria-haspopup': 'dialog'; 'aria-expanded': boolean; 'aria-controls'?: string };
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';

	let {
		open = $bindable(false),
		message,
		confirmLabel = 'Confirm',
		cancelLabel = 'Cancel',
		intent = 'primary',
		placement = 'bottom',
		align = 'start',
		onconfirm,
		oncancel,
		trigger
	}: {
		/** Whether the question shows. Bindable. */
		open?: boolean;
		/** The question, e.g. `Delete this file?`. It is the dialog's accessible name. */
		message: string;
		confirmLabel?: string;
		cancelLabel?: string;
		/** `danger` and `warning` tint the confirm button and put focus on Cancel; `primary` focuses Confirm. */
		intent?: 'primary' | 'warning' | 'danger';
		placement?: 'top' | 'bottom' | 'left' | 'right';
		align?: 'start' | 'end';
		/** Runs on Confirm. May return a Promise: the button shows busy until it settles, then the popover closes (a rejection keeps it open). */
		onconfirm?: () => unknown;
		/** Runs when the question is dismissed with Cancel, Escape or by moving focus or the pointer away. */
		oncancel?: () => void;
		/** The control the question hangs from: `{#snippet trigger(p)}<Button {...p}>Delete</Button>{/snippet}`. */
		trigger: Snippet<[ConfirmTriggerProps]>;
	} = $props();

	const id = $props.id();
	let host = $state<HTMLSpanElement>();
	let busy = $state(false);

	const focusTrigger = () => host?.querySelector<HTMLElement>('button, a[href], [tabindex]')?.focus();
	function dismiss(refocus: boolean) {
		open = false;
		oncancel?.();
		if (refocus) focusTrigger();
	}
	async function confirm() {
		busy = true;
		try { await onconfirm?.(); } catch { busy = false; return; }
		busy = false;
		open = false;
		focusTrigger();
	}
	// Cancel is the safer first stop for a risky action; focus moves into the question when it opens
	// (the popover is shown in the top layer just after it mounts, and a hidden element cannot take focus: wait a frame)
	function focusFirst(node: HTMLElement) {
		const raf = requestAnimationFrame(() => node.querySelector<HTMLElement>(intent === 'primary' ? '[data-confirm]' : '[data-cancel]')?.focus());
		return () => cancelAnimationFrame(raf);
	}
	// Tabbing out of the question (or the trigger) leaves it behind
	function out(e: FocusEvent) {
		const to = e.relatedTarget as Node | null;
		if (to && !host?.contains(to) && !(to as Element).closest?.('[data-tr-popover]')) dismiss(false);
	}
</script>

<span class="tr-confirm" bind:this={host} onfocusout={out}>
	{@render trigger({ onclick: () => (open = !open), 'aria-haspopup': 'dialog', 'aria-expanded': open, 'aria-controls': open ? `${id}-q` : undefined })}
	<Popover bind:open fixed {placement} {align} anchor={host} onclose={dismiss}>
		<div class="q" id="{id}-q" role="dialog" aria-label={message} {@attach focusFirst}>
			<p class="msg">{message}</p>
			<div class="actions">
				<Button variant="minimal" intent="neutral" size="sm" data-cancel disabled={busy} onclick={() => dismiss(true)}>{cancelLabel}</Button>
				<Button variant="filled" intent={intent} size="sm" data-confirm loading={busy} onclick={confirm}>{confirmLabel}</Button>
			</div>
		</div>
	</Popover>
</span>

<style>
	.tr-confirm { display: inline-flex; }
	.q { display: flex; flex-direction: column; gap: 10px; padding: 12px; max-width: 280px; }
	.msg { margin: 0; font-size: var(--tr-text-sm); color: var(--tr-on-surface); }
	.actions { display: flex; justify-content: flex-end; gap: 6px; }
</style>
