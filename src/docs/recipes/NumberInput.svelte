<script lang="ts">
	import { NumberInput, Slider } from '@ruckc/truss-ui';

	let qty = $state<number | null>(3);
	let log = $state('');
	let required = $state<number | null>(2);

	const onchangeCode = `<NumberInput label="Quantity" bind:value={qty} onchange={(v) => save(v)} />`;
	const fnBinding = `<script lang="ts">
  let state = $state({ qty: 3 });
  const update = (v: number | null) => (state = { ...state, qty: v ?? 0 });
<\/script>

<!-- Svelte function bindings: a getter and a setter -->
<NumberInput label="Quantity" bind:value={() => state.qty, (v) => update(v)} />`;
	let limit = $state<number | null>(null);
	let speed = $state<number | null>(40);
	const nullableCode = `<NumberInput label="Max iterations" nullable defaultValue={100} bind:value={limit} />
<Slider label="Speed" nullable numberInput offLabel="Auto" bind:value={speed} />
<!-- null means off; the built-in switch is named "Enable Max iterations" -->`;
	let ratio = $state<number | null>(2.5);
	const stepCode = `<NumberInput label="Price" step={0.01} bind:value={price} />   <!-- two decimals -->
<NumberInput label="Ratio" step="any" bind:value={ratio} />   <!-- as typed -->`;
	const required_ = `<NumberInput label="Seats" min={1} allowEmpty={false} bind:value={seats} />
<!-- clearing the field commits 1 (min ?? 0), never null -->`;
</script>

<h2>Recipe: reacting to committed changes</h2>
<p>
	<code>onchange</code> receives the new value (<code>number | null</code>) each time a change is committed: on blur, on Enter, with the arrow keys and
	with the step buttons. It does not fire on every keystroke, and not when the committed value equals the current one.
	A value that is outside <code>min</code> / <code>max</code>, or between steps, stays as it is until the user changes it: moving through the field does not
	rewrite it, so show an <code>error</code> if it has to be corrected.
</p>
<div class="demo">
	<NumberInput label="Quantity" bind:value={qty} onchange={(v) => (log = String(v))} />
	<p>Last change: <code>{log || 'none'}</code></p>
</div>
<pre><code>{onchangeCode}</code></pre>

<h2>Recipe: function bindings for immutable state</h2>
<p>
	When state is updated immutably, bind with a getter and a setter instead of <code>bind:value={'{x}'}</code>. The setter is the place to
	copy, validate or clamp.
</p>
<pre><code>{fnBinding}</code></pre>

<h2>Recipe: decimals</h2>
<p>
	A committed number is rounded to the decimals of <code>step</code>. The default is 1, so typing 2.5 gives 3. Set <code>step</code> to the precision you
	want, or to <code>"any"</code> to keep what was typed (within <code>min</code> and <code>max</code>); the arrow keys and buttons then step by 1. A
	<code>number</code> field of <code>FormDialog</code> takes the same <code>step</code>, and one made from a JSON Schema uses <code>"any"</code> unless
	the schema has a <code>multipleOf</code>.
</p>
<div class="demo">
	<NumberInput label="Ratio" step="any" bind:value={ratio} />
	<p>Value: <code>{ratio}</code></p>
</div>
<pre><code>{stepCode}</code></pre>

<h2>Recipe: clearing the field</h2>
<p>
	Clearing the input commits <code>null</code>, so a consumer that needs a number must handle it (<code>value ?? 0</code>). Set
	<code>allowEmpty={'{false}'}</code> to commit <code>min ?? 0</code> instead and never see <code>null</code> from user input.
</p>
<div class="demo">
	<NumberInput label="Seats" min={1} allowEmpty={false} bind:value={required} />
	<p>Value: <code>{required}</code></p>
</div>
<pre><code>{required_}</code></pre>

<h2>Recipe: an optional number</h2>
<p>
	Some settings are a number or "off". With <code>nullable</code>, <code>NumberInput</code> and <code>Slider</code> add a switch named
	"Enable <em>label</em>" to the same labelled control. While the value is <code>null</code> the field is inert and shows <code>offLabel</code> (default
	"Off"). Switching on restores the last number the control had, else <code>defaultValue</code>, else <code>min</code> (or 0). A range slider ignores
	<code>nullable</code>. An enabled <code>NumberInput</code> that is cleared keeps its number: turn the switch off to get <code>null</code>.
</p>
<div class="demo">
	<NumberInput label="Max iterations" nullable defaultValue={100} bind:value={limit} />
	<p>Value: <code>{limit}</code></p>
	<Slider label="Speed" nullable numberInput offLabel="Auto" bind:value={speed} />
	<p>Value: <code>{speed}</code></p>
</div>
<pre><code>{nullableCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
