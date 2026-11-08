<script lang="ts">
	import { Checkbox } from '@ruckc/truss-ui';

	let on = $state(false);
	let log = $state('');
	let fnOn = $state(true);

	const valueCode = `<Checkbox bind:checked={on} oncheckedchange={(checked) => save(checked)}>Accept</Checkbox>`;
	const nativeCode = `<!-- onchange stays the native change event -->
<Checkbox bind:checked={on} onchange={(e) => save(e.currentTarget.checked)}>Accept</Checkbox>`;
	const fnBinding = `<script lang="ts">
  let form = $state({ accepted: true });
  const setAccepted = (checked: boolean) => (form = { ...form, accepted: checked });
<\/script>

<!-- Svelte function bindings: a getter and a setter -->
<Checkbox bind:checked={() => form.accepted, setAccepted}>Accept</Checkbox>`;
</script>

<h2>Recipe: reacting to a toggle</h2>
<p>
	<code>oncheckedchange</code> receives the new state (<code>boolean</code>) when the user toggles the checkbox. It does not fire when
	<code>checked</code> is changed from code. <code>onchange</code> is unchanged: it is still the native change event, for callers that
	need the event itself, and both can be used together.
</p>
<div class="demo">
	<Checkbox bind:checked={on} oncheckedchange={(c) => (log = String(c))}>Accept</Checkbox>
	<p>Last change: <code>{log || 'none'}</code></p>
</div>
<pre><code>{valueCode}</code></pre>
<pre><code>{nativeCode}</code></pre>

<h2>Recipe: function bindings for immutable state</h2>
<p>Bind with a getter and a setter when state is updated immutably; the setter is the place to copy or validate.</p>
<div class="demo">
	<Checkbox bind:checked={() => fnOn, (c) => (fnOn = c)}>Accept</Checkbox>
	<p>Value: <code>{fnOn}</code></p>
</div>
<pre><code>{fnBinding}</code></pre>

<h2>Recipe: label and description</h2>
<p>
	<code>label</code> and <code>description</code> give the control a bold-ish label with a muted line underneath, laid out like the per-option descriptions in
	<a href="/docs/radio-group/">RadioGroup</a>. The description is linked with <code>aria-describedby</code>; <code>children</code> still works and renders after the label.
</p>
<div class="demo">
	<Checkbox label="Accept" description="Sent to the address on your account." />
</div>
<pre><code>{`<Checkbox label="Accept" description="Sent to the address on your account." />`}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
