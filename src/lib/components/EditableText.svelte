<script module lang="ts">
	export type EditableTextLabels = {
		/** Placeholder shown while the text is empty (when no `placeholder` is given). */
		placeholder: string;
		/** Accessible name of the field (when no `label` is given). */
		label: string;
		/** Accessible name of the button in view mode, from the field's name and the shown text. */
		view: (label: string, text: string) => string;
	};
	const DEFAULTS: EditableTextLabels = { placeholder: 'Click to edit', label: 'Edit text', view: (l, t) => `${l}: ${t}` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { tick } from 'svelte';
	import Icon from '../icons/Icon.svelte';

	let {
		value = $bindable(''),
		placeholder,
		multiline = false,
		selectAll = true,
		disabled = false,
		label,
		affordance = 'icon',
		onconfirm,
		labels
	}: {
		value?: string;
		placeholder?: string;
		/** Enter inserts a newline; Ctrl/⌘+Enter commits. */
		multiline?: boolean;
		selectAll?: boolean;
		disabled?: boolean;
		/** Accessible name of the edit control. */
		label?: string;
		/**
		 * What marks the text as editable while at rest (visible without hover, so it works on touch). `'icon'` (default): a small pencil
		 * after the text, subtle until hover or focus. `'underline'`: a dotted underline under the text. `'none'`: nothing at rest (the pencil only
		 * appears on hover or focus). Not shown when `disabled`. The pencil is decorative (`aria-hidden`); the button's name and role are unchanged.
		 */
		affordance?: 'icon' | 'underline' | 'none';
		onconfirm?: (value: string) => void;
			/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<EditableTextLabels>;
	} = $props();
	const L = useLabels('EditableText', DEFAULTS, () => labels);
	const ph = $derived(placeholder ?? L.placeholder);
	const name = $derived(label ?? L.label);

	let editing = $state(false);
	let draft = $state('');
	let field = $state<HTMLInputElement | HTMLTextAreaElement>();

	const viewLabel = $derived(L.view(name, value || ph));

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
		<textarea class="ed" bind:this={field} bind:value={draft} rows="3" aria-label={name} onkeydown={onKey} onblur={commit}></textarea>
	{:else}
		<input class="ed" bind:this={field} bind:value={draft} aria-label={name} onkeydown={onKey} onblur={commit} />
	{/if}
{:else}
	<button type="button" class="view" data-affordance={affordance} {disabled} aria-label={viewLabel} onclick={start}>
		<span class="tx" data-empty={!value}>{value || ph}</span>
		{#if !disabled && affordance !== 'underline'}<Icon name="edit" />{/if}
	</button>
{/if}

<style>
	.view { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: calc(var(--tr-control-h) - 4px); padding: 0 6px; margin: 0 -6px; border: 0; border-radius: var(--tr-radius-sm); background: none; color: inherit; font: inherit; text-align: left; cursor: text; }
	.view:disabled { cursor: default; }
	.view:hover:not(:disabled) { background: var(--tr-surface-container-high); }
	.view:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.view :global(svg) { opacity: 0; color: var(--tr-on-surface-variant); flex: none; transition: opacity var(--tr-dur) var(--tr-ease); }
	.view[data-affordance='icon'] :global(svg) { opacity: 0.45; }
	.view:hover :global(svg), .view:focus-visible :global(svg) { opacity: 1 }
	.view[data-affordance='underline']:not(:disabled) .tx { text-decoration: underline dotted; text-decoration-color: var(--tr-outline); text-underline-offset: 3px; }
	.tx { white-space: pre-wrap; overflow-wrap: break-word; }
	.tx[data-empty='true'] { color: var(--tr-placeholder); font-style: italic; }
	.ed { width: 100%; min-height: calc(var(--tr-control-h) - 4px); padding: 2px 6px; margin: 0 -6px; box-sizing: content-box; border: 1px solid var(--tr-primary); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container); color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); outline: none; box-shadow: inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring); }
	textarea.ed { resize: vertical; line-height: 1.4; }
</style>
