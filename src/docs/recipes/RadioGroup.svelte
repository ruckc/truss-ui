<script lang="ts">
	import { RadioGroup } from '@ruckc/truss-ui';

	let value = $state('standard');
	const options = [
		{ value: 'standard', label: 'Standard', description: 'Arrives in 3 to 5 days' },
		{ value: 'express', label: 'Express', description: 'Arrives tomorrow' },
		{ value: 'pickup', label: 'Pickup' }
	];
	const code = `<RadioGroup label="Delivery" bind:value options={[
  { value: 'standard', label: 'Standard', description: 'Arrives in 3 to 5 days' },
  { value: 'express', label: 'Express', description: 'Arrives tomorrow' },
  { value: 'pickup', label: 'Pickup' }
]} />`;
</script>

<h2>Recipe: option descriptions</h2>
<p>
	An option's <code>description</code> is secondary text under its label. It is linked to the radio with <code>aria-describedby</code> (after any
	<code>aria-describedby</code> you pass in that option's <code>attrs</code>), so screen readers announce it with the choice.
</p>
<div class="demo"><RadioGroup label="Delivery" bind:value {options} /></div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
