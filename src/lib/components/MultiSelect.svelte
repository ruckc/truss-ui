<script module lang="ts">
	import type { OptionListLabels } from './OptionList.svelte';
	export type MultiSelectLabels = {
		/** Placeholder of the input (when no `placeholder` is given). */
		placeholder: string;
		/** Text of the option that creates a tag (`allowCreate`), from the typed text. */
		create: (text: string) => string;
		/** Accessible name of the button that removes a tag, from the tag's label. */
		remove: (name: string) => string;
		/** Text of the empty list. */
		noMatches: string;
		/** Text of the empty list when tags can be created. */
		typeToCreate: string;
		/** Texts of the option list (the loading text). */
		list: Partial<OptionListLabels>;
	};
	const DEFAULTS: MultiSelectLabels = { placeholder: 'Add…', create: (t) => `Create “${t}”`, remove: (n) => `Remove ${n}`, noMatches: 'No matches', typeToCreate: 'Type to create a tag', list: {} };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { SvelteMap } from 'svelte/reactivity';
	import Icon from '../icons/Icon.svelte';
	import Popover from './Popover.svelte';
	import OptionList from './OptionList.svelte';
	import type { Option, OptionGroup } from '../types.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import { filterEntries, flatten, unwrapLoad, type LoadResult } from '../option-groups.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	let {
		options = [],
		loadOptions,
		value = $bindable([]),
		label,
		ariaLabel,
		placeholder,
		allowCreate = false,
		disabled = false,
		error,
		issues,
		name,
		multiple: _m,
		'aria-invalid': ariaInv,
		debounce = 200,
		virtualizeAbove = 100,
		listMaxHeight,
		showCount = true,
		keepQuery = false,
		class: klass,
		labels,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** Extra class for the root `.tr-field` element. Other attributes (`data-*`, `id`, `style`, `aria-*`, ...) go to that root `<div>`, not the input. */
		class?: string;
		/** An entry can also be a group, `{ group: 'Acme', options: [...] }` (or `{ label: 'Acme', options: [...] }`): it renders as `role="group"` labelled by its heading, typing hides a group with no match, and arrow keys skip the heading. A grouped list is not virtualized. */
		options?: (Option | OptionGroup)[];
		/** Async source (server search). May return groups too. */
		loadOptions?: (query: string, signal: AbortSignal) => Promise<LoadResult<Option | OptionGroup>>;
		value?: string[];
		label?: string;
		/** Accessible name when no visible `label` is shown. */
		ariaLabel?: string;
		placeholder?: string;
		/** Offer `Create "text"`; Enter or comma commits free text as a new tag. */
		allowCreate?: boolean;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.scopes.issues()}`). Shown as the error text; the input gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name: one hidden `<input>` per selected value is rendered, so a native form post submits multiple entries. Use with `{...f.scopes.as('select multiple')}`. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		multiple?: boolean;
		debounce?: number;
		/** Render only the visible options once more than this many are listed (a virtualized listbox with `aria-setsize` / `aria-posinset` on every option). `Infinity` turns it off. */
		virtualizeAbove?: number;
		/** The tallest the option list grows before it scrolls: a number (px) or a CSS length. Default `min(360px, 50dvh)`, so a short viewport keeps the list inside it. Virtualization works with any height. */
		listMaxHeight?: number | string;
		/** Show a compact count under the list ("14 matches" while typing, "Showing 50 of 1,240" when `loadOptions` returns a `total`, "680 options" without a query only when the list overflows) and announce it politely. `false` turns both off. */
		showCount?: boolean;
		/** Keep the typed filter text, the filtered results and the open list (with the active option where it was) after picking or removing an option, so several matches can be picked in a row. Escape and blur still clear the text. Default `false`: a pick clears the text. */
		keepQuery?: boolean;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<MultiSelectLabels>;
	} = $props();
	const L = useLabels('MultiSelect', DEFAULTS, () => labels);

	const id = $props.id();
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(ariaInv));
	let open = $state(false);
	let text = $state('');
	let active = $state(0);
	let items = $state<(Option | OptionGroup)[]>([]);
	let loading = $state(false);
	/** The server's total for the current results (`loadOptions` returning `{ options, total }`). */
	let total = $state<number | undefined>();
	let input: HTMLInputElement;
	const known = new SvelteMap<string, string>();
	$effect(() => { for (const o of flatten<Option, OptionGroup>(options)) known.set(String(o.value), o.label); });

	const q = $derived(text.trim());
	const base = $derived(loadOptions ? items : filterEntries<Option, OptionGroup>(options, (o) => o.label.toLowerCase().includes(q.toLowerCase())));
	const baseFlat = $derived(flatten<Option, OptionGroup>(base));
	const canCreate = $derived(
		allowCreate && !!q && !value.includes(q) && !baseFlat.some((o) => o.label.toLowerCase() === q.toLowerCase() || String(o.value) === q)
	);
	const shown = $derived<(Option | OptionGroup)[]>(canCreate ? [...base, { value: q, label: L.create(q), icon: 'plus' }] : base);
	/** Every option in keyboard order, group headings left out. */
	const shownFlat = $derived(flatten<Option, OptionGroup>(shown));

	let timer: ReturnType<typeof setTimeout>;
	let ctrl: AbortController | undefined;
	/** A typed query has not produced results yet: the list on screen is stale. */
	let pending = $state(false);
	$effect(() => () => { clearTimeout(timer); ctrl?.abort(); });
	async function run(term: string) {
		ctrl?.abort();
		const c = (ctrl = new AbortController());
		loading = true;
		try {
			const r = await loadOptions!(term, c.signal);
			if (c.signal.aborted) return;
			const u = unwrapLoad(r);
			items = u.options; total = u.total;
			for (const o of flatten<Option, OptionGroup>(u.options)) known.set(String(o.value), o.label);
		} catch { if (!c.signal.aborted) items = [], total = undefined; }
		finally { if (!c.signal.aborted) { loading = false; pending = false; } }
	}

	const toggle = (v: string) => (value = value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
	function choose(o: Option) {
		if (canCreate && String(o.value) === q && o.label === L.create(q)) known.set(String(o.value), String(o.value));
		const created = canCreate && String(o.value) === q;
		toggle(String(o.value));
		if (!keepQuery || created) { text = ''; active = 0; if (loadOptions) run(''); }
		input.focus();
	}
	/** `keepQuery` only: the kept filter is dropped once the list closes or the input loses focus. */
	function dropQuery() {
		if (!keepQuery || !text) return;
		text = ''; active = 0; pending = false; clearTimeout(timer);
		if (loadOptions) run('');
	}
	function onInput() {
		open = true; active = 0;
		if (text.endsWith(',') && allowCreate) { text = text.slice(0, -1); if (q && !value.includes(q)) { value = [...value, q]; text = ''; } return; }
		if (loadOptions) { pending = true; ctrl?.abort(); clearTimeout(timer); timer = setTimeout(() => run(q), debounce); }
	}
	const nameOf = (v: string) => known.get(v) ?? v;
	const removeLabel = (v: string) => L.remove(nameOf(v));
	function openList() { if (disabled) return; open = true; if (loadOptions && !q) run(''); }
	function onKey(e: KeyboardEvent) {
		const n = shownFlat.length;
		if (e.key === 'ArrowDown') { e.preventDefault(); open ? (active = (active + 1) % Math.max(n, 1)) : openList(); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); open ? (active = (active - 1 + n) % Math.max(n, 1)) : openList(); }
		else if (e.key === 'Enter' && pending) {
			e.preventDefault(); // results for what was typed haven't arrived — don't pick from the old list
			if (allowCreate && q && !value.includes(q)) { known.set(q, q); value = [...value, q]; text = ''; }
		}
		else if (e.key === 'Enter' && open && shownFlat[active]) { e.preventDefault(); choose(shownFlat[active]); }
		else if (e.key === 'Backspace' && !text && value.length) value = value.slice(0, -1);
	}
</script>

<div {...rest} class={['tr-field', klass]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="tr-control multi" data-invalid={invalid} data-disabled={disabled} onclick={() => input.focus()}>
			{#each value as v (v)}
				<span class="chip">
					{nameOf(v)}
					<button type="button" aria-label={removeLabel(v)} {disabled} onclick={(e) => { e.stopPropagation(); toggle(v); }}><Icon name="cross" /></button>
				</span>
			{/each}
			<input
				class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} placeholder={value.length ? '' : (placeholder ?? L.placeholder)} {disabled} autocomplete="off"
				aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], err && `${id}-err`)}
				role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="{id}-list"
				aria-activedescendant={open && shownFlat.length ? `${id}-list-opt-${active}` : undefined}
				onfocus={openList} onclick={openList} oninput={onInput} onkeydown={onKey} onblur={dropQuery}
			/>
		</div>
		<Popover bind:open onclose={dropQuery}>
			<OptionList id="{id}-list" options={shown} {active} selected={value} query={q} {loading} {virtualizeAbove} {listMaxHeight} {showCount} {total} extraRows={canCreate ? 1 : 0}
				emptyText={allowCreate ? L.typeToCreate : L.noMatches} labels={L.list} onchoose={choose} onhover={(i) => (active = i)} />
		</Popover>
	</div>
	{#if name}{#each value as v (v)}<input type="hidden" {name} value={v} {disabled} />{/each}{/if}
	{#if err}<div class="tr-hint" id="{id}-err" data-error="true">{err}</div>{/if}
</div>

<style>
	.multi { flex-wrap: wrap; padding: 3px 6px; gap: 4px; cursor: text; }
	.multi .tr-bare { flex: 1 1 80px; height: var(--tr-control-h-sm); }
	.chip { display: inline-flex; align-items: center; gap: 2px; height: var(--tr-control-h-sm); padding: 0 2px 0 8px; border-radius: var(--tr-radius-pill); background: var(--tr-primary-container); color: var(--tr-on-primary-container); font-size: var(--tr-text-sm); font-weight: 600; }
	.chip button { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
	.chip button:hover { background: color-mix(in srgb, currentColor 15%, transparent); }
	.chip button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
</style>
