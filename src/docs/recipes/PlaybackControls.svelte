<script lang="ts">
	import { PlaybackControls } from '@ruckc/truss-ui';
	import { LineChart } from '@ruckc/truss-chart';

	// 1. Assembly steps: the controls own the clock and step through labelled stages
	const stages = ['Base plate', 'Axle', 'Wheels', 'Chassis', 'Motor', 'Roof'];
	let step = $state(0);
	let stepping = $state(false);

	// 2. A mechanism in motion: one crank turn (0..1) over 4 seconds drives a LineChart cursor every frame
	const r = 40, l = 120;
	const angle = Array.from({ length: 73 }, (_, i) => i * 5);
	const rad = (deg: number) => (deg * Math.PI) / 180;
	const position = angle.map((a) => Math.round((r * (1 - Math.cos(rad(a))) + ((r * r) / (2 * l)) * Math.sin(rad(a)) ** 2) * 10) / 10);
	let turn = $state(0);
	let turning = $state(false);
	let speed = $state(1);
	const crank = $derived(turn * 360);

	const usage = `<!-- discrete: value is the step index; one step a second while playing -->
<PlaybackControls label="Assembly" steps={['Base plate', 'Axle', 'Wheels', 'Chassis', 'Motor', 'Roof']}
  ticks="labels" bind:value={step} bind:playing onstep={(i, name) => showStage(i)} />

<!-- continuous: value runs 0..1 over duration seconds; loop, and a cursor that follows every frame -->
<PlaybackControls label="Crank" duration={4} loop bind:value={turn} bind:playing bind:speed />
<LineChart x={angle} series={[{ name: 'Position', values: position }]} cursor={turn * 360} />

<!-- your own clock (a 3D engine's loop): the controls only set playing; you write value -->
<PlaybackControls label="Simulation" clock={false} bind:playing bind:value={t} />`;
</script>

<h2>Recipe: step through an assembly</h2>
<p>
	Give <code>steps</code> an array of labels and bind <code>value</code> (the step index): the slider reads "Step 3 of 6: Wheels" and, with <code>ticks="labels"</code>, the names sit
	under it (use the default tick marks for many or long steps). While playing, the component's own clock moves on one step every <code>interval</code> seconds (times the speed) and stops on the
	last step; <code>onstep</code> fires for every step the controls or the clock take, not for a <code>value</code> you set. Space or K plays and pauses, the arrows step, Home and End jump, from
	anywhere in the controls, and a move made with a button or a key is announced politely. The controls are a named <code>group</code> rather than a toolbar: a toolbar's arrow keys move focus,
	here they move the playback, so every control keeps its own tab stop.
</p>
<div class="demo">
	<PlaybackControls label="Assembly" steps={stages} ticks="labels" bind:value={step} bind:playing={stepping} />
	<p class="stage">Showing: {stages[step]}</p>
</div>

<h2>Recipe: drive a mechanism and a chart cursor</h2>
<p>
	Without <code>steps</code>, <code>value</code> runs from 0 to 1 over <code>duration</code> seconds, every animation frame. Map it onto your animation (here a crank angle) and onto a LineChart's
	<code>cursor</code>, which is cheap to move each frame. <code>loop</code> wraps at the end; the speed menu is bindable as <code>speed</code>. <code>autoplay</code> starts on mount, but never for a
	visitor who prefers reduced motion. If your own render loop already ticks, set <code>clock={'{false}'}</code>: the controls then only set <code>playing</code> and the position, and you advance
	<code>value</code>.
</p>
<p>
	In continuous mode <code>onchange</code> fires every animation frame while playing, so keep it cheap (or bind <code>value</code> and derive from it). One frame moves the clock by at most
	0.25 s, so a tab coming back from the background does not jump; the other side of that cap is that below 4 frames a second the clock runs slower than real time.
	The clock also holds while the slider is pressed, so a drag is not overtaken.
</p>
<p>
	Playing at the end without <code>loop</code> stops at once (the Play button starts over from 0). To start a run from your own code, set <code>value</code> before
	<code>playing</code>, or in the same tick: <code>value = 0; playing = true;</code>.
</p>
<div class="demo">
	<PlaybackControls label="Crank" duration={4} loop bind:value={turn} bind:playing={turning} bind:speed />
	<LineChart title="Piston position" height={160} x={angle} series={[{ name: 'Position', values: position }]} xLabel="Crank angle (°)" yLabel="Position (mm)" xFormat={(v) => `${Math.round(+v)}°`} cursor={crank} cursorReadout />
</div>
<pre><code>{usage}</code></pre>

<style>
	.demo { display: grid; gap: 12px; margin-block: 12px; }
	.stage { margin: 0; font-variant-numeric: tabular-nums; }
</style>
