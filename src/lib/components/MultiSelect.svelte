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
	import { untrack } from 'svelte';
	import { cssvars } from '../cssvars.js';
	import Icon from '../icons/Icon.svelte';
	import Popover from './Popover.svelte';
	import OptionList from './OptionList.svelte';
	import type { Option, OptionGroup } from '../types.js';
	import type { HTMLAttributes } from 'svelte/elements';
	import { filterEntries, flatten, widest, type LoadPage, type LoadResult } from '../option-groups.js';
	import { PagedOptions, resolveMissing } from '../paged-options.svelte.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	let {
		options = [],
		loadOptions,
		resolveLabels,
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
		popoverWidth = 'min-trigger',
		popoverMinWidth,
		popoverMaxWidth,
		wrapLabels,
		onchange,
		class: klass,
		labels,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onchange'> & {
		/** Extra class for the root `.tr-field` element. Other attributes (`data-*`, `id`, `style`, `aria-*`, ...) go to that root `<div>`, not the input. */
		class?: string;
		/** An entry can also be a group, `{ group: 'Acme', options: [...] }` (or `{ label: 'Acme', options: [...] }`): it renders as `role="group"` labelled by its heading, typing hides a group with no match, and arrow keys skip the heading. A grouped list is not virtualized. */
		options?: (Option | OptionGroup)[];
		/**
		 * Async source (server search). Receives the query, an AbortSignal for stale requests, and where the page starts (`{ offset: 0 }`
		 * for the first, then `{ cursor: nextCursor, offset: loaded }`). Returns the options (groups too), or `{ options, total?, nextCursor? }`:
		 * with a `nextCursor`, or a `total` above what has loaded, the list loads the next page as it scrolls near the end (or the keyboard
		 * reaches the last option), with a loading row while it loads and a retry row if it fails. A new query aborts the page in flight.
		 */
		loadOptions?: (query: string, signal: AbortSignal, page: LoadPage) => Promise<LoadResult<Option | OptionGroup>>;
		/** Labels for selected values that are not among the loaded options (`loadOptions`): called once, in a batch, with the unknown values on mount and whenever `value` gains some; cached by value. The chips then show labels, not raw values. */
		resolveLabels?: (values: string[]) => Promise<Option[]>;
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
		/** Keep the typed filter text, the filtered results (with every page a paged `loadOptions` loaded) and the open list (with the active option where it was) after picking or removing an option, so several matches can be picked in a row. Escape and blur still clear the text. Default `false`: a pick clears the text. */
		keepQuery?: boolean;
		/**
		 * How wide the dropdown is:
		 * - `'trigger'`: exactly the field's width, at least `popoverMinWidth`.
		 * - `'min-trigger'` (the default, as before): at least the field's width and `popoverMinWidth`; a long option may widen it (the popover's own shrink-to-fit width).
		 * - `'content'`: as wide as the longest option (all of them, or every one loaded while the list is open with `loadOptions`; the width only grows while it is open) (`max-content`), at least the field's width and `popoverMinWidth`, at most
		 *   `popoverMaxWidth` (default: the viewport less 8px), where longer labels wrap (`wrapLabels`) or are cut off. A virtualized list is sized from its 40 options with the most characters (not measured glyph widths), so in rare cases a pixel-wider option with fewer characters can still wrap.
		 * - a number: that many px (only `popoverMinWidth`, when set, is a floor).
		 *
		 * The viewport (less 8px) always caps it, and it flips and clamps like any `Popover`.
		 */
		popoverWidth?: 'trigger' | 'min-trigger' | 'content' | number;
		/** The narrowest the list gets, in px. No floor by default beyond the field's width. */
		popoverMinWidth?: number;
		/** The widest the list gets: a number (px) or a CSS length or percentage (`'32rem'`, `'90vw'`; `'none'` adds no cap of its own). Never wider than the viewport less 8px. The field's width and `popoverMinWidth` win over it. */
		popoverMaxWidth?: number | string;
		/** `true`: long option labels and descriptions wrap onto more lines (breaking long words if they must), with the icon and tick kept level with the first line. `false`: one line each, cut off with an ellipsis. Unset: labels wrap between words, with the icon and tick centred (as before). */
		wrapLabels?: boolean;
		/** Called with the new list of values after the user adds, removes or creates one (a pick, a chip's remove button, Backspace, a comma), once `value` is updated. Not called for programmatic changes to `value`. */
		onchange?: (value: string[]) => void;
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
	let input: HTMLInputElement;
	const known = new SvelteMap<string, string>();
	$effect(() => { for (const o of flatten<Option, OptionGroup>(options)) known.set(String(o.value), o.label); });
	/** The loaded pages of `loadOptions` for the current query. */
	const pl = new PagedOptions(() => loadOptions!, (opts) => { for (const o of opts) known.set(String(o.value), o.label); });
	/** Values already sent to `resolveLabels`. */
	const asked = new Set<string>();
	$effect(() => { if (resolveLabels) resolveMissing(value, (v) => known.has(v), asked, resolveLabels, (o) => known.set(String(o.value), o.label)); });

	const q = $derived(text.trim());
	const base = $derived(loadOptions ? pl.items : filterEntries<Option, OptionGroup>(options, (o) => o.label.toLowerCase().includes(q.toLowerCase())));
	const baseFlat = $derived(flatten<Option, OptionGroup>(base));
	const canCreate = $derived(
		allowCreate && !!q && !value.includes(q) && !baseFlat.some((o) => o.label.toLowerCase() === q.toLowerCase() || String(o.value) === q)
	);
	const shown = $derived<(Option | OptionGroup)[]>(canCreate ? [...base, { value: q, label: L.create(q), icon: 'plus' }] : base);
	/** Every option in keyboard order, group headings left out. */
	const shownFlat = $derived(flatten<Option, OptionGroup>(shown));
	/** Rows the keyboard moves through: the options (and the Create row), and the retry row after a failed page. */
	const rows = $derived(shownFlat.length + (pl.failed ? 1 : 0));

	let timer: ReturnType<typeof setTimeout>;
	/** A typed query has not produced results yet: the list on screen is stale. */
	let pending = $state(false);
	$effect(() => () => { clearTimeout(timer); pl.abort(); });
	async function run(term: string) {
		if (await pl.start(term)) pending = false;
	}
	/** Move the active option by `d`; reaching the last loaded option of a paged source loads the next page (and ArrowDown waits there for it). */
	function step(d: number) {
		const last = baseFlat.length - 1;
		if (d > 0 && active === last && (pl.hasMore || pl.more)) { pl.next(); return; }
		active = (active + d + rows) % Math.max(rows, 1);
		if (active === last) pl.next();
	}

	/** `popoverWidth="content"`: every option (static), or every one loaded since the list opened (`loadOptions`), so the width only grows while it is open. */
	const allFlat = $derived(flatten<Option, OptionGroup>(options));
	let seenLoaded = $state<Option[]>([]);
	$effect(() => {
		if (!open || !loadOptions || popoverWidth !== 'content') { seenLoaded = []; return; }
		// the options only: the synthetic "Create …" row is left out, as it is with static options
		const add = baseFlat.filter((o) => !untrack(() => seenLoaded).some((s) => s.value === o.value));
		if (add.length) seenLoaded = widest([...untrack(() => seenLoaded), ...add]);
	});
	const sizerOptions = $derived(loadOptions ? seenLoaded : widest(allFlat));
	let sizerW = $state(0);
	/** The widest the sizer has been since the list opened: its floor, so the list never narrows while open (a running maximum). */
	let grown = $state(0);
	$effect(() => { if (!open) { grown = 0; sizerW = 0; } else if (sizerW > untrack(() => grown)) grown = sizerW; });

	/** Every change the user makes goes through here. */
	function change(next: string[]) {
		value = next;
		onchange?.(next);
	}
	const toggle = (v: string) => change(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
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
		if (text.endsWith(',') && allowCreate) { text = text.slice(0, -1); if (q && !value.includes(q)) { const tag = q; text = ''; change([...value, tag]); } return; }
		if (loadOptions) { pending = true; pl.abort(); clearTimeout(timer); timer = setTimeout(() => run(q), debounce); }
	}
	const nameOf = (v: string) => known.get(v) ?? v;
	const removeLabel = (v: string) => L.remove(nameOf(v));
	// focus and click both open the list: load only when it opens, not twice
	function openList() { if (disabled || open) return; open = true; if (loadOptions && !q) run(''); }
	function onKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') { e.preventDefault(); open ? step(1) : openList(); }
		else if (e.key === 'ArrowUp') { e.preventDefault(); open ? step(-1) : openList(); }
		else if (e.key === 'End' && open && loadOptions && baseFlat.length) { active = baseFlat.length - 1; pl.next(); } // the caret moves to the end too
		else if (e.key === 'Enter' && pending) {
			e.preventDefault(); // results for what was typed haven't arrived — don't pick from the old list
			if (allowCreate && q && !value.includes(q)) { const tag = q; known.set(tag, tag); text = ''; change([...value, tag]); }
		}
		else if (e.key === 'Enter' && open && pl.failed && active === shownFlat.length) { e.preventDefault(); pl.retry(); }
		else if (e.key === 'Enter' && open && shownFlat[active]) { e.preventDefault(); choose(shownFlat[active]); }
		else if (e.key === 'Backspace' && !text && value.length) change(value.slice(0, -1));
	}
</script>

<div {...rest} class={['tr-field', klass]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-anchor">
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
		<div class="tr-control tr-chips multi" data-invalid={invalid} data-disabled={disabled} onclick={() => input.focus()}>
			<span class="chips" role={disabled ? 'group' : undefined} aria-disabled={disabled ? 'true' : undefined} aria-label={disabled && value.length ? (label ?? ariaLabel) : undefined}>
			{#each value as v (v)}
				<span class="chip">
					{nameOf(v)}
					<button type="button" aria-label={removeLabel(v)} {disabled} onclick={(e) => { e.stopPropagation(); toggle(v); }}><Icon name="cross" /></button>
				</span>
			{/each}
			</span>
			<input
				class="tr-bare" {id} aria-label={label ? undefined : ariaLabel} bind:this={input} bind:value={text} placeholder={value.length ? '' : (placeholder ?? L.placeholder)} {disabled} autocomplete="off"
				aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], err && `${id}-err`)}
				role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls="{id}-list"
				aria-activedescendant={open && active < rows ? `${id}-list-opt-${active}` : undefined}
				onfocus={openList} onclick={openList} oninput={onInput} onkeydown={onKey} onblur={dropQuery}
			/>
		</div>
		<Popover bind:open onclose={dropQuery} matchWidth={popoverWidth === 'trigger'} width={popoverWidth === 'content' || typeof popoverWidth === 'number' ? popoverWidth : undefined} minWidth={popoverMinWidth} maxWidth={popoverMaxWidth}>
			{#if wrapLabels != null || popoverWidth === 'content'}
				<div class="pop" data-wrap={wrapLabels}>{@render list()}</div>
			{:else}{@render list()}{/if}
		</Popover>
	</div>
	{#snippet list()}
			<OptionList id="{id}-list" options={shown} {active} selected={value} query={q} loading={pl.loading} {listMaxHeight} {showCount} extraRows={canCreate ? 1 : 0}
				virtualizeAbove={pl.paged ? 0 : virtualizeAbove} total={pl.total}
				hasMore={pl.hasMore && !pending} loadingMore={pl.more} failed={pl.failed} onmore={() => pl.next()} onretry={() => pl.retry()}
				emptyText={allowCreate ? L.typeToCreate : L.noMatches} labels={L.list} onchoose={choose} onhover={(i) => (active = i)} />
			{#if popoverWidth === 'content'}
				<!-- the widest options, on one line: the list's content width with a virtualized list (absolute rows), and kept while typing:
				     static options are all measured; loaded ones accumulate, and the width never shrinks while the list is open -->
				<div class="sizer" aria-hidden="true" bind:offsetWidth={sizerW} {@attach cssvars(() => ({ 'min-width': grown ? `min(${grown}px, 100vw - 8px)` : undefined }))}>
					{#each sizerOptions as o, k (k)}<div class="sizer-row">{#if o.icon}<Icon name={o.icon} />{/if}<span class="text"><span>{o.label}</span>{#if o.description}<small>{o.description}</small>{/if}</span><Icon name="tick" /></div>{/each}
				</div>
			{/if}
	{/snippet}
	{#if name}{#each value as v (v)}<input type="hidden" {name} value={v} {disabled} />{/each}{/if}
	{#if err}<div class="tr-hint" id="{id}-err" data-error="true">{err}</div>{/if}
</div>

<style>
	.multi { flex-wrap: wrap; padding: 3px 6px; gap: 4px; cursor: text; }
	.multi .tr-bare { flex: 1 1 80px; height: var(--tr-control-h-sm); }
	.chip { display: inline-flex; align-items: center; gap: 2px; height: var(--tr-control-h-sm); padding: 0 2px 0 8px; border-radius: var(--tr-radius-pill); background: var(--tr-primary-container); color: var(--tr-on-primary-container); font-size: var(--tr-text-sm); font-weight: 600; }
	.chips { display: contents; }
	.multi[data-disabled='true'] .chip { background: var(--tr-surface-container-high); color: var(--tr-on-surface-variant); }
	.multi[data-disabled='true'] .chip button { opacity: 0.5; cursor: not-allowed; }
	.chip button { display: grid; place-items: center; width: 20px; height: 20px; padding: 0; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer; }
	.chip button:hover { background: color-mix(in srgb, currentColor 15%, transparent); }
	.chip button:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	/* mirrors an OptionList row (list padding 4px, row padding 0 8px, gap 8px), bold as a chosen option is */
	/* a scroller with a gutter, like the list: classic scrollbars take the same width from both, so the longest option still fits on one line */
	.sizer { box-sizing: border-box; height: 0; padding-inline: 4px; overflow-x: hidden; overflow-y: scroll; scrollbar-gutter: stable; visibility: hidden; }
	.sizer-row { display: flex; align-items: center; gap: 8px; padding: 0 8px; font-weight: 600; white-space: nowrap; }
	.sizer-row .text { display: flex; flex-direction: column; }
	.sizer small { font-size: var(--tr-text-xs); }
	/* wrapLabels: the first line of the label stays where a one-line row has it, and the icon and tick stay level with it */
	.pop[data-wrap='true'] :global(.opt) { align-items: flex-start; overflow-wrap: anywhere; }
	.pop[data-wrap='true'] :global(.opt > .text) { padding-block: calc((var(--tr-control-h) - 1lh) / 2); }
	.pop[data-wrap='true'] :global(.opt > .tr-icon) { flex: none; margin-block: calc((var(--tr-control-h) - 16px) / 2); }
	.pop[data-wrap='false'] :global(.opt > .text > *) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
