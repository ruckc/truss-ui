<script module lang="ts">
	export type CardInputLabels = {
		/** Error shown when the number fails the check after the field loses focus. */
		invalid: string;
	};
	const DEFAULTS: CardInputLabels = { invalid: 'Check the card number' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import MaskField from './internal/MaskField.svelte';
	import { cardBrandLabel, cardValid, detectCardBrand, editCard, formatCard, type CardBrand } from '../formatted.js';
	import type { FieldIssue } from '../field.js';

	/**
	 * A card number field: digits are grouped by the detected brand and the caret stays put while typing. The number lives only in `value` (and in the hidden
	 * input when `name` is set): nothing is logged, stored, put in an attribute or persisted. In production prefer a payment provider's hosted fields, which keep
	 * card data off your page. `class` and any other attribute (`data-testid`, `id`, `aria-*`, ...) go to the `<input>`.
	 */
	let {
		value = $bindable(''),
		brand = $bindable('unknown'),
		checkDigit = true,
		label,
		ariaLabel,
		hint,
		error,
		issues,
		name,
		disabled = false,
		size = 'md',
		placeholder = '1234 5678 9012 3456',
		onchange,
		fieldClass,
		fieldAttrs,
		labels,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'size' | 'children' | 'oninput' | 'onchange' | 'onfocus' | 'onblur' | 'type' | 'defaultValue' | 'placeholder' | 'inputmode'> & {
		/** The card number as digits only (no spaces). Bindable. */
		value?: string;
		/** The brand the leading digits identify. Output only (bindable): `visa`, `mastercard`, `amex`, `discover`, `diners`, `jcb`, `unionpay` or `unknown`. */
		brand?: CardBrand;
		/** After the field loses focus, mark a number that fails the Luhn check or has a length no brand uses as invalid ("Check the card number"). Defaults to true. */
		checkDigit?: boolean;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.card.issues()}`). Shown as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the digits, so a native form post submits that rather than the grouped text. */
		name?: string;
		disabled?: boolean;
		size?: 'sm' | 'md' | 'lg';
		placeholder?: string;
		/** Called with the digits after each edit that changes them. */
		onchange?: (value: string) => void;
		/** Extra class for the outer `.tr-field` wrapper `<div>`. */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<CardInputLabels>;
	} = $props();
	const L = useLabels('CardInput', DEFAULTS, () => labels);

	const uid = $props.id();
	const digitsOf = (v: string) => v.replace(/\D/g, '');
	const detected = $derived(detectCardBrand(value));
	$effect(() => { if (brand !== detected) brand = detected; });
	let left = $state(false);
	const bad = $derived(checkDigit && left && !!value && !cardValid(value));
	const err = $derived(error ?? (issues?.length || !bad ? undefined : L.invalid));
</script>

<MaskField
	{...(rest as Record<string, unknown>)} bind:value inputmode="numeric" autocomplete="cc-number" autocapitalize="off" {placeholder}
	{label} {ariaLabel} {hint} error={err} {issues} {name} {disabled} {size} {onchange} {fieldClass} {fieldAttrs}
	extraDescribedby={detected === 'unknown' ? undefined : `${uid}-brand`}
	edit={(t, c, p, d) => editCard(t, c, p, d)} display={(v) => formatCard(digitsOf(v))} wire={digitsOf}
	onfocus={() => (left = false)} onblur={() => (left = true)}
>
	{#snippet right()}
		{#if detected !== 'unknown'}<span class="brand" id="{uid}-brand" data-brand={detected}>{cardBrandLabel(detected)}</span>{/if}
	{/snippet}
</MaskField>

<style>
	.brand { font-size: var(--tr-text-xs); font-weight: 600; letter-spacing: 0.02em; color: var(--tr-on-surface-variant); white-space: nowrap; }
</style>
