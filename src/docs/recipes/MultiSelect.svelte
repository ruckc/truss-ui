<script lang="ts">
	import { MultiSelect } from '@ruckc/truss-ui';

	let value = $state<string[]>([]);
	const options = ['Oak Park', 'Oak Hill', 'Oakland', 'Oakdale', 'Pine View', 'Elm Grove'].map((n) => ({ value: n, label: n }));
	let tall = $state<string[]>([]);
	const many = Array.from({ length: 120 }, (_, i) => ({ value: `n${i}`, label: i < 14 ? `Riverwood ${i + 1}` : `Neighborhood ${i + 1}` }));
	const countCode = `<MultiSelect label="Neighborhoods" bind:value={tall} options={many} listMaxHeight="40dvh" />
<MultiSelect loadOptions={async (q) => ({ options: await search(q, 50), total: await count(q) })} />   // "Showing 50 of 1,240"
<MultiSelect options={many} showCount={false} />`;
	const code = `<MultiSelect label="Neighborhoods" keepQuery bind:value {options} />`;
</script>

<h2>Recipe: pick several matches from one search</h2>
<p>
	By default a pick clears the typed text, so the next match means typing the search again. With <code>keepQuery</code> the text, the filtered results and the open list
	(with the active option where it was) stay put after each pick or removal, by click or Enter. Escape and leaving the field still clear the text, and clearing it by hand shows the full list again.
	Type "oak" below and pick several.
</p>
<div class="demo"><MultiSelect label="Neighborhoods" keepQuery bind:value {options} /></div>
<pre><code>{code}</code></pre>

<h2>Recipe: a match count and a taller list</h2>
<p>
	The list shows a compact count under the rows so a scrolling list never looks capped: "14 matches" (or "1 match") while a query is active, and "120 options" without one, but only while
	the list overflows (a short list needs no count). A polite live region announces the same text once typing pauses. <code>loadOptions</code> may return <code>{'{ options, total }'}</code>;
	when the total is above the loaded rows the line reads "Showing 50 of 1,240". The words come from <code>labels.list</code> (<code>matches(n)</code>, <code>matchesOf(shown, total)</code>, <code>options(n)</code>),
	and <code>showCount={'{false}'}</code> turns the line and the announcement off. The list is at most <code>listMaxHeight</code> tall (a px number or any CSS length; default <code>min(360px, 50dvh)</code>, so a
	short viewport keeps it inside the screen), and a soft fade at the top and bottom edge shows that it scrolls further. Virtualization (<code>virtualizeAbove</code>) works with any height.
	Type "riverwood" below.
</p>
<div class="demo"><MultiSelect label="Neighborhoods" bind:value={tall} options={many} listMaxHeight="40dvh" /></div>
<pre><code>{countCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
