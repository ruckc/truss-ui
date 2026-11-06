<script lang="ts">
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import TimeList from './TimeList.svelte';
	import { pad } from '../date.js';
	import { formatTime, parseTime } from '../time.js';

	let {
		value = $bindable(),
		label,
		ariaLabel,
		hour12 = false,
		step = 5,
		disabled = false,
		error,
		placeholder
	}: {
		/** 24h "HH:MM" */
		value?: string;
		label?: string;
		ariaLabel?: string;
		hour12?: boolean;
		/** Minute increment shown in the list (typed entry accepts any minute). */
		step?: number;
		disabled?: boolean;
		error?: string;
		placeholder?: string;
	} = $props();

	const id = $props.id();
	let open = $state(false);
	let text = $state('');
	let bad = $state(false);
	let input: HTMLInputElement;

	$effect(() => { text = value ? formatTime(value, hour12) : ''; bad = false; });

	function commit() {
		const t = text.trim();
		if (!t) { value = undefined; bad = false; return; }
		const v = parseTime(t);
		bad = !v;
		if (v) { value = v; text = formatTime(v, hour12); }
	}

	function nowTime() { const d = new Date(); value = `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
	const invalid = $derived(!!error || bad);
	const msg = $derived(error?.trim() || (bad ? 'Enter a time like 14:30 or 2:30 pm' : undefined));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail="true" data-invalid={invalid} data-disabled={disabled}>
			<input
				class="tr-bare" {id} bind:this={input} bind:value={text} {disabled} autocomplete="off"
				placeholder={placeholder ?? (hour12 ? 'h:mm AM' : 'HH:MM')} aria-haspopup="dialog" aria-expanded={open}
				aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined} onblur={commit}
				onkeydown={(e) => { if (e.key === 'Enter') commit(); else if (e.key === 'ArrowDown' && e.altKey) open = true; }}
			/>
			<Button variant="minimal" intent="neutral" size="sm" icon="clock" aria-label="Choose time" {disabled} onclick={() => (open = !open)} />
		</div>
		<Popover bind:open onclose={(r) => r && input.focus()}>
			<div class="panel">
				<TimeList bind:value {hour12} {step} label={ariaLabel ?? label ?? 'Time'} />
				<div class="foot">
					<Button variant="minimal" size="sm" onclick={nowTime}>Now</Button>
					<Button variant="tonal" size="sm" onclick={() => { open = false; input.focus(); }}>Done</Button>
				</div>
			</div>
		</Popover>
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>{/if}
</div>

<style>
	.panel { padding: 8px; }
	.foot { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--tr-outline-variant); }
</style>
