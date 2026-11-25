<script module lang="ts">
	export type TransferListLabels = {
		/** Title of the source list (when no `sourceLabel` is given). */
		source: string;
		/** Title of the target list (when no `targetLabel` is given). */
		target: string;
		/** Accessible name of the button that moves the selected items, from the destination list's title. */
		moveSelected: (to: string) => string;
		/** Accessible name of the button that moves every item, from the destination list's title. */
		moveAll: (to: string) => string;
		/** Accessible name of a list's filter box, from the list's title. */
		filter: (title: string) => string;
		/** Placeholder of the filter boxes. */
		filterPlaceholder: string;
		/** Announcement after a move: the item's label for one item, the count for several, and the destination's title. */
		moved: (items: string[], to: string) => string;
		/** Text of a list with no match for the filter. */
		noMatches: string;
		/** Text of a list with no items. */
		empty: string;
	};
	const DEFAULTS: TransferListLabels = {
		source: 'Available',
		target: 'Selected',
		moveSelected: (to) => `Move selected to ${to}`,
		moveAll: (to) => `Move all to ${to}`,
		filter: (t) => `Filter ${t}`,
		filterPlaceholder: 'Filter…',
		moved: (items, to) => `${items.length === 1 ? items[0] : `${items.length} items`} moved to ${to}`,
		noMatches: 'No matches',
		empty: 'Empty'
	};
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { SvelteSet } from 'svelte/reactivity';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { scrollIntoViewIfPossible } from '../env.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	/** An item of a transfer list. `description` is secondary text under the label and the option's accessible description. */
	type Item = { value: string; label: string; description?: string; disabled?: boolean };
	type Side = 'src' | 'tgt';

	/** `class` and any other attribute (`data-testid`, `id`, `aria-describedby`, ...) go to the `role="group"` that holds both lists; `fieldClass` and `fieldAttrs` go to the outer `.tr-field` `<div>`. */
	let {
		options,
		value = $bindable([]),
		label,
		hint,
		error,
		issues,
		name,
		disabled = false,
		searchable = true,
		sourceLabel,
		targetLabel,
		labels,
		multiple: _m,
		type: _t,
		defaultValue: _dv,
		'aria-invalid': ariaInv,
		onchange,
		fieldClass,
		fieldAttrs,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'class' | 'onchange'> & {
		/** Every item, in the order the source list shows them. */
		options: Item[];
		/** The `value`s in the target list, in the order they were moved there. Bindable. */
		value?: string[];
		/** Visible caption; it names the group. */
		label?: string;
		/** Help text under the lists, linked with `aria-describedby`. */
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.roles.issues()}`). Shown as the error text; the target list gets `aria-invalid`. `error` wins when both are set. */
		issues?: FieldIssue[];
		/** Form field name. One hidden `<input>` per value in the target list, so a native form post submits one entry per item. Use with `{...f.roles.as('select multiple')}`. */
		name?: string;
		disabled?: boolean;
		/** A filter box above each list. Defaults to true. */
		searchable?: boolean;
		/** Heading of the source list. */
		sourceLabel?: string;
		/** Heading of the target list. */
		targetLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<TransferListLabels>;
		/** Ignored (a `.as()` spread may carry it). */
		multiple?: boolean;
		type?: string;
		defaultValue?: unknown;
		'aria-invalid'?: boolean | 'true' | 'false' | 'grammar' | 'spelling';
		/** Called with the new target `value` after items are moved. */
		onchange?: (value: string[]) => void;
		fieldClass?: string;
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		class?: string;
	} = $props();
	const L = useLabels('TransferList', DEFAULTS, () => labels);

	const uid = $props.id();
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(ariaInv));
	const chosen = $derived(new Set(value));
	const byValue = $derived(new Map(options.map((o) => [o.value, o])));
	const all = $derived<Record<Side, Item[]>>({
		src: options.filter((o) => !chosen.has(o.value)),
		tgt: value.map((v) => byValue.get(v)).filter((o): o is Item => !!o)
	});
	let query = $state<Record<Side, string>>({ src: '', tgt: '' });
	const shown = $derived<Record<Side, Item[]>>({
		src: all.src.filter((o) => o.label.toLowerCase().includes(query.src.trim().toLowerCase())),
		tgt: all.tgt.filter((o) => o.label.toLowerCase().includes(query.tgt.trim().toLowerCase()))
	});
	const picked: Record<Side, SvelteSet<string>> = { src: new SvelteSet(), tgt: new SvelteSet() };
	let active = $state<Record<Side, number>>({ src: 0, tgt: 0 });
	let anchor: Record<Side, number> = { src: 0, tgt: 0 };
	let focused = $state<Side | null>(null);
	let live = $state('');
	let flip = false;
	const title = (s: Side) => (s === 'src' ? (sourceLabel ?? L.source) : (targetLabel ?? L.target));
	const optId = (s: Side, i: number) => `${uid}-${s}-opt-${i}`;
	const pickedItems = (s: Side) => shown[s].filter((o) => picked[s].has(o.value) && !o.disabled);
	/** What Enter moves from `s`: the picked items, else the active one. */
	const moving = (s: Side) => (pickedItems(s).length ? pickedItems(s) : shown[s][active[s]] && !shown[s][active[s]].disabled ? [shown[s][active[s]]] : []);
	const movable = (s: Side) => shown[s].filter((o) => !o.disabled);

	function announce(msg: string) { live = msg + ((flip = !flip) ? '' : ' '); }
	function move(from: Side, items: Item[]) {
		if (disabled || !items.length) return;
		const vs = new Set(items.map((o) => o.value));
		value = from === 'src' ? [...value, ...all.src.filter((o) => vs.has(o.value)).map((o) => o.value)] : value.filter((v) => !vs.has(v));
		for (const v of vs) picked[from].delete(v);
		active[from] = Math.max(0, Math.min(active[from], shown[from].length - items.length - 1));
		onchange?.(value);
		announce(L.moved(items.map((i) => i.label), title(from === 'src' ? 'tgt' : 'src')));
	}
	function toggle(s: Side, i: number) {
		const o = shown[s][i];
		if (!o || o.disabled) return;
		if (picked[s].has(o.value)) picked[s].delete(o.value); else picked[s].add(o.value);
		anchor[s] = i;
	}
	function range(s: Side, from: number, to: number) {
		picked[s].clear();
		for (const o of shown[s].slice(Math.min(from, to), Math.max(from, to) + 1)) if (!o.disabled) picked[s].add(o.value);
	}
	function go(s: Side, i: number, extend: boolean) {
		const n = shown[s].length;
		if (!n) return;
		active[s] = Math.max(0, Math.min(n - 1, i));
		if (extend) range(s, anchor[s], active[s]);
		else anchor[s] = active[s];
	}
	function onKey(e: KeyboardEvent, s: Side) {
		const i = active[s];
		const mod = e.ctrlKey || e.metaKey;
		if (e.key === 'ArrowDown') go(s, i + 1, e.shiftKey);
		else if (e.key === 'ArrowUp') go(s, i - 1, e.shiftKey);
		else if (e.key === 'Home') go(s, 0, e.shiftKey);
		else if (e.key === 'End') go(s, shown[s].length - 1, e.shiftKey);
		else if (e.key === ' ') toggle(s, i);
		else if (mod && e.key.toLowerCase() === 'a') { for (const o of movable(s)) picked[s].add(o.value); }
		else if (e.key === 'Enter' || e.key === (s === 'src' ? 'ArrowRight' : 'ArrowLeft')) move(s, moving(s));
		else return;
		e.preventDefault();
	}
	$effect(() => {
		for (const s of ['src', 'tgt'] as const) if (focused === s) scrollIntoViewIfPossible(document.getElementById(optId(s, active[s])), { block: 'nearest' });
	});
	$effect(() => {
		// keep the active row inside a list that shrank (a filter, a move)
		for (const s of ['src', 'tgt'] as const) if (active[s] > 0 && active[s] >= shown[s].length) active[s] = Math.max(0, shown[s].length - 1);
	});
</script>

<div {...fieldAttrs} class={['tr-field', fieldClass, fieldAttrs?.class]}>
	{#if label}<span class="tr-label" id="{uid}-label">{label}</span>{/if}
	<div class="tlw">
	<div
		{...rest} class={['tl', klass]} role="group" aria-labelledby={label ? `${uid}-label` : undefined} data-invalid={invalid} data-disabled={disabled}
		aria-describedby={describe(rest['aria-describedby'], hint && `${uid}-hint`, err && `${uid}-err`)}
	>
		{@render pane('src')}
		<div class="mid">
			<Button variant="outlined" intent="neutral" size="sm" icon="chevron-right" aria-label={L.moveSelected(title('tgt'))} disabled={disabled || !pickedItems('src').length} onclick={() => move('src', pickedItems('src'))} />
			<Button variant="outlined" intent="neutral" size="sm" icon="arrow-right" aria-label={L.moveAll(title('tgt'))} disabled={disabled || !movable('src').length} onclick={() => move('src', movable('src'))} />
			<Button variant="outlined" intent="neutral" size="sm" icon="chevron-left" aria-label={L.moveSelected(title('src'))} disabled={disabled || !pickedItems('tgt').length} onclick={() => move('tgt', pickedItems('tgt'))} />
			<Button variant="outlined" intent="neutral" size="sm" icon="arrow-left" aria-label={L.moveAll(title('src'))} disabled={disabled || !movable('tgt').length} onclick={() => move('tgt', movable('tgt'))} />
		</div>
		{@render pane('tgt')}
	</div>
	</div>
	{#if name}{#each value as v (v)}<input type="hidden" {name} value={v} {disabled} />{/each}{/if}
	{#if hint}<div class="tr-hint" id="{uid}-hint">{hint}</div>{/if}
	{#if err}<div class="tr-hint" id="{uid}-err" data-error="true">{err}</div>{/if}
	<div class="sr" role="status" aria-live="polite">{live}</div>
</div>

{#snippet pane(s: Side)}
	<div class="pane">
		<div class="hd"><span class="ttl" id="{uid}-{s}-title">{title(s)}</span><span class="cnt" aria-hidden="true">{picked[s].size ? `${picked[s].size}/` : ''}{all[s].length}</span></div>
		{#if searchable}
			<div class="filter">
				<Icon name="search" />
				<input type="search" bind:value={query[s]} aria-label={L.filter(title(s))} placeholder={L.filterPlaceholder} {disabled} />
			</div>
		{/if}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<ul
			role="listbox" aria-multiselectable="true" aria-labelledby="{uid}-{s}-title" tabindex={disabled ? -1 : 0}
			aria-activedescendant={shown[s].length ? optId(s, active[s]) : undefined} aria-disabled={disabled || undefined}
			aria-invalid={s === 'tgt' && invalid ? true : undefined} aria-describedby={s === 'tgt' ? describe(hint && `${uid}-hint`, err && `${uid}-err`) : undefined}
			onkeydown={(e) => !disabled && onKey(e, s)} onfocus={() => (focused = s)} onblur={() => (focused = null)}
		>
			{#each shown[s] as o, i (o.value)}
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id={optId(s, i)} role="option" aria-selected={picked[s].has(o.value)} aria-disabled={o.disabled || undefined}
					aria-labelledby="{optId(s, i)}-name" aria-describedby={o.description ? `${optId(s, i)}-desc` : undefined}
					data-active={focused === s && i === active[s] ? '' : undefined}
					onpointerdown={(e) => e.preventDefault()}
					onclick={(e) => { if (disabled) return; (e.currentTarget as HTMLElement).closest('ul')?.focus(); active[s] = i; if (e.shiftKey) range(s, anchor[s], i); else toggle(s, i); }}
					ondblclick={() => move(s, [o])}
				>
					<span class="text"><span id="{optId(s, i)}-name">{o.label}</span>{#if o.description}<small id="{optId(s, i)}-desc">{o.description}</small>{/if}</span>
					{#if picked[s].has(o.value)}<Icon name="tick" />{/if}
				</li>
			{:else}
				<li class="empty" role="presentation">{query[s].trim() ? L.noMatches : L.empty}</li>
			{/each}
		</ul>
	</div>
{/snippet}

<style>
	.tlw { container-type: inline-size; }
	.tl { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 12px; align-items: stretch; }
	.pane { display: flex; flex-direction: column; min-width: 0; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); overflow: hidden; }
	.tl[data-invalid='true'] .pane:last-child { border-color: var(--tr-danger); }
	.tl[data-disabled='true'] { opacity: 0.5; }
	.hd { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 6px 10px; border-bottom: 1px solid var(--tr-outline-variant); }
	.ttl { font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface); }
	.cnt { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); font-variant-numeric: tabular-nums; }
	.filter { display: flex; align-items: center; gap: 6px; height: var(--tr-control-h); padding: 0 10px; border-bottom: 1px solid var(--tr-outline-variant); color: var(--tr-on-surface-variant); }
	.filter input { flex: 1; min-width: 0; height: 100%; border: 0; outline: 0; background: none; color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); }
	.filter input::placeholder { color: var(--tr-placeholder); }
	.filter:focus-within { box-shadow: inset 0 -2px 0 var(--tr-primary); }
	ul { margin: 0; padding: 4px; list-style: none; height: 12rem; overflow-y: auto; outline: none; }
	ul:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	li { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-sm); color: var(--tr-on-surface); cursor: pointer; user-select: none; }
	li .text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
	li .text > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	li:hover { background: var(--tr-surface-container-high); }
	li[data-active] { background: var(--tr-surface-container-highest); box-shadow: inset 0 0 0 2px var(--tr-primary); }
	li[aria-selected='true'] { background: color-mix(in srgb, var(--tr-primary-container) 60%, transparent); box-shadow: inset 3px 0 0 var(--tr-primary); }
	li[aria-selected='true'][data-active] { box-shadow: inset 3px 0 0 var(--tr-primary), inset 0 0 0 2px var(--tr-primary); }
	li[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	li.empty { color: var(--tr-on-surface-variant); cursor: default; }
	li.empty:hover { background: none; }
	.mid { display: flex; flex-direction: column; justify-content: center; gap: 6px; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	@container (max-width: 34rem) {
		.tl { grid-template-columns: minmax(0, 1fr); }
		.mid { flex-direction: row; justify-content: center; }
		.mid :global(svg) { transform: rotate(90deg); }
	}
</style>
