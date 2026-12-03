<!--
	@component
	A `PdfViewer` in a full-size core `Dialog` (EvalBot's original form). Every viewer prop is passed through; `goTo` is forwarded.
-->
<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { Dialog } from '@ruckc/truss-ui';
	import PdfViewer from './PdfViewer.svelte';
	import { isolate } from './bidi.js';
	import type { PdfGoToResult, PdfTarget } from './types.js';

	let {
		open = $bindable(false),
		title,
		page = $bindable(1),
		mode = $bindable('page'),
		selected = $bindable(null),
		pageCount = $bindable(0),
		...rest
	}: Omit<ComponentProps<typeof PdfViewer>, 'height'> & {
		/** Whether the dialog is open. Bindable. The document is loaded while it is open and released when it closes. */
		open?: boolean;
		/** The dialog title (the document's name; bidi-isolated). */
		title: string;
	} = $props();

	let viewer = $state<ReturnType<typeof PdfViewer>>();

	/** `PdfViewer.goTo` of the dialog's viewer (`missing` while the dialog is closed). */
	export function goTo(t: PdfTarget): Promise<PdfGoToResult> {
		return viewer ? viewer.goTo(t) : Promise.resolve('missing');
	}
</script>

<Dialog bind:open title={isolate(title)} size="full" class="tr-pdf-dialog">
	{#if open}
		<PdfViewer bind:this={viewer} bind:page bind:mode bind:selected bind:pageCount {title} {...rest} height="100%" class="tr-pdf-dialog-viewer" />
	{/if}
</Dialog>

<style>
	:global(dialog.tr-dialog.tr-pdf-dialog[data-size='full']) {
		--tr-max-h: calc(100dvh - 24px);
		width: calc(100vw - 24px);
		height: calc(100dvh - 24px);
		max-height: calc(100dvh - 24px);
	}
	:global(dialog.tr-dialog.tr-pdf-dialog .body) {
		padding: 0;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		flex: 1;
		min-height: 0;
	}
	:global(.tr-pdf.tr-pdf-dialog-viewer) {
		flex: 1;
		border: 0;
		border-radius: 0;
	}
	@media (max-width: 600px) {
		:global(dialog.tr-dialog.tr-pdf-dialog[data-size='full']) {
			--tr-max-h: 100dvh;
			inset: 0;
			width: 100vw;
			height: 100dvh;
			max-height: 100dvh;
			border-radius: 0;
			border: 0;
		}
	}
</style>
