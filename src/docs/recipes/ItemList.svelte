<script lang="ts">
	import { ItemList, Badge, Tag, Button } from '@ruckc/truss-ui';

	let reviews = $state([
		{ id: 'r1', title: 'Add retry to the uploader', repo: 'web', status: 'passed', route: 'main <- feature/retry', href: '/docs/badge/' },
		{ id: 'r2', title: 'Fix flaky dialog test', repo: 'truss', status: 'failed', route: 'main <- fix/dialog', href: '/docs/tag/' }
	]);

	const code = `<ItemList items={reviews} getKey={(r) => r.id} href={(r) => r.href} bordered dense label="Open reviews" empty="Nothing open.">
  {#snippet item(r)}<strong>{r.title}</strong> <Tag size="sm">{r.repo}</Tag> <Badge intent="success">passed</Badge>{/snippet}
  {#snippet meta(r)}{r.route}{/snippet}
  {#snippet actions(r)}<Button size="sm" aria-label={'Dismiss ' + r.title} onclick={() => dismiss(r)}>Dismiss</Button>{/snippet}
</ItemList>`;
</script>

<h2>Recipe: link rows with badges and actions</h2>
<p>
	Each row's main area is one link that covers the whole row (stretched-link), so <code>item</code> may hold badges and tags but no buttons. <code>actions</code> render beside the
	link, never inside it: a row with a link and buttons has no nested interactive elements, and Tab visits the link, then each action. Name the actions after their row.
	Without <code>href</code>, <code>onselect</code> makes the area a button; with neither the rows are static. Meta wraps under the content on narrow widths.
</p>
<div class="demo">
	<ItemList items={reviews} href={(r) => r.href} bordered label="Open reviews" empty="Nothing open.">
		{#snippet item(r)}<strong>{r.title}</strong> <Tag size="sm">{r.repo}</Tag> <Badge intent={r.status === 'passed' ? 'success' : 'danger'}>{r.status}</Badge>{/snippet}
		{#snippet meta(r)}{r.route}{/snippet}
		{#snippet actions(r)}<Button size="sm" variant="minimal" aria-label={`Dismiss ${r.title}`} onclick={() => (reviews = reviews.filter((x) => x.id !== r.id))}>Dismiss</Button>{/snippet}
	</ItemList>
</div>
<pre><code>{code}</code></pre>

<h2>Long lists</h2>
<p>
	Thousands of rows render fine, but keep each row's own components cheap: a snippet that renders a component with an async derived
	(<code>let x = $derived(await …)</code>) registers async work with Svelte's scheduler once per row, even when the value is already
	passed in and the <code>await</code> is never reached. Across thousands of rows that cost seconds. Load the data once above the list
	and pass plain values into the rows. Past a few hundred rows, page the list or let the user filter it.
</p>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
