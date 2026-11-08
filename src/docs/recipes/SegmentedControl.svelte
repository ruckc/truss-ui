<script lang="ts">
	import { SegmentedControl } from '@ruckc/truss-ui';

	let value = $state('list');
	let last = $state('');
	const options = [{ value: 'list', label: 'List' }, { value: 'grid', label: 'Grid' }];
	const code = `<SegmentedControl label="Layout" {options} bind:value onchange={(v) => save(v)} />`;
</script>

<h2>Recipe: reacting to a user choice</h2>
<p>
	<code>onchange</code> receives the newly chosen value after a click or an arrow key. It does not fire when <code>value</code> is changed from code, or when the
	option that is already selected is chosen again. Rest attributes such as <code>data-testid</code> and <code>class</code> go to the radiogroup element.
</p>
<div class="demo">
	<SegmentedControl label="Layout" {options} bind:value onchange={(v) => (last = v)} />
	<p>Last change: <code>{last || 'none'}</code></p>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
