<script lang="ts">
	import { LineChart, BarChart, DonutChart, Sparkline, Histogram } from '@ruckc/truss-chart';

	const day = 864e5, t0 = Date.UTC(2026, 9, 1);
	const x = Array.from({ length: 30 }, (_, i) => new Date(t0 + i * day));
	const wave = (a: number, p: number, base: number) => x.map((_, i) => Math.round(base + a * Math.sin(i / p) + i * 2));
	const req = [
		{ name: 'Requests', values: wave(120, 4, 400) },
		{ name: 'Cache hits', values: wave(90, 5, 260) },
		{ name: 'Errors', values: wave(20, 3, 40).map((v, i) => (i === 12 ? null : v)) }
	];
	// Deterministic pseudo-normal sample
	const sample = Array.from({ length: 600 }, (_, i) => { const u = ((i * 9301 + 49297) % 233280) / 233280, v = ((i * 7919 + 12345) % 104729) / 104729; return 180 + 45 * Math.sqrt(-2 * Math.log(u || 0.001)) * Math.cos(2 * Math.PI * v); });
	let brushed = $state<[number, number] | null>(null);
	const q = ['Q1', 'Q2', 'Q3', 'Q4'];
	const rev = [
		{ name: 'North', values: [120, 150, 170, 210] },
		{ name: 'South', values: [80, 95, 90, 130] },
		{ name: 'West', values: [60, 110, 140, 120] }
	];
	const delta = [
		{ name: 'Revenue', values: [120, -40, 80, 150, -20] },
		{ name: 'Costs', values: [-60, -90, -30, -70, -110] },
		{ name: 'Refunds', values: [15, 30, -10, 20, 5] }
	];
	const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America', 'Middle East & Africa'];
	const share = [{ name: 'Chrome', value: 62 }, { name: 'Safari', value: 20 }, { name: 'Firefox', value: 8 }, { name: 'Edge', value: 6 }, { name: 'Other', value: 4 }];
</script>

<div class="pg">
	<header><h1>Charts</h1><a href="/">← Console</a></header>
	<p class="note">Zero-dependency SVG. Hover or focus + arrow keys for the readout; “Table” shows every value; legend items toggle series.</p>
	<div class="grid">
		<div class="wide"><LineChart title="Traffic" subtitle="Daily, last 30 days" {x} series={req} /></div>
		<div class="wide"><LineChart title="Throughput (area)" area x={x} series={[req[0]]} /></div>
		<BarChart title="Revenue by region" subtitle="Grouped" categories={q} series={rev} yFormat={(n) => `$${n}k`} />
		<BarChart title="Revenue by region" subtitle="Stacked" stacked categories={q} series={rev} yFormat={(n) => `$${n}k`} />
		<BarChart title="Horizontal" subtitle="Grouped · value labels" horizontal showValues categories={regions} series={rev.map((r) => ({ ...r, values: [...r.values, 90] }))} yFormat={(n) => `$${n}k`} />
		<BarChart title="Horizontal stacked" subtitle="Totals at the end" horizontal stacked showValues categories={regions} series={rev.map((r) => ({ ...r, values: [...r.values, 90] }))} yFormat={(n) => `$${n}k`} />
		<BarChart title="Negative values" subtitle="Stacked, diverging from zero" stacked categories={['Q1', 'Q2', 'Q3', 'Q4', 'Q5']} series={delta} showValues />
		<BarChart title="100% stacked" subtitle="Share of each quarter" stacked="percent" categories={q} series={rev} />
		<BarChart title="Horizontal · negatives" subtitle="Grouped" horizontal categories={['Q1', 'Q2', 'Q3', 'Q4', 'Q5']} series={delta} />
		<div class="wide">
			<Histogram title="Request latency" subtitle={brushed ? `Selected ${Math.round(brushed[0])}–${Math.round(brushed[1])} ms · ${sample.filter((v) => v >= brushed![0] && v <= brushed![1]).length} requests` : 'Drag to select a range · click to clear'} values={sample} bins={24} xFormat={(n) => `${Math.round(n)}ms`} bind:range={brushed} />
		</div>
		<DonutChart title="Browser share" slices={share} format={(n) => `${n}%`} centerLabel="Sessions" />
		<div class="card">
			<div class="k">Latency p95</div>
			<div class="v">184 ms <Sparkline values={[210, 198, 205, 190, 188, 195, 184]} label="p95 latency" /></div>
		</div>
	</div>
</div>

<style>
	.pg { max-width: 1000px; margin: 0 auto; padding: 24px 16px 80px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	.note { color: var(--tr-on-surface-variant); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 16px; }
	.wide { grid-column: 1 / -1; }
	.card { padding: 16px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.k { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.v { font-size: 28px; font-weight: 700; }
</style>
