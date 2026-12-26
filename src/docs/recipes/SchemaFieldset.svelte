<script lang="ts">
	import { Button, SchemaFieldset } from '@ruckc/truss-ui';

	const connector = {
		type: 'object',
		required: ['name', 'mode'],
		properties: {
			name: { type: 'string', title: 'Name', minLength: 3 },
			mode: { title: 'Mode', oneOf: [{ const: 'pull', title: 'Pull from the source' }, { const: 'push', title: 'Push to the target' }] },
			scopes: { type: 'array', title: 'Scopes', items: { oneOf: [{ const: 'r', title: 'Read' }, { const: 'w', title: 'Write' }] } },
			config: {
				type: 'object', title: 'Connection',
				properties: { url: { type: 'string', format: 'uri', title: 'URL' }, headers: { type: 'object', title: 'Headers', additionalProperties: { type: 'string' } } }
			}
		}
	};
	let settings = $state<Record<string, any>>({ name: 'Orders', config: { url: 'https://db.example' } });
	let errors = $state<Record<string, string>>();
	let saved = $state('');
	let fields = $state<{ validate(): boolean }>();
	function save() {
		saved = '';
		if (!fields!.validate()) return;
		// what a server might answer
		if (settings.config?.url === 'https://db.example') { errors = { 'config.url': 'Host is unreachable' }; return; }
		errors = undefined;
		saved = JSON.stringify(settings);
	}
	const code = `<script lang="ts">
  import { Button, SchemaFieldset } from '@ruckc/truss-ui';

  let settings = $state({ name: 'Orders', config: { url: 'https://db.example' } });
  let errors = $state();                        // { 'config.url': 'Host is unreachable' }
  let fields;

  async function save() {
    if (!fields.validate()) return;             // shows every error, focuses the first
    const res = await api.save(settings);       // the nested object, with the schema's defaults
    errors = res.fieldErrors;                   // by dotted path; each clears when its field is edited
  }
<\/script>

<SchemaFieldset bind:this={fields} schema={connector} bind:value={settings} {errors} />
<Button onclick={save}>Save</Button>`;
	const live = `<!-- a preview that follows every edit, and a note while something is missing -->
<SchemaFieldset bind:this={fields} {schema} bind:value bind:valid onchange={(v) => preview(v)} />
{#if !valid}<p>Not complete yet</p>{/if}
<Button onclick={() => fields.validate() && save(value)}>Save</Button>

<!-- one form for many records: start over for each -->
{#key connector.id}<SchemaFieldset schema={connector.schema} bind:value={connector.settings} />{/key}`;
	const person = {
		type: 'object',
		properties: {
			places: { type: 'array', title: 'Places lived', items: { type: 'string' } },
			tags: { type: 'array', title: 'Tags', items: { type: 'string' }, 'x-truss-separators': [',', 'Enter'] }
		}
	};
	let personValue = $state<Record<string, any>>({ places: ['Augusta, Georgia 1806-1821'] });
	const listCode = `<script lang="ts">
  const person = {
    type: 'object',
    properties: {
      places: { type: 'array', title: 'Places lived', items: { type: 'string' } },
      // this list keeps the comma: its own separators win over the prop
      tags: { type: 'array', title: 'Tags', items: { type: 'string' }, 'x-truss-separators': [',', 'Enter'] }
    }
  };
<\/script>

<!-- "Augusta, Georgia 1806-1821" stays one value, typed or pasted -->
<SchemaFieldset schema={person} bind:value listSeparators={['Enter']} />`;
</script>

<h2>Recipe: settings described by a schema, inside your own page</h2>
<p>
	<code>SchemaForm</code> is a dialog. <code>SchemaFieldset</code> renders the same fields in place: no dialog, no <code>&lt;form&gt;</code>, no buttons, so it can sit next to other fields.
	<code>value</code> is the nested object and is written on every edit; mounting the component never changes it.
</p>
<div class="demo">
	<SchemaFieldset bind:this={fields} schema={connector} bind:value={settings} {errors} />
	<div class="act"><Button onclick={save}>Save</Button>{#if saved}<code role="status">{saved}</code>{/if}</div>
</div>
<pre><code>{code}</code></pre>
<p>
	A field shows what is wrong with it once the focus has left it, so nothing is red before the user has been there; <code>validate()</code> shows everything. Messages in <code>errors</code> show at once.
	They are keyed by dotted path (<code>config.url</code>, <code>steps.0.op</code>), and one that belongs to no field is listed below the fields.
</p>
<p>
	Save through <code>validate()</code>, not with a button that is disabled while <code>valid</code> is false. <code>valid</code> is about the value you have bound, and the fields can show more than that:
	a switch that is off, or a field's <code>default</code>, is not in your value before the first edit. <code>validate()</code> writes it there, and tells the user what is missing.
	A field that is disabled (<code>readOnly</code>, or all of them with <code>disabled</code>) does not count while its value is what you gave it: the user could not correct it. Check such values on the server.
</p>
<pre><code>{live}</code></pre>

<h2>Alternatives</h2>
<p>
	The mapping from schema to field is the one of <a href="/docs/schema-form/">SchemaForm</a>, with one difference. A property with several possible shapes (<code>anyOf</code> or <code>oneOf</code>) is a JSON field
	there; here it gets the controls of the alternative its current value belongs to, or of the first one while it is empty. A value that is not complete yet belongs to the alternative whose
	<code>const</code> or <code>enum</code> properties it has (<code>{"{ kind: 's3' }"}</code>), and the user stays on that one while editing. A value that contradicts all of them is a JSON field, so nothing is lost, and stays one while it is corrected. The value is still checked against all of them.
	To let the user change the alternative, offer the choice yourself and set <code>value</code>, for example to <code>{"{ kind: 'pg' }"}</code>.
	<code>{"options={{ alternatives: 'json' }}"}</code> turns that off, and <code>{"options={{ alternatives: 'first' }}"}</code> turns it on for <code>SchemaForm</code> and <code>schemaToFields</code>.
</p>

<h2>Recipe: list values that contain commas</h2>
<p>
	A list of strings (<code>type: 'array', items: &#123; type: 'string' &#125;</code>) is a <a href="/docs/tag-input/">TagInput</a>, where a comma or Enter ends a value. For values that contain
	commas, such as places, set <code>{"listSeparators={['Enter']}"}</code>: in every list field, nested ones too, only Enter ends a value, and a pasted text is split into lines only.
	A property can choose its own with <code>x-truss-separators</code> (a non-empty list) in the schema, which wins over the prop. <code>SchemaForm</code> takes the same prop; both also read
	<code>options.listSeparators</code> when it is not set, and <code>schemaToFields</code> takes that option. Enter ends a value in every list, whatever its separators, so it does not submit a form.
</p>
<div class="demo"><SchemaFieldset schema={person} bind:value={personValue} listSeparators={['Enter']} testid="person" /></div>
<pre><code>{listCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.act { display: flex; align-items: center; gap: 12px; margin-top: 16px; }
	.act code { overflow-wrap: anywhere; }
</style>
