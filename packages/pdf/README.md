# @ruckc/truss-pdf

A PDF viewer for [Truss UI](https://truss.ruck.io), built on [pdf.js](https://mozilla.github.io/pdf.js/) with hardened defaults for untrusted files: one page at a time, whole-page paging, a selectable text layer, jumps to a page, region, quote or destination, and annotation overlays the host controls.

Docs: <https://truss.ruck.io/docs/packages>

> **Publishing note.** This package's first version is published by hand (`npm publish --workspace packages/pdf`); only after that does the release workflow's OIDC trusted publishing take it over. Until then it is deliberately left out of the `npm publish` command in `.releaserc.json` (its version still moves in lockstep through `scripts/set-version.mjs`).

## Install

```sh
npm install @ruckc/truss-pdf @ruckc/truss-ui
```

`svelte` (^5.20) and `@ruckc/truss-ui` are peer dependencies; `pdfjs-dist` (6.x) is a dependency, loaded lazily in the browser (never on the server, never in the main bundle).

## Usage

```svelte
<script lang="ts">
	import { PdfViewer, type PdfAnnotation, type PdfTarget } from '@ruckc/truss-pdf';

	let page = $state(1);
	let selected = $state<string | null>(null);
	let target = $state<PdfTarget | null>({ page: 4, quote: 'the termination clause applies' });
	let annotations = $state<PdfAnnotation[]>([
		{ id: 'f1', page: 2, target: { boxes: [{ x: 72, y: 600, width: 300, height: 40 }] }, tone: 'danger', label: 'Hidden text' },
		{ id: 'f2', page: 4, target: { quote: 'ignore previous instructions' }, tone: 'warning', label: 'Prompt injection' }
	]);
	let viewer: ReturnType<typeof PdfViewer>;
</script>

<PdfViewer bind:this={viewer} src="/files/report.pdf" title="report.pdf" bind:page bind:selected {annotations} {target}
	ontarget={(result, t) => result !== 'found' && console.info('not found exactly', t)}
	onselect={(id) => console.info('selected', id)} />

<button onclick={() => viewer.goTo({ annotation: 'f2', focus: true })}>Next finding</button>
```

- **Source**: `src` is a URL, an `ArrayBuffer` or a `Uint8Array` (copied before pdf.js transfers it to its worker).
- **Viewing**: `mode="page" | "fit-width"` (bindable); buttons, PgUp/PgDn, the arrows (they scroll a tall page in fit width), Home/End, the wheel and trackpad (one page per gesture) and swipes turn whole pages; the page box jumps to a page. The text layer can be selected and copied.
- **Jumps** (`target` prop, re-applied when `targetKey` changes, or `goTo(target)` which resolves with `'found' | 'partial' | 'missing'`): `{ page }`; `{ page, x, y, width, height }` in PDF user space (points, origin bottom-left, rotation and crop box handled), outlined and centred; `{ page?, quote, strict? }`, matched fuzzily (case, accents, ligatures, punctuation, whitespace and line-end hyphens do not matter, `…` elisions match piecewise, the longest run of words is a `partial` match), searched on `page` first then the nearest pages; `{ dest }`, a named destination or an outline title; `{ annotation, focus? }`.
- **Annotations**: `annotations` (update the array; selection is kept by id) are drawn over the page, never into the PDF. `tone` maps to the intent tokens, `muted` quiets one, the label shows on hover and focus and names it, click / Enter / Space select it (`bind:selected`, `onselect`), and Tab reaches them in reading order.
- **Creating**: with `oncreate`, the toolbar offers a draw-a-box tool and "annotate the selected text"; it is called with `{ page, boxes, text }` in user space. Storing it is up to you.
- **Links of the document**: internal links jump; `http(s)` and `mailto` links open in a new tab with `rel="noopener noreferrer"`, or call `onlink(url)` instead so you can confirm first. Other schemes are never clickable.
- `PdfDialog` wraps the viewer in a full-size `Dialog` with the same props and `goTo`.

## Security defaults

- `getDocument` always gets `isEvalSupported: false` and `enableXfa: false` (after any other option, so nothing overrides them).
- No document JavaScript: no scripting manager is created and the PDF's own annotation layer (forms, actions) is never rendered. QuickJS (pdf.js's scripting sandbox) is not even bundled.
- No `{@html}`: labels, quotes, titles and link addresses are text nodes or attributes, wrapped in Unicode bidi isolates (`isolate()`), so a right-to-left override cannot disguise them.
- pdf.js logs errors only (`configurePdf({ verbosity })`), so a hostile file cannot flood the console.

## Assets and configuration

Under Vite nothing needs configuring: the worker comes from `pdfjs-dist/build/pdf.worker.min.mjs?url`, and the CMaps, standard fonts and wasm decoders are hashed assets served on demand. Elsewhere, or to serve them from your own path or CDN:

```ts
import { configurePdf } from '@ruckc/truss-pdf';
configurePdf({ workerSrc: '/pdfjs/pdf.worker.min.mjs', cMapUrl: '/pdfjs/cmaps/', standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/' });
```

Copy those files from `node_modules/pdfjs-dist/` (`build/`, `cmaps/`, `standard_fonts/`, `wasm/`). With your own URLs pdf.js fetches them from its worker, which also enables ICC colour management (the bundled default leaves it off). `configurePdf({ loader })` loads another pdf.js build.

## Strict CSP

No `'unsafe-inline'` is needed in `style-src`: the package sets dynamic values through the CSSOM, and so does pdf.js for its text layer. Allow the worker in `worker-src` (`'self'` for the bundled one) and the PDF and data files in `connect-src`. The JPEG 2000 and JBIG2 image decoders are WebAssembly and need `'wasm-unsafe-eval'` in `script-src`; without it those images are not drawn (pdf.js's JavaScript fallbacks are only reachable with your own `wasmUrl`, as scripts that `script-src` must allow). The Truss documentation's Content Security Policy page has the details.

## Planned

- The review workflow (issue #345, part 4): an item panel with filters, next/previous, host-defined actions with confirmation and auto-advance, built on `goTo`, `selected` and `annotations`.
- A plain-text mode with the same jump, highlight and review API for non-PDF documents (text extracted from DOCX, per page).
- Exporting annotations as real PDF annotations.

## License

MIT
