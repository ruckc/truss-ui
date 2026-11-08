<script lang="ts">
	import { tick } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		value = $bindable(''),
		placeholder = 'Click to edit',
		multiline = false,
		selectAll = true,
		disabled = false,
		label = 'Edit text',
		onconfirm
	}: {
		value?: string;
		placeholder?: string;
		/** Enter inserts a newline; Ctrl/⌘+Enter commits. */
		multiline?: boolean;
		selectAll?: boolean;
		disabled?: boolean;
		/** Accessible name of the edit control. */
		label?: string;
		onconfirm?: (value: string) => void;
	} = $props();

	let editing = $state(false);
	let draft = $state('');
	let field = $state<HTMLInputElement | HTMLTextAreaElement>();

	const viewLabel = $derived(`${label}: ${value || placeholder}`);

	async function start() {
		if (disabled) return;
		draft = value;
		editing = true;
		await tick();
		field?.focus();
		if (selectAll) field?.select();
	}
	function commit() {
		if (!editing) return;
		editing = false;
		if (draft !== value) { value = draft; onconfirm?.(draft); }
	}
	const cancel = () => (editing = false);
	function onKey(e: KeyboardEvent) {
		if (e.key === 'Escape') { e.preventDefault(); cancel(); }
		else if (e.key === 'Enter' && (!multiline || e.ctrlKey || e.metaKey)) { e.preventDefault(); commit(); }
	}
</script>

{#if editing}
	{#if multiline}
		<textarea class="ed" bind:this={field} bind:value={draft} rows="3" aria-label={label} onkeydown={onKey} onblur={commit}></textarea>
	{:else}
		<input class="ed" bind:this={field} bind:value={draft} aria-label={label} onkeydown={onKey} onblur={commit} />
	{/if}
{:else}
	<button type="button" class="view" {disabled} aria-label={viewLabel} onclick={start}>
		<span class="tx" data-empty={!value}>{value || placeholder}</span>
		{#if !disabled}<Icon name="edit" />{/if}
	</button>
{/if}

<style>
	.view { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: calc(var(--tr-control-h) - 4px); padding: 0 6px; margin: 0 -6px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: inherit; font: inherit; text-align: left; cursor: text; }
	.view:disabled { cursor: default; }
	.view:hover:not(:disabled) { background: var(--tr-surface-container-high); }
	.view:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.view :global(svg) { opacity: 0; color: var(--tr-on-surface-variant); flex: none; transition: opacity var(--tr-dur) var(--tr-ease); }
	.view:hover :global(svg), .view:focus-visible :global(svg) { opacity: 1; }
	.tx { white-space: pre-wrap; overflow-wrap: break-word; }
	.tx[data-empty='true'] { color: var(--tr-placeholder); font-style: italic; }
	.ed { width: 100%; min-height: calc(var(--tr-control-h) - 4px); padding: 2px 6px; margin: 0 -6px; box-sizing: content-box; border: 1px solid var(--tr-primary); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container); color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); outline: none; box-shadow: inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring); }
	textarea.ed { resize: vertical; line-height: 1.4; }
</style>
