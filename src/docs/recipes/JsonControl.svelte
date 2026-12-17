<script lang="ts">
	import { JsonControl } from '@ruckc/truss-ui';

	let headers = $state<unknown>({ 'x-team': 'data' });
	let parseError = $state<string>();
	const code = `<JsonControl label="Headers" bind:value={headers} onparseerror={(message) => (parseError = message)} />
<Button disabled={!!parseError}>Save</Button>`;
	const editor = `{#snippet json(ctx: JsonEditorContext)}
  <CodeEditor language="json" label={ctx.label} value={ctx.text} schema={ctx.field.schema} readonly={ctx.disabled} onchange={ctx.onchange} />
{/snippet}

<JsonControl label="Headers" bind:value={headers} schema={headersSchema} editor={json} />`;
</script>

<h2>Recipe: a JSON value in a form</h2>
<p>
	<code>value</code> is the parsed JSON, not the text. While the text does not parse an error shows, <code>value</code> keeps its last valid state and <code>onparseerror</code> reports the message
	(<code>undefined</code> once it parses again), so block saving on that. Empty text is <code>undefined</code>.
</p>
<div class="demo">
	<JsonControl label="Headers" bind:value={headers} onparseerror={(message) => (parseError = message)} />
	<p><code>{parseError ? 'cannot be saved' : JSON.stringify(headers)}</code></p>
</div>
<pre><code>{code}</code></pre>

<h2>With a code editor</h2>
<p>
	The <code>editor</code> snippet replaces the textarea, except on a phone. It is the same snippet that <code>FormDialog</code>, <code>SchemaForm</code> and <code>SchemaFieldset</code> take as <code>jsonEditor</code>.
</p>
<pre><code>{editor}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.demo p { margin: 8px 0 0; }
</style>
