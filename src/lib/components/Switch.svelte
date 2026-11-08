<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLInputAttributes } from 'svelte/elements';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, `name`, ...) is forwarded to the native `<input role="switch">`, not to the wrapping label. */
	let { checked = $bindable(false), disabled = false, onchange, label, description, children, ...rest }: { checked?: boolean; disabled?: boolean; /** Bold-ish text beside the switch (rendered before `children`). */ label?: string; /** Muted secondary line under the label, linked to the switch with `aria-describedby`. */ description?: string; /** Called with the new state after the user toggles the switch. Not called for programmatic changes to `checked`. */ onchange?: (checked: boolean) => void; children?: Snippet } & Omit<HTMLInputAttributes, 'checked' | 'disabled' | 'type' | 'role' | 'onchange' | 'children' | 'bind:checked'> = $props();
	const id = $props.id();
	/** Our description link, appended to any `aria-describedby` the caller passed. */
	const describedBy = $derived([rest['aria-describedby'], description ? `${id}-desc` : undefined].filter(Boolean).join(' ') || undefined);
</script>

<label class="sw" data-disabled={disabled} data-desc={!!description}>
	<input type="checkbox" role="switch" class="native" bind:checked {disabled} onchange={(e) => onchange?.(e.currentTarget.checked)} {...rest} aria-describedby={describedBy} />
	<span class="track" data-on={checked}><span class="thumb"></span></span>
	{#if label || description || children}
		<span class="text">{#if label}<span class="lbl">{label}</span>{/if}{#if children}{@render children()}{/if}{#if description}<small id="{id}-desc">{description}</small>{/if}</span>
	{/if}
</label>

<style>
	.sw { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: var(--tr-control-h-sm); cursor: pointer; }
	.sw[data-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	.sw[data-desc='true'] { align-items: flex-start; padding-block: 3px; }
	.sw[data-desc='true'] .native { top: 3px; transform: none; }
	.sw[data-desc='true'] .track { margin-top: 3px; }
	.text { display: flex; flex-direction: column; }
	.lbl { font-weight: 500; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	/* Transparent overlay on the track: focusable and clickable (see Checkbox). */
	.native { position: absolute; z-index: 1; left: 0; top: 50%; transform: translateY(-50%); width: 32px; height: 18px; margin: 0; padding: 0; opacity: 0; cursor: inherit; }
	.track { position: relative; flex: none; width: 32px; height: 18px; border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-pill); background: var(--tr-surface-container-highest); transition: background-color var(--tr-dur) var(--tr-ease); }
	.thumb { position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; border-radius: 50%; background: var(--tr-outline); transition: transform var(--tr-dur) var(--tr-ease), background-color var(--tr-dur) var(--tr-ease); }
	.track[data-on='true'] { background: var(--tr-primary); border-color: var(--tr-primary); }
	.track[data-on='true'] .thumb { transform: translateX(14px); background: var(--tr-on-primary); }
	input:focus-visible + .track { box-shadow: var(--tr-focus-ring); }
</style>
