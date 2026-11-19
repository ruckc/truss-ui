<script lang="ts">
	import { TransferList } from '@ruckc/truss-ui';

	const roles = [
		{ value: 'admin', label: 'Administrator', description: 'Everything' },
		{ value: 'billing', label: 'Billing' },
		{ value: 'dev', label: 'Developer' },
		{ value: 'support', label: 'Support' },
		{ value: 'owner', label: 'Owner', disabled: true }
	];
	let chosen = $state<string[]>(['dev']);

	const basic = `<TransferList label="Roles" options={roles} bind:value={chosen} />
<!-- value holds the target list, in the order items were moved -->`;
	const remote = `<TransferList label="Roles" options={roles} {...f.roles.as('select multiple')} issues={f.roles.issues()} />
<!-- one hidden input per chosen value -->`;
</script>

<h2>Recipe: move items between two lists</h2>
<p>
	Two listboxes (<code>Available</code> and <code>Selected</code>, renamable with <code>sourceLabel</code> and <code>targetLabel</code>), each with a filter. Click or Space
	selects; Shift+click and Shift+arrows select a range; Ctrl+A selects all. The buttons between the lists move the selection or everything that shows; Enter,
	the arrow towards the other list, or a double-click moves the selection (or the active item). Disabled items stay where they are.
</p>
<div class="demo">
	<TransferList label="Roles" options={roles} bind:value={chosen} />
	<p>Value: <code>{JSON.stringify(chosen)}</code></p>
</div>
<pre><code>{basic}</code></pre>

<h2>Recipe: in a remote form()</h2>
<pre><code>{remote}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
