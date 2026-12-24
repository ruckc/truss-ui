# @ruckc/truss-graph

A zero-dependency node/edge graph editor and read-only explorer for [Truss UI](https://truss.ruck.io): custom node components, five edge routers, layered, force and radial layouts, minimap, selection and keyboard control.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-graph @ruckc/truss-ui
```

`svelte` (^5.63) and `@ruckc/truss-ui` are peer dependencies.

## Usage

```svelte
<script lang="ts">
	import { Graph } from '@ruckc/truss-graph';
	let nodes = $state([{ id: 'a', x: 0, y: 0, label: 'A' }, { id: 'b', x: 200, y: 80, label: 'B' }]);
	let edges = $state([{ id: 'e1', from: 'a', to: 'b' }]);
</script>

<Graph bind:nodes bind:edges height={420} />
```

Cards grow to fit wrapped labels and their `body`. A card that would cover the one below it moves it down (in `direction="TB"` the whole row, and the rows after it), except nodes the user has dropped; only then are positions written to `bind:nodes`, so saved positions without an overlap stay as they are. Give a node a `height` to fix its size. The pure `autoLayout`, `forceLayout` and `radialLayout` count 56px for a node without a `height`; pass `labelLines` (2, or the graph's own) to space default cards by their text.

## License

MIT
