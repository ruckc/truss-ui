<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * Joins controls into one seamless unit: shared 1px borders, corner radii only on the outer ends, focus raised above
	 * neighbours. Put almost any input inside — Input, NumberInput, Select, Combobox, MultiSelect, TagInput, Textarea,
	 * DatePicker, TimePicker, DateRangePicker, DateTimePicker, DurationInput, ColorPicker, SegmentedControl, Button,
	 * SplitButton, MenuButton — plus <InputAddon> for static text or icons.
	 *
	 * Give the *group* the label/hint/error, not the individual controls (their own labels would break the alignment).
	 * Inputs share the free space; give a child a fixed width by wrapping it, e.g. `<div style="width: 120px">`.
	 */
	let {
		label,
		hint,
		error,
		size = 'md',
		vertical = false,
		disabled = false,
		children
	}: {
		label?: string;
		hint?: string;
		error?: string;
		/** Sets the height of every default-sized control inside. */
		size?: 'sm' | 'md' | 'lg';
		/** Stack the controls instead of lining them up. */
		vertical?: boolean;
		/** Disables every control inside. */
		disabled?: boolean;
		children: Snippet;
	} = $props();

	const id = $props.id();
</script>

<div class="tr-field ig-wrap">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<fieldset class="ig" {disabled} data-size={size} data-vertical={vertical} data-invalid={!!error} data-disabled={disabled} aria-labelledby={label ? `${id}-label` : undefined} aria-describedby={error || hint ? `${id}-msg` : undefined}>
		{@render children()}
	</fieldset>
	{#if error || hint}<div class="tr-hint" id="{id}-msg" data-error={!!error}>{error ?? hint}</div>{/if}
</div>

<style>
	.ig { display: flex; align-items: flex-start; min-width: 0; margin: 0; padding: 0; border: 0; }
	.ig[data-vertical='true'] { flex-direction: column; align-items: stretch; }
	.ig[data-size='sm'] { --tr-control-h: 24px; font-size: var(--tr-text-sm); }
	.ig[data-size='lg'] { --tr-control-h: 40px; font-size: var(--tr-text-lg); }
	.ig[data-disabled='true'] { opacity: 0.55; pointer-events: none; }

	/* items: inputs share space, everything else is its natural size */
	.ig > :global(*) { flex: 0 0 auto; min-width: 0; position: relative; }
	.ig > :global(.tr-field), .ig > :global(.tr-grow) { flex: 1 1 0; }
	.ig[data-vertical='true'] > :global(*) { flex: none; }

	/* overlap the shared border by 1px, lift whatever has focus/hover so its ring and popovers sit on top */
	.ig:not([data-vertical='true']) > :global(* + *) { margin-left: -1px; }
	.ig[data-vertical='true'] > :global(* + *) { margin-top: -1px; }
	.ig > :global(*:hover) { z-index: 1; }
	.ig > :global(*:focus-within) { z-index: 3; }

	/* square the inner corners of the visible boxes: a box is either inside the child (inputs, selects) or the child itself (buttons, addons) */
	.ig:not([data-vertical='true']) > :global(*:not(:first-child) :where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg)), .ig:not([data-vertical='true']) > :global(:where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg):not(:first-child)) { border-top-left-radius: 0; border-bottom-left-radius: 0; }
	.ig:not([data-vertical='true']) > :global(*:not(:last-child) :where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg)), .ig:not([data-vertical='true']) > :global(:where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg):not(:last-child)) { border-top-right-radius: 0; border-bottom-right-radius: 0; }
	.ig[data-vertical='true'] > :global(*:not(:first-child) :where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg)), .ig[data-vertical='true'] > :global(:where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg):not(:first-child)) { border-top-left-radius: 0; border-top-right-radius: 0; }
	.ig[data-vertical='true'] > :global(*:not(:last-child) :where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg)), .ig[data-vertical='true'] > :global(:where(.tr-control, .control, .trigger, .tr-btn, .addon, .seg):not(:last-child)) { border-bottom-left-radius: 0; border-bottom-right-radius: 0; }
	/* group-level error colours every box */
	.ig[data-invalid='true'] :global(:where(.tr-control, .control, .trigger, .addon)) { border-color: var(--tr-danger); }
</style>
