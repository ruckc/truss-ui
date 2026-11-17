<script lang="ts">
	import { ToggleChip, Cluster } from '@ruckc/truss-ui';
</script>

<h2>Recipe: a custom pressed colour</h2>
<p>
	<code>color="#rrggbb"</code> fills the chip with that colour while it is pressed (it overrides <code>intent</code>); the text is black or white, whichever reads at 4.5:1. See the Tag recipe for the full rules.
</p>
<div class="demo">
	<Cluster gap={2}>
		<ToggleChip color="#7c3aed" pressed>Epic</ToggleChip>
		<ToggleChip color="#facc15" pressed>Warning</ToggleChip>
		<ToggleChip color="#1f2937" pressed>Dark</ToggleChip>
	</Cluster>
</div>
<pre><code>{'<ToggleChip color="#7c3aed" bind:pressed>Epic</ToggleChip>'}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
