# @ruckc/truss-chart

Zero-dependency SVG charts for [Truss UI](https://truss.ruck.io): line and area, bar, donut, histogram, scatter, density, sparkline, stat tiles and a colour scale. Responsive, keyboard-readable, with a table toggle for the underlying values, and themed from the Truss tokens in light and dark.

Docs: <https://truss.ruck.io/docs/packages>

## Install

```sh
npm install @ruckc/truss-chart
```

`svelte` (^5.20) is a peer dependency.

## Usage

```svelte
<script lang="ts">
	import { LineChart, BarChart, StatTile } from '@ruckc/truss-chart';
</script>

<LineChart title="Traffic" {x} series={[{ name: 'Requests', values }]} />
<BarChart categories={['Q1', 'Q2']} {series} stacked="percent" />
<StatTile label="Requests" value={12840} delta={0.12} />
```

The charts bring their palettes with them: the series colours (`--trc-s1` … `--trc-s8`) and the sequential and diverging ramps (`--trc-seq-1..7`, `--trc-div-1..7`), light and dark. The built-in colours are only what a chart uses when a token is not set, so setting a token anywhere, with any selector, on a wrapper or in a cascade layer of your own, overrides it. The light or dark one follows the page's `color-scheme`, which `@ruckc/truss-ui` sets with its theme. `import '@ruckc/truss-chart/charts.css'` declares the same palettes as `--trc-*` tokens. The charts no longer need it; import it to read the tokens yourself (`var(--trc-s1)` in your own CSS) or to give a `@ruckc/truss-ol` map the same colours.

### X-axis labels

`LineChart`, `BarChart` (vertical), `Histogram` and `ScatterChart` measure their x labels with the axis font and thin the ticks until each label clears the next, recomputing on resize, so labels never overlap and the first and last are never clipped. For 48 hourly points, pass the timestamps as Dates:

```svelte
<script lang="ts">
	const hours = Array.from({ length: 48 }, (_, i) => new Date(Date.now() - (47 - i) * 3600e3));
</script>

<!-- ticks on whole hours: every 3 or 6 hours on a desktop, every 12 hours on a phone; the date at midnight -->
<LineChart x={hours} series={[{ name: 'Cores', values }]} />
<BarChart categories={hours} {series} stacked />
```

- Time axes step through 1s, 5s, 15s, 30s, 1m, 5m, 15m, 30m, 1h, 3h, 6h, 12h, 1d, 2d, 7d, 1 month, 3 months and 1 year (never finer than the data), on local boundaries. The default text follows the interval: "2:00 PM" below a day, "Dec 3" at midnight, "Dec 2, 6:00 PM" on a first tick that is not midnight, "Dec 4" at day steps, then months and years, in `locale` (default `'en-US'`).
- Category axes show every Nth name (the first, and the last when it fits). Numeric axes keep 1, 2, 5 × 10ⁿ steps.
- `minLabelGap` (px, default 10), `maxTicks`, `ticks` (exact ticks) and `rotateLabels` (`true` or `'auto'`, default `false`: -45° labels as an opt-in fallback).
- `tickFormat(value, { interval, index, first, boundary })` gets the chosen density, e.g. `interval.name === '3h'` or `interval.unit === 'day'`, so the text can read "14:00" when dense and "Dec 4" at day steps. Tooltips and the table keep the full value of every point.

### LineChart: a live cursor, vertical reference lines and axis titles

Plot a value against an angle (or time) and move a marker with an animation:

```svelte
<script lang="ts">
	import { LineChart, type CursorValue } from '@ruckc/truss-chart';
	let crank = $state(0); // set by the animation every frame
	let values = $state<CursorValue[]>([]);
</script>

<LineChart
	x={angle}
	series={[{ name: 'Velocity', values: velocity }]}
	xLabel="Crank angle (°)"
	yLabel="Velocity (m/s)"
	xFormat={(v) => `${v}°`}
	yFormat={(n) => `${n} m/s`}
	referenceLines={[{ axis: 'x', value: 180, label: 'BDC' }]}
	bind:cursor={crank}
	bind:cursorValues={values}
	cursorReadout
	cursorInteractive
/>
```

- `cursor` (bindable, a number or a Date): a vertical marker with a dot on each visible series. Updating it moves only the marker's transform and its dots' `cy`; the axes, ticks and line paths are not recomputed, so it can follow `requestAnimationFrame`. Values between two points are interpolated along the drawn line (geometrically on a log y axis); next to a missing value (a gap) a series has no dot and a `null` value (on a stacked area the dot stays on the stack, which runs through the gap as 0). A cursor outside the x domain is ignored (nothing drawn, `cursorValues` empty). `x` must be in ascending order.
- `cursorValues` (bindable, read-only, client-only): `{ series, value, color }` for each visible series, written only when a value changes. `cursorReadout` shows the x and the values above the plot (not a live region); its x and value slots are sized from the widest texts the data can give (at least 8ch), measured when the data or formats change, and again after web fonts load. Above 2,000 values per axis the widths come from an even sample of about 2,000, the range ends and the values with the longest plain text (formatting every one of 100k values takes most of a second), so a rarer, longer text can still widen its slot when the cursor reaches it. The row wraps by the chart width, and the plot height stays fixed as the cursor moves while the values it shows fit those widths.
- `cursorInteractive`: drag on the plot (primary button; a touch sets the cursor on its first move or on the lift of a tap, so a scroll that cancels it changes nothing) or press Left / Right / Home / End to set the cursor; with `onselect`, Enter / Space select the point nearest the cursor (the other neighbour in a gap); when there is nothing at the cursor (none set, outside the x domain, a gap with no neighbour) they select the hovered point instead, if any, and Space never scrolls the page. The click that ends a drag does not select. Without `onselect` Enter and Space keep their default. Only those user moves are announced (politely, 250 ms after the last key, a drag once when it ends, text from `labels.cursor`); a change from code never is. The keyboard hint in the accessible name comes from `labels.keysCursor`.
- `referenceLines` entries with `axis: 'x'` are vertical lines at an x value, labelled above the plot, drawn only inside the x domain, and announced with the horizontal ones.
- `xLabel` / `yLabel` are axis titles, read as the chart's accessible description (`labels.axes`); `xLabel` also heads the table's x column. Put units in them. The titles are not repeated in the tooltip or readout: units there come from `xFormat` / `yFormat`, which also format the ticks and the table.

## License

MIT
