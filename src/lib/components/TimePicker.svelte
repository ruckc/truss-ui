<script module lang="ts">
	import type { TimeListLabels } from './TimeList.svelte';
	export type TimePickerLabels = {
		/** Accessible name of the button that opens the time list. */
		chooseTime: string;
		/** Name of the time list when the picker has no label. */
		time: string;
		/** Text of the button that sets the current time. */
		now: string;
		/** Text of the button that closes the popover. */
		done: string;
		/** Placeholder of the 24-hour input. */
		placeholder24: string;
		/** Placeholder of the 12-hour input. */
		placeholder12: string;
		/** Error for a typed time that is not valid. */
		invalid: string;
		/** Texts of the hour, minute and AM/PM columns. */
		list: Partial<TimeListLabels>;
	};
	const DEFAULTS: TimePickerLabels = {
		chooseTime: 'Choose time',
		time: 'Time',
		now: 'Now',
		done: 'Done',
		placeholder24: 'HH:MM',
		placeholder12: 'h:mm AM',
		invalid: 'Enter a time like 14:30 or 2:30 pm',
		list: {}
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import TimeList from './TimeList.svelte';
	import { pad } from '../date.js';
	import { formatTime, parseTime } from '../time.js';
	import { ariaInvalid, issueText, onFormReset, type FieldIssue } from '../field.js';
	import { announce } from '../dnd.js';

	let {
		value: valueProp = $bindable(),
		label,
		ariaLabel,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		issues,
		name,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv,
		placeholder,
		labels
	}: {
		/** 24h "HH:MM" (a `.as('time')` spread types it `string | number`). */
		value?: string | number;
		label?: string;
		ariaLabel?: string;
		hour12?: boolean;
		/** Minute increment shown in the list (typed entry accepts any minute). */
		step?: number;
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
		placeholder?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TimePickerLabels>;
	} = $props();
	const L = useLabels('TimePicker', DEFAULTS, () => labels);

	const id = $props.id();
	const value = $derived(valueProp == null || valueProp === '' ? undefined : String(valueProp));
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	/** Every way of setting a value (typing, the list, Now) leaves a valid field showing it, also when the value did not change (#452). */
	function setValue(v?: string) {
		valueProp = v;
		bad = false;
		text = v ? formatTime(v, hour12) : '';
	}
	let input: HTMLInputElement;

	$effect(() => { text = value ? formatTime(value, hour12) : ''; bad = false; });
	// a form cannot be submitted while the typed text was not understood: the browser shows the message (#452)
	$effect(() => input.setCustomValidity(bad ? L.invalid : ''));
	// a form reset empties the text (Svelte puts the input's default back) but not `bad`: clear it and show the value again
	$effect(() => onFormReset(() => input, () => { bad = false; text = value ? formatTime(value, hour12) : ''; }));

	// #452: clicking into the field selects the time, so typing replaces it (a DateTimePicker fills 00:00 once a date is chosen)
	// instead of appending to it. A click in a field that already has focus places the caret as usual.
	let fresh = false;
	function selectOnClick() {
		// setSelectionRange, not select(): iOS Safari ignores select() in a click handler
		if (fresh && input.selectionStart === input.selectionEnd) input.setSelectionRange(0, input.value.length);
		fresh = false;
	}

	function commit() {
		const t = text.trim();
		if (!t) { setValue(undefined); return; }
		const v = parseTime(t);
		if (v) { setValue(v); return; }
		bad = true;
		// each failed commit (blur or Enter, never a keystroke) is announced, a repeat or a different bad entry too (#452)
		announce(L.invalid);
	}

	function nowTime() { const d = new Date(); setValue(`${pad(d.getHours())}:${pad(d.getMinutes())}`); }
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || bad || ariaInvalid(ariaInv));
	const msg = $derived(err?.trim() || (bad ? L.invalid : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled}>
			<input
				class="tr-bare" {id} bind:this={input} bind:value={text} {disabled} autocomplete="off"
				placeholder={placeholder ?? (hour12 ? L.placeholder12 : L.placeholder24)} role="combobox" aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? `${id}-pop` : undefined}
				aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined} onblur={commit}
				onpointerdown={() => (fresh = document.activeElement !== input)} onclick={selectOnClick}
				onkeydown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'ArrowDown' && e.altKey) open = true; }}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="clock" aria-label={L.chooseTime} {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open fitContent align="end" onclose={(r) => r && input.focus()}>
			<div class="panel" id="{id}-pop" role="dialog" aria-label={label ?? ariaLabel ?? L.chooseTime}>
				<TimeList bind:value={() => value, setValue} {hour12} {step} label={ariaLabel ?? label ?? L.time} labels={L.list} />
				<div class="foot">
					<Button variant="minimal" size="sm" onclick={nowTime}>{L.now}</Button>
					<Button variant="tonal" size="sm" onclick={() => { open = false; input.focus(); }}>{L.done}</Button>
				</div>
			</div>
		</Popover>
	</div>
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if msg}<div class="tr-hint" id="{id}-msg" data-error="true">{msg}</div>{/if}
</div>

<style>
	.panel { padding: 8px; }
	.foot { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--tr-outline-variant); }
</style>
