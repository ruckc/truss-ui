<script lang="ts">
	import { TreeSelect } from '@ruckc/truss-ui';

	const places = [
		{ id: 'eu', label: 'Europe', children: [{ id: 'fr', label: 'France', children: [{ id: 'paris', label: 'Paris' }, { id: 'lyon', label: 'Lyon' }] }, { id: 'de', label: 'Germany', children: [{ id: 'berlin', label: 'Berlin' }] }] },
		{ id: 'as', label: 'Asia', children: [{ id: 'jp', label: 'Japan', children: [{ id: 'tokyo', label: 'Tokyo' }] }] },
		{ id: 'aq', label: 'Antarctica' }
	];
	let one = $state<string | string[] | null>('paris');
	let leaf = $state<string | string[] | null | undefined>(undefined);
	let many = $state<string | string[] | null>(['paris', 'tokyo']);

	const basic = `<TreeSelect label="Place" nodes={places} bind:value={place} />
<!-- value is the node id; the trigger shows the path: "Europe / France / Paris" -->`;
	const cascader = `<TreeSelect label="City" nodes={places} leafOnly bind:value={city} />
<!-- a click on a branch only opens or closes it; only nodes without children can be chosen -->`;
	const multi = `<TreeSelect label="Places" nodes={places} multiple bind:value={cities} />
<!-- value is an array of leaf ids; checking a branch checks the leaves below it -->`;
	const remote = `<TreeSelect label="Place" nodes={places} {...f.place.as('select')} issues={f.place.issues()} />
<TreeSelect label="Places" nodes={places} {...f.places.as('select multiple')} issues={f.places.issues()} />
<!-- hidden inputs post the ids (one per id with multiple) -->`;
	const lazy = `<TreeSelect label="Folder" nodes={roots} loadChildren={(n) => api.children(n.id)} bind:value={folder} />`;
</script>

<h2>Recipe: pick from a hierarchy</h2>
<p>
	<code>TreeSelect</code> is a dropdown built from <code>Tree</code> and <code>Popover</code>. The trigger is a combobox (<code>aria-haspopup="tree"</code>); opening it moves focus
	into the tree, with the branches above the chosen node already open. Arrow keys move and expand, Enter or a click chooses and closes, Escape closes and returns focus.
</p>
<div class="demo">
	<TreeSelect label="Place" nodes={places} bind:value={one} />
	<p>Value: <code>{JSON.stringify(one)}</code></p>
</div>
<pre><code>{basic}</code></pre>

<h2>Recipe: leaves only (a cascader)</h2>
<div class="demo">
	<TreeSelect label="City" nodes={places} leafOnly bind:value={leaf} />
	<p>Value: <code>{JSON.stringify(leaf) ?? 'none'}</code></p>
</div>
<pre><code>{cascader}</code></pre>

<h2>Recipe: several choices</h2>
<div class="demo">
	<TreeSelect label="Places" nodes={places} multiple bind:value={many} />
	<p>Value: <code>{JSON.stringify(many)}</code></p>
</div>
<pre><code>{multi}</code></pre>

<h2>Recipe: lazy children and a remote form()</h2>
<p>
	<code>loadChildren</code> works as in <code>Tree</code>; a node loaded that way is shown by its own label once chosen. The <code>.as()</code> spreads of a remote
	<code>form()</code> and <code>issues</code> are supported.
</p>
<pre><code>{lazy}</code></pre>
<pre><code>{remote}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
