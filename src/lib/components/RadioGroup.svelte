<script lang="ts">
	let {
		options,
		value = $bindable(),
		label,
		orientation = 'vertical',
		disabled = false
	}: {
		options: { value: string; label: string; disabled?: boolean }[];
		value?: string;
		label?: string;
		orientation?: 'vertical' | 'horizontal';
		disabled?: boolean;
	} = $props();
	const name = $props.id();
</script>

<fieldset class="rg" data-orientation={orientation} {disabled}>
	{#if label}<legend class="tr-label">{label}</legend>{/if}
	{#each options as o (o.value)}
		<label class="opt" data-disabled={o.disabled || disabled}>
			<!-- a template literal is known to be a string, so Svelte adds no unreachable `?? ''` fallback to `value` -->
			<input type="radio" class="tr-visually-hidden" {name} value={`${o.value}`} bind:group={value} disabled={o.disabled} />
			<span class="dot"></span>{o.label}
		</label>
	{/each}
</fieldset>

<style>
	.rg { margin: 0; padding: 0; border: 0; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
	.rg[data-orientation='horizontal'] { flex-flow: row wrap; gap: 4px 16px; }
	.rg legend { padding: 0; }
	.opt { display: inline-flex; align-items: center; gap: 8px; min-height: var(--tr-control-h-sm); cursor: pointer; }
	.opt[data-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	.dot { flex: none; width: 18px; height: 18px; border: 1px solid var(--tr-outline); border-radius: 50%; background: var(--tr-surface-container-low); display: grid; place-items: center; transition: box-shadow var(--tr-dur) var(--tr-ease); }
	.dot::after { content: ''; width: 8px; height: 8px; border-radius: 50%; background: var(--tr-primary); transform: scale(0); transition: transform var(--tr-dur-fast) var(--tr-ease); }
	input:checked + .dot { border-color: var(--tr-primary); }
	input:checked + .dot::after { transform: scale(1); }
	input:focus-visible + .dot { box-shadow: var(--tr-focus-ring); }
</style>
