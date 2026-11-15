<script lang="ts">
	import { Tabs } from '@ruckc/truss-ui';

	let files = $state([
		{ id: 'a', label: 'index.ts', closable: true },
		{ id: 'b', label: 'app.css', closable: true },
		{ id: 'c', label: 'notes.md', closable: true }
	]);
	let value = $state('a');
	const sections = [
		{ id: 'overview', label: 'Overview', icon: 'info' as const },
		{ id: 'schema', label: 'Schema', icon: 'list' as const },
		{ id: 'activity', label: 'Activity', icon: 'clock' as const },
		{ id: 'settings', label: 'Settings', icon: 'cog' as const }
	];
	let section = $state('overview');
	const narrowCode = `<!-- icon-only below 640px (or always, with iconOnly); the label is the accessible name and the tooltip -->
<Tabs tabs={sections} bind:value={section} collapseLabelBelow />

<!-- priority-plus: what does not fit moves into a "More tabs" menu; the selected tab always stays -->
<Tabs tabs={sections} bind:value={section} overflow="menu" />`;
	const content: Record<string, string> = { a: 'export const answer = 42;', b: 'body { margin: 0; }', c: '# Notes' };

	const headless = `<Tabs variant="document" bind:tabs={files} bind:value label="Open files"
      controls={(id) => 'view-' + id} tabId={(id) => 'tab-' + id} onclose={(id) => (files = files.filter((f) => f.id !== id))} />

{#key value}
  <div role="tabpanel" id={'view-' + value} aria-labelledby={'tab-' + value}>
    <Editor file={value} />   <!-- your own content, keyed by the active tab -->
  </div>
{/key}`;
	const fill = `<div style="height: 320px">
  <Tabs fill variant="document" bind:tabs={files} bind:value>
    {#snippet panel(id)}<Editor file={id} />{/snippet}
  </Tabs>
</div>`;

	const onchangeCode = `<Tabs {tabs} bind:value onchange={(id) => track('tab', id)} />`;
	let tabsList = $state([{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Activity' }]);
	let current = $state('a');
	let last = $state('');
</script>

<h2>Recipe: reacting to a user selection</h2>
<p>
	<code>onchange</code> receives the new tab id after a click, an arrow / Home / End key or the "All tabs" menu. It does not fire when <code>value</code> is
	changed from code, when the selected tab is chosen again, or when closing a tab moves the selection (react to <code>onclose</code> for that).
	Rest attributes such as <code>data-testid</code> and <code>class</code> go to the root element.
</p>
<div class="demo">
	<Tabs tabs={tabsList} bind:value={current} onchange={(id) => (last = id)} />
	<p>Last change: <code>{last || 'none'}</code></p>
</div>
<pre><code>{onchangeCode}</code></pre>

<h2>Recipe: a tab strip without a panel</h2>
<p>
	Leave out <code>panel</code> (or pass <code>panel={'{false}'}</code>) and only the strip renders, for an app that keeps its own content, such as an editor whose
	buffers must stay mounted. Keyboard, close, reorder and overflow behave exactly as before. Without a panel the tabs have no <code>aria-controls</code> unless you
	provide <code>controls</code>: return the id of the element you render for each tab, and give that element <code>role="tabpanel"</code>. Name it with <code>aria-labelledby</code>: <code>tabId</code> sets the DOM id of each tab button, so you can point at it (the default ids are generated and not exposed).
	Render only the active content, keyed by <code>value</code>, so the ids you return exist when they are referenced.
</p>
<div class="demo">
	<Tabs variant="document" bind:tabs={files} bind:value label="Open files" controls={(id) => `demo-view-${id}`} tabId={(id) => `demo-tab-${id}`} onclose={(id) => (files = files.filter((f) => f.id !== id))} />
	{#key value}
		<div class="view" role="tabpanel" id={`demo-view-${value}`} aria-labelledby={`demo-tab-${value}`}>{content[value] ?? ''}</div>
	{/key}
</div>
<pre><code>{headless}</code></pre>

<h2>Recipe: tabs on a phone</h2>
<p>
	Four tabs barely fit at 390px. <code>iconOnly</code> shows only the icon of every tab that has one; <code>collapseLabelBelow</code> does it below a viewport width
	(<code>true</code> is 640px; plain CSS, so no layout shift on the server). The label stays as the tab's accessible name and appears as a tooltip on hover and focus.
	Or keep the labels and set <code>overflow="menu"</code>: the tabs that do not fit move, from the end, into a "More tabs" menu button after the tab list
	(outside the <code>tablist</code>, so the tab pattern stays valid); the selected tab always stays visible, and choosing a menu entry selects it. Resize the frame below.
</p>
<div class="demo narrow">
	<Tabs tabs={sections} bind:value={section} overflow="menu" label="Dataset sections" />
</div>
<pre><code>{narrowCode}</code></pre>

<h2>Recipe: a panel that fills its parent</h2>
<p>
	With <code>fill</code> the component is a flex column as tall as its parent, and the panel is a flex child with no padding that takes the remaining height
	(and scrolls if its content is taller). Give the parent a height. It works for every variant.
</p>
<pre><code>{fill}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.narrow { resize: horizontal; overflow: hidden; width: 300px; max-width: 100%; }
	.view { padding: 12px; font-family: var(--tr-font-mono, monospace); }
</style>
