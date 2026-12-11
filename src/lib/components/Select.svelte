<script module lang="ts">
	export type SelectLabels = {
		/** Text of the trigger when nothing is selected (when no `placeholder` is given). */
		placeholder: string;
		/** Placeholder of the filter input of a `searchable` select. */
		filterPlaceholder: string;
		/** Accessible name of the filter input. */
		filterOptions: string;
		/** Text of the empty list. */
		noMatches: string;
	};
	const DEFAULTS: SelectLabels = { placeholder: 'Select…', filterPlaceholder: 'Filter…', filterOptions: 'Filter options', noMatches: 'No matches' };
</script>

<script lang="ts" generics="V extends string | number | null">
	import { useLabels } from '../labels.js';
	import { tick } from 'svelte';
	import Icon from '../icons/Icon.svelte';
	import Popover from './Popover.svelte';
	import VirtualList from './VirtualList.svelte';
	import type { HTMLAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';
	import { scrollIntoViewIfPossible } from '../env.js';
	import { filterEntries, flatten, isGroup, sectionsOf, widest } from '../option-groups.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	type Option = { value: V; label: string; icon?: IconSource; description?: string; disabled?: boolean };
	/** A labelled set of options, rendered as `role="group"` with the name as its heading. Name it with `group` (or `label`). Mix groups and plain options freely. */
	type OptionGroup = { options: Option[]; /** Disables every option in the group. */ disabled?: boolean } & ({ group: string; label?: undefined } | { label: string; group?: undefined });

	let {
		options,
		value = $bindable(),
		label,
		ariaLabel,
		'aria-label': ariaLabelAttr,
		placeholder,
		searchable = true,
		disabled = false,
		error,
		issues,
		name: formName,
		multiple: _m,
		defaultValue: _dv,
		size = 'md',
		virtualizeAbove = 100,
		popoverWidth = 'trigger',
		popoverMinWidth,
		popoverMaxWidth,
		wrapLabels,
		onchange,
		fieldClass,
		fieldAttrs,
		class: klass = '',
		labels,
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'type' | 'role' | 'disabled' | 'value' | 'class' | 'onchange' | 'onclick' | 'onkeydown' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls' | 'aria-labelledby'> & {
		/** `class` and other attributes (`data-testid`, `id`, `aria-describedby`, ...) go to the trigger `<button>` (the control), not the wrapper; `class` is added to `trigger`. Use `fieldClass` / `fieldAttrs` for the outer `.tr-field` `<div>`. */
		class?: string;
		/** Extra class for the outer `.tr-field` wrapper `<div>` (added to `tr-field`). */
		fieldClass?: string;
		/** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `id`, `style`, `aria-*`, ...), e.g. for sizing or layout. The component's own attributes on the wrapper win; `class` is merged with `tr-field`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		/** `description` is shown under the label in the list and is the option's accessible description (`aria-describedby`), not part of its accessible name. An entry can also be a group, `{ group: 'Lifecycle', options: [...] }` (or `{ label: 'Lifecycle', options: [...] }`): it renders as `role="group"` labelled by its heading, and arrow keys skip the heading. */
		options: (Option | OptionGroup)[];
		/** The selected option value. `undefined` means nothing is selected (the placeholder shows); `null` is a real value, matching an option whose `value` is `null` (an explicit "None"). */
		value?: V | null;
		/** Visible caption above the control. It names the control unless `ariaLabel` or `aria-label` is also set. */
		label?: string;
		/** Accessible name. Wins over `label` for the name (the `label` then stays as visible text only), so a caption can differ from the stable name that tests and assistive tech use. */
		ariaLabel?: string;
		/** The standard attribute, the same as `ariaLabel`. When both are set, `ariaLabel` wins; either wins over `label` for the name. */
		'aria-label'?: string;
		placeholder?: string;
		searchable?: boolean;
		disabled?: boolean;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.role.issues()}`). Shown as the error text; the trigger gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. A hidden `<input>` carrying it and the selected value is rendered, so a native form post submits the choice (the trigger itself never posts). Use with `{...f.role.as('select')}`. */
		name?: string;
		/** Ignored (a `.as()` spread may carry it). */
		multiple?: boolean;
		/** Ignored (a `.as()` spread may carry it). */
		defaultValue?: unknown;
		size?: 'sm' | 'md' | 'lg';
		/** Render only the visible options once more than this many match (a virtualized listbox whose options carry `aria-setsize` / `aria-posinset`, the active one always mounted). Applies to lists without groups; a grouped list renders every option. `Infinity` turns it off. */
		virtualizeAbove?: number;
		/**
		 * How wide the dropdown is:
		 * - `'trigger'` (the default): exactly the trigger's width, at least `popoverMinWidth`.
		 * - `'min-trigger'`: at least the trigger's width and `popoverMinWidth`; a long option may widen it (the popover's own shrink-to-fit width).
		 * - `'content'`: as wide as the longest option, whatever the filter (`max-content`), at least the trigger's width and `popoverMinWidth`, at most
		 *   `popoverMaxWidth` (default: the viewport less 8px), where longer labels wrap (`wrapLabels`) or are cut off. A virtualized list is sized from its 40 options with the most characters (not measured glyph widths), so in rare cases a pixel-wider option with fewer characters can still wrap.
		 * - a number: that many px (only `popoverMinWidth`, when set, is a floor).
		 *
		 * The viewport (less 8px) always caps it, and it flips and clamps like any `Popover`.
		 */
		popoverWidth?: 'trigger' | 'min-trigger' | 'content' | number;
		/** The narrowest the dropdown gets, in px. Default 180 (no floor for a numeric `popoverWidth`). */
		popoverMinWidth?: number;
		/** The widest the dropdown gets: a number (px) or a CSS length or percentage (`'32rem'`, `'90vw'`; `'none'` adds no cap of its own). Never wider than the viewport less 8px. The trigger's width and `popoverMinWidth` win over it. */
		popoverMaxWidth?: number | string;
		/** `true`: long option labels and descriptions wrap onto more lines (breaking long words if they must), with the icon and tick kept level with the first line. `false`: one line each, cut off with an ellipsis. Unset: labels wrap between words, with the icon and tick centred (as before). */
		wrapLabels?: boolean;
		/** Called with the newly chosen value after a user selection that changes it. Not called for programmatic changes to `value` or when the chosen option is already selected. The parameter is `V`, which includes `null` only when an option's `value` is `null`. */
		onchange?: (value: V) => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<SelectLabels>;
	} = $props();
	const L = useLabels('Select', DEFAULTS, () => labels);

	const uid = $props.id();
	const name = $derived(ariaLabel ?? ariaLabelAttr);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	const fieldId = $derived(fieldAttrs?.id ?? `${uid}-field`);
	const triggerClass = $derived('trigger ' + klass);
	const groupId = (gi: number) => `${uid}-group-${gi}`;
	const descId = (i: number) => `${uid}-desc-${i}`;
	const nameId = (i: number) => `${uid}-name-${i}`;
	let open = $state(false);
	let query = $state('');
	let active = $state(0);
	let trigger = $state<HTMLButtonElement>();
	let inputEl = $state<HTMLInputElement>();
	let listEl = $state<HTMLElement>();

	/** Every option in display order, group membership flattened (a group's `disabled` applied to each option). */
	const all = $derived(flatten<Option>(options));
	const q = $derived(query.trim().toLowerCase());
	/** What the list renders: the entries left after filtering (a group with no match is dropped), each option with its index in the flat list (keyboard order). */
	const sections = $derived(sectionsOf<Option>(filterEntries<Option>(options, (o) => o.label.toLowerCase().includes(q))));
	const filtered = $derived(sections.flatMap((s) => s.items.map((it) => it.o)));
	const selected = $derived(all.find((o) => o.value === value));
	const virtual = $derived(filtered.length > virtualizeAbove && !options.some((e) => isGroup(e)));
	let vlist = $state<{ scrollToIndex: (i: number) => void }>();
	/** `popoverWidth="content"`: the options a hidden sizer lays out on one line, for the popover's width (lazy: read only while open). */
	const sizerOptions = $derived(widest(all));

	async function show() {
		if (disabled) return;
		open = true;
		query = '';
		active = Math.max(0, all.findIndex((o) => o.value === value));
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
		if (!open) return;
		if (virtual) vlist?.scrollToIndex(active);
		else scrollIntoViewIfPossible(document.getElementById(`${uid}-opt-${active}`), { block: 'nearest' });
	});
</script>

<div {...fieldAttrs} id={fieldId} class={['tr-field', fieldClass, fieldAttrs?.class]}>
	{#if label}<span class="tr-label" id="{uid}-label">{label}</span>{/if}
	<button
		{...rest}
		bind:this={trigger}
		type="button"
		class={triggerClass}
		data-size={size}
		data-invalid={invalid}
		{disabled}
		aria-invalid={invalid || undefined}
		aria-describedby={describe(rest['aria-describedby'], err && `${uid}-err`)}
		role="combobox"
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls="{uid}-list"
		aria-label={name}
		aria-labelledby={label && !name ? `${uid}-label` : undefined}
		onclick={() => (open ? close() : show())}
		onkeydown={onTriggerKey}
	>
		{#if selected?.icon}<Icon name={selected.icon} />{/if}
		<span class="value" data-placeholder={!selected}>{selected?.label ?? placeholder ?? L.placeholder}</span>
		<Icon name="chevron-down" />
	</button>
	{#if formName}<input type="hidden" name={formName} value={value == null ? '' : String(value)} {disabled} />{/if}
	{#if err}<div class="tr-hint" id="{uid}-err" data-error="true">{err}</div>{/if}

	<Popover bind:open fixed anchor={trigger} owner={fieldId} matchWidth={popoverWidth === 'trigger'} width={popoverWidth === 'content' || typeof popoverWidth === 'number' ? popoverWidth : undefined}
		minWidth={typeof popoverWidth === 'number' ? popoverMinWidth : (popoverMinWidth ?? 180)} maxWidth={popoverMaxWidth} onclose={(r) => r && trigger?.focus()}>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="popover" data-wrap={wrapLabels} onkeydown={onKey}>
			{#if searchable}
				<div class="filter">
					<Icon name="search" />
					<input
						bind:this={inputEl}
						bind:value={query}
						oninput={() => (active = 0)}
						placeholder={L.filterPlaceholder}
						aria-label={L.filterOptions}
						aria-controls="{uid}-list"
						aria-activedescendant="{uid}-opt-{active}"
					/>
				</div>
			{/if}
			{#if virtual}
				<VirtualList
					bind:this={vlist}
					bind:scroller={listEl}
					id="{uid}-list"
					role="listbox"
					rowRole="none"
					items={filtered}
					itemKey={(o) => o.value}
					row={vrow}
					estimatedHeight={36}
					maxHeight={240}
					pinned={active}
					tabindex={-1}
					aria-label={name}
					aria-labelledby={label && !name ? `${uid}-label` : undefined}
					class="opts"
				/>
			{:else}
				<ul
					id="{uid}-list"
					role="listbox"
					tabindex="-1"
					bind:this={listEl}
					aria-label={name}
					aria-labelledby={label && !name ? `${uid}-label` : undefined}
				>
					{#each sections as s (s.gi)}
						{#if s.group !== undefined}
							<li role="presentation" class="grp">
								<ul role="group" aria-labelledby={groupId(s.gi)}>
									<li role="presentation" class="group-label" id={groupId(s.gi)}>{s.group}</li>
									{#each s.items as it (it.i)}{@render row(it.o, it.i)}{/each}
								</ul>
							</li>
						{:else}
							{@render row(s.items[0].o, s.items[0].i)}
						{/if}
					{:else}
						<li class="empty" role="presentation">{L.noMatches}</li>
					{/each}
				</ul>
			{/if}
			{#if popoverWidth === 'content'}
				<!-- the widest options, on one line: the popover's content width whatever the filter, and with a virtualized list (absolute rows) -->
				<div class="sizer" aria-hidden="true">
					{#each sizerOptions as o, k (k)}<div class="sizer-row">{#if o.icon}<Icon name={o.icon} />{/if}<span class="text"><span>{o.label}</span>{#if o.description}<small>{o.description}</small>{/if}</span><Icon name="tick" /></div>{/each}
				</div>
			{/if}
		</div>
	</Popover>
</div>

{#snippet vrow(o: Option, i: number)}{@render row(o, i)}{/snippet}

{#snippet row(o: Option, i: number)}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus, a11y_no_noninteractive_element_interactions, a11y_no_static_element_interactions -->
	<svelte:element
		this={virtual ? 'div' : 'li'}
		class="opt"
		id="{uid}-opt-{i}"
		role="option"
		aria-selected={o.value === value}
		aria-disabled={o.disabled}
		aria-labelledby={nameId(i)}
		aria-describedby={o.description ? descId(i) : undefined}
		aria-setsize={virtual ? filtered.length : undefined}
		aria-posinset={virtual ? i + 1 : undefined}
		data-active={i === active}
		onpointermove={() => (active = i)}
		onclick={() => choose(o)}
	>
		{#if o.icon}<Icon name={o.icon} />{/if}
		<span class="text"><span id={nameId(i)}>{o.label}</span>{#if o.description}<small id={descId(i)}>{o.description}</small>{/if}</span>
		{#if o.value === value}<Icon name="tick" />{/if}
	</svelte:element>
{/snippet}

<style>
	.tr-field { position: relative; }
	.trigger {
		display: flex; align-items: center; gap: 6px; width: 100%;
		height: var(--tr-control-h); padding: 0 10px; text-align: left;
		background: var(--tr-field-bg, var(--tr-surface-container-low)); color: var(--tr-on-surface);
		border: 1px solid var(--tr-field-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-field, var(--tr-radius-sm));
		box-shadow: var(--tr-field-shadow, none);
		font: inherit; font-size: max(1em, var(--tr-text-input-min)); cursor: pointer;
		transition: background-color var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease);
	}
	.trigger[data-size='sm'] { height: var(--tr-control-h-sm); font-size: max(var(--tr-text-sm), var(--tr-text-input-min)); }
	.trigger[data-size='lg'] { height: var(--tr-control-h-lg); }
	.trigger:hover:not(:disabled) { background: var(--tr-field-bg-hover, var(--tr-surface-container)); border-color: var(--tr-field-border-color-hover, var(--tr-outline)); }
	.trigger:focus-visible, .trigger[aria-expanded='true'] {
		outline: none; background: var(--tr-field-bg-hover, var(--tr-surface-container)); border-color: var(--tr-field-border-color-focus, var(--tr-primary));
		box-shadow: var(--tr-field-shadow-focus, inset 0 -2px 0 var(--tr-primary), var(--tr-focus-ring));
	}
	.trigger[data-invalid='true'] { border-color: var(--tr-danger); }
	.trigger[data-invalid='true']:not(:focus-visible, [aria-expanded='true']) { box-shadow: var(--tr-field-shadow-invalid, var(--tr-field-shadow, none)); }
	.trigger:disabled { opacity: 0.5; cursor: not-allowed; }
	.value { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.value[data-placeholder='true'] { color: var(--tr-placeholder); }

	.popover { overflow: hidden; border-radius: var(--tr-radius-menu, var(--tr-radius-md)); }
	.filter { display: flex; align-items: center; gap: 6px; height: var(--tr-control-h); padding: 0 10px; border-bottom: 1px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); }
	/* width 0: the input adds nothing to a content-sized popover's width (#371); flex still fills the row */
	.filter input { flex: 1; width: 0; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); }
	.filter input::placeholder { color: var(--tr-placeholder); }
	ul, :global(.opts) { margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow-y: auto; outline: none; }
	li, .opt { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-item, var(--tr-radius-sm)); cursor: pointer; }
	.opt .text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); font-weight: 400; }
	.opt[data-active='true'] { background: var(--tr-item-hover-bg, var(--tr-surface-container-highest)); color: var(--tr-item-hover-color, inherit); box-shadow: var(--tr-item-active-shadow, none); }
	.opt[aria-selected='true'] { color: var(--tr-primary-text, var(--tr-primary)); font-weight: 600; }
	.opt[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	.group-label { min-height: 0; padding: 8px 8px 4px; font-size: var(--tr-text-xs); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--tr-on-surface-variant); cursor: default; }
	li.grp { display: block; min-height: 0; padding: 0; cursor: default; }
	ul[role='group'] { max-height: none; overflow: visible; padding: 0; }
	li.empty { color: var(--tr-on-surface-variant); cursor: default; }
	/* a scroller with a gutter, like the list: classic scrollbars take the same width from both, so the longest option still fits on one line */
	.sizer { height: 0; padding-inline: 4px; overflow-x: hidden; overflow-y: scroll; scrollbar-gutter: stable; visibility: hidden; }
	/* mirrors an option row (padding 0 8px, gap 8px), bold as the chosen option is */
	.sizer-row { display: flex; align-items: center; gap: 8px; padding: 0 8px; font-weight: 600; white-space: nowrap; }
	.sizer-row .text { display: flex; flex-direction: column; line-height: 1.2; }
	/* wrapLabels: the first line of the label stays where a one-line row has it, and the icon and tick stay level with it */
	.popover[data-wrap='true'] .opt { align-items: flex-start; overflow-wrap: anywhere; }
	.popover[data-wrap='true'] .opt .text { padding-block: calc((var(--tr-control-h) - 1lh) / 2); }
	.popover[data-wrap='true'] .opt > :global(.tr-icon) { flex: none; margin-block: calc((var(--tr-control-h) - 16px) / 2); }
	.popover[data-wrap='false'] .opt .text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
