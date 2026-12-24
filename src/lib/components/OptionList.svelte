<script module lang="ts">
	export type OptionListLabels = {
		/** Text shown while options load. */
		loading: string;
		/** Text shown when no option matches (when no `emptyText` is given). */
		noMatches: string;
		/** The count line while a query is active: `1 match`, `14 matches`. Also the polite announcement. */
		matches: (n: number) => string;
		/** The count line when the source knows a larger total (`loadOptions` returning `{ options, total }`): `Showing 50 of 1,240`. */
		matchesOf: (shown: number, total: number) => string;
		/** The count line without a query, shown when the list overflows its height: `680 options`. */
		options: (n: number) => string;
		/** The row at the end of the list while the next page of a paged `loadOptions` loads. */
		loadingMore: string;
		/** The retry row after a page failed to load. */
		loadFailed: string;
		/** The action of the retry row (read with `loadFailed`: "Couldn't load options. Retry"). */
		retry: string;
	};
	const nf = new Intl.NumberFormat('en-US');
	const DEFAULTS: OptionListLabels = {
		loading: 'Loading…',
		noMatches: 'No matches',
		matches: (n) => (n === 1 ? '1 match' : `${nf.format(n)} matches`),
		matchesOf: (shown, total) => `Showing ${nf.format(shown)} of ${nf.format(total)}`,
		options: (n) => (n === 1 ? '1 option' : `${nf.format(n)} options`),
		loadingMore: 'Loading more…',
		loadFailed: 'Couldn’t load options.',
		retry: 'Retry'
	};
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { useLabels } from '../labels.js';
	import Icon from '../icons/Icon.svelte';
	import VirtualList from './VirtualList.svelte';
	import type { Attachment } from 'svelte/attachments';
	import { cssvars } from '../cssvars.js';
	import { observeResize } from '../env.js';
	import type { Option, OptionGroup } from '../types.js';
	import { flatten, isGroup, sectionsOf } from '../option-groups.js';

	/**
	 * The option list of `Combobox` and `MultiSelect`. With more than `virtualizeAbove` options (default 100) only the rows in view are
	 * rendered (a `VirtualList` listbox whose options carry `aria-setsize` and `aria-posinset`, the active one always mounted);
	 * shorter lists render every option as before. Entries can be groups (`role="group"` labelled by its heading, never counted in the
	 * option indexes, so `active` and the ids stay a flat sequence); a grouped list is not virtualized.
	 *
	 * Below the list a compact count line (`showCount`, default on): "14 matches" while a query is active, "Showing 50 of 1,240" when
	 * the source reports a larger `total`, and "680 options" without a query only while the list overflows (a short list needs no count).
	 * A debounced polite live region announces the same text. A soft fade at the top and bottom edge shows that the list scrolls further.
	 * The list is at most `listMaxHeight` tall, by default the smaller of 360px and half the viewport.
	 *
	 * Paged sources (#333): while `hasMore`, scrolling to within about two rows of the end calls `onmore`; `loadingMore` shows a
	 * loading row at the end (and `aria-busy`), and `failed` a retry row, an option with index `options.length` (so the owner's
	 * keyboard reaches it) that calls `onretry`. With a `total` above what is loaded, `aria-setsize` on virtualized rows is the total.
	 */

	let {
		id,
		options,
		active = 0,
		selected,
		query = '',
		loading = false,
		emptyText,
		virtualizeAbove = 100,
		onchoose,
		onhover,
		listMaxHeight,
		showCount = true,
		total,
		extraRows = 0,
		hasMore = false,
		loadingMore = false,
		failed = false,
		onmore,
		onretry,
		labels
	}: {
		id: string;
		options: (Option | OptionGroup)[];
		active?: number;
		selected: string[];
		query?: string;
		loading?: boolean;
		emptyText?: string;
		/** Render only the visible options once there are more than this many. `Infinity` turns it off. */
		virtualizeAbove?: number;
		onchoose: (o: Option) => void;
		onhover?: (i: number) => void;
		/** The tallest the list grows before it scrolls: a number (px) or a CSS length. Default `min(360px, 50dvh)`, which keeps the popover inside a short viewport. */
		listMaxHeight?: number | string;
		/** Show the count line and announce it. */
		showCount?: boolean;
		/** How many entries match in all, when the source knows (`loadOptions`); a total above the loaded count reads "Showing 50 of 1,240". */
		total?: number;
		/** Trailing rows that are not matches (the "Create" row), left out of the count. */
		extraRows?: number;
		/** The source has more pages: scrolling near the end calls `onmore`. */
		hasMore?: boolean;
		/** A further page is loading: a loading row ends the list. */
		loadingMore?: boolean;
		/** Loading failed: a retry row (an option after the last one) ends the list. */
		failed?: boolean;
		/** Called when the list scrolls within about two rows of its end while `hasMore`. */
		onmore?: () => void;
		/** Called when the retry row is chosen. */
		onretry?: () => void;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<OptionListLabels>;
	} = $props();
	const L = useLabels('OptionList', DEFAULTS, () => labels);

	// built in script so the template binds a plain string (an interpolated attribute adds hidden `?? ''` branches)
	const optionId = (i: number) => `${id}-opt-${i}`;
	const descId = (i: number) => `${id}-desc-${i}`;
	const groupId = (gi: number) => `${id}-group-${gi}`;
	const nameId = (i: number) => `${id}-name-${i}`;

	function parts(label: string, q: string): [string, string, string] {
		const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
		return i < 0 ? [label, '', ''] : [label.slice(0, i), label.slice(i, i + q.length), label.slice(i + q.length)];
	}

	const flat = $derived(flatten<Option, OptionGroup>(options));
	const sections = $derived(sectionsOf<Option, OptionGroup>(options));
	const virtual = $derived(flat.length > virtualizeAbove && !options.some((e) => isGroup(e)));
	let vlist = $state<{ scrollToIndex: (i: number) => void }>();
	let above = $state(false);
	let below = $state(false);
	const maxCss = $derived(typeof listMaxHeight === 'number' ? `${listMaxHeight}px` : (listMaxHeight ?? 'min(360px, 50dvh)'));
	/** How close to the end (px, about two rows) the list asks for the next page. */
	const NEAR = 72;
	function edges(el: HTMLElement) {
		above = el.scrollTop > 1;
		below = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
		if (hasMore && el.scrollTop + el.clientHeight >= el.scrollHeight - NEAR) onmore?.();
	}
	/** On the scrolling element: tracks whether it scrolls further up or down (and nears the end), re-measuring when the rows, the height cap or the paging change. */
	const watch: Attachment<HTMLElement> = (el) => {
		flat.length; maxCss; hasMore;
		const on = () => edges(el);
		el.addEventListener('scroll', on, { passive: true });
		const stop = observeResize(el, on);
		queueMicrotask(on);
		return () => { el.removeEventListener('scroll', on); stop(); };
	};
	const emptyMsg = $derived(emptyText ?? L.noMatches);
	const overflows = $derived(above || below);
	const n = $derived(flat.length - extraRows);
	const setsize = $derived(total !== undefined && total > n ? total : flat.length);
	const busy = $derived(loading || loadingMore || undefined);
	const countText = $derived(
		!showCount || loading || n <= 0 ? ''
		: total !== undefined && total > n ? L.matchesOf(n, total)
		: query.trim() ? L.matches(n)
		: overflows ? L.options(n)
		: ''
	);
	// what the live region says: the failure, the count, or the empty text, once typing has paused
	const spoken = $derived(failed && showCount ? L.loadFailed : countText || (showCount && !loading && n <= 0 ? emptyMsg : ''));
	let announced = $state('');
	$effect(() => {
		const t = spoken;
		const h = setTimeout(() => (announced = t), 300);
		return () => clearTimeout(h);
	});
	// Keep the active option in view when the keyboard (or the owner) moves it, or when a new list replaces the old one. Not when
	// the pointer made it active (hovering a row while wheel-scrolling would pull the list back to it), and not when rows were only
	// appended or re-derived unchanged (a next page, a toggled selection), so the scroll position stays where the user left it.
	let hovered = -1;
	let lastActive = -1;
	let lastFlat: Option[] = [];
	const extends_ = (prev: Option[], next: Option[]) => prev.length > 0 && next.length >= prev.length && prev.every((o, i) => o.value === next[i].value);
	$effect(() => {
		const a = active;
		const f = flat;
		const moved = a !== lastActive;
		const byPointer = moved && a === hovered;
		const kept = extends_(lastFlat, f);
		hovered = -1; lastActive = a; lastFlat = f;
		if (byPointer || (!moved && kept)) return;
		// untracked: scrollToIndex reads the list's measured offsets, which change on every scroll
		untrack(() => (virtual ? vlist?.scrollToIndex(a) : document.getElementById(`${id}-opt-${a}`)?.scrollIntoView({ block: 'nearest' })));
	});
	function hover(i: number) {
		if (i === active) return;
		hovered = i;
		onhover?.(i);
	}
</script>

{#snippet option(o: Option, i: number)}
	{const [pre, hit, post] = $derived(parts(o.label, query))}
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus, a11y_no_noninteractive_element_interactions, a11y_no_static_element_interactions -->
	<svelte:element
		this={virtual ? 'div' : 'li'}
		class="opt"
		id={optionId(i)}
		role="option"
		aria-selected={selected.includes(String(o.value))}
		aria-disabled={o.disabled}
		aria-labelledby={nameId(i)}
		aria-describedby={o.description ? descId(i) : undefined}
		aria-setsize={virtual ? setsize : undefined}
		aria-posinset={virtual ? i + 1 : undefined}
		data-active={i === active}
		onpointerdown={(e: Event) => e.preventDefault()}
		onpointermove={() => hover(i)}
		onclick={() => !o.disabled && onchoose(o)}
	>
		{#if o.icon}<Icon name={o.icon} />{/if}
		<span class="text">
			<span id={nameId(i)}>{pre}{#if hit}<mark>{hit}</mark>{/if}{post}</span>
			{#if o.description}<small id={descId(i)}>{o.description}</small>{/if}
		</span>
		{#if selected.includes(String(o.value))}<Icon name="tick" />{/if}
	</svelte:element>
{/snippet}

<div class="ol" data-above={above} data-below={below} {@attach cssvars(() => ({ '--tr-ol-max': maxCss }))}>
{#if virtual}
	<VirtualList
		bind:this={vlist}
		{@attach watch}
		{id}
		role="listbox"
		rowRole="none"
		items={flat}
		row={vrow}
		itemKey={(o) => o.value}
		estimatedHeight={36}
		maxHeight={maxCss}
		pinned={active}
		footer={tail}
		tabindex={-1}
		aria-busy={busy}
		class="opts"
	/>
{:else}
	<ul {id} role="listbox" aria-busy={busy} {@attach watch}>
		{#each sections as s (s.gi)}
			{#if s.group !== undefined}
				<li role="presentation" class="grp">
					<ul role="group" aria-labelledby={groupId(s.gi)}>
						<li role="presentation" class="group-label" id={groupId(s.gi)}>{s.group}</li>
						{#each s.items as it (it.i)}{@render option(it.o, it.i)}{/each}
					</ul>
				</li>
			{:else}
				{@render option(s.items[0].o, s.items[0].i)}
			{/if}
		{:else}
			{#if !failed}<li class="empty" role="presentation">{loading ? L.loading : emptyMsg}</li>{/if}
		{/each}
		{@render tail()}
	</ul>
{/if}
{#if countText}<div class="count tr-option-count" aria-hidden="true">{countText}</div>{/if}
{#if showCount}<div class="tr-visually-hidden" role="status" aria-live="polite">{announced}</div>{/if}
</div>

{#snippet vrow(o: Option, i: number)}{@render option(o, i)}{/snippet}

<!-- the loading row and the retry row that end a paged list (inside the listbox, after the options) -->
{#snippet tail()}
	{#if loadingMore}
		<svelte:element this={virtual ? 'div' : 'li'} class="more" role="presentation"><span class="spin" aria-hidden="true"></span>{L.loadingMore}</svelte:element>
	{/if}
	{#if failed}
		<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus, a11y_no_noninteractive_element_interactions, a11y_no_static_element_interactions -->
		<svelte:element
			this={virtual ? 'div' : 'li'}
			class="opt retry"
			id={optionId(flat.length)}
			role="option"
			aria-selected="false"
			data-active={active === flat.length}
			onpointerdown={(e: Event) => e.preventDefault()}
			onclick={() => onretry?.()}
		>
			<Icon name="refresh" /><span class="text">{L.loadFailed} <u>{L.retry}</u></span>
		</svelte:element>
	{/if}
{/snippet}

<style>
	.ol { position: relative; }
	ul, :global(.opts) { margin: 0; padding: 4px; list-style: none; max-height: var(--tr-ol-max, min(360px, 50dvh)); overflow-y: auto; }
	.ol::before, .ol::after { content: ''; position: absolute; inset-inline: 0; height: var(--tr-scroll-fade-size, 16px); pointer-events: none; opacity: 0; transition: opacity var(--tr-dur); z-index: 1; }
	.ol::before { top: 0; background: linear-gradient(to bottom, var(--tr-scroll-fade, color-mix(in srgb, var(--tr-on-surface) 14%, transparent)), transparent); border-radius: var(--tr-radius-menu, var(--tr-radius-md)) var(--tr-radius-menu, var(--tr-radius-md)) 0 0; }
	.ol::after { bottom: 0; background: linear-gradient(to top, var(--tr-scroll-fade, color-mix(in srgb, var(--tr-on-surface) 14%, transparent)), transparent); }
	.ol[data-above='true']::before, .ol[data-below='true']::after { opacity: 1; }
	.ol:has(.count)::after { bottom: 28px; }
	.count { padding: 4px 12px; border-top: 1px solid var(--tr-outline-variant); font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); line-height: 20px; height: 28px; box-sizing: border-box; }
	li, .opt { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; border-radius: var(--tr-radius-item, var(--tr-radius-sm)); cursor: pointer; }
	.text { flex: 1; display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
	small { color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	mark { background: none; color: var(--tr-primary-text, var(--tr-primary)); font-weight: 700; }
	.opt[data-active='true'] { background: var(--tr-item-hover-bg, var(--tr-surface-container-highest)); color: var(--tr-item-hover-color, inherit); box-shadow: var(--tr-item-active-shadow, none); }
	.opt[aria-selected='true'] { font-weight: 600; }
	.opt[aria-disabled='true'] { opacity: 0.45; cursor: not-allowed; }
	.group-label { min-height: 0; padding: 8px 8px 4px; font-size: var(--tr-text-xs); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--tr-on-surface-variant); cursor: default; }
	li.grp { display: block; min-height: 0; padding: 0; cursor: default; }
	ul[role='group'] { max-height: none; overflow: visible; padding: 0; }
	li.empty { color: var(--tr-on-surface-variant); cursor: default; }
	.more { display: flex; align-items: center; gap: 8px; min-height: var(--tr-control-h); padding: 0 8px; color: var(--tr-on-surface-variant); cursor: default; }
	.spin { width: 14px; height: 14px; box-sizing: border-box; border-radius: 50%; border: 2px solid var(--tr-outline-variant); border-top-color: var(--tr-primary); animation: tr-ol-spin calc(0.8s * var(--tr-spin-factor, 1)) linear infinite; }
	@keyframes tr-ol-spin { to { transform: rotate(360deg); } }
	.retry .text { display: block; }
</style>
