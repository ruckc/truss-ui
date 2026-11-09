<script lang="ts">
	const declarative = `<script lang="ts">
  import { FormDialog } from '@ruckc/truss-ui';
  let open = $state(false);
<\/script>

<FormDialog
  bind:open
  title="Invite member"
  description="They get an email with a link."
  submitLabel="Invite"
  fields={[
    { name: 'email', type: 'text', inputType: 'email', label: 'Email', required: true,
      validate: (v) => (v.includes('@') ? null : 'Enter an email address') },
    { name: 'role', type: 'select', label: 'Role', required: true,
      options: [{ value: 'viewer', label: 'Viewer' }, { value: 'admin', label: 'Admin' }] },
    { name: 'note', type: 'textarea', label: 'Note', visible: (all) => all.role === 'admin' }
  ]}
  onsubmit={async (v) => {
    // v: { email: string; role: 'viewer' | 'admin'; note: string }
    const res = await api.invite(v);
    if (!res.ok) return { fieldErrors: { email: 'Already a member' } };
  }}
  onclose={(values) => console.log(values ?? 'cancelled')}
/>`;
	const imperative = `// mount <DialogHost /> once, then anywhere:
const values = await dialogs.form({
  title: 'New branch',
  fields: [
    { name: 'name', type: 'text', label: 'Branch name', required: true },
    { name: 'base', type: 'combobox', label: 'Based on', default: 'main', options },
    { name: 'push', type: 'switch', label: 'Push to origin', default: true }
  ],
  onsubmit: (v) => git.createBranch(v.name, v.base, v.push)
});
if (values) toast(\`Created \${values.name}\`); // values is null when cancelled`;
	const custom = `<FormDialog bind:open title="Colour" fields={[{ name: 'color', type: 'custom', label: 'Colour' }]} {onsubmit}>
  {#snippet custom({ id, value, set, attrs })}
    <input {id} type="color" value={value ?? '#000000'} oninput={(e) => set(e.currentTarget.value)} {...attrs} />
  {/snippet}
</FormDialog>`;
	const types = `// the result type is inferred from \`fields\` written in place
//   text, textarea, combobox, date, datetime  string
//   number, duration                          number | null   (number with required: true)
//   select                                    the options' values | undefined   (undefined = not chosen; '' is just an option value)
//   multiselect, tags                         string[]
//   checkbox, switch                          boolean
//   custom                                    unknown`;
</script>

<h2>Recipe: multi-field form dialogs</h2>
<p>
	<code>&lt;FormDialog&gt;</code> is a modal form built from the library's inputs and declared by <code>fields</code>; <code>dialogs.form()</code> is the
	promise-based form of the same dialog, shown by <code>&lt;DialogHost /&gt;</code>. Both validate on submit (<code>required</code>, then your
	sync or async <code>validate(value, all)</code>), focus the first invalid field, and keep the dialog open and busy while an async <code>onsubmit</code>
	runs. A thrown error or a returned <code>{'{ fieldErrors, error }'}</code> is shown inline. Enter submits from single-line fields (Ctrl/Cmd+Enter in a textarea),
	and Escape cancels; <code>dialogs.form()</code> then resolves <code>null</code>.
</p>
<pre><code>{declarative}</code></pre>
<pre><code>{imperative}</code></pre>

<h3>Typed values</h3>
<pre><code>{types}</code></pre>

<h3>Conditional fields</h3>
<p>
	<code>visible(all)</code> and <code>disabled(all)</code> receive every value and are re-evaluated as you type. A hidden or disabled field keeps its value
	(it is still in the result) but is not validated.
</p>

<h3>Defaults</h3>
<p>
	Values reset to each field's <code>default</code> every time the dialog opens. A <code>default</code> can be a value or a function <code>(all) =&gt; value</code> that runs on each open and sees the fields before it
	(for example <code>default: () =&gt; new Date().toISOString().slice(0, 10)</code>). A <code>select</code> with no default is <code>undefined</code> (the placeholder shows) until chosen, like <code>Select</code>. That holds for a <code>required</code> select too: its <code>default</code> may be <code>undefined</code> (or omitted), the dialog refuses to submit until an option is chosen, and the submitted type is then the union of the option values.
</p>
<p>
	For defaults fetched when the dialog opens (the current branch head, a suggested name) pass <code>load: () =&gt; Promise&lt;Partial&lt;Values&gt;&gt;</code>. The synchronous defaults show first, the fields and the submit button are disabled while it is pending,
	then the returned values (by field <code>name</code>) replace them. A rejection shows as the form error and keeps the synchronous defaults; closing the dialog first discards a late result.
</p>

<h3>Buttons and size</h3>
<p>
	<code>submitAttrs</code> and <code>cancelAttrs</code> put HTML attributes on the buttons (<code>{`{ 'data-testid': 'save' }`}</code>), on both <code>&lt;FormDialog&gt;</code> and <code>dialogs.form()</code>.
	Closed dialogs stay in the DOM, so give each one a <code>testid</code> prefix: <code>testid="new-branch"</code> makes <code>new-branch-submit</code>, <code>new-branch-cancel</code> and <code>new-branch-field-&lt;name&gt;</code> (a field's own <code>testid</code> or a <code>data-testid</code> in the attrs still wins).
	<code>size</code> takes <code>sm</code>, <code>md</code>, <code>lg</code>, <code>xl</code> and <code>full</code>, as <code>Dialog</code> does.
</p>

<h3>Custom fields</h3>
<p>The <code>custom</code> snippet renders every <code>type: 'custom'</code> field. Put <code>id</code> on the control (the label points at it) and spread <code>attrs</code> for <code>data-testid</code>, <code>aria-invalid</code>, <code>aria-describedby</code> and <code>aria-required</code>. <code>all</code> holds every field's current value.</p>
<pre><code>{custom}</code></pre>

<h3>Accessibility and tests</h3>
<ul>
	<li>The description is linked to the dialog with <code>aria-describedby</code>; controls get <code>aria-invalid</code>, <code>aria-required</code> and <code>aria-describedby</code> (hint and error).</li>
	<li>Validation errors are summarised in a polite live region; a form-level error uses <code>role="alert"</code>.</li>
	<li>Each field sits in a wrapper with <code>data-field="name"</code>. The control itself carries <code>data-testid</code>: set <code>testid</code> on the field, or it is <code>form-field-&lt;name&gt;</code>, so <code>getByTestId</code> lands on the input (a fix: it used to be on the wrapper). Controls are also reachable by label (<code>getByLabel</code>).</li>
</ul>
