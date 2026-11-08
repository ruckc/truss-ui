<script lang="ts">
	import { Tour, Button, type TourStep } from '@ruckc/truss-ui';

	let open = $state(false);
	let step = $state(0);
	let mode = $state<'steps' | 'overview'>('steps');
	let intro = $state(false);

	const steps: TourStep[] = [
		{ target: '#tour-demo-new', title: 'Create something', text: 'Start a new project from here.', placement: 'bottom' },
		{ target: '#tour-demo-share', title: 'Share it', text: 'Invite people to collaborate.', placement: 'right' },
		{ target: '#tour-demo-missing', title: 'Skipped', text: 'This target does not exist, so the step is skipped.' },
		{ target: '#tour-demo-help', title: 'Get help', text: 'Open the guide at any time.', placement: 'top' }
	];

	// an intro: tiles with a target get a numbered marker and a line, tiles without one are plain entries
	const tiles: TourStep[] = [
		{ title: 'Plan a route', text: 'Draw it on the map, or import a GPX file.' },
		{ target: '#tour-demo-share', title: 'Share', text: 'Send a link to your route.' },
		{ title: 'Works offline', text: 'Download an area before you leave.' },
		{ target: '#tour-demo-help', title: 'Help', text: 'The guide is always one click away.' }
	];

	const introCode = `<Tour bind:open steps={tiles} mode="overview" placement="centre">
  {#snippet header()}<img src={logo} alt="" /><h2>Topomaps</h2><p>Maps for the backcountry</p>{/snippet}
  <p>Here is what you can do.</p>
  {#snippet footer({ finish, skip })}
    <small>Not for navigation.</small>
    <Button variant="minimal" onclick={skip}>Not now</Button>
    <Button onclick={finish}>Get started</Button>
  {/snippet}
</Tour>`;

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
	A step with no <code>target</code> is listed in the overview with no marker or line, and in <code>steps</code> mode it is a centred card with no spotlight (it still counts in "n of m").
	Targets are looked up when the tour opens and whenever the layout changes, so they must be in the page by then. Under reduced motion the connector animation and transitions are off.
</p>
<div class="demo">
	<div class="cell stage">
		<Button id="tour-demo-new" variant="tonal">New</Button>
		<Button id="tour-demo-share" variant="outlined">Share</Button>
		<Button id="tour-demo-help" variant="minimal">Help</Button>
		<span class="sp"></span>
		<Button onclick={() => { mode = 'steps'; step = 0; open = true; }}>Start tour</Button>
		<Button variant="outlined" onclick={() => { intro = false; mode = 'overview'; open = true; }}>Show overview</Button>
		<Button variant="outlined" onclick={() => { intro = true; mode = 'overview'; open = true; }}>Show intro</Button>
	</div>
</div>
{#snippet head()}
	<div class="brand"><span class="logo" aria-hidden="true"></span><div><h2 class="name">Topomaps</h2><p class="tag">Maps for the backcountry</p></div></div>
{/snippet}
{#snippet lead()}<p class="lead">Here is what you can do.</p>{/snippet}
{#snippet foot({ finish, skip }: { finish: () => void; skip: () => void })}
	<div class="foot">
		<small>Not for navigation.</small>
		<span class="acts"><Button variant="minimal" size="sm" onclick={skip}>Not now</Button><Button size="sm" onclick={finish}>Get started</Button></span>
	</div>
{/snippet}
{#if intro}
	<Tour bind:open steps={tiles} mode="overview" placement="centre" header={head} footer={foot}>{@render lead()}</Tour>
{:else}
	<Tour bind:open bind:step {steps} {mode} />
{/if}
<pre><code>{code}</code></pre>
<pre><code>{introCode}</code></pre>

<style>
	.stage { display: flex; flex-wrap: wrap; gap: var(--tr-space-3); align-items: center; }
	.sp { flex: 1; }
	.brand { display: flex; align-items: center; gap: var(--tr-space-3); }
	.logo { width: 2rem; height: 2rem; border-radius: var(--tr-radius-md); background: var(--tr-primary); }
	.name { margin: 0; font: 600 var(--tr-text-lg) / 1.2 var(--tr-font-sans); }
	.tag, .lead { margin: 0; color: var(--tr-on-surface-variant); }
	.foot { display: flex; align-items: center; justify-content: space-between; gap: var(--tr-space-3); }
	.foot small { color: var(--tr-on-surface-variant); }
	.acts { display: inline-flex; gap: var(--tr-space-2); }
</style>
