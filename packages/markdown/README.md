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

### Links within your site

Only `http`, `https` and `mailto` links are links; any other address becomes plain text. `allowRelative` also accepts a path from the root of your site (`[Station 123](/records/abc)`) and a fragment (`[notes](#notes)`):

```svelte
<Markdown text={page.body} allowRelative />
```

They open in the same tab (no `target`, no `rel`), so a client-side router handles them, and they reach the `link` snippet like the others. What could lead to another origin stays text: `//host`, any backslash, control characters and their encoded forms (`/%2Fhost`, `/%09/host`), dot segments that resolve to `//host`, and every other scheme. `parseMarkdown(text, { allowRelative: true })` and `isSafeUrl(url, { allowRelative: true })` apply the same rule. Paths relative to the current page (`records/1`, `../x`) are not accepted.

Leave it off for text from people who should not be able to point readers at an arbitrary page of your app.

### Editor

`MarkdownEditor` is a text field with a formatting toolbar and a preview, for content such as pages and descriptions. It lives in its own entry, `@ruckc/truss-markdown/editor`, so apps that only render Markdown never load it, and needs nothing beyond `@ruckc/truss-ui`.

```svelte
<script lang="ts">
	import { MarkdownEditor } from '@ruckc/truss-markdown/editor';
	let body = $state('');
</script>

<MarkdownEditor bind:value={body} label="Body" name="body" required />
<MarkdownEditor bind:value={body} label="Body" preview="split" autosize maxRows={24} markdown={{ headingOffset: 1, allowRelative: true }} />
```

- **Toolbar and keys:** bold (Ctrl/Cmd+B), italic (+I), heading (+Shift+H), link (+K), code (+E, a fenced block for several lines), list (+Shift+8), quote (+Shift+.). Each one toggles: run it again and the formatting goes. Without a selection it formats the word at the caret. A command never changes the words themselves: where formatting cannot be written (bold in a code block, a link over two lines) it does what it can or nothing. Your own toolbar can call the exported `format(command)`; `focus()` focuses the field.
- **Other keys:** `shortcuts={{ link: 'mod+shift+k', code: false }}` changes or drops some, `shortcuts={false}` turns all off; the toolbar's hints follow. A key the editor uses does not reach app-wide shortcuts: with a `CommandPalette` on Ctrl/Cmd+K, the key makes a link in the field and opens the palette elsewhere.
- **Undo** is the browser's own: a formatting command is one step in it.
- **Preview:** `preview="tabs"` (default, bindable `view`), `"split"` (side by side, stacked where there is no room) or `{false}`. `markdown` takes every option of `Markdown` (`math`, `link`, `code`, `allowRelative`, `headingOffset`, ...).
- **Forms:** a real `<textarea>`: `name`, `required`, `disabled`, `readonly`, `maxlength`, `placeholder` and other attributes go to it, with `label`, `hint`, `error` and `issues` as on `Textarea`. It is submitted while the preview shows, and a failed validation opens the Write tab.
- **Labels** translate under the name `MarkdownEditor`.
- `editMarkdown(command, text, start, end)` is the pure function behind the toolbar, for another text field. Pass `{ math: true }` as its last argument when the text is rendered with math: a formula is then formatted whole or not at all, as in the editor with `markdown={{ math: TeX }}`.

### Math

`Math` renders a TeX formula as native MathML, converted by [Temml](https://temml.org) (MIT) on the server and in the browser. It lives in its own entry point, `@ruckc/truss-markdown/math`, and Temml is an optional peer dependency: install it only if you use math, and the main entry never loads it.

```sh
npm install temml
```

Import `TeX` (the same component is also exported as `Math`, which would hide the global `Math` in your script):

```svelte
<script lang="ts">
	import { Markdown } from '@ruckc/truss-markdown';
	import { TeX } from '@ruckc/truss-markdown/math';
</script>

<p>Position: <TeX tex={'x = x_0 + v_0 t + \\tfrac{1}{2} a t^2'} /></p>
<TeX tex={'v^2 = v_0^2 + 2a\\Delta x'} display />
<TeX tex={'v = v_0 + at'} label="Speed after t seconds" />

<!-- $…$, $$…$$ and ```math fences in Markdown (off unless `math` is set) -->
<Markdown text={reply} math={TeX} />
```

- **Output:** MathML Core, drawn with Svelte elements (no `{@html}`), which every current browser renders without a web font. A screen reader reads the formula; `label` overrides its accessible name.
- **CSP:** no `style` attribute is ever rendered (#251). Temml's colours become `mathcolor` / `mathbackground` and its fixed layout styles (aligned columns, rules, `\boxed`) become classes of the component's scoped stylesheet, so the server's first paint is right; only lengths the author chose (`\raisebox`, `\kern`) are set through the CSSOM after hydration.
- **Safe:** only MathML Core elements and presentation attributes get through (no `id`, no links), lengths stop at about 30em and the formula is clipped to its box, so `\rule` or `\raisebox` cannot paint over the page. Automatic equation numbers (`equation`, `align`) start from (1) in each Markdown message, or in each formula outside Markdown; `\tag{…}` sets one by hand. A wide inline formula keeps its full width and runs past the line rather than being cut.
- **Bad TeX** shows its source in an error state (danger colour, the reason as a tooltip, "Invalid TeX" for screen readers) and never throws.
- **Display math** that is wider than its column scrolls sideways, as a named, keyboard-focusable region while it does.
- **RTL:** a formula stays left to right on a right-to-left page.
- **Markdown:** `$…$` and `\(…\)` are inline math and `$$…$$` and `\[…\]` display math (a block of its own, over several lines if needed, or within a line), ` ```math ` fences are display math and `\$` is a literal dollar. Math is read before emphasis and code spans (`*the product $a*b$ is*`), may run over a line break and keeps its pipes in a table cell (`$|x|$`). As in Pandoc, the first closing `$` ends the formula even inside `\text{…}`: write `\$` or use `\(…\)`. Pandoc's rules keep prices as text: an opening `$` is followed by a non-space and a closing `$` follows a non-space and is not followed by a digit, so "$5 and $10" is not math. `parseMarkdown(text, { math: true })` gives the same `math` nodes.
- **Labels** (`invalid`, `equation`) translate like every other component, under the name `Math`. With `label` set, the name goes on the `<math>` element and a scrolling display region is named by `equation`.

## License

MIT
