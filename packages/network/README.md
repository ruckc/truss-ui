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

## Keyboard

- The arrow keys move between entities. Shift extends the selection and Space toggles it.
- Tab goes from the focused entity through its links, and Shift+Tab goes back. Past either end, focus leaves the chart as usual.
- Enter activates, F2 edits the label, and Delete removes the selection.
- Ctrl+A (⌘A on a Mac) selects every visible entity and link, instead of the page's text.
- L starts a link: the arrows pick the other end and Enter adds it.
- Ctrl and the arrows nudge, plus and minus zoom, 0 fits, and Escape cancels.
- A visually hidden list mirrors the chart for screen readers. Changes made by other users are announced politely.

## Not yet

- The time axis itself (the ruler, placing items by time), automatic layouts, export and print arrive in a later release.
- With `timeAxis` set, events already drag vertically only. No gesture ever changes `start`, `end` or `t`.
- `renderer="webgl"` falls back to the canvas renderer.
