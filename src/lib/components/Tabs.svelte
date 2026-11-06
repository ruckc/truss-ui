<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { IconName } from '../icons/paths.js';

	let {
		tabs,
		value = $bindable(),
		panel,
		label = 'Sections',
		variant = 'line'
	}: {
		tabs: { id: string; label: string; icon?: IconName; disabled?: boolean }[];
		value?: string;
		/** Rendered for the active tab only (lazy). */
		panel: Snippet<[id: string]>;
		label?: string;
		variant?: 'line' | 'pill';
	} = $props();

	const uid = $props.id();
	const current = $derived(value ?? tabs.find((t) => !t.disabled)?.id);
	let list: HTMLDivElement;

	function onKey(e: KeyboardEvent) {
		const btns = [...list.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')];
		const i = btns.indexOf(document.activeElement as HTMLButtonElement);
		const to = e.key === 'ArrowRight' ? (i + 1) % btns.length : e.key === 'ArrowLeft' ? (i - 1 + btns.length) % btns.length : e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1 : -1;
		if (to < 0) return;
		e.preventDefault();
		btns[to].focus();
		value = btns[to].dataset.id; // automatic activation
	}
</script>

<div class="tabs" data-variant={variant}>
	<!-- svelte-ignore a11y_interactive_supports_focus -->
	<div class="list" role="tablist" aria-label={label} bind:this={list} onkeydown={onKey}>
		{#each tabs as t (t.id)}
			<button
				type="button" role="tab" id="{uid}-tab-{t.id}" data-id={t.id} disabled={t.disabled}
				aria-selected={t.id === current} aria-controls="{uid}-panel-{t.id}" tabindex={t.id === current ? 0 : -1}
				onclick={() => (value = t.id)}
			>
				{#if t.icon}<Icon name={t.icon} />{/if}{t.label}
			</button>
		{/each}
	</div>
	{#if current}
		<div class="panel" role="tabpanel" id="{uid}-panel-{current}" aria-labelledby="{uid}-tab-{current}" tabindex="0">
			{@render panel(current)}
		</div>
	{/if}
</div>

<style>
	.list { display: flex; gap: 2px; border-bottom: 1px solid var(--tr-outline-variant); overflow-x: auto; }
	button {
		position: relative; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border: 0; background: none;
		color: var(--tr-on-surface-variant); font: 600 var(--tr-text-md) var(--tr-font-sans); white-space: nowrap; cursor: pointer;
		border-radius: var(--tr-radius-sm) var(--tr-radius-sm) 0 0; transition: background-color var(--tr-dur) var(--tr-ease), color var(--tr-dur) var(--tr-ease);
	}
	button:hover:not(:disabled) { background: var(--tr-surface-container-high); color: var(--tr-on-surface); }
	button:disabled { opacity: 0.45; cursor: not-allowed; }
	button:focus-visible { outline: none; box-shadow: inset 0 0 0 2px var(--tr-primary); }
	button[aria-selected='true'] { color: var(--tr-primary); }
	button[aria-selected='true']::after { content: ''; position: absolute; left: 8px; right: 8px; bottom: -1px; height: 3px; border-radius: 3px 3px 0 0; background: var(--tr-primary); }
	.panel { padding: 16px 4px; outline: none; }
	.panel:focus-visible { box-shadow: var(--tr-focus-ring); border-radius: var(--tr-radius-sm); }
	[data-variant='pill'] .list { border: 0; gap: 4px; }
	[data-variant='pill'] button { height: var(--tr-control-h); border-radius: var(--tr-radius-pill); }
	[data-variant='pill'] button[aria-selected='true'] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	[data-variant='pill'] button[aria-selected='true']::after { display: none; }
</style>
