<script lang="ts">
	// Test-only page (see tests/csp-code-257.spec.ts): served with `style-src 'self' 'nonce-…'` and no 'unsafe-inline'.
	// Mounts the Monaco-based components so the test can fail on any security-policy violation.
	import { onMount } from 'svelte';
	import { setCspNonce } from '#lib';
	import { CodeEditor, DiffEditor, MergeView, CodeBlock } from '@ruckc/truss-code';

	let { data } = $props();
	// `?meta`: no context nonce, so the editors fall back to the <meta property="csp-nonce"> tag
	// svelte-ignore state_referenced_locally
	if (!data.meta) setCspNonce(data.nonce);
	// svelte-ignore state_referenced_locally
	let value = $state(data.overlays ? 'SELECT 1;\nSELECT name, (id + 1) FROM users WHERE id = 1;\n\tSELECT name FROM users;\n    name  name  name\n' : 'SELECT 1;\nSELECT name FROM users WHERE id = 1;\n');
	// svelte-ignore state_referenced_locally
	const options = data.overlays ? { renderWhitespace: 'all' as const, roundedSelection: true, occurrencesHighlight: 'singleFile' as const, matchBrackets: 'always' as const, renderLineHighlight: 'all' as const, guides: { indentation: true, bracketPairs: true, highlightActiveIndentation: true }, folding: true, showFoldingControls: 'always' as const } : {};
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
</script>

<svelte:head>
	<meta property="csp-nonce" {...{ nonce: data.nonce }} />
</svelte:head>

<div class="ed"><CodeEditor bind:value language="sql" label="SQL" height={200} {options} /></div>
<div class="ed"><DiffEditor original={'a\nb\nc\n'} modified={'a\nB\nc\nd\n'} language="plaintext" height={200} /></div>
<MergeView base={'a\nb\n'} ours={'a\nours\n'} theirs={'a\ntheirs\n'} path="x.ts" />
<CodeBlock code={'const a = 1;'} lang="ts" />

<style>
	.ed { height: 200px; margin-bottom: 8px; }
</style>
