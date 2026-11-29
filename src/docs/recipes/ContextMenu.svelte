<script lang="ts">
	const press = `<script>
  import { ContextMenu } from '@ruckc/truss-ui';
  let map;
  function itemsAt(e) {   // e: { x, y, source, target, rect?, event? }
    const at = lonLatAt(map, e.x, e.y);
    return [
      { type: 'header', label: "What's here", description: format(at) },
      { label: 'Directions to here', icon: 'arrow-right', href: directionsUrl(at), target: '_blank' },
      { label: 'Copy coordinates', icon: 'copy', onselect: () => copy(format(at)) }
    ];
  }
</${'script'}>

<ContextMenu longPress onopen={itemsAt} label="Map location">
  <Map bind:this={map} … />
</ContextMenu>`;
	const api = `<script>
  let menu;
  // e.g. from a canvas's own gesture recogniser, or a "More" button
  const show = (x, y, el) => menu.open(x, y, el);
</${'script'}>

<ContextMenu bind:this={menu} {items}>…</ContextMenu>
<!-- menu.close() closes it and returns focus -->`;
	const bare = `<script>
  let menu;
</${'script'}>

<!-- no children: no trigger wrapper is rendered and no listeners are attached -->
<ContextMenu bind:this={menu} onopen={itemsAt} label="Map location" />
<Map oncontextmenu={(e) => menu.open(e.x, e.y)} … />`;
</script>

<h2>Recipe: long-press on touch screens</h2>
<p>
	iOS fires no <code>contextmenu</code> event, so a right-click menu is unreachable on a phone. <code>longPress</code> opens the menu on a touch held for 500ms
	(or the ms you pass) without drifting more than 10px: a pan or a pinch never opens it, the click that follows the long-press is swallowed, and the browser's own
	long-press callout is suppressed. Android, which also fires <code>contextmenu</code> for the same press, still opens it once.
</p>
<h2>Recipe: entries that depend on where it opened</h2>
<p>
	<code>onopen(e)</code> runs before the menu opens with the viewport point (<code>x</code>, <code>y</code>), how it opened (<code>source</code>: <code>mouse</code>,
	<code>touch</code>, <code>keyboard</code> or <code>api</code>), the <code>target</code> element and, from the keyboard (the ContextMenu key or Shift+F10), the focused element's
	<code>rect</code>. Return the entries for this opening, nothing to show <code>items</code>, or an empty list to open nothing. A link entry can open a new tab
	(<code>target: '_blank'</code>, see Menu).
</p>
<pre><code>{press}</code></pre>
<h2>Recipe: opening it from code</h2>
<p>
	<code>open(x, y, target?)</code> on the component instance opens the menu at a viewport point and <code>close()</code> closes it. The menu always stays 4px inside the viewport,
	and a submenu that would leave it opens on the other side of its item. Escape, choosing an entry and <code>close()</code> return focus to the element that had it, or
	else to the focusable element that was pressed (or the <code>target</code> you passed).
</p>
<pre><code>{api}</code></pre>

<h2>Recipe: a menu with no trigger area</h2>
<p>
	<code>children</code> is optional. Without it nothing is rendered in the trigger's place and no right-click, long-press or ContextMenu-key listeners are attached: the menu opens only
	through <code>open(x, y, target?)</code>, for example from a map's own <code>oncontextmenu</code>. Keyboard behaviour, Escape and viewport clamping are the same. Focus goes into the menu and, on
	close, returns to the <code>target</code> if you passed one, else to the element that had focus before <code>open()</code>.
</p>
<pre><code>{bare}</code></pre>