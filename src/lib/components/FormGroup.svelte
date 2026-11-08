<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';

	/** Any other attribute (`data-*`, `aria-*`, `id`, `class`, ...) is forwarded to the root `<div>` that wraps the label and the control. */
	let {
		label,
		labelFor,
		helper,
		error,
		required = false,
		inline = false,
		children,
		class: cls,
		...rest
	}: { label: string; labelFor?: string; helper?: string; error?: string; required?: boolean; inline?: boolean; children: Snippet } & Omit<HTMLAttributes<HTMLDivElement>, 'children'> = $props();
</script>

<div class={['fg', cls]} {...rest} data-inline={inline}>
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
