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

### Log fences

Fences tagged `log` or `output` render with Truss UI's compact `LogView` (error and warning lines highlighted, ANSI colours, copy) instead of a code block. (`console` keeps its shell highlighting, since it usually holds a `$` session; add it with `logLanguages={['log', 'output', 'console']}`.)

```svelte
<Markdown text={comment} plainFences="log" />                      <!-- fences without a language too (opt-in) -->
<Markdown text={comment} logOptions={{ tail: 30, lineNumbers: true }} />
<Markdown text={comment} logLanguages={[]} />                      <!-- every fence a code block, as before -->
```

A `code` snippet, when given, still renders every fence.

## License

MIT
