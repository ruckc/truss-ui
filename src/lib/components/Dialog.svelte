<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLDialogAttributes } from 'svelte/elements';
	import Button from './Button.svelte';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, ...) is forwarded to the `<dialog>` element itself. */
	let {
		open = $bindable(false),
		title,
		alert = false,
		size = 'md',
		children,
		footer,
		onclose,
		class: cls,
		...rest
	}: {
		open?: boolean;
		title: string;
		/** Use role=alertdialog (confirmations that need a response). */
		alert?: boolean;
		size?: 'sm' | 'md' | 'lg';
		children: Snippet;
		footer?: Snippet;
		onclose?: () => void;
	} & Omit<HTMLDialogAttributes, 'open' | 'title' | 'children' | 'role' | 'onclose' | 'onclick'> = $props();

	let el: HTMLDialogElement;
	const uid = $props.id();

	$effect(() => {
		if (open && !el.open) el.showModal();
		else if (!open && el.open) el.close();
	});
</script>

<!-- `close` fires asynchronously: when the dialog was reopened meanwhile, the event is stale and must not close it again -->
<dialog
	bind:this={el}
	class={['tr-dialog', cls]}
	{...rest}
	role={alert ? 'alertdialog' : undefined}
	data-size={size}
	aria-labelledby="{uid}-title"
	onclose={() => { if (el?.open) return; open = false; onclose?.(); }}
	onclick={(e) => e.target === el && (open = false)}
>
	<div class="frame">
		<header>
			<h2 id="{uid}-title">{title}</h2>
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label="Close dialog" onclick={() => (open = false)} />
		</header>
		<div class="body">{@render children()}</div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</dialog>

<style>
	.tr-dialog {
		width: min(var(--w, 480px), calc(100vw - 32px)); max-height: calc(100vh - 64px);
		padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-lg);
		background: var(--tr-surface-container-low); color: var(--tr-on-surface);
		box-shadow: var(--tr-elevation-4); overflow: hidden;
	}
	.tr-dialog[data-size='sm'] { --w: 360px; }
	.tr-dialog[data-size='lg'] { --w: 720px; }
	.tr-dialog[open] { animation: pop var(--tr-dur) var(--tr-ease); }
	.tr-dialog::backdrop { background: var(--tr-scrim); backdrop-filter: blur(4px); }
	.frame { display: flex; flex-direction: column; max-height: calc(100vh - 64px); }
	/* Blueprint-style hard divisions between header / body / footer */
	header { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 44px; padding: 0 8px 0 16px; background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); }
	h2 { margin: 0; font-size: var(--tr-text-lg); font-weight: 600; }
	.body { padding: 16px; overflow: auto; }
	footer { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); }
	@keyframes pop { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
</style>
