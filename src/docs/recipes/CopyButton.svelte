<script lang="ts">
	import { CopyButton, InputGroup, Input } from '@ruckc/truss-ui';

	let token = $state('tr_live_4f8a2c91');
	const code = `<CopyButton text="npm i @ruckc/truss-ui" />
<CopyButton text={() => editor.getValue()} iconOnly label="Copy code" />

<!-- next to a field -->
<InputGroup label="API token">
  <Input readonly bind:value={token} aria-label="API token" />
  <CopyButton iconOnly text={token} label="Copy token" variant="outlined" size="md" />
</InputGroup>`;
</script>

<h2>Recipe: copy a value</h2>
<p>
	The button copies with <code>copyText()</code>, swaps to a tick and <em>Copied</em> for <code>timeout</code> ms, and announces it through a polite status region, so the page needs no toast.
	Set <code>toast</code> to also show the success toast. When the clipboard is refused a toast that stays up shows the text, so it can be copied by hand.
	<code>text</code> may be a function, read at the moment of the click. An icon-only button uses <code>label</code> as its name and tooltip. <code>oncopy(ok)</code> reports the outcome.
</p>
<div class="demo">
	<CopyButton text="npm i @ruckc/truss-ui" />
	<InputGroup label="API token">
		<Input readonly bind:value={token} aria-label="API token" />
		<CopyButton iconOnly text={token} label="Copy token" variant="outlined" size="md" />
	</InputGroup>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); max-width: 420px; display: grid; gap: 12px; }
</style>
