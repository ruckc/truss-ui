<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';

	let {
		open = $bindable(false),
		title,
		position = 'right',
		size = 'md',
		children,
		footer,
		onclose
	}: {
		open?: boolean;
		title: string;
		position?: 'left' | 'right' | 'bottom';
		size?: 'sm' | 'md' | 'lg';
		children: Snippet;
		footer?: Snippet;
		onclose?: () => void;
	} = $props();

	let el: HTMLDialogElement;
	const uid = $props.id();

	$effect(() => {
		if (open && !el.open) el.showModal();
		else if (!open && el.open) el.close();
	});
</script>

<dialog
	bind:this={el} class="tr-drawer" data-pos={position} data-size={size} aria-labelledby="{uid}-t"
	onclose={() => { if (el?.open) return; open = false; onclose?.(); }}
	onclick={(e) => e.target === el && (open = false)}
>
	<div class="frame">
		<header>
			<h2 id="{uid}-t">{title}</h2>
			<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label="Close drawer" onclick={() => (open = false)} />
		</header>
		<div class="body">{@render children()}</div>
		{#if footer}<footer>{@render footer()}</footer>{/if}
	</div>
</dialog>

<style>
	.tr-drawer { margin: 0; padding: 0; border: 1px solid var(--tr-outline-variant); background: var(--tr-surface-container-low); color: var(--tr-on-surface); box-shadow: var(--tr-elevation-4); overflow: hidden; max-width: 100vw; max-height: 100vh; }
	.tr-drawer::backdrop { background: var(--tr-scrim); backdrop-filter: blur(3px); }
	.tr-drawer[data-pos='right'], .tr-drawer[data-pos='left'] { top: 0; bottom: 0; height: 100vh; width: var(--w, 420px); border-radius: var(--tr-radius-lg) 0 0 var(--tr-radius-lg); }
	.tr-drawer[data-pos='right'] { left: auto; right: 0; animation: in-r var(--tr-dur) var(--tr-ease); }
	.tr-drawer[data-pos='left'] { left: 0; right: auto; border-radius: 0 var(--tr-radius-lg) var(--tr-radius-lg) 0; animation: in-l var(--tr-dur) var(--tr-ease); }
	.tr-drawer[data-pos='bottom'] { top: auto; bottom: 0; left: 0; right: 0; width: 100vw; height: var(--h, 320px); border-radius: var(--tr-radius-lg) var(--tr-radius-lg) 0 0; animation: in-b var(--tr-dur) var(--tr-ease); }
	.tr-drawer[data-size='sm'] { --w: 320px; --h: 220px; }
	.tr-drawer[data-size='lg'] { --w: 640px; --h: 480px; }
	.frame { display: flex; flex-direction: column; height: 100%; }
	header { display: flex; align-items: center; justify-content: space-between; height: 44px; flex: none; padding: 0 8px 0 16px; background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); }
	h2 { margin: 0; font-size: var(--tr-text-lg); }
	.body { flex: 1; padding: 16px; overflow: auto; }
	footer { display: flex; justify-content: flex-end; gap: 8px; flex: none; padding: 10px 16px; background: var(--tr-surface-container); border-top: 1px solid var(--tr-outline-variant); }
	@keyframes in-r { from { transform: translateX(24px); opacity: 0; } }
	@keyframes in-l { from { transform: translateX(-24px); opacity: 0; } }
	@keyframes in-b { from { transform: translateY(24px); opacity: 0; } }
</style>
