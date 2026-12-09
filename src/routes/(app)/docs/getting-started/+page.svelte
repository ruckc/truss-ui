<svelte:head><title>Getting started · Truss UI</title></svelte:head>

<h1>Getting started</h1>
<p class="doc-lede">Truss UI is a Svelte 5 design system for SvelteKit apps. It borrows Material 3's tonal colour, surfaces and rounding and Blueprint's density, 32px controls and hairline structure, and implements them with its own tokens, components and icons. The core has no runtime dependencies besides Svelte.</p>

<h2>Install</h2>
<pre><code>npm install @ruckc/truss-ui</code></pre>
<p>Optional companions, each a separate package so you only pay for what you use:</p>
<pre><code>npm install @ruckc/truss-chart   # SVG charts            (no dependencies)
npm install @ruckc/truss-graph   # node/edge editor      (no dependencies)
npm install @ruckc/truss-ol ol   # OpenLayers map        (peer: ol)
npm install @ruckc/truss-markdown # safe Markdown + code highlighting (no dependencies)
npm install @ruckc/truss-chat    # chat thread, messages, composer (installs truss-markdown)</code></pre>
<p><code>@ruckc/truss-graph</code> and <code>@ruckc/truss-ol</code> use the core's buttons and tokens, so they list <code>@ruckc/truss-ui</code> as a peer dependency. All packages require Svelte 5.20 or newer.</p>

<h2>Add the styles</h2>
<p>Import the stylesheet once, in your root layout. It includes the design tokens, base styles and the bundled <strong>Inter</strong> and <strong>JetBrains Mono</strong> variable fonts (Latin subset). The font files are referenced by relative URL, so your app's own bundler hashes and serves them: nothing is fetched from a CDN.</p>
<pre><code>&lt;script lang="ts"&gt;
  import '@ruckc/truss-ui/styles.css';
  import &#123; Toaster, DialogHost &#125; from '@ruckc/truss-ui';
  let &#123; children &#125; = $props();
&lt;/script&gt;

&#123;@render children()&#125;
&lt;Toaster /&gt;
&lt;DialogHost /&gt;</code></pre>
<p>Prefer your own typeface? Import <code>@ruckc/truss-ui/tokens.css</code> and <code>@ruckc/truss-ui/base.css</code> instead of <code>styles.css</code> (tokens and element defaults, no fonts) and set <code>--tr-font-sans</code>. See <a href="/docs/theming/">Theming</a> for the full split.</p>

<h2>Use components</h2>
<pre><code>&lt;script lang="ts"&gt;
  import &#123; Button, Input, Select, DatePicker, toasts &#125; from '@ruckc/truss-ui';
  let name = $state('');
  let when = $state&lt;string&gt;();
&lt;/script&gt;

&lt;Input label="Name" bind:value=&#123;name&#125; /&gt;
&lt;DatePicker label="Due" bind:value=&#123;when&#125; /&gt;
&lt;Button onclick=&#123;() =&gt; toasts.success(`Saved $&#123;name&#125;`)&#125;&gt;Save&lt;/Button&gt;</code></pre>
<p>Values are plain strings, numbers and arrays; dates travel as <code>YYYY-MM-DD</code> and date-times as <code>YYYY-MM-DDTHH:MM</code> (local, no timezone), so they sort and serialise without surprises. Most components take <code>bind:value</code>; callbacks are ordinary <code>on…</code> props.</p>

<h2>Dark mode</h2>
<p>The theme follows the operating system. Force one with <code>data-theme</code> on <code>&lt;html&gt;</code>:</p>
<pre><code>document.documentElement.dataset.theme = 'dark';   // or 'light'; delete it to follow the OS</code></pre>
<p>The <a href="/docs/shell/">Shell</a> component manages this for you through <code>bind:theme</code>.</p>

<h2>Snippets, not slots</h2>
<p>Content props such as <code>children</code>, <code>header</code>, <code>footer</code>, <code>actions</code> and <code>cell</code> are Svelte 5 snippets:</p>
<pre><code>&lt;DataTable caption="Hosts" &#123;columns&#125; &#123;rows&#125; rowKey=&#123;(r) =&gt; r.id&#125;&gt;
  &#123;#snippet cell(row, col)&#125;
    &#123;#if col.key === 'status'&#125;&lt;Badge intent="success"&gt;&#123;row.status&#125;&lt;/Badge&gt;&#123;:else&#125;&#123;row[col.key]&#125;&#123;/if&#125;
  &#123;/snippet&#125;
&lt;/DataTable&gt;</code></pre>

<h2>Next</h2>
<ul>
	<li><a href="/docs/">Browse every component</a> with live playgrounds</li>
	<li><a href="/docs/theming/">Theming</a>: change the palette, density and shape</li>
	<li><a href="/docs/accessibility/">Accessibility</a>: keyboard maps and guarantees</li>
	<li><a href="/docs/content-security-policy/">Content Security Policy</a>: running without <code>style-src 'unsafe-inline'</code></li>
	<li><a href="/docs/localisation/">Localisation</a>: translate the built-in texts with <code>labels</code>, <code>configureLabels</code> and <code>setLabels</code></li>
	<li><a href="/docs/packages/">Charts, graph and map packages</a></li>
</ul>
