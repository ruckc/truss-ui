<script lang="ts">
	import { Text } from '@ruckc/truss-ui';

	const code = `<Text as="span" mono>9f2c4e1a</Text>        <!-- ids, hashes, hosts -->
<Text as="span" numeric>1,204 / 98,300</Text>  <!-- tabular figures: digits line up -->`;
	const wrapCode = `<Text as="code" mono wrap="anywhere">{relayToken}</Text>   <!-- wraps a long token instead of overflowing -->`;
	const token = 'demo_token_not_a_secret_9f2c4e1ab7d34c0e8a51f6b29d0c3e7741aa05bd92c8e6f1d3b4a7c0e5f8912d';
</script>

<h2>Recipe: mono and numeric</h2>
<p><code>mono</code> sets the monospace font (<code>--tr-font-mono</code>); <code>numeric</code> sets tabular figures so digits of equal width line up in columns. They combine.</p>
<div class="demo">
	<Text as="span" mono>9f2c4e1a</Text> · <Text as="span" numeric>1,204 / 98,300</Text>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: wrapping long values</h2>
<p>A token, hash or URL has no spaces, so it cannot wrap and overflows a narrow screen. <code>wrap="anywhere"</code> (default <code>"normal"</code>) lets it break at any character (<code>overflow-wrap: anywhere</code>), keeping the monospace font and plain, copyable text. Leave it off for ordinary prose, which wraps at word boundaries.</p>
<div class="demo narrow">
	<Text as="code" mono wrap="anywhere">{token}</Text>
</div>
<pre><code>{wrapCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.narrow { max-width: 260px; }
</style>
