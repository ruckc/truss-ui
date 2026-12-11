<script lang="ts">
	import { Tag, Badge } from '@ruckc/truss-ui';
	import Playground from '../../../../docs/Playground.svelte';
	import { slug } from '../../../../docs/slug';

	/** Hand-written recipes shown after the playground: src/docs/recipes/<Component>.svelte */
	const recipes = import.meta.glob('../../../../docs/recipes/*.svelte', { eager: true }) as Record<string, { default: any }>;

	let { data } = $props();
	const c = $derived(data.c);
	const importLine = $derived(`import { ${c.name === 'Map' ? 'Map as OLMap' : c.name === 'Math' ? 'Math as TeX' : c.name} } from '${c.package}';`);
	const Recipe = $derived(recipes[`../../../../docs/recipes/${c.name}.svelte`]?.default);
	const needsCss = $derived(c.package === '@ruckc/truss-chart');
</script>

<svelte:head><title>{c.name} · Truss UI</title><meta name="description" content={c.summary} /></svelte:head>

<p class="crumbs"><a href="/docs/">Components</a> / {c.category}</p>
<h1>{c.name}</h1>
<p class="doc-lede">{c.summary}</p>
<p class="chips"><Tag intent="primary" size="sm">{c.package}</Tag> <Tag size="sm">{c.category}</Tag></p>

<h2>Import</h2>
<pre><code>{importLine}{needsCss ? `\nimport '${c.package}/charts.css'; // series palette` : ''}</code></pre>

<h2>Playground</h2>
{#key c.name}<Playground name={c.name} />{/key}

{#if Recipe}<Recipe />{/if}

<h2>API</h2>
{#if c.notes}<p>{c.notes}</p>{/if}
{#if c.extends.length}<p>Also accepts every attribute of <code>{c.extends.join('</code>, <code>')}</code>, applied to the underlying element.</p>{/if}
{#if c.props.length}
	<table class="api">
		<thead><tr><th>Prop</th><th>Type</th><th>Default</th><th>Description</th></tr></thead>
		<tbody>
			{#each c.props as p (p.name)}
				<tr>
					<td>
						<code>{p.name}</code>
						{#if p.required}<Badge intent="danger" dot={false}>required</Badge>{/if}
						{#if p.bindable}<Badge intent="primary" dot={false}>bindable</Badge>{/if}
						{#if p.snippet}<Badge intent="neutral" dot={false}>snippet</Badge>{/if}
						{#if p.callback}<Badge intent="neutral" dot={false}>event</Badge>{/if}
					</td>
					<td><code>{p.type}</code></td>
					<td>{#if p.default}<code>{p.default}</code>{:else}<span class="none">—</span>{/if}</td>
					<td>{p.doc}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{:else}
	<p>This component takes no props.</p>
{/if}

{#if c.labels}
	<h2>Labels</h2>
	<p>The built-in texts, for translation: pass a partial object as <code>labels</code>, or set them for the whole app under <code>{c.labels.component}</code> with <code>configureLabels</code> and <code>setLabels</code> (see <a href="/docs/localisation/">Localisation</a>).</p>
	<table class="api">
		<thead><tr><th>Key</th><th>Type</th><th>English default</th><th>Used for</th></tr></thead>
		<tbody>
			{#each c.labels.keys as k (k.key)}
				<tr><td><code>{k.key}</code></td><td><code>{k.type}</code></td><td>{#if k.default}<code>{k.default}</code>{/if}</td><td>{#if 'deprecated' in k && k.deprecated}<span class="dep"><Badge intent="warning" dot={false}>Deprecated</Badge></span>{/if}{k.doc}</td></tr>
			{/each}
		</tbody>
	</table>
{/if}

<nav class="pn" aria-label="More {c.category} components">
	{#if data.prev}<a href="/docs/{slug(data.prev.name)}/">← {data.prev.name}</a>{:else}<span></span>{/if}
	{#if data.next}<a href="/docs/{slug(data.next.name)}/">{data.next.name} →</a>{/if}
</nav>

<style>
	.crumbs { margin: 0 0 4px; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.crumbs a { text-decoration: none; }
	.chips { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
	.none { color: var(--tr-on-surface-variant); }
	.pn { display: flex; justify-content: space-between; margin-top: 40px; padding-top: 16px; border-top: 1px solid var(--tr-outline-variant); }
	.pn a { text-decoration: none; font-weight: 600; }
	tbody td :global(.tr-badge) { margin-left: 4px; }
	.dep { margin-inline-end: 6px; }
	.dep :global(.tr-badge) { margin-left: 0; }
</style>
