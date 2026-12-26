<script module lang="ts">
	export type TagInputLabels = {
		/** Placeholder of the input (when no `placeholder` is given). */
		placeholder: string;
		/** Accessible name of the suggestion group. */
		suggestions: string;
	};
	const DEFAULTS: TagInputLabels = { placeholder: 'Add a tag…', suggestions: 'Suggestions' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Tag from './Tag.svelte';

	let {
		value = $bindable([]),
		label,
		ariaLabel,
		placeholder,
		labels,
		separators = [',', 'Enter'],
		allowDuplicates = false,
		validate,
		suggestions = [],
		note,
		warn,
		disabled = false,
		error,
		onchange
	}: {
		value?: string[];
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		placeholder?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TagInputLabels>;
		/**
		 * Keys (or typed characters) that commit the current text. Text that is pasted, or committed with a key or by leaving the field, is split on the same
		 * characters: on each one-character separator, and on line breaks when `'Enter'` is one. So with `['Enter']` a comma stays part of the tag.
		 */
		separators?: readonly string[];
		allowDuplicates?: boolean;
		/** Return an error string to reject a tag. */
		validate?: (tag: string) => string | undefined;
		/** One-click "+ s" chips under the field. Hidden once added (unless `allowDuplicates`) and filtered by the text being typed. A chip adds the tag through `validate` like typed text. */
		suggestions?: string[];
		/** Secondary text for a tag, shown as its tooltip and linked with `aria-describedby` (e.g. what a glob matches now). */
		note?: (tag: string) => string | undefined;
		/** Non-blocking warning for a tag (unlike `validate`, the tag is still added): the tag turns warning-coloured with a warning icon and the text is its tooltip and `aria-describedby` description. */
		warn?: (tag: string) => string | undefined;
		disabled?: boolean;
		error?: string;
		/** Called with the new list of tags after the user adds or removes one (typed, pasted, a suggestion, a tag's remove button, Backspace), once `value` is updated: once per paste, and not when every tag was rejected. Not called for programmatic changes to `value`. */
		onchange?: (value: string[]) => void;
	} = $props();
	const L = useLabels('TagInput', DEFAULTS, () => labels);

	const id = $props.id();
	let text = $state('');
	let local = $state<string>();
	let input: HTMLInputElement;
	const open = $derived(suggestions.filter((s) => (allowDuplicates || !value.includes(s)) && s.toLowerCase().includes(text.trim().toLowerCase())));
	const msg = $derived(error ?? local);
	/** The characters text is split on: the one-character separators, and a line break for `Enter`. */
	const splitters = $derived(separators.flatMap((s) => (s === 'Enter' ? ['\n'] : s.length === 1 ? [s] : [])));
	const split = (raw: string) => splitters.reduce((parts, c) => parts.flatMap((p) => p.split(c)), [raw]);

	/** Every change the user makes goes through here. */
	function change(next: string[]) {
		value = next;
		onchange?.(next);
	}
	function add(raw: string) {
		const parts = split(raw).map((s) => s.trim()).filter(Boolean);
		let next = [...value];
		for (const t of parts) {
			const bad = validate?.(t);
			if (bad) { local = bad; continue; }
			if (!allowDuplicates && next.includes(t)) { local = `“${t}” is already added`; continue; }
			local = undefined;
			next = [...next, t];
		}
		text = '';
		if (next.length !== value.length) change(next);
	}
	function onKey(e: KeyboardEvent) {
		if (separators.includes(e.key) && text.trim()) { e.preventDefault(); add(text); }
		else if (e.key === 'Backspace' && !text && value.length) change(value.slice(0, -1));
	}
</script>

<div class="tr-field">
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class="tr-control tr-chips ti" data-invalid={!!msg} data-disabled={disabled} onclick={() => input.focus()}>
		<span class="chips" role={disabled ? 'group' : undefined} aria-disabled={disabled ? 'true' : undefined} aria-label={disabled && value.length ? (label ?? ariaLabel) : undefined}>
		{#each value as t, i (`${i}:${t}`)}
			{const w = $derived(warn?.(t))}
			{const tip = $derived([w, note?.(t)].filter(Boolean).join(' · ') || undefined)}
			<Tag intent={disabled ? 'neutral' : w ? 'warning' : 'primary'} icon={w ? 'warning' : undefined} title={tip} aria-describedby={tip ? `${id}-tip-${i}` : undefined} onremove={disabled ? undefined : () => change(value.filter((_, k) => k !== i))}>{t}</Tag>
			{#if tip}<span hidden id="{id}-tip-{i}">{tip}</span>{/if}
		{/each}
		</span>
		<input
			class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} {disabled} placeholder={value.length ? '' : (placeholder ?? L.placeholder)} autocomplete="off"
			oninput={() => { local = undefined; if (separators.includes(text.slice(-1)) && text.trim().length > 1) add(text.slice(0, -1)); }}
			onkeydown={onKey} onblur={() => text.trim() && add(text)}
			onpaste={(e) => { const t = e.clipboardData?.getData('text'); if (t && splitters.some((c) => t.includes(c))) { e.preventDefault(); add(t); } }}
		/>
	</div>
	{#if open.length && !disabled}
		<div class="sug" role="group" aria-label={L.suggestions}>
			{#each open as s (s)}<Tag size="sm" variant="outlined" onmousedown={(e) => e.preventDefault()} onclick={() => add(s)}>+ {s}</Tag>{/each}
		</div>
	{/if}
	{#if msg}<div class="tr-hint" data-error="true">{msg}</div>{/if}
</div>

<style>
	.ti { flex-wrap: wrap; padding: 3px 6px; gap: 4px; cursor: text; }
	.chips { display: contents; }
	.sug { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
	.ti .tr-bare { flex: 1 1 80px; height: var(--tr-control-h-sm); }
</style>
