<script lang="ts">
	import type { HTMLAttributes, HTMLTextareaAttributes } from 'svelte/elements';

	let {
		value = $bindable(''),
		label,
		hint,
		error,
		rows = 3,
		autosize = false,
		class: klass = '',
		fieldAttrs,
		...rest
	}: HTMLTextareaAttributes & { value?: string; label?: string; hint?: string; error?: string; autosize?: boolean; /** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `style`, ...). Here `class` already goes to the wrapper (added to `tr-field`) and all other attributes go to the `<textarea>`. */ fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'> } = $props();

	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	let el: HTMLTextAreaElement;

	$effect(() => {
		value;
		if (autosize && el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
	});
</script>

<div {...fieldAttrs} class={['tr-field', klass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-control" data-invalid={!!error} data-disabled={rest.disabled}>
		<textarea {...rest} {id} {rows} bind:this={el} bind:value aria-invalid={!!error || undefined} style:resize={autosize ? 'none' : 'vertical'}></textarea>
	</div>
	{#if error || hint}<div class="tr-hint" data-error={!!error}>{error ?? hint}</div>{/if}
</div>

<style>
	.tr-control { align-items: flex-start; padding: 6px 10px; }
	textarea { flex: 1; min-width: 0; padding: 0; border: 0; outline: 0; background: none; color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); line-height: 1.4; }
	textarea::placeholder { color: var(--tr-placeholder); }
</style>
