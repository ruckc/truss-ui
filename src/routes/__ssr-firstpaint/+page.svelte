<script lang="ts">
	// Test-only page (see tests/first-paint-251.spec.ts): components whose geometry and colours used to be server-rendered as inline styles.
	// The test compares this page with JavaScript off (the server render alone) against the hydrated page: the first paint must already be right.
	import { onMount } from 'svelte';
	import { Tree, Slider, Skeleton, GanttChart, EventCalendar, ImageCompare, Scroller, Masonry } from '#lib';
	import { LineChart, ColorScale } from '@ruckc/truss-chart';
	import { Map } from '@ruckc/truss-ol';
	import { CodeBlock, PatchText } from '@ruckc/truss-code';

	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
	let slide = $state(40);
	const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
	const nodes = [{ id: 'a', label: 'Root', children: [{ id: 'b', label: 'Child', children: [{ id: 'c', label: 'Grandchild' }] }] }];
	const tasks = [
		{ id: 't1', name: 'Plan', start: '2026-03-02', end: '2026-03-06', progress: 50 },
		{ id: 't2', name: 'Build', start: '2026-03-09', end: '2026-03-20', progress: 20 },
		{ id: 'm1', name: 'Ship', start: '2026-03-23', end: '2026-03-23' }
	];
	const events = [{ id: 'e1', title: 'Standup', start: '2026-03-04T09:00', end: '2026-03-04T10:30' }, { id: 'e2', title: 'Review', start: '2026-03-04T10:00', end: '2026-03-04T11:00' }];
</script>

<div class="stage">
	<section data-testid="tree"><Tree {nodes} label="Files" expanded={['a', 'b']} /></section>
	<section data-testid="slider"><Slider bind:value={slide} label="Level" /></section>
	<section data-testid="skeleton"><Skeleton variant="table" rows={3} cols={3} /></section>
	<section data-testid="gantt"><GanttChart {tasks} height={260} /></section>
	<section data-testid="calendar"><EventCalendar {events} view="week" date="2026-03-04" /></section>
	<section data-testid="compare"><ImageCompare before={gif} after={gif} position={30} /></section>
	<section data-testid="scroller"><Scroller label="s" itemWidth="9rem" gap={4}><div>x</div><div>y</div></Scroller></section>
	<section data-testid="line"><LineChart x={[1, 2, 3]} series={[{ name: 'A', values: [1, 3, 2], color: '#e11d48' }, { name: 'B', values: [2, 1, 3], color: '#0ea5e9' }]} /></section>
	<section data-testid="scale"><ColorScale low="0" high="10" size={180} /></section>
	<section data-testid="map"><Map height={300} /></section>
	<!-- #301: an edge-to-edge map filling a sized box, starting at a saved view -->
	<section data-testid="mapbare" class="mapbox"><Map variant="bare" initialView={{ center: [10, 20], zoom: 4 }} controls={{ fit: false }} attribution={{ collapsed: 'auto' }} /></section>
	<section data-testid="code"><CodeBlock code={'const a = 1;\nconst b = 2;'} lang="ts" maxLines={1} /></section>
	<section data-testid="patch"><PatchText text={'@@ -1 +1 @@\n-a\n+b'} maxHeight={80} /></section>
</div>

<style>
	.mapbox { height: 240px; }
</style>
