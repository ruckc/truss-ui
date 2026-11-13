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
	import '@ruckc/truss-chart/charts.css'; // the series, sequential and diverging palettes
	import { LineChart, BarChart, StatTile } from '@ruckc/truss-chart';
</script>

<LineChart title="Traffic" {x} series={[{ name: 'Requests', values }]} />
<BarChart categories={['Q1', 'Q2']} {series} stacked="percent" />
<StatTile label="Requests" value={12840} delta={0.12} />
```

## License

MIT
