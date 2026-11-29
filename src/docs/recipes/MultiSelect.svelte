<script lang="ts">
	import { MultiSelect } from '@ruckc/truss-ui';

	let value = $state<string[]>([]);
	const options = ['Oak Park', 'Oak Hill', 'Oakland', 'Oakdale', 'Pine View', 'Elm Grove'].map((n) => ({ value: n, label: n }));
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

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
