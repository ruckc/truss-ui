<script lang="ts">
	import { Wizard, defineFields } from '@ruckc/truss-ui';

	const fields = defineFields([
		{ name: 'name', type: 'text', label: 'Workspace name', required: true, hint: 'Shown to everyone' },
		{ name: 'slug', type: 'text', label: 'Slug', validate: (v) => (v && /[^a-z0-9-]/.test(v) ? 'Use lowercase letters, digits and dashes' : undefined) },
		{ name: 'plan', type: 'select', label: 'Plan', required: true, options: [{ value: 'free', label: 'Free' }, { value: 'team', label: 'Team' }] },
		{ name: 'invites', type: 'tags', label: 'Invite by email' },
		{ name: 'terms', type: 'checkbox', label: 'I accept the terms', required: true }
	] as const);
	const steps = [
		{ title: 'Workspace', description: 'Name it', fields: ['name', 'slug'] },
		{ title: 'Plan', fields: ['plan'] },
		{ title: 'People', description: 'Optional', fields: ['invites', 'terms'] }
	];
	let result = $state('');

	const usage = `<script lang="ts">
  import { Wizard, defineFields } from '@ruckc/truss-ui';
  const fields = defineFields([
    { name: 'name', type: 'text', label: 'Workspace name', required: true },
    { name: 'plan', type: 'select', label: 'Plan', required: true, options: [...] },
    { name: 'terms', type: 'checkbox', label: 'I accept the terms', required: true }
  ] as const);
  const steps = [
    { title: 'Workspace', fields: ['name'] },
    { title: 'Plan', fields: ['plan', 'terms'] }
  ];
<\/script>

<Wizard {fields} {steps} submitLabel="Create" onsubmit={async (v) => {
  // v is typed from the fields: { name: string; plan: 'free' | 'team'; terms: boolean }
  const r = await api.create(v);
  if (!r.ok) return { fieldErrors: { name: 'Already taken' } }; // goes back to that step
}} />`;
</script>

<h2>Recipe: a signup wizard</h2>
<p>
	<code>Wizard</code> is the page version of <code>FormDialog</code> <code>steps</code>: the same field model (<code>required</code>, <code>validate</code>, <code>visible</code>,
	<code>disabled</code>, <code>default</code>, the same kinds except <code>rows</code>, <code>file</code> and <code>json</code>, with the same grouped <code>options</code> for <code>select</code>, <code>combobox</code> and <code>multiselect</code>) and a <code>Stepper</code> for progress. Next checks only
	its own step; Back never validates; the Stepper lets you return to a finished step. The last step submits after checking every step, going back to the first one with an error. A
	returned <code>{'{ fieldErrors, error }'}</code> or a thrown error shows inline, and the form stays busy while an async <code>onsubmit</code> runs.
</p>
<div class="demo">
	<Wizard {fields} {steps} submitLabel="Create workspace" onsubmit={async (v) => { await new Promise((r) => setTimeout(r, 300)); result = JSON.stringify(v); }} />
	{#if result}<p>Submitted: <code>{result}</code></p>{/if}
</div>
<pre><code>{usage}</code></pre>
