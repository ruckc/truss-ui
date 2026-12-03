<!--
	@component
	A `PdfViewer` and a `ReviewPanel` side by side in a core `SplitPane` (the divider resizes the panel); at or below `breakpoint` the panel
	stacks under the viewer. The review keys (`j`/`k`, `[`/`]` and the actions' shortcuts) work anywhere inside it, outside text fields, and
	only there, so two reviews on a page do not fight. `goTo`, `next`, `previous` and `handleKey` are forwarded.
-->
<script module lang="ts">
	export type PdfReviewLabels = {
		/** Accessible name of the divider between the viewer and the panel. */
		resize: string;
	};
	const DEFAULTS: PdfReviewLabels = { resize: 'Resize the review panel' };
</script>

<script lang="ts" generics="T extends ReviewItem">
	import type { ComponentProps, Snippet } from 'svelte';
	import { SplitPane } from '@ruckc/truss-ui';
	import PdfViewer, { type PdfViewerLabels } from './PdfViewer.svelte';
	import ReviewPanel, { type ReviewPanelLabels } from './ReviewPanel.svelte';
	import { useLabels } from './labels.js';
	import { cssvars } from './cssvars.js';
	import type { PdfAnnotation, PdfGoToResult, PdfSource, PdfTarget, ReviewAction, ReviewActionDetail, ReviewFilter, ReviewItem, ReviewStatuses } from './types.js';

	type Viewer = ComponentProps<typeof PdfViewer>;

	let {
		src,
		title,
		annotations = [],
		page = $bindable(1),
		mode = $bindable('page'),
		selected = $bindable(null),
		items,
		filters,
		filter = $bindable(),
		current = $bindable(null),
		checked = $bindable([]),
		actions,
		onaction,
		onbulkaction,
		onnavigate,
		statuses,
		bulk,
		detail,
		toolbar,
		viewerProps,
		keys = true,
		height = '40rem',
		panelWidth = '360px',
		breakpoint,
		labels,
		viewerLabels,
		class: klass,
		...rest
	}: {
			/** The document (`PdfViewer.src`). */
			src?: PdfSource | null;
			/** The document's name (`PdfViewer.title`). */
			title?: string;
			/** The viewer's overlays; `ReviewItem.annotation` refers to their ids. */
			annotations?: PdfAnnotation[];
			/** The page on screen. Bindable. */
			page?: number;
			/** The viewer's zoom mode. Bindable. */
			mode?: 'page' | 'fit-width';
			/** The selected annotation, shared by the viewer and the panel. Bindable. */
			selected?: string | null;
			/** What to review (`ReviewPanel.items`). */
			items: T[];
			/** The filter segments (`ReviewPanel.filters`). */
			filters?: ReviewFilter<T>[];
			/** The id of the active filter. Bindable. */
			filter?: string;
			/** The id of the selected item. Bindable. */
			current?: string | null;
			/** The ids of the checked items (with `bulk`). Bindable. */
			checked?: string[];
			/** The actions offered on the selected item (`ReviewPanel.actions`). */
			actions?: ReviewAction<T>[];
			/** Runs an action (`ReviewPanel.onaction`). */
			onaction?: (action: string, item: T, detail: ReviewActionDetail) => unknown;
			/** Runs a bulk action (`ReviewPanel.onbulkaction`). */
			onbulkaction?: (action: string, items: T[], detail: ReviewActionDetail) => unknown;
			/** Called after each move with the item and the outcome of `goTo`. */
			onnavigate?: (item: T, result: PdfGoToResult) => void;
			/** Label and tone of each status. */
			statuses?: ReviewStatuses;
			/** Checkboxes and a bulk bar. */
			bulk?: boolean;
			/** Host content for the selected item. */
			detail?: Snippet<[T]>;
			/** Handle the review keys pressed anywhere inside the review (default true). */
			keys?: boolean;
			/** Extra controls at the end of the viewer's toolbar (the viewer's `actions` snippet). */
			toolbar?: Snippet;
			/** Any other `PdfViewer` prop (`oncreate`, `onlink`, `ontarget`...). */
			viewerProps?: Omit<Viewer, 'src' | 'title' | 'annotations' | 'page' | 'mode' | 'selected' | 'actions' | 'labels' | 'height'>;
			/** CSS height of the whole review (px when a number). */
			height?: number | string;
			/** Width of the panel while side by side (a CSS length; the divider changes it). */
			panelWidth?: string;
			/** Viewport width at or below which the panel stacks under the viewer (default: the app-wide narrow breakpoint). */
			breakpoint?: number | string;
			/** The panel's labels (`ReviewPanelLabels`) and the divider's (`resize`). */
			labels?: Partial<ReviewPanelLabels & PdfReviewLabels>;
			viewerLabels?: Partial<PdfViewerLabels>;
			class?: string;
			[attr: `data-${string}`]: unknown;
		} = $props();

	const L = useLabels('PdfReview', DEFAULTS, () => labels);
	let viewer = $state<ReturnType<typeof PdfViewer>>();
	let panel = $state<ReturnType<typeof ReviewPanel<T>>>();

	/** `PdfViewer.goTo` of the review's viewer. */
	export const goTo = (t: PdfTarget): Promise<PdfGoToResult> => viewer!.goTo(t);
	/** Selects the next item. */
	export const next = () => panel!.next();
	/** Selects the previous item. */
	export const previous = () => panel!.previous();
	/** `ReviewPanel.handleKey`: pass it the keys of a wider area (a `svelte:window` listener) to make the review keys page-wide. */
	export const handleKey = (e: KeyboardEvent) => panel!.handleKey(e);
	const cssLen = (v: number | string) => (typeof v === 'number' ? `${v}px` : v);
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div {...rest} class={['tr-pdf-review', klass]} onkeydown={(e) => keys && handleKey(e)} {@attach cssvars(() => ({ '--review-h': cssLen(height) }))}>
	<SplitPane sizeFrom="second" size={panelWidth} minFirst={240} minSecond={260} narrow="stack" narrowSize="60%" {breakpoint} label={L.resize}>
		{#snippet first()}
			<PdfViewer {...viewerProps} bind:this={viewer} {src} {title} {annotations} bind:page bind:mode bind:selected actions={toolbar} labels={viewerLabels} height="100%" class="tr-pdf-review-viewer" />
		{/snippet}
		{#snippet second()}
			<ReviewPanel
				bind:this={panel}
				{viewer}
				{items}
				{filters}
				bind:filter
				bind:current
				bind:selected
				bind:checked
				{actions}
				{onaction}
				{onbulkaction}
				{onnavigate}
				{statuses}
				{bulk}
				{detail}
				{labels}
				keys={false}
			/>
		{/snippet}
	</SplitPane>
</div>

<style>
	.tr-pdf-review {
		display: flex;
		flex-direction: column;
		height: var(--review-h, 40rem);
		min-height: 20rem;
		border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md, 8px);
		overflow: hidden;
	}
	.tr-pdf-review > :global(*) {
		flex: 1;
		min-height: 0;
	}
	:global(.tr-pdf.tr-pdf-review-viewer) {
		border: 0;
		border-radius: 0;
	}
</style>
