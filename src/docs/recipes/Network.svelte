<script lang="ts">
	import { Network, applyOps, type NetworkEntity, type NetworkLink, type NetworkChange, type Id, type Peer, type Point, type LayoutKind } from '@ruckc/truss-network';
	import { Button, MenuButton, SegmentedControl } from '@ruckc/truss-ui';
	import { kinds, findPath, peers as samplePeers } from '../../harness/network-fixtures';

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

	// 3. layouts: one chart, a kind to pick, one default action (lay out) and the rest in a menu
	const sample = findPath();
	let lEntities = $state<NetworkEntity[]>(sample.entities);
	let lLinks = $state<NetworkLink[]>(sample.links);
	let lSelection = $state<Id[]>([]);
	let kind = $state<LayoutKind>('force');
	let running = $state<AbortController | null>(null);
	let status = $state('');
	let net = $state<ReturnType<typeof Network>>();
	const KIND_OPTIONS: { value: LayoutKind; label: string }[] = [
		{ value: 'force', label: 'Force' },
		{ value: 'circular', label: 'Circular' },
		{ value: 'hierarchical', label: 'Hierarchical' },
		{ value: 'grouped', label: 'Grouped' },
		{ value: 'minimize-crossings', label: 'Fewer crossings' },
		{ value: 'themeline-order', label: 'Theme lines' }
	];
	function onLayoutChange(c: NetworkChange) {
		({ entities: lEntities, links: lLinks } = applyOps({ entities: lEntities, links: lLinks }, c.ops));
		if (c.origin === 'layout') status = `${c.ops.length} moved`;
	}
	/** Runs a layout; `ids` undefined means the selection, else everything. */
	async function run(ids?: Id[]) {
		running?.abort();
		const ctl = new AbortController();
		running = ctl;
		status = 'Laying out…';
		try {
			// grouped: the path is one group, the background one group per row
			await net!.layout(kind, { ids, signal: ctl.signal, roots: ['g0', 'p0'], groupOf: (id) => (id.startsWith('p') ? 'path' : `row ${Math.floor(Number(id.slice(1)) / 5)}`) });
		} catch (e) {
			status = (e as Error).name === 'AbortError' ? 'Cancelled' : String(e);
		} finally {
			if (running === ctl) running = null;
		}
	}
	function reset() {
		running?.abort();
		({ entities: lEntities, links: lLinks } = findPath());
		status = '';
	}

	// 4. a time axis: events placed by their start (spans by their end), theme lines from start to end, a link end at a time
	const H = 3_600_000;
	const T = Date.UTC(2026, 2, 7, 13);
	let tEntities = $state<NetworkEntity[]>([
		{ id: 'ada', kind: 'themeline', x: 0, y: 40, label: 'Ada Brook', icon: 'user', intent: 'primary', start: T - 6 * H, end: T + 60 * H },
		{ id: 'boat', kind: 'themeline', x: 0, y: 260, label: 'Vessel', style: 'dashed', start: T + 6 * H, end: T + 72 * H },
		{ id: 'call', kind: 'event', x: 0, y: 90, width: 160, height: 56, start: T, label: 'Phone call', icon: 'phone' },
		{ id: 'meet', kind: 'event', x: 0, y: 150, width: 160, height: 56, start: T + 20 * H, end: T + 30 * H, label: 'Meeting at the docks', icon: 'calendar' },
		{ id: 'sail', kind: 'event', x: 0, y: 300, width: 160, height: 56, start: T + 48 * H, label: 'Departure', icon: 'map-pin' }
	]);
	let tLinks = $state<NetworkLink[]>([
		{ id: 'tl1', from: { id: 'ada', t: T }, to: 'call', direction: 'forward' },
		{ id: 'tl2', from: { id: 'ada', t: T + 20 * H }, to: 'meet', direction: 'forward', label: 'attended' },
		{ id: 'tl3', from: { id: 'boat', t: T + 48 * H }, to: 'sail' }
	]);
	let axisMode = $state<'proportional' | 'ordered'>('proportional');
	function onTimeChange(c: NetworkChange) {
		({ entities: tEntities, links: tLinks } = applyOps({ entities: tEntities, links: tLinks }, c.ops));
	}
	const timeUsage = `<Network
  label="Timeline"
  {entities}
  {links}
  timeAxis={{ mode: 'proportional' }}   // or 'ordered'; scale, origin and ruler: false are optional
  timeZone="America/New_York"           // ruler ticks and event dates, in this zone
  timeEditable                          // sideways drags and Ctrl/⌘+arrows set start and end; link ends slide along a line, setting t
  {onchange}
/>`;

	// 2. presence: our own cursor, as another user would receive it, and the sample peers
	const team: Peer[] = samplePeers.slice(0, 2);
	let mine = $state<Point | null>(null);

	const layoutUsage = `let chart: ReturnType<typeof Network>;
const ctl = new AbortController();

// only the path moves; the rest of the chart is fixed. Reported once, through onchange (origin 'layout').
await chart.layout('force', { ids: pathIds, signal: ctl.signal });

// kinds: 'force' | 'circular' | 'hierarchical' (roots, direction) | 'grouped' (groupOf)
//        | 'minimize-crossings' | 'themeline-order' (theme lines only, y only)
await chart.layout('hierarchical', { roots: ['ceo'], direction: 'down', animate: false });`;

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

<h2>Recipe: automatic layout</h2>
<p>
	<code>layout(kind, options)</code> runs in a Web Worker, so the page stays responsive, and reports its result like any other change: one <code>once</code> batch with
	<code>origin</code> and <code>action</code> set to <code>layout</code>, carrying absolute <code>move</code>s for what moved. Only <code>ids</code> move (by default the
	selection, else everything); every other entity, and locked ones, are fixed obstacles. Every kind ends with a readability pass, so no link runs behind an entity it
	does not belong to. Pass a <code>signal</code> to cancel: the promise then rejects with an <code>AbortError</code> and nothing is reported.
</p>
<p>
	The chart below is a find-path result: a path of five new entities (Step 0 to Step 4) from Person 0 to Person 4, dropped across the middle of an existing chart.
	<strong>Lay out path</strong> moves only the path, around everything else; the menu lays out the selection or the whole chart instead.
</p>
<div class="bar">
	<SegmentedControl label="Layout kind" size="sm" options={KIND_OPTIONS} bind:value={kind} />
	<Button icon="path" size="sm" onclick={() => run(sample.path)}>Lay out path</Button>
	<MenuButton
		label="More layout actions"
		icon="more"
		iconOnly
		size="sm"
		variant="minimal"
		items={[
			{ label: 'Lay out selection', icon: 'select', disabled: !lSelection.length, onselect: () => run() },
			{ label: 'Lay out everything', icon: 'grid', onselect: () => run(lEntities.map((e) => e.id)) },
			{ label: 'Cancel', icon: 'stop', disabled: !running, onselect: () => running?.abort() },
			{ divider: true },
			{ label: 'Reset the chart', icon: 'undo', danger: true, onselect: reset }
		]}
	/>
	<span class="note" aria-live="polite">{status}</span>
</div>
<div class="demo">
	<Network bind:this={net} label="Find-path chart" entities={lEntities} links={lLinks} bind:selection={lSelection} onchange={onLayoutChange} />
</div>
<pre><code>{layoutUsage}</code></pre>

<h2>Recipe: a time axis</h2>
<p>
	With <code>timeAxis</code>, events sit at their <code>start</code> (on a proportional axis as wide as their span to <code>end</code>), theme lines run from
	<code>start</code> to <code>end</code>, and a link end with <code>t</code> meets its theme line at that time. The ruler along the top follows pan and zoom, with
	ticks from years down to milliseconds, in <code>timeZone</code>. An ordered axis spaces the distinct times evenly and marks the gaps it closes. With
	<code>timeEditable</code>, drag an event sideways or press Ctrl/⌘ and an arrow to change its time; select a link and slide its end along a theme line.
</p>
<div class="bar">
	<SegmentedControl label="Axis" size="sm" options={[{ value: 'proportional', label: 'Proportional' }, { value: 'ordered', label: 'Ordered' }]} bind:value={axisMode} />
</div>
<div class="demo">
	<Network label="Timeline" entities={tEntities} links={tLinks} timeAxis={{ mode: axisMode, scale: axisMode === 'proportional' ? 14 / H : 180 }} timeZone="America/New_York" timeEditable onchange={onTimeChange} />
</div>
<pre><code>{timeUsage}</code></pre>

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
	<li>Without <code>timeAxis</code>, events move like any other item. With it and without <code>timeEditable</code>, they drag vertically only (their moves carry
		no <code>x</code>) and no gesture changes <code>start</code>, <code>end</code> or a link end's <code>t</code>. <code>timeEditable</code> without a time axis does nothing
		and logs a warning. Read-only wins.</li>
	<li>Layouts: the change is reported at the start of the animation, with the final positions, so the document holds the result from the first frame; the promise
		resolves when the animation ends. With reduced motion, <code>animate: false</code> or more than 400 entities moving, the result shows at once. A new layout
		cancels a running one. Read-only, <code>layout()</code> resolves without computing or reporting anything, as other editing calls do. The worker is a same-origin
		script (no <code>blob:</code>, no <code>eval</code>): a CSP needs <code>worker-src 'self'</code>; where no worker can start, the layout runs on the main thread.</li>
	<li>Ctrl+A (⌘A) selects every visible entity and link while the chart has focus.</li>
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
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--tr-space-2, 8px);
		margin-block-end: var(--tr-space-2, 8px);
	}
	.note {
		color: var(--tr-on-surface-variant);
		font-size: 0.875rem;
	}
</style>
