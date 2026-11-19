<script lang="ts">
	import { Pagination } from '@ruckc/truss-ui';

	let page = $state(5);
	let pageSize = $state(10);
	const items = Array.from({ length: 123 }, (_, i) => `Item ${i + 1}`);
	const shown = $derived(items.slice((page - 1) * pageSize, page * pageSize));

	const code = `<Pagination bind:page bind:pageSize total={items.length} pageSizes={[10, 25, 50]} label="Items pages" />

<!-- no total (a cursor API that only knows the page count) -->
<Pagination bind:page pageCount={12} />

<!-- previous / next and the range only: what DataTable uses -->
<Pagination compact bind:page total={items.length} />`;
</script>

<h2>Recipe: paging a list</h2>
<p>
	<code>page</code> is 1-based and bindable, as is <code>pageSize</code>. With <code>total</code> the page count and the <code>1–10 of 123</code> summary follow; without it give <code>pageCount</code>.
	The first and last pages and a window of <code>siblings</code> around the current one are shown; the rest collapse into an ellipsis. Changing the page size keeps the first visible item in view.
	The page buttons are named <em>Page N</em>, the current one carries <code>aria-current="page"</code>, and the landmark takes <code>label</code>: give each pager on a page its own.
	<code>DataTable</code> renders its built-in pager with <code>compact</code>.
</p>
<div class="demo">
	<p>Showing <code>{shown[0]}</code> to <code>{shown.at(-1)}</code></p>
	<Pagination bind:page bind:pageSize total={items.length} pageSizes={[10, 25, 50]} label="Items pages" />
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
