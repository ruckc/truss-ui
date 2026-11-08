<script lang="ts">
	import { Switch } from '@ruckc/truss-ui';

	let on = $state(false);
	let log = $state('');
	let fnOn = $state(true);

	const onchangeCode = `<Switch bind:checked={on} onchange={(checked) => save(checked)}>Notifications</Switch>`;
	const fnBinding = `<script lang="ts">
  let prefs = $state({ notify: true });
  const setNotify = (checked: boolean) => (prefs = { ...prefs, notify: checked });
<\/script>

<!-- Svelte function bindings: a getter and a setter -->
<Switch bind:checked={() => prefs.notify, setNotify}>Notifications</Switch>`;
</script>

<h2>Recipe: reacting to a toggle</h2>
<p>
	<code>onchange</code> receives the new state (<code>boolean</code>) when the user toggles the switch, by click or keyboard. It does not
	fire when <code>checked</code> is changed from code.
</p>
<div class="demo">
	<Switch bind:checked={on} onchange={(c) => (log = String(c))}>Notifications</Switch>
	<p>Last change: <code>{log || 'none'}</code></p>
</div>
<pre><code>{onchangeCode}</code></pre>

<h2>Recipe: function bindings for immutable state</h2>
<p>Bind with a getter and a setter when state is updated immutably; the setter is the place to copy or validate.</p>
<div class="demo">
	<Switch bind:checked={() => fnOn, (c) => (fnOn = c)}>Notifications</Switch>
	<p>Value: <code>{fnOn}</code></p>
</div>
<pre><code>{fnBinding}</code></pre>

<h2>Recipe: label and description</h2>
<p>
	<code>label</code> and <code>description</code> give the control a bold-ish label with a muted line underneath, laid out like the per-option descriptions in
	<a href="/docs/radio-group/">RadioGroup</a>. The description is linked with <code>aria-describedby</code>; <code>children</code> still works and renders after the label.
</p>
<div class="demo">
	<Switch label="Notifications" description="Sent to the address on your account." />
</div>
<pre><code>{`<Switch label="Notifications" description="Sent to the address on your account." />`}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
