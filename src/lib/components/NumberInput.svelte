<script module lang="ts">
	export type NumberInputLabels = {
		/** Accessible name of the decrease button. */
		decrease: string;
		/** Accessible name of the increase button. */
		increase: string;
		/** Accessible name of the on/off switch of a `nullable` field, from the field's label. */
		enable: (label: string) => string;
		/** The label used in `enable` when the field has none. */
		value: string;
		/** Text shown while a `nullable` field is off (when no `offLabel` is given). */
		off: string;
	};
	const DEFAULTS: NumberInputLabels = { decrease: 'Decrease', increase: 'Increase', enable: (l) => `Enable ${l}`, value: 'value', off: 'Off' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import Switch from './Switch.svelte';
	import { decimalSeparator, decimalsOf, parseDecimal } from '../decimals.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	/**
	 * `class` and any other attribute (`data-*`, `aria-*`, `id`, `name`, ...) are forwarded to the `<input role="spinbutton">` (the control),
	 * not to the surrounding field. A forwarded `id` is the one the visible `label` points at.
	 * `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>` instead (its `role` and `aria-label` stay internal).
	 */
	let {
		value: valueProp = $bindable(null),
		min,
		max,
		locale,
		step = 1,
		label,
		ariaLabel,
		hint,
		error,
		issues,
		name,
		type: _t,
		placeholder,
		disabled = false,
		allowEmpty = true,
		nullable = false,
		offLabel,
		defaultValue,
		onchange,
		id: idProp,
		class: cls,
		fieldClass,
		fieldAttrs,
		labels,
		...rest
	}: {
		/** A number or null. A numeric string (as a `.as('number')` spread provides) is read as that number. */
		value?: number | string | null;
		min?: number;
		max?: number;
		/** What the arrow keys and the buttons add or take away; a committed number is rounded to as many decimals as the step has, so the default, 1, gives whole numbers. `'any'` (as in HTML) never rounds, and steps by 1. */
		step?: number | 'any';
		/**
		 * The locale whose decimal separator the value is shown with (`2,5` in `de-DE`), and which decides the one ambiguous entry, a lone separator before
		 * three digits: `1,000` is 1000 in en-US and 1 in de-DE. Either separator is read as a decimal point otherwise, so `2,5` and `2.5` are 2.5 anywhere. Default en-US.
		 */
		locale?: string;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.x.issues()}`). Shown as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the committed value, so a native form post submits the value (not the display text). */
		name?: string;
		/** Ignored (a `.as('number')` spread carries it). */
		type?: string;
		placeholder?: string;
		disabled?: boolean;
		/** When false, clearing the field commits `min ?? 0` instead of `null`. Defaults to true. */
		allowEmpty?: boolean;
		/**
		 * Treat `null` as "off": a built-in switch (named "Enable <label>") sits beside the field, the field is disabled and shows `offLabel` while off.
		 * Clearing the text of an enabled field keeps the current number instead of committing `null`; turn the switch off for that.
		 */
		nullable?: boolean;
		/** Text shown while a `nullable` field is off. Defaults to "Off" (`labels.off`). */
		offLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<NumberInputLabels>;
		/** What turning a `nullable` field on restores when there is no earlier number to return to. Falls back to `min ?? 0`. */
		defaultValue?: number | string;
		/** Fires when a change is committed (blur, Enter, arrow keys, the step buttons), not on every keystroke. */
		onchange?: (value: number | null) => void;
		/** Extra class for the outer `.tr-field` wrapper `<div>` (added to `tr-field`). */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `id`, `style`, `aria-*`, ...), e.g. for sizing or layout. The component's own attributes on the wrapper win; `class` is merged with `tr-field`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
	} & Omit<HTMLInputAttributes, 'value' | 'min' | 'max' | 'step' | 'placeholder' | 'disabled' | 'onchange' | 'role' | 'type' | 'onblur' | 'onkeydown' | 'inputmode' | 'bind:value' | 'children'> = $props();
	const L = useLabels('NumberInput', DEFAULTS, () => labels);

	const toNum = (v: unknown) => (v == null || v === '' || Number.isNaN(Number(v)) ? null : Number(v));
	const value = $derived(toNum(valueProp));
	const uid = $props.id();
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	const id = $derived(idProp ?? uid);
	const norm = (n: number) => {
		const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
		return step === 'any' ? c : Number(c.toFixed(decimalsOf(step)));
	};
	const off = $derived(nullable && value == null);
	const write = (n: number) => String(n).replace('.', decimalSeparator(locale));
	const shown = () => (value == null ? (nullable ? (offLabel ?? L.off) : '') : write(value));
	let text = $state('');
	let last: number | null = null;
	$effect(() => { text = shown(); });
	$effect(() => { if (value != null) last = value; });
	const toggle = (on: boolean) => set(on ? norm(last ?? toNum(defaultValue) ?? min ?? 0) : null);

	function set(next: number | null) {
		const changed = next !== value;
		valueProp = next;
		if (changed) onchange?.(next);
	}
	function commit() {
		const t = text.trim();
		if (!t) {
			if (nullable) { text = shown(); return; }
			set(allowEmpty ? null : norm(min ?? 0));
			text = value == null ? '' : write(value);
			return;
		}
		if (text === shown()) return; // nothing was typed: a value outside min / max or between steps is not rewritten by passing through
		const n = parseDecimal(t, locale);
		if (Number.isNaN(n)) { text = value == null ? '' : write(value); return; }
		set(norm(n));
		text = value == null ? '' : write(value);
	}
	function bump(dir: 1 | -1) {
		const from = value ?? 0;
		// 2.3 - 1 is 1.2999999999999998: the value keeps its decimals
		set(norm(step === 'any' ? Number((from + dir).toFixed(decimalsOf(from))) : from + dir * step));
	}
</script>

<div {...fieldAttrs} class={['tr-field', fieldClass, fieldAttrs?.class]} role={nullable ? 'group' : undefined} aria-label={nullable ? (label ?? ariaLabel) : undefined}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="nrow">
	{#if nullable}<Switch bind:checked={() => !off, toggle} {disabled} aria-label={L.enable(label ?? ariaLabel ?? L.value)} />{/if}
	<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled || off}>
		<input
			class={['tr-bare', cls]} {id} aria-label={label ? undefined : ariaLabel} {...rest} aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], (err || hint) && `${id}-msg`)} bind:value={text} {placeholder} disabled={disabled || off} inputmode="decimal" autocomplete="off"
			role="spinbutton" aria-valuenow={value ?? undefined} aria-valuetext={off ? (offLabel ?? L.off) : undefined} aria-valuemin={min} aria-valuemax={max}
			onblur={commit}
			onkeydown={(e) => {
				if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
				else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
				else if (e.key === 'Enter') commit();
			}}
		/>
		<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label={L.decrease} tabindex={-1} disabled={disabled || off || (min != null && (value ?? 0) <= min)} onclick={() => bump(-1)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label={L.increase} tabindex={-1} disabled={disabled || off || (max != null && (value ?? 0) >= max)} onclick={() => bump(1)} />
	</div>
	</div>
	{#if name}<input type="hidden" {name} value={value ?? ''} disabled={disabled || off} />{/if}
	{#if err || hint}<div class="tr-hint" id="{id}-msg" data-error={!!err}>{err ?? hint}</div>{/if}
</div>

<style>
	.nrow { display: flex; align-items: center; gap: 10px; }
	.nrow > :global(.tr-control) { flex: 1; min-width: 0; }
</style>
