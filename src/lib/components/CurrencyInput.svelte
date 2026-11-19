<script lang="ts">
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import MaskField from './internal/MaskField.svelte';
	import { currencyEditText, currencyInfo, editCurrency, formatCurrency } from '../formatted.js';
	import type { FieldIssue } from '../field.js';

	/** `class` and any other attribute (`data-testid`, `id`, `aria-*`, ...) go to the `<input>`; `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>`. */
	let {
		value = $bindable(null),
		locale = 'en-US',
		currency = 'USD',
		min,
		max,
		allowNegative = true,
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
	}: Omit<HTMLInputAttributes, 'value' | 'size' | 'children' | 'oninput' | 'onchange' | 'type' | 'defaultValue' | 'placeholder' | 'inputmode' | 'min' | 'max'> & {
		/** The amount as a number (major units, `1234.5`), or null while empty. A numeric string (as a `.as('number')` spread provides) is read as that number. Bindable. */
		value?: number | string | null;
		/** BCP 47 locale for the separators and the blurred display (`de-DE`: `1.234,50 €`). Defaults to `en-US` (never the browser's, so the server and client render alike). */
		locale?: string;
		/** ISO 4217 currency code; it sets the symbol and how many decimals are allowed (`JPY` none, `USD` two). Defaults to `USD`. */
		currency?: string;
		/** The amount is raised to this when the field loses focus. */
		min?: number;
		/** The amount is lowered to this when the field loses focus. */
		max?: number;
		/** When false the minus sign is ignored. Defaults to true. */
		allowNegative?: boolean;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.price.issues()}`). Shown as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the plain number (`1234.5`), so a native form post submits that rather than the display text. */
		name?: string;
		disabled?: boolean;
		size?: 'sm' | 'md' | 'lg';
		placeholder?: string;
		/** Called with the new amount after each edit that changes it (and when `min` / `max` clamps on blur). */
		onchange?: (value: number | null) => void;
		/** Extra class for the outer `.tr-field` wrapper `<div>`. */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
	} = $props();

	const info = $derived(currencyInfo(locale, currency));
	const toNum = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
	const num = $derived(toNum(value));
	const set = (v: number | null) => (value = v);
	function settle() {
		if (num == null) return;
		const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, num));
		if (c !== num) { set(c); onchange?.(c); }
	}
</script>

<MaskField
	{...(rest as Record<string, unknown>)} bind:value={() => num, set} inputmode="decimal" placeholder={placeholder ?? formatCurrency(0, locale, currency)}
	{label} {ariaLabel} {hint} {error} {issues} {name} {disabled} {size} {onchange} {fieldClass} {fieldAttrs}
	edit={(t, c, p, d) => editCurrency(t, c, info, allowNegative, p, d)}
	display={(v, focused) => (focused ? currencyEditText(v, info) : formatCurrency(v, locale, currency))}
	wire={(v) => (v == null ? '' : String(v))}
	onblur={settle}
/>
