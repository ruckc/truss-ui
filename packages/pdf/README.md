# @ruckc/truss-pdf

A PDF viewer for [Truss UI](https://truss.ruck.io), built on [pdf.js](https://mozilla.github.io/pdf.js/) with hardened defaults for untrusted files: one page at a time, whole-page paging, a selectable text layer, jumps to a page, region, quote or destination, annotation overlays the host controls, and a review workflow (next / previous through a list of items, with host-defined actions).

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

## Review workflow

`ReviewPanel` steps through a list of items about the document (integrity findings, redactions, comments, a QA checklist) and drives the viewer; `PdfReview` lays the two out side by side.

```svelte
<script lang="ts">
	import { PdfReview, type ReviewItem, type ReviewAction, type ReviewFilter } from '@ruckc/truss-pdf';

	type Finding = ReviewItem & { excerpt?: string };
	let findings = $state<Finding[]>([
		{ id: 'f1', page: 2, annotation: 'a1', title: 'Hidden text', status: 'open', tone: 'danger', excerpt: '…' },
		{ id: 'f2', title: 'JavaScript on open', status: 'open' } // no page: the "Document" group
	]);
	const filters: ReviewFilter<Finding>[] = [
		{ id: 'open', label: 'Open', match: (f) => f.status === 'open' },
		{ id: 'done', label: 'Reviewed', match: (f) => f.status !== 'open' },
		{ id: 'all', label: 'All', match: () => true }
	];
	const actions: ReviewAction<Finding>[] = [
		{ id: 'accept', label: 'Accept', shortcut: 'a', tone: 'success', applies: (f) => f.status === 'open',
		  confirm: (f) => ({ title: 'Send this text to the judges?', excerpt: f.excerpt, note: true }) },
		{ id: 'dismiss', label: 'Dismiss', shortcut: 'd', tone: 'neutral', applies: (f) => f.status === 'open' },
		{ id: 'reopen', label: 'Reopen', shortcut: 'r', applies: (f) => f.status !== 'open' }
	];
	async function onaction(action: string, f: Finding, { note }: { note?: string }) {
		await api.review(f.id, action, note); // a rejection shows a toast; the panel is busy meanwhile
		findings = findings.map((x) => (x.id === f.id ? { ...x, status: action === 'reopen' ? 'open' : action } : x));
	}
</script>

<PdfReview src={url} title="submission.pdf" {annotations} items={findings} {filters} {actions} {onaction} bind:current>
	{#snippet detail(f)}<blockquote>{f.excerpt}</blockquote>{/snippet}
</PdfReview>
```

- **Items** (`ReviewItem`): `{ id, page?, annotation?, target?, title, description?, tone?, status }`, plus any fields of your own (the panel is generic and hands the item back to `filters`, `actions`, `onaction` and `detail`). Items without a `page` are listed first, in a "Document" group; the rest are grouped by page, in your order within a page. That order is the navigation order.
- **Filters**: `filters: { id, label, match }[]` become segments with their counts (`bind:filter`); without them there is one "All" segment. `statuses` gives each status a label and a tone for its tag.
- **Navigation**: Previous / Next, an "n of m" indicator, and `j` / `k` and `]` / `[` (ignored in text fields, contenteditables and dialogs, with a modifier, and while an action runs). Moving to an item scrolls its `annotation` into view and selects it (`goTo({ annotation })`), else goes to its `target`, else to its `page`; a document-level item leaves the viewer where it is. `onnavigate(item, result)` reports the outcome. `bind:current` is the selected item's id (set it to move there); a click on an annotation in the viewer selects its item.
- **Actions**: `actions: { id, label, shortcut?, tone?, applies?, confirm?, bulk?, confirmBulk? }[]` are buttons for the selected item, with their shortcuts. `onaction(id, item, { note })` may return a promise: the panel is busy (`aria-busy`, buttons and keys off) until it settles, and a rejection shows a danger toast (mount the core `Toaster`). When `confirm(item)` returns `{ title, message?, excerpt?, confirmLabel?, tone?, note? }`, a dialog asks first; the excerpt is quoted as bidi-isolated text, and `note` (`true`, or `{ label?, placeholder?, required?, value? }`) adds a note field whose text `onaction` receives.
- **Auto-advance and optimistic updates**: update `items` after an action. The selection follows its `id` across updates; when the selected item leaves the filter (or the list), the item that takes its place is selected, the previous one when it was the last, and an empty state when none are left.
- **Detail**: the `detail` snippet renders your content for the selected item (an excerpt, notes, an analysis).
- **Bulk**: `bulk` adds checkboxes (`bind:checked`), a check-all box, and a bar with the actions marked `bulk: true`, each run on the checked items it applies to through `onbulkaction(id, items, { note })` (with `confirmBulk(items)` asked first).
- **Accessibility**: each page's group is a list named by its heading, and the selected row is `aria-current`. A polite live region announces each move ("2 of 5: Hidden text") and each outcome ("Accept: Hidden text. 3 of 4: …"). Every text is a label (`ReviewPanelLabels`, `PdfReviewLabels`), and item titles, descriptions, excerpts and statuses are bidi-isolated text, never HTML.
- **Layout**: `PdfReview` puts the viewer and the panel in a core `SplitPane` (`panelWidth`, the divider resizes it) and stacks the panel under the viewer at or below `breakpoint` (the app-wide narrow breakpoint by default). Its props are the viewer's (`src`, `title`, `annotations`, `bind:page`, `bind:mode`, `bind:selected`, any other in `viewerProps`, the toolbar snippet as `toolbar`, `viewerLabels`) and the panel's; `goTo`, `next`, `previous` and `handleKey` are forwarded.
- **Keys and scope**: the review keys are heard inside the `PdfReview` (or the `ReviewPanel` on its own), so two reviews on a page never fight. For page-wide keys call `handleKey(e)` from your own `svelte:window` listener (and pass `keys={false}`). A standalone `ReviewPanel` beside a `PdfViewer` takes `viewer` (the viewer instance) and shares `bind:selected` with it.

## Security defaults

- `getDocument` always gets `isEvalSupported: false` and `enableXfa: false` (after any other option, so nothing overrides them).
- No document JavaScript: no scripting manager is created and the PDF's own annotation layer (forms, actions) is never rendered. QuickJS (pdf.js's scripting sandbox) is not even bundled.
- No `{@html}`: labels, quotes, titles and link addresses are text nodes or attributes, wrapped in Unicode bidi isolates (`isolate()`), so a right-to-left override cannot disguise them.
- pdf.js logs errors only (`configurePdf({ verbosity })`), so a hostile file cannot flood the console.

## Assets and configuration

Under Vite nothing needs configuring, in `vite dev` or `vite build`: the worker is `pdfjs-dist/build/pdf.worker.min.mjs`, and the CMaps, standard fonts and wasm decoders are hashed assets served on demand. (Up to 1.80.0 `vite dev` stopped with an `UNLOADABLE_DEPENDENCY` error on the worker unless `optimizeDeps.exclude` listed `@ruckc/truss-pdf`; remove that workaround after upgrading.) Elsewhere, or to serve them from your own path or CDN:

```ts
import { configurePdf } from '@ruckc/truss-pdf';
configurePdf({ workerSrc: '/pdfjs/pdf.worker.min.mjs', cMapUrl: '/pdfjs/cmaps/', standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/' });
```

Copy those files from `node_modules/pdfjs-dist/` (`build/`, `cmaps/`, `standard_fonts/`, `wasm/`). With your own URLs pdf.js fetches them from its worker, which also enables ICC colour management (the bundled default leaves it off). `configurePdf({ loader })` loads another pdf.js build.

## Strict CSP

No `'unsafe-inline'` is needed in `style-src`: the package sets dynamic values through the CSSOM, and so does pdf.js for its text layer. Allow the worker in `worker-src` (`'self'` for the bundled one) and the PDF and data files in `connect-src`. The JPEG 2000 and JBIG2 image decoders are WebAssembly and need `'wasm-unsafe-eval'` in `script-src`; without it those images are not drawn (pdf.js's JavaScript fallbacks are only reachable with your own `wasmUrl`, as scripts that `script-src` must allow). The Truss documentation's Content Security Policy page has the details.

## Planned

- A plain-text mode with the same jump, highlight and review API for non-PDF documents (text extracted from DOCX, per page).
- Exporting annotations as real PDF annotations.

## License

MIT
