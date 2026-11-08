<svelte:head><title>Packages · Truss UI</title></svelte:head>

<h1>Packages</h1>
<p class="lede">Truss UI is a small family of npm packages. They share one set of design tokens, so charts, graphs and maps retheme with the rest of your app.</p>

<table class="api">
	<thead><tr><th>Package</th><th>What it is</th><th>Dependencies</th></tr></thead>
	<tbody>
		<tr><td><code>@ruckc/truss-ui</code></td><td>The core: tokens, fonts, icons and ~90 components.</td><td>peer: <code>svelte</code></td></tr>
		<tr><td><code>@ruckc/truss-chart</code></td><td>Line and (stacked) area, bar, donut, histogram, scatter and sparkline charts, plus stat tiles, in plain SVG.</td><td>peer: <code>svelte</code></td></tr>
		<tr><td><code>@ruckc/truss-graph</code></td><td>A node/edge editor and read-only explorer: custom node components, five edge routers, layered, force and radial layouts.</td><td>peers: <code>svelte</code>, <code>@ruckc/truss-ui</code></td></tr>
		<tr><td><code>@ruckc/truss-ol</code></td><td>An OpenLayers map styled by the tokens.</td><td>peers: <code>svelte</code>, <code>@ruckc/truss-ui</code>, <code>ol</code></td></tr>
		<tr><td><code>@ruckc/truss-code</code></td><td>A Monaco code editor, read-only code blocks and diff views (static, multi-file and editable), themed from the tokens.</td><td>peers: <code>svelte</code>, <code>@ruckc/truss-ui</code>, <code>monaco-editor</code></td></tr>
		<tr><td><code>@ruckc/truss-markdown</code></td><td>A safe Markdown renderer: a typed AST drawn with Svelte elements, with syntax-highlighted code blocks.</td><td>peers: <code>svelte</code>, <code>@ruckc/truss-ui</code></td></tr>
		<tr><td><code>@ruckc/truss-chat</code></td><td>Chat building blocks: thread, messages, tool calls, composer, status line and a question form.</td><td>peers: <code>svelte</code>, <code>@ruckc/truss-ui</code>; depends on <code>@ruckc/truss-markdown</code></td></tr>
	</tbody>
</table>

<h2>Charts · <code>@ruckc/truss-chart</code></h2>
<p>Import the palette once, then use the components. Charts are responsive (they fill their container's width), keyboard-readable, and every one has a <strong>Table</strong> toggle showing the underlying values.</p>
<pre><code>import '@ruckc/truss-chart/charts.css';
import &#123; LineChart, BarChart, DonutChart, Histogram, ScatterChart, Sparkline, StatTile, ColorScale, gradientFrom &#125; from '@ruckc/truss-chart';</code></pre>
<pre><code>&lt;LineChart title="Traffic" &#123;x&#125; series=&#123;[&#123; name: 'Requests', values &#125;]&#125; /&gt;
&lt;BarChart categories=&#123;['Q1','Q2']&#125; &#123;series&#125; stacked="percent" horizontal showValues /&gt;
&lt;Histogram values=&#123;latencies&#125; bins=&#123;30&#125; bind:range /&gt;
&lt;LineChart &#123;x&#125; &#123;series&#125; area stacked="percent" /&gt;
&lt;ScatterChart &#123;points&#125; xLabel="CPU" yLabel="Latency" /&gt;
&lt;StatTile label="Requests" value=&#123;12840&#125; delta=&#123;0.12&#125; spark=&#123;trend&#125; /&gt;</code></pre>
<pre><code>&lt;LineChart &#123;x&#125; &#123;series&#125; band=&#123;&#123; lo, hi, label: 'Forecast range' &#125;&#125; referenceLines=&#123;[&#123; value: 0, label: 'Break-even' &#125;]&#125; xFormat=&#123;(d) =&gt; `Day $&#123;d&#125;`&#125; yScale="log" height="fill" /&gt;
&lt;StatTile size="sm" label="Errors" value=&#123;12&#125; /&gt;
&lt;div style="width: 320px; height: 140px"&gt;&lt;StatTile size="auto" label="Errors" value=&#123;12&#125; /&gt;&lt;/div&gt;</code></pre>
<ul>
	<li><strong>Filling a container.</strong> <code>height="fill"</code> works on <code>LineChart</code>, <code>BarChart</code>, <code>Histogram</code>, <code>ScatterChart</code>, <code>DonutChart</code> and <code>DensityChart</code>. The plot is sized to its parent (the parent's height minus the title, legend and padding) through a ResizeObserver, so <strong>the parent needs a definite height</strong>, such as <code>height: 360px</code> or a grid or flex track with a fixed size; a parent with <code>height: auto</code> collapses to the 120px minimum. For dashboard tiles: <code>&lt;div style="height: 320px"&gt;&lt;BarChart height="fill" &#123;categories&#125; &#123;series&#125; /&gt;&lt;/div&gt;</code>. <code>DonutChart</code> also takes a numeric <code>height</code> (the diameter in px, overriding <code>size</code>); with <code>"fill"</code> the donut is a circle that fits both the container's height and its width. A horizontal <code>BarChart</code> still grows to fit its categories.</li>
	<li><strong>LineChart extras.</strong> <code>band</code> is one chart-level <code>&#123; lo, hi, color?, label? &#125;</code> envelope (arrays aligned to <code>x</code>, <code>null</code> leaves a gap) drawn behind the lines, widening the y-domain and listed in the tooltip and table. <code>referenceLines</code> draws emphasised labelled horizontal lines (also in the domain, the accessible name and the table view). <code>zeroBaseline</code> only guarantees 0 is inside the y-domain; it draws no line. <code>xFormat</code> mirrors <code>yFormat</code> for ticks, tooltip and table. <code>xScale</code>/<code>yScale="log"</code> use base-10 axes with ticks at powers of 10; values at or below 0 are ignored (dropped on x, treated as missing on y), <code>stacked</code> is ignored on a log y axis, and a log x axis is ignored for dates.</li>
	<li><strong>StatTile size.</strong> <code>size="sm"</code> uses the <code>--tr-text-xl</code> value size and tighter padding. Set <code>--trc-stat-value-size</code> on the tile or any ancestor to choose the value size directly (default 28px); no <code>:global</code> override is needed. <code>size="auto"</code> makes the tile a width-based size container: the value size (<code>clamp(20px, 11cqi, 56px)</code>), padding and gap follow the tile's width, and the tile fills its parent's height (a grid cell of any height works; it never collapses because height is not contained). <code>--trc-stat-value-size</code> still overrides the value size.</li>
	<li>Up to eight series, in a fixed colour order that never cycles. Past eight, fold the tail into “Other”.</li>
	<li>To colour a series yourself, set <code>color</code> on it (any CSS colour or <code>var(--…)</code>). This bypasses the validated palette, so check contrast and distinguishability yourself. To retheme a palette slot for every chart inside one element instead, override <code>--trc-sN</code> on a wrapper element.</li>
	<li><code>BarChart</code> draws labelled reference lines with <code>reference=&#123;&#123; value: 200, label: 'Target' &#125;&#125;</code> (or an array of them; they extend the value axis so they are always in view) and takes <code>details</code>, one string per category, shown in the tooltip and as a Details column in the table view. For pre-binned counts, use <code>BarChart</code> with <code>categories</code>; <code>Histogram</code> is for binning raw values.</li>
	<li>Continuous scales (heatmaps, choropleths) use the sequential and diverging ramps: <code>--trc-seq-1..7</code> (one hue, lightness monotonic from low to high) and <code>--trc-div-1..7</code> (blue to a neutral midpoint <code>--trc-div-4</code> to orange, colour-blind-safe poles), both with dark-mode values. <code>gradientFrom('sequential' | 'diverging', direction?)</code> builds a CSS <code>linear-gradient</code> from the tokens, and <code>&lt;ColorScale caption="Error rate" low="0%" high="40+%" palette="diverging" mid="20%" /&gt;</code> draws the legend (a <code>role="img"</code> named "Error rate: 0% to 40+%"; pass <code>vertical</code> for a bottom-to-top bar). To draw your own ramp so the legend matches your marks, pass <code>stops=&#123;['#f5f5f5', '#3b82f6', '#0b1f4d']&#125;</code> (colours or <code>var(--token)</code>, evenly spaced from low to high; built into a gradient that follows <code>vertical</code>) or <code>gradient="linear-gradient(to right, ...)"</code> for any CSS gradient, written in the direction you want. Precedence: <code>gradient</code>, then <code>stops</code> (two or more), then <code>palette</code>. The labels, caption and accessible name are unchanged.</li>
	<li>One value axis only: never dual-axis. Two measures of different scale belong in two charts.</li>
	<li>Lines are 2px, marks are thin, gridlines recede, and adjacent fills are separated by a 2px gap.</li>
</ul>

<h2>Graph · <code>@ruckc/truss-graph</code></h2>
<pre><code>import &#123; Graph, autoLayout, forceLayout, radialLayout, routeEdge &#125; from '@ruckc/truss-graph';</code></pre>
<pre><code>&lt;Graph bind:nodes bind:edges edgeType="avoid" minimap nodeTypes=&#123;&#123; decision &#125;&#125; &#123;edgeLabel&#125; /&gt;</code></pre>
<h3>Custom node components</h3>
<p>Register a snippet per <code>node.type</code>. It receives <code>&#123; node, selected, dragging, update &#125;</code> and draws the whole node. Mark interactive regions with the <code>nodrag</code> class so dragging a slider or input inside a node doesn't drag the node.</p>
<h3>Ports</h3>
<p>Nodes get an input on one side and an output on the other by default. Declare <code>ports: [&#123; id, side, kind, label &#125;]</code> for any number of named ports on any side; edges pick them with <code>fromPort</code> / <code>toPort</code>.</p>
<h3>Edge routing</h3>
<table class="api">
	<thead><tr><th><code>edgeType</code></th><th>Behaviour</th></tr></thead>
	<tbody>
		<tr><td>bezier</td><td>A smooth curve leaving and entering each port perpendicular to its side.</td></tr>
		<tr><td>straight</td><td>A direct line.</td></tr>
		<tr><td>step</td><td>Orthogonal segments with sharp corners.</td></tr>
		<tr><td>smoothstep</td><td>Orthogonal segments with rounded corners.</td></tr>
		<tr><td>avoid</td><td>Orthogonal routing that steers around other nodes (A* over a visibility grid, penalising bends), falling back to <code>step</code> if boxed in.</td></tr>
	</tbody>
</table>
<p>Set it for the whole graph with <code>edgeType</code>, or per edge with <code>edge.type</code>.</p>
<h3>Explorer mode</h3>
<p>Set <code>editable=&#123;false&#125;</code> for a read-only viewer: arrow keys move between neighbouring nodes instead of moving them. Choose a <code>layout</code> (<code>layered</code>, <code>force</code> or <code>radial</code>; the pure <code>forceLayout</code> and <code>radialLayout</code> functions are exported too), give nodes a <code>shape</code> (<code>rect</code>, <code>circle</code>, <code>diamond</code>) and show a <code>legend</code> whose edge kinds toggle visibility. Through <code>bind:this</code> the graph exposes <code>zoomTo(id)</code>, <code>center()</code>, <code>highlight(id, 'up' | 'down' | 'both')</code>, <code>clearHighlight()</code>, <code>collapse(id)</code> and <code>expand(id)</code>. Large graphs (hundreds to a thousand nodes) cull off-screen nodes and edges and simplify nodes when zoomed far out.</p>
<pre><code>&lt;Graph bind:this=&#123;g&#125; &#123;nodes&#125; &#123;edges&#125; editable=&#123;false&#125; layout="force" legend minimap /&gt;
&lt;Button onclick=&#123;() =&gt; g.highlight('orders', 'down')&#125;&gt;Downstream&lt;/Button&gt;</code></pre>
<h3>Node callbacks</h3>
<p><code>onnodeclick(node, event)</code>, <code>onnodedblclick(node, event)</code>, <code>onnodehover(node | null)</code> and <code>onnodecontextmenu(node, event)</code> report interaction without changing it: selection, dragging, connecting and read-only traversal work as before. A click fires after the selection has updated; the click that ends a drag, and clicks on ports, collapse badges and controls inside custom nodes (inputs, buttons, links, <code>.nodrag</code>) are not node clicks. A double-click delivers two clicks and then <code>onnodedblclick</code> (the graph has no double-click action of its own). From the keyboard, <kbd>Enter</kbd> on a focused node reports a click and then toggles its collapse; call <code>event.preventDefault()</code> in the handler to keep the collapse from happening. <kbd>ContextMenu</kbd> or <kbd>Shift</kbd>+<kbd>F10</kbd> reports <code>onnodecontextmenu</code> once, and the native menu is suppressed while the callback is set.</p>
<h3>Colours</h3>
<p>Give a node a <code>category</code> (an index from 0 into the chart categorical palette, 8 slots that wrap) or any CSS <code>color</code>. The colour wins over <code>kind</code>, and <code>color</code> wins over <code>category</code>. The palette is <code>--trc-s1</code> to <code>--trc-s8</code> when the charts stylesheet is loaded and built-in light and dark values otherwise, so the graph needs no charts CSS. With <code>legend</code>, each category in use gets a row named by the <code>categories</code> prop (<code>['Table', 'View']</code>, else "Category N"); <code>legend=&#123;&#123; categories: false &#125;&#125;</code> hides those rows. Nodes with a custom <code>color</code> are not listed.</p>
<h3>Incremental layout</h3>
<p>The pure layouts take <code>pin</code>, a list of node ids: <code>autoLayout(nodes, edges, &#123; pin &#125;)</code>, <code>forceLayout(...)</code> and <code>radialLayout(...)</code> return pinned nodes exactly where they were and place every other node near the neighbours it is connected to (next column for layered, outward from its neighbour for radial, starting beside it and relaxing for force), without overlapping anything. They stay deterministic. On the component, <code>g.layout(&#123; pin &#125;)</code> does the same through the chosen <code>layout</code> and leaves the viewport alone; <code>g.layout()</code> still re-runs everything and fits. For "expand neighbours": add the nodes and edges, then call <code>g.layout(&#123; pin: previousIds &#125;)</code>.</p>
<pre><code>&lt;Graph bind:this=&#123;g&#125; bind:nodes bind:edges layout="force" legend &#123;categories&#125; onnodedblclick=&#123;expand&#125; /&gt;
async function expand(n) &#123;
  const pin = nodes.map((x) =&gt; x.id);
  nodes = [...nodes, ...fresh]; edges = [...edges, ...links];
  await tick();
  g.layout(&#123; pin &#125;);
&#125;</code></pre>
<h3>Overlays inside nodes</h3>
<p>A <code>HoverCard</code> or <code>Popover</code> (<code>fixed</code>) in a node body is positioned against the page, not the zoomed canvas: the graph lifts it into an overlay layer outside the transformed canvas, keeps it at its natural size, and re-places it while you pan or zoom. Give such popovers an <code>anchor</code>. Pointer, wheel and key events inside the lifted card do not reach the graph.</p>

<h2>Map · <code>@ruckc/truss-ol</code></h2>
<p>OpenLayers is a peer dependency, so you control its version, and it is loaded lazily in the browser.</p>
<pre><code>npm install @ruckc/truss-ol ol</code></pre>
<pre><code>import &#123; Map &#125; from '@ruckc/truss-ol';
&lt;Map &#123;markers&#125; &#123;geojson&#125; basemap="none" bind:selected bind:center bind:zoom height=&#123;420&#125; /&gt;</code></pre>
<p>Marker, line and polygon colours are read from the tokens at runtime and re-read when the theme changes. The <code>none</code> basemap draws a themed graticule and works offline; <code>osm</code> and custom XYZ tile URLs are dimmed and tinted in dark mode.</p>

<h3>Controls on your own map</h3>
<p>If your app already owns an OpenLayers <code>ol/Map</code>, the same token-styled chrome is available as standalone components that take it as a <code>map</code> prop. Place them inside the element that holds the map (it needs <code>position: relative</code>); each sits in a corner set by <code>position</code> (<code>top-left</code>, <code>top-right</code>, <code>bottom-left</code>, <code>bottom-right</code> or <code>none</code> to place it yourself). They follow view changes, including <code>map.setView</code>, and remove every listener when unmounted.</p>
<pre><code>import &#123; ZoomControl, Compass, ScaleBar, Attribution &#125; from '@ruckc/truss-ol';
&lt;div class="holder"&gt;
  &lt;div bind:this=&#123;el&#125; class="map"&gt;&lt;/div&gt;
  &lt;ZoomControl &#123;map&#125; reveal="proximity" showFit /&gt;
  &lt;Compass &#123;map&#125; bind:headingUp headingControl /&gt;
  &lt;ScaleBar &#123;map&#125; units=&#123;['metric', 'imperial']&#125; /&gt;
  &lt;Attribution &#123;map&#125; /&gt;
&lt;/div&gt;</code></pre>
<ul>
	<li><code>ZoomControl</code>: zoom in and out (<code>delta</code>, <code>duration</code>), disabled at the view's zoom limits, plus an optional fit button (<code>showFit</code>, fitting <code>extent</code> or the projection extent). <code>reveal="proximity"</code> shows the buttons only while the pointer is within <code>distance</code> px of them or a button has keyboard focus, and hides them entirely when the primary pointer is a touch screen.</li>
	<li><code>Compass</code>: the needle turns with the view rotation; a click animates back to north-up the short way round. <code>headingUp</code> (bindable) rotates the map to follow the direction the device faces, using <code>deviceorientationabsolute</code> (and <code>webkitCompassHeading</code> on iOS). It only reads the orientation sensor on the device and sends nothing anywhere. Where the platform asks for permission (iOS Safari, secure pages only), the prompt needs a user gesture, so turn it on from a click: <code>headingControl</code> adds a toggle button for that. If permission is refused, or the device has no orientation API, <code>headingUp</code> switches itself back to <code>false</code> and <code>onstatus</code> receives <code>'denied'</code> or <code>'unavailable'</code> (<code>'active'</code> when following, <code>'off'</code> otherwise).</li>
	<li><code>ScaleBar</code>: one bar per unit system in <code>units</code> (<code>'metric'</code>, <code>'imperial'</code>), no wider than <code>maxWidth</code> px. Lengths are 1, 2 or 5 times a power of ten, or ¼ and ½, in km or m and mi or ft.</li>
	<li><code>Attribution</code>: the attributions of the map's visible layer sources, as the source supplies them (links work, as in OpenLayers' own control), styled like the rest of the chrome.</li>
</ul>

<h2>Code · <code>@ruckc/truss-code</code></h2>
<p>Monaco is a peer dependency (<code>^0.57.0</code>), so you control its version. It is imported lazily in the browser; server rendering only ever draws a skeleton (the editors) or plain text (the code block), and the diff views render their whole table on the server.</p>
<pre><code>npm install @ruckc/truss-code monaco-editor</code></pre>
<pre><code>import &#123; CodeEditor, CodeBlock, DiffView, DiffFiles, DiffEditor &#125; from '@ruckc/truss-code';</code></pre>

<h3>CodeEditor</h3>
<pre><code>&lt;CodeEditor bind:value=&#123;text&#125; path="query.sql" &#123;markers&#125; &#123;completions&#125; minimap height="fill"
  onsave=&#123;(v) =&gt; save(v)&#125; onrun=&#123;(v) =&gt; run(v)&#125; /&gt;</code></pre>
<ul>
	<li><strong>One model per <code>path</code>.</strong> Change <code>path</code> and <code>bind:value</code> together to switch tabs: each path keeps its own text, undo history, cursor and scroll position. <code>language</code> defaults to the language of the path's extension (<code>plaintext</code> when unknown).</li>
	<li><strong>Shortcuts and truss hotkeys.</strong> While the editor has focus, <code>mod+s</code> calls <code>onsave(value)</code> and <code>mod+enter</code> calls <code>onrun(value)</code>. They are matched with the same <code>matches()</code> as <code>hotkeys</code> (so <code>mod</code> is Cmd on Apple platforms and Ctrl elsewhere), the event is cancelled and stopped before it reaches Monaco's keybindings or the window, and so an app-level <code>hotkeys.register('mod+s', ..., &#123; allowInInput: true &#125;)</code> does not fire a second time. With focus anywhere else, the app's hotkeys handle those keys. A key is claimed only while its callback is set: without <code>onrun</code> Monaco keeps "insert line below" (it stops that event itself, so an app <code>mod+enter</code> hotkey does not fire inside the editor either), and without <code>onsave</code> the key reaches the app's hotkey or the browser's own save.</li>
	<li><strong>SQL dialects.</strong> <code>dialect</code> (<code>'standard' | 'postgres' | 'mysql' | 'sqlite' | 'mssql'</code>) picks the tokenizer for <code>language="sql"</code>, in <code>CodeEditor</code> and <code>CodeBlock</code>. Monaco 0.57 ships <code>sql</code> (Transact-SQL flavoured, so it serves <code>mssql</code> and <code>standard</code>), <code>pgsql</code> (<code>postgres</code>) and <code>mysql</code>. SQLite has no Monaco language, so it is registered on first use as <code>truss-sqlite</code>: Monaco's SQL definition plus the SQLite keywords (<code>PRAGMA</code>, <code>AUTOINCREMENT</code>, <code>WITHOUT ROWID</code>, ...). The dialect is ignored for other languages, and <code>.pgsql</code> and <code>.psql</code> files are detected as <code>pgsql</code>.</li>
	<li><strong>JSON schema.</strong> <code>schema</code> takes a schema object, or the URL of one (fetched by the JSON worker, so the server must allow CORS), and turns on schema diagnostics, completion and hover for <code>language="json"</code>. It is registered on the model's own URI (<code>fileMatch</code>), so two editors with different schemas, or two tabs, never see each other's, and it is removed when the prop changes or the editor unmounts. Inline schemas get a unique id; models sharing one URL share one entry.</li>
	<li><strong>TypeScript.</strong> <code>typescript=&#123;&#123; compilerOptions, extraLibs: [&#123; content, filePath &#125;] &#125;&#125;</code> configures Monaco's TypeScript service for this editor. Defaults: target and module <code>ESNext</code>, <code>NodeJs</code> resolution, <code>strict</code>, <code>allowNonTsExtensions</code>, <code>noEmit</code>; your options are merged over them. The service is global: several editors' options are merged (the most recently mounted wins a conflict) and Monaco's own options return when the last one unmounts; extra libs are removed with the editor that added them. Pass the same <code>filePath</code> from only one editor at a time.</li>
	<li><strong>Hovers and suggestions.</strong> Monaco draws its hover and suggest widgets itself, inside the editor, so they cannot be swapped for the Svelte <code>Tooltip</code>. They are themed to match the truss <code>Popover</code> exactly: the <code>--tr-surface-container-low</code> fill, a 1px <code>--tr-outline-variant</code> border, <code>--tr-radius-md</code>, <code>--tr-elevation-2</code> and the <code>--tr-font-sans</code> / <code>--tr-text-sm</code> type, through the Monaco theme colours (<code>editorHoverWidget.*</code>, <code>editorSuggestWidget.*</code>, with the fill checked for contrast by <code>check:contrast</code>) and scoped CSS on the widgets. The Popover look was chosen over the inverse Tooltip bubble because these widgets hold rich, interactive content (links, code, actions, a keyboard-driven list), which the Tooltip's <code>pointer-events: none</code> bubble cannot. A real <code>Tooltip</code> would be possible only for diagnostics, through a hover provider that suppresses Monaco's hover and drives an overlay from mouse positions; it would lose Monaco's hover merging, keyboard access, screen-reader announcement and the "peek" actions, and duplicate its positioning, so it was not done.</li>
	<li><strong>Diagnostics.</strong> <code>markers</code> is a list of <code>&#123; line, col, endLine?, endCol?, severity: 'error' | 'warning' | 'info' | 'hint', message, source?, code? &#125;</code> (1-based). They belong to the current path and clear when it changes.</li>
	<li><strong>Completions.</strong> <code>completions(&#123; value, language, path, line, col, word, prefix &#125;)</code> returns (or resolves to) <code>&#123; label, insertText?, kind?, detail?, documentation?, sortText?, snippet? &#125;[]</code>, for example the tables and columns of a schema. It only serves this editor.</li>
	<li><strong>Options.</strong> <code>readonly</code>, <code>minimap</code>, <code>lineNumbers</code>, <code>wordWrap</code> and <code>height</code> (a number, a CSS length, or <code>"fill"</code>, which needs a parent with a definite height) cover the common cases; <code>options</code> passes any Monaco construction option and wins over the props. <code>onready(editor, monaco)</code> hands you the instance. The quick-fix lightbulb is off by default (Monaco gives it no accessible name); turn it on with <code>options=&#123;&#123; lightbulb: &#123; enabled: 'on' &#125; &#125;&#125;</code>.</li>
	<li><strong>Theme.</strong> Light and dark follow <code>data-theme</code> (or the OS) and the font size and line height follow the density tokens (<code>--tr-text-md</code>, <code>--tr-leading-normal</code>), live. The syntax colours are the shared <code>--tr-syntax-*</code> tokens (keyword, string, number, comment, function, type, variable, constant, operator, punctuation, tag, attr, regexp); any token that is not defined falls back to the chart categorical palette (<code>--trc-s1</code> to <code>--trc-s8</code>, with built-in values when the charts stylesheet is not loaded), nudged toward black or white until every colour reaches 4.5:1 on the editor background, the current line, the selection and the diff backgrounds, so a re-branded palette stays readable. <code>npm run check:contrast</code> builds this editor palette from the same tokens, in light and dark, and checks every Monaco theme text colour against those backgrounds (and the hover and suggest widgets' fill). Monaco themes are global: with several editors under different token scopes, the last one to change wins.</li>
	<li><strong>Accessibility.</strong> The editor is a named group with the focus ring on its frame. <code>screenReader="on"</code> forces Monaco's screen-reader mode (the default <code>"auto"</code> follows the operating system). Monaco traps <kbd>Tab</kbd> for indentation: press <kbd>Ctrl</kbd>+<kbd>M</kbd> to make Tab move focus, and again to switch back. The hint is also exposed to assistive technology through <code>aria-describedby</code>.</li>
</ul>

<h3>Setup: Vite, SSR and workers</h3>
<ul>
	<li><strong>Vite and SvelteKit (adapter-node and adapter-static).</strong> Nothing to configure; both were verified. For adapter-node, a throwaway SvelteKit 3 app with <code>@sveltejs/adapter-node</code> 6 (the release for Kit 3), <code>monaco-editor</code> 0.57 and the packed tarballs of <code>@ruckc/truss-ui</code> and <code>@ruckc/truss-code</code> was built with a stock <code>sveltekit(&#123; adapter: adapter() &#125;)</code> and no other Vite or Svelte configuration, then run with <code>node build</code>. The server rendered the editor skeleton, the unhighlighted code block text and the whole diff table with no errors; in Chromium the editor became interactive (typing updated it), the code block coloured its tokens and the page logged no console, page or failed-request errors. The package wires Monaco's web workers itself with Vite's <code>?worker</code> imports, so the editor, JSON, CSS, HTML and TypeScript workers are separate files fetched only when that language is in use. Nothing runs during SSR or prerendering.</li>
	<li><strong>Another bundler.</strong> Set <code>globalThis.MonacoEnvironment = &#123; getWorker(id, label) &#123; ... &#125; &#125;</code> before the first editor mounts; the package leaves an existing one alone.</li>
	<li><strong>If the import fails</strong> (offline, blocked chunk) the editor shows an error and the next mount tries again. <code>CodeBlock</code> and <code>DiffView</code> stay readable as plain text.</li>
	<li><strong>Language services.</strong> Monarch tokenizers (SQL, Python, YAML, Markdown, CSS, TypeScript, ...) load on demand per language. JSON and HTML get Monaco's own services. The TypeScript service runs with the defaults above; use the <code>typescript</code> prop for compiler options and extra libs.</li>
</ul>

<h3>Bundle impact</h3>
<p>Measured on this site's production build. Everything below sits behind a dynamic import, so pages that never mount a code component pay nothing, and a page that only shows <code>DiffView</code> or <code>CodeBlock</code> without a language does not load Monaco at all.</p>
<table class="api">
	<thead><tr><th>Piece</th><th>Minified</th><th>Gzip</th><th>Loaded</th></tr></thead>
	<tbody>
		<tr><td>Monaco core and features</td><td>about 3.9 MB (two chunks)</td><td>about 1.0 MB</td><td>on the first editor, diff editor, highlighted block or highlighted diff</td></tr>
		<tr><td>Editor worker</td><td>0.3 MB</td><td>90 kB</td><td>with the first editor</td></tr>
		<tr><td>JSON, CSS, HTML workers</td><td>0.4 / 1.1 / 0.7 MB</td><td>125 / 240 / 190 kB</td><td>only when that language is used</td></tr>
		<tr><td>TypeScript worker</td><td>6.8 MB</td><td>1.4 MB</td><td>only for TypeScript or JavaScript</td></tr>
		<tr><td><code>@ruckc/truss-code</code> itself (editors, diff, patch parser)</td><td>about 95 kB of unminified source</td><td>about 28 kB</td><td>with the components (tree-shaken per import)</td></tr>
	</tbody>
</table>

<h3>CodeBlock</h3>
<pre><code>&lt;CodeBlock language="sql" lineNumbers code=&#123;sql&#125; /&gt;</code></pre>
<p>A read-only block coloured with Monaco's tokenizers and the same palette as the editor. It is rendered with ordinary elements (never injected HTML), shows plain text on the server and until the tokenizer is ready, and is a focusable, named region so long lines can be scrolled from the keyboard.</p>

<h3>DiffView</h3>
<pre><code>&lt;DiffView old=&#123;before&#125; new=&#123;after&#125; path="src/app.ts" bind:layout persist="diff-layout" /&gt;
&lt;DiffView patch=&#123;gitDiffOutput&#125; /&gt;</code></pre>
<ul>
	<li><strong>Layouts.</strong> <code>unified</code> and <code>split</code>, switched by the built-in toggle (or <code>bind:layout</code>); <code>persist</code> is a localStorage key that remembers the choice. Both panes of the split layout sit in one scroll container, so they scroll together and blank filler cells keep the rows aligned.</li>
	<li><strong>Not colour alone.</strong> Every added or removed line carries a <code>+</code> or <code>&minus;</code> in the gutter and a visually hidden "added:" or "removed:" for screen readers. Changes are announced as "Change 2 of 5: 1 line removed, 2 lines added".</li>
	<li><strong>Granularity.</strong> <code>granularity</code> marks changed words (default), single characters or nothing inside a replaced line; lines with too little in common are left alone. <code>ignoreWhitespace</code> and <code>ignoreCase</code> compare lines loosely (ignoring whitespace also ignores CRLF versus LF and a missing final newline).</li>
	<li><strong>Collapsed regions.</strong> Unchanged runs beyond <code>context</code> lines fold into "Expand N lines" (with 20 more lines from either edge for long ones). <code>collapse=&#123;false&#125;</code> shows everything.</li>
	<li><strong>Navigation.</strong> With the diff focused, <kbd>n</kbd> and <kbd>p</kbd> (or <kbd>F7</kbd> and <kbd>Shift</kbd>+<kbd>F7</kbd>) move between changes, and there are buttons in the toolbar. Through <code>bind:this</code> it exposes <code>next()</code>, <code>prev()</code> and <code>goto(n | 'first' | 'last')</code>; <code>onedge('next' | 'prev')</code> fires past the last or first change.</li>
	<li><strong>Patch input.</strong> <code>patch</code> takes <code>git diff</code> output (renames, mode changes, CRLF, "\ No newline at end of file", quoted unicode paths, binary files). Only the lines the patch contains are known, so the gaps between its hunks are labelled but cannot be expanded. <code>parsePatch</code>, <code>diffLines</code>, <code>toHunks</code>, <code>unifiedPatch</code> and the other pure helpers are exported if you need the data without the component.</li>
	<li><strong>Review hooks.</strong> <code>annotations</code> (<code>&#123; line, side? &#125;</code> plus your own fields) render your <code>annotation</code> snippet under their line, and <code>lineActions</code> renders a snippet beside each line number (for an "add comment" button).</li>
	<li><strong>Syntax colours.</strong> Set <code>path</code> or <code>language</code> to colour the code with the editor palette. The old and new files are tokenized as whole documents, so a multi-line comment is coloured on every line. <code>highlight=&#123;false&#125;</code> keeps Monaco out of the page.</li>
	<li><strong>Large diffs.</strong> Above <code>maxLines</code> (default 20 000 lines in total) a placeholder with "Show anyway" is shown. The line diff is a Myers diff with common prefix and suffix trimmed, so a 10 000 line file with a few edits is computed in milliseconds; the whole table is rendered, so very large changed regions are not virtualized.</li>
</ul>

<h3>DiffFiles</h3>
<pre><code>&lt;DiffFiles files=&#123;[&#123; path: 'src/a.ts', old, new &#125;, &#123; path: 'b.ts', oldPath: 'a2.ts', status: 'renamed', old, new &#125;]&#125; bind:viewed persist="diff-layout" /&gt;
&lt;DiffFiles patch=&#123;wholeGitDiff&#125; /&gt;</code></pre>
<p>A changed-files tree (the Truss <code>Tree</code> with status letters) beside one section per file: a status badge, the old path for renames, +/&minus; counts, a collapse button and a "Viewed" checkbox (which collapses the file and is counted in the header; <code>bind:viewed</code> and <code>bind:collapsed</code> hold the paths). Picking a file in the tree opens and scrolls to it. <kbd>n</kbd> and <kbd>p</kbd> continue across files: past the last change of one file the next file with changes takes focus, skipping collapsed and unchanged files; from the header or the tree they jump to the first or last change.</p>

<h3>DiffEditor</h3>
<pre><code>&lt;DiffEditor original=&#123;before&#125; bind:modified path="src/app.ts" /&gt;</code></pre>
<p>Monaco's diff editor for views people edit: <code>modified</code> is bindable, <code>sideBySide</code>, <code>readonly</code>, <code>originalEditable</code> and <code>ignoreTrimWhitespace</code> map to Monaco's options and it shares the editor's theme, density and loading behaviour. Use <code>DiffView</code> for read-only lists of many files; it is much lighter.</p>

<h2>Markdown · <code>@ruckc/truss-markdown</code></h2>
<p>Renders Markdown without ever building an HTML string. A pure parser turns the text into a typed AST (paragraphs, headings, lists, tables, code blocks, quotes, rules, and text, strong, emphasis, strikethrough, inline code, links and line breaks) and Svelte components draw it, so every piece of text reaches the page as a text node. HTML in the source is shown as text. Links open only <code>http</code>, <code>https</code> and <code>mailto</code> addresses, in a new tab with <code>rel="noopener noreferrer"</code>; any other link is shown as plain text.</p>
<p>Supported GitHub-flavoured syntax: <strong>tables</strong> (a header row, a delimiter row with <code>:---</code>, <code>:---:</code> and <code>---:</code> alignment, and body rows; inline Markdown works in cells, <code>\|</code> is a literal pipe, short or long rows are padded or cut to the header width, and a table needs a blank line before it). A table renders as a real <code>&lt;table&gt;</code> with <code>&lt;th scope="col"&gt;</code> inside a labelled, keyboard-focusable region that scrolls sideways, so wide tables work in a narrow sidebar. Also <strong>strikethrough</strong> (<code>~~text~~</code> becomes <code>&lt;del&gt;</code>), <strong>autolinks</strong> (bare <code>https://</code>, <code>http://</code> and <code>www.</code> URLs, which follow the GitHub rules for trailing punctuation and unbalanced parentheses, and <code>&lt;https://...&gt;</code>; code is never autolinked), <strong>task list items</strong> (<code>- [ ]</code> and <code>- [x]</code> become disabled checkboxes named by their text) and <strong>images</strong> (<code>![alt](url)</code> shows the alt text as a safe link and never loads the image).</p>
<pre><code>npm install @ruckc/truss-markdown</code></pre>
<pre><code>import &#123; Markdown &#125; from '@ruckc/truss-markdown';
&lt;Markdown text=&#123;reply&#125; /&gt;</code></pre>
<p>Fenced code blocks are syntax highlighted by a small built-in tokenizer (JavaScript and TypeScript, JSX/TSX, JSON, Python, SQL, shell, HTML, XML and Svelte, CSS, YAML, diff, Go and Rust, with the usual aliases such as <code>ts</code>, <code>py</code>, <code>sh</code> and <code>yml</code>); other languages stay plain. Each block has a language label, a Copy button and a keyboard-focusable scroll region, and takes its colours from the <code>--tr-syntax-*</code> tokens. To use another highlighter or add your own chrome, pass snippet overrides; they receive plain data, never HTML:</p>
<pre><code>&lt;Markdown text=&#123;reply&#125; &#123;code&#125; &#123;link&#125; /&gt;
&#123;#snippet code(&#123; lang, text &#125;)&#125;&lt;MyCodeBlock &#123;lang&#125; &#123;text&#125; /&gt;&#123;/snippet&#125;
&#123;#snippet link(&#123; href, children &#125;)&#125;&lt;a &#123;href&#125; onclick=&#123;route&#125;&gt;&#123;@render children()&#125;&lt;/a&gt;&#123;/snippet&#125;</code></pre>
<p>The parser and the tokenizer are exported too: <code>parseMarkdown(text)</code>, <code>parseInline(text)</code> and <code>isSafeUrl(url)</code>, plus the <code>BlockNode</code>, <code>InlineNode</code>, <code>ListItemNode</code> and <code>TableAlign</code> types. A table is <code>&#123; type: 'table', align, head, rows &#125;</code> where <code>head</code> is one list of inline nodes per column and each row is the same.</p>

<h2>Chat · <code>@ruckc/truss-chat</code></h2>
<p>The pieces of an agent or assistant conversation. It depends on <code>@ruckc/truss-markdown</code>, so assistant replies render as Markdown by default.</p>
<pre><code>npm install @ruckc/truss-chat</code></pre>
<pre><code>import &#123; ChatThread, ChatMessage, ToolCall, ChatStatus, ChatComposer, QuestionForm &#125; from '@ruckc/truss-chat';</code></pre>
<ul>
	<li><code>ChatThread</code>: a scrolling log that fills its container, follows the newest message while content streams in, stops following when the reader scrolls up and offers <em>Jump to latest</em>. A polite live region announces each finished reply once.</li>
	<li><code>ChatMessage</code>: a user bubble or full-width assistant prose, with <code>streaming</code>, a typing indicator, a <code>tools</code> slot, a <code>content</code> snippet to take over the body, and a streamed <code>reasoning</code> block that is hidden by default behind a Show/Hide reasoning button. <code>ChatThread</code> holds the thread-wide <code>showReasoning</code> setting (bindable; any message's button updates it) and <code>reasoningStorageKey</code> remembers it in <code>localStorage</code>. Reasoning is never announced, only the answer.</li>
	<li><code>ToolCall</code>: a row, or with <code>variant="chip"</code> a compact pill coloured by status (icon and accessible status text too) with a tooltip showing the status and a one-line input preview. Give it <code>input</code>, <code>output</code> and <code>error</code>: click or Enter opens a dialog (<code>details="dialog"</code>, above any modal drawer or sheet) or unfolds them inline (<code>details="inline"</code>), pretty-printed in scrollable monospace blocks with Copy buttons. <code>ToolCalls</code> wraps chips so they flow in a narrow sidebar or on a phone.</li>
	<li><code>ChatStatus</code>: "Thinking…" with a spinner, or an error (<code>role="alert"</code>).</li>
	<li><code>ChatComposer</code>: an auto-growing message box. Enter sends, Shift+Enter adds a newline, and it never sends while an IME composition is in progress.</li>
	<li><code>QuestionForm</code>: one question per page with a review step; see its page for mapping an ACP form elicitation onto it.</li>
</ul>

