<script lang="ts">
	import type { HTMLFieldsetAttributes } from 'svelte/elements';
	let {
		options,
		value = $bindable(),
		label,
		orientation = 'vertical',
		disabled = false,
		...rest
	}: {
		/** `attrs` are spread onto that option's native radio input (e.g. `data-testid`). */
		options: { value: string; label: string; disabled?: boolean; attrs?: Record<string, string> }[];
		value?: string;
		label?: string;
		orientation?: 'vertical' | 'horizontal';
		disabled?: boolean;
	} & Omit<HTMLFieldsetAttributes, 'children' | 'disabled'> = $props(); // other attributes (`data-testid`, `id`, ...) go to the `<fieldset>`
	const name = $props.id();
</script>

<fieldset {...rest} class="rg" data-orientation={orientation} {disabled}>
	{#if label}<legend class="tr-label">{label}</legend>{/if}
	{#each options as o (o.value)}
		<label class="opt" data-disabled={o.disabled || disabled}>
			<!-- a template literal is known to be a string, so Svelte adds no unreachable `?? ''` fallback to `value` -->
			<input {...o.attrs} type="radio" class="native" {name} value={`${o.value}`} bind:group={value} disabled={o.disabled} />
			<span class="dot"></span>{o.label}
		</label>
	{/each}
</fieldset>

<style>
	.rg { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
	.rg[data-orientation='horizontal'] { flex-flow: row wrap; gap: 4px 16px; }
	.rg legend { padding: 0; }
	.opt { position: relative; display: inline-flex; align-items: center; gap: 8px; min-height: var(--tr-control-h-sm); cursor: pointer; }
	.opt[data-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	/* Transparent overlay on the dot: focusable and clickable (see Checkbox). */
	.native { position: absolute; z-index: 1; left: 0; top: 50%; transform: translateY(-50%); width: 18px; height: 18px; margin: 0; padding: 0; opacity: 0; cursor: inherit; }
	.dot { flex: none; width: 18px; height: 18px; border: 1px solid var(--tr-outline); border-radius: 50%; background: var(--tr-surface-container-low); display: grid; place-items: center; transition: box-shadow var(--tr-dur) var(--tr-ease); }
	.dot::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--tr-primary); transform: scale(0); transition: transform var(--tr-dur-fast) var(--tr-ease); }
	input:checked + .dot { border-color: var(--tr-primary); }
	input:checked + .dot::after { transform: scale(1); }
	input:focus-visible + .dot { box-shadow: var(--tr-focus-ring); }
</style>
