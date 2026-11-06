<svelte:head><title>Utilities · Truss UI</title></svelte:head>

<h1>Utilities</h1>
<p class="lede">Plain functions exported alongside the components. They have no side effects (except <code>toasts</code>) and are covered by unit tests.</p>

<h2>Toasts</h2>
<pre><code>import &#123; toasts &#125; from '@ruckc/truss-ui';

toasts.success('Saved');                       // intent helpers: success, warning, danger
toasts.push('Queued', &#123; intent: 'primary', timeout: 8000 &#125;);   // timeout: 0 keeps it until dismissed
const id = toasts.danger('Build failed', 0);
toasts.dismiss(id);</code></pre>
<p>Mount <a href="/docs/toaster/">&lt;Toaster /&gt;</a> once in your root layout.</p>

<h2>Durations</h2>
<pre><code>import &#123; parseDuration, formatDuration &#125; from '@ruckc/truss-ui';

parseDuration('1h 30m');            // 5400
parseDuration('1:30');              // 5400   (h:mm)
parseDuration('PT1H30M');           // 5400   (ISO 8601)
parseDuration('90', ['m', 's']);    // 90     (a bare number uses the smallest enabled unit)
parseDuration('banana');            // null
formatDuration(5400, ['d', 'h', 'm']);   // '1h 30m'</code></pre>

<h2>Colour</h2>
<pre><code>import &#123; parseHex, toHex, contrast &#125; from '@ruckc/truss-ui';

parseHex('#1f5fbf');                        // &#123; r: 31, g: 95, b: 191, a: 1 &#125;
parseHex('#f008');                          // 4-digit shorthand with alpha
toHex(&#123; r: 255, g: 0, b: 0 &#125;, 0.5);        // '#ff000080'
contrast(rgbA, rgbB);                       // WCAG contrast ratio, 1–21</code></pre>

<h2>Graph</h2>
<pre><code>import &#123; autoLayout, routeEdge, portAnchor, defaultPorts &#125; from '@ruckc/truss-graph';

// Layered layout (cycle-safe); returns new nodes
nodes = autoLayout(nodes, edges, &#123; direction: 'LR', gapX: 90, gapY: 28 &#125;);

// The router behind &lt;Graph&gt;, usable on its own
const &#123; d, mid &#125; = routeEdge('avoid', a, b, obstacles);   // an SVG path and its midpoint</code></pre>

<h2>Dates and times (used by the pickers)</h2>
<p>Dates are <code>YYYY-MM-DD</code> strings and times are <code>HH:MM</code>, so they compare lexicographically. The pickers also accept typed forms such as <code>3/5/2026</code>, <code>2:30 pm</code>, <code>9a</code> and <code>1430</code>, normalising them on commit.</p>
