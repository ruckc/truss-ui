<script lang="ts">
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
		clearLabel = 'Clear search',
		placeholder = 'Search',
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
	} = $props();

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
	const name = $derived(rest['aria-label'] ?? (rest.label ? undefined : placeholder));
</script>

<Input
	{...rest}
	{id}
	bind:value
	type="text"
	icon="search"
	{placeholder}
	autocomplete="off"
	enterkeyhint="search"
	inputmode="search"
	aria-label={name}
	fieldAttrs={{ ...(landmark ? { role: 'search', 'aria-label': rest.label ?? name } : {}), ...fieldAttrs }}
	onkeydown={key}
	oninput={typed}
>
	{#snippet right()}
		{#if value && !rest.disabled}<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={clearLabel} onclick={clear} />{/if}
	{/snippet}
</Input>
