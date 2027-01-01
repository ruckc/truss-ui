<script lang="ts">
	import { Button, dialogs, toasts } from '#lib';

	async function demoAlert() {
		await dialogs.alert('Your changes were saved.');
	}
	async function demoConfirm() {
		const ok = await dialogs.confirm('Delete 3 files? This cannot be undone.', { title: 'Delete files', intent: 'danger', okLabel: 'Delete' });
		toasts.push(ok ? 'Deleted' : 'Kept', { intent: ok ? 'success' : 'primary', timeout: 2500 });
	}
	async function demoPrompt() {
		const name = await dialogs.prompt('Name the new project:', { label: 'Name', defaultValue: 'Untitled', validate: (v) => (v.trim() ? undefined : 'A name is required') });
		toasts.push(name === null ? 'Cancelled' : `Created “${name}”`, { timeout: 2500 });
	}
</script>

<svelte:head><title>Utilities · Truss UI</title></svelte:head>

<h1>Utilities</h1>
<p class="doc-lede">Plain functions exported alongside the components. They have no side effects (except <code>toasts</code> and <code>dialogs</code>) and are covered by unit tests.</p>

<h2>Visual viewport</h2>
<pre><code>import &#123; useVisualViewport &#125; from '@ruckc/truss-ui';

// in a component: keep the variables for as long as it lives
$effect(() => useVisualViewport());

// or as an attachment on any element (the deprecated use:useVisualViewport action form still works)
&lt;div &#123;@attach useVisualViewport&#125;>...&lt;/div>

.composer &#123; bottom: var(--tr-keyboard-inset, 0px); max-height: var(--tr-vvh, 100dvh); &#125;</code></pre>
<p>While at least one user is active the visual viewport is mirrored onto <code>:root</code>: <code>--tr-vvh</code> (its height), <code>--tr-vv-top</code> (its offset from the top of the layout viewport) and <code>--tr-keyboard-inset</code> (the px at the bottom hidden by the on-screen keyboard, <code>0px</code> without one). The tracking is ref-counted with Dialog, Drawer, FormDialog and BottomSheet, and the variables are removed when the last user releases. <code>useVisualViewport()</code> returns the release function (also available as <code>.destroy()</code>, so it works as an action). On the server, or without <code>visualViewport</code>, it does nothing, so read the variables with fallbacks.</p>

<h2>Toasts</h2>
<pre><code>import &#123; toasts &#125; from '@ruckc/truss-ui';

toasts.success('Saved');                       // intent helpers: success, warning, danger
toasts.push('Queued', &#123; intent: 'primary', timeout: 8000 &#125;);   // timeout: 0 keeps it until dismissed
const id = toasts.danger('Build failed', 0);
toasts.dismiss(id);

toasts.push('Message sent', &#123;
  action: &#123; label: 'View', run: () => openThread() &#125;   // a button; running it dismisses the toast
&#125;);

toasts.undoable(&#123;                              // runs now, then offers Undo
  message: 'Deleted 3 files',
  run: () => deleteFiles(ids),
  undo: () => restoreFiles(ids),
  timeout: 8000,                                 // default; undo is offered until the toast times out
&#125;);</code></pre>
<p>Toasts that have an action get a button before the Dismiss control. The button is keyboard reachable and its label is part of the announced message. Auto-dismiss pauses while the pointer is over a toast or focus is inside it, and resumes with the time that was left when both leave. <code>toasts.undoable()</code> returns the toast id.</p>
<p><code>run</code> and <code>undo</code> may return a Promise. While an async <code>run</code> is in flight the toast is already on screen with <code>aria-busy="true"</code>, a spinner in place of its icon and a disabled Undo button, and it does not time out; the <code>timeout</code> starts when <code>run</code> resolves. If <code>run</code> rejects the toast is replaced by a danger toast with the error message. Pressing Undo with an async <code>undo</code> keeps the toast busy until it settles and then dismisses it; if <code>undo</code> rejects, an error toast follows. <code>errorMessage</code> customises the error text, and <code>toasts.undoableAsync()</code> takes the same options and returns a promise of whether <code>run</code> succeeded. Synchronous callers behave exactly as before. An action's <code>run</code> passed to <code>toasts.push()</code> may be async in the same way.</p>
<pre><code>toasts.undoable(&#123;
  message: 'Deleted 3 files',
  run: () => api.deleteFiles(ids),                 // pending state until it settles
  undo: () => api.restoreFiles(ids),               // Undo is busy until it settles
  errorMessage: (e) => `Could not delete: $&#123;(e as Error).message&#125;`
&#125;);

const ok = await toasts.undoableAsync(&#123; message: 'Archived', run: archive, undo: unarchive &#125;);   // true, or false after the error toast</code></pre>
<p>Types: <code>Toast</code>, <code>ToastIntent</code> and <code>ToastAction</code> are exported.</p>
<p>Mount <a href="/docs/toaster/">&lt;Toaster /&gt;</a> once in your root layout.</p>

<h2>Dialogs</h2>
<p>Premade, promise-based replacements for the browser's <code>alert()</code>, <code>confirm()</code> and <code>prompt()</code>. Mount <a href="/docs/dialog-host/">&lt;DialogHost /&gt;</a> once in your root layout, then <code>await</code> them anywhere. Calls are queued and shown one at a time. Escape, the close button and a backdrop click all count as dismissing: <code>confirm</code> resolves <code>false</code> and <code>prompt</code> resolves <code>null</code>, just like the native versions.</p>
<pre><code>import &#123; dialogs &#125; from '@ruckc/truss-ui';

await dialogs.alert('Your changes were saved.');

if (await dialogs.confirm('Delete 3 files?', &#123; intent: 'danger', okLabel: 'Delete' &#125;)) &#123;
  // destructive confirmations focus Cancel, not Delete
&#125;

const name = await dialogs.prompt('Name the project:', &#123;
  label: 'Name',
  defaultValue: 'Untitled',
  validate: (v) => (v.trim() ? undefined : 'A name is required')   // return a message to keep the dialog open
&#125;);   // string, or null when dismissed</code></pre>
<p>To do the work before closing, pass <code>onconfirm</code> to <code>confirm</code> or <code>prompt</code> (which receives the value). It may return a Promise: the dialog stays open with the OK button busy, and Cancel, Escape, the close button and a backdrop click are disabled until it settles. If it throws or rejects, the dialog stays open and shows the error inline (<code>role="alert"</code>) so the user can retry or cancel. On success the dialog closes and the call resolves <code>true</code> (for <code>prompt</code>, the value). Without <code>onconfirm</code> nothing changes.</p>
<pre><code>const deleted = await dialogs.confirm('Delete 3 files?', &#123;
  intent: 'danger', okLabel: 'Delete',
  onconfirm: () => api.deleteFiles(ids)    // keeps the dialog open and busy; an error is shown inside it
&#125;);

const name = await dialogs.prompt('Rename the project:', &#123;
  label: 'Name',
  onconfirm: (value) => api.rename(value)
&#125;);</code></pre>
<p>Options: <code>title</code>, <code>intent</code> (<code>primary</code>, <code>warning</code>, <code>danger</code>), <code>okLabel</code>, <code>cancelLabel</code>; for prompts also <code>label</code>, <code>defaultValue</code>, <code>placeholder</code>, <code>type</code>, <code>multiline</code> and <code>validate</code>; for confirm and prompt <code>onconfirm</code>. <code>dialogs.clear()</code> dismisses everything pending.</p>
<div class="demo-row" style="display:flex;gap:8px;flex-wrap:wrap;margin:12px 0 24px">
	<Button variant="outlined" onclick={demoAlert}>alert()</Button>
	<Button variant="outlined" onclick={demoConfirm}>confirm()</Button>
	<Button variant="outlined" onclick={demoPrompt}>prompt()</Button>
</div>

<h2>Hotkeys and commands</h2>
<p>A single window <code>keydown</code> listener (installed with the first binding) drives every shortcut. <code>mod</code> means ⌘ on Apple platforms and Ctrl elsewhere; a space separates the steps of a sequence such as <code>g h</code>, which resets after a second or on a stray key. Shortcuts are ignored while the user types in an input, textarea, select or contenteditable element unless the binding sets <code>allowInInput</code>. Global bindings pause while a modal scope (the palette, the shortcut sheet) is on top. Binding the same combination twice in one scope logs a warning in development.</p>
<pre><code>import &#123; registerCommand, hotkeys &#125; from '@ruckc/truss-ui';

// a command: listed in the palette, and bound to its shortcut while registered
const off = registerCommand(&#123;
  id: 'go-home', label: 'Go to home', group: 'Navigate', keywords: ['start'],
  shortcut: 'g h', run: () => goto('/')
&#125;);
off();   // unregister (call it from onDestroy or an effect cleanup)

// a bare shortcut
hotkeys.register('mod+shift+p', () => togglePanel(), &#123; description: 'Toggle panel', group: 'View' &#125;);

// hold the global bindings while your own modal is open
const release = hotkeys.pushScope('my-modal');</code></pre>
<p>Mount <a href="/docs/command-palette/">&lt;CommandPalette /&gt;</a> (opens with <code>mod+k</code>) and <a href="/docs/shortcut-sheet/">&lt;ShortcutSheet /&gt;</a> (opens with <code>?</code>) once in your root layout. The palette fuzzy-filters the registered commands, lists recently run ones first, and can query async <code>providers</code> for extra results such as search hits. It is a combobox over a listbox, and announces the result count through a polite live region.</p>
<pre><code>&lt;CommandPalette providers=&#123;[&#123;
  id: 'docs', label: 'Documents',
  search: async (q, signal) => (await find(q, signal)).map((d) => (&#123; id: d.id, label: d.title, run: () => goto(d.url) &#125;))
&#125;]&#125; /&gt;
&lt;ShortcutSheet /&gt;</code></pre>

<h2>Key caps</h2>
<p><a href="/docs/kbd/">&lt;Kbd keys="mod+shift+p" /&gt;</a> renders one <code>&lt;kbd&gt;</code> per key. <a href="/docs/tooltip/">Tooltip</a> and <a href="/docs/button/">Button</a> take a <code>shortcut</code> prop that shows it in the tooltip (part of its accessible description) and sets <code>aria-keyshortcuts</code>; it is display only, so bind the key with <code>registerCommand</code> or <code>hotkeys</code>. The helpers are exported too.</p>
<pre><code>import &#123; formatCombo, matches, parseCombo &#125; from '@ruckc/truss-ui';

formatCombo('mod+shift+p', 'apple');   // ['⇧', '⌘', 'P']
formatCombo('mod+shift+p', 'other');   // ['Ctrl', 'Shift', 'P']
matches(event, 'mod+k');               // does this KeyboardEvent match the combo?</code></pre>

<h2>Durations</h2>
<pre><code>import &#123; parseDuration, formatDuration &#125; from '@ruckc/truss-ui';

parseDuration('1h 30m');            // 5400
parseDuration('1:30');              // 5400   (h:mm)
parseDuration('PT1H30M');           // 5400   (ISO 8601)
parseDuration('90', ['m', 's']);    // 90     (a bare number uses the smallest enabled unit)
parseDuration('banana');            // null
formatDuration(5400, ['d', 'h', 'm']);   // '1h 30m'</code></pre>

<h2>Relative time</h2>
<pre><code>import &#123; relativeTime, absoluteTime &#125; from '@ruckc/truss-ui';

relativeTime(Date.now() - 3 * 86400_000);                   // '3 days ago'
relativeTime('2026-11-14T09:30:00Z', &#123; now: Date.now(), locale: 'fr' &#125;);
relativeTime(then, &#123; numeric: 'always' &#125;);                // '1 day ago' instead of 'yesterday'
relativeTime(then, &#123; style: 'narrow' &#125;);                  // '3d'; also 'now', '5m', '3h', '2w', '2mo', '1y'
absoluteTime(then);                                          // 'Nov 14, 2026, 09:30 AM EST'</code></pre>
<p><code>relativeTime(value, &#123; now?, locale?, numeric?, style? &#125;)</code> picks the largest unit the difference fills (seconds, minutes, hours, days, weeks, months, years), truncating toward zero, and formats it with <code>Intl.RelativeTimeFormat</code>; an invalid date gives <code>''</code>. It reads the clock when <code>now</code> is omitted, so for server rendering pass <code>now</code> or use the <code>RelativeTime</code> component, which handles hydration. <code>style: 'narrow'</code> returns only the largest unit, with no "ago" (<code>now</code> under a minute, then <code>5m</code>, <code>3h</code>, <code>2d</code>, <code>3w</code>, <code>2mo</code>, <code>1y</code>), the same for the past and the future; it is built from <code>Intl.NumberFormat</code> narrow unit forms, so it follows the locale (<code>5min</code> in French), and English months read <code>mo</code> so they differ from minutes. The component takes the same choice as <code>format="narrow"</code>.</p>

<h2>Word diff</h2>
<pre><code>import &#123; diffWords &#125; from '@ruckc/truss-ui';

diffWords('the quick fox', 'the slow fox');
// [&#123; type: 'eq', text: 'the ' &#125;, &#123; type: 'del', text: 'quick' &#125;, &#123; type: 'ins', text: 'slow' &#125;, &#123; type: 'eq', text: ' fox' &#125;]</code></pre>
<p><code>diffWords(old, new)</code> returns <code>&#123; type: 'eq' | 'ins' | 'del', text &#125;</code> tokens from a word-level longest-common-subsequence diff. Joining the <code>eq</code> and <code>del</code> tokens gives <code>old</code>; joining <code>eq</code> and <code>ins</code> gives <code>new</code>. The <code>TextDiff</code> component renders them.</p>

<h2>Colour</h2>
<pre><code>import &#123; parseHex, toHex, contrast &#125; from '@ruckc/truss-ui';

parseHex('#1f5fbf');                        // &#123; r: 31, g: 95, b: 191, a: 1 &#125;
parseHex('#f008');                          // 4-digit shorthand with alpha
toHex(&#123; r: 255, g: 0, b: 0 &#125;, 0.5);        // '#ff000080'
contrast(rgbA, rgbB);                       // WCAG contrast ratio, 1–21</code></pre>

<h2 id="breakpoints">App-wide narrow breakpoint</h2>
<p>
	BottomNav <code>showBelow</code>, Navbar <code>menuHiddenBelow</code>, Button <code>collapseLabelBelow</code>, CommandPaletteTrigger <code>collapseBelow</code>, SplitPane <code>breakpoint</code> and the <code>device.phone</code> / <code>device.narrow</code> queries
	all default to one "narrow" width, <code>NARROW_BREAKPOINT</code> (640, still exported). Set it once at startup, in the root layout script or a hook, so the server and the client render the same media rules; a component's own prop still wins.
	<code>device</code> follows it unless <code>configureDevice</code> overrode <code>phone</code> or <code>narrow</code>. It is static app configuration, not per-request state.
</p>
<pre><code>import &#123; configureBreakpoints &#125; from '@ruckc/truss-ui';

configureBreakpoints(&#123; narrow: 768 &#125;);   // before the first render, on server and client</code></pre>

<h2>Graph</h2>
<pre><code>import &#123; autoLayout, routeEdge, portAnchor, defaultPorts &#125; from '@ruckc/truss-graph';

// Layered layout (cycle-safe); returns new nodes. labelLines: space default cards by the height
// their wrapped labels need (without it a node without a height counts as 56px)
nodes = autoLayout(nodes, edges, &#123; direction: 'LR', gapX: 90, gapY: 28, labelLines: 2 &#125;);

// The router behind &lt;Graph&gt;, usable on its own
const &#123; d, mid &#125; = routeEdge('avoid', a, b, obstacles);   // an SVG path and its midpoint</code></pre>

<h2 id="outside-clicks">Layering: outside clicks and Escape</h2>
<p>
	Every floating surface that may render outside its trigger's DOM subtree carries <code>data-tr-popover</code> and <code>data-tr-owner</code>, the <code>id</code> of the trigger or owning component root:
	Select listbox, Menu, ContextMenu, Popover (and so Combobox, MultiSelect, MenuButton, the date, time and range pickers, ColorPicker, DurationInput, HoverCard and the DataTable and Tree menus),
	the SplitButton menu, Tooltip and FloatingTip. When the owner has no <code>id</code> one is generated. A popover opened from inside another popover chains through the owners.
</p>
<p>
	<code>isInside(target, root)</code> is true when the target is within <code>root</code>, or within a popover whose owner chain leads back into <code>root</code>. Use it in your own handlers;
	<code>FloatingPanel closeOnOutside</code> is built on it.
</p>
<pre><code>import &#123; isInside &#125; from '@ruckc/truss-ui';

window.addEventListener('pointerdown', (e) =&gt; &#123; if (!isInside(e.target, panelEl)) close(); &#125;);</code></pre>
<p>
	<strong>Escape closes only the topmost layer.</strong> A surface that uses an Escape keydown (Dialog, Popover and everything built on it, Select, Combobox, Menu inside a Popover, ContextMenu, Tooltip, Tour)
	marks it as handled by calling <code>preventDefault()</code>. A layer underneath, such as a docked <code>Drawer</code> or the <code>Shell</code> sheet, ignores an Escape that is already marked, one that comes from
	inside an open modal <code>&lt;dialog&gt;</code> and one that comes from inside a <code>data-tr-popover</code> surface. A native modal <code>&lt;dialog&gt;</code> closes itself on Escape, which a cancelled keydown would stop,
	so Dialog leaves the event uncancelled and records it with <code>consumeEscape(e, true)</code>. Use <code>consumeEscape(e)</code> in your own layers and test <code>escapeConsumed(e)</code> in your own Escape handlers:
</p>
<pre><code>import &#123; consumeEscape, escapeConsumed &#125; from '@ruckc/truss-ui';

menuEl.addEventListener('keydown', (e) =&gt; &#123; if (e.key === 'Escape') &#123; consumeEscape(e); close(); &#125; &#125;);
window.addEventListener('keydown', (e) =&gt; &#123; if (e.key === 'Escape' &amp;&amp; !escapeConsumed(e)) closePanel(); &#125;);</code></pre>

<h2 id="drag">Pointer drags</h2>
<p><code>startDrag(e, &#123; move, end, target, cursor, threshold &#125;)</code> runs a drag from a <code>pointerdown</code>: primary button, touch or pen only, the pointer captured, <code>user-select</code> and the cursor locked on the document, and one <code>end</code> call for a release (<code>cancelled: false</code>) or a <code>pointercancel</code> or lost capture (<code>cancelled: true</code>). It returns a dispose function for a component that unmounts mid-drag. Always pass <code>target</code>, the element your handler is attached to: with Svelte 5 event delegation (or a handler forwarded through a wrapper component) <code>e.currentTarget</code> is not reliably that element, and without a <code>target</code> the fallback is <code>e.currentTarget</code> when it is an element, else <code>e.target</code>. On touch the browser captures the pointer to the child that was pressed (a Button's icon or label); taking the capture over on <code>target</code> releases the child's, and only losing the capture on <code>target</code> itself cancels the drag.</p>
<pre><code>&lt;button bind:this=&#123;el&#125; onpointerdown=&#123;(e) =&gt; startDrag(e, &#123; target: el, move: (ev, dx, dy) =&gt; (x = dx) &#125;)&#125;&gt;…&lt;/button&gt;</code></pre>

<h2>URL state</h2>
<p><code>urlState(defaults, options?)</code> keeps filters, sort order, selection or a tab in the search params. The type of each default decides how its param is decoded: string, number, boolean, or <code>string[]</code> (repeated params). Values equal to their default are left out of the URL, params you do not own are preserved, and writes are debounced (<code>debounce</code>, 150ms; 0 writes at once). It does not import SvelteKit: writes go through <code>replace</code>, which defaults to <code>history.replaceState</code>. With SvelteKit pass a writer built on <code>goto</code> with <code>replace: true, shallow: true</code>; <code>replaceState</code> and <code>pushState</code> from <code>$app/navigation</code> are deprecated since SvelteKit 3.2.</p>
<pre><code>import &#123; urlState &#125; from '@ruckc/truss-ui';
import &#123; goto, afterNavigate &#125; from '$app/navigation';
import &#123; browser &#125; from '$app/environment';
import &#123; page &#125; from '$app/state';

const filters = urlState(
  &#123; q: '', sort: 'name', page: 1, sel: [] as string[] &#125;,
  &#123;
    replace: (url) => goto(url, &#123; replace: true, shallow: true, state: page.state &#125;),
    url: () => (browser ? new URL(location.href) : page.url)
  &#125;
);

filters.values.q;                  // reactive snapshot; read it in $derived or the template
filters.set(&#123; q: 'abc', page: 1 &#125;);   // ?q=abc  (a function of the current values works too)
filters.reset('q');                // one key, or all with no arguments
filters.flush();                   // write a pending change now
afterNavigate(() => filters.reload());   // re-read after a navigation changed the params</code></pre>
<p>Do not read <code>page.url</code> in the browser: after a shallow navigation it does not change, so the reader goes stale and every write starts from the old params. <code>location</code> is always current, and falling back to <code>page.url</code> on the server makes server rendering read the params too. (<code>url</code> defaults to <code>location</code> in the browser, so only the server needs the fallback.) Use <code>filters.values.sort</code> as the DataTable <code>sort</code> and <code>filters.set(...)</code> in its change callbacks, or the active Tabs value.</p>

<h2>Named icons</h2>
<p><code>registerIcons(&#123; name: &#123; path, viewBox? &#125; &#125;)</code> adds icons by name, so a plain string, such as one from an API, works anywhere an icon is accepted (<code>icon="dataset"</code>, <code>&lt;Icon name="dataset" /&gt;</code>) without wrapping it. <code>registerIconAliases(&#123; table: 'dataset' &#125;)</code> adds other names for a registered or built-in icon, and <code>unregisterIcons(...names)</code> removes them. A registered name wins over a built-in glyph of the same name; an unknown name draws nothing. Registering after an icon is on screen updates it. <code>resolveIcon(name)</code> returns the definition used. The <code>path</code> markup is injected as SVG, so only register trusted literals. For an emoji or a letter, such as an icon a user picked, pass <code>&#123; text: '📜' &#125;</code> instead of a name: it is drawn at icon size, escaped, wherever an icon is accepted (see <a href="/docs/icon/">Icon</a>).</p>
<pre><code>registerIcons(&#123; dataset: &#123; path: '&lt;path d="M2 4h12v8H2z"/&gt;' &#125; &#125;);
registerIconAliases(&#123; table: 'dataset' &#125;);</code></pre>

<h2>Copy and share</h2>
<p><code>copyText(text, &#123; success, failure &#125;)</code> copies to the clipboard (falling back to a hidden-textarea copy where the Clipboard API is missing) and shows a toast; if copying is impossible it shows a toast that stays up with the text so the user can copy it by hand. It resolves whether the copy worked. <code>shareOrCopy(&#123; title, text, url &#125;)</code> opens the system share sheet where there is one, else copies the URL, and resolves <code>'shared'</code>, <code>'copied'</code>, <code>'cancelled'</code> or <code>'failed'</code>. <code>writeClipboard(text)</code> is the toast-free primitive, the same one <a href="/docs/data-table/">DataTable</a> uses for <code>copyRows</code>. Mount <a href="/docs/toaster/">&lt;Toaster /&gt;</a> to see the toasts.</p>
<pre><code>await copyText(url, &#123; success: 'Link copied' &#125;);
await shareOrCopy(&#123; title: report.name, url &#125;);</code></pre>

<h2>Table export</h2>
<p><code>toCsv</code>, <code>toTsv</code>, <code>toJson</code> and <code>serializeRows</code> turn rows and <a href="/docs/data-table/">DataTable</a> columns into text. CSV and TSV guard against spreadsheet formula injection: text that Excel, Sheets or LibreOffice would run as a formula (it starts with <code>=</code>, <code>+</code>, <code>-</code>, <code>@</code>, a tab or a carriage return) gets a leading <code>'</code>, numbers (formatted ones too, like <code>-$1,000</code>) stay numbers, and in CSV a piece after a <code>;</code> is guarded as well, for Excel in locales that split fields there. Pass <code>&#123; formulaGuard: false &#125;</code> only for files no spreadsheet opens. <code>guardFormula(text)</code> is the same guard for one value, for a custom exporter that writes a format spreadsheets open.</p>
<pre><code>const csv = toCsv(rows, columns);
// a DataTable exporter for a semicolon-separated file, guarded the same way
const ssv = (rows, cols) => rows.map((r) => cols.map((c) => guardFormula(String(r[c.key] ?? ''))).join(';')).join('\n');</code></pre>

<h2>Dates and times (used by the pickers)</h2>
<p>Dates are <code>YYYY-MM-DD</code> strings and times are <code>HH:MM</code>, so they compare lexicographically. The pickers also accept typed forms such as <code>3/5/2026</code>, <code>2:30 pm</code>, <code>9a</code> and <code>1430</code>, normalising them on commit.</p>
