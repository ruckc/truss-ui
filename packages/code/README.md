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
<CodeBlock code={sql} language="sql" copy />
```

`CodeBlock` colours with the small built-in highlighter and only uses Monaco's tokenizers when something else (an editor on the page) has already loaded Monaco, so a read-only block never downloads it. Set `highlighter="monaco"` on a block, or `configureCodeEditor({ highlighter: 'monaco' })` for every read-only view, to always load Monaco for colouring, or `'lite'` to never use it. `copy` adds a Copy button; to render Markdown fences with it, pass `{#snippet code({ lang, text })}<CodeBlock code={text} language={lang} copy />{/snippet}` to `@ruckc/truss-markdown`'s `Markdown`. That package does not depend on this one.

## Strict CSP

Under `style-src 'self' 'nonce-…'` (no `'unsafe-inline'`) the editors work once a nonce is configured: `setCspNonce(nonce)` from `@ruckc/truss-ui` in the root layout, `configureCsp({ nonce })`, or `<meta property="csp-nonce" nonce="…">`. Monaco 0.57 has no nonce support of its own, so with a nonce present the package wraps four page-wide functions, and applies the conversion only to Monaco's own DOM (an editor root, `.monaco-editor` / `.monaco-diff-editor`, or the `.context-view` Monaco appends to `body`): `setAttribute('style', …)` becomes a CSSOM assignment, and `innerHTML` / `insertAdjacentHTML` strings that contain `style="…"` are parsed in a policy-free document with each style attribute moved to the CSSOM. Monaco also fills a detached scratch element before moving the nodes in; that is converted only for Monaco's own line markup (a `<div style="top:…` start and layout-only declarations such as `top`, `bottom`, `left`, `width`, `height`, `line-height`). `position` is accepted in one parsed shape only: Monaco's whitespace `<svg>` (from `renderWhitespace`, by default inside a selection) as the direct child of a top-level `<div style="top:…">` overlay line, holding only `<path>` elements, with exactly `bottom: 0`, `position: absolute`, `width` and `height`. Residual risk of that shape: markup that reaches a detached sink can place an absolutely positioned SVG box under 100px tall (one editor line; any width), filled with any paths in any colour (SVG presentation attributes such as `fill` are not governed by `style-src`), at the bottom edge of its nearest positioned ancestor, so it can cover nearby content and swallow clicks on it (UI redress). It cannot be moved by `top`/`left`/a non-zero `bottom`, cannot be `fixed`, and cannot hold `<text>`, links or `foreignObject` (paths can still draw letter shapes, but nothing clickable or selectable); no other element gets `position`. Every other call, such as injected `<b style="…">` markup elsewhere on the page, takes the browser's native path and is blocked by the policy as usual. `document.createElement('style')` gives the element the nonce and is not scoped: it cannot be told apart from page code's, so the residual risk is limited to script that is already running (which `script-src` governs). SvelteKit's own `#svelte-announcer` template is converted too, as an exact-string exception. Without a nonce nothing is wrapped. Monaco's own CSS is a normal stylesheet in a production build; in Vite dev, Vite reads its nonce from the same meta tag (or `html.cspNonce`). The Truss documentation has a Content Security Policy page with the details.

## License

MIT
