<script lang="ts">
	import { Combobox } from '@ruckc/truss-ui';

	let value = $state<string>();
	let text = $state('');
	const options = [{ value: 'ls', label: 'ls' }, { value: 'cat', label: 'cat' }, { value: 'grep', label: 'grep' }];
	const code = `<Combobox allowCustom bind:value bind:text {options}
  oninput={(e) => validate(e.currentTarget.value)}
  onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addRule(text); } }} />`;
</script>

<h2>Recipe: typed text</h2>
<p>
	<code>bind:text</code> exposes what is in the input, <code>oninput</code> fires on each keystroke and <code>onkeydown</code> runs first; calling
	<code>preventDefault()</code> there skips the built-in key handling so the app can take Enter itself.
</p>
<div class="demo"><Combobox ariaLabel="Command" allowCustom bind:value bind:text {options} /><p>Typed: <code>{text}</code></p></div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
