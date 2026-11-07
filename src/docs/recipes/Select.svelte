<script lang="ts">
	import { Select } from '@ruckc/truss-ui';

	let value = $state<string | null | undefined>('a');
	let log = $state('');
	let fnValue = $state<string | null | undefined>('b');
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }, { value: 'c', label: 'Charlie' }];

	const onchangeCode = `<Select label="Team" {options} bind:value onchange={(v) => save(v)} />`;
	const fnBinding = `<script lang="ts">
  let state = $state({ team: 'b' });
  const setTeam = (v: string | null | undefined) => (state = { ...state, team: v ?? 'a' });
<\/script>

<!-- Svelte function bindings: a getter and a setter -->
<Select label="Team" {options} bind:value={() => state.team, setTeam} />`;
</script>

<h2>Recipe: reacting to a user choice</h2>
<p>
	<code>onchange</code> receives the newly chosen value when the user picks an option that differs from the current one. It does not
	fire when <code>value</code> is changed from code, or when the option that is already selected is chosen again. Choosing an explicit
	<code>null</code> option passes <code>null</code>.
</p>
<div class="demo">
	<Select label="Team" {options} bind:value onchange={(v) => (log = String(v))} />
	<p>Last change: <code>{log || 'none'}</code></p>
</div>
<pre><code>{onchangeCode}</code></pre>

<h2>Recipe: function bindings for immutable state</h2>
<p>
	When state is updated immutably, bind with a getter and a setter instead of <code>bind:value={'{x}'}</code>. The setter is the place to
	copy, validate or map the value.
</p>
<div class="demo">
	<Select label="Team" {options} bind:value={() => fnValue, (v) => (fnValue = v ?? 'a')} />
	<p>Value: <code>{fnValue}</code></p>
</div>
<pre><code>{fnBinding}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
