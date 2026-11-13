# @ruckc/truss-markdown

A safe Markdown renderer for [Truss UI](https://truss.ruck.io): text is parsed to a typed AST and drawn with Svelte elements, never HTML strings, with syntax-highlighted code blocks.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-markdown @ruckc/truss-ui
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies.

## Usage

```svelte
<script lang="ts">
	import { Markdown } from '@ruckc/truss-markdown';
</script>

<Markdown text={'# Hello\n\nSome **bold** text and `code`.'} />
```

## License

MIT
