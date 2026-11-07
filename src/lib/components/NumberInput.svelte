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
		disabled = false,
		allowEmpty = true,
		onchange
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
		/** When false, clearing the field commits `min ?? 0` instead of `null`. Defaults to true. */
		allowEmpty?: boolean;
		/** Fires when a change is committed (blur, Enter, arrow keys, the step buttons), not on every keystroke. */
		onchange?: (value: number | null) => void;
	} = $props();

	const id = $props.id();
	const decimals = $derived(String(step).split('.')[1]?.length ?? 0);
	const norm = (n: number) => {
		const c = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));
		return Number(c.toFixed(decimals));
	};
	let text = $state('');
	$effect(() => { text = value == null ? '' : String(value); });

	function set(next: number | null) {
		const changed = next !== value;
		value = next;
		if (changed) onchange?.(next);
	}
	function commit() {
		const t = text.trim().replace(/,/g, '');
		if (!t) {
			set(allowEmpty ? null : norm(min ?? 0));
			text = value == null ? '' : String(value);
			return;
		}
		const n = Number(t);
		if (Number.isNaN(n)) { text = value == null ? '' : String(value); return; }
		set(norm(n));
		text = String(value);
	}
	const bump = (dir: 1 | -1) => set(norm((value ?? 0) + dir * step));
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
