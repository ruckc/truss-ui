<svelte:head><title>Testing · Truss UI</title></svelte:head>

<h1>Testing</h1>
<p class="lede">The suite exercises every component across the combinations of its optional features, in a real browser. It has already caught real bugs, from missing accessible names to a crash when identical tags were added, so it is part of how the library is built, not an afterthought.</p>

<h2>How it works</h2>
<ol>
	<li><strong>Specs</strong> (<code>src/harness/specs.ts</code>) list, for each component, every optional feature and the values it takes: variants, sizes, icons, loading, disabled, error, async, virtual, filterable…</li>
	<li><strong>Combinations</strong> are enumerated by <code>src/harness/combos.ts</code>: the <em>full</em> cartesian product when the space is small, otherwise an <em>all-pairs</em> cover (every pair of option values appears together at least once).</li>
	<li><strong>Builders</strong> (<code>src/harness/components.ts</code>) turn each symbolic combination into real props and snippets and mount it in a harness page. Switching component is a function call, not a navigation, so thousands of cases run in minutes.</li>
	<li><strong>Playwright Test</strong> drives real Chromium: real layout, focus, pointer and keyboard events.</li>
</ol>

<h2>What runs against every combination</h2>
<ul>
	<li>It mounts and renders, with no console errors and no Svelte warnings (enforced by a fixture on every test).</li>
	<li>An accessibility and structure audit: names, ARIA references, unique ids, no hidden focusables, no nested interactive controls, required state attributes.</li>
</ul>

<h2>Behavioural specs</h2>
<p>On top of the sweep, each family has specs that check the features actually <em>work</em> when combined: typing, keyboard maps, popovers, clamping and parsing, selection, async races, virtual windows, drag and resize, geometry of joined input groups, SVG validity of every chart, edge-routing that never crosses a node, and more. Pure helpers (date, time, duration and colour parsing; graph routing and layout) have table-driven unit tests.</p>

<h2>Run it</h2>
<pre><code>npm run test                      # everything
ONLY=Select,Combobox npm run test # selected components (matrix and behaviour)
npx playwright test tests/groups.spec.ts</code></pre>
<p>The dev server is started for you on port 5199. Set <code>PW_CHROMIUM</code> to use a specific browser binary and <code>PW_WORKERS</code> to change parallelism.</p>

<h2>Adding a component</h2>
<ol>
	<li>Add its options to <code>specs.ts</code> and a builder to <code>components.ts</code>. It is then covered by the matrix automatically.</li>
	<li>Add a behavioural spec for the features that need interaction.</li>
	<li>Run <code>npm run docs</code> to regenerate the API reference.</li>
</ol>
