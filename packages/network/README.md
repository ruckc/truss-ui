# @ruckc/truss-network

A link-analysis network chart for [Truss UI](https://truss.ruck.io). It draws entities (icons, boxes, circles, text, events and theme lines) and the links between them on a canvas, and stays smooth at thousands of items. It is controlled: the chart never changes its own data. Every gesture is reported as an op stream that you apply yourself or hand to a CRDT.

Docs: <https://truss.ruck.io/docs/network/>

> **Distribution note.** This package ships outside npm for now. Its version moves in lockstep with the other Truss packages (`scripts/set-version.mjs`), but it is left out of the release's `npm publish` command. Build a tarball with `npm pack` in `packages/network`; `prepack` builds `dist` first.

## Install

```sh
npm install ./ruckc-truss-network-<version>.tgz @ruckc/truss-ui
```

`svelte` (^5.63) and `@ruckc/truss-ui` are peer dependencies. There are no other dependencies.

## Usage

```svelte
<script lang="ts">
	import { Network, applyOps, type NetworkChange, type NetworkEntity, type NetworkLink } from '@ruckc/truss-network';

	let entities = $state<NetworkEntity[]>([
		{ id: 'ada', kind: 'icon', icon: 'user', x: 0, y: 0, label: 'Ada Brook' },
		{ id: 'acme', kind: 'box', x: 240, y: -20, width: 160, height: 64, label: 'Acme Ltd' }
	]);
	let links = $state<NetworkLink[]>([{ id: 'l1', from: 'ada', to: 'acme', label: 'director', direction: 'forward' }]);
	let selection = $state<string[]>([]);

	function onchange(c: NetworkChange) {
		// c.phase: 'begin' | 'update' | 'end' | 'cancel' | 'once'
		({ entities, links } = applyOps({ entities, links }, c.ops));
	}
</script>

<Network label="Case chart" {entities} {links} bind:selection {onchange} />
```

## The op stream

- A gesture reports `begin`, any number of `update`s with absolute values, then `end` or `cancel`. A `cancel` carries the values from before the gesture, so applying it restores the document.
- Single actions, such as Delete, a label edit, a nudge or a kind change, arrive as `once`.
- Ops are `add`, `remove`, `move` (`y`, and `x` unless the item moves vertically only), `set` (a field patch where `null` deletes a field) and `replace` (a kind change under the same id).
- Removing an entity also emits `remove` ops for its links.
- A batch from another user can arrive mid-gesture. It does not reset the gesture, the selection or the view, and an item removed under the pointer simply leaves the gesture.
- `oncreate` can give a new item your own id, or veto it by returning `null`.

## Automatic layout

```ts
let chart: ReturnType<typeof Network>; // bind:this={chart}
const ctl = new AbortController();
await chart.layout('force', { ids: pathIds, signal: ctl.signal }); // only the path moves
```

- Kinds: `force`, `circular`, `hierarchical` (`roots`, `direction`), `grouped` (`groupOf`: a cluster around a hub per group), `minimize-crossings` and `themeline-order` (orders theme lines top to bottom so fewer links cross them; theme lines only, `y` only, in the heights they already had: only lines that shared a height are spread apart).
- Only `ids` move: by default the selected entities, else every visible one. Every other entity, locked ones and hidden ones stay where they are; visible ones are obstacles. Theme lines move only in `themeline-order`. With `timeAxis` set, events with a `start` keep their place in time: they move vertically only, and their moves carry no `x`. A theme-line end with `t` counts where its time puts it.
- `force` and `minimize-crossings` lay out connected parts separately. A part linked to a fixed entity or a theme line runs with the fixed chart, as a whole chart would. A part with no such link stays by where it was and keeps the spacing from the other parts: with up to 16 such parts and 64 entities in them, each part is laid out on its own and then put back where it was, or at the nearest spot from there where it overlaps nothing; with more, parts that already read well stay, single entities go to the nearest free spot, and the rest run in one pass, each pulled towards where its part started. Running the layout again on its own result moves nothing.
- The result is one `onchange` batch: `phase: 'once'`, `origin: 'layout'`, `action: 'layout'`, with absolute, whole-unit `move` ops for the entities that moved (no batch when nothing moved).
- It is reported at the **start** of the animation, with the final positions, so the document holds the result from the first frame and peers never see intermediate positions. The promise resolves when the animation ends. With reduced motion, `animate: false` or more than 400 entities moving, the result shows at once.
- A labelled link keeps room for its label and at least 12 units of line on each side of it: hierarchical rows and layers space linked neighbours that far apart (plus the 3 units a line end keeps from an outline) and keep every row straight; every other kind then stretches links that are still too short.
- Every kind but `themeline-order` ends with a readability pass: an entity that overlaps another, sits on a link it does not belong to, or has a link running behind an unrelated entity is moved to the nearest place where that stops (12 units of clearance). This matters most for find-path: `layout(kind, { ids: path })` lays the path out around the fixed chart.
- Results are deterministic: the same document and options give the same moves, whatever the order of `entities` and `links`.
- Edits made while a layout runs win. When the result arrives, an entity that was locked, hidden or removed meanwhile, that a gesture holds, or that moved since the layout started (here or at a peer) is left alone; the rest get the layout's absolute target. While the result animates, a peer's change to an animating entity ends its animation and shows at once, and a gesture ends the animation first.
- An entity with coordinates that are not finite or beyond ±1e9 stays where it is, out of the layout, after a console warning.
- Cancel with `signal`: the promise rejects with an `AbortError`, the worker is terminated, and nothing is reported. A new `layout()` cancels a running one. Aborting after the result was reported only ends the animation.
- `readonly`: `layout()` resolves without computing or reporting anything, like the other editing calls (`changeKind`). A read-only chart never reports ops, and a resolved promise lets a shared toolbar call it without a special case.
- It runs in a module Web Worker, loaded through Vite's `?worker` import as a same-origin script: no `blob:` URL and no `eval`, so a CSP needs `worker-src 'self'` (or `script-src 'self'` when `worker-src` is unset). It works in a consuming app's `vite dev` (the import is kept away from the dependency optimizer) and `vite build`. Where no worker can start (another bundler, a stricter CSP), the layout runs on the main thread after a console warning.
- Timing, measured on the shared CI runners in headless Chromium: a force layout of 5,000 entities and 10,000 links takes a few seconds in the worker while the chart keeps drawing within the frame budget; five entities among a few dozen fixed ones take well under 200 ms.

## Export and print

```ts
const svg = await chart.exportSvg({ scope: 'selection', theme: 'light' }); // a standalone SVG document (a string)
const png = await chart.exportPng({ scale: 3, background: 'transparent' }); // a Blob, image/png
await chart.print({ pageSize: 'letter', fit: 'page' }); // resolves when the print dialog closes
```

- Options (all three): `scope` is `all` (default: every entity that is not hidden, and the links between them), `selection` (the selected entities and the links between them) or `viewport` (what is on screen, including a link that crosses the view with both ends off it). `all` and `selection` fit the picture to the content plus a 24-unit margin. The content is measured as it is drawn: entities with their labels and rows, and links with their curves, bends, self-loops, arrowheads and labels. `fit()` measures the same way, so `fit()` shows what an `all` export draws and `fit(selection)` what a `selection` export draws (plus any link named in the ids, with or without its ends). `overlays: true` adds selection outlines and presence (peers' selections, names and cursors); by default there are none. `background` is `theme` (the surface colour, default) or `transparent`. `theme` is `current` (default), `light` or `dark`, whatever the page shows: the colours are read from a hidden probe inside the chart in that scheme, so `var(--token)` and `light-dark()` data colours follow it too. An export during a drag or an animation uses the document positions (the `entities` prop), not the half-moved ones on screen.
- The SVG is built from the chart's model, not a screenshot: every entity kind, links with arrowheads, dash styles, bends, fans and self-loops, link labels (over a gap in the line, or beside a line too short for one, pushed clear of the entities at its ends; on the canvas such a label is clickable and selects its link), attribute rows, icon frames, emphasis (hidden items are left out, dimmed ones are translucent, highlighted ones haloed) and pictures. It matches the canvas at zoom 1. Icons are inline `<path>`s, text uses the chart's font-family stack, and there are no external references: a picture is embedded as a `data:` URL (a raster `data:` URL as it is, anything else redrawn as PNG; a picture that is still loading, failed, or comes from another origin without CORS is drawn as its icon). Each picture is embedded once, in `<defs>`, and every entity showing it refers to it with `<use>` (`href` and `xlink:href`, for older tools). Past 8 MB of embedded pictures in one export, the rest are drawn as their icons, with a console warning. Clip path and symbol ids carry a per-export counter, so two exports can sit in one page. Every label, name, id and colour is escaped; characters XML cannot hold are dropped; app icon path data that is not plain path data is left out. Entity groups carry `data-id` and `data-kind`, links `data-id`.
- `exportPng` draws with the canvas renderer into a detached canvas at `scale` device pixels per chart unit (default the screen's pixel ratio, at least 2). Above 16,384 pixels a side or 16,777,216 pixels in all (the smallest limit among current browsers) it lowers the scale, with a console warning, rather than fail; if the browser still cannot encode the PNG it tries again at half the scale, up to three times, with a warning, before rejecting with an `EncodingError`. If a picture taints the canvas anyway, the PNG is drawn again, on a fresh canvas, with every picture as its icon, and a warning.
- `print` cuts the chart, at its own size (a chart unit is 1/96 in), into `pageSize` pages (`a4` default, `letter` or `a3`) with 10 mm margins. Without `orientation` it takes the one that needs fewer pages. `fit` is `actual` (default: the chart's own size), `page` (shrunk to one page, never enlarged) or a number of pages across (shrunk to that width). Past 100 pages it shrinks the chart to fit in 100, with a console warning. Each page holds only what shows on it. `theme` defaults to `light` here (paper). The pages are SVGs in a print-only container added to `<body>`; the component's stylesheet hides the rest of the page while printing (`@media print`, named `@page` rules). While printing, `<html>` and `<body>` get `height: auto` and `overflow: visible`, so an app shell that scrolls inside a fixed height does not clip the pages. For browsers without named pages, an unnamed `@page { margin: 10mm }` rule is added only while a chart print is pending, as a constructed style sheet on `document.adoptedStyleSheets` (CSP-safe), and removed when it ends, so the app's own printing keeps its margins; where constructed style sheets are not supported it is left out. There are no inline styles or scripts, so a strict CSP allows it. The container goes, and the promise resolves, on `afterprint`, counted only once `window.print()` has returned (Safari can fire it early). Where `afterprint` never comes (a sandboxed frame, some WebViews), the first of the `print` media query turning false, focus, a pointer move or a key press after `print()` has returned, or 60 seconds, ends it. A new `print()` from any chart ends the pending ones first, so no stale pages print with it, as does unmounting. If the dialog cannot open, the promise rejects and the container is removed.
- All three work read-only, and reject with an `InvalidStateError` once the chart is unmounted (or before it mounts, as on the server).

## Time axis

```svelte
<Network label="Timeline" {entities} {links} timeAxis={{ mode: 'proportional' }} timeZone="America/New_York" timeEditable {onchange} />
```

- `timeAxis: { mode, scale?, origin?, ruler? }` places items by time, in epoch milliseconds. An event sits at its `start`. On a `proportional` axis it is as wide as its span to `end`, and never narrower than its own `width`. A theme line runs from `start` to `end`, either left open. A link end `{ id, t }` meets its theme line at time `t`: on a time axis `t` wins over `x`, and with neither the end takes the point nearest the other end. Other kinds, events without a `start` (they keep their resize handles, and no warning is logged) and theme-line ends without `t` keep their own `x`. Without a time axis nothing changes.
- `proportional`: x = (t − origin) × scale. `origin` defaults to the earliest time in the chart. `scale` (units per millisecond) defaults to fitting the chart's span into about 2,000 units.
- `ordered`: the distinct times, in order, `scale` units apart (default 120). A time between two of them is interpolated. Where the gap between neighbours is more than three times the median gap (the lower median, so three times with one long gap show it), a break marker shows on the ruler, with a faint dashed line across the chart.
- A time that is not a finite number of milliseconds (within ±8.64e15) is ignored: the item is placed as untimed, after one console warning. Duplicate times, a single time and times across centuries are all handled.
- The ruler is a band along the top. It stays put vertically and follows horizontal pan and zoom. Its ticks step through the calendar by zoom, from 100,000 years down to milliseconds: years, months, weeks (from Monday), days, hours, minutes, seconds and milliseconds. Labels never overlap, and dates before year 1 show their era. Ticks and labels are computed in `timeZone` (an IANA name; the browser's zone by default) with `Intl`, so local midnights and hours stay right across daylight-saving changes. Hours, minutes and seconds step in instants, so a wall time repeated by a DST fall-back gets its own ticks, and a half-hour change or a local mean time with odd seconds (New York before 1883) loses none. Near the ends of the range a Date holds (about 271,821 BC to AD 275,760) the ticks stop inside it. The work is bounded by the ticks in view, and labels are cached. The band takes pointer input as background (a press there pans: nothing under it is hit), and keyboard focus reveals an item below it. `ruler: false` hides it. Its colours come from the theme tokens.
- For screen readers, the ruler has a visually hidden equivalent: a group named by `labels.timeAxis` ("Time axis") giving the visible range, brought up to date shortly after the view settles.
- `exportSvg`, `exportPng` and `print` include the ruler, above the content for `all` and `selection` and at the top for `viewport`. Printed, only the top row of pages carries it. In the SVG it is a `<g data-ruler="true">` whose labels carry `data-t`, their time.
- Event frames show their date with the event's `dateFormat` (Intl options) in its own `dateFormat.timeZone`, else in `timeZone`.
- `timeEditable` (on a time axis, when not read-only) lets gestures change times:
  - A sideways drag of an event sets its `start`, and its `end` by the same amount, in a `set` op. It sits in the same change as the `move` of its `y`. A selection of events moves together.
  - Select a link, and drag the diamond handle of an end on a theme line along the line: this sets that end's `t`, with an `x` that agrees with it (action `reconnect`). The end is held within the line's span, snapped or not.
  - Ctrl/⌘ with the left or right arrow moves the selected events' times by one ruler tick (from a tick, to the next tick in `timeZone`, so six hours from midnight is 06:00 even on a DST day; off a tick, hours and shorter move in instants; days and longer move on the calendar, a month after 31 January being 28 or 29 February, and further month nudges staying on the 28th). On an ordered axis it moves them to the neighbouring time.
  - When the grid snaps, times snap to the ruler's ticks instead of the grid.
  - While a time is dragged, the mapping stays as it was, even if a new earliest time would shift it. If the axis is removed mid-gesture, the gesture is cancelled.
  - Without `timeEditable`, events drag vertically only and no gesture changes `start`, `end` or `t`. Without a time axis, `timeEditable` does nothing and logs a warning once.
- A hit on a theme line (`onactivate`, `oncontextmenu`) gives `at: { x, t }`, the time where it was hit.

### The time scale

Build your own time views (a histogram, a table column, a second timeline) on the mapping the chart uses, so they line up with its axis:

```ts
import { timeScale } from '@ruckc/truss-network';

const s = timeScale(timeAxis, { entities, links }, { timeZone: 'America/New_York' });
s.x(t); // chart x of a time (zoom 1); on screen: (s.x(t) - viewport.x) * viewport.zoom
s.t(x); // the time at a chart x
s.ticks(x0, x1, viewport.zoom); // [{ t, x, label, width }]: the ruler's ticks and labels between chart x0 and x1
```

- `timeScale(timeAxis, { entities, links }, { timeZone?, measure? })` builds the scale from the same items and code the chart places by: only the items' times count (events' `start`, and `end` when proportional, theme lines' bounds, link ends' `t`). It returns a frozen `NetworkTimeScale`: `mode`, `origin` (the time at x = 0), `scale` (units per millisecond, or units between consecutive times when ordered), `timeZone`, `times` (ordered: the distinct times, ascending) and `breaks` (ordered: `{ x, from, to }` for each collapsed gap, `x` being the break marker halfway between the times either side of it); both are empty when proportional.
- `x(t)` and `t(x)` are in chart units at zoom 1 and invert each other. On an ordered axis a time between two of the distinct times is interpolated, and one beyond them extrapolated at the median gap.
- `ticks(x0, x1, pxPerUnit)` gives the ticks the ruler draws for a view from chart x `x0` to `x1` at `pxPerUnit` pixels per chart unit (the zoom): the same calendar step for the zoom, the same times in `timeZone` and the same labels, thinned so no two overlap. `x` is in chart units and `width` is the label's width in pixels. Labels are thinned by their measured width: pass `measure: (text) => pixels` in the chart's font (11px) to thin exactly as its ruler does; by default text is measured in the page's sans-serif.
- The chart's own scale, with its font and zone: `ontimescale(scale)` is called once mounted and whenever the scale changes (a new axis, zone, or set of times; `null` when the axis is removed), and the `timeScale()` method returns the current one (the same object until it changes). During a time drag the mapping stays as it was, and the new scale is reported when the drag ends.

## Keyboard

- The arrow keys move between entities. Shift extends the selection and Space toggles it.
- Tab goes from the focused entity through its links, and Shift+Tab goes back. Past either end, focus leaves the chart as usual.
- Enter activates, F2 edits the label, and Delete removes the selection.
- Ctrl+A (⌘A on a Mac) selects every visible entity and link, instead of the page's text.
- L starts a link: the arrows pick the other end and Enter adds it.
- Ctrl and the arrows nudge (with Shift, by a grid cell; with `timeEditable`, left and right move an event's time by a ruler tick), plus and minus zoom, 0 fits, and Escape cancels.
- A visually hidden list mirrors the chart for screen readers. Changes made by other users are announced politely.

## Not yet

- `renderer="webgl"` falls back to the canvas renderer.
