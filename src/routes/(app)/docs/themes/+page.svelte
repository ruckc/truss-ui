<script lang="ts">
	import { Button, Badge, Input, Tabs, Switch, Card, SegmentedControl } from '@ruckc/truss-ui';
	import hooks from '../../../../docs/theme-hooks.json';
	import { docThemes, themeLabel } from '../../../../docs/themes';

	const groups = [...new Set(hooks.map((h) => h.group))];
	const tabs = [{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Runs' }, { id: 'c', label: 'Alerts' }];
</script>

<svelte:head><title>Themes · Truss UI</title></svelte:head>

<h1>Themes</h1>
<p class="doc-lede">A theme restyles every component at once: shape, depth, type, states, motion and chart colours. It is a plain stylesheet selected with one attribute, <code>data-truss-theme</code>, on <code>&lt;html&gt;</code> or on any element. <strong>classic</strong>, the look on the rest of this site, is the default and needs nothing at all. Pick a theme in the top bar to preview it across the whole site.</p>

<h2>Preview</h2>
<p>Each panel below is its own <code>data-truss-theme</code> subtree, so every theme is shown side by side on one page, in the current light or dark mode. A theme subtree is isolated from the theme around it: pick another theme in the top bar and the Classic panel still shows classic.</p>
<div class="previews">
	{#each docThemes as name (name)}
		<section class="preview tr-root" data-truss-theme={name} aria-label={themeLabel(name)}>
			<h3>{themeLabel(name)}</h3>
			<div class="row">
				<Button>Save</Button>
				<Button variant="tonal">Import</Button>
				<Button variant="outlined" intent="neutral">Cancel</Button>
				<Badge intent="success" dot>Healthy</Badge>
			</div>
			<Input label="Pipeline name" value="orders-sync" />
			<Switch label="Pause after failures" checked />
			<Tabs {tabs} value="a" />
			<SegmentedControl options={[{ value: 'd', label: 'Day' }, { value: 'w', label: 'Week' }, { value: 'm', label: 'Month' }]} value="w" label="Range" />
			<Card>A card on this theme's surfaces.</Card>
		</section>
	{/each}
</div>

<h2 id="architectural">Architectural</h2>
<p><strong>Structure is the ornament.</strong> The interface is drawn like the frame it is named after: hierarchy comes from type and 1px rules instead of fills. Corners are drafted at 2, 3 and 4px and nothing is a pill (badges, avatars, the switch and count bubbles go square). Depth is a 1px plate with a hard 0, 2, 4 or 8px projection rather than a blurred shadow, so cards read as ruled plates on a tinted ground and menus and dialogs as sheets laid on top. The ink-blue primary does the work; a single International Orange signal marks what is selected, focused or live: the focus ring, the selected table and tree row edge, the active tab underline and the highlighted menu item. Motion is 70 to 120ms on one exact curve with no overshoot, and a pressed button moves 1px down instead of shrinking.</p>
<ul>
	<li><strong>Fonts</strong> (<code>themes/architectural-fonts.css</code>): Archivo (wide, wdth 112 at weight 780) for page titles, stat values and dialog titles; Geist for everything you read; IBM Plex Mono for the labels that measure and identify: table headers, badges, KPI labels and navigation headings are mono, uppercase and tracked, and breadcrumbs are mono as a path.</li>
	<li><strong>Density</strong>: controls keep the 1.x heights; table rows grow to 36px (28px compact, 48px comfortable).</li>
	<li><strong>Colour</strong>: neutrals on hue 256 with a near-even lightness step between surface levels. Fields sit on the surface with an outline border and focus to a 1px signal edge.</li>
</ul>

<h2 id="tactile">Tactile</h2>
<p><strong>Depth you can almost touch.</strong> Surfaces are material, not paint: raised cards sit on a sage-mineral canvas and cast soft, layered shadows tinted by the deep-teal primary, with a hairline edge and a lit top edge. Fields, tab and segmented tracks, switch tracks and progress bars sink in; the selected tab or segment rises out of its track as a pill that slides to the new choice on a spring. Every pressable is a pill at least 36px tall that gives a little under the finger and springs back; dialogs and drawers rise on a softer spring, menus pop. The top bar and sidebar float as rounded glass panels (opaque under reduced transparency), and the selected table row is a rounded band. Dark mode is warm umber rather than blue-black.</p>
<ul>
	<li><strong>Type:</strong> Fraunces (variable, SOFT axis at full) for page titles, dialog titles and numbers; Figtree for the interface; DM Mono for code. All three ship in <code>themes/tactile-fonts.css</code>.</li>
	<li><strong>Scale:</strong> radii 10 / 14 / 20px, fields 12px, dialogs 26px; controls 28 / 36 / 44px and 44px table rows at the default density, 24 / 30 / 36px and 32px rows when compact, where the material stays.</li>
	<li><strong>Motion:</strong> a <code>linear()</code> spring with about 8% overshoot settling in 620ms; with reduced motion every spring becomes a plain ease and travel collapses to fades.</li>
	<li><strong>Charts:</strong> a teal-led series palette and teal sequential and teal-to-rose diverging scales.</li>
</ul>

<h2>Use a theme</h2>
<pre><code>@import '@ruckc/truss-ui/styles.css';
@import '@ruckc/truss-ui/themes/tactile.css';        /* the theme: tokens and hooks */
@import '@ruckc/truss-ui/themes/tactile-fonts.css';  /* optional: its bundled fonts */</code></pre>
<pre><code>&lt;html data-truss-theme="tactile"&gt;           &lt;!-- the whole app --&gt;
&lt;section data-truss-theme="tactile"&gt;        &lt;!-- or one subtree --&gt;</code></pre>
<p>A theme is independent of light and dark (<code>data-theme</code>), density (<code>data-density</code>), <code>prefers-contrast</code>, forced colours and reduced motion or transparency: every combination works. The stylesheets are plain CSS with no runtime style injection, so a strict nonce-only Content Security Policy keeps working.</p>
<p>To switch from script, <code>setTrussTheme(name)</code> sets the attribute (<code>null</code> removes it, which is classic) and <code>trussTheme(el)</code> reads the theme in effect. To remember the choice, <code>writePrefs(&#123; trussTheme: 'tactile' &#125;)</code> stores it with the light/dark and density preferences, <code>applyPrefs</code> and <code>restorePrefs</code> apply it, and <code>prefsInitScript()</code> applies it before first paint (see <a href="/docs/theming/">Theming</a>). The server markup never depends on the theme, so there is no hydration mismatch.</p>
<p>Every name in <code>TRUSS_THEMES</code> has a stylesheet. An unknown name, and <code>classic</code>, render the default look.</p>

<h2>Fonts</h2>
<p>A theme may use its own typefaces. <code>themes/&lt;name&gt;-fonts.css</code> declares them as self-hosted, Latin-subset, variable woff2 files under the SIL Open Font License, exactly like the core <code>fonts.css</code>: the <code>url()</code> paths are relative, so your bundler hashes and serves the files as part of your own build and nothing is fetched from a CDN. Import it after the theme, or leave it out and the theme's font stacks fall back to system fonts. The licence of every family ships next to its files.</p>

<h2>The themes</h2>
<h3>Expressive</h3>
<p><code>data-truss-theme="expressive"</code>: a data console with a pulse. One saturated hue, hot magenta, owns the key moments (the primary action, the current route, the selected row, the headline number) on plum-tinted neutrals; green, amber and vermilion keep their own lanes for status. Every pressable is a pill, corners are soft (8, 14 and 22px, dialogs 32px), elevations are plum-tinted (dark adds a hairline top highlight), and primary moments carry a brand glow: the filled primary button sweeps from magenta to a rose sheen, the focus ring adds an 18px glow around its 3:1 band, the current sidebar item lifts on a magenta shadow. Motion uses a <code>linear()</code> spring with a slight overshoot over 420ms of travel, collapsed under reduced motion; on load, line charts draw in, the page header and the KPI tiles rise in 70ms apart and the tiles count up to their values (announced at their final values), and a highlight sweeps across a filled button on hover. Toasts are drawn inverse, dark on a light page and light on a dark one: <code>--tr-toast-color-scheme</code> flips the toast's <code>color-scheme</code>, so every colour inside it, its buttons and focus ring included, comes from the other scheme.</p>
<ul>
	<li><strong>Type.</strong> Bricolage Grotesque, a variable grotesk with optical sizes, sets titles, stat values and dialog titles large and tight; Instrument Sans carries the dense UI; JetBrains Mono (the core mono) sets code and chart ticks. <code>themes/expressive-fonts.css</code> bundles the first two.</li>
	<li><strong>Density.</strong> Bigger controls (28, 36 and 44px) and airy 52px table rows by default; compact brings rows to 38px and controls to 30px.</li>
	<li><strong>Charts.</strong> A dashed grid, mono ticks, a glowing line over an area that fades to the baseline, and a magenta-led series palette. <code>&lt;StatTile featured&gt;</code> becomes a hero card with two soft radial glows.</li>
	<li><strong>Status.</strong> Badge dots glow; a running status pulses, except under reduced motion. A large avatar wears the brand gradient and a ring.</li>
	<li><strong>Glass.</strong> The navbar and sidebar are translucent with a blur, and turn opaque under reduced transparency.</li>
	<li><strong>Colour syntax.</strong> Every colour, the chart palettes included, is written once in OKLCH with <code>light-dark()</code>. Canvas-drawn components (DensityChart, Map) and the code editors resolve tokens through the browser where they draw, so they follow the theme in both schemes, on <code>&lt;html&gt;</code> or a subtree. On wide-gamut screens the magenta reaches further at the same lightness.</li>
</ul>

<h2>Precedence</h2>
<ul>
	<li><strong>A theme beats the base tokens, whatever the stylesheet order.</strong> Theme rules are written <code>:is(:root, :root *)[data-truss-theme='name'][data-truss-theme]</code>, specificity (0,3,0), above every rule in <code>tokens.css</code> (the dark palette is (0,2,0)). No <code>!important</code> anywhere.</li>
	<li><strong>Light and dark.</strong> A theme writes each colour once with <code>light-dark(light, dark)</code>, which follows <code>color-scheme</code>: <code>data-theme</code> and the operating-system preference keep working, on <code>&lt;html&gt;</code> and inside a themed subtree.</li>
	<li><strong>Density.</strong> A theme that changes control or row sizes states them for the default scale and again for <code>compact</code> (and <code>comfortable</code> if it differs), with selectors that cover a density set on the theme element, around it, or inside it. Touch targets (<code>data-touch-targets</code>) always win: their rules carry id specificity.</li>
	<li><strong>Reduced motion, forced colours.</strong> These rules in <code>tokens.css</code> also apply to every theme element, after the theme's own values, so a theme cannot undo them. A theme sets its travel speed with <code>--tr-dur-travel</code> (never <code>--tr-dur-move</code>), and reduced motion still collapses it.</li>
	<li><strong>Reduced transparency.</strong> Glass chrome (<code>--tr-chrome-bg</code> with <code>--tr-chrome-backdrop</code>) switches to <code>--tr-chrome-bg-opaque</code> and drops the blur.</li>
	<li><strong>Subtrees.</strong> Tokens built from other tokens (the focus ring, the elevations, the display font, motion durations) are re-derived on every theme element, so a themed subtree uses its own values; its text and type re-base too. Your own overrides on <code>:root</code> still apply to classic at the top level; to tweak a theme, use the same theme selector after its stylesheet.</li>
	<li><strong>Nesting themes.</strong> Every theme element starts from classic, whatever it sits in: each hook goes back to undefined and each base token a theme may set (palette, radii, type, elevation, motion, density sizes, chart palettes) back to its classic value, in light and dark, then the theme applies its own. So a Classic subtree inside a Tactile page renders classic, and Expressive inside Architectural renders Expressive. The reset has specificity 0: it only replaces inherited values, so a theme on <code>&lt;html&gt;</code> renders exactly as before, and density, touch targets, reduced motion and forced colours still apply inside nested themes. One consequence: your own overrides on an ancestor (such as <code>:root &#123; --tr-primary: … &#125;</code>) do not reach into a nested theme element; target that element instead.</li>
</ul>

<h2 id="chrome-clearance">Content under the app bar</h2>
<p><code>--tr-chrome-clearance</code> is the distance from the top of the viewport (or of a Shell) to the bottom of the top chrome. It is for content placed against that top edge, which a floating bar covers: a full-bleed map or hero at <code>position: fixed</code> or <code>absolute</code>, <code>top: 0</code>, or a page with a sticky Navbar and no Shell. Content laid out normally in Shell's or AppShell's <code>main</code> already starts below the header and needs no inset; do not apply it there.</p>
<ul>
	<li><strong>Without a Shell</strong> it is <code>calc(var(--tr-chrome-inset, 0px) + var(--tr-navbar-h))</code>: 58px in Tactile (<code>--tr-chrome-inset: 10px</code>), the bar's 48px in a theme without a floating bar. It is resolved on <code>:root</code> and on the outermost theme element, so an override of <code>--tr-navbar-h</code> or <code>--tr-chrome-inset</code> must be set there (on <code>:root</code>, or on the element that carries <code>data-truss-theme</code>) for the clearance to follow; one set on a descendant does not change it.</li>
	<li><strong>Inside a Shell with a header</strong> (so in every <code>AppShell</code>) it is the header's measured height, margins included: the bar, its inset, and AppShell's <code>navRow</code> with its inset, following the row as it changes. The measurement runs once the page is hydrated: on the first server-rendered paint it is the calc above, without the nav row.</li>
	<li><strong>Nested themes</strong> inherit it: it describes the page's chrome, so a Classic subtree on a Tactile page reads 58px, and any theme inside a Shell reads the Shell's value.</li>
	<li><strong>Theme islands</strong>: outside a Shell, a themed subtree with no theme element above it (an island on an unthemed page) derives its own value from its own theme; one inside another theme element inherits that one's.</li>
	<li><strong>Nested Shells</strong>: inside a Shell inside another, the nearest Shell's header wins.</li>
</ul>
<p>Read it, do not set it. With <code>@ruckc/truss-ol</code>, a full-bleed map under the bar keeps its toolbar clear of it in every theme:</p>
<pre><code>.full-bleed-map &#123; position: fixed; inset: 0; --trm-inset-top: var(--tr-chrome-clearance); &#125;</code></pre>

<h2>Write a theme</h2>
<p>A theme sets base tokens (<code>--tr-primary</code>, the surfaces, <code>--tr-radius-*</code>, <code>--tr-elevation-1..4</code>, fonts, motion) and <em>hooks</em>. Hooks are optional custom properties the library leaves undefined: each component reads them with its classic value as the fallback, so they change nothing until a theme sets them, and a subtree that re-themes a base token still restyles the component as before.</p>
<pre><code>/* themes/acme.css */
:is(:root, :root *)[data-truss-theme='acme'][data-truss-theme] &#123;
  --tr-primary: light-dark(#7c3aed, #c4b5fd);
  --tr-on-primary: light-dark(#ffffff, #2e1065);
  --tr-radius-button: var(--tr-radius-pill);   /* pill buttons */
  --tr-radius-badge: 2px;                      /* square badges */
  --tr-label-font: var(--tr-font-mono);        /* mono micro-labels */
  --tr-label-transform: uppercase;
  --tr-label-tracking: 0.08em;
  --tr-ease-spring: linear(0, 0.6 20%, 1.08 45%, 0.98 70%, 1);
  --tr-control-h: 36px;                        /* the default density scale */
&#125;
/* compact: on, around or inside a compact element. A rule that reaches inside the theme
   element goes in @scope … to ([data-truss-theme]), so it stops at a nested theme;
   :scope plus the scope selector keeps the rule above the theme's own block. */
@scope (:is(:root, :root *)[data-truss-theme='acme'][data-truss-theme]) to ([data-truss-theme]) &#123;
  :scope:is(:root, :root *)[data-truss-theme='acme'][data-truss-theme]:is([data-density='compact'], [data-density='compact'] *),
  :scope:is(:root, :root *)[data-truss-theme='acme'][data-truss-theme] [data-density='compact'] &#123;
    --tr-control-h: 30px;
  &#125;
&#125;</code></pre>
<p>Keep every text pairing at 4.5:1 and the focus ring at 3:1, in light and dark. The library's tests run the accessibility and contrast checks per theme.</p>

<h2>Hook reference</h2>
<p>Every hook, the value components use when it is unset (the classic look), and the components that read it.</p>
{#each groups as g (g)}
	<h3>{g}</h3>
	<table class="api">
		<thead><tr><th>Hook</th><th>Default</th><th>Read by</th></tr></thead>
		<tbody>
			{#each hooks.filter((x) => x.group === g) as x (x.name)}
				<tr>
					<td><code>{x.name}</code><div class="about">{x.about}</div></td>
					<td><code>{x.default}</code></td>
					<td>{x.readers.join(', ')}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/each}
<p>The chart palettes are the existing chart tokens: <code>--trc-s1</code> … <code>--trc-s8</code> (series), <code>--trc-seq-1..7</code> and <code>--trc-div-1..7</code> (scales). A theme sets them like any token.</p>

<style>
	.previews { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 16px; margin: 12px 0 24px; }
	.preview { display: grid; gap: 12px; align-content: start; padding: 16px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-card, var(--tr-radius-md)); }
	.preview h3 { margin: 0; font-size: var(--tr-text-lg); }
	.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
	.about { margin-top: 4px; color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
