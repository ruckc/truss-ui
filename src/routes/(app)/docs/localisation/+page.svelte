<script lang="ts">
	import api from '../../../../docs/api.json';
	import { slug } from '../../../../docs/slug';
	// the French example is the dictionary the test suite mounts the components with, so it cannot drift from the real keys
	import french from '../../../../harness/french.ts?raw';

	type Entry = { name: string; package: string; labels?: { component: string; type: string; keys: { key: string; type: string; default?: string; doc: string }[] } };
	const translatable = (api as Entry[]).filter((c) => c.labels).sort((a, b) => a.name.localeCompare(b.name));
	const dictionary = french.replace(/^\/\/.*\n/gm, '').replace(/^import .*\n/gm, '').replace(/^\n+/, '');

	const configure = `import { configureLabels } from '@ruckc/truss-ui';

// once, at startup (static: every request and every user shares it)
configureLabels({
  Dialog: { close: 'Fermer' },
  Pagination: { previous: 'Page précédente', next: 'Page suivante' }
});`;

	const layout = `<!-- +layout.svelte: the language of this request, safe with concurrent server renders -->
<script lang="ts">
  import { setLabels } from '@ruckc/truss-ui';
  import { fr } from '#lib/i18n/fr';

  let { data, children } = $props();   // data.lang from your load function
  setLabels(data.lang === 'fr' ? fr : {});
<\/script>

{@render children()}`;

	const reactive = `// follow a language switcher: pass a function, it is read each time a label is used
let lang = $state('fr');
setLabels(() => dictionaries[lang]);`;

	const prop = `<Dialog title="Réglages" labels={{ close: 'Fermer' }}>…</Dialog>

<!-- values are functions: they take care of word order and plurals, no ICU needed -->
<Pagination total={250} labels={{ summary: (from, to, total) => \`\${from}–\${to} sur \${total}\`, page: (n) => \`Page \${n}\` }} />`;

	const nested = `// a subtree can change a few labels; the rest still come from the parent
setLabels({ Dialog: { close: 'Annuler et fermer' } });`;

	const outside = `import { labelFor } from '@ruckc/truss-ui';

// in a .ts helper (no component, so configureLabels only): announcements, clipboard feedback
const copied = labelFor('Clipboard', 'copied', 'Copied to the clipboard');`;
</script>

<svelte:head><title>Localisation · Truss UI</title><meta name="description" content="Translate the built-in texts of Truss components: the labels prop, configureLabels and setLabels." /></svelte:head>

<h1>Localisation</h1>
<p class="doc-lede">Every word a Truss component shows or announces by itself (accessible names, visible text, tooltips, placeholders, screen-reader messages) can be replaced, per component or for the whole app, without a translation library. Dates and numbers are not part of it: they keep using <code>Intl</code> with the component's <code>locale</code>.</p>

<h2>Order of precedence</h2>
<p>Each label is looked up when it is used, per key, and the first of these that has it wins:</p>
<ol>
	<li>the component's <code>labels</code> prop (and an older single-string prop such as <code>Breadcrumbs</code>' <code>label</code> and <code>moreLabel</code>, which keep working and win over <code>labels</code>);</li>
	<li><code>setLabels(…)</code>, called while a component initialises: Svelte context, per request or per subtree;</li>
	<li><code>configureLabels(…)</code>: one app-wide map, set at startup;</li>
	<li>the English default.</li>
</ol>
<p>A <code>labels</code> object may be partial: a key you leave out keeps its default, so you can translate in steps.</p>

<h2>App-wide: <code>configureLabels</code></h2>
<pre><code>{configure}</code></pre>
<p>The map is keyed by component name and then by label key. A later call merges over the earlier ones, per component. It is plain module state, shared by every request on a server, so use it for something that is the same for everyone (a single-language app). <code>resetLabels()</code> clears it (for tests).</p>

<h2>Per request: <code>setLabels</code></h2>
<p>When the language depends on the request, call <code>setLabels</code> in the root layout. It uses Svelte context, like <code>setCspNonce</code>, so two requests rendered at the same moment in two languages never see each other's labels:</p>
<pre><code>{layout}</code></pre>
<p>A nested call merges over its parent's map, per component and per key:</p>
<pre><code>{nested}</code></pre>
<p>To switch language without a reload, hand it a function:</p>
<pre><code>{reactive}</code></pre>

<h2>One component: the <code>labels</code> prop</h2>
<pre><code>{prop}</code></pre>
<p>Strings that contain a value (a count, a name, a date) are functions of those values rather than templates. A function can reorder the words and choose a plural form, which is all most languages need. The type of every key is enforced: a string where the component expects a string, a function with the right parameters where it expects one. The label types are exported (<code>PaginationLabels</code>, <code>DialogLabels</code>, <code>BreadcrumbsLabels</code>, <code>ToolCallLabels</code> and <code>MergeViewLabels</code>), so a dictionary can be checked with <code>satisfies</code>.</p>

<h2>A full French example</h2>
<p>This is the dictionary the test suite mounts the converted components with. Put it in one module and hand it to <code>setLabels</code> or <code>configureLabels</code>:</p>
<pre><code>{dictionary}</code></pre>

<h2>Outside a component</h2>
<p>A helper in a <code>.ts</code> file has no component context. It reads the app-wide labels with <code>labelFor(component, key, fallback)</code>, so it sees <code>configureLabels</code> but not <code>setLabels</code>:</p>
<pre><code>{outside}</code></pre>

<h2>Companion packages</h2>
<p>The charts, graph, map, code, markdown and chat packages read the same labels. Each carries a tiny copy of the reader, like the nonce helpers of <a href="/docs/content-security-policy/">Content Security Policy</a>, and shares the state through <code>globalThis</code> and a <code>Symbol.for</code> context key. You call <code>configureLabels</code> and <code>setLabels</code> from <code>@ruckc/truss-ui</code> and the keys of <code>@ruckc/truss-code</code> and <code>@ruckc/truss-chat</code> components (such as <code>MergeView</code> and <code>ToolCall</code>) go in the same map.</p>

<h2>Label keys</h2>
<p>Generated from the component sources, so a component appears here as soon as it takes <code>labels</code>. The key in the first column is the name to use in <code>configureLabels</code> and <code>setLabels</code>.</p>
{#each translatable as c (c.name)}
	<h3 id={slug(c.name)}><a href="/docs/{slug(c.name)}/">{c.name}</a> <small>{c.package}</small></h3>
	<p class="meta"><code>{`{ ${c.labels!.component}: { … } }`}</code> · type <code>{c.labels!.type}</code></p>
	<table class="api">
		<thead><tr><th>Key</th><th>Type</th><th>English default</th><th>Used for</th></tr></thead>
		<tbody>
			{#each c.labels!.keys as k (k.key)}
				<tr>
					<td><code>{k.key}</code></td>
					<td><code>{k.type}</code></td>
					<td>{#if k.default}<code>{k.default}</code>{/if}</td>
					<td>{k.doc}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/each}

<h2>For contributors</h2>
<p>A component becomes translatable in four steps, described at the top of <code>src/lib/labels.ts</code>. In the component's <code>&lt;script module&gt;</code> export a type with one documented key per string and the English <code>DEFAULTS</code>; add a <code>labels?: Partial&lt;XLabels&gt;</code> prop; call <code>const L = useLabels('X', DEFAULTS, () =&gt; labels)</code> once while it initialises and use <code>L.key</code> (or <code>L.key(value)</code>) wherever a string was; export the type from the package index. <code>npm run check:i18n</code> fails on a literal English string that is not in the baseline, and on a baseline entry whose string is gone, so the list only shrinks. A test mounts each component with French labels and finds its controls by the translated names.</p>

<style>
	.meta { margin: 0 0 8px; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	h3 small { font-weight: 400; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
</style>
