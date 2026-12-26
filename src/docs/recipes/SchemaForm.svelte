<script lang="ts">
	const schema = `const proposal = {
  type: 'object',
  required: ['name', 'kind', 'config'],
  properties: {
    name: { type: 'string', title: 'Name', minLength: 3, description: 'Shown in the sources list' },
    kind: { enum: ['postgres', 's3', 'http'], title: 'Kind' },
    schedule: { anyOf: [{ type: 'string', format: 'date-time' }, { type: 'null' }], title: 'Next run' },
    enabled: { type: 'boolean', default: true },
    labels: { type: 'array', items: { type: 'string' } },
    config: {
      type: 'object', title: 'Connection', required: ['url'],
      properties: {
        url: { type: 'string', format: 'uri', title: 'URL' },
        timeout: { type: 'number', minimum: 1, multipleOf: 0.5 },
        headers: { type: 'object', additionalProperties: { type: 'string' } }
      }
    },
    steps: {
      type: 'array', minItems: 1,
      items: { type: 'object', title: 'Step', required: ['op'], properties: { op: { enum: ['copy', 'sql'] }, sql: { type: 'string' } } }
    }
  }
};`;
	const usage = `<script lang="ts">
  import { SchemaForm } from '@ruckc/truss-ui';
  let open = $state(false);
  let current = { name: 'Orders', kind: 'postgres', schedule: null, config: { url: 'postgres://db/orders' } };
<\/script>

<SchemaForm
  bind:open
  title="Review proposed source"
  schema={proposal}
  value={current}
  submitLabel="Approve"
  onsubmit={async (value) => {
    // value is the nested object, not dotted keys:
    // { name, kind, schedule: null, enabled: true, config: { url, headers? }, steps: [{ op, sql? }] }
    const res = await api.approve(value);
    // server errors by JSON path land on their fields
    if (!res.ok) return { fieldErrors: { 'config.url': 'Host is unreachable' } };
  }}
/>`;
	const fieldsApi = `import { schemaToFields, validateSchema } from '@ruckc/truss-ui';

// the pure parts, for your own FormDialog
const { fields, toValue, toFlat } = schemaToFields(proposal, { value: current, omit: ['enabled'] });
// <FormDialog {fields} onsubmit={(flat) => save(toValue(flat, current))} />

const issues = validateSchema(proposal, edited); // [{ path: 'config.url', message: 'Must be a URI' }]`;
	const editor = `<script lang="ts">
  import { SchemaForm, type JsonEditorContext } from '@ruckc/truss-ui';
  import { CodeEditor } from '@ruckc/truss-code/monaco';
<\/script>

{#snippet json(ctx: JsonEditorContext)}
  <CodeEditor
    language="json"
    label={ctx.label}
    value={ctx.text}
    schema={ctx.field.schema}
    readonly={ctx.disabled}
    height={180}
    onchange={ctx.onchange}
    data-testid={ctx.attrs['data-testid']}
  />
{/snippet}

<SchemaForm bind:open title="Review" {schema} {value} jsonEditor={json} />`;
</script>

<h2>Recipe: a form for an agent tool call</h2>
<p>
	An agent proposes arguments for a tool described by a JSON Schema; the user edits them and approves. <code>SchemaForm</code> renders the schema as a
	<code>FormDialog</code>, takes the proposed arguments as <code>value</code>, and gives back a plain nested object. Take this tool schema for creating a data source:
</p>
<pre><code>{schema}</code></pre>
<pre><code>{usage}</code></pre>
<p>
	Required properties are required fields, <code>title</code> is the label (the key when there is none), <code>description</code> is the hint, and <code>readOnly</code> disables the field.
	A value nobody touched comes back exactly as it was, also where its control shows less of it (the seconds of a date-time), and rows keep the keys the schema does not describe.
	One the schema does not allow is an error on its field; if its control cannot hold it at all (<code>"7"</code> for a number), the field is JSON text, so it can be seen and corrected.
	A value in a disabled field (<code>readOnly</code>) that the user did not change is not checked, since they could not correct it: it never blocks a submit.
	An optional field left empty is left out of the result, not sent as <code>""</code>; if the original value had <code>null</code> there, it stays <code>null</code> when the schema allows it.
	Where it does not, <code>null</code> means "not set": the form shows and submits the field's <code>default</code>, or <code>false</code> for a switch, and else leaves the property out.
	Keys the schema does not describe are kept from <code>value</code>. On submit the result is checked against the schema as a whole, and each problem shows on its field
	(<code>config.url</code>, <code>steps.0.op</code>); a problem that no field shows becomes the form error.
</p>
<p>
	A property key may contain a dot itself (<code>"host.max_pages"</code>, common for namespaced settings). Its field is named <code>host.max_pages</code>, unless the schema also has a nested
	<code>host: &#123; max_pages &#125;</code>: then the dot in the key is escaped, <code>host\.max_pages</code>, and the plain name stays with the nested one. Use those names in <code>fieldErrors</code> and <code>omit</code>;
	<code>fieldKeyFor(fields, issue)</code> finds the name for an issue of <code>validateSchema</code>.
</p>

<h2>Schema to field mapping</h2>
<table class="map">
	<thead><tr><th>Schema</th><th>Field</th></tr></thead>
	<tbody>
		<tr><td><code>string</code></td><td>text; <code>minLength</code>, <code>maxLength</code> and <code>pattern</code> are checked. <code>format: email</code> or <code>uri</code> set the input type; <code>maxLength</code> over 200, <code>format: textarea</code> or <code>x-truss-control: "textarea"</code> give a textarea; <code>x-truss-control: "password"</code> hides the text</td></tr>
		<tr><td><code>string</code> with <code>format: date</code> / <code>date-time</code></td><td>date picker / date and time picker (the value is the picker's local <code>YYYY-MM-DDTHH:MM</code>)</td></tr>
		<tr><td><code>number</code>, <code>integer</code></td><td>number input with <code>minimum</code>, <code>maximum</code>; step is <code>multipleOf</code>, or 1 for an integer; a <code>number</code> without <code>multipleOf</code> keeps its decimals</td></tr>
		<tr><td><code>boolean</code></td><td>switch (<code>x-truss-control: "checkbox"</code> for a checkbox); left out while off unless it is required, has a default, or the original had it</td></tr>
		<tr><td><code>enum</code>, <code>const</code>, <code>oneOf</code> of <code>const</code>s</td><td>select (the <code>title</code> of a <code>oneOf</code> branch is the option label)</td></tr>
		<tr><td><code>array</code> of <code>enum</code></td><td>multiselect</td></tr>
		<tr><td><code>array</code> of <code>string</code></td><td>tag input; a comma or Enter ends a value. <code>x-truss-separators: ["Enter"]</code> on the property, or the <code>listSeparators</code> prop for every list, chooses the keys and characters that do (see <a href="/docs/schema-fieldset/">SchemaFieldset</a>)</td></tr>
		<tr><td><code>array</code> of <code>object</code> with <code>properties</code></td><td>rows, one sub-field per property (<code>minItems</code> and <code>maxItems</code> bound the rows); a property that is not a simple value is a JSON sub-field</td></tr>
		<tr><td><code>object</code> with <code>properties</code></td><td>its fields under a section heading, named by dotted path (<code>config.url</code>); simple fields come before nested objects at each level</td></tr>
		<tr><td><code>anyOf</code> / <code>oneOf</code> of <code>[X, null]</code>, <code>type: [X, "null"]</code></td><td>an optional X</td></tr>
		<tr><td>local <code>$ref</code> (<code>#/$defs/x</code>, <code>#/definitions/x</code>)</td><td>followed</td></tr>
		<tr><td>other <code>anyOf</code> / <code>oneOf</code> / <code>allOf</code>, an unresolved <code>$ref</code>, objects without <code>properties</code> (maps), arrays of anything else, a missing or unknown <code>type</code></td><td>JSON field (raw JSON text). With <code>{"options={{ alternatives: 'first' }}"}</code> an <code>anyOf</code> / <code>oneOf</code> gets the controls of the alternative that fits the value, else of the first</td></tr>
	</tbody>
</table>
<p>
	The validator covers <code>type</code>, <code>enum</code>, <code>const</code>, <code>required</code>, <code>properties</code>, <code>additionalProperties</code>, <code>items</code>, <code>minItems</code>,
	<code>maxItems</code>, <code>uniqueItems</code>, the string and number constraints above, <code>format</code> (date, date-time, email, uri), <code>anyOf</code>, <code>oneOf</code>, <code>allOf</code> and local <code>$ref</code>;
	other keywords are ignored. It is small on purpose: for the full specification validate again on the server and return <code>fieldErrors</code> by path.
</p>

<h2>Without a dialog</h2>
<p><a href="/docs/schema-fieldset/">SchemaFieldset</a> renders the same fields inline, for settings inside a page or next to other fields of your own form.</p>

<h2>Build the fields yourself</h2>
<p>
	<code>schemaToFields</code> and <code>validateSchema</code> are pure and exported, so you can feed the fields to your own <code>FormDialog</code> or <code>dialogs.form()</code>.
	<code>toValue(flat, original)</code> turns the flat values back into the nested object, and <code>toFlat(value)</code> does the reverse.
	Every row of a rows field remembers the row it was made from, which is how it keeps keys that have no field, such as an <code>id</code>. A copy of a row (<code>{"{ ...row }"}</code>, or rows you wrote yourself)
	is matched with <code>original</code> by its content, then by its place; a row that cannot be told apart, because others were removed, is written without those keys.
</p>
<pre><code>{fieldsApi}</code></pre>

<h2>JSON fields and the code editor</h2>
<p>
	What no control can show is a <code>type: 'json'</code> field. The text is parsed as you type: an invalid document shows <code>Invalid JSON: …</code> under the field and blocks the submit;
	an empty one is unset (an error when required). By default (and always when <code>device.compactEditing</code> is true: a phone, or a touch screen on a tablet) it is a monospace textarea.
	The UI package does not depend on the code package, so a code editor is injected with the <code>jsonEditor</code> snippet of <code>SchemaForm</code> and <code>FormDialog</code>; on a desktop it replaces the textarea.
	Wire <code>text</code> and <code>onchange</code> to the editor; the snippet also gets the field's <code>schema</code> (when it has one), <code>error</code>, <code>disabled</code> and <code>attrs</code>.
</p>
<pre><code>{editor}</code></pre>

<style>
	.map { width: 100%; border-collapse: collapse; margin: 8px 0 16px; font-size: 0.875rem; }
	.map th, .map td { text-align: left; vertical-align: top; padding: 6px 10px; border-bottom: 1px solid var(--tr-outline-variant); }
</style>
