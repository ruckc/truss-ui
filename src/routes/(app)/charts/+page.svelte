<script lang="ts">
	import { LineChart, BarChart, DonutChart, Sparkline, Histogram, ScatterChart, DensityChart, StatTile, ColorScale } from '@ruckc/truss-chart';

	import { FloatingTip } from '#lib';
	let hoverBox = $state<HTMLDivElement>();
	let picked = $state('');
	let hoverOpen = $state(false), hx = $state(0), hy = $state(0);
	const day = 864e5, t0 = Date.UTC(2026, 9, 1);
	const x = Array.from({ length: 30 }, (_, i) => new Date(t0 + i * day));
	const wave = (a: number, p: number, base: number) => x.map((_, i) => Math.round(base + a * Math.sin(i / p) + i * 2));
	const req = [
		{ name: 'Requests', values: wave(120, 4, 400) },
		{ name: 'Cache hits', values: wave(90, 5, 260) },
		{ name: 'Errors', values: wave(20, 3, 40).map((v, i) => (i === 12 ? null : v)) }
	];
	// two series that end close together (28 and 25), plus a cluster of four, for direct-label spacing and leaders
	const solar = Array.from({ length: 14 }, (_, i) => i + 1);
	const usage = [
		{ name: 'Consumption', values: solar.map((i) => Math.round((20 + i * 0.6) * 10) / 10) },
		{ name: 'Solar generation', values: solar.map((i) => Math.round((14 + i * 0.8) * 10) / 10) }
	];
	const cluster = ['Alpha', 'Bravo', 'Charlie', 'Delta'].map((name, k) => ({ name, values: solar.map((i) => Math.round((10 + i * 1.2 - k * 0.1) * 10) / 10) }));
	const trend = x.map((_, i) => 400 + i * 6);
	const band = { lo: trend.map((v) => v - 60), hi: trend.map((v) => v + 60), label: 'Forecast range' };
	const powers = Array.from({ length: 12 }, (_, i) => i + 1);
	const growth = [{ name: 'Load', values: powers.map((i) => Math.round(2 ** i * (1 + (i % 3) / 5))) }];
	// Deterministic pseudo-normal sample
	const sample = Array.from({ length: 600 }, (_, i) => { const u = ((i * 9301 + 49297) % 233280) / 233280, v = ((i * 7919 + 12345) % 104729) / 104729; return 180 + 45 * Math.sqrt(-2 * Math.log(u || 0.001)) * Math.cos(2 * Math.PI * v); });
	let brushed = $state<[number, number] | null>(null);
	const q = ['Q1', 'Q2', 'Q3', 'Q4'];
	// 48 hourly buckets (the last two days): x labels thin to every 3, 6 or 12 hours on whole hours as the width shrinks (#351)
	const hours = Array.from({ length: 48 }, (_, i) => new Date(2026, 11, 2, 15 + i));
	const hourly = [{ name: 'Cores', values: hours.map((_, i) => Math.round((2 + 1.5 * Math.sin(i / 4)) * 10) / 10) }];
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
	const scatter = Array.from({ length: 36 }, (_, i) => ({ x: 80 + ((i * 41) % 220), y: Math.round((((i * 17) % 40) / 10 + 0.5 + (i % 3)) * 10) / 10, size: 200 + ((i * 131) % 1800), group: ['EU', 'US', 'APAC'][i % 3], label: `Service ${i + 1}` }));
	const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America', 'Middle East & Africa'];
	const share = [{ name: 'Chrome', value: 62 }, { name: 'Safari', value: 20 }, { name: 'Firefox', value: 8 }, { name: 'Edge', value: 6 }, { name: 'Other', value: 4 }];
	// 400k clustered points as typed arrays (no per-point objects)
	const dense = (() => {
		const n = 400_000, xs = new Float64Array(n), ys = new Float64Array(n), ids = new Uint8Array(n);
		let seed = 7;
		const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) || 1e-9;
		for (let i = 0; i < n; i++) {
			const k = i % 3, r = Math.sqrt(-2 * Math.log(rnd())), t = 2 * Math.PI * rnd();
			xs[i] = 120 + k * 70 + 30 * r * Math.cos(t);
			ys[i] = 2 + (k === 1 ? 1.5 : 0) + 0.6 * r * Math.sin(t);
			ids[i] = k;
		}
		return { xs, ys, ids };
	})();
	// a few notable requests that must stay visible on top of the heatmap at every zoom
	const incidents = { name: 'Incidents', xs: [95, 210, 340, 255], ys: [6.2, 1.1, 5.4, 3.2], labels: ['Checkout outage', 'Cache stampede', 'Queue backlog', 'Deploy rollback'] };
</script>

<div class="pg">
	<header><h1>Charts</h1><a href="/">← Console</a></header>
	<p class="note">Zero-dependency SVG. Hover or focus + arrow keys for the readout; “Table” shows every value; legend items toggle series.</p>
	<div class="grid">
		<div class="wide"><LineChart title="Traffic" subtitle="Daily, last 30 days" {x} series={req} /></div>
		<div class="wide"><LineChart title="Throughput (area)" area x={x} series={[req[0]]} /></div>
		<div class="wide"><LineChart title="Average use" subtitle="48 hourly points · x labels thinned to fit, on whole hours" x={hours} series={hourly} zeroBaseline /></div>
		<div class="wide"><BarChart title="Use per hour" subtitle="Date categories · a time axis" categories={hours} series={hourly} /></div>
		<LineChart title="Forecast" subtitle="Range band, reference line, x formatter" {x} series={[{ name: 'Requests', values: trend }]} {band} referenceLines={[{ value: 500, label: 'Capacity target' }]} xFormat={(v) => `Day ${Math.round((+v - t0) / day) + 1}`} />
		<LineChart title="Daily usage vs. solar generation" subtitle="Direct labels, series ending at 28 and 25 (kWh / day)" x={solar} series={usage} yFormat={(n) => `${n} kWh`} />
		<LineChart title="Clustered ends" subtitle="Labels spaced by line height, leader lines where moved" x={solar} series={cluster} />
		<LineChart title="Legend only" subtitle="directLabels={false}" directLabels={false} x={solar} series={usage} />
		<LineChart title="Automatic fallback" subtitle="Four labels cannot fit 100px, so the legend stands alone" height={100} x={solar} series={cluster} />
		<LineChart title="Load growth" subtitle="Log y axis" x={powers} series={growth} yScale="log" />
		<div class="fill"><LineChart title="Fills its container" subtitle="height=fill in a 300px box" height="fill" {x} series={req} /></div>
		<div class="fill"><BarChart title="Bar, fill" subtitle="height=fill in a 300px box" height="fill" categories={q} series={rev} /></div>
		<div class="fill"><Histogram title="Histogram, fill" subtitle="height=fill in a 300px box" height="fill" values={sample} /></div>
		<div class="fill"><ScatterChart title="Scatter, fill" subtitle="height=fill in a 300px box" height="fill" points={scatter} /></div>
		<div class="fill"><DonutChart title="Donut, fill" subtitle="height=fill in a 300px box" height="fill" slices={share} /></div>
		<LineChart title="Traffic by source" subtitle="Stacked area" area stacked {x} series={req} />
		<LineChart title="Traffic mix" subtitle="100% stacked area" area stacked="percent" {x} series={req} />
		<BarChart title="Revenue by region" subtitle="Grouped" categories={q} series={rev} yFormat={(n) => `$${n}k`} />
		<BarChart title="Revenue vs target" subtitle="Reference line · per-quarter details" reference={{ value: 200, label: 'Target' }} details={['Launch quarter', 'Seasonal dip', 'Campaign in May', 'Holiday peak']} categories={q} series={[rev[0]]} yFormat={(n) => `$${n}k`} />
		<BarChart title="Drill down" subtitle={picked || 'Click a bar, or focus one and press Enter'} categories={q} series={rev} onselect={(d) => (picked = `${d.series} · ${d.category}: ${d.value}`)} />
		<BarChart title="Revenue by region" subtitle="Stacked" stacked categories={q} series={rev} yFormat={(n) => `$${n}k`} />
		<BarChart title="Horizontal" subtitle="Grouped · value labels" horizontal showValues categories={regions} series={rev.map((r) => ({ ...r, values: [...r.values, 90] }))} yFormat={(n) => `$${n}k`} />
		<BarChart title="Horizontal stacked" subtitle="Totals at the end" horizontal stacked showValues categories={regions} series={rev.map((r) => ({ ...r, values: [...r.values, 90] }))} yFormat={(n) => `$${n}k`} />
		<BarChart title="Negative values" subtitle="Stacked, diverging from zero" stacked categories={['Q1', 'Q2', 'Q3', 'Q4', 'Q5']} series={delta} showValues />
		<BarChart title="100% stacked" subtitle="Share of each quarter" stacked="percent" categories={q} series={rev} />
		<BarChart title="Horizontal · negatives" subtitle="Grouped" horizontal categories={['Q1', 'Q2', 'Q3', 'Q4', 'Q5']} series={delta} />
		<div class="wide">
			<Histogram title="Request latency" subtitle={brushed ? `Selected ${Math.round(brushed[0])}–${Math.round(brushed[1])} ms · ${sample.filter((v) => v >= brushed![0] && v <= brushed![1]).length} requests` : 'Drag to select a range · click to clear'} values={sample} bins={24} xFormat={(n) => `${Math.round(n)}ms`} bind:range={brushed} />
		</div>
		<ScatterChart title="Latency vs errors" subtitle="Size = traffic, colour = region" xLabel="p95 latency (ms)" yLabel="Error rate (%)" sizeLabel="Requests" points={scatter} xFormat={(n) => `${n} ms`} yFormat={(n) => `${n}%`} />
		<div class="wide">
			<DensityChart title="Request latency vs error rate" subtitle="400,000 requests · incidents stay visible at every zoom · zoom in to see individual points" xLabel="Latency (ms)" yLabel="Error rate (%)" xs={dense.xs} ys={dense.ys} groupIds={dense.ids} groupNames={['EU', 'US', 'APAC']} highlight={incidents} xFormat={(n) => `${Math.round(n)} ms`} yFormat={(n) => `${n.toFixed(1)}%`}>
				{#snippet tooltip(item)}
					{#if item.kind === 'bin'}
						<b>{item.count.toLocaleString('en-US')}</b> requests between {Math.round(item.x0)} and {Math.round(item.x1)} ms
					{:else}
						<b>{item.label ?? item.group}</b>: {Math.round(item.x)} ms, {item.y.toFixed(1)}% errors
					{/if}
				{/snippet}
			</DensityChart>
		</div>
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div class="hover" bind:this={hoverBox} onpointermove={(e) => { const r = hoverBox!.getBoundingClientRect(); hx = e.clientX - r.left; hy = e.clientY - r.top; hoverOpen = true; }} onpointerleave={() => (hoverOpen = false)}>
			Move the pointer over this area
			<FloatingTip open={hoverOpen} x={hx} y={hy} container={hoverBox} text="x {Math.round(hx)}, y {Math.round(hy)}" />
		</div>
		<div class="legends">
			<ColorScale caption="Error rate" low="0%" high="40+%" />
			<ColorScale caption="Change vs last week" palette="diverging" low="-20%" mid="0" high="+20%" />
			<ColorScale caption="Density" vertical size={90} low="Sparse" high="Dense" />
			<ColorScale caption="Custom stops" stops={['#f5f5f5', '#3b82f6', '#0b1f4d']} low="0" high="100" />
			<ColorScale caption="Custom gradient" gradient="linear-gradient(to right, #fde68a, #f97316, #7f1d1d)" low="Cold" high="Hot" />
		</div>
		<div class="stats">
			<StatTile label="Revenue" value={12480} format={(n) => `$${n.toLocaleString('en-US')}`} delta={4.2} spark={[3, 5, 4, 7, 6, 9, 11]} />
			<StatTile label="Error rate" value="0.8%" delta={12.5} deltaGoodDirection="down" spark={[4, 3, 5, 6, 6, 7, 8]} />
			<StatTile label="p95 latency" value={184} format={(n) => `${n} ms`} delta={-6} deltaGoodDirection="down" />
			<StatTile label="Signups" value={942} delta={0} />
			<StatTile size="sm" label="Compact" value={942} delta={1.5} />
			<div class="big"><StatTile label="Custom size" value={942} /></div>
			<StatTile size="auto" label="Auto size" value={942} delta={1.5} />
		</div>
		<DonutChart title="Browser share" slices={share} format={(n) => `${n}%`} centerLabel="Sessions" />
		<div class="card">
			<div class="k">Latency p95</div>
			<div class="v">184 ms <Sparkline values={[210, 198, 205, 190, 188, 195, 184]} label="p95 latency" /></div>
		</div>
	</div>
</div>

<style>
	.fill { height: 300px; }
	.big { --trc-stat-value-size: 48px; }
	.pg { max-width: 1000px; margin: 0 auto; padding: 24px 16px 80px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	header a { color: var(--tr-primary); font-weight: 600; text-decoration: none; }
	h1 { font-size: var(--tr-text-xl); }
	.note { color: var(--tr-on-surface-variant); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr)); gap: 16px; }
	.wide { grid-column: 1 / -1; }
	.stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; align-content: start; }
	.legends { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 24px; padding: 16px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.hover { position: relative; display: grid; place-items: center; min-height: 120px; color: var(--tr-on-surface-variant); background: var(--tr-surface-container-low); border: 1px dashed var(--tr-outline); border-radius: var(--tr-radius-md); }
	.card { padding: 16px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.k { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	.v { font-size: 28px; font-weight: 700; }
</style>
