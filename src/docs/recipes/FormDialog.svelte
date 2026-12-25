<script lang="ts">
	const grouped = `{ name: 'repo', type: 'combobox', label: 'Existing repository', required: true, options: [
  { value: 'none', label: 'No repository' },
  { group: 'enzarb', options: [{ value: 'e/web', label: 'web' }, { value: 'e/api', label: 'api' }] },
  { group: 'ruckc', options: [{ value: 'r/truss', label: 'truss' }] }
] }`;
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
	const rows = `<FormDialog
  bind:open
  title="New project"
  fields={[
    { name: 'name', type: 'text', label: 'Name', required: true },
    { name: 'members', type: 'rows', label: 'Members', rowLabel: 'member', addLabel: 'Add member', min: 1, max: 10,
      fields: [
        { name: 'user', type: 'combobox', label: 'User', required: true, options: [], loadOptions: (q, signal) => searchUsers(q, signal) },
        { name: 'level', type: 'select', label: 'Level', required: true, options: [{ value: 'read', label: 'Read' }, { value: 'write', label: 'Write' }] }
      ] }
  ]}
  load={async () => ({ values: { members: [{ user: 'ada', level: 'write' }] } })}
  onsubmit={(v) => {
    // v.members: Array<{ user: string; level: 'read' | 'write' }>
  }}
/>`;
	const dependent = `// what the far end of each relationship may be, outgoing / incoming
const allowed = {
  employs: { out: ['person'], in: ['org'] },
  owns: { out: ['asset', 'org'], in: ['person', 'org'] }
};

<FormDialog
  bind:open
  title="New relationship"
  fields={[
    { name: 'relType', type: 'select', label: 'Relationship type', required: true, options: relTypes },
    { name: 'direction', type: 'select', label: 'Direction', required: true, default: 'out',
      options: [{ value: 'out', label: 'Outgoing' }, { value: 'in', label: 'Incoming' }] },
    { name: 'other', type: 'combobox', label: 'Other entity', required: true, options: [],
      // the 4th argument is a snapshot of the form's values
      loadOptions: (query, signal, page, all) =>
        searchEntities({ query, kinds: all.relType ? allowed[all.relType][all.direction] : [], offset: page.offset, signal }),
      // a new type or direction clears a choice that may no longer be allowed, and the next open asks again
      dependsOn: ['relType', 'direction'] },
    { name: 'since', type: 'date', label: 'Since' },
    { name: 'until', type: 'date', label: 'Until', dependsOn: ['since'], dependencyChange: 'revalidate',
      validate: (v, all) => (v && all.since && v < all.since ? 'Must be on or after the start' : undefined) }
  ]}
  onsubmit={(v) => createRelationship(v)}
/>`;
	const derive = `{ name: 'name', type: 'text', label: 'Name' },
{ name: 'slug', type: 'text', label: 'Slug', derive: (all) => slugify(all.name) }
// slug follows the name until the user edits it; "Reset to derived" then brings it back`;
	const file = `{ name: 'avatar', type: 'file', label: 'Avatar', accept: 'image/*', maxSize: 2_000_000 },        // File | null (File when required)
{ name: 'attachments', type: 'file', label: 'Attachments', multiple: true, maxFiles: 5 }                // File[]`;
	const stepsCode = `<FormDialog
  bind:open
  title="Import data"
  steps={[
    { title: 'Source', fields: ['name', 'file'] },
    { title: 'Mapping', fields: ['columns'] },
    { title: 'Review', fields: ['notify'] }
  ]}
  fields={[
    { name: 'name', type: 'text', label: 'Name', required: true },
    { name: 'file', type: 'file', label: 'CSV', required: true },
    { name: 'columns', type: 'rows', label: 'Columns', fields: [{ name: 'to', type: 'text', label: 'Column', required: true }] },
    { name: 'notify', type: 'switch', label: 'Email me when done' }
  ]}
  onsubmit={(v) => api.import(v)}   // v is typed exactly as without steps
/>

// the same option works in dialogs.form({ title, steps, fields, onsubmit })`;
	const helpers = `import { defineField, defineFields } from '@ruckc/truss-ui';

// shared helpers keep their literal types with defineField (or \`as const\`)
const nameField = () => defineField({ name: 'name', type: 'text', label: 'Name', required: true });
const visibility = () => defineFields([
  nameField(),
  { name: 'public', type: 'switch', label: 'Public' }
]);

<FormDialog bind:open title="New" fields={[...visibility(), { name: 'owner', type: 'text', label: 'Owner' }]}
  onsubmit={(v) => { v.name; v.public; v.owner; /* typed: string, boolean, string */ }} />`;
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
//   file                                      File | null   (File with required: true; File[] with multiple: true)
//   rows                                      Array<{ ...sub-field values }>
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

<h3>Grouped options</h3>
<p>
	The <code>options</code> of a <code>select</code>, <code>combobox</code> or <code>multiselect</code> field (and the <code>options</code> a <code>load</code> or
	<code>derive</code> patch supplies) may mix plain options with groups (an entry with a <code>group</code> name, or <code>label</code>, and its own <code>options</code>),
	exactly as the standalone controls accept them. The headings are not selectable, the arrow keys skip them, and the value is still the chosen option's <code>value</code>,
	so <code>required</code> and the typed result work as with flat options. <code>Wizard</code> fields take grouped options the same way.
</p>
<pre><code>{grouped}</code></pre>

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

<h3>Repeatable rows</h3>
<p>
	A <code>type: 'rows'</code> field repeats its <code>fields</code> (any type but <code>custom</code> and nested <code>rows</code>, including a <code>combobox</code> with <code>loadOptions</code> for async search). The value is an array with one object per row,
	typed from the sub-fields. <code>min</code> rows are present from the start (Remove is disabled at it), <code>max</code> disables Add; <code>addLabel</code> and <code>rowLabel</code> name the buttons
	("Add member", "Remove member 2"). Adding a row focuses its first control. Sub-fields validate per row and show their errors in the row; inside them <code>validate</code>, <code>visible</code>, <code>disabled</code>, <code>default</code> and <code>derive</code>
	receive the row's values. <code>default</code> on the rows field takes partial rows; <code>load</code> may return rows in <code>values</code> and sub-field <code>options</code> / <code>description</code> under <code>fields.&lt;rows&gt;.fields</code>.
	Test ids are <code>&lt;prefix&gt;-field-&lt;name&gt;-&lt;row&gt;-&lt;sub&gt;</code> (rows count from 0), plus <code>-add</code> and <code>-remove-&lt;row&gt;</code> on the buttons; an <code>onsubmit</code> <code>fieldErrors</code> key is <code>members.0.user</code>.
</p>
<pre><code>{rows}</code></pre>

<h3>Fields that depend on other fields</h3>
<p>
	A <code>combobox</code>'s <code>loadOptions(query, signal, page, all)</code> receives, after the query, the abort signal and the page, a snapshot of the form's current values
	(the row's, inside a <code>rows</code> field), so its options can follow other fields: here the entity types allowed for "Other entity" depend on the relationship
	type and the direction. Name the fields it reads in <code>dependsOn</code>: when one of them changes, the field goes back to its <code>default</code> (a function default runs again
	with the new values), its error is cleared, and the options it had loaded are dropped, so the next open asks again. With
	<code>dependencyChange: 'revalidate'</code> the field keeps its value instead and is validated again (when it was edited or shows an error), as "Until" is when
	"Since" moves. Values that <code>load</code> fills in clear nothing, so an edit dialog opens on the saved record intact. <code>dependsOn</code> works on any field type,
	in <code>dialogs.form()</code> and in <code>SchemaFieldset</code>; a two-argument <code>loadOptions</code> keeps working.
</p>
<pre><code>{dependent}</code></pre>

<h3>Derived fields</h3>
<p>
	<code>derive(values)</code> makes a field follow the other values (it is recomputed on every change, in field order) until the user edits it; after that it is left alone and a "Reset to derived" button appears.
	A value that <code>load</code> provides for a derived field counts as an edit. It works the same in <code>dialogs.form()</code>, and in a row the values are the row's.
</p>
<pre><code>{derive}</code></pre>

<h3>File fields</h3>
<p>
	<code>type: 'file'</code> renders a <code>FileUpload</code> drop zone (click, Enter or Space, drop) with <code>accept</code>, <code>multiple</code>, <code>maxSize</code> (bytes) and <code>maxFiles</code>. The value is <code>File | null</code> (<code>File</code> with <code>required</code>), or <code>File[]</code> with <code>multiple</code>.
	Files that fail the checks are listed with their error and left out of the value, so <code>required</code> needs a valid file. It also works inside rows.
</p>
<pre><code>{file}</code></pre>

<h3>Multi-step forms</h3>
<p>
	<code>steps: {`{ title, description?, fields: string[] }[]`}</code> splits the fields over pages, with a step indicator (the core <code>Stepper</code>) above them. A field named in no step appears on the last one.
	Next (or Enter in a single-line field) validates only the visible, enabled fields of the current step, focuses the first invalid one, and otherwise moves on and focuses the first field of the next step.
	Back keeps every value; a finished step can also be clicked in the indicator. The last step shows the submit button, which validates every step, goes back to the first step with an error (marked in the indicator) and then runs <code>onsubmit</code>.
	<code>nextLabel</code> and <code>backLabel</code> rename the buttons; with <code>testid</code> they get <code>-next</code> and <code>-back</code> suffixes. <code>derive</code>, <code>rows</code>, <code>file</code> and <code>load</code> work as in a single-step form, the value type is unchanged, and reopening starts at step 1.
</p>
<pre><code>{stepsCode}</code></pre>

<h3>Fields from shared helpers</h3>
<p>
	The value type is inferred from the literal <code>name</code> and <code>type</code> of the fields. A helper that returns a plain object literal widens them to <code>string</code>, so the values lose their keys.
	Wrap the field in <code>defineField()</code> (or a list in <code>defineFields()</code>), or end the literal with <code>as const</code>; both are identity functions at runtime.
</p>
<pre><code>{helpers}</code></pre>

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
