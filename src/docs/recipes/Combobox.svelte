<script lang="ts">
	import { Combobox } from '@ruckc/truss-ui';

	let value = $state<string>();
	let text = $state('');
	const options = [{ value: 'ls', label: 'ls' }, { value: 'cat', label: 'cat' }, { value: 'grep', label: 'grep' }];
	let model = $state<string>();
	const models = [{ value: 'small', label: 'Small', description: 'Fast, cheap, good for drafts' }, { value: 'large', label: 'Large', description: 'Slower, better reasoning' }];
	let repo = $state<string>();
	const repos = [
		{ group: 'enzarb', options: [{ value: 'enzarb/web', label: 'web' }, { value: 'enzarb/api', label: 'api' }] },
		{ group: 'ruckc', options: [{ value: 'ruckc/truss', label: 'truss' }, { value: 'ruckc/site', label: 'site' }] }
	];
	const groupCode = `<Combobox label="Repository" bind:value options={[
  { group: 'enzarb', options: [{ value: 'enzarb/web', label: 'web' }, { value: 'enzarb/api', label: 'api' }] },
  { group: 'ruckc', options: [{ value: 'ruckc/truss', label: 'truss' }] }   // { label, options } works too
]} />`;
	let tall = $state<string>();
	const many = Array.from({ length: 120 }, (_, i) => ({ value: `n${i}`, label: i < 14 ? `Riverwood ${i + 1}` : `Neighborhood ${i + 1}` }));
	const countCode = `<Combobox label="Neighborhood" bind:value={tall} options={many} listMaxHeight="40dvh" />
<Combobox loadOptions={async (q) => ({ options: await search(q, 50), total: await count(q) })} />   // "Showing 50 of 1,240"
<Combobox options={many} showCount={false} />`;
	const detailCode = `<Combobox allowCustom showDetail bind:value {options} unknownText="Not a listed model" />`;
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

<h2>Recipe: the selected option's detail and unknown values</h2>
<p>
	<code>showDetail</code> shows the selected option's <code>description</code> under the field. With <code>allowCustom</code> it also flags a value that is not among the options
	(<code>unknownText</code>, default "Not in the list"). Both lines are linked to the input with <code>aria-describedby</code>.
</p>
<div class="demo"><Combobox label="Model" allowCustom showDetail bind:value={model} options={models} /></div>
<pre><code>{detailCode}</code></pre>

<h2>Recipe: grouped options</h2>
<p>
	Pass groups, <code>{'{ group: \'Name\', options: [...] }'}</code> (or <code>label</code> for the name), among plain options. Each group renders as <code>role="group"</code> labelled by its heading;
	the heading is not an option, so <code>aria-activedescendant</code> and the arrow keys only ever visit options. Typing filters the options and hides a group with no match.
	The value, hidden input and <code>.as()</code> spread are the same as for a flat list, and <code>loadOptions</code> may return groups. A grouped list is not virtualized.
	MultiSelect takes the same shape.
</p>
<div class="demo"><Combobox label="Repository" bind:value={repo} options={repos} /></div>
<pre><code>{groupCode}</code></pre>

<h2>Recipe: a match count and a taller list</h2>
<p>
	The list shows a compact count under the rows so a scrolling list never looks capped: "14 matches" (or "1 match") while a query is active, and "120 options" without one, but only while
	the list overflows (a short list needs no count). A polite live region announces the same text once typing pauses. <code>loadOptions</code> may return <code>{'{ options, total }'}</code>;
	when the total is above the loaded rows the line reads "Showing 50 of 1,240". The words come from <code>labels.list</code> (<code>matches(n)</code>, <code>matchesOf(shown, total)</code>, <code>options(n)</code>),
	and <code>showCount={'{false}'}</code> turns the line and the announcement off. The list is at most <code>listMaxHeight</code> tall (a px number or any CSS length; default <code>min(360px, 50dvh)</code>, so a
	short viewport keeps it inside the screen), and a soft fade at the top and bottom edge shows that it scrolls further. Virtualization (<code>virtualizeAbove</code>) works with any height.
	MultiSelect takes the same props. Type "riverwood" below.
</p>
<div class="demo"><Combobox label="Neighborhood" bind:value={tall} options={many} listMaxHeight="40dvh" /></div>
<pre><code>{countCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
