<script lang="ts">
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import TimeList from './TimeList.svelte';
	import { pad } from '../date.js';
	import { formatTime, parseTime } from '../time.js';
	import { ariaInvalid, issueText, type FieldIssue } from '../field.js';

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
		placeholder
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
	} = $props();

	const id = $props.id();
	const value = $derived(valueProp == null || valueProp === '' ? undefined : String(valueProp));
	const setValue = (v?: string) => (valueProp = v);
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;

	$effect(() => { text = value ? formatTime(value, hour12) : ''; bad = false; });

	function commit() {
		const t = text.trim();
		if (!t) { setValue(undefined); bad = false; return; }
		const v = parseTime(t);
		bad = !v;
		if (v) { setValue(v); text = formatTime(v, hour12); }
	}

	function nowTime() { const d = new Date(); setValue(`${pad(d.getHours())}:${pad(d.getMinutes())}`); }
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || bad || ariaInvalid(ariaInv));
	const msg = $derived(err?.trim() || (bad ? 'Enter a time like 14:30 or 2:30 pm' : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled}>
			<input
				class="tr-bare" {id} bind:this={input} bind:value={text} {disabled} autocomplete="off"
				placeholder={placeholder ?? (hour12 ? 'h:mm AM' : 'HH:MM')} aria-haspopup="dialog" aria-expanded={open}
				aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined} onblur={commit}
				onkeydown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'ArrowDown' && e.altKey) open = true; }}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="clock" aria-label="Choose time" {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<div class="panel">
				<TimeList bind:value={() => value, setValue} {hour12} {step} label={ariaLabel ?? label ?? 'Time'} />
				<div class="foot">
					<Button variant="minimal" size="sm" onclick={nowTime}>Now</Button>
					<Button variant="tonal" size="sm" onclick={() => { open = false; input.focus(); }}>Done</Button>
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
