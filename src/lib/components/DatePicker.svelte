<script lang="ts">
	import Button from './Button.svelte';
	import Calendar from './Calendar.svelte';
	import Popover from './Popover.svelte';
	import { parseDateInput } from '../date.js';

	let {
		value = $bindable(),
		label,
		ariaLabel,
		min,
		max,
		placeholder = 'YYYY-MM-DD',
		disabled = false,
		error,
		weekStart = 0,
		locale = 'en-US'
	}: {
		value?: string;
		label?: string;
		ariaLabel?: string;
		min?: string;
		max?: string;
		placeholder?: string;
		disabled?: boolean;
		error?: string;
		weekStart?: number;
		locale?: string;
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;

	$effect(() => { text = value ?? ''; bad = false; });

	function commit() {
		const t = text.trim();
		if (!t) { value = undefined; bad = false; return; }
		const iso = parseDateInput(t);
		if (!iso || (min && iso < min) || (max && iso > max)) { bad = true; return; }
		bad = false;
		value = iso;
		text = iso;
	}
	const invalid = $derived(!!error || bad);
	const msg = $derived(error?.trim() || (bad ? `Enter a date as YYYY-MM-DD${min && max ? `, ${min} to ${max}` : min ? `, on or after ${min}` : max ? `, on or before ${max}` : ''}` : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled}>
			<input
				class="tr-bare" {id} bind:this={input} bind:value={text} {placeholder} {disabled}
				autocomplete="off" inputmode="numeric" aria-haspopup="dialog" aria-expanded={open}
				aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined} aria-describedby={msg ? `${id}-msg` : undefined}
				onblur={commit}
				onkeydown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'ArrowDown' && e.altKey) open = true; }}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="calendar" aria-label="Choose date" {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<Calendar bind:value {min} {max} {weekStart} {locale} onpick={() => { open = false; input.focus(); }} />
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" id="{id}-msg" data-error="true">{msg}</div>{/if}
</div>
