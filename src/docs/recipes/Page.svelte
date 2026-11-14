<script lang="ts">
	import { Page, PageHeader, IconTile, Badge, Button } from '@ruckc/truss-ui';

	const code = `<Shell>
  <Page title="Datasets" subtitle="acme / main" icon="database">
    {#snippet meta()}<Badge intent="success" dot>live</Badge>{/snippet}
    {#snippet actions()}<Button intent="primary">New</Button>{/snippet}
    {#snippet toolbar()}<Tabs ... />{/snippet}
    ...padded, scrolling body...
  </Page>
</Shell>`;
	const fillCode = `<Page title="main.ts" icon="file" compact fill>
  {#snippet actions()}<Button size="sm">Save</Button>{/snippet}
  <CodeEditor ... />   <!-- fill: no padding, no scroll; the editor sizes itself -->
</Page>`;
	const tileCode = `<PageHeader title="Details" subtitle="Dataset 42" icon="info" level={2} />
<IconTile icon="info" size="sm" />`;
</script>

<h2>Recipe: a page in the shell</h2>
<p>
	<code>Page</code> fills Shell's <code>main</code> (which scrolls and is <code>position: relative</code>): the header stays put and the body scrolls beneath it.
	Below 768px of its own width the header wraps the actions under the title and the toolbar row scrolls sideways, so the page never scrolls sideways.
	<code>data-*</code> attributes such as <code>data-testid</code> go to the heading.
</p>
<div class="demo frame">
	<Page title="Datasets" subtitle="acme / main" icon="database">
		{#snippet meta()}<Badge intent="success" dot>live</Badge>{/snippet}
		{#snippet actions()}<Button intent="primary" size="sm">New</Button>{/snippet}
		<p>Body content, a padded scrolling column.</p>
		<p>Children keep their natural height.</p>
	</Page>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: an editor page</h2>
<p>
	<code>compact</code> puts the title, toolbar and actions on one row with a truncating title. <code>fill</code> removes the body's padding and scroll: give the child
	<code>flex: 1; min-height: 0</code> (or <code>height: 100%</code>) and it fills the rest of the page.
</p>
<div class="demo frame">
	<Page title="main.ts" icon="file" compact fill>
		{#snippet actions()}<Button size="sm">Save</Button>{/snippet}
		<div class="editor">editor area</div>
	</Page>
</div>
<pre><code>{fillCode}</code></pre>

<h2>Recipe: a side panel header</h2>
<p><code>PageHeader</code> works on its own (use <code>level</code> to fit the outline), and <code>IconTile</code> is the tile by itself.</p>
<div class="demo"><PageHeader title="Details" subtitle="Dataset 42" icon="info" level={2} /><IconTile icon="info" size="sm" /></div>
<pre><code>{tileCode}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.frame { height: 260px; padding: 0; overflow: hidden; }
	.editor { flex: 1; min-height: 0; display: grid; place-items: center; background: var(--tr-surface-container); color: var(--tr-on-surface-variant); }
</style>
