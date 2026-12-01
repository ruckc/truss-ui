<script module lang="ts">
	import type { OptionListLabels } from './OptionList.svelte';
	export type ComboboxLabels = {
		/** Placeholder of the input (when no `placeholder` is given). */
		placeholder: string;
		/** Flag for a value that is not among the options (when no `unknownText` is given). */
		notInList: string;
		/** Accessible name of the clear button. */
		clear: string;
		/** Text of the empty list. */
		noMatches: string;
		/** Text of the empty list when free text is allowed. */
		useText: string;
		/** Texts of the option list (the loading text). */
		list: Partial<OptionListLabels>;
	};
	const DEFAULTS: ComboboxLabels = { placeholder: 'Type to search…', notInList: 'Not in the list', clear: 'Clear', noMatches: 'No matches', useText: 'Press Enter to use this text', list: {} };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { SvelteMap } from 'svelte/reactivity';
	import Button from './Button.svelte';
	import Popover from './Popover.svelte';
	import OptionList from './OptionList.svelte';
	import { consumeEscape } from '../popover.js';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import type { Option, OptionGroup } from '../types.js';
	import { filterEntries, flatten, type LoadPage, type LoadResult } from '../option-groups.js';
	import { PagedOptions, resolveMissing } from '../paged-options.svelte.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	let {
		options = [],
		loadOptions,
		resolveLabels,
		value = $bindable(),
		text = $bindable(''),
		oninput,
		onkeydown,
		label,
		ariaLabel,
		placeholder,
		allowCustom = false,
		showDetail = false,
		unknownText,
		disabled = false,
		error,
		issues,
		name,
		defaultValue: _dv,
		debounce = 200,
		virtualizeAbove = 100,
		listMaxHeight,
		showCount = true,
		fieldClass,
		fieldAttrs,
		class: klass = '',
		labels,
		...rest
	}: Omit<HTMLInputAttributes, 'children' | 'type' | 'role' | 'id' | 'value' | 'class' | 'disabled' | 'placeholder' | 'onclick' | 'oninput' | 'onkeydown' | 'onblur' | 'aria-label' | 'aria-autocomplete' | 'aria-expanded' | 'aria-controls' | 'aria-activedescendant'> & {
		/** `class` and other attributes (`data-testid`, `name`, `aria-describedby`, ...) go to the text `<input>` (the control), not the wrapper; `class` is added to `tr-bare`. Use `fieldClass` / `fieldAttrs` for the outer `.tr-field` `<div>`. */
		class?: string;
		/** Extra class for the outer `.tr-field` wrapper `<div>` (added to `tr-field`). */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `id`, `style`, `aria-*`, ...), e.g. for sizing or layout. The component's own attributes on the wrapper win; `class` is merged with `tr-field`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** `description` is shown under the label in the list and is the option's accessible description (`aria-describedby`), not part of its accessible name. An entry can also be a group, `{ group: 'Acme', options: [...] }` (or `{ label: 'Acme', options: [...] }`): it renders as `role="group"` labelled by its heading, typing hides a group with no match, and arrow keys skip the heading. A grouped list is not virtualized. */
		options?: (Option | OptionGroup)[];
		/**
		 * Async source (server search). Receives the query, an AbortSignal for stale requests, and where the page starts (`{ offset: 0 }`
		 * for the first, then `{ cursor: nextCursor, offset: loaded }`). Returns the options (groups too), or `{ options, total?, nextCursor? }`:
		 * with a `nextCursor`, or a `total` above what has loaded, the list loads the next page as it scrolls near the end (or the keyboard
		 * reaches the last option), with a loading row while it loads and a retry row if it fails. A new query aborts the page in flight.
		 */
		loadOptions?: (query: string, signal: AbortSignal, page: LoadPage) => Promise<LoadResult<Option | OptionGroup>>;
		/** Labels for a `value` that is not among the loaded options (`loadOptions`): called with the unknown values on mount and when `value` changes, cached by value. The input then shows the label, not the raw value. */
		resolveLabels?: (values: string[]) => Promise<Option[]>;
		value?: string;
		/** The text currently in the input (what the user typed, or the selected label). Bindable; writing to it replaces the input text. */
		text?: string;
		/** Called on every keystroke in the input; read the typed text with `e.currentTarget.value` (or `bind:text`). Fires before the list filters. */
		oninput?: (e: Event & { currentTarget: HTMLInputElement }) => void;
		/** Called first on every keydown. Calling `e.preventDefault()` skips the built-in handling (arrows, Enter, Escape), e.g. to handle Enter yourself. */
		onkeydown?: (e: KeyboardEvent & { currentTarget: HTMLInputElement }) => void;
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		placeholder?: string;
		/** Accept free text as the value when nothing is picked. */
		allowCustom?: boolean;
		/** Show the selected option's `description` under the field, and (with `allowCustom`) flag a value that is not one of the options with `unknownText`. Both lines are linked to the input with `aria-describedby`. */
		showDetail?: boolean;
		/** Wording of the flag for a value that is not among the options (`showDetail` with `allowCustom`). */
		unknownText?: string;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.branch.issues()}`). Shown as the error text; the input gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. It goes to a hidden `<input>` carrying `value` (not the typed text), so a native form post submits the chosen value. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		defaultValue?: unknown;
		debounce?: number;
		/** Render only the visible options once more than this many are listed (a virtualized listbox with `aria-setsize` / `aria-posinset` on every option). `Infinity` turns it off. */
		virtualizeAbove?: number;
		/** The tallest the option list grows before it scrolls: a number (px) or a CSS length. Default `min(360px, 50dvh)`, so a short viewport keeps the list inside it. Virtualization works with any height. */
		listMaxHeight?: number | string;
		/** Show a compact count under the list ("14 matches" while typing, "Showing 50 of 1,240" when `loadOptions` returns a `total`, "680 options" without a query only when the list overflows) and announce it politely. `false` turns both off. */
		showCount?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<ComboboxLabels>;
	} = $props();
	const L = useLabels('Combobox', DEFAULTS, () => labels);

	const id = $props.id();
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	const inputClass = $derived('tr-bare ' + klass);
	let open = $state(false);
	let dirty = $state(false);
	let active = $state(0);
	let input: HTMLInputElement;
	const known = new SvelteMap<string, Option>();
	/** The loaded pages of `loadOptions` for the current query. */
	const pl = new PagedOptions(() => loadOptions!, (opts) => { for (const o of opts) known.set(String(o.value), o); });
	/** Values already sent to `resolveLabels`. */
	const asked = new Set<string>();
	const flat = $derived(flatten<Option, OptionGroup>(options));
	const picked = $derived(value ? (known.get(value) ?? flat.find((o) => String(o.value) === value)) : undefined);
	/** The line under the field: the selected option's description, or the unknown-value flag. */
	const detail = $derived(!showDetail || !value || dirty ? undefined : picked ? picked.description : allowCustom ? (unknownText ?? L.notInList) : undefined);

	const labelOf = (v: string) => known.get(v)?.label ?? v;
	$effect(() => { for (const o of flat) known.set(String(o.value), o); });
	$effect(() => { if (!dirty) text = value ? labelOf(value) : ''; });
	$effect(() => { if (resolveLabels && value) resolveMissing([value], (v) => known.has(v), asked, resolveLabels, (o) => known.set(String(o.value), o)); });

	const shown = $derived(
		loadOptions ? pl.items : filterEntries<Option, OptionGroup>(options, dirty ? (o) => o.label.toLowerCase().includes(text.trim().toLowerCase()) : () => true)
	);
	/** Every option in keyboard order, group headings left out. */
	const shownFlat = $derived(flatten<Option, OptionGroup>(shown));

	/** Rows the keyboard moves through: the options, and the retry row after a failed page. */
	const rows = $derived(shownFlat.length + (pl.failed ? 1 : 0));

	let timer: ReturnType<typeof setTimeout>;
	/** A typed query has not produced results yet (debouncing or in flight): the list on screen is stale. */
	let pending = $state(false);
	$effect(() => () => { clearTimeout(timer); pl.abort(); });

	async function run(q: string) {
		if (await pl.start(q)) pending = false;
	}
	/** Move the active option by `d`; reaching the last loaded option of a paged source loads the next page (and ArrowDown waits there for it). */
	function step(d: number) {
		const last = shownFlat.length - 1;
		if (d > 0 && active === last && (pl.hasMore || pl.more)) { pl.next(); return; }
		active = (active + d + rows) % Math.max(rows, 1);
		if (active === last) pl.next();
	}

	function onInput(e: Event & { currentTarget: HTMLInputElement }) {
		oninput?.(e);
		dirty = true; open = true; active = 0;
		if (loadOptions) { pending = true; pl.abort(); clearTimeout(timer); timer = setTimeout(() => run(text.trim()), debounce); }
	}
	function openList() {
		if (disabled) return;
		open = true;
		if (loadOptions && !dirty) run('');
	}
	function choose(o: Option) {
		value = String(o.value); known.set(value, o);
		text = o.label; dirty = false; open = false;
		if (loadOptions) { pending = false; pl.clear(); } // the next open starts from the full list
	}
	function settle() {
		if (dirty) {
			const t = text.trim();
			if (!t) value = undefined;
			else if (allowCustom) value = t;
		}
		dirty = false;
		text = value ? labelOf(value) : '';
	}
	function onKey(e: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		const was = e.defaultPrevented;
		onkeydown?.(e);
		if (!was && e.defaultPrevented) return;
		if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) openList(); else step(1); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); if (!open) openList(); else step(-1); }
		else if (e.key === 'End' && open && loadOptions && shownFlat.length) { active = shownFlat.length - 1; pl.next(); } // the caret moves to the end too
		else if (e.key === 'Enter') {
			if (pending) { e.preventDefault(); if (allowCustom) settle(); return; } // don't pick from the previous query's list
			if (open && pl.failed && active === shownFlat.length) { e.preventDefault(); pl.retry(); }
			else if (open && shownFlat[active]) { e.preventDefault(); choose(shownFlat[active]); }
			else if (allowCustom) settle();
		} else if (e.key === 'Escape' && (open || dirty)) { consumeEscape(e); open = false; dirty = false; text = value ? labelOf(value) : ''; }
	}
</script>

<div {...fieldAttrs} class={['tr-field', fieldClass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<div class="tr-control" data-trail={!!value && !disabled} data-invalid={invalid} data-disabled={disabled}>
			<input
				{...rest} class={inputClass} {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} placeholder={placeholder ?? L.placeholder} {disabled} autocomplete="off"
				aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], err && `${id}-err`, detail && `${id}-detail`)}
				role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="{id}-list"
				aria-activedescendant={open && active < rows ? `${id}-list-opt-${active}` : undefined}
				onclick={openList} oninput={onInput} onkeydown={onKey} onblur={settle}
			/>
			{#if value && !disabled}
				<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label={L.clear} tabindex={-1}
					onclick={() => { value = undefined; text = ''; dirty = false; input.focus(); }} />
			{/if}
		</div>
		<Popover bind:open>
			<OptionList id="{id}-list" options={shown} {active} selected={value ? [value] : []} query={dirty ? text.trim() : ''} loading={pl.loading} {listMaxHeight} {showCount}
				virtualizeAbove={pl.paged ? 0 : virtualizeAbove} total={pl.total}
				hasMore={pl.hasMore && !pending} loadingMore={pl.more} failed={pl.failed} onmore={() => pl.next()} onretry={() => pl.retry()}
				emptyText={allowCustom ? L.useText : L.noMatches} labels={L.list} onchoose={choose} onhover={(i) => (active = i)} />
		</Popover>
	</div>
	{#if name}<input type="hidden" {name} value={value ?? ''} {disabled} />{/if}
	{#if detail}<div class="tr-hint" id="{id}-detail" data-unknown={!picked || undefined}>{detail}</div>{/if}
	{#if err}<div class="tr-hint" id="{id}-err" data-error="true">{err}</div>{/if}
</div>

<style>
	.tr-hint[data-unknown] { color: var(--tr-warning); }
</style>
