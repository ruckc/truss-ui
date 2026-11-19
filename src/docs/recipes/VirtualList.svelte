<script lang="ts">
	import { VirtualList, Select, List } from '@ruckc/truss-ui';

	const rows = Array.from({ length: 10_000 }, (_, i) => ({ id: i, text: `Row ${i}`, note: i % 7 === 0 ? 'A longer note that makes this row taller than its neighbours.' : '' }));
	const options = Array.from({ length: 5000 }, (_, i) => ({ value: i, label: `Option ${i}` }));
	const items = Array.from({ length: 2000 }, (_, i) => `Item ${i}`);
	let value = $state<number | null | undefined>(undefined);
	let list: { scrollToIndex: (i: number, o?: { align?: 'start' | 'center' | 'end' | 'nearest'; focus?: boolean }) => Promise<void> } | undefined;

	const code = `<VirtualList items={rows} itemHeight={32} height={240} aria-label="Rows">
  {#snippet row(r)}<span>{r.text}</span>{/snippet}
</VirtualList>

<!-- rows of different heights are measured: leave itemHeight out -->
<VirtualList bind:this={list} items={rows} estimatedHeight={40} height={240} itemKey={(r) => r.id}>...</VirtualList>
list.scrollToIndex(5000, { align: 'center', focus: true });

<!-- List and the option lists switch to it by themselves -->
<List items={items} ordered>{#snippet row(t)}{t}{/snippet}</List>
<Select options={fiveThousandOptions} bind:value label="Option" />`;
</script>

<h2>Recipe: ten thousand rows</h2>
<p>
	<code>VirtualList</code> renders only the rows in and just outside the viewport (<code>overscan</code>), inside a spacer the height of the whole list, so the scrollbar is the real one.
	With <code>itemHeight</code> the math is exact; without it each rendered row is measured and a row's height replaces the <code>estimatedHeight</code>. The scroller is a
	<code>role="list"</code> (or <code>listbox</code>) and every row carries <code>aria-setsize</code> and <code>aria-posinset</code>, so a screen reader announces "item 4,200 of 10,000". It takes focus (<code>tabindex="0"</code>)
	so PageUp, PageDown, Home and End scroll it. A row that holds focus stays mounted even if it scrolls out of the window, and <code>pinned</code> keeps one more row (the active option of a combobox) in the DOM for
	<code>aria-activedescendant</code>.
</p>
<div class="demo">
	<VirtualList bind:this={list} items={rows} estimatedHeight={36} height={240} itemKey={(r) => r.id} aria-label="Ten thousand rows">
		{#snippet row(r)}<div class="r"><span>{r.text}</span>{#if r.note}<small>{r.note}</small>{/if}<button type="button">Open</button></div>{/snippet}
	</VirtualList>
	<p><button type="button" onclick={() => list?.scrollToIndex(5000, { align: 'center' })}>Scroll to row 5000</button></p>
</div>

<h2>Recipe: large lists in List and the option lists</h2>
<p>
	<code>List</code> takes <code>items</code> and a <code>row</code> snippet and windows itself past <code>virtualizeAbove</code> (100) items, keeping its markers, numbering and spacing.
	<code>Select</code>, <code>Combobox</code> and <code>MultiSelect</code> do the same with their options (the active option is always mounted, so keyboard navigation and
	<code>aria-activedescendant</code> still work); a short or filtered list renders every option as before. Set <code>virtualizeAbove</code> to <code>Infinity</code> to turn it off.
	A grouped <code>Select</code> keeps rendering every option.
</p>
<div class="demo">
	<Select {options} bind:value label="Five thousand options" />
	<List {items} ordered height={160}>{#snippet row(t)}{t}{/snippet}</List>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); display: grid; gap: 12px; }
	.r { display: flex; align-items: center; gap: 12px; padding: 6px 8px; border-bottom: 1px solid var(--tr-outline-variant); }
	.r small { flex: 1; color: var(--tr-on-surface-variant); }
	.r span { min-width: 5rem; }
</style>
