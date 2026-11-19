<script lang="ts">
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import MaskField from './internal/MaskField.svelte';
	import { editPhone, phoneText } from '../formatted.js';
	import type { FieldIssue } from '../field.js';

	/** `class` and any other attribute (`data-testid`, `id`, `aria-*`, ...) go to the `<input>`; `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>`. */
	let {
		value = $bindable(''),
		country = '1',
		label,
		ariaLabel,
		hint,
		error,
		issues,
		name,
		disabled = false,
		size = 'md',
		placeholder,
		onchange,
		fieldClass,
		fieldAttrs,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'size' | 'children' | 'oninput' | 'onchange' | 'type' | 'defaultValue' | 'placeholder' | 'inputmode'> & {
		/** The number in E.164 form (`+15551234567`), or `''` while empty. Bindable. A typed national number gets the `country` calling code; a typed `+` starts an international number. */
		value?: string;
		/** Calling code assumed for a number typed without `+` (digits only). Under `1` numbers are grouped `(555) 123-4567`, otherwise in threes. Defaults to `'1'`. */
		country?: string;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.phone.issues()}`). Shown as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the E.164 value, so a native form post submits that rather than the display text. */
		name?: string;
		disabled?: boolean;
		size?: 'sm' | 'md' | 'lg';
		placeholder?: string;
		/** Called with the new E.164 value after each edit that changes it. */
		onchange?: (value: string) => void;
		/** Extra class for the outer `.tr-field` wrapper `<div>`. */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
	} = $props();
</script>

<MaskField
	{...(rest as Record<string, unknown>)} bind:value inputType="tel" inputmode="tel" autocomplete="tel" placeholder={placeholder ?? (country === '1' ? '(555) 123-4567' : '+44 207 183 8750')}
	{label} {ariaLabel} {hint} {error} {issues} {name} {disabled} {size} {onchange} {fieldClass} {fieldAttrs}
	edit={(t, c, p, d) => editPhone(t, c, country, p, d)} display={(v) => phoneText(v, country)} wire={(v) => v}
/>
