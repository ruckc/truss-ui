# @ruckc/truss-network

A link-analysis network chart for [Truss UI](https://truss.ruck.io). It draws entities (icons, boxes, circles, text, events and theme lines) and the links between them on a canvas, and stays smooth at thousands of items. It is controlled: the chart never changes its own data. Every gesture is reported as an op stream that you apply yourself or hand to a CRDT.

Docs: <https://truss.ruck.io/docs/network/>

> **Distribution note.** This package ships outside npm for now. Its version moves in lockstep with the other Truss packages (`scripts/set-version.mjs`), but it is left out of the release's `npm publish` command. Build a tarball with `npm pack` in `packages/network`; `prepack` builds `dist` first.

## Install

```sh
npm install ./ruckc-truss-network-<version>.tgz @ruckc/truss-ui
```

`svelte` (^5.63) and `@ruckc/truss-ui` are peer dependencies. There are no other dependencies.

## Usage

```svelte
<script lang="ts">
	import { Network, applyOps, type NetworkChange, type NetworkEntity, type NetworkLink } from '@ruckc/truss-network';

	let entities = $state<NetworkEntity[]>([
		{ id: 'ada', kind: 'icon', icon: 'user', x: 0, y: 0, label: 'Ada Brook' },
		{ id: 'acme', kind: 'box', x: 240, y: -20, width: 160, height: 64, label: 'Acme Ltd' }
	]);
	let links = $state<NetworkLink[]>([{ id: 'l1', from: 'ada', to: 'acme', label: 'director', direction: 'forward' }]);
	let selection = $state<string[]>([]);

	function onchange(c: NetworkChange) {
		// c.phase: 'begin' | 'update' | 'end' | 'cancel' | 'once'
		({ entities, links } = applyOps({ entities, links }, c.ops));
	}
</script>

<Network label="Case chart" {entities} {links} bind:selection {onchange} />
```

## The op stream

- A gesture reports `begin`, any number of `update`s with absolute values, then `end` or `cancel`. A `cancel` carries the values from before the gesture, so applying it restores the document.
- Single actions, such as Delete, a label edit, a nudge or a kind change, arrive as `once`.
- Ops are `add`, `remove`, `move` (`y`, and `x` unless the item moves vertically only), `set` (a field patch where `null` deletes a field) and `replace` (a kind change under the same id).
- Removing an entity also emits `remove` ops for its links.
- A batch from another user can arrive mid-gesture. It does not reset the gesture, the selection or the view, and an item removed under the pointer simply leaves the gesture.
- `oncreate` can give a new item your own id, or veto it by returning `null`.

## Automatic layout

```ts
let chart: ReturnType<typeof Network>; // bind:this={chart}
const ctl = new AbortController();
await chart.layout('force', { ids: pathIds, signal: ctl.signal }); // only the path moves
```

- Kinds: `force`, `circular`, `hierarchical` (`roots`, `direction`), `grouped` (`groupOf`: a cluster around a hub per group), `minimize-crossings` and `themeline-order` (orders theme lines top to bottom so fewer links cross them; theme lines only, `y` only, in the heights they already had: only lines that shared a height are spread apart).
- Only `ids` move: by default the selected entities, else every visible one. Every other entity, locked ones and hidden ones stay where they are; visible ones are obstacles. Theme lines move only in `themeline-order`. With `timeAxis` set, events move vertically only, and their moves carry no `x`.
- The result is one `onchange` batch: `phase: 'once'`, `origin: 'layout'`, `action: 'layout'`, with absolute, whole-unit `move` ops for the entities that moved (no batch when nothing moved).
- It is reported at the **start** of the animation, with the final positions, so the document holds the result from the first frame and peers never see intermediate positions. The promise resolves when the animation ends. With reduced motion, `animate: false` or more than 400 entities moving, the result shows at once.
- Every kind but `themeline-order` ends with a readability pass: an entity that overlaps another, sits on a link it does not belong to, or has a link running behind an unrelated entity is moved to the nearest place where that stops (12 units of clearance). This matters most for find-path: `layout(kind, { ids: path })` lays the path out around the fixed chart.
- Results are deterministic: the same document and options give the same moves, whatever the order of `entities` and `links`.
- Edits made while a layout runs win. When the result arrives, an entity that was locked, hidden or removed meanwhile, that a gesture holds, or that moved since the layout started (here or at a peer) is left alone; the rest get the layout's absolute target. While the result animates, a peer's change to an animating entity ends its animation and shows at once, and a gesture ends the animation first.
- An entity with coordinates that are not finite or beyond ±1e9 stays where it is, out of the layout, after a console warning.
- Cancel with `signal`: the promise rejects with an `AbortError`, the worker is terminated, and nothing is reported. A new `layout()` cancels a running one. Aborting after the result was reported only ends the animation.
- `readonly`: `layout()` resolves without computing or reporting anything, like the other editing calls (`changeKind`). A read-only chart never reports ops, and a resolved promise lets a shared toolbar call it without a special case.
- It runs in a module Web Worker, loaded through Vite's `?worker` import as a same-origin script: no `blob:` URL and no `eval`, so a CSP needs `worker-src 'self'` (or `script-src 'self'` when `worker-src` is unset). It works in a consuming app's `vite dev` (the import is kept away from the dependency optimizer) and `vite build`. Where no worker can start (another bundler, a stricter CSP), the layout runs on the main thread after a console warning.
- Timing, measured on the shared CI runners in headless Chromium: a force layout of 5,000 entities and 10,000 links takes a few seconds in the worker while the chart keeps drawing within the frame budget; five entities among a few dozen fixed ones take well under 200 ms.

## Keyboard

- The arrow keys move between entities. Shift extends the selection and Space toggles it.
- Tab goes from the focused entity through its links, and Shift+Tab goes back. Past either end, focus leaves the chart as usual.
- Enter activates, F2 edits the label, and Delete removes the selection.
- Ctrl+A (⌘A on a Mac) selects every visible entity and link, instead of the page's text.
- L starts a link: the arrows pick the other end and Enter adds it.
- Ctrl and the arrows nudge, plus and minus zoom, 0 fits, and Escape cancels.
- A visually hidden list mirrors the chart for screen readers. Changes made by other users are announced politely.

## Not yet

- The time axis itself (the ruler, placing items by time), export and print arrive in a later release.
- With `timeAxis` set, events already drag vertically only. No gesture ever changes `start`, `end` or `t`.
- `renderer="webgl"` falls back to the canvas renderer.
