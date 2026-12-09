<script lang="ts">
	import { Input, Card, Tag, EmptyState } from '@ruckc/truss-ui';
	import api from '../../../docs/api.json';
	import { slug } from '../../../docs/slug';

	let q = $state('');
	const match = (c: (typeof api)[number]) => !q.trim() || `${c.name} ${c.category} ${c.summary}`.toLowerCase().includes(q.trim().toLowerCase());
	const shown = $derived(api.filter(match));
	const groups = $derived([...new Set(shown.map((c) => c.category))].map((cat) => ({ cat, items: shown.filter((c) => c.category === cat) })));
</script>

<svelte:head><title>Components · Truss UI</title></svelte:head>

<h1>Components</h1>
<p class="doc-lede">{api.length} components across four packages. Every page has a live playground driven by the same option matrices the test suite sweeps, and an API reference generated from the source.</p>

<div class="search"><Input aria-label="Search components" placeholder="Search components…" icon="search" bind:value={q} /></div>

{#each groups as g (g.cat)}
	<h2>{g.cat} <small>{g.items.length}</small></h2>
	<div class="doc-cols">
		{#each g.items as c (c.name)}
			<Card href="/docs/{slug(c.name)}/" padding="sm">
				<div class="row"><strong>{c.name}</strong>{#if c.package !== '@ruckc/truss-ui'}<Tag size="sm" intent="primary">{c.package.replace('@ruckc/', '')}</Tag>{/if}</div>
				<p class="sum">{c.summary}</p>
			</Card>
		{/each}
	</div>
{:else}
	<EmptyState title="No matches" description="Try a different search." />
{/each}

<style>
	.search { max-width: 360px; margin: 16px 0 8px; }
	h2 small { font-size: var(--tr-text-sm); font-weight: 600; color: var(--tr-on-surface-variant); }
	.row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.sum { margin: 4px 0 0; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); line-height: 1.45; }
</style>
