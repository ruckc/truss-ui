<script module lang="ts">
	import type { CalendarLabels } from './Calendar.svelte';
	export type DatePickerLabels = {
		/** Accessible name of the button that opens the calendar. */
		chooseDate: string;
		/** Error for a typed date that is not valid, with the allowed bounds (`min`, `max`) when set. */
		invalid: (min?: string, max?: string) => string;
		/** Texts of the calendar in the popover. */
		calendar: Partial<CalendarLabels>;
	};
	const DEFAULTS: DatePickerLabels = {
		chooseDate: 'Choose date',
		invalid: (min, max) => `Enter a date as YYYY-MM-DD${min && max ? `, ${min} to ${max}` : min ? `, on or after ${min}` : max ? `, on or before ${max}` : ''}`,
		calendar: {}
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Calendar from './Calendar.svelte';
	import Popover from './Popover.svelte';
	import { parseDateInput } from '../date.js';
	import { ariaInvalid, issueText, type FieldIssue } from '../field.js';

	let {
		value: valueProp = $bindable(),
		label,
		ariaLabel,
		min,
		max,
		placeholder = 'YYYY-MM-DD',
		disabled = false,
		error,
		issues,
		name,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv,
		weekStart = 0,
		locale = 'en-US',
		labels
	}: {
		/** An ISO date `YYYY-MM-DD` (a `.as('date')` spread types it `string | number`). */
		value?: string | number;
		label?: string;
		ariaLabel?: string;
		min?: string;
		max?: string;
		placeholder?: string;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.x.issues()}`). Shown as the error text; `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carries it with the committed value, so a native form post submits it. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		type?: string;
		defaultValue?: unknown;
		'aria-invalid'?: boolean | 'true' | 'false';
		weekStart?: number;
		locale?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DatePickerLabels>;
	} = $props();
	const L = useLabels('DatePicker', DEFAULTS, () => labels);

	const id = $props.id();
	const value = $derived(valueProp == null || valueProp === '' ? undefined : String(valueProp));
	const setValue = (v?: string) => (valueProp = v);
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;

	$effect(() => { text = value ?? ''; bad = false; });

	function commit() {
		const t = text.trim();
		if (!t) { setValue(undefined); bad = false; return; }
		const iso = parseDateInput(t);
		if (!iso || (min && iso < min) || (max && iso > max)) { bad = true; return; }
		bad = false;
		setValue(iso);
		text = iso;
	}
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || bad || ariaInvalid(ariaInv));
	const msg = $derived(err?.trim() || (bad ? L.invalid(min, max) : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled}>
			<input
				class="tr-bare" {id} bind:this={input} bind:value={text} {placeholder} {disabled}
				autocomplete="off" inputmode="numeric" role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-pop` : undefined}
				aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined}
				onblur={commit}
				onkeydown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'ArrowDown' && e.altKey) open = true; }}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="calendar" aria-label={L.chooseDate} {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<div id="{id}-pop" role="dialog" aria-label={label ?? ariaLabel ?? L.chooseDate}>
			<Calendar bind:value={() => value, setValue} {min} {max} {weekStart} {locale} labels={L.calendar} onpick={() => { open = false; input.focus(); }} />
			</div>
		</Popover>
	</div>
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if msg}<div class="tr-hint" id="{id}-msg" data-error="true">{msg}</div>{/if}
</div>
