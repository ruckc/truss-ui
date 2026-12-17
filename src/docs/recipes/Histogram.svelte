<script lang="ts">
	import { Histogram } from '@ruckc/truss-chart';

	// what a server returns for `select date_trunc('day', at, 'UTC'), count(*) … group by 1`: days without a record are missing
	const rows = Array.from({ length: 90 }, (_, i) => ({
		bucket_start: new Date(Date.UTC(2026, 0, 5 + i)).toISOString(),
		count: Math.round(900 + 700 * Math.sin(i / 9) + ((i * 37) % 11) * 45)
	})).filter((_, i) => i % 7 !== 6);
	const bins = rows.map((r) => ({ x0: r.bucket_start, count: r.count }));
	let range = $state<[string, string] | null>(null);

	const usage = `<script lang="ts">
  import { Histogram } from '@ruckc/truss-chart';

  // select date_trunc('day', at, 'UTC') as bucket_start, count(*) as count from records group by 1 order by 1
  const bins = rows.map((r) => ({ x0: r.bucket_start, count: r.count }));  // '2026-01-05T00:00:00Z', 1234
  let range = $state<[string, string] | null>(null);
<\/script>

<Histogram
  {bins}
  binWidth="day"            // days without records are missing from the result: draw them as gaps
  timeZone="UTC"            // the buckets start at UTC midnights
  bind:range                // ['2026-02-02T00:00:00.000Z', '2026-02-16T00:00:00.000Z'): ready for the next query
/>`;
</script>

<h2>Recipe: a time histogram counted by the server</h2>
<p>
	Pass the buckets as <code>bins</code> instead of one value per record. Dates or ISO strings give a time axis whose labels follow the calendar, and the brushed range comes back in
	the same units, so it can go straight into the next query. <code>binWidth</code> also works with raw <code>values</code>: <code>binWidth="month"</code> counts them per calendar month.
</p>
<Histogram title="Records per day" subtitle={range ? `From ${range[0].slice(0, 10)} up to ${range[1].slice(0, 10)}` : 'Drag to select days'} {bins} binWidth="day" timeZone="UTC" bind:range />
<pre><code>{usage}</code></pre>
