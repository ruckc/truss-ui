<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Dialog from './Dialog.svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		open = $bindable(false),
		title,
		intent = 'primary',
		confirmLabel = 'OK',
		cancelLabel,
		onconfirm,
		oncancel,
		children
	}: {
		open?: boolean;
		title: string;
		intent?: 'primary' | 'warning' | 'danger';
		confirmLabel?: string;
		/** Omit for a single-button acknowledgement. */
		cancelLabel?: string;
		onconfirm?: () => void;
		oncancel?: () => void;
		children: Snippet;
	} = $props();
	const glyph = { primary: 'info', warning: 'warning', danger: 'error' } as const;
</script>

<Dialog bind:open {title} size="sm" alert onclose={() => {}}>
	<div class="row" data-intent={intent}>
		<span class="ic"><Icon name={glyph[intent]} size={20} /></span>
		<div>{@render children()}</div>
	</div>
	{#snippet footer()}
		{#if cancelLabel}<Button variant="minimal" intent="neutral" onclick={() => { open = false; oncancel?.(); }}>{cancelLabel}</Button>{/if}
		<Button intent={intent === 'primary' ? 'primary' : intent} onclick={() => { open = false; onconfirm?.(); }}>{confirmLabel}</Button>
	{/snippet}
</Dialog>

<style>
	.row { display: flex; gap: 12px; line-height: 1.45; }
	.ic { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.row[data-intent='warning'] .ic { background: var(--tr-warning-container); color: var(--tr-on-warning-container); }
	.row[data-intent='danger'] .ic { background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
</style>
