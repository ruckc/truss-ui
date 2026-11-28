<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import type { IconSource } from '../types.js';
	import IconTile from './IconTile.svelte';
	import { pageNav } from '../page-nav.js';

	/**
	 * The header of an app page: an icon tile, the title (a real heading), a context line, inline `meta` (status badges),
	 * right-aligned `actions` and an optional `toolbar` row (tabs, filters) under them. Usable on its own; `Page` adds the body.
	 *
	 * It is a container-query container: below 768px of its own width the actions wrap under the title and the toolbar row
	 * scrolls horizontally, so a page never scrolls sideways. `compact` puts title, toolbar and actions on one row (an editor
	 * header); the title truncates. `data-*` attributes (a `data-testid`, say) go to the heading; other attributes go to the `header` element.
	 * In `compact` mode with a `toolbar`, the title has priority: it keeps its natural width (at most `--tr-page-header-title-max`, default 60% of the row) and the toolbar region shrinks first, so a
	 * `<Toolbar overflow="menu">` moves items into its menu before the title ellipsises. The title never shrinks below `titleMin` (default `12rem`).
	 * `nav` is a small muted line above the title (breadcrumbs, a back link), inside the header's padding; it truncates to one line. With no `nav` prop, a `level` 1 header renders the snippet
	 * a layout provided with `setPageNav`; `nav={null}` opts out and a `nav` prop wins over the context. A snippet that renders nothing leaves no gap.
	 * The heading level defaults to 1: use 2 when the page sits under another h1.
	 *
	 * The inner padding follows the page body, so the title lines up with the content below: inside a `Page` the header's side padding is the body's
	 * (`--tr-space-4`, `--tr-space-3` on phones). `inset` changes it: `none` removes the padding (the header sits flush in a card or panel that pads itself),
	 * `sm` is `--tr-space-2`, `md` (the default) is the standard padding. For any other value set the CSS variable `--tr-page-header-pad` (a `padding` shorthand) on the header or an ancestor.
	 */
	let {
		title,
		subtitle,
		icon,
		compact = false,
		titleMin,
		inset = 'md',
		level = 1,
		nav,
		meta,
		actions,
		toolbar,
		headerAttrs,
		titleId,
		class: klass = '',
		...rest
	}: {
		title: string;
		/** A context line under the title (the repository and branch, say). */
		subtitle?: string;
		/** Drawn in a 36px tonal tile (28px when `compact`). */
		icon?: IconSource;
		/** One row: tile, title, toolbar and actions; no subtitle line. */
		compact?: boolean;
		/** `compact` with a `toolbar`: the narrowest the title may get (any CSS length, default `12rem`) before it is the title, not the toolbar, that gives way. Sets `--tr-page-header-title-min`. */
		titleMin?: string;
		/** Inner padding: `md` (default; matches a `Page` body), `sm`, or `none` (flush, for a header inside something that already pads). */
		inset?: 'none' | 'sm' | 'md';
		level?: 1 | 2 | 3 | 4 | 5 | 6;
		/** A line above the title (breadcrumbs, a back link). Omitted: the `setPageNav` snippet at `level` 1; `null`: none. */
		nav?: Snippet | null;
		/** Inline content after the title: status badges, a count. */
		meta?: Snippet;
		/** Right-aligned controls. */
		actions?: Snippet;
		/** A row under the title (compact: beside it): tabs, filters. Give it its own accessible name. */
		toolbar?: Snippet;
		/** Attributes for the `<header>` element (`data-testid`, `aria-label`, ...); `data-*` here stay on the header instead of going to the heading. */
		headerAttrs?: Omit<HTMLAttributes<HTMLElement>, 'children' | 'title'>;
		/** The `id` of the title heading, so other elements can name themselves from it (`Page` names its scrolling body this way). */
		titleId?: string;
		class?: string;
	} & Omit<HTMLAttributes<HTMLElement>, 'children' | 'class' | 'title'> = $props();

	const inherited = pageNav();
	const navSnippet = $derived(nav === undefined ? (level === 1 ? inherited : null) : nav);

	const split = $derived.by(() => {
		const data: Record<string, unknown> = {};
		const root: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(rest)) (k.startsWith('data-') ? data : root)[k] = v;
		return { data, root };
	});
</script>

<SsrStyle {uid} rules={{ '': { '--tr-page-header-title-min': titleMin } }} />
<header {...headerAttrs} data-sv={uid} class={['ph', klass, headerAttrs?.class]} data-compact={compact} data-inset={inset} data-tb={compact && toolbar ? '' : undefined} {@attach cssvars(() => ({ '--tr-page-header-title-min': titleMin }))} {...split.root}>
	{#if navSnippet}<div class="nav">{@render navSnippet()}</div>{/if}
	<div class="row">
		{#if icon}<IconTile {icon} size={compact ? 'sm' : 'md'} />{/if}
		<div class="id">
			<div class="line">
				<svelte:element this={`h${level}`} id={titleId} class="title" {...split.data}>{title}</svelte:element>
				{#if meta}<span class="meta">{@render meta()}</span>{/if}
			</div>
			{#if subtitle && !compact}<p class="sub">{subtitle}</p>{/if}
		</div>
		{#if compact && toolbar}<div class="tb">{@render toolbar()}</div>{/if}
		{#if actions}<div class="act">{@render actions()}</div>{/if}
	</div>
	{#if toolbar && !compact}<div class="tb">{@render toolbar()}</div>{/if}
</header>

<style>
	.ph { container-type: inline-size; flex: none; box-sizing: border-box; min-width: 0; padding: var(--tr-page-header-pad, var(--tr-space-3) var(--tr-page-pad, var(--tr-space-4))); border-bottom: 1px solid var(--tr-outline-variant); background: var(--tr-surface); color: var(--tr-on-surface); }
	.ph[data-compact='true'] { padding: var(--tr-page-header-pad, var(--tr-space-2) var(--tr-space-3)); }
	.ph[data-inset='sm'] { padding: var(--tr-space-2); }
	.ph[data-inset='none'] { padding: 0; }
	/* no padding or margin of its own: an empty (or whitespace-only) snippet has zero height; the line box supplies the spacing */
	.nav { min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-size: var(--tr-text-sm); line-height: 1.4; color: var(--tr-on-surface-variant); }
	.row { display: flex; align-items: center; gap: var(--tr-space-3); min-width: 0; }
	.id { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
	.line { display: flex; align-items: center; gap: var(--tr-space-2); min-width: 0; }
	.title { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--tr-font-display, var(--tr-font-sans)); font-size: var(--tr-text-title, var(--tr-text-xl)); font-weight: var(--tr-display-weight, 700); font-variation-settings: var(--tr-display-axes, normal); line-height: var(--tr-leading-tight, 1.2); }
	.ph[data-compact='true'] .title { font-size: var(--tr-text-lg); }
	.meta { flex: none; min-width: 0; display: inline-flex; align-items: center; gap: var(--tr-space-1); }
	.sub { margin: 2px 0 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.act { flex: none; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--tr-space-2); margin-inline-start: auto; }
	.tb { min-width: 0; margin-top: var(--tr-space-3); }
	.ph[data-compact='true'] .tb { margin-top: 0; flex: 0 1 auto; }
	/* the opt-in entry (#294): with --tr-rise-dur set, the breadcrumbs, title, subtitle, actions and toolbar fade and rise in that order, each
	   --tr-stagger-step after the one before; 0s (classic) is off, as is reduced motion (× --tr-motion-distance). Always ends at rest. */
	.nav, .line, .sub, .act, .tb {
		animation: tr-ph-rise calc(var(--tr-rise-dur, 0s) * var(--tr-motion-distance)) var(--tr-load-ease, var(--tr-ease)) calc(var(--tr-stagger-step, 0s) * var(--_i, 0) * var(--tr-motion-distance)) backwards;
	}
	.line { --_i: 1; }
	.sub { --_i: 2; }
	.act { --_i: 3; }
	.tb { --_i: 4; }
	:global([data-tr-rise]) :is(.nav, .line, .sub, .act, .tb) { animation-name: none; }
	@keyframes tr-ph-rise { from { opacity: 0; translate: 0 calc(14px * var(--tr-motion-distance)); } }
	/* compact with a toolbar: the title keeps its natural width (within bounds); the toolbar takes the rest and shrinks first */
	.ph[data-tb] .id { flex: 0 1 auto; min-width: min(var(--tr-page-header-title-min, 12rem), 100%); max-width: var(--tr-page-header-title-max, 60%); }
	.ph[data-tb] .tb { flex: 1 1 0; }

	@container (max-width: 767px) {
		.line { flex-wrap: wrap; row-gap: var(--tr-space-1); }
		.title { flex: 0 1 auto; max-width: 100%; }
		.meta { flex: 0 1 auto; flex-wrap: wrap; }
		.row { flex-wrap: wrap; }
		.ph[data-tb] .id { flex: 1 1 auto; min-width: 0; max-width: none; }
		.act { flex: 1 1 100%; justify-content: flex-start; margin-inline-start: 0; }
		.tb { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; }
		.tb > :global(:not([data-overflow='menu'])) { flex-wrap: nowrap; width: max-content; }
		.ph[data-compact='true'] .tb { flex: 1 1 100%; margin-top: 0; }
	}
</style>
