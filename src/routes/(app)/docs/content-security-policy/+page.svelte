<svelte:head><title>Content Security Policy · Truss UI</title></svelte:head>

<h1>Content Security Policy</h1>
<p class="doc-lede">Truss runs under <code>style-src 'self' 'nonce-…'</code> with no <code>'unsafe-inline'</code>. No component renders a <code>style="…"</code> attribute, and the few <code>&lt;style&gt;</code> elements it generates carry your nonce. A test route served with exactly that policy fails the build on any violation.</p>

<h2>Set it up</h2>
<p>Three things make a page strict-CSP clean. The first is a per-request nonce, with a policy that allows it (SvelteKit's <code>kit.csp</code> with <code>mode: 'nonce'</code> does both and also nonces its own bootstrap script, or set the header in a <code>handle</code> hook):</p>
<pre><code>// hooks.server.ts
export const handle = async (&#123; event, resolve &#125;) =&gt; &#123;
  const nonce = crypto.randomUUID().replace(/-/g, '');
  event.locals.nonce = nonce;
  const res = await resolve(event, &#123;
    transformPageChunk: (&#123; html &#125;) =&gt; html.replace(/&lt;(script|style)(?![^&gt;]*\bnonce=)/g, `&lt;$1 nonce="$&#123;nonce&#125;"`)
  &#125;);
  res.headers.set('Content-Security-Policy', `script-src 'self' 'nonce-$&#123;nonce&#125;'; style-src 'self' 'nonce-$&#123;nonce&#125;'`);
  return res;
&#125;;</code></pre>
<p>The second is to hand the nonce to Truss, in the root layout. <code>setCspNonce</code> uses Svelte context, so it is per request and safe with concurrent server renders:</p>
<pre><code>&lt;script lang="ts"&gt;
  import &#123; setCspNonce &#125; from '@ruckc/truss-ui';
  let &#123; data, children &#125; = $props();   // data.nonce from your load function (event.locals.nonce)
  setCspNonce(data.nonce);
&lt;/script&gt;

&lt;svelte:head&gt;
  &lt;!-- the tag Vite (dev style injection) and Monaco read their nonce from, and Truss as a client-side fallback --&gt;
  &lt;meta property="csp-nonce" nonce=&#123;data.nonce&#125; /&gt;
&lt;/svelte:head&gt;
&#123;@render children()&#125;</code></pre>
<p>For a nonce that is the same for the whole app (a static host that injects one), call <code>configureCsp(&#123; nonce &#125;)</code> once at startup instead; do not use it for a per-request server nonce, because module state is shared between requests. When neither is set Truss reads <code>&lt;meta property="csp-nonce"&gt;</code> (or <code>&lt;meta name="csp-nonce" content="…"&gt;</code>) in the browser.</p>
<p>The third is to avoid <code>style="…"</code> in your own markup: use classes, or set values from script (<code>el.style.setProperty(…)</code> and <code>el.style.cssText = …</code> are not blocked). A <code>style</code> prop you pass to a Truss component is forwarded as written, so on the layout primitives (<code>Stack</code>, <code>Cluster</code>, <code>Grid</code>, <code>Band</code>, <code>Prose</code>) it is your markup and your policy decision.</p>

<h2>Your own generated styles</h2>
<p>Styles that depend on runtime data (a banner colour an admin picked, a tenant's theme) cannot be a <code>style</code> attribute under this policy. <a href="/docs/generated-style/"><code>GeneratedStyle</code></a> renders them as a <code>&lt;style&gt;</code> element with the same nonce, in the server's HTML as well, so the first paint is right:</p>
<pre><code>&lt;script lang="ts"&gt;
  import &#123; GeneratedStyle &#125; from '@ruckc/truss-ui';
  let &#123; banner &#125; = $props();
  // the text goes into the page as CSS: only let through what you expect
  const color = $derived(/^#[0-9a-f]&#123;6&#125;$/i.test(banner.color) ? banner.color : '#336699');
&lt;/script&gt;

&lt;GeneratedStyle css=&#123;`.site-banner &#123; background: $&#123;color&#125; &#125;`&#125; /&gt;
&lt;div class="site-banner"&gt;&#123;banner.text&#125;&lt;/div&gt;</code></pre>
<p>The rules are not scoped, so use a class name of your own. Values that are only needed in the browser do not need it: set them through the CSSOM (<code>el.style.setProperty(…)</code>).</p>
<p>To hand the nonce to something else (a <code>&lt;script&gt;</code>, an editor or a chart library with a nonce option) call <code>cspNonce()</code>. It returns the nonce in effect, or <code>undefined</code>, and reads component context, so call it while a component initialises and keep the value:</p>
<pre><code>&lt;script lang="ts"&gt;
  import &#123; cspNonce &#125; from '@ruckc/truss-ui';
  const nonce = cspNonce();
  onMount(() =&gt; mountWidget(el, &#123; nonce &#125;));
&lt;/script&gt;</code></pre>

<h2>How Truss works under the policy</h2>
<ul>
	<li><strong>Static values</strong> live in the component's scoped CSS (an element-level <code>resize: vertical</code> is just CSS).</li>
	<li><strong>Values from a finite set</strong> are a data attribute plus scoped rules, for example <code>data-gap="4"</code> on <code>Stack</code> or <code>data-kind="number"</code> on <code>TypeGlyph</code>.</li>
	<li><strong>Dynamic values</strong> (a measured width, a drag position, a user-supplied colour) are applied after mount through the CSSOM, with the internal <code>cssvars</code> and <code>csstext</code> attachments. The CSSOM is not subject to <code>style-src</code>.</li>
	<li><strong>First paint.</strong> A server-rendered page has no JavaScript yet, and its <code>style</code> attributes would be blocked, so a component whose layout depends on a value at first paint (the Shell's aside width, a SplitPane's size, DataTable column widths, GridLayout tiles, chip colours and similar) also renders one nonced <code>&lt;style&gt;</code> rule keyed on a <code>data-sv</code> attribute. Hydration removes that rule as it sets the CSSOM values, and a component mounted in the browser never renders one, so thousands of instances do not mean thousands of stylesheets. With no nonce configured the browser drops that rule and the page is laid out by the stylesheet defaults until hydration.</li>
	<li><strong>Generated media rules</strong> (the per-instance collapse rules of <code>Button</code>, <code>Tabs</code>, <code>CommandPaletteTrigger</code>, <code>Navbar</code>, <code>BottomNav</code> and <code>SplitPane</code>, and the <code>ProviderButton</code> auto theme) are still real <code>&lt;style&gt;</code> elements, now with the nonce, so a server-rendered page collapses at a phone width before any script runs, and the rules still win over the component's own scoped styles in any order (#247). A breakpoint is an arbitrary prop value, so it cannot be a finite set of static classes.</li>
</ul>

<h2>Audit</h2>
<p>Every runtime <code>&lt;style&gt;</code> and inline style in <code>src/lib</code> and <code>packages/*/src/lib</code>, by how it was removed. Class (a) is a static value moved to scoped CSS, (b) a finite set expressed as a data attribute, (c) a truly dynamic value set through the CSSOM, with a first-paint rule where the layout needs one (c+).</p>
<table class="api">
	<thead><tr><th>Where</th><th>What</th><th>Class</th></tr></thead>
	<tbody>
		<tr><td>Button, Tabs, CommandPaletteTrigger, Navbar, BottomNav, SplitPane</td><td>Generated per-instance collapse / breakpoint <code>&lt;style&gt;</code></td><td>nonce (<code>GeneratedStyle</code>)</td></tr>
		<tr><td>ProviderButton</td><td>Auto-theme <code>&lt;style&gt;</code>; <code>style</code> (palette, size variables)</td><td>nonce; c+</td></tr>
		<tr><td>Shell</td><td><code>--aside-w</code>; the <code>asideMaximized</code> layout (CSSOM in the browser, a nonced <code>breakpoint</code> media rule for the server render)</td><td>c+</td></tr>
		<tr><td>Drawer</td><td><code>--w</code>, <code>--h</code></td><td>c+</td></tr>
		<tr><td>Dialog, Popover, FloatingTip, FloatingPanel, ContextMenu, Tooltip tip, BottomSheet, Lightbox, Tour</td><td>Position, width, inset: measured at open time</td><td>c</td></tr>
		<tr><td>SplitPane</td><td><code>--size</code></td><td>c+</td></tr>
		<tr><td>Tabs</td><td><code>maxTabWidth</code></td><td>c+</td></tr>
		<tr><td>Textarea</td><td><code>resize</code></td><td>a / b (<code>data-autosize</code>)</td></tr>
		<tr><td>DataTable</td><td>Column and table widths, row height, head height, virtual spacers, tree indent, context point</td><td>c+ (widths, row height); c (the rest)</td></tr>
		<tr><td>DataTable, TypeGlyph</td><td>Type colour</td><td>b (<code>data-kind</code>)</td></tr>
		<tr><td>Table</td><td>Column alignment variables, <code>maxHeight</code></td><td>c+</td></tr>
		<tr><td>Stack, Cluster, Grid, Band, Scroller</td><td>Gap and padding steps</td><td>b (<code>data-gap</code>, <code>data-pad</code>)</td></tr>
		<tr><td>Grid, Prose, Scroller, Timeline, ColorScale</td><td>Min width, max width, item width, time column</td><td>c+</td></tr>
		<tr><td>GridLayout, Dashboard</td><td>Tile positions, row height, grid width</td><td>c+ (tiles), c</td></tr>
		<tr><td>Tag, ToggleChip, ChipGroup</td><td>Colour variables from a user colour</td><td>c+</td></tr>
		<tr><td>ProgressBar, Rating, ColorPicker (trigger), MediaPlayer, Carousel, BottomSheet</td><td>Fill widths, swatch colour, aspect ratio, sheet height</td><td>c+</td></tr>
		<tr><td>Slider, ImageCompare</td><td>Fill, thumb and handle positions</td><td>c+</td></tr>
		<tr><td>ImageCropper</td><td>Crop box and redaction rectangles, redaction fill colour (exist only after the image has loaded)</td><td>c</td></tr>
		<tr><td>Masonry, VirtualList, Gallery, Image, AspectRatio, Card, ShowMore, PageHeader</td><td>Widths, heights, offsets, aspect ratios, column counts</td><td>c+</td></tr>
		<tr><td>TableOfContents</td><td>Indent level</td><td>b (<code>data-lv</code>)</td></tr>
		<tr><td>Skeleton</td><td>Bar widths and heights</td><td>c+</td></tr>
		<tr><td>EventCalendar (week), GanttChart, Tree</td><td>Slot, bar and indent geometry</td><td>c+</td></tr>
		<tr><td>Icon, RelativeTime, Tour</td><td>Custom icon size; Tour geometry (measured when a step opens)</td><td>c</td></tr>
		<tr><td>@ruckc/truss-chart (ChartFrame, LineChart, BarChart, DensityChart, ColorScale, Tooltip)</td><td>Legend keys, colour-scale bar, canvas height; hover rings and tooltip position (client only)</td><td>c+ / c</td></tr>
		<tr><td>@ruckc/truss-graph (Graph)</td><td>Node boxes, viewport transform, box height</td><td>c+ (it carries its own copy of the nonce helpers, sharing state with the core through <code>globalThis</code>)</td></tr>
		<tr><td>@ruckc/truss-ol (Map)</td><td>Container height (the legend is built after the map loads, client only)</td><td>c+</td></tr>
		<tr><td>@ruckc/truss-ol (ScaleBar, Compass)</td><td>Segment widths and rotation (they need the map, so they never render on the server)</td><td>c</td></tr>
		<tr><td>@ruckc/truss-code (CodeBlock, DiffView, DiffEditor, MergeView, PatchText, CodeEditor)</td><td>Theme palette variables, heights</td><td>c+</td></tr>
		<tr><td>@ruckc/truss-pdf (PdfViewer)</td><td>Page size, scale factor, overlay rectangles (client only: the page exists once the document has loaded)</td><td>c</td></tr>
		<tr><td>ProviderLogos</td><td>Static <code>mask-type</code> and gradient</td><td>a (attribute, scoped class)</td></tr>
	</tbody>
</table>
<p>Components marked <strong>c</strong> have no first-paint rule because their value is measured or only exists on the client (a hover position, a popover position, a crop box); everything that used to be in the server HTML is c+ (the server render matches the hydrated page, which <code>tests/first-paint-251.spec.ts</code> checks with JavaScript off and no CSP at all). The companion packages carry a copy of the nonce helpers and share state with the core through <code>globalThis</code>. A <code>tests-ssr</code> test fails if any component under <code>src/lib</code> or <code>packages</code> renders a <code>style=</code> attribute or a <code>style:</code> directive, or creates a <code>&lt;style&gt;</code> other than through <code>GeneratedStyle</code>.</p>

<h2>The Monaco editors</h2>
<p>Monaco 0.57 has no nonce support at all (it never reads <code>&lt;meta property="csp-nonce"&gt;</code>). Left alone it breaks a strict <code>style-src</code> three ways: it creates <code>&lt;style&gt;</code> elements with <code>document.createElement('style')</code> (codicons, decorations, context views), it sets <code>style</code> attributes with <code>setAttribute('style', …)</code>, and it renders every text line, widget row and decoration through <code>innerHTML</code> / <code>insertAdjacentHTML</code> strings containing <code>style="top:…"</code>. Without a fix the editor reports hundreds of <code>style-src-elem</code> and <code>style-src-attr</code> violations, and its lines stack on top of each other.</p>
<p><code>CodeEditor</code>, <code>DiffEditor</code>, <code>MergeView</code>, <code>CodeBlock</code> and the loader (<code>loadMonaco</code>) therefore install a small set of wrappers, <strong>only when a nonce is configured</strong> (<code>setCspNonce</code>, <code>configureCsp</code> or the meta tag above; with none, nothing is touched and Monaco behaves as before):</p>
<ul>
	<li><code>document.createElement('style')</code> gives the new element the nonce before Monaco fills or inserts it. This one is <strong>not scoped</strong> (see the residual risk below).</li>
	<li><code>Element.setAttribute('style', v)</code> assigns <code>el.style.cssText = v</code> (the CSSOM is allowed), but only when the element is inside Monaco's DOM: a <code>.monaco-editor</code> or <code>.monaco-diff-editor</code> root, or the <code>.context-view</code> Monaco appends to <code>body</code>. Anywhere else it is the browser's own <code>setAttribute</code>, which the policy blocks.</li>
	<li><code>innerHTML = …</code> and <code>insertAdjacentHTML(…)</code> strings that hold <code>style="…"</code> are parsed in a policy-free <code>DOMParser</code> document, each style attribute is moved to the CSSOM, and the nodes are inserted, again only when the target is inside Monaco's DOM (for <code>beforebegin</code> and <code>afterend</code>, when its parent is). Monaco also renders lines into a detached scratch <code>&lt;div&gt;</code> and moves the result in. That target is in no root yet, so a detached target (or a <code>&lt;template&gt;</code>, whose nodes go to its <code>content</code>) is converted only for Monaco's own line markup: the string starts with <code>&lt;div style="top:</code>, <code>width:</code> or <code>text-indent:</code>, and every declaration on every element the HTML parser gives a style attribute (judged on the parsed nodes, not the string, so a form like <code>&lt;b/style=…&gt;</code> cannot slip past) is a layout property with a plain value (<code>top</code>, <code>bottom</code>, <code>left</code>, <code>width</code>, <code>height</code>, <code>line-height</code>, <code>text-indent</code>, <code>display: inline-block</code>, <code>box-sizing: border-box</code>, <code>white-space</code>, <code>unicode-bidi: isolate</code>). <code>position</code> is not on that list; the one place it is accepted is Monaco's whitespace <code>&lt;svg&gt;</code> (drawn by <code>renderWhitespace</code>, by default inside a selection), and only in its exact parsed shape: an <code>&lt;svg&gt;</code> whose parent is a top-level view-overlay line <code>&lt;div style="top:…"&gt;</code>, holding nothing but <code>&lt;path&gt;</code> elements, with no declarations other than <code>bottom: 0</code>, <code>position: absolute</code>, <code>width</code> and <code>height</code> (#296). Strings without a style attribute, and every other target, take the browser's own path.</li>
	<li>The one exception that is not Monaco's: SvelteKit's <code>#svelte-announcer</code> template (an exact string, a visually hidden live region) is still converted, so a page with an editor does not report it.</li>
</ul>
<p>The wrappers are global functions while installed, because Monaco itself is global, but they act only on the cases above. Injected markup elsewhere on the page (<code>div.innerHTML = '&lt;b style="color:red"&gt;'</code>, <code>insertAdjacentHTML</code>, <code>setAttribute('style', …)</code>) is blocked by <code>style-src</code> as usual, with an editor mounted or not. Parsing through <code>DOMParser</code> costs some time on each style-bearing render, which is why it only happens under a nonce. Monaco's static CSS (<code>monaco-editor/.../*.css</code>) is imported by your bundler: in a production build it is a linked stylesheet (allowed by <code>'self'</code>), and in Vite dev it is a <code>&lt;style&gt;</code> that Vite nonces from <code>&lt;meta property="csp-nonce"&gt;</code> (or <code>html.cspNonce</code> in the Vite config). <code>tests/csp-code-257.spec.ts</code> mounts the editors against <code>/__csp-code</code>, types, opens the suggest and find widgets, hovers, and fails on any violation; <code>tests/csp-code-scope-279.spec.ts</code> checks that injected style attributes outside Monaco are still blocked while an editor is mounted; <code>tests/csp-code-overlays-296.spec.ts</code> checks that selections, multi-cursor, find, word and bracket highlights and the diff editor's character highlights render with no violation, and that <code>position</code> stays blocked outside the whitespace <code>&lt;svg&gt;</code> shape.</p>
<p><strong>Residual risk.</strong> (1) <code>createElement('style')</code> cannot be told apart from page code's when it is created, so every <code>&lt;style&gt;</code> element created by script gets the nonce. That only helps script that is already running, which <code>script-src</code> governs, and such script can read the nonce from the meta tag anyway. <code>&lt;style&gt;</code> elements inside injected HTML strings are never nonced. (2) The scoping is by position and shape, not by who is calling: script already running can still put a style on an element inside a Monaco root (or create markup shaped like Monaco's lines), but then it could set the same style through the CSSOM directly. Markup injected into an element outside a Monaco root is blocked, and in the detached case it cannot carry a colour, <code>display: none</code> or any other declaration beyond the layout list above, nor <code>position</code> outside the whitespace <code>&lt;svg&gt;</code> shape. (3) A detached scratch element given Monaco-shaped markup can still be resized or offset through <code>width</code>, <code>height</code>, <code>top</code>, <code>bottom</code> or <code>left</code>; on a statically positioned element this does not overlay other content. (4) The whitespace <code>&lt;svg&gt;</code> exception does: markup that reaches a detached sink can include <code>&lt;div style="top:0px"&gt;&lt;svg style="bottom:0;position:absolute;width:…;height:…" fill="…"&gt;&lt;path d="…"/&gt;&lt;/svg&gt;&lt;/div&gt;</code>, an absolutely positioned box under 100px tall (one editor line; any width), anchored at the bottom edge of its nearest positioned ancestor once attached, filled with any shapes in any colour (<code>fill</code> and other SVG presentation attributes are not governed by <code>style-src</code> at all). It can therefore cover nearby content and swallow clicks on it (UI redress). It cannot be moved by <code>top</code>, <code>left</code> or a non-zero <code>bottom</code>, cannot be <code>position: fixed</code>, carries no other declaration, and cannot hold text, links, <code>&lt;foreignObject&gt;</code> or any element other than <code>&lt;path&gt;</code>, so it cannot present a clickable or readable decoy beyond what paths can draw. No other element gets <code>position</code>.</p>

<h2>The PDF viewer</h2>
<p><code>@ruckc/truss-pdf</code> needs no <code>'unsafe-inline'</code> in <code>style-src</code>. The viewer sets its page size, scale and overlay rectangles through the CSSOM, and pdf.js does the same for its own DOM: the text layer's span positions, font sizes and transforms (<code>left</code>, <code>top</code>, <code>--font-height</code>, <code>--scale-x</code>, <code>--rotate</code>) and the layer's size are written with <code>el.style.…</code> and <code>style.setProperty</code>, never as a <code>style</code> attribute, and fonts are loaded with the FontFace API rather than an injected <code>&lt;style&gt;</code>. What a strict policy does need:</p>
<ul>
	<li><code>worker-src</code>: the pdf.js worker. With the bundled default it is a file of your own origin (<code>'self'</code>); with <code>configurePdf(&#123; workerSrc &#125;)</code> on another origin, allow that origin.</li>
	<li><code>connect-src</code>: the PDF itself when <code>src</code> is a URL, and the CMaps and standard fonts (fetched on demand: <code>'self'</code> for the bundled files, or the origin of the URLs you configured). Bytes passed as <code>src</code> need nothing.</li>
	<li><code>script-src 'wasm-unsafe-eval'</code>, only for PDFs with JPEG 2000 or JBIG2 images (pdf.js decodes them with WebAssembly). Without it those images are left out; everything else renders.</li>
</ul>
<p><code>tests/csp-pdf-345.spec.ts</code> opens a PDF in <code>/__csp-pdf</code> (served with <code>style-src 'self' 'nonce-…'</code>, <code>script-src 'self' 'nonce-…'</code> and <code>worker-src 'self' blob:</code>), renders pages with a rotated one, its text layer, links and annotations, outlines a region and highlights a quote, and fails on any violation other than SvelteKit's announcer (below).</p>

<h2>What Truss cannot fix</h2>
<ul>
	<li>SvelteKit's own <code>#svelte-announcer</code> live region is created with a <code>style</code> attribute by the framework after hydration, so a strict policy reports one <code>style-src-attr</code> violation from it, with no source file. It has no visible effect; the Truss CSP test allows exactly that one report (a page with a Monaco editor does not show it, see above).</li>
	<li>Nothing from Monaco itself: see the next section.</li>
	<li>A <code>style</code> prop you pass to a component, and any inline style inside your own snippets.</li>
</ul>

<h2>Check your own app</h2>
<p>Run your pages with <code>Content-Security-Policy-Report-Only</code> and listen for <code>securitypolicyviolation</code> events; this repository's <code>tests/csp-251.spec.ts</code> does that against <code>/__csp</code>, the test-only route that renders the components above with <code>style-src 'self' 'nonce-…'</code>, in a phone and a desktop viewport, and also checks that collapse, SplitPane sizes, DataTable columns and the rest still lay out.</p>
