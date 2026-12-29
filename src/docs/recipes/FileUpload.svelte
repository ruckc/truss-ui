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

	// Compact panel: a fake uploader that reports progress, fails one file in three, and honours cancel.
	let panelFiles = $state<UploadItem[]>([]);
	let tries = 0;
	async function send(file: File, onProgress: (pct: number) => void, signal: AbortSignal) {
		const failThis = ++tries % 3 === 0;
		for (let p = 10; p <= 100; p += 10) {
			await new Promise((r) => setTimeout(r, 180));
			if (signal.aborted) throw signal.reason ?? new DOMException('Upload cancelled', 'AbortError'); // a cancelled upload is not reported as failed
			if (failThis && p === 60) throw new Error('Connection lost');
			onProgress(p);
		}
	}
	const panelCode = `<FileUpload
  variant="button"
  size="sm"
  buttonVariant="tonal"
  label="Add photos or PDFs"
  hint="Images or PDF, up to 10 MB each"
  accept="image/*,application/pdf"
  maxSize={10 * 1024 * 1024}
  maxFiles={6}
  paste="zone"
  bind:files
  upload={send}
/>`;

	let picked = $state('');
	const pasteCode = `<FileUpload
  paste="document"
  list={false}
  maxFiles={1}
  accept="image/*"
  prompt="Drop an image here, or paste one"
  label="Choose an image"
  onfiles={([file]) => open(file)}
/>`;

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

<h2>Recipe: paste, hand over the file, no list</h2>
<p>
	For a dropzone that takes one image and swaps the view, skip the uploader. <code>onfiles</code> receives the files that passed
	<code>accept</code>, <code>maxSize</code> and <code>maxFiles</code>, whether they were chosen, dropped or pasted; without <code>upload</code> the
	items just stay <code>ready</code>. <code>paste</code> takes <code>'zone'</code> (or <code>true</code>) for the focused zone, or
	<code>'document'</code> for the whole page. <code>list={'{false}'}</code> hides the file list (a rejected file is still reported in one line), and
	<code>prompt</code> replaces the visible copy with a string or a snippet while the zone stays a labelled button that opens the picker.
</p>
<div class="demo">
	<FileUpload paste="zone" list={false} maxFiles={1} accept="image/*" prompt="Drop an image here, or paste one" label="Choose an image" onfiles={([f]) => (picked = f.name)} />
	{#if picked}<p class="out">Got {picked}</p>{/if}
</div>
<pre><code>{pasteCode}</code></pre>

<h2>Recipe: a compact upload button in a side panel</h2>
<p>
	In a narrow panel (a 340px <code>FloatingPanel</code>, an inspector, a table toolbar) the drop zone's icon, prompt and hint take too much room.
	<code>variant="button"</code> renders a single <code>Button</code> with the upload icon instead, sized by <code>size</code> and styled by
	<code>buttonVariant</code>. It still takes dropped files (dragging over it draws a dashed ring) and, with <code>paste="zone"</code>, files pasted
	while it has focus. The hint moves into its tooltip and accessible description. Files show as one-line rows under it: the name, a thin progress
	bar while uploading, and icon-only cancel, retry and remove buttons. <code>accept</code>, <code>maxSize</code>, <code>maxFiles</code>,
	<code>multiple</code>, <code>upload</code>, <code>onfiles</code> and <code>list={'{false}'}</code> work exactly as with the zone.
</p>
<div class="demo">
	<div class="panel">
		<div class="panel-title">Feature: Old mill</div>
		<FileUpload variant="button" size="sm" buttonVariant="tonal" label="Add photos or PDFs" hint="Images or PDF, up to 10 MB each" accept="image/*,application/pdf" maxSize={10 * 1024 * 1024} maxFiles={6} paste="zone" bind:files={panelFiles} upload={send} />
	</div>
</div>
<pre><code>{panelCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.panel { width: 100%; max-width: 340px; padding: 12px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); }
	.panel-title { margin-bottom: 8px; font-weight: 600; }
	.out { margin: 8px 0 0; font-size: var(--tr-text-sm); }
</style>
