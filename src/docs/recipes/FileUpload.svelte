<script lang="ts">
	import { FileUpload } from '@ruckc/truss-ui';
	import type { UploadItem } from '@ruckc/truss-ui';

	let files = $state<UploadItem[]>([]);
	let summary = $state('');

	// Client-only: read and validate the file in the browser. No network involved.
	async function parse(file: File, onProgress: (pct: number) => void, signal: AbortSignal) {
		onProgress(20);
		const text = await file.text();
		if (signal.aborted) return; // the file was removed or replaced while reading
		const rows = text.trim().split(/\r?\n/);
		if (rows.length < 2) return { error: 'Needs a header row and at least one data row' };
		summary = `${file.name}: ${rows.length - 1} rows, columns ${rows[0]}`;
	}

	const code = `<script lang="ts">
  import { FileUpload } from '@ruckc/truss-ui';
  import type { UploadItem } from '@ruckc/truss-ui';

  let files = $state<UploadItem[]>([]);
  let summary = $state('');

  async function parse(file: File, onProgress: (pct: number) => void, signal: AbortSignal) {
    onProgress(20);
    const text = await file.text();
    if (signal.aborted) return;
    const rows = text.trim().split(/\\r?\\n/);
    // A handled failure: resolve with { error } instead of throwing
    if (rows.length < 2) return { error: 'Needs a header row and at least one data row' };
    summary = \`\${rows.length - 1} rows\`;
  }
<\/script>

<FileUpload bind:files upload={parse} maxFiles={1} accept=".csv" label="Choose a CSV" />`;
</script>

<h2>Recipe: parse a file in the browser</h2>
<p>
	<code>upload</code> is just per-file work, so it does not have to touch the network. Parse the file and record the result in your own state. To
	reject a file you can handle, resolve with <code>{'{ error: \'message\' }'}</code>: the row is marked failed with that message and nothing is
	thrown. Resolving with nothing marks it done, and throwing still marks it failed.
</p>
<p>
	With <code>maxFiles={'{1}'}</code> (or <code>multiple={'{false}'}</code>) the component works in replace mode: choosing or dropping another file
	aborts the current one and swaps it in, so there is no need to remove the old file first. Try a file with only a header row to see the handled
	error.
</p>
<div class="demo">
	<FileUpload bind:files upload={parse} maxFiles={1} accept=".csv" label="Choose a CSV" />
	{#if summary}<p class="out">{summary}</p>{/if}
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.out { margin: 8px 0 0; font-size: var(--tr-text-sm); }
</style>
