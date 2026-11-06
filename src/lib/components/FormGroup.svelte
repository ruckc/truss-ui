<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		label,
		labelFor,
		helper,
		error,
		required = false,
		inline = false,
		children
	}: { label: string; labelFor?: string; helper?: string; error?: string; required?: boolean; inline?: boolean; children: Snippet } = $props();
</script>

<div class="fg" data-inline={inline}>
	<label class="tr-label" for={labelFor}>{label}{#if required}<span class="req" aria-hidden="true"> *</span>{/if}</label>
	<div class="ctl">
		{@render children()}
		{#if error}<div class="tr-hint" data-error="true" role="alert">{error}</div>{:else if helper}<div class="tr-hint">{helper}</div>{/if}
	</div>
</div>

<style>
	.fg[data-inline='true'] { display: grid; grid-template-columns: 160px minmax(0, 1fr); gap: 12px; align-items: start; }
	.fg[data-inline='true'] .tr-label { margin: 0; padding-top: 7px; }
	.req { color: var(--tr-danger); }
</style>
