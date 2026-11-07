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
<p class="lede">Plain functions exported alongside the components. They have no side effects (except <code>toasts</code> and <code>dialogs</code>) and are covered by unit tests.</p>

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
<p>Options: <code>title</code>, <code>intent</code> (<code>primary</code>, <code>warning</code>, <code>danger</code>), <code>okLabel</code>, <code>cancelLabel</code>; for prompts also <code>label</code>, <code>defaultValue</code>, <code>placeholder</code>, <code>type</code>, <code>multiline</code> and <code>validate</code>. <code>dialogs.clear()</code> dismisses everything pending.</p>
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
