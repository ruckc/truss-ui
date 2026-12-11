<script lang="ts">
	import { Button } from '@ruckc/truss-ui';
	import { LineChart, type CursorValue } from '@ruckc/truss-chart';

	// a slider-crank (crank r = 40 mm, rod l = 120 mm at 600 rpm): piston position, velocity and acceleration every 5° of crank angle
	const r = 40, l = 120, w = (600 * 2 * Math.PI) / 60;
	const angle = Array.from({ length: 73 }, (_, i) => i * 5);
	const rad = (deg: number) => (deg * Math.PI) / 180;
	const round = (v: number) => Math.round(v * 10) / 10;
	const position = angle.map((a) => round(r * (1 - Math.cos(rad(a))) + (r * r) / (2 * l) * Math.sin(rad(a)) ** 2));
	const velocity = angle.map((a) => round((r * w * (Math.sin(rad(a)) + (r / (2 * l)) * Math.sin(2 * rad(a)))) / 1000));
	const acceleration = angle.map((a) => round((r * w * w * (Math.cos(rad(a)) + (r / l) * Math.cos(2 * rad(a)))) / 1e6));

	let crank = $state(0);
	let values = $state<Record<string, CursorValue[]>>({});
	let playing = $state(false);
	$effect(() => {
		if (!playing) return;
		let raf = 0, last = performance.now();
		const step = (now: number) => {
			crank = (crank + ((now - last) / 1000) * 90) % 360; // 90° a second
			last = now;
			raf = requestAnimationFrame(step);
		};
		raf = requestAnimationFrame(step);
		return () => cancelAnimationFrame(raf);
	});
	const deg = (v: number | Date) => `${Math.round(+v)}°`;

	const usage = `<script lang="ts">
  import { LineChart, type CursorValue } from '@ruckc/truss-chart';

  let crank = $state(0);                     // driven by your 3D animation every frame
  let values = $state<CursorValue[]>([]);    // the interpolated values at the cursor
<\/script>

<LineChart
  x={angle}                                  // 0, 5, … 360
  series={[{ name: 'Velocity', values: velocity }]}
  xLabel="Crank angle (°)"                   // units go in the axis titles…
  yLabel="Velocity (m/s)"
  xFormat={(v) => \`\${v}°\`}                    // …and in the value formatters (ticks, tooltip, readout, table)
  yFormat={(n) => \`\${n} m/s\`}
  referenceLines={[{ axis: 'x', value: 180, label: 'BDC' }, { value: 0 }]}
  bind:cursor={crank}                        // cheap to move every frame: transform only
  bind:cursorValues={values}
  cursorReadout                              // the values above the plot
  cursorInteractive                          // drag, or ← → Home End, to scrub (announced politely); Enter selects
/>`;
</script>

<h2>Recipe: value against angle, with a live cursor</h2>
<p>
	Plot the quantities against the crank angle and give every chart the same <code>cursor</code>. Updating it every animation frame is cheap: only the marker's transform and
	its dots move, the axes and lines are not redrawn. Between two samples the values are interpolated along the drawn line; next to a missing value (a gap) a series has no
	dot and a <code>null</code> value. A cursor outside the x domain is ignored, and <code>x</code> must be ascending. Bind <code>cursorValues</code> to read the values, or set <code>cursorReadout</code> to show
	them above the plot. With <code>cursorInteractive</code> the user can drag on the plot, or use the arrow keys, Home and End, to set the cursor, and Enter to select the nearest point; only those moves are
	announced, a change from code never is.
</p>
<p>
	Units: put them in the axis titles (<code>xLabel</code>, <code>yLabel</code>), which are drawn on the axes and read as the chart's description, and add them to the values with
	<code>xFormat</code> and <code>yFormat</code>. Vertical reference lines (<code>axis: 'x'</code>) mark top and bottom dead centre.
</p>

<div class="demo">
	<p class="bar">
		<Button size="sm" onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</Button>
		<span aria-live="off">Crank {Math.round(crank)}°: {Object.values(values).flat().map((v) => `${v.series} ${v.value == null ? '—' : v.value.toFixed(1)}`).join(', ')}</span>
	</p>
	{#each [{ name: 'Position', values: position, unit: 'mm' }, { name: 'Velocity', values: velocity, unit: 'm/s' }, { name: 'Acceleration', values: acceleration, unit: 'km/s²' }] as q (q.name)}
		<LineChart
			title={q.name}
			height={160}
			x={angle}
			series={[{ name: q.name, values: q.values }]}
			xLabel="Crank angle (°)"
			yLabel={`${q.name} (${q.unit})`}
			xFormat={deg}
			yFormat={(n) => `${n} ${q.unit}`}
			ticks={[0, 90, 180, 270, 360]}
			referenceLines={[{ axis: 'x', value: 0, label: 'TDC' }, { axis: 'x', value: 180, label: 'BDC' }]}
			bind:cursor={crank}
			bind:cursorValues={values[q.name]}
			cursorReadout
			cursorInteractive
		/>
	{/each}
</div>
<pre><code>{usage}</code></pre>

<style>
	.demo { display: grid; gap: 12px; }
	.bar { display: flex; align-items: center; gap: 12px; margin: 0; font-variant-numeric: tabular-nums; }
</style>
