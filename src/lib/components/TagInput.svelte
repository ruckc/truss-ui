<script lang="ts">
	import Tag from './Tag.svelte';

	let {
		value = $bindable([]),
		label,
		ariaLabel,
		placeholder = 'Add a tag…',
		separators = [',', 'Enter'],
		allowDuplicates = false,
		validate,
		disabled = false,
		error
	}: {
		value?: string[];
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		placeholder?: string;
		/** Keys (or typed characters) that commit the current text. Pasted text is also split on commas/newlines. */
		separators?: string[];
		allowDuplicates?: boolean;
		/** Return an error string to reject a tag. */
		validate?: (tag: string) => string | undefined;
		disabled?: boolean;
		error?: string;
	} = $props();

	const id = $props.id();
	let text = $state('');
	let local = $state<string>();
	let input: HTMLInputElement;
	const msg = $derived(error ?? local);

	function add(raw: string) {
		const parts = raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
		let next = [...value];
		for (const t of parts) {
			const bad = validate?.(t);
			if (bad) { local = bad; continue; }
			if (!allowDuplicates && next.includes(t)) { local = `“${t}” is already added`; continue; }
			local = undefined;
			next = [...next, t];
		}
		value = next;
		text = '';
	}
	function onKey(e: KeyboardEvent) {
		if (separators.includes(e.key) && text.trim()) { e.preventDefault(); add(text); }
		else if (e.key === 'Backspace' && !text && value.length) value = value.slice(0, -1);
	}
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="tr-control ti" data-invalid={!!msg} data-disabled={disabled} onclick={() => input.focus()}>
		{#each value as t, i (`${i}:${t}`)}<Tag intent="primary" onremove={() => (value = value.filter((_, k) => k !== i))}>{t}</Tag>{/each}
		<input
			class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} {disabled} placeholder={value.length ? '' : placeholder} autocomplete="off"
			oninput={() => { local = undefined; if (separators.includes(text.slice(-1)) && text.trim().length > 1) add(text.slice(0, -1)); }}
			onkeydown={onKey} onblur={() => text.trim() && add(text)}
			onpaste={(e) => { const t = e.clipboardData?.getData('text'); if (t && /[,\n]/.test(t)) { e.preventDefault(); add(t); } }}
		/>
	</div>
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>{/if}
</div>

<style>
	.ti { flex-wrap: wrap; padding: 3px 6px; gap: 4px; cursor: text; }
	.ti .tr-bare { flex: 1 1 80px; height: var(--tr-control-h-sm); }
</style>
