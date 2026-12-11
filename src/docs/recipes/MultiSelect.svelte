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
	const naics = [
		{ value: '541511', label: '541511 Custom Computer Programming Services' },
		{ value: '541512', label: '541512 Computer Systems Design Services' },
		{ value: '541519', label: '541519 Other Computer Related Services, including computer disaster recovery services' },
		{ value: '611420', label: '611420 Computer Training' }
	];
	let codes = $state<string[]>([]);
	const sizing = `<MultiSelect label="NAICS" options={naics} bind:value={codes} popoverWidth="content" popoverMaxWidth={480} wrapLabels />`;
	// a paged source: 1,240 cities, 50 per page, with a cursor (a real one would call the server)
	const cities = Array.from({ length: 1240 }, (_, i) => ({ value: `c${i + 1}`, label: `City ${String(i + 1).padStart(4, '0')}` }));
	const wait = (ms: number, signal?: AbortSignal) => new Promise((r) => { const t = setTimeout(r, ms); signal?.addEventListener('abort', () => clearTimeout(t)); });
	async function loadCities(q: string, signal: AbortSignal, page: { cursor?: unknown; offset: number }) {
		await wait(300, signal);
		const all = cities.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
		const start = Number(page.cursor ?? 0);
		const end = start + 50;
		return { options: all.slice(start, end), total: all.length, nextCursor: end < all.length ? String(end) : undefined };
	}
	const resolveCities = async (values: string[]) => cities.filter((c) => values.includes(c.value));
	let pagedValues = $state<string[]>(['c1200', 'c7']);
	const pagedCode = `<MultiSelect label="City" bind:value={pagedValues}
  loadOptions={async (query, signal, { cursor }) => {
    const r = await fetch(\`/api/cities?q=\${query}&cursor=\${cursor ?? ''}&limit=50\`, { signal });
    return r.json();   // { options, total, nextCursor }
  }}
  resolveLabels={async (values) => (await fetch(\`/api/cities/labels?ids=\${values}\`)).json()} />`;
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

<h2>Recipe: paged / infinite loading</h2>
<p>
	For a source with thousands of choices, <code>loadOptions</code> receives a third argument, <code>{'{ cursor, offset }'}</code>, and returns
	<code>{'{ options, total?, nextCursor? }'}</code>. The first page is asked for with <code>{'{ offset: 0 }'}</code>; while the result has a <code>nextCursor</code>
	(or, without one, a <code>total</code> above what has loaded) the list asks for the next page with <code>{'{ cursor: nextCursor, offset: loaded }'}</code> as it scrolls
	within about two rows of the end, or when ArrowDown or End reaches the last loaded option. A loading row ends the list while a page loads (<code>labels.list.loadingMore</code>),
	and a page that fails leaves a retry row (<code>loadFailed</code>, <code>retry</code>) that the pointer, or ArrowDown and Enter, retries. Typing aborts the page in flight
	(through the <code>AbortSignal</code>) and starts again from the first page; a late answer for an old query is dropped. The count reads "Showing 50 of 1,240" from <code>total</code>,
	and a paged list is virtualized from its first page. A two-argument <code>(query, signal)</code> loader works as before. With <code>keepQuery</code> the loaded pages stay too, so several matches deep in the list can be picked in a row.
</p>
<p>
	A selected value that is in no loaded page would show as its raw value. <code>resolveLabels(values)</code> is called on mount, and whenever <code>value</code> gains values the component
	has not seen, with all of them in one batch; the answers are cached by value and chips show the labels. Scroll the list below, or press End.
</p>
<div class="demo"><MultiSelect label="City" bind:value={pagedValues} loadOptions={loadCities} resolveLabels={resolveCities} /></div>
<pre><code>{pagedCode}</code></pre>

<h2>Recipe: long option labels (popover width and wrapping)</h2>
<p>
	By default (<code>popoverWidth="min-trigger"</code>) the list is at least as wide as the field and a long option may widen it. <code>popoverWidth="trigger"</code> makes it exactly the field's width,
	<code>"content"</code> as wide as the longest option (at least the field and <code>popoverMinWidth</code>, at most <code>popoverMaxWidth</code> and the viewport), and a number a
	fixed width in px. With <code>loadOptions</code>, "content" counts every option loaded since the list opened, so the width only grows while you type. <code>wrapLabels</code> wraps long labels with the icon and tick level with the first line; <code>false</code> cuts them off with an ellipsis.
</p>
<div class="demo"><MultiSelect label="NAICS" options={naics} bind:value={codes} popoverWidth="content" popoverMaxWidth={480} wrapLabels /></div>
<pre><code>{sizing}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
