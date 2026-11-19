<script lang="ts">
	import { SearchField } from '@ruckc/truss-ui';

	let q = $state('');
	let last = $state('');
	const code = `<SearchField bind:value={q} label="Find a file" onsearch={(v) => run(v)} />

<!-- search as you type, 250 ms after the last key, as a role="search" landmark -->
<SearchField bind:value={q} debounce={250} landmark aria-label="Site search" onsearch={run} />`;
</script>

<h2>Recipe: search</h2>
<p>
	An <code>Input</code> with a magnifier, <code>inputmode="search"</code> and a clear button that shows while there is text. <kbd>Enter</kbd> calls <code>onsearch(value)</code>;
	with <code>debounce</code> it also fires that long after the last key. <kbd>Escape</kbd> clears the field and keeps focus in it, and is consumed so a dialog around the field stays open;
	with an empty field Escape goes on to close the dialog as usual. All other <code>Input</code> props (<code>label</code>, <code>size</code>, <code>hint</code>, ...) work.
</p>
<div class="demo">
	<SearchField bind:value={q} label="Find a file" onsearch={(v) => (last = v)} />
	<p>Last search: <code>{last || 'none'}</code></p>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); max-width: 420px; }
</style>
