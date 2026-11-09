<script lang="ts">
	import { Card, Grid, Stat } from '@ruckc/truss-ui';

	const code = `<Stat value="2,300+" label="songs built in" tone="primary" size="lg" />`;
	const rich = `<Stat tone="primary">
  {#snippet value()}2,300<sup>+</sup>{/snippet}
  songs built in
</Stat>`;
	const grid = `<Grid min="10rem" gap={4}>
  <Card><Stat value="2,300+" label="songs built in" tone="primary" align="center" /></Card>
  <Card><Stat value="1,700+" label="beginner pieces" tone="primary" align="center" /></Card>
</Grid>`;
</script>

<h2>Recipe: a value and a label</h2>
<p>
	A plain block (no surface, no role): the value in the display font, then the label in <code>--tr-on-surface-variant</code>.
	<code>size</code> picks <code>--tr-text-2xl</code> or <code>3xl</code>, and <code>tone="primary"</code> colours the value with <code>--tr-primary-text</code>.
</p>
<div class="demo">
	<Stat value="2,300+" label="songs built in" tone="primary" size="lg" />
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: rich values</h2>
<p><code>value</code> also takes a snippet, and the children are the label, so either can hold markup.</p>
<div class="demo">
	<Stat tone="primary">
		{#snippet value()}2,300<sup>+</sup>{/snippet}
		songs built in
	</Stat>
</div>
<pre><code>{rich}</code></pre>

<h2>Recipe: a row of facts in cards</h2>
<div class="demo">
	<Grid min="10rem" gap={4}>
		<Card><Stat value="2,300+" label="songs built in" tone="primary" align="center" /></Card>
		<Card><Stat value="1,700+" label="beginner pieces" tone="primary" align="center" /></Card>
		<Card><Stat value="11" label="categories" align="center" /></Card>
	</Grid>
</div>
<pre><code>{grid}</code></pre>
