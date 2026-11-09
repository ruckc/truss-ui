<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLDialogAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { consumeEscape } from '../popover.js';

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
	} & Omit<HTMLDialogAttributes, 'open' | 'title' | 'children' | 'role' | 'onclose' | 'onclick'> = $props();

	let el: HTMLDialogElement;
	const uid = $props.id();
	const sty = $derived([width && `--w:${width}`, userStyle].filter(Boolean).join(';') || undefined);

	// the browser closes a modal dialog on Escape itself, so the keydown stays uncancelled but is marked as used up:
	// a docked Drawer or Shell sheet that contains the dialog must not close as well
	$effect(() => {
		const onkey = (e: KeyboardEvent) => { if (e.key === 'Escape') consumeEscape(e, true); };
		el.addEventListener('keydown', onkey);
		return () => el.removeEventListener('keydown', onkey);
	});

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
	style={sty}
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
		max-width: none;
		width: min(var(--w, 480px), calc(100vw - 32px)); max-height: calc(100vh - 64px);
		padding: 0; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-lg);
		background: var(--tr-surface-container-low); color: var(--tr-on-surface);
		box-shadow: var(--tr-elevation-4); overflow: hidden;
	}
	.tr-dialog[data-size='sm'] { --w: 360px; }
	.tr-dialog[data-size='lg'] { --w: 720px; }
	.tr-dialog[data-size='xl'] { --w: 1100px; }
	.tr-dialog[data-size='full'] { --w: 100vw; height: calc(100vh - 64px); }
	.tr-dialog[data-size='full'] .frame { height: 100%; }
	.tr-dialog[data-size='full'] .body { flex: 1; min-height: 0; }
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
