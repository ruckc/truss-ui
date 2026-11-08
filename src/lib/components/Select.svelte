<script lang="ts" generics="V extends string | number | null">
	import { tick } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';

	type Option = { value: V; label: string; icon?: IconSource; description?: string; disabled?: boolean };

	let {
		options,
		value = $bindable(),
		label,
		ariaLabel,
		placeholder = 'Select…',
		searchable = true,
		disabled = false,
		error,
		size = 'md',
		onchange,
		fieldClass,
		fieldAttrs,
		class: klass = '',
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'type' | 'role' | 'disabled' | 'value' | 'class' | 'onchange' | 'onclick' | 'onkeydown' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls' | 'aria-label' | 'aria-labelledby'> & {
		/** `class` and other attributes (`data-testid`, `id`, `aria-describedby`, ...) go to the trigger `<button>` (the control), not the wrapper; `class` is added to `trigger`. Use `fieldClass` / `fieldAttrs` for the outer `.tr-field` `<div>`. */
		class?: string;
		/** Extra class for the outer `.tr-field` wrapper `<div>` (added to `tr-field`). */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `id`, `style`, `aria-*`, ...), e.g. for sizing or layout. The component's own attributes on the wrapper win; `class` is merged with `tr-field`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** `description` is shown under the label in the list and linked with `aria-describedby`. */
		options: Option[];
		/** The selected option value. `undefined` means nothing is selected (the placeholder shows); `null` is a real value, matching an option whose `value` is `null` (an explicit "None"). */
		value?: V | null;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		placeholder?: string;
		searchable?: boolean;
		disabled?: boolean;
		error?: string;
		size?: 'sm' | 'md' | 'lg';
		/** Called with the newly chosen value after a user selection that changes it. Not called for programmatic changes to `value` or when the chosen option is already selected. The parameter is `V`, which includes `null` only when an option's `value` is `null`. */
		onchange?: (value: V) => void;
	} = $props();

	const uid = $props.id();
	const fieldId = $derived(fieldAttrs?.id ?? `${uid}-field`);
	const triggerClass = $derived('trigger ' + klass);
	const descId = (i: number) => `${uid}-desc-${i}`;
	let open = $state(false);
	let query = $state('');
	let active = $state(0);
	let root: HTMLDivElement;
	let trigger: HTMLButtonElement;
	let inputEl = $state<HTMLInputElement>();
	let listEl = $state<HTMLElement>();

	const filtered = $derived(options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase())));
	const selected = $derived(options.find((o) => o.value === value));

	async function show() {
		if (disabled) return;
		open = true;
		query = '';
		active = Math.max(0, options.findIndex((o) => o.value === value));
		await tick();
		(searchable ? inputEl : listEl)?.focus();
	}
	function close(refocus = true) {
		open = false;
		if (refocus) trigger?.focus();
	}
	function choose(o?: Option) {
		if (!o || o.disabled) return;
		const changed = o.value !== value;
		value = o.value;
		if (changed) onchange?.(o.value);
		close();
	}
	function step(dir: 1 | -1) {
		const n = filtered.length;
		if (!n) return;
		let i = active;
		for (let k = 0; k < n; k++) {
			i = (i + dir + n) % n;
			if (!filtered[i].disabled) break;
		}
		active = i;
	}
	function onKey(e: KeyboardEvent) {
		switch (e.key) {
			case 'ArrowDown': step(1); break;
			case 'ArrowUp': step(-1); break;
			case 'Home': active = 0; break;
			case 'End': active = filtered.length - 1; break;
			case 'Enter': choose(filtered[active]); break;
			case 'Escape': close(); break;
			case 'Tab': close(false); return;
			default: return;
		}
		e.preventDefault();
	}
	function onTriggerKey(e: KeyboardEvent) {
		if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
			e.preventDefault();
			show();
		}
	}
	$effect(() => {
		if (open) document.getElementById(`${uid}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
	});
</script>

<svelte:window onpointerdown={(e) => open && !root.contains(e.target as Node) && close(false)} />

<div {...fieldAttrs} id={fieldId} class={['tr-field', fieldClass, fieldAttrs?.class]} bind:this={root}>
	{#if label}<span class="tr-label" id="{uid}-label">{label}</span>{/if}
	<button
		{...rest}
		bind:this={trigger}
		type="button"
		class={triggerClass}
		data-size={size}
		data-invalid={!!error}
		{disabled}
		role="combobox"
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls="{uid}-list"
		aria-label={label ? undefined : ariaLabel}
		aria-labelledby={label ? `${uid}-label` : undefined}
		onclick={() => (open ? close() : show())}
		onkeydown={onTriggerKey}
	>
		{#if selected?.icon}<Icon name={selected.icon} />{/if}
		<span class="value" data-placeholder={!selected}>{selected?.label ?? placeholder}</span>
		<Icon name="chevron-down" />
	</button>
	{#if error}<div class="tr-hint" data-error="true">{error}</div>{/if}

	{#if open}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="popover" data-tr-popover data-tr-owner={fieldId} onkeydown={onKey}>
			{#if searchable}
				<div class="filter">
					<Icon name="search" />
					<input
						bind:this={inputEl}
						bind:value={query}
						oninput={() => (active = 0)}
						placeholder="Filter…"
						aria-label="Filter options"
						aria-controls="{uid}-list"
						aria-activedescendant="{uid}-opt-{active}"
					/>
				</div>
			{/if}
			<ul
				id="{uid}-list"
				role="listbox"
				tabindex="-1"
				bind:this={listEl}
				aria-labelledby={label ? `${uid}-label` : undefined}
			>
				{#each filtered as o, i (o.value)}
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<li
						id="{uid}-opt-{i}"
						role="option"
						aria-selected={o.value === value}
						aria-disabled={o.disabled}
						aria-describedby={o.description ? descId(i) : undefined}
						data-active={i === active}
						onpointermove={() => (active = i)}
						onclick={() => choose(o)}
					>
						{#if o.icon}<Icon name={o.icon} />{/if}
						<span class="text"><span>{o.label}</span>{#if o.description}<small id={descId(i)}>{o.description}</small>{/if}</span>
						{#if o.value === value}<Icon name="tick" />{/if}
					</li>
				{:else}
					<li class="empty" role="presentation">No matches</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>

<style>
	.tr-field { position: relative; }
	.trigger {
		display: flex; align-items: center; gap: 6px; width: 100%;
		height: var(--tr-control-h); padding: 0 10px; text-align: left;
		background: var(--tr-surface-container-low); color: var(--tr-on-surface);
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm);
		font: inherit; font-size: max(1em, var(--tr-text-input-min)); cursor: pointer;
		transition: background-color var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease);
	}
	.trigger[data-size='sm'] { height: var(--tr-control-h-sm); font-size: max(var(--tr-text-sm), var(--tr-text-input-min)); }
	.trigger[data-size='lg'] { height: var(--tr-control-h-lg); }
	.trigger:hover:not(:disabled) { background: var(--tr-surface-container); border-color: var(--tr-outline); }
	.trigger:focus-visible, .trigger[aria-expanded='true'] {
		outline: none; background: var(--tr-surface-container); border-color: var(--tr-primary);
		box-shadow: inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring);
	}
	.trigger[data-invalid='true'] { border-color: var(--tr-danger); }
	.trigger:disabled { opacity: 0.5; cursor: not-allowed; }
	.value { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.value[data-placeholder='true'] { color: var(--tr-placeholder); }

	.popover {
		position: absolute; z-index: 50; top: calc(100% + 4px); left: 0; right: 0; min-width: 180px;
		background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-2); overflow: hidden;
	}
	.filter { display: flex; align-items: center; gap: 6px; height: var(--tr-control-h); padding: 0 10px; border-bottom: 1px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); }
	.filter input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); }
	.filter input::placeholder { color: var(--tr-placeholder); }
	ul { margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow-y: auto; outline: none; }
	li { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-sm); cursor: pointer; }
	li .text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-weight: 400; }
	li[data-active='true'] { background: var(--tr-surface-container-highest); }
	li[aria-selected='true'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 600; }
	li[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	li.empty { color: var(--tr-on-surface-variant); cursor: default; }
</style>
