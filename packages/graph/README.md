# @ruckc/truss-graph

A zero-dependency node/edge graph editor and read-only explorer for [Truss UI](https://truss.ruck.io): custom node components, five edge routers, layered, force and radial layouts, minimap, selection and keyboard control.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-graph @ruckc/truss-ui
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies.

## Usage

```svelte
<script lang="ts">
	import { Graph } from '@ruckc/truss-graph';
	let nodes = $state([{ id: 'a', x: 0, y: 0, label: 'A' }, { id: 'b', x: 200, y: 80, label: 'B' }]);
	let edges = $state([{ id: 'e1', from: 'a', to: 'b' }]);
</script>

<Graph bind:nodes bind:edges height={420} />
```

## License

MIT
