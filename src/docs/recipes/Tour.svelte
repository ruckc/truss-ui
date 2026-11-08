<script lang="ts">
	import { Tour, Button, type TourStep } from '@ruckc/truss-ui';

	let open = $state(false);
	let step = $state(0);
	let mode = $state<'steps' | 'overview'>('steps');

	const steps: TourStep[] = [
		{ target: '#tour-demo-new', title: 'Create something', text: 'Start a new project from here.', placement: 'bottom' },
		{ target: '#tour-demo-share', title: 'Share it', text: 'Invite people to collaborate.', placement: 'right' },
		{ target: '#tour-demo-missing', title: 'Skipped', text: 'This target does not exist, so the step is skipped.' },
		{ target: '#tour-demo-help', title: 'Get help', text: 'Open the guide at any time.', placement: 'top' }
	];

	const code = `<Tour bind:open bind:step {steps} mode="steps" onfinish={() => save()} />

const steps = [
  { target: '#new', title: 'Create something', text: 'Start a new project.' },
  { target: someElement, title: 'Share it', placement: 'right' }
];`;
</script>

<h2>Recipe: an intro tour</h2>
<p>
	Point at real controls with a CSS selector or an element. <code>steps</code> mode shows one popover at a time (Next, Back, Skip, Done; the arrow keys work too), and
	<code>overview</code> mode lists every callout in one card with numbered markers and a line from each entry to its target. The tour is a fixed overlay rather than a native dialog,
	so the spotlight and callouts can sit between the page and the tour. Focus moves into the tour and stays there, Escape skips it, and focus returns to the control you started it from.
	While a step is highlighted its target is described by the step text. A step whose target cannot be found is skipped, and a tour with no findable target closes at once.
	Targets are looked up when the tour opens and whenever the layout changes, so they must be in the page by then. Under reduced motion the connector animation and transitions are off.
</p>
<div class="demo">
	<div class="cell stage">
		<Button id="tour-demo-new" variant="tonal">New</Button>
		<Button id="tour-demo-share" variant="outlined">Share</Button>
		<Button id="tour-demo-help" variant="minimal">Help</Button>
		<span class="sp"></span>
		<Button onclick={() => { mode = 'steps'; step = 0; open = true; }}>Start tour</Button>
		<Button variant="outlined" onclick={() => { mode = 'overview'; open = true; }}>Show overview</Button>
	</div>
</div>
<Tour bind:open bind:step {steps} {mode} />
<pre><code>{code}</code></pre>

<style>
	.stage { display: flex; flex-wrap: wrap; gap: var(--tr-space-3); align-items: center; }
	.sp { flex: 1; }
</style>
