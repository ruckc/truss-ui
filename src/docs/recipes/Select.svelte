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

	const typed = `<!-- no option has value: null, so v is a string -->
<Select {options} onchange={(v) => save(v)} />

<!-- an explicit "None" option: v is string | null -->
<Select options={[{ value: null, label: 'None' }, ...options]} onchange={(v) => save(v)} />`;
	const described = `<Select label="Plan" options={[
  { value: 'free', label: 'Free', description: 'For personal projects' },
  { value: 'team', label: 'Team', description: 'Shared workspaces and roles' }
]} />`;
	const plans = [{ value: 'free', label: 'Free', description: 'For personal projects' }, { value: 'team', label: 'Team', description: 'Shared workspaces and roles' }];
	let plan = $state<string | null | undefined>('free');
	const grouped = `<Select label="Repository" bind:value options={[
  { value: 'none', label: 'No repository' },                     // plain options mix freely with groups
  { group: 'enzarb', options: [{ value: 'enzarb/web', label: 'web' }, { value: 'enzarb/api', label: 'api' }] },
  { label: 'ruckc', options: [{ value: 'ruckc/truss', label: 'truss' }], disabled: false }  // \`label\` works as the group name too
]} />`;
	const repos = [
		{ value: 'none', label: 'No repository' },
		{ group: 'enzarb', options: [{ value: 'enzarb/web', label: 'web' }, { value: 'enzarb/api', label: 'api' }] },
		{ label: 'ruckc', options: [{ value: 'ruckc/truss', label: 'truss' }, { value: 'ruckc/site', label: 'site' }] }
	];
	let repo = $state<string | null | undefined>('enzarb/api');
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

<h2>Recipe: the type of <code>onchange</code></h2>
<p>
	The parameter is <code>string</code> (or <code>number</code>) when no option has a <code>null</code> value, and includes <code>null</code> only when one does,
	so a handler for a plain list needs no null check. Rest attributes such as <code>data-testid</code> and <code>class</code> go to the trigger button.
</p>
<pre><code>{typed}</code></pre>

<h2>Recipe: option descriptions</h2>
<p>An option's <code>description</code> appears under its label in the list and is linked to the option with <code>aria-describedby</code>. Combobox does the same.</p>
<div class="demo"><Select label="Plan" options={plans} bind:value={plan} searchable={false} /></div>
<pre><code>{described}</code></pre>

<h2>Recipe: grouped options</h2>
<p>
	An entry in <code>options</code> can be a group, <code>{'{ group: \'Name\', options: [...] }'}</code> (<code>label</code> works as the name too). Plain options and groups mix freely and keep their order.
	A group renders as <code>role="group"</code> labelled by its heading (<code>aria-labelledby</code>); the heading is not an option, so it is never active or selectable and the
	arrow keys, Home and End move across the options only. Typing in the filter hides any group left with no match. <code>disabled: true</code> on a group disables all its options.
	<code>value</code>, the hidden form input and <code>onchange</code> carry the option's value, never the group. A grouped list is not virtualized, whatever <code>virtualizeAbove</code> says.
	Combobox and MultiSelect take the same group shape.
</p>
<div class="demo"><Select label="Repository" options={repos} bind:value={repo} /><p>Value: <code>{repo}</code></p></div>
<pre><code>{grouped}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
