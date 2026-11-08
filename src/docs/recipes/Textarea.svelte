<script lang="ts">
	import { Textarea } from '@ruckc/truss-ui';

	let yaml = $state('name: demo\nreplicas: 2\nenv:\n  - KEY=value\n');
	let note = $state('');

	const code = `<!-- a YAML editor: monospace, no spellcheck/autocorrect, 18 rows tall -->
<Textarea mono minRows={18} label="Config" bind:value={yaml} />

<!-- grows with the text from 2 to 8 rows, then scrolls -->
<Textarea autosize minRows={2} maxRows={8} bind:value={note} />

<!-- no wrapping: long lines scroll sideways -->
<Textarea mono wrap="off" minRows={10} bind:value={yaml} />`;
</script>

<h2>Recipe: a YAML editor</h2>
<p>
	<code>mono</code> uses the monospace font at the code size (never below 16px on touch screens) and turns spellcheck, autocorrect and
	autocapitalize off; pass those attributes yourself to override. <code>minRows</code> sets the height in text rows. Lines wrap by default;
	use <code>wrap="off"</code> for horizontal scrolling.
</p>
<div class="demo">
	<Textarea mono minRows={18} label="Config" bind:value={yaml} />
</div>

<h2>Recipe: a growing note</h2>
<p>With <code>autosize</code>, the height starts at <code>minRows</code> and grows to <code>maxRows</code>, then the field scrolls.</p>
<div class="demo">
	<Textarea autosize minRows={2} maxRows={8} label="Note" bind:value={note} />
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { max-width: 520px; margin: 12px 0 16px; }
</style>
