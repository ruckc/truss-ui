<script module lang="ts">
	export type SearchFieldLabels = {
		/** Accessible name of the clear button (when no `clearLabel` is given). */
		clear: string;
		/** Placeholder, and the name of the field when it has no label (when no `placeholder` is given). */
		placeholder: string;
	};
	const DEFAULTS: SearchFieldLabels = { clear: 'Clear search', placeholder: 'Search' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import type { ComponentProps } from 'svelte';
	import Input from './Input.svelte';
	import Button from './Button.svelte';
	import { consumeEscape } from '../popover.js';

	type InputProps = ComponentProps<typeof Input>;

	let {
		value = $bindable(''),
		onsearch,
		onclear,
		debounce = 0,
		landmark = false,
		clearLabel,
		placeholder,
		labels,
		fieldAttrs,
		onkeydown,
		oninput,
		...rest
	}: Omit<InputProps, 'value' | 'type' | 'right' | 'icon'> & {
		/** The text. Bindable. */
		value?: string;
		/** Called with the text on Enter, after `debounce` ms of typing when that is set, and when the field is cleared. */
		onsearch?: (value: string) => void;
		/** Called when the clear button or Escape empties the field. */
		onclear?: () => void;
		/** Milliseconds of typing pause before `onsearch` fires on its own; 0 (the default) searches on Enter only. */
		debounce?: number;
		/** Wrap the field in a `role="search"` landmark named by its label (or the placeholder). */
		landmark?: boolean;
		clearLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SearchFieldLabels>;
	} = $props();
	const L = useLabels('SearchField', DEFAULTS, () => labels);
	const ph = $derived(placeholder ?? L.placeholder);

	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(timer));

	function clear() {
		clearTimeout(timer);
		value = '';
		onclear?.();
		onsearch?.('');
		document.getElementById(id)?.focus();
	}
	function key(e: KeyboardEvent & { currentTarget: EventTarget & HTMLInputElement }) {
		onkeydown?.(e);
		if (e.defaultPrevented) return;
		if (e.key === 'Enter') { clearTimeout(timer); onsearch?.(value); }
		else if (e.key === 'Escape' && value) { consumeEscape(e); clear(); }
	}
	function typed(e: Event & { currentTarget: EventTarget & HTMLInputElement }) {
		oninput?.(e);
		clearTimeout(timer);
		if (debounce > 0) { const v = e.currentTarget.value; timer = setTimeout(() => onsearch?.(v), debounce); }
	}
	const name = $derived(rest['aria-label'] ?? (rest.label ? undefined : ph));
</script>

<Input
	{...rest}
	{id}
	bind:value
	type="text"
	icon="search"
	placeholder={ph}
	autocomplete="off"
	enterkeyhint="search"
	inputmode="search"
	aria-label={name}
	fieldAttrs={{ ...(landmark ? { role: 'search', 'aria-label': rest.label ?? name } : {}), ...fieldAttrs }}
	onkeydown={key}
	oninput={typed}
>
	{#snippet right()}
		{#if value && !rest.disabled}<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={clearLabel ?? L.clear} onclick={clear} />{/if}
	{/snippet}
</Input>
