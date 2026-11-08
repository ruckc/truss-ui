<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, `name`, `tabindex`, ...) is forwarded to the native `<input type="checkbox">`, not to the wrapping label. */
	let {
		checked = $bindable(false),
		indeterminate = false,
		disabled = false,
		hint,
		label,
		description,
		onchange,
		oncheckedchange,
		children,
		...rest
	}: { checked?: boolean; indeterminate?: boolean; disabled?: boolean; hint?: string; /** Bold-ish text beside the box (rendered before `children`). */ label?: string; /** Muted secondary line under the label, linked to the checkbox with `aria-describedby`. */ description?: string; /** The native change event (unchanged). Read the state with `e.currentTarget.checked`. */ onchange?: (e: Event & { currentTarget: HTMLInputElement }) => void; /** Value form of `onchange`: called with the new `checked` state after the user toggles. Not called for programmatic changes. */ oncheckedchange?: (checked: boolean) => void; children?: Snippet } & Omit<HTMLInputAttributes, 'checked' | 'indeterminate' | 'disabled' | 'type' | 'onchange' | 'children' | 'bind:checked'> = $props();

	// bound before any effect runs (bind:this is set during mount), so no null guard is needed
	let el: HTMLInputElement;
	const id = $props.id();
	/** Our description link, appended to any `aria-describedby` the caller passed. */
	const describedBy = $derived([rest['aria-describedby'], description ? `${id}-desc` : undefined].filter(Boolean).join(' ') || undefined);
	$effect(() => { el.indeterminate = indeterminate; });
</script>

<label class="cb" data-disabled={disabled}>
	<input bind:this={el} type="checkbox" class="native" bind:checked {disabled} onchange={(e) => { onchange?.(e); oncheckedchange?.(e.currentTarget.checked); }} {...rest} aria-describedby={describedBy} />
	<span class="box" data-on={checked || indeterminate}>
		{#if indeterminate}<Icon name="minus" />{:else if checked}<Icon name="tick" />{/if}
	</span>
	{#if label || description || children}
		<span class="text">{#if label}<span class="lbl">{label}</span>{/if}{#if children}{@render children()}{/if}{#if hint}<small>{hint}</small>{/if}{#if description}<small id="{id}-desc">{description}</small>{/if}</span>
	{/if}
</label>

<style>
	.cb { position: relative; display: inline-flex; align-items: flex-start; gap: 8px; min-height: var(--tr-control-h-sm); cursor: pointer; }
	.cb[data-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	/* The native input overlays the visible box (transparent, same size) so it stays focusable and clickable, which lets Playwright's check()/uncheck() work without force. */
	.native { position: absolute; z-index: 1; left: 0; top: 3px; width: 18px; height: 18px; margin: 0; padding: 0; opacity: 0; cursor: inherit; }
	.box { flex: none; display: grid; place-items: center; width: 18px; height: 18px; margin-top: 3px; border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-sm); background: var(--tr-surface-container-low); color: var(--tr-on-primary); transition: background-color var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease); }
	.box :global(svg) { width: 14px; height: 14px; }
	.cb:hover .box { background: var(--tr-surface-container-high); }
	.box[data-on='true'] { background: var(--tr-primary); border-color: var(--tr-primary); }
	input:focus-visible + .box { box-shadow: var(--tr-focus-ring); }
	.text { display: flex; flex-direction: column; padding-top: 3px; }
	.lbl { font-weight: 500; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
