<script lang="ts">
	import DatePicker from './DatePicker.svelte';
	import TimePicker from './TimePicker.svelte';
	import { ariaInvalid, issueText, type FieldIssue } from '../field.js';

	let {
		value: valueProp = $bindable(),
		label,
		ariaLabelPrefix,
		min,
		max,
		hour12 = false,
		step = 5,
		disabled = false,
		error: errorProp,
		issues,
		name,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv,
		weekStart = 0,
		locale = 'en-US'
	}: {
		/** Local date-time "YYYY-MM-DDTHH:MM" (a `.as('datetime-local')` spread types it `string | number`). */
		value?: string | number;
		label?: string;
		/** Accessible name prefix for the inner date/time fields (defaults to `label`). */
		ariaLabelPrefix?: string;
		/** Date bounds "YYYY-MM-DD". */
		min?: string;
		max?: string;
		hour12?: boolean;
		step?: number;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.at.issues()}`). Shown as the error text; `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the committed value, so a native form post submits it. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		type?: string;
		defaultValue?: unknown;
		'aria-invalid'?: boolean | 'true' | 'false';
		weekStart?: number;
		locale?: string;
	} = $props();

	const id = $props.id();
	const value = $derived(valueProp == null || valueProp === '' ? undefined : String(valueProp));
	const error = $derived(errorProp ?? issueText(issues) ?? (ariaInvalid(ariaInv) ? ' ' : undefined));
	const prefix = $derived(ariaLabelPrefix ?? label ?? 'Date and time');
	const date = $derived(value?.slice(0, 10));
	const time = $derived(value?.slice(11, 16) || undefined);
	let pendingTime = $state<string>();

	function setDate(d?: string) {
		if (!d) { valueProp = undefined; return; }
		valueProp = `${d}T${time ?? pendingTime ?? '00:00'}`;
		pendingTime = undefined;
	}
	function setTime(t?: string) {
		if (date) valueProp = `${date}T${t ?? '00:00'}`;
		else pendingTime = t;
	}
</script>

<div class="tr-field">
	{#if label}<span class="tr-label" id="{id}-label">{label}</span>{/if}
	<div class="dt" role="group" aria-labelledby={label ? `${id}-label` : undefined}>
		<DatePicker ariaLabel="{prefix}: date" {min} {max} {disabled} {weekStart} {locale} error={error ? ' ' : undefined} bind:value={() => date, setDate} />
		<TimePicker ariaLabel="{prefix}: time" {hour12} {step} {disabled} error={error ? ' ' : undefined} bind:value={() => time ?? pendingTime, setTime} />
	</div>
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if error?.trim()}<div class="tr-hint" data-error="true">{error}</div>{/if}
</div>

<style>
	.dt { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 8px; align-items: start; }
</style>
