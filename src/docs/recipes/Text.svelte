<script lang="ts">
	import { Text } from '@ruckc/truss-ui';

	const code = `<Text as="span" mono>9f2c4e1a</Text>        <!-- ids, hashes, hosts -->
<Text as="span" numeric>1,204 / 98,300</Text>  <!-- tabular figures: digits line up -->`;
</script>

<h2>Recipe: mono and numeric</h2>
<p><code>mono</code> sets the monospace font (<code>--tr-font-mono</code>); <code>numeric</code> sets tabular figures so digits of equal width line up in columns. They combine.</p>
<div class="demo">
	<Text as="span" mono>9f2c4e1a</Text> · <Text as="span" numeric>1,204 / 98,300</Text>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
