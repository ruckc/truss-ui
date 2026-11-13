<script lang="ts">
	import type { HTMLFieldsetAttributes } from 'svelte/elements';
	import Checkbox from './Checkbox.svelte';

	import { ariaInvalid, issueText, type FieldIssue } from '../field.js';
	let {
		options,
		value = $bindable([]),
		name,
		issues,
		multiple: _m,
		'aria-invalid': ariaInv,
		type: _t,
		label,
		description,
		error,
		orientation = 'vertical',
		disabled = false,
		class: klass = '',
		...rest
	}: {
		/**
		 * `attrs` are spread onto that option's native checkbox input (e.g. `data-testid`). `description` is secondary text under the label,
		 * linked to the checkbox with `aria-describedby`.
		 */
		options: { value: string; label: string; description?: string; disabled?: boolean; attrs?: Record<string, string> }[];
		/** The `value`s of the checked options, in the order they were checked. */
		value?: string[];
		/** The `<legend>`: the group's accessible name. */
		label?: string;
		/** Help text under the legend, linked to the fieldset with `aria-describedby`. */
		description?: string;
		/** Error text under the options (also linked with `aria-describedby`); marks the group invalid. */
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.tags.issues()}`). Shown as the error text; `error` wins when both are set. */
		issues?: FieldIssue[];
		/** `name` of every checkbox: a native form post submits one entry per checked option. With a remote `form()`: `{...f.tags.as('select multiple')}`. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		multiple?: boolean;
		type?: string;
		orientation?: 'vertical' | 'horizontal';
		disabled?: boolean;
		/** Added to the `<fieldset>`. */
		class?: string;
	} & Omit<HTMLFieldsetAttributes, 'children' | 'disabled' | 'class'> = $props(); // other attributes (`data-testid`, `id`, ...) go to the `<fieldset>`
	const id = $props.id();
	const rootClass = $derived('cg ' + klass);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(ariaInv));
	const describedBy = $derived(
		[rest['aria-describedby'], description ? `${id}-desc` : undefined, err ? `${id}-err` : undefined].filter(Boolean).join(' ') || undefined
	);
	const set = (v: string, on: boolean) => (value = on ? [...value, v] : value.filter((x) => x !== v));
</script>

<fieldset {...rest} class={rootClass} data-orientation={orientation} data-invalid={invalid} aria-describedby={describedBy} {disabled}>
	{#if label}<legend class="tr-label">{label}</legend>{/if}
	{#if description}<div class="tr-hint" id="{id}-desc">{description}</div>{/if}
	<div class="opts">
		{#each options as o (o.value)}
			<Checkbox {...o.attrs} {name} aria-invalid={invalid || undefined} label={o.label} description={o.description} disabled={o.disabled || disabled} value={o.value} checked={value.includes(o.value)} oncheckedchange={(on) => set(o.value, on)} />
		{/each}
	</div>
	{#if err}<div class="tr-hint" id="{id}-err" data-error="true">{err}</div>{/if}
</fieldset>

<style>
	.cg { margin: 0; padding: 0; border: 0; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
	.cg legend { padding: 0; }
	.opts { display: flex; flex-direction: column; gap: 4px; }
	.cg[data-orientation='horizontal'] .opts { flex-flow: row wrap; gap: 4px 16px; }
</style>
