<script lang="ts">
	import { getContext, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import PageHeader from './PageHeader.svelte';
	import type { IconSource } from '../types.js';
	import { scrollFocus } from '../scrollfocus.js';

	/**
	 * An app page: a `PageHeader` over one body. It fills its parent (Shell's `main`, which scrolls and is `position: relative`):
	 * the header stays put and the body takes the rest.
	 *
	 * The body is a padded, scrolling column with a `--tr-space-4` gap (`--tr-space-3` on phones); children keep their natural height.
	 * With `fill` it has no padding and does not scroll: its children size themselves (a split pane, an editor, a table that
	 * scrolls on its own) and should use `flex: 1; min-height: 0` or `height: 100%`.
	 * A body that overflows and holds nothing to Tab to (a read-only record, a long text page) joins the tab order as a `role="region"` named by the page title, so a keyboard user can scroll it; with a link or control inside it that control is the tab stop instead, and a body that fits has none. `bodyAttrs` (`tabindex`, `role`, `aria-label`) override this.
	 * Header props, `meta`, `actions` and `toolbar` work as on `PageHeader`; `data-*` attributes go to the heading, other attributes to the page. `headerAttrs` and `bodyAttrs` put attributes (a `data-testid`) on the `<header>` and the scrolling body.
	 */
	let {
		title,
		subtitle,
		icon,
		compact = false,
		inset,
		fill = false,
		contained = getContext<boolean>('tr-contained') === true,
		level = 1,
		nav,
		meta,
		actions,
		toolbar,
		headerAttrs,
		bodyAttrs,
		class: klass = '',
		children,
		...rest
	}: {
		title: string;
		subtitle?: string;
		/** Drawn in a 36px tonal tile (28px when `compact`). */
		icon?: IconSource;
		/** Editor variant: title, toolbar and actions on one row. */
		compact?: boolean;
		/** The header's inner padding (see `PageHeader`): `md` (default) lines the title up with the body, `sm`, or `none`. */
		inset?: 'none' | 'sm' | 'md';
		/** Body with no padding and no scroll; the children size themselves. */
		fill?: boolean;
		/**
		 * Take the narrow (phone) padding from the page's own width, with a container query, instead of the window's. On by default inside a
		 * container that sets it, such as a DockWorkspace panel; off at page level, where the window's width decides as before.
		 */
		contained?: boolean;
		level?: 1 | 2 | 3 | 4 | 5 | 6;
		/** A line above the title (see `PageHeader`): the `setPageNav` snippet when omitted at `level` 1, none when `null`. */
		nav?: Snippet | null;
		meta?: Snippet;
		actions?: Snippet;
		toolbar?: Snippet;
		/** Attributes for the header's `<header>` element. */
		headerAttrs?: Omit<HTMLAttributes<HTMLElement>, 'children' | 'title'>;
		/** Attributes for the body `<div>` (`data-testid`, `aria-label`, ...). */
		bodyAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		class?: string;
		children?: Snippet;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'title'> = $props();

	const uid = $props.id();
	const split = $derived.by(() => {
		const data: Record<string, unknown> = {};
		const root: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(rest)) (k.startsWith('data-') ? data : root)[k] = v;
		return { data, root };
	});
</script>

<div class="page {klass}" {...split.root} data-contained={contained || undefined}>
	<PageHeader {title} {subtitle} {icon} {compact} {inset} {level} {nav} titleId="{uid}-title" {meta} {actions} {toolbar} {headerAttrs} {...split.data} />
	<div {...bodyAttrs} class={['body', bodyAttrs?.class]} data-fill={fill} {@attach scrollFocus(() => ({ labelledby: `${uid}-title` }))}>{@render children?.()}</div>
</div>

<style>
	.page { --tr-page-pad: var(--tr-space-4); display: flex; flex-direction: column; box-sizing: border-box; width: 100%; height: 100%; min-width: 0; min-height: 0; }
	.body:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	.body { flex: 1 1 auto; min-width: 0; min-height: 0; position: relative; display: flex; flex-direction: column; gap: var(--tr-space-4); padding: var(--tr-page-pad); overflow: auto; }
	.body > :global(*) { flex-shrink: 0; }
	.body[data-fill='true'] { gap: 0; padding: 0; overflow: hidden; }
	.body[data-fill='true'] > :global(*) { flex-shrink: 1; }
	@media (max-width: 639px) {
		.page:not([data-contained]) { --tr-page-pad: var(--tr-space-3); }
		.page:not([data-contained]) > .body { gap: var(--tr-space-3); }
		.page:not([data-contained]) > .body[data-fill='true'] { gap: 0; padding: 0; }
	}
	/* #456 inside a dock panel the page's own width decides: it is the container, so its children take the narrow padding */
	.page[data-contained] { container: tr-page / inline-size; }
	@container tr-page (max-width: 639px) {
		.page[data-contained] > :global(*) { --tr-page-pad: var(--tr-space-3); }
		.page[data-contained] > .body { gap: var(--tr-space-3); }
		.page[data-contained] > .body[data-fill='true'] { gap: 0; padding: 0; }
	}
</style>
