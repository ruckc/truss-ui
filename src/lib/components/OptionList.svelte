<script module lang="ts">
	export type OptionListLabels = {
		/** Text shown while options load. */
		loading: string;
		/** Text shown when no option matches (when no `emptyText` is given). */
		noMatches: string;
	};
	const DEFAULTS: OptionListLabels = { loading: 'Loading…', noMatches: 'No matches' };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import Icon from '../icons/Icon.svelte';
	import VirtualList from './VirtualList.svelte';
	import type { Option, OptionGroup } from '../types.js';
	import { flatten, isGroup, sectionsOf } from '../option-groups.js';

	/**
	 * The option list of `Combobox` and `MultiSelect`. With more than `virtualizeAbove` options (default 100) only the rows in view are
	 * rendered (a `VirtualList` listbox whose options carry `aria-setsize` and `aria-posinset`, the active one always mounted);
	 * shorter lists render every option as before. Entries can be groups (`role="group"` labelled by its heading, never counted in the
	 * option indexes, so `active` and the ids stay a flat sequence); a grouped list is not virtualized.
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
	$effect(() => {
		options; // re-run when the list changes
		if (virtual) vlist?.scrollToIndex(active);
		else document.getElementById(`${id}-opt-${active}`)?.scrollIntoView({ block: 'nearest' });
	});
</script>

{#snippet option(o: Option, i: number)}
	{@const [pre, hit, post] = parts(o.label, query)}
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
		aria-setsize={virtual ? flat.length : undefined}
		aria-posinset={virtual ? i + 1 : undefined}
		data-active={i === active}
		onpointerdown={(e: Event) => e.preventDefault()}
		onpointermove={() => onhover?.(i)}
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

{#if virtual}
	<VirtualList
		bind:this={vlist}
		{id}
		role="listbox"
		rowRole="none"
		items={flat}
		row={vrow}
		itemKey={(o) => o.value}
		estimatedHeight={36}
		maxHeight={240}
		pinned={active}
		tabindex={-1}
		aria-busy={loading || undefined}
		class="opts"
	/>
{:else}
	<ul {id} role="listbox" aria-busy={loading || undefined}>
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
			<li class="empty" role="presentation">{loading ? L.loading : (emptyText ?? L.noMatches)}</li>
		{/each}
	</ul>
{/if}

{#snippet vrow(o: Option, i: number)}{@render option(o, i)}{/snippet}

<style>
	ul, :global(.opts) { margin: 0; padding: 4px; list-style: none; max-height: 240px; overflow-y: auto; }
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
</style>
