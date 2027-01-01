<script lang="ts">
	import { Network, applyOps, type NetworkEntity, type NetworkLink, type NetworkChange, type Id, type Peer, type Point } from '@ruckc/truss-network';
	import { kinds, peers as samplePeers } from '../../harness/network-fixtures';

	// 1. a controlled chart: the document lives here and every change is applied with applyOps
	const start = kinds();
	let entities = $state<NetworkEntity[]>(start.entities);
	let links = $state<NetworkLink[]>(start.links);
	let selection = $state<Id[]>([]);
	let last = $state('');
	function onchange(c: NetworkChange) {
		({ entities, links } = applyOps({ entities, links }, c.ops));
		last = `${c.phase} · ${c.action} · ${c.ops.length} op${c.ops.length === 1 ? '' : 's'}`;
	}

	// 2. presence: our own cursor, as another user would receive it, and the sample peers
	const team: Peer[] = samplePeers.slice(0, 2);
	let mine = $state<Point | null>(null);

	const usage = `<script lang="ts">
  import { Network, applyOps, type NetworkChange } from '@ruckc/truss-network';

  let entities = $state(initial.entities);
  let links = $state(initial.links);
  let selection = $state([]);

  function onchange(c: NetworkChange) {
    // c.phase: 'begin' | 'update' | 'end' | 'cancel' | 'once'
    // apply every phase for live feedback (or only 'end' and 'once' to commit)
    ({ entities, links } = applyOps({ entities, links }, c.ops));
    if (c.phase === 'end' || c.phase === 'once') socket.send(c.ops);
  }
<\/script>

<Network
  label="Case chart"
  {entities}
  {links}
  bind:selection
  {onchange}
  oncreate={(item) => ({ ...item, id: crypto.randomUUID() })}  // your ids, or null to veto
  peers={others}                                               // [{ peer, name, color, cursor, selection }]
  oncursor={(p) => socket.send({ cursor: p })}                 // at most once an animation frame
/>`;
</script>

<h2>Recipe: an editable chart wired to a document</h2>
<p>
	The chart never changes its own data. Each gesture reports a <code>begin</code>, any number of <code>update</code>s with absolute values, and an <code>end</code> or a
	<code>cancel</code> (the cancel carries the values from before the gesture). Single actions such as Delete, a label edit or a nudge arrive as <code>once</code>. Apply them
	with <code>applyOps</code>, or with your own store. A batch from another user can arrive mid-gesture: it does not reset the gesture, the selection or the view, and an item
	removed under the pointer simply leaves the gesture.
</p>
<p>
	Drag to move, Shift+drag on the background for a marquee, drag a corner handle to resize, drag the middle of a selected link to bend it, F2 or a slow second click to edit a
	label. Shift+wheel pans. With the chart focused, the arrow keys move between items and L starts a link.
</p>
<div class="demo">
	<Network label="Case chart" {entities} {links} bind:selection {onchange} grid={{ size: 20, snap: true }} />
</div>
<p class="note" aria-live="off">Selected: {selection.length ? selection.join(', ') : 'nothing'}{last ? ` · last change: ${last}` : ''}</p>
<pre><code>{usage}</code></pre>

<h2>Recipe: presence</h2>
<p>
	Pass the other users as <code>peers</code>: their cursors and selections draw in their colour with their name, and the screen-reader list says who selected what. Colours go
	through <code>safeColor</code>, so a value from the network cannot inject anything. <code>oncursor</code> gives your own pointer in chart units, at most once an
	animation frame, and <code>null</code> when it leaves.
</p>
<div class="demo">
	<Network label="Shared chart" entities={start.entities} links={start.links} peers={team} readonly oncursor={(p) => (mine = p)} />
</div>
<p class="note">Your cursor: {mine ? `${Math.round(mine.x)}, ${Math.round(mine.y)}` : 'outside the chart'}</p>

<h2>Notes</h2>
<ul>
	<li><code>renderer="webgl"</code> is accepted and falls back to the canvas renderer for now; <code>data-renderer</code> on the chart says which one runs.</li>
	<li>Each frame is recorded as a User Timing measure named <code>truss-network:frame</code> (cleared at once, so watch it with a <code>PerformanceObserver</code>).</li>
	<li>The time axis itself (the ruler, placing items by time), automatic layouts, export and print are planned for a later release (P2):
		<code>layout()</code>, <code>exportSvg()</code>, <code>exportPng()</code> and <code>print()</code> reject with a <code>NotSupportedError</code> until then. Without
		<code>timeAxis</code>, events move like any other item; with it, they drag vertically only (their moves carry no <code>x</code>). No gesture ever changes
		<code>start</code>, <code>end</code> or a link end's <code>t</code>: <code>timeEditable: true</code> arrives with the axis and only logs a warning for now.</li>
	<li>Keyboard: the arrow keys move between entities; Tab goes from the focused entity through its links (Shift+Tab back), then on out of the chart. A
		focused link can be selected with Space, edited with F2, activated with Enter and removed with Delete.</li>
	<li>Links whose ends are missing are tolerated: they are not drawn, hit or listed, and appear as soon as the missing end is added.</li>
	<li>On the server the chart renders its screen-reader list and a sized placeholder; the canvas mounts in the browser.</li>
</ul>

<style>
	.demo {
		height: 420px;
		border: 1px solid var(--tr-outline-variant);
		border-radius: var(--tr-radius-md, 8px);
		overflow: hidden;
	}
	.note {
		color: var(--tr-on-surface-variant);
		font-size: 0.875rem;
	}
</style>
