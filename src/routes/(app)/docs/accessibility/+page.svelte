<svelte:head><title>Accessibility · Truss UI</title></svelte:head>

<h1>Accessibility</h1>
<p class="doc-lede">Every component is keyboard-operable and exposes the right ARIA semantics. This is enforced by the test suite, which audits <em>every</em> enumerated combination of every component's options, not just the default.</p>

<h2>What is guaranteed</h2>
<ul>
	<li>Every interactive element has an accessible name. Label-less fields accept <code>ariaLabel</code>.</li>
	<li>ARIA references (<code>aria-labelledby</code>, <code>aria-describedby</code>, <code>aria-activedescendant</code>) resolve; ids are unique; there is no positive <code>tabindex</code>.</li>
	<li>Nothing focusable is hidden inside <code>aria-hidden</code>; no interactive control is nested in another.</li>
	<li>Required state attributes are present: <code>aria-valuenow</code> on sliders, <code>aria-checked</code> on custom radios, <code>aria-sort</code> on sortable headers, <code>aria-expanded</code> on disclosures.</li>
	<li>Errors are tied to their field with <code>aria-invalid</code> and <code>aria-describedby</code>; toasts use <code>role="status"</code> (<code>alert</code> for danger).</li>
	<li>Focus is always visible (a 3px glow ring) and returns to the trigger when a popover or menu closes.</li>
	<li>Motion respects <code>prefers-reduced-motion</code> (see <a href="#reduced-motion">Reduced motion</a>). Native <code>&lt;dialog&gt;</code> provides modal focus handling.</li>
	<li>Charts offer a <strong>Table</strong> view of every value, legend items that are real buttons, and keyboard readouts, so nothing depends on hover or colour alone.</li>
</ul>

<h2>Keyboard reference</h2>
<table class="api">
	<thead><tr><th>Component</th><th>Keys</th></tr></thead>
	<tbody>
		<tr><td>Select, Combobox, MultiSelect</td><td><kbd>↓</kbd> <kbd>↑</kbd> move · <kbd>Enter</kbd> choose · <kbd>Esc</kbd> close (and revert typed text) · <kbd>Home</kbd> <kbd>End</kbd> · typing filters · <kbd>Backspace</kbd> removes the last tag</td></tr>
		<tr><td>Menu, MenuButton, ContextMenu</td><td><kbd>↓</kbd> <kbd>↑</kbd> <kbd>Home</kbd> <kbd>End</kbd> move · <kbd>→</kbd> open submenu · <kbd>←</kbd> close it · <kbd>Esc</kbd> close · <kbd>Shift</kbd>+<kbd>F10</kbd> or the Menu key opens a context menu</td></tr>
		<tr><td>Calendar, DatePicker</td><td><kbd>←</kbd> <kbd>→</kbd> day · <kbd>↑</kbd> <kbd>↓</kbd> week · <kbd>Home</kbd> <kbd>End</kbd> week ends · <kbd>PgUp</kbd> <kbd>PgDn</kbd> month · <kbd>Shift</kbd>+<kbd>PgUp/PgDn</kbd> year · <kbd>Enter</kbd> select</td></tr>
		<tr><td>TimePicker</td><td>Type <code>2:30 pm</code> or <code>1430</code> · <kbd>↑</kbd> <kbd>↓</kbd> in the hour and minute lists</td></tr>
		<tr><td>Tabs</td><td><kbd>←</kbd> <kbd>→</kbd> move and activate (skipping disabled, wrapping) · <kbd>Home</kbd> <kbd>End</kbd> · document tabs: <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>←</kbd> <kbd>→</kbd> <kbd>Home</kbd> <kbd>End</kbd> reorder (announced) · <kbd>Delete</kbd> or <kbd>Ctrl</kbd>+<kbd>W</kbd> close · <kbd>Shift</kbd>+<kbd>F10</kbd> tab menu</td></tr>
		<tr><td>Toolbar</td><td>One tab stop · <kbd>←</kbd> <kbd>→</kbd> (<kbd>↑</kbd> <kbd>↓</kbd> when vertical) move between controls · <kbd>Home</kbd> <kbd>End</kbd> · text fields keep their own caret keys</td></tr>
		<tr><td>Accordion</td><td><kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd> between headers · <kbd>Enter</kbd>/<kbd>Space</kbd> toggle</td></tr>
		<tr><td>Tree</td><td><kbd>↑</kbd> <kbd>↓</kbd> <kbd>Home</kbd> <kbd>End</kbd> · <kbd>→</kbd> expand, then enter the first child · <kbd>←</kbd> collapse, then go to the parent · <kbd>Enter</kbd> select · <kbd>Space</kbd> toggle the checkbox</td></tr>
		<tr><td>Slider</td><td><kbd>←</kbd> <kbd>→</kbd> step · <kbd>PgUp</kbd> <kbd>PgDn</kbd> 10% · <kbd>Home</kbd> <kbd>End</kbd></td></tr>
		<tr><td>SplitPane, Shell aside</td><td>Focus the divider: <kbd>←</kbd> <kbd>→</kbd> (or <kbd>↑</kbd> <kbd>↓</kbd>) resize · <kbd>Shift</kbd> larger steps · <kbd>Home</kbd> <kbd>End</kbd> · <kbd>Enter</kbd> reset</td></tr>
		<tr><td>DataTable</td><td><kbd>↑</kbd> <kbd>↓</kbd> <kbd>PgUp</kbd> <kbd>PgDn</kbd> <kbd>Home</kbd> <kbd>End</kbd> across rows, including virtual ones · <kbd>→</kbd> <kbd>←</kbd> expand/collapse tree rows · <kbd>Enter</kbd> activate · <kbd>Shift</kbd>+<kbd>F10</kbd> on a heading opens its column menu</td></tr>
		<tr><td>Graph</td><td><kbd>←↑→↓</kbd> nudge selected nodes · <kbd>Shift</kbd> larger · <kbd>Delete</kbd> remove · <kbd>+</kbd> <kbd>−</kbd> zoom · <kbd>0</kbd> fit · <kbd>Esc</kbd> clear selection</td></tr>
		<tr><td>Charts</td><td>Focus the plot, then <kbd>←</kbd> <kbd>→</kbd> read each point; histogram bins: <kbd>Enter</kbd> select, <kbd>Shift</kbd>+<kbd>Enter</kbd> extend, <kbd>Esc</kbd> clear</td></tr>
		<tr><td>ColorPicker</td><td>Arrow keys move the saturation/brightness square (<kbd>Shift</kbd> for 10×) and nudge the hue and opacity rails</td></tr>
		<tr><td>Shell</td><td>A “Skip to content” link is the first focusable element</td></tr>
	</tbody>
</table>

<h2 id="reduced-motion">Reduced motion</h2>
<p>Under <code>prefers-reduced-motion: reduce</code> Truss removes <em>travel</em> and keeps everything else. Travel is movement across the screen: translate, scale, slide, expand, parallax, spring and bounce. These are what trigger vestibular symptoms. Opacity fades, colour changes and progress feedback are not, so they keep their normal durations.</p>
<table class="api">
	<thead><tr><th>Kind</th><th>Examples</th><th>Under reduced motion</th></tr></thead>
	<tbody>
		<tr><td>Travel</td><td>Dialog, Drawer, Popover and Toast entry; Accordion and Drawer expand; Sidebar width; Switch thumb; Slider bubble; map pan and zoom</td><td>The move is skipped (distance 0, duration about 0); the opacity fade of the same element still plays</td></tr>
		<tr><td>Fade</td><td>Tooltip, Lightbox and Popover opacity; hover colours; chat "thinking" pulse</td><td>Unchanged</td></tr>
		<tr><td>Progress</td><td>ProgressBar fill, Skeleton, Spinner, busy Button, spinning Icon</td><td>Still animate. Spinners rotate three times slower, Skeleton pulses instead of sweeping, and a determinate ProgressBar still moves</td></tr>
		<tr><td>Programmatic scrolling</td><td>TableOfContents links, Tabs scroll buttons, Scroller, Carousel</td><td>Jump instantly (<code>scroll-behavior: auto</code>)</td></tr>
	</tbody>
</table>
<p>This is done with tokens, not a blanket <code>!important</code> rule, so an app can change it. Components multiply their travel by <code>--tr-motion-distance</code> and use <code>--tr-dur-move</code> / <code>--tr-dur-move-fast</code> for the duration of moving properties; <code>--tr-spin-factor</code> scales spinner durations. Under reduced motion the tokens are:</p>
<pre><code>:root &#123;
  --tr-motion-distance: 0;      /* 1 normally */
  --tr-dur-move: 0.01ms;        /* var(--tr-dur) normally */
  --tr-dur-move-fast: 0.01ms;   /* var(--tr-dur-fast) normally */
  --tr-spin-factor: 3;          /* 1 normally */
&#125;</code></pre>
<p>To override, set the tokens in an ordinary rule that loads after the Truss stylesheet (no <code>!important</code> is needed). Keep the motion for everyone, or only for one region:</p>
<pre><code>@media (prefers-reduced-motion: reduce) &#123;
  .my-hero &#123; --tr-motion-distance: 1; --tr-dur-move: var(--tr-dur); &#125;
&#125;</code></pre>
<p>Script-driven motion follows the same preference. <code>prefersReducedMotion()</code> and <code>scrollBehavior()</code> (<code>'auto'</code> under reduced motion, else <code>'smooth'</code>) are exported for your own code, and the reactive <code>device.reducedMotion</code> flag is available in components.</p>

<h2>Notes for authors</h2>
<ul>
	<li>Give the <em>group</em> a label when using <a href="/docs/input-group/">InputGroup</a>; don't label the individual controls inside it.</li>
	<li>Icon-only buttons need <code>aria-label</code>. Icon-only <code>SegmentedControl</code> options fall back to their value, or take an <code>ariaLabel</code>.</li>
	<li>Don't rely on colour alone: intents pair colour with an icon or text (toasts, callouts, badges).</li>
</ul>
