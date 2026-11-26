<script lang="ts">
	import { Page, PageHeader, IconTile, Badge, Button, Breadcrumbs } from '@ruckc/truss-ui';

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
	const insetCode = `<!-- the title lines up with the content below: the header's side padding is the page body's -->
<Page title="Datasets" inset="none">...</Page>
<PageHeader title="Details" inset="sm" />
<!-- or any padding, from CSS -->
<div style="--tr-page-header-pad: 4px 8px"><PageHeader title="Details" /></div>`;
	const tileCode = `<PageHeader title="Details" subtitle="Dataset 42" icon="info" level={2} />
<IconTile icon="info" size="sm" />`;
	const navCode = `<Page title="Datasets" icon="database">
  {#snippet nav()}
    <Button variant="minimal" size="sm" href="/projects" icon="arrow-left">Back to Projects</Button>
    <Breadcrumbs items={[{ label: 'Projects', href: '/projects' }, { label: 'Acme', href: '/projects/acme' }]} current={false} trailing />
  {/snippet}
  ...
</Page>`;
	const layoutCode = `<!-- +layout.svelte: call setPageNav once; every top-level Page / PageHeader below renders it -->
<script>
  import { setPageNav, Breadcrumbs } from '@ruckc/truss-ui';
  import { page } from '$app/state';
  let { children } = $props();
  const ancestors = $derived(trailFor(page.url.pathname)); // [] on the home route
  setPageNav(pageNav);
<\/script>

{#snippet pageNav()}
  {#if ancestors.length}<Breadcrumbs items={ancestors} current={false} trailing />{/if}  <!-- renders nothing on home: no gap -->
{/snippet}

{@render children()}`;
	const optOutCode = `<Page title="Sign in" nav={null}>...</Page>   <!-- no nav line, whatever the layout provided -->
<Page title="Details" nav={mine}>...</Page>  <!-- a nav prop beats the layout's -->
<Page title="Section" level={2}>...</Page>   <!-- only level 1 inherits -->`;
</script>

<h2>Recipe: a page in the shell</h2>
<p>
	<code>Page</code> fills Shell's <code>main</code> (which scrolls and is <code>position: relative</code>): the header stays put and the body scrolls beneath it.
	Below 768px of its own width the header wraps the actions under the title and the toolbar row scrolls sideways, so the page never scrolls sideways.
	<code>data-*</code> attributes such as <code>data-testid</code> go to the heading.
</p>
<p>
	A body that overflows and holds nothing to Tab to (a read-only record, a long text page) would be impossible to scroll from the keyboard, so while it overflows it becomes a <code>role="region"</code> named by the page title,
	joins the tab order and shows a focus ring; arrow keys and Page Down then scroll it. With a link or control inside, that control is the tab stop instead (focusing it scrolls it into view), and a body that fits, or a
	<code>fill</code> body, is never a tab stop. It is measured in the browser, so server-rendered markup carries no <code>tabindex</code>. A <code>tabindex</code>, <code>role</code> or <code>aria-label</code> you set in
	<code>bodyAttrs</code> wins. <code>Shell</code>'s <code>main</code> and aside, <code>Dialog</code>, <code>Drawer</code>, <code>BottomSheet</code>, <code>FloatingPanel</code>, <code>Widget</code>, <code>SplitPane</code> panes and
	<code>DataTable</code>'s scroll area behave the same way.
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

<h2>Recipe: header padding</h2>
<p>
	Inside a <code>Page</code> the header's side padding is the body's (16px, 12px on phones), so the title lines up with the content under it.
	<code>inset</code> changes the header's inner padding: <code>none</code> removes it (a header inside a card or panel that already pads itself),
	<code>sm</code> is 8px, <code>md</code> is the default. For any other value set <code>--tr-page-header-pad</code> (a <code>padding</code> shorthand) on the header or an ancestor.
</p>
<div class="demo"><PageHeader title="Details" subtitle="Flush: inset none" inset="none" level={2} /></div>
<pre><code>{insetCode}</code></pre>

<h2>Recipe: a side panel header</h2>
<p><code>PageHeader</code> works on its own (use <code>level</code> to fit the outline), and <code>IconTile</code> is the tile by itself.</p>
<div class="demo"><PageHeader title="Details" subtitle="Dataset 42" icon="info" level={2} /><IconTile icon="info" size="sm" /></div>
<pre><code>{tileCode}</code></pre>

<h2>Recipe: a navigation line</h2>
<p>
	<code>nav</code> is a small, muted, single-line row <em>above the title</em>, inside the header's padding: breadcrumbs, a back link. It truncates instead of wrapping, so it never causes sideways scrolling on a phone,
	and a snippet that renders nothing leaves no space. It works with <code>compact</code>, the icon tile, <code>meta</code>, <code>actions</code> and <code>toolbar</code>.
	There is no back-link component: a minimal <code>Button</code> with an <code>href</code> and the <code>arrow-left</code> icon does the job.
</p>
<div class="demo">
	<PageHeader title="Datasets" icon="database">
		{#snippet nav()}
			<span class="trail">
				<Button variant="minimal" size="sm" href="/docs" icon="arrow-left">Back to Projects</Button>
				<Breadcrumbs items={[{ label: 'Projects', href: "/docs" }, { label: 'Acme', href: "/docs/page" }]} current={false} trailing />
			</span>
		{/snippet}
	</PageHeader>
</div>
<p>
	The title already names the current page, so the trail above it holds the <em>ancestors only</em>: <code>Breadcrumbs</code> with <code>current={'{false}'}</code> renders every item, the last included, as a link (or button, or plain text) by its own
	<code>href</code> / <code>onclick</code>, marks nothing <code>aria-current</code> and does not bold the last. <code>trailing</code> adds a decorative chevron after it, hidden from assistive tech, to show that the title continues the trail.
	<code>max</code> counts the “…” button in both modes: a collapsed trail shows the first crumb, the button and the last <code>max - 2</code> crumbs.
</p>
<pre><code>{navCode}</code></pre>

<h3>Set it once with setPageNav</h3>
<p>
	A layout calls <code>setPageNav(snippet)</code> while it initialises (as <code>setCspNonce</code> does). Every <code>Page</code> and <code>PageHeader</code> below it with no <code>nav</code> prop and
	<code>level</code> 1 (the default) renders that snippet; a <code>PageHeader</code> used on its own picks it up too, and a <code>Page</code> renders it once. The snippet may read reactive state
	(the current route's ancestors) and updates on navigation. A <code>nav</code> prop beats the context. <code>Dialog</code>, <code>Drawer</code>, <code>BottomSheet</code>, <code>Popover</code>
	(so <code>HoverCard</code>) and <code>FloatingPanel</code> clear it for their content, so a <code>Page</code> inside one never inherits the trail.
</p>
<pre><code>{layoutCode}</code></pre>

<h3>Opting out</h3>
<p><code>nav={'{null}'}</code> opts a page out; a <code>level</code> above 1 never inherits.</p>
<pre><code>{optOutCode}</code></pre>

<style>
	.trail { display: inline-flex; align-items: center; gap: 12px; }
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.frame { height: 260px; padding: 0; overflow: hidden; }
	.editor { flex: 1; min-height: 0; display: grid; place-items: center; background: var(--tr-surface-container); color: var(--tr-on-surface-variant); }
</style>
