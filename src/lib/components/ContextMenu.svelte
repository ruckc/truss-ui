<script module lang="ts">
	export type ContextMenuLabels = {
		/** Accessible name of the menu. */
		menu: string;
	};
	const DEFAULTS: ContextMenuLabels = { menu: 'Context menu' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { cssvars } from '../cssvars.js';
	import type { Snippet } from 'svelte';
	import Menu from './Menu.svelte';
	import { consumeEscape } from '../popover.js';
	import type { MenuEntry } from '../types.js';

	let { items, children, label, labels }: {
		items: MenuEntry[];
		children: Snippet;
		/** Accessible name of the menu (default “Context menu”). Wins over `labels.menu`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ContextMenuLabels>;
	} = $props();
	const L = useLabels('ContextMenu', DEFAULTS, () => labels);

	let at = $state<{ x: number; y: number } | null>(null);
	let box = $state<HTMLDivElement>();
	let host: HTMLDivElement;
	const uid = $props.id();
	let opener: HTMLElement | null = null;

	function openAt(x: number, y: number) { opener = document.activeElement as HTMLElement | null; at = { x, y }; }
	function onContext(e: MouseEvent) { e.preventDefault(); openAt(e.clientX, e.clientY); }
	function onKey(e: KeyboardEvent) {
		if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
			e.preventDefault();
			const r = ((e.target as HTMLElement | null) ?? host).getBoundingClientRect();
			openAt(r.left + 16, r.top + 16);
		}
	}
	function close() { at = null; opener?.focus(); }

	// Keep the menu inside the viewport once measured
	$effect(() => {
		if (!at || !box) return;
		const r = box.getBoundingClientRect();
		if (r.right > innerWidth - 4) box.style.left = `${Math.max(4, innerWidth - r.width - 4)}px`;
		if (r.bottom > innerHeight - 4) box.style.top = `${Math.max(4, innerHeight - r.height - 4)}px`;
	});
</script>

<svelte:window
	onpointerdown={(e) => at && !box?.contains(e.target as Node) && (at = null)}
	onkeydown={(e) => { if (e.key === 'Escape' && at) { consumeEscape(e); close(); } }}
	onblur={() => (at = null)}
	onscroll={() => (at = null)}
/>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="cm" id="{uid}-host" bind:this={host} tabindex="-1" role="presentation" oncontextmenu={onContext} onkeydown={onKey}>{@render children()}</div>
{#if at}
	<div class="pop" data-tr-popover data-tr-owner="{uid}-host" bind:this={box} {@attach cssvars(() => ({ 'left': `${at?.x}px` }))} {@attach cssvars(() => ({ 'top': `${at?.y}px` }))}>
		<Menu {items} label={label ?? L.menu} autofocus onclose={close} />
	</div>
{/if}

<style>
	.cm { display: contents; }
	.pop { position: fixed; z-index: 300; background: var(--tr-overlay-bg, var(--tr-surface-container-low)); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-menu, var(--tr-radius-md)); box-shadow: var(--tr-elevation-3); }
</style>
