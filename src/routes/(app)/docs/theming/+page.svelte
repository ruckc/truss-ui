<script lang="ts">
	import tokens from '../../../../docs/tokens.json';
	const groups = [...new Set(tokens.map((t) => t.group))];
	const isColor = (v?: string) => !!v && /^#|^rgb/.test(v);
</script>

<svelte:head><title>Theming · Truss UI</title></svelte:head>

<h1>Theming</h1>
<p class="doc-lede">Everything visual is a CSS custom property prefixed <code>--tr-</code>. Override any of them on <code>:root</code> (or on any element, to theme just that subtree) and every component follows.</p>
<p>To switch the whole look at once (shape, depth, type, states and motion as well as colour), use a ready-made theme with <code>data-truss-theme</code>: see <a href="/docs/themes/">Themes</a>.</p>

<h2>Change the brand colour</h2>
<p>Colours come in <em>roles</em> as Material 3 does: a strong colour, its text colour, a tonal container and the text on that container. Override the four to retheme primary:</p>
<pre><code>:root &#123;
  --tr-primary: #7c3aed;
  --tr-on-primary: #ffffff;
  --tr-primary-container: #ede9fe;
  --tr-on-primary-container: #2e1065;
&#125;

/* dark mode */
:root[data-theme='dark'] &#123;
  --tr-primary: #c4b5fd;
  --tr-on-primary: #2e1065;
  --tr-primary-container: #5b21b6;
  --tr-on-primary-container: #ede9fe;
&#125;</code></pre>
<p>If you follow the operating-system preference rather than <code>data-theme</code>, also set the dark values inside <code>@media (prefers-color-scheme: dark)</code>. In the library's own <code>tokens.css</code> the dark palette is written twice, once for each selector; a test (<code>tests-ssr/tokens.test.mjs</code>) fails if the two blocks differ, so edit both.</p>

<h2>Secondary colour</h2>
<p>A second accent sits beside primary for highlights, tags and calls to action. It has the same four roles, defined for light and dark, and every text pair meets 4.5:1:</p>
<pre><code>:root &#123;
  --tr-secondary: #006874;
  --tr-on-secondary: #ffffff;
  --tr-secondary-container: #9eeffd;
  --tr-on-secondary-container: #001f24;
&#125;</code></pre>

<h2>Accent colour</h2>
<p>A third role, Material 3's "tertiary", holds a brand highlight colour that is neither primary nor secondary. It has the same four roles, for light and dark, plus the optional <code>--tr-accent-text</code> for small text. Button, Badge, Tag, ToggleChip, ChipGroup and Callout take <code>intent="accent"</code>.</p>
<pre><code>:root &#123;
  --tr-accent: #8a3f7f;
  --tr-on-accent: #ffffff;
  --tr-accent-container: #ffd6f6;
  --tr-on-accent-container: #3a0035;
&#125;</code></pre>

<h2>Focus ring</h2>
<p>Keyboard focus is drawn with <code>--tr-focus-ring</code>, a two-tone <code>box-shadow</code> list: a 2px gap in <code>--tr-surface</code>, then a 2px solid band in <code>--tr-primary</code>. The band reaches at least <strong>3:1</strong> against the gap and against every surface level, in light and dark (WCAG 1.4.11 and 2.4.11), and the gap keeps the ring visible against a filled button of any intent, including one filled with the primary colour. The ring replaces the earlier 3px, 32% alpha ring, which measured about 1.6:1 on the surface (appearance change: the ring is now solid and 4px wide).</p>
<p>Because it is a shadow list, it composes with other shadows: <code>box-shadow: inset 0 -2px 0 var(--ring), var(--tr-focus-ring)</code> for a field, <code>box-shadow: var(--tr-elevation-3), var(--tr-focus-ring)</code> for a raised button. Where the outside of the element is clipped (menu items, scroll areas) use <code>--tr-focus-ring-inset</code>, the same two tones drawn inside the edge; do not write <code>inset var(--tr-focus-ring)</code>, which would inset only the first layer. In forced-colours mode both tokens switch to the system <code>Canvas</code> and <code>Highlight</code> colours and a <code>Highlight</code> outline is drawn on <code>:focus-visible</code>.</p>
<p>If you re-theme <code>--tr-primary</code> or the surfaces, keep the band at 3:1 or better against <code>--tr-surface</code> and the container levels.</p>

<h2>Text colour roles and contrast</h2>
<p>A brand colour is usually picked for fills: buttons, logos, focus rings. The same colour used as small text on a surface can fall below the 4.5:1 ratio WCAG AA requires. Two tokens separate the two jobs. Every intent has a text token: <code>--tr-primary-text</code>, <code>--tr-secondary-text</code>, <code>--tr-accent-text</code>, <code>--tr-success-text</code>, <code>--tr-warning-text</code> and <code>--tr-danger-text</code>. Each falls back to its fill (<code>--tr-primary</code>, <code>--tr-secondary</code>, <code>--tr-accent</code>, <code>--tr-success</code>, <code>--tr-warning</code>, <code>--tr-danger</code>), so nothing changes until you set them, and they colour only text: Link, Eyebrow, outlined Tag, outlined and minimal Button, the primary Text tone, the current-page NavLink, the checked SegmentedControl option, the hovered Breadcrumbs link, matched text in option lists (Select, Combobox, MultiSelect), the DataTable active-filter icon, selected Tab and Select options, and similar. Fills, borders and focus rings stay on the fill token.</p>
<p>They are unset by default, so text follows the fill colour everywhere, including on a subtree where you re-theme <code>--tr-primary</code>. Once you set a text token, set it per mode, in the same blocks as your fill colours (a value that works on light surfaces is usually too dark for dark mode).</p>
<h3>Required pairings</h3>
<p>Each text token must reach <strong>4.5:1</strong> on every one of these surface roles, in light and in dark:</p>
<ul>
	<li><code>--tr-surface</code></li>
	<li><code>--tr-surface-container-low</code></li>
	<li><code>--tr-surface-container</code></li>
	<li><code>--tr-surface-container-high</code></li>
	<li><code>--tr-surface-container-highest</code></li>
</ul>
<h3>A failing palette and its fix</h3>
<p>A brand orange <code>#BF3F08</code> works as a button fill but measures <strong>4.27:1</strong> as text on a <code>#E9E6DA</code> container surface, which fails AA. Keep the fill and darken only the text role, which gives 5.27:1 on the same surface:</p>
<pre><code>:root &#123;
  --tr-primary: #BF3F08;        /* fills stay on brand */
  --tr-primary-text: #A63806;   /* 5.27:1 on #E9E6DA */
&#125;</code></pre>
<h3>Check it at development time</h3>
<p>The repository ships a script that computes these ratios for light and dark, prints a table and exits non-zero on any failure. Run it against the built-in palette, or pass your own stylesheet containing the overrides:</p>
<pre><code>npm run check:contrast
node scripts/check-contrast.mjs src/theme.css</code></pre>
<p>Put <code>:root</code> overrides in the light scope and <code>:root[data-theme='dark']</code> (or a <code>prefers-color-scheme: dark</code> block) in the dark scope. The script resolves <code>var()</code> references, so overriding only <code>--tr-primary</code> is checked through <code>--tr-primary-text</code>. Colours must be hex.</p>

<h2>Display font</h2>
<p>Navbar, Badge, Tag and headings use <code>--tr-font-display</code>, which defaults to the body font so nothing changes until you set it. Pair it with tracking and case for a distinct brand voice without touching body text:</p>
<pre><code>:root &#123;
  --tr-font-display: 'Space Grotesk', var(--tr-font-sans);
  --tr-display-tracking: 0.04em;
  --tr-display-transform: uppercase;
&#125;</code></pre>
<p>Small labels (Tag, ToggleChip, NavLink, BottomNav, list lead-ins, Eyebrow) follow the display tokens too, so they match the classic look. If your display face or tracking is meant for titles only, keep them in the UI face with <code>--tr-chip-font</code>, <code>--tr-chip-tracking</code>, <code>--tr-chip-transform</code>, <code>--tr-nav-link-font</code> (and <code>-tracking</code>, <code>-transform</code>), <code>--tr-bottom-nav-font</code>, <code>--tr-list-lead-font</code> and <code>--tr-eyebrow-font</code>; the shipped themes do. Negative tracking closes word gaps in small text, so clamp it to sizes of 16px and up: <code>--tr-display-tracking: max(-0.03em, min(0px, (16px - 1em) * 100 - 2px))</code>.</p>

<h2>Type and spacing scales</h2>
<p>The dense UI sizes (<code>--tr-text-xs</code> to <code>-xl</code>) are fixed. For page headings there are three fluid sizes, <code>--tr-text-2xl</code>, <code>-3xl</code> and <code>-4xl</code>, built on <code>clamp()</code>, with matching <code>--tr-leading-tight</code>, <code>-snug</code> and <code>-normal</code>. Layout uses a 4px-based spacing scale, <code>--tr-space-1</code> to <code>--tr-space-12</code> (4px to 96px), plus <code>--tr-container-max</code> and <code>--tr-gutter</code> for page width and side padding.</p>

<h2>Tokens only, your own fonts</h2>
<p>The package splits its stylesheet in three so you can take only what you need. <code>styles.css</code> is all of them.</p>
<table class="api">
	<thead><tr><th>Import</th><th>Contains</th></tr></thead>
	<tbody>
		<tr><td><code>@ruckc/truss-ui/tokens.css</code></td><td>The <code>--tr-*</code> design tokens only.</td></tr>
		<tr><td><code>@ruckc/truss-ui/base.css</code></td><td>Element defaults (body font, colour and background, box-sizing), field primitives, and the visually-hidden helper. No fonts.</td></tr>
		<tr><td><code>@ruckc/truss-ui/fonts.css</code></td><td>The bundled Inter and JetBrains Mono variable fonts.</td></tr>
		<tr><td><code>@ruckc/truss-ui/styles.css</code></td><td>Fonts, tokens and base together.</td></tr>
	</tbody>
</table>
<p>To use your own typeface, import tokens and base, then point <code>--tr-font-sans</code> at it. No Truss font files are emitted:</p>
<pre><code>import '@ruckc/truss-ui/tokens.css';
import '@ruckc/truss-ui/base.css';

/* your CSS */
:root &#123; --tr-font-sans: 'Your Font', system-ui, sans-serif; &#125;</code></pre>

<h2>Density and shape</h2>
<pre><code>:root &#123;
  --tr-control-h: 28px;      /* default control height (32px) */
  --tr-radius-sm: 2px;       /* square it up */
  --tr-radius-md: 4px;
&#125;</code></pre>
<p>Inside an <a href="/docs/input-group/">InputGroup</a>, the <code>size</code> prop sets <code>--tr-control-h</code> locally, which is how every field in the group stays the same height.</p>

<h2>Density</h2>
<p>Set <code>data-density</code> to <code>compact</code>, <code>default</code> or <code>comfortable</code> on <code>&lt;html&gt;</code> (or pass <code>density</code> to <a href="/docs/shell/">Shell</a>, which sets it for you). Control heights, row heights, gaps and the body type scale all follow. Leaving it unset is the same as <code>default</code>.</p>
<table class="api">
	<thead><tr><th>Token</th><th>Compact</th><th>Default</th><th>Comfortable</th></tr></thead>
	<tbody>
		<tr><td><code>--tr-control-h-sm</code></td><td>20px</td><td>24px</td><td>28px</td></tr>
		<tr><td><code>--tr-control-h</code></td><td>26px</td><td>32px</td><td>40px</td></tr>
		<tr><td><code>--tr-control-h-lg</code></td><td>32px</td><td>40px</td><td>48px</td></tr>
		<tr><td><code>--tr-row-h</code></td><td>24px</td><td>32px</td><td>44px</td></tr>
		<tr><td><code>--tr-row-h-head</code></td><td>24px</td><td>28px</td><td>36px</td></tr>
		<tr><td><code>--tr-tree-row-h</code></td><td>22px</td><td>28px</td><td>36px</td></tr>
		<tr><td><code>--tr-gap</code></td><td>6px</td><td>8px</td><td>12px</td></tr>
		<tr><td><code>--tr-text-md</code></td><td>13px</td><td>14px</td><td>15px</td></tr>
	</tbody>
</table>
<p><code>--tr-row-h</code> is the table body row, <code>--tr-row-h-head</code> the table header row and <code>--tr-tree-row-h</code> a tree row; use them in your own lists so they follow density too. The attribute works on any element, so one region can differ from the rest of the page, and regions nest:</p>
<pre><code>&lt;html data-density="compact"&gt;
  ...
  &lt;section data-density="comfortable"&gt;a roomier region&lt;/section&gt;
&lt;/html&gt;</code></pre>
<p>A local override still wins: an <a href="/docs/input-group/">InputGroup</a> sets <code>--tr-control-h</code> from its own <code>size</code>, whatever the page density is.</p>

<h2>Touch targets</h2>
<p>Opt in with <code>data-touch-targets</code> on <code>&lt;html&gt;</code> (or any region), or pass <code>touchTargets</code> to <a href="/docs/shell/">Shell</a>. Under <code>@media (pointer: coarse)</code> it raises <code>--tr-control-h-sm</code>, <code>--tr-control-h</code>, <code>--tr-row-h</code>, <code>--tr-row-h-head</code> and <code>--tr-tree-row-h</code> to 44px and <code>--tr-control-h-lg</code> to 48px, whatever the density, including a <code>data-density</code> set on a nested element. With a mouse nothing changes. <code>data-touch-targets="off"</code> opts a region back out.</p>
<pre><code>&lt;html data-touch-targets&gt;</code></pre>

<h2>Remembering theme and density</h2>
<p>Pass <code>persistPrefs</code> to <a href="/docs/shell/">Shell</a> (<code>true</code>, or a string for the localStorage key; the default is <code>truss:prefs</code>). The saved <code>theme</code> and <code>density</code> are restored on mount and written on every change; a saved value wins over the prop's initial value, and unavailable storage is ignored. Bind <code>theme</code> and <code>density</code>, or use <code>toggleTheme()</code> and <code>setDensity()</code> from the Shell snippet argument.</p>
<p>Restoring on mount happens after first paint, which can flash the wrong theme. To avoid that, apply the saved values before paint with <code>prefsInitScript()</code>, which returns the source of a tiny script as a string. The library never injects markup itself; in SvelteKit put a placeholder in <code>app.html</code> and substitute it in the <code>handle</code> hook:</p>
<pre><code>&lt;!-- src/app.html, inside &lt;head&gt; --&gt;
%truss.prefs%

// src/hooks.server.ts
import &#123; prefsInitScript &#125; from '@ruckc/truss-ui';

export const handle = (&#123; event, resolve &#125;) =>
  resolve(event, &#123;
    transformPageChunk: (&#123; html &#125;) =>
      html.replace('%truss.prefs%', `&lt;script&gt;$&#123;prefsInitScript()&#125;&lt;/script&gt;`)
  &#125;);</code></pre>
<p>Without Shell, <code>readPrefs()</code>, <code>writePrefs(&#123; theme, density, trussTheme &#125;)</code>, <code>applyPrefs()</code> and <code>restorePrefs()</code> do the same jobs by hand, all with guarded storage access.</p>

<h2>Text size on touch screens</h2>
<p>iOS Safari zooms the page when a field with text smaller than 16px takes focus. <code>--tr-text-input-min</code> is the floor for the text of editable fields (Input, Textarea, NumberInput, the text inside Combobox, MultiSelect, TagInput, the date and time pickers, EditableText and the Select search box) and of the Select trigger beside them, so a row of controls stays one size. It is <code>0px</code> with a mouse and <code>16px</code> under <code>@media (pointer: coarse)</code>; field text is <code>max(inherited size, --tr-text-input-min)</code>, so the larger density sizes are untouched. Override it to change the floor, or set it to <code>0px</code> to opt out:</p>
<pre><code>:root &#123; --tr-text-input-min: 0px; &#125;</code></pre>

<h2>Syntax highlighting colours</h2>
<p>Code blocks rendered by <code>@ruckc/truss-markdown</code> (and so by the chat components) colour their tokens with thirteen <code>--tr-syntax-*</code> tokens, defined for light and dark with the other tokens: <code>keyword</code>, <code>string</code>, <code>number</code>, <code>comment</code>, <code>function</code>, <code>type</code>, <code>variable</code>, <code>constant</code>, <code>operator</code>, <code>punctuation</code>, <code>tag</code>, <code>attr</code> and <code>regexp</code>. Each reaches 4.5:1 on <code>--tr-surface</code> through <code>--tr-surface-container-high</code> in both modes, and <code>npm run check:contrast</code> verifies them. If you override one, keep that ratio on the code block fill (<code>--tr-surface-container</code>).</p>
<pre><code>:root &#123; --tr-syntax-keyword: #5a46c8; &#125;
:root[data-theme='dark'] &#123; --tr-syntax-keyword: #c7bdff; &#125;</code></pre>

<h2>Chart palette</h2>
<p>Charts use eight categorical series colours, <code>--trc-s1</code> … <code>--trc-s8</code>, in a fixed order that is never cycled. The default set is validated for colour-blind separation in both modes. Colour follows the <em>series</em>, not its rank, so hiding a series never repaints the others.</p>

<h2>Token reference</h2>
{#each groups as g (g)}
	<h3>{g}</h3>
	<table class="api">
		<thead><tr><th>Token</th><th>Light</th><th>Dark</th></tr></thead>
		<tbody>
			{#each tokens.filter((t) => t.group === g) as t (t.name)}
				<tr>
					<td><code>{t.name}</code></td>
					<td>{#if isColor(t.light)}<span class="sw" style:background={t.light}></span>{/if}<code>{t.light}</code></td>
					<td>{#if t.dark}{#if isColor(t.dark)}<span class="sw" style:background={t.dark}></span>{/if}<code>{t.dark}</code>{:else}<span class="same">same</span>{/if}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/each}

<style>
	.sw { display: inline-block; width: 14px; height: 14px; margin-right: 8px; vertical-align: -2px; border: 1px solid var(--tr-outline); border-radius: 3px; }
	.same { color: var(--tr-on-surface-variant); }
</style>
