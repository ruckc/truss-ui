<script lang="ts">
	import { DockWorkspace, Page, Button, type DockLayout, type DockTab } from '@ruckc/truss-ui';
	import { openTab, validate } from '@ruckc/truss-ui/dock';

	let layout = $state<DockLayout>({
		version: 1,
		root: {
			type: 'split', id: 's1', dir: 'row', sizes: [62, 38],
			children: [
				{ type: 'group', id: 'g1', tabs: ['main', 'readme'], active: 'main' },
				{ type: 'split', id: 's2', dir: 'column', sizes: [50, 50], children: [{ type: 'group', id: 'g2', tabs: ['preview'] }, { type: 'group', id: 'g3', tabs: ['console', 'gone'] }] }
			]
		},
		active: 'main'
	});
	let clicks = $state<Record<string, number>>({});
	const tabs: Record<string, DockTab> = $state({
		main: { title: 'main.ts', icon: 'code', dirty: true },
		readme: { title: 'README.md', icon: 'file' },
		preview: { title: 'Preview', icon: 'eye', keepMounted: false },
		console: { title: 'Console', icon: 'terminal', busy: true, closable: false, menu: [{ label: 'Clear console', icon: 'refresh', onselect: () => (clicks = { ...clicks, console: 0 }) }] },
		notes: { title: 'Notes', icon: 'edit' }
	});
	const saved = $derived(JSON.stringify(layout, null, 1));
	let collapsed = $state(false);
	let n = 0;
	function add(group: string) {
		const id = `note-${++n}`;
		tabs[id] = { title: `Note ${n}`, icon: 'edit' };
		layout = openTab(layout, id, { group });
	}

	const basicCode = `<script lang="ts">
  import { DockWorkspace, type DockLayout, type DockTab } from '@ruckc/truss-ui';

  // plain JSON the app owns: save it (localStorage, a user profile) and load it back as it is
  let layout = $state<DockLayout>({
    version: 1,
    root: { type: 'split', id: 's1', dir: 'row', sizes: [62, 38], children: [
      { type: 'group', id: 'g1', tabs: ['main', 'readme'] },
      { type: 'group', id: 'g2', tabs: ['console'] }
    ] }
  });
  const tabs: Record<string, DockTab> = {
    main: { title: 'main.ts', icon: 'code', dirty: true },
    readme: { title: 'README.md', icon: 'file' },
    console: { title: 'Console', icon: 'terminal', closable: false, menu: [{ label: 'Clear', icon: 'refresh', onselect: clear }] }
  };
<\/script>

<div style="height: 70vh">
  <DockWorkspace bind:layout {tabs}>
    {#snippet content(id, { active, visible, size })}
      {#if id === 'console'}<Console paused={!visible} />{:else}<Editor file={id} width={size.width} height={size.height} />{/if}
    {/snippet}
  </DockWorkspace>
</div>`;
	const controlledCode = `<!-- controlled: nothing is written back; apply (or refuse) each change yourself -->
<DockWorkspace value={layout} {tabs} {content} onchange={(next, change) => {
  const closing = change.type === 'close' ? [change.tab] : change.type === 'closeMany' ? change.tabs : [];
  if (closing.some((id) => tabs[id].dirty) && !confirm('Discard changes?')) return;
  layout = next;
  save(next);
}} />

<!-- or ask before a tab closes, with the bound layout -->
<!-- onclose gets every tab one action closes (Close others: all of them) and may answer with a promise -->
<DockWorkspace bind:layout {tabs} {content} onclose={(ids) => !ids.some((id) => tabs[id].dirty) || confirm('Discard changes?')} />`;
	const serverCode = `// on the server (or anywhere): no Svelte, no DOM
import { migrate, validate, openTab, closeTab, moveTab, splitWith, maximize, prune, normalize } from '@ruckc/truss-ui/dock';

// a saved layout from an older version (or your own shape): the hook converts it; anything still invalid (a hook that throws,
// nesting deeper than MAX_DEPTH, a cycle) becomes an empty layout
const layout = migrate(row.layout, (old) => ({ version: 1, root: { type: 'group', id: 'g1', tabs: old.openFiles } }));

validate(layout);                               // [] when valid, else messages with paths: ['root.children[1].id: expected a non-empty string']
let next = openTab(layout, 'report');           // into the focused group, focused
next = splitWith(next, 'report', 'g1', 'right'); // a new group right of g1
next = moveTab(next, 'report', { group: 'g2', index: 0 });
next = closeTab(next, 'notes', { keep: (id) => existingFiles.has(id) }); // the tab that takes its place is one the app knows
next = maximize(next, { tab: 'report' });       // or { group: 'g2' }; a bare string is a tab id first, then a group id
next = prune(next, (id) => existingFiles.has(id)); // drop tabs the app no longer knows (the component only hides them)`;
	const moreCode = `<script lang="ts">
  let dock: ReturnType<typeof DockWorkspace>;
  let collapsed = $state(false);
  function openHere(group: string) {
    layout = openTab(layout, 'untitled', { group });
    dock.focus('untitled', 'panel');   // waits for the new tab to render, then focuses its content
  }
<\/script>

<DockWorkspace bind:this={dock} bind:layout bind:collapsed {tabs} {content}
  collapseBelow={720}                  // below 720px of its own width: one page, the focused tab, with All tabs to switch
  oncollapse={(c) => console.log(c ? 'collapsed' : 'expanded')}
  onclose={async (ids) => !ids.some((id) => tabs[id].dirty) || (await confirmDialog('Discard changes?'))}
  acceptDrop={(types) => types.includes('application/x-file')}
  ondropitem={(data, target) => (layout = openTab(layout, data.getData('application/x-file'), target))}>
  {#snippet groupActions(group)}<Button icon="plus" size="sm" variant="minimal" aria-label="New tab" onclick={() => openHere(group)} />{/snippet}
  {#snippet empty()}<EmptyState title="Nothing open" description="Pick a file on the left." />{/snippet}
</DockWorkspace>`;
	const keysCode = `Tab                    into the focused group's tab list, then its panel
←  →  Home  End        the group's tabs (selecting them)
Ctrl/⌘ + PageUp/Down   previous / next tab of the group (from its tab strip)
F6  Shift+F6           next / previous group, also from inside a panel
Delete, middle click   close the tab
Ctrl/⌘ + Shift + ← →   move the tab within its group
Alt + Shift + arrow    move the tab into a new pane on that side
Alt + Shift + PageDown/PageUp   move the tab to the next / previous group
Alt + Shift + Enter    maximize the group, or restore the layout
Escape                 cancel a tab drag
Shift+F10, ContextMenu the tab's menu (also the ⋯ button and right-click)
Divider: arrows (Shift for larger steps), Home/End to the limits, Enter or double-click to split evenly`;
</script>

<h2>Recipe: an IDE-style workspace</h2>
<p>
	The layout is a tree of splits whose leaves are tab groups, in plain JSON. Drag a tab along a strip to reorder it, onto another group to stack it there,
	or onto the edge of a group to split it off; every drag has a keyboard and a menu equivalent (the ⋯ button on each tab, or right-click). Each tab's content
	is rendered once, in a layer laid over its group, so moving, splitting and maximizing never remount it: the editor keeps its undo history, the canvas keeps
	its drawing. The <code>content</code> snippet gets <code>visible</code> (on screen: stop drawing when false), <code>active</code> (the focused tab) and the
	panel's <code>size</code>. "Preview" has <code>keepMounted: false</code>, so it unmounts while it is hidden; the others stay mounted.
</p>
<div class="demo dock-demo">
	<DockWorkspace bind:layout bind:collapsed {tabs}>
		{#snippet groupActions(group)}
			<Button icon="plus" size="sm" variant="minimal" aria-label="New note" onclick={() => add(group)} />
		{/snippet}
		{#snippet content(id, { active, visible, size })}
			{#if id === 'readme'}
				<Page title="README.md" level={3}>
					<p>A Page in a panel takes its narrow padding from the panel's width, not the window's: make this group narrow and its padding shrinks.</p>
				</Page>
			{:else}
				<div class="pane">
					<p><strong>{tabs[id].title}</strong>: {visible ? 'visible' : 'hidden'}{active ? ', active' : ''}, {Math.round(size.width)} × {Math.round(size.height)} px</p>
					<Button size="sm" onclick={() => (clicks = { ...clicks, [id]: (clicks[id] ?? 0) + 1 })}>Clicked {clicks[id] ?? 0} times</Button>
					<p class="hint">The count survives moving this tab anywhere.</p>
				</div>
			{/if}
		{/snippet}
	</DockWorkspace>
</div>
<p>
	<Button size="sm" icon="plus" onclick={() => (layout = openTab(layout, 'notes'))}>Open Notes</Button>
	The saved layout keeps <code>"gone"</code>, a tab id with no descriptor: it is not shown, and stays in the layout until the app prunes it.
	{validate(layout).length ? 'Invalid!' : 'validate() finds nothing wrong.'}
</p>
<pre><code>{saved}</code></pre>
<pre><code>{basicCode}</code></pre>

<p>{collapsed ? 'Collapsed: narrow the window back out to get the layout back.' : 'Narrow the window below 640px: the workspace collapses to one page.'}</p>

<h2>Recipe: small screens, overflow, confirmation, focus and drops from outside</h2>
<p>
	Below <code>collapseBelow</code> (its own width, by default the app's narrow breakpoint) the workspace shows one page: the focused tab, in its group, with
	an All tabs button to switch and the arrow keys going through every tab. It always shows the layout's <code>active</code> tab, so Back and Forward
	that set it work; switching there is one <code>focus</code> change that writes <code>active</code> (and that group's current tab) and nothing else:
	<code>maximized</code> stays. When it is wider again (at <code>collapseBelow</code> + 8px) the layout comes back as it is, every content still mounted. <code>collapsed</code> (bindable, read-only) and <code>oncollapse</code> report it; its initial
	value is the guess for the server render and the first paint, so pass <code>true</code> on phones. A strip whose tabs do not fit scrolls, and gets the
	same All tabs button (the current tab checked, unsaved and busy tabs marked); the keyboard keeps the focused tab in view. <code>onclose</code> is asked once
	per action with every tab it closes, and may answer with a promise. The instance's <code>focus(id, 'tab' | 'panel')</code> moves focus after the app
	changed the layout itself. <code>groupActions</code> adds controls at the end of each strip, <code>empty</code> replaces the "No open tabs" text, and
	<code>ondropitem</code> takes native drags from outside (filtered by <code>acceptDrop</code>) with the same previews as a tab drag; drags that start
	in a panel are taken only when <code>acceptDrop(types, {'{'} inside: true {'}'})</code> says so, and drags the content handles itself and drops into
	inputs are left alone. Moves, splits,
	maximize, restore and closes are announced politely.
</p>
<pre><code>{moreCode}</code></pre>

<h2>Recipe: controlled, and asking before a tab closes</h2>
<p>
	With <code>value</code> and <code>onchange</code> the workspace shows the layout it is given and reports each change with what it was
	(<code>focus</code>, <code>move</code>, <code>split</code>, <code>close</code>, <code>closeMany</code>, <code>maximize</code>, <code>restore</code>,
	<code>resize</code>), once per action: Close others is one <code>closeMany</code>. It writes nothing back. <code>onclose</code> can refuse a close in either mode.
</p>
<pre><code>{controlledCode}</code></pre>

<h2>Recipe: layouts on the server</h2>
<p>
	The model and its operations are exported from <code>@ruckc/truss-ui/dock</code>: plain TypeScript with no Svelte import and no dependency, and the
	component only calls them. Every operation returns a new layout and normalises it: emptied groups collapse, a split with one child gives way to it,
	and sizes add up to 100.
</p>
<pre><code>{serverCode}</code></pre>

<h2>Keyboard</h2>
<p>
	Each group follows the tabs pattern (automatic activation). Focus follows a moved tab. Inside a panel only F6 belongs to the workspace, so an editor keeps
	its own keys, and a key the content handled (<code>preventDefault</code>) is left alone.
</p>
<pre><code>{keysCode}</code></pre>

<style>
	.dock-demo { height: 460px; padding: 0; }
	.pane { padding: var(--tr-space-3); }
	.hint { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); }
</style>
