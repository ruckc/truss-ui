<script lang="ts">
	import { MarkdownEditor } from '@ruckc/truss-markdown/editor';
	import { Button, SegmentedControl } from '@ruckc/truss-ui';

	const saved = `## Visiting the archive

The reading room is open **Tuesday to Friday**, 9:00 to 17:00. Book a seat on the [visits page](/docs/) first.

- Bring photo ID
- Pencils only, no pens

> Photography is allowed without flash.`;
	let body = $state(saved);
	let preview = $state<'tabs' | 'split'>('tabs');
	let sent = $state('');
	let tried = $state(false);
	const error = $derived(tried && !body.trim() ? 'Write the page first.' : undefined);

	function save(e: SubmitEvent) {
		e.preventDefault();
		tried = true;
		if (body.trim()) sent = String(new FormData(e.currentTarget as HTMLFormElement).get('body')?.toString().length);
	}

	const code = `<script lang="ts">
  import { MarkdownEditor } from '@ruckc/truss-markdown/editor';
<\/script>

<form method="POST" action="?/save">
  <MarkdownEditor bind:value={body} label="Page text" name="body" hint="Markdown" {error}
    autosize minRows={8} maxRows={20}
    preview="split"
    markdown={{ allowRelative: true, headingOffset: 1 }} />   <!-- the options your page renders with -->
</form>`;
</script>

<h2>Recipe: editing a page</h2>
<p>
	A form field for Markdown. Select some text and use the toolbar or its shortcut (the tooltip shows it); the same button takes the formatting off again, and <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Z</kbd> undoes it like typing.
	A list, quote or heading applies to every selected line, and <em>Code</em> makes a fenced block of several lines. The preview uses the options in <code>markdown</code>: pass what the page itself uses
	(<code>allowRelative</code>, <code>headingOffset</code>, <code>math</code>, <code>link</code> and <code>code</code> snippets) and it looks the same.
	The text is submitted under <code>name</code> whichever tab is open.
</p>
<div class="demo">
	<SegmentedControl size="sm" label="Preview" options={[{ value: 'tabs', label: 'Tabs' }, { value: 'split', label: 'Side by side' }]} bind:value={preview} />
	<form onsubmit={save}>
		<MarkdownEditor bind:value={body} label="Page text" name="body" hint="Markdown" {error} {preview} autosize minRows={8} maxRows={20} markdown={{ allowRelative: true, headingOffset: 1 }} />
		<div class="row"><Button type="submit" size="sm">Save</Button><Button size="sm" variant="minimal" onclick={() => (body = saved)}>Reset</Button><span role="status">{sent && `Saved ${sent} characters.`}</span></div>
	</form>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: grid; gap: 12px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	form { display: grid; gap: 12px; min-width: 0; }
	.row { display: flex; align-items: center; gap: 8px; }
</style>
