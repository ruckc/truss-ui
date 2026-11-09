<script lang="ts">
	import { Tour, Button, type TourStep } from '@ruckc/truss-ui';

	let open = $state(false);
	let step = $state(0);
	let mode = $state<'steps' | 'overview'>('steps');
	let kind = $state<'basic' | 'intro'>('basic');
	let layers = $state(false);
	let announced = $state<number[]>([]);

	const steps: TourStep[] = [
		{ target: '#tour-demo-new', title: 'Create something', text: 'Start a new project from here.', placement: 'bottom' },
		{ target: '#tour-demo-share', title: 'Share it', text: 'Invite people to collaborate.', placement: 'right' },
		{ target: '#tour-demo-missing', title: 'Skipped', text: 'This target does not exist, so the step is skipped.' },
		{ target: '#tour-demo-help', title: 'Get help', text: 'Open the guide at any time.', placement: 'top' }
	];

	// a topomaps-like intro: a grouped toolbar callout, no number badges, curved connectors that never cross, and a switch to the step-by-step tour
	const tiles: TourStep[] = [
		{ title: 'Plan a route', text: 'Draw it on the map, or import a GPX file.' },
		{ target: ['#tour-demo-new', '#tour-demo-share', '#tour-demo-layers'], title: 'The toolbar', text: 'Start, share and switch map layers from one place.', placement: 'bottom' },
		{ target: '#tour-demo-panel', title: 'Layers', text: 'Terrain, trails and weather live in this panel.', placement: 'left' },
		{ title: 'Works offline', text: 'Download an area before you leave.' },
		{ target: '#tour-demo-help', title: 'Help', text: 'The guide is always one click away.' }
	];

	// onstep opens the UI the step points at; the tour measures again afterwards (and waits for a returned promise)
	const onstep = (i: number) => {
		announced = [...announced.slice(-5), i];
		if (tiles[i]?.title === 'Layers') layers = true;
	};

	const introCode = `<Tour bind:open bind:mode steps={tiles} mode="overview" placement="centre"
  connector="curve" markers={false} stepper="segments" tourLabel="Take the tour"
  onstep={(i) => (layersOpen = tiles[i].title === 'Layers')}>
  {#snippet header()}<img src={logo} alt="" /><h2>Topomaps</h2><p>Maps for the backcountry</p>{/snippet}
  <p>Here is what you can do.</p>
</Tour>

const tiles = [
  { title: 'Plan a route', text: 'Draw it on the map.' },                      // no target: listed without a number
  { target: ['#new', '#share', '#layers'], title: 'The toolbar', text: '…' }, // a group: one ring, one line
  { target: '#panel', title: 'Layers', text: '…', placement: 'left' }
];`;

	const code = `<Tour bind:open bind:step {steps} mode="steps" stepper="dots" onfinish={() => save()} />

const steps = [
  { target: '#new', title: 'Create something', text: 'Start a new project.' },
  { target: someElement, title: 'Share it', placement: 'right' }
];`;
</script>

<h2>Recipe: an intro tour</h2>
<p>
	Point at real controls with a CSS selector or an element. <code>steps</code> mode shows one popover at a time (Next, Back, Skip, Done; the arrow keys work too), and
	<code>overview</code> mode lists every callout in one card with a line from each entry to its target. The tour is a fixed overlay rather than a native dialog,
	so the spotlight and callouts can sit between the page and the tour. Focus moves into the tour and stays there, Escape skips it, and focus returns to the control you started it from.
	While a step is highlighted its target is described by the step text. A step whose target cannot be found is skipped, and a tour with no findable target closes at once.
	A step with no <code>target</code> is listed in the overview with no marker or line, and in <code>steps</code> mode it is a centred card with no spotlight (it still counts in "n of m").
	The numbers in the overview count only the steps that have a target, so plain steps do not take one.
</p>
<p>
	<code>connector</code> is <code>straight</code>, <code>curve</code> or <code>none</code>; it defaults to <code>straight</code> in the overview and to none in <code>steps</code> mode, where setting it draws a line from the popover to the target. A curve leaves the card edge nearest its target, level with its row, and arrives
	perpendicular to the target; in the overview, entries whose targets are left or right of the card are listed top to bottom so the curves never cross. <code>target</code> may be an array
	(selectors and elements): the group is spotlit as one ring with one line and one marker. <code>markers={'{false}'}</code> drops the numbers. The ring takes its radius from the target's
	<code>border-radius</code> (plus <code>padding</code>); the <code>radius</code> prop or <code>--tr-tour-ring-radius</code> override it, in that order. Style the lines with
	<code>--tr-tour-link-color</code> and <code>--tr-tour-link-width</code>.
</p>
<p>
	Targets are looked up when the tour opens and whenever the layout changes: on resize and scroll, when a target changes size, every frame for about 600&nbsp;ms after each step, and when any
	transition or animation ends. Call <code>remeasure()</code> on the component after moving a target in a way the tour cannot see. <code>onstep(i)</code> runs on opening and on every step,
	before the target is measured, so it can open the UI the step points at; the tour measures again afterwards and waits for a promise you return. Under reduced motion the ring and connector animations are off.
</p>
<div class="demo">
	<div class="cell stage">
		<div class="bar" role="toolbar" aria-label="Map tools">
			<Button id="tour-demo-new" variant="tonal">New</Button>
			<Button id="tour-demo-share" variant="outlined">Share</Button>
			<Button id="tour-demo-layers" variant="outlined" onclick={() => (layers = !layers)}>Layers</Button>
		</div>
		<Button id="tour-demo-help" variant="minimal">Help</Button>
		<span class="sp"></span>
		<Button onclick={() => { kind = 'basic'; mode = 'steps'; step = 0; open = true; }}>Start tour</Button>
		<Button variant="outlined" onclick={() => { kind = 'basic'; mode = 'overview'; open = true; }}>Show overview</Button>
		<Button variant="outlined" onclick={() => { kind = 'intro'; mode = 'overview'; step = 0; layers = true; open = true; }}>Show intro</Button>
	</div>
	{#if layers}<div class="cell panel" id="tour-demo-panel">Terrain, trails and weather</div>{/if}
	<p class="log">onstep: {announced.join(', ') || 'none yet'}</p>
</div>
{#snippet head()}
	<div class="brand"><span class="logo" aria-hidden="true"></span><div><h2 class="name">Topomaps</h2><p class="tag">Maps for the backcountry</p></div></div>
{/snippet}
{#snippet lead()}<p class="lead">Here is what you can do.</p>{/snippet}
{#if kind === 'intro'}
	<Tour bind:open bind:step bind:mode steps={tiles} placement="centre" connector="curve" markers={false} stepper="segments" tourLabel="Take the tour" {onstep} header={head}>{@render lead()}</Tour>
{:else}
	<Tour bind:open bind:step bind:mode {steps} stepper="dots" />
{/if}
<pre><code>{code}</code></pre>
<pre><code>{introCode}</code></pre>

<style>
	.stage { display: flex; flex-wrap: wrap; gap: var(--tr-space-3); align-items: center; }
	.bar { display: inline-flex; gap: var(--tr-space-2); padding: var(--tr-space-1); border-radius: var(--tr-radius-lg); }
	.panel { margin-top: var(--tr-space-3); width: fit-content; }
	.log { margin: var(--tr-space-2) 0 0; color: var(--tr-on-surface-variant); font-size: var(--tr-text-xs); }
	.sp { flex: 1; }
	.brand { display: flex; align-items: center; gap: var(--tr-space-3); }
	.logo { width: 2rem; height: 2rem; border-radius: var(--tr-radius-md); background: var(--tr-primary); }
	.name { margin: 0; font: 600 var(--tr-text-lg) / 1.2 var(--tr-font-sans); }
	.tag, .lead { margin: 0; color: var(--tr-on-surface-variant); }
</style>
