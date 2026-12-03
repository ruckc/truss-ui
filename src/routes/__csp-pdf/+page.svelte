<script lang="ts">
	// Test-only page (see tests/csp-pdf-345.spec.ts): served with `style-src 'self' 'nonce-…'` (no 'unsafe-inline'), `worker-src 'self' blob:`
	// and `script-src 'self' 'nonce-…'`. Mounts the PDF viewer (canvas, text layer, links, annotations) so the test fails on any violation.
	import { setCspNonce } from '#lib';
	import { PdfViewer } from '@ruckc/truss-pdf';
	import { samplePdf, pdfAnnotations } from '../../harness/pdf-fixtures';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	setCspNonce(data.nonce);
	let viewer = $state<ReturnType<typeof PdfViewer>>();
	$effect(() => {
		(window as unknown as { __pdf?: unknown }).__pdf = viewer;
	});
</script>

<svelte:head>
	<meta property="csp-nonce" {...{ nonce: data.nonce }} />
</svelte:head>

<PdfViewer bind:this={viewer} src={samplePdf()} title="sample.pdf" annotations={pdfAnnotations} oncreate={() => {}} height={600} />
