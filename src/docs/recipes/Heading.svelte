<script lang="ts">
	import { Heading, Card } from '@ruckc/truss-ui';

	const code = `<!-- level is the document outline, size is how big it looks -->
<Heading level={3} size="sm">This device</Heading>
<Heading level={2} size="lg">Settings</Heading>

<!-- without size: levels 1 and 2 are display sizes, 3 to 6 step down (xl, lg, md, sm) -->
<Heading level={3}>A section</Heading>`;
</script>

<h2>Recipe: a small section heading</h2>
<p>
	<code>level</code> sets the semantic heading (<code>h1</code> to <code>h6</code>) and <code>size</code> (<code>xs</code> to <code>4xl</code>, the type-scale tokens) sets how it looks, independently.
	Without <code>size</code>, levels 1 and 2 are display sizes and levels 3 to 6 are compact (<code>xl</code>, <code>lg</code>, <code>md</code>, <code>sm</code>), so a heading inside a card does not shout.
	Use <code>size="sm"</code> for a settings section title and keep the outline correct for assistive technology.
</p>
<div class="demo">
	<Card>
		<Heading level={3} size="sm">This device</Heading>
		<Heading level={3}>Default level 3</Heading>
		<Heading level={4}>Default level 4</Heading>
	</Card>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
