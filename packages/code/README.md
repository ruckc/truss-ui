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

Under `style-src 'self' 'nonce-…'` (no `'unsafe-inline'`) the editors work once a nonce is configured: `setCspNonce(nonce)` from `@ruckc/truss-ui` in the root layout, `configureCsp({ nonce })`, or `<meta property="csp-nonce" nonce="…">`. Monaco 0.57 has no nonce support of its own, so with a nonce present the package wraps `document.createElement('style')` (the element gets the nonce), `setAttribute('style', …)` (becomes a CSSOM assignment) and `innerHTML` / `insertAdjacentHTML` strings that contain `style="…"` (parsed in a policy-free document, with each style attribute moved to the CSSOM). Without a nonce nothing is wrapped. Monaco's own CSS is a normal stylesheet in a production build; in Vite dev, Vite reads its nonce from the same meta tag (or `html.cspNonce`). The Truss documentation has a Content Security Policy page with the details.

## License

MIT
