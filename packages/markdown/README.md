# @ruckc/truss-markdown

A safe Markdown renderer for [Truss UI](https://truss.ruck.io): text is parsed to a typed AST and drawn with Svelte elements, never HTML strings, with syntax-highlighted code blocks.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-markdown @ruckc/truss-ui
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies. `temml` (^0.14) is an optional one, for [math](#math).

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

### Math

`Math` renders a TeX formula as native MathML, converted by [Temml](https://temml.org) (MIT) on the server and in the browser. It lives in its own entry point, `@ruckc/truss-markdown/math`, and Temml is an optional peer dependency: install it only if you use math, and the main entry never loads it.

```sh
npm install temml
```

Import it under another name, so it does not hide the global `Math` in your script (`Math.round` and friends):

```svelte
<script lang="ts">
	import { Markdown } from '@ruckc/truss-markdown';
	import { Math as TeX } from '@ruckc/truss-markdown/math';
</script>

<p>Position: <TeX tex={'x = x_0 + v_0 t + \\tfrac{1}{2} a t^2'} /></p>
<TeX tex={'v^2 = v_0^2 + 2a\\Delta x'} display />
<TeX tex={'v = v_0 + at'} label="Speed after t seconds" />

<!-- $…$, $$…$$ and ```math fences in Markdown (off unless `math` is set) -->
<Markdown text={reply} math={TeX} />
```

- **Output:** MathML Core, drawn with Svelte elements (no `{@html}`), which every current browser renders without a web font. A screen reader reads the formula; `label` overrides its accessible name.
- **CSP:** no `style` attribute is ever rendered (#251). Temml's colours become `mathcolor` / `mathbackground`, and its few layout styles (aligned columns, `\boxed`) are set through the CSSOM after hydration. The small stylesheet MathML needs is scoped inside the component.
- **Bad TeX** shows its source in an error state (danger colour, the reason as a tooltip, "Invalid TeX" for screen readers) and never throws.
- **Display math** that is wider than its column scrolls sideways, as a named, keyboard-focusable region while it does.
- **RTL:** a formula stays left to right on a right-to-left page.
- **Markdown:** `$…$` is inline math and `$$…$$` display math (a block of its own, over several lines if needed, or within a line), ` ```math ` fences are display math and `\$` is a literal dollar. Pandoc's rules keep prices as text: an opening `$` is followed by a non-space and a closing `$` follows a non-space and is not followed by a digit, so "$5 and $10" is not math. `parseMarkdown(text, { math: true })` gives the same `math` nodes.
- **Labels** (`invalid`, `equation`) translate like every other component, under the name `Math`.

## License

MIT
