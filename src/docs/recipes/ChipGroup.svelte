<script lang="ts">
	import { ChipGroup } from '@ruckc/truss-ui';

	let inline = $state<string | string[] | undefined>(['rust']);
	let list = $state<string | string[] | undefined>('go');
	const options = [
		{ value: 'rust', label: 'Rust', description: 'Memory safety without a garbage collector' },
		{ value: 'go', label: 'Go', description: 'Simple concurrency, fast builds' },
		{ value: 'ts', label: 'TypeScript' }
	];
	const code = `<!-- inline (default): the description shows in a tooltip on hover and focus -->
<ChipGroup multiple label="Languages" {options} bind:value />

<!-- list: chips stack, each description sits under its chip -->
<ChipGroup layout="list" label="Languages" {options} bind:value />`;
</script>

<h2>Recipe: option descriptions</h2>
<p>
	An option's <code>description</code> is linked to its chip with <code>aria-describedby</code> in both layouts. In the default <code>inline</code> layout it also
	appears in a tooltip on hover (after a short delay) and on keyboard focus; with <code>layout="list"</code> the chips stack and the text is always visible
	under each one. Rest attributes such as <code>data-testid</code> and <code>class</code> go to the group element.
</p>
<div class="demo">
	<ChipGroup multiple label="Languages" {options} bind:value={inline} />
	<br />
	<ChipGroup layout="list" label="Languages" {options} bind:value={list} />
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: colours</h2>
<p>
	<code>color="#rrggbb"</code> on the group colours every pressed chip; an option's own <code>color</code> wins. Text stays at 4.5:1 (see the Tag recipe).
</p>
<div class="demo">
	<ChipGroup multiple label="Labels" value={['bug', 'ui']} options={[{ value: 'bug', label: 'Bug', color: '#e11d48' }, { value: 'ui', label: 'UI', color: '#7c3aed' }, { value: 'docs', label: 'Docs' }]} color="#0ea5e9" />
</div>
<pre><code>{`<ChipGroup multiple label="Labels" bind:value color="#0ea5e9"
  options={[{ value: 'bug', label: 'Bug', color: '#e11d48' }, { value: 'docs', label: 'Docs' }]} />`}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
