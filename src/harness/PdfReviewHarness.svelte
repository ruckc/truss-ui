<script lang="ts">
	import { PdfReview, PdfViewer, ReviewPanel, type PdfAnnotation, type ReviewActionDetail } from '@ruckc/truss-pdf';
	import { Toaster } from '#lib';
	import { FR } from './french';
	import { fn, sleep } from './kit';
	import { hs } from './state.svelte';
	import { samplePdf, pdfAnnotations, reviewFilters, reviewStatuses, reviewActions, reviewResult, type Finding } from './pdf-fixtures';

	/**
	 * #345 (phase 2): the review workflow on the sample PDF, as a host would wire it. `onaction` records the call, waits `delay` ms (a
	 * harness value tests set), fails when `fail` is set, else updates the finding's status, which takes it out of the "Open" filter.
	 * `standalone` lays out a PdfViewer and a ReviewPanel itself (the panel's own keys, `viewer` and a shared `bind:selected`); `minimal` passes
	 * PdfReview its required props only.
	 */
	let {
		items = $bindable(),
		filter = $bindable(),
		current = $bindable(null),
		checked = $bindable([]),
		selected = $bindable(null),
		page = $bindable(1),
		standalone = false,
		filters = true,
		bulk = false,
		detail = true,
		labels = false,
		keys = true,
		height = 560,
		minimal = false
	}: { items: Finding[]; filter?: string; current?: string | null; checked?: string[]; selected?: string | null; page?: number; standalone?: boolean; filters?: boolean; bulk?: boolean; detail?: boolean; labels?: boolean; keys?: boolean; height?: number | string; minimal?: boolean } = $props();

	let review = $state<ReturnType<typeof PdfReview<Finding>>>();
	let panel = $state<ReturnType<typeof ReviewPanel<Finding>>>();
	/** Calls a method of the review (or of the panel when standalone): `__h.call('call', 'next')`. */
	export const call = (method: string, ...args: unknown[]) => ((review ?? panel) as unknown as Record<string, (...a: unknown[]) => unknown>)[method](...args);

	const record = fn('action');
	const recordBulk = fn('bulkaction');
	const navigated = fn('navigate');
	const bytes = samplePdf();

	/** Reviewed findings are muted in the viewer. */
	const annotations = $derived<PdfAnnotation[]>(pdfAnnotations.map((a) => ({ ...a, muted: items.some((f) => f.annotation === a.id && f.status !== 'open') })));

	async function settle(ids: string[], action: string) {
		await sleep(hs.vals.delay ?? 0);
		if (hs.vals.fail) throw hs.vals.fail === true ? new Error('The server said no') : hs.vals.fail; // a string: a non-Error rejection
		items = items.map((f) => (ids.includes(f.id) ? { ...f, status: reviewResult[action] ?? f.status } : f));
	}
	const onaction = (action: string, f: Finding, d: ReviewActionDetail) => (record(action, f.id, d), settle([f.id], action));
	const onbulkaction = (action: string, fs: Finding[], d: ReviewActionDetail) => (recordBulk(action, fs.map((f) => f.id), d), settle(fs.map((f) => f.id), action));
	const onnavigate = (f: Finding, r: string) => navigated(f.id, r);

	let viewer = $state<ReturnType<typeof PdfViewer>>();
	const common = $derived({ items, keys, filters: filters ? reviewFilters : undefined, actions: reviewActions, statuses: reviewStatuses, bulk, onaction, onbulkaction, onnavigate, detail: detail ? details : undefined });
</script>

{#snippet details(f: Finding)}
	<div data-testid="detail">Kind: {f.kind}{#if f.excerpt}<blockquote data-testid="excerpt"><bdi>{f.excerpt}</bdi></blockquote>{/if}</div>
{/snippet}

<Toaster />
{#if minimal}
	<!-- only the required props: every default of PdfReview -->
	<PdfReview bind:this={review} src={bytes} {items} />
{:else if standalone}
	<div data-testid="review" style="display:flex;gap:8px;height:560px">
		<PdfViewer bind:this={viewer} src={bytes} title="sample.pdf" {annotations} bind:page bind:selected height="100%" style="flex:1;min-width:0" labels={labels ? FR.PdfViewer : undefined} data-testid="pdf" />
		<ReviewPanel bind:this={panel} {...common} {viewer} bind:filter bind:current bind:checked bind:selected labels={labels ? FR.ReviewPanel : undefined} style="width:340px;border:1px solid var(--tr-outline-variant)" data-testid="panel" />
	</div>
{:else}
	<PdfReview bind:this={review} {...common} src={bytes} title="sample.pdf" {annotations} bind:page bind:filter bind:current bind:checked bind:selected {height} labels={labels ? { ...FR.ReviewPanel, ...FR.PdfReview } : undefined} viewerLabels={labels ? FR.PdfViewer : undefined} viewerProps={{ 'data-testid': 'pdf' } as never} data-testid="review" />
{/if}
