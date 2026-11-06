<script lang="ts">
	import Button from './Button.svelte';

	let {
		value = $bindable(null),
		min,
		max,
		step = 1,
		label,
		ariaLabel,
		hint,
		error,
		placeholder,
		disabled = false
	}: {
		value?: number | null;
		min?: number;
		max?: number;
		step?: number;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		hint?: string;
		error?: string;
		placeholder?: string;
		disabled?: boolean;
	} = $props();

	const id = $props.id();
	const decimals = $derived(String(step).split('.')[1]?.length ?? 0);
	const norm = (n: number) => {
		const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
		return Number(c.toFixed(decimals));
	};
	let text = $state('');
	$effect(() => { text = value == null ? '' : String(value); });

	function commit() {
		const t = text.trim().replace(/,/g, '');
		if (!t) { value = null; return; }
		const n = Number(t);
		if (Number.isNaN(n)) { text = value == null ? '' : String(value); return; }
		value = norm(n);
		text = String(value);
	}
	const bump = (dir: 1 | -1) => (value = norm((value ?? 0) + dir * step));
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-control" data-trail="true" data-invalid={!!error} data-disabled={disabled}>
		<input
			class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:value={text} {placeholder} {disabled} inputmode="decimal" autocomplete="off"
			role="spinbutton" aria-valuenow={value ?? undefined} aria-valuemin={min} aria-valuemax={max}
			onblur={commit}
			onkeydown={(e) => {
				if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
				else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
				else if (e.key === 'Enter') commit();
			}}
		/>
		<Button variant="minimal" intent="neutral" size="sm" icon="minus" aria-label="Decrease" tabindex={-1} disabled={disabled || (min != null && (value ?? 0) <= min)} onclick={() => bump(-1)} />
		<Button variant="minimal" intent="neutral" size="sm" icon="plus" aria-label="Increase" tabindex={-1} disabled={disabled || (max != null && (value ?? 0) >= max)} onclick={() => bump(1)} />
	</div>
	{#if error || hint}<div class="tr-hint" data-error={!!error}>{error ?? hint}</div>{/if}
</div>
