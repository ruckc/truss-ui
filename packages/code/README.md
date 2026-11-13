# @ruckc/truss-code

Read-only code blocks, diff and merge views, and an optional Monaco code editor, styled with [Truss UI](https://truss.ruck.io) tokens.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-code @ruckc/truss-ui
npm install monaco-editor   # only if you use the editors
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies; `monaco-editor` is an optional peer, loaded lazily in the browser. Apps without it import from `@ruckc/truss-code/lite`.

## Usage

```svelte
<script lang="ts">
	import { CodeEditor, CodeBlock } from '@ruckc/truss-code';
	let sql = $state('select 1');
</script>

<CodeEditor bind:value={sql} language="sql" height={240} />
<CodeBlock code={sql} language="sql" />
```

## License

MIT
