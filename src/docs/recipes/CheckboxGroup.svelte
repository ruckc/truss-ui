<script lang="ts">
	import { CheckboxGroup } from '@ruckc/truss-ui';

	let value = $state<string[]>(['read']);
	const options = [
		{ value: 'read', label: 'Read', description: 'View files' },
		{ value: 'write', label: 'Write', description: 'Create and edit files' },
		{ value: 'exec', label: 'Execute' }
	];
	const code = `<CheckboxGroup label="Permissions" description="Pick any" bind:value options={[
  { value: 'read', label: 'Read', description: 'View files' },
  { value: 'write', label: 'Write', description: 'Create and edit files' },
  { value: 'exec', label: 'Execute' }
]} />`;
</script>

<h2>Recipe: a labelled group</h2>
<p>
	Renders a <code>&lt;fieldset&gt;</code> with a <code>&lt;legend&gt;</code>. <code>value</code> is the array of checked option values; <code>description</code> and
	<code>error</code> are linked to the fieldset with <code>aria-describedby</code>, and an option's <code>description</code> to its checkbox.
</p>
<div class="demo"><CheckboxGroup label="Permissions" description="Pick any" bind:value {options} orientation="horizontal" /></div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
