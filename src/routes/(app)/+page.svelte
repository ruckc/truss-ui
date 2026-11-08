<script lang="ts">
	import { Button, Card, Callout } from '@ruckc/truss-ui';
	import componentCount from '../../docs/component-count.json';

	const features = [
		{ t: 'Dense and precise', d: '32px controls, 1px structure and tight tables, with Blueprint’s rigour and Material’s tonal fills, elevation and rounded surfaces.' },
		{ t: 'Zero runtime dependencies', d: 'The core needs only Svelte. Charts and graphs are plain SVG; the map brings OpenLayers as a peer you control. Fonts are bundled and served by your own build.' },
		{ t: 'Everything an app needs', d: 'Forms and pickers (no native select, date or time inputs), data tables with virtual scrolling, trees, menus, dialogs, an app shell, and more: ' + componentCount.label + ' components.' },
		{ t: 'Accessible by construction', d: 'Names, ARIA, focus and complete keyboard maps are audited for every combination of every component’s options.' },
		{ t: 'Themeable', d: 'One set of CSS tokens drives the lot, light and dark, including charts, graphs and maps.' },
		{ t: 'Tested like a library', d: 'Tens of thousands of browser tests sweep option matrices and verify behaviour: async races, geometry, routing, virtual windows.' }
	];
</script>

<svelte:head><title>Truss UI: a Svelte design system</title></svelte:head>

<div class="home">
	<section class="hero">
		<h1>Truss UI</h1>
		<p class="lede">A Svelte 5 design system for SvelteKit that blends Material 3’s tonal surfaces with Blueprint’s density and precision, built from scratch with no UI-library dependencies.</p>
		<div class="cta">
			<Button size="lg" href="/docs/getting-started/" rightIcon="chevron-right">Get started</Button>
			<Button size="lg" variant="outlined" intent="neutral" href="/docs/">Browse components</Button>
			<Button size="lg" variant="minimal" intent="neutral" href="/console/">Live demo</Button>
		</div>
		<pre class="install"><code>npm install @ruckc/truss-ui</code></pre>
	</section>

	<section class="grid" aria-label="Highlights">
		{#each features as f (f.t)}
			<Card padding="md"><h2>{f.t}</h2><p>{f.d}</p></Card>
		{/each}
	</section>

	<section>
		<h2 class="h">Packages</h2>
		<div class="pk">
			<Card href="/docs/getting-started/" padding="sm"><strong>@ruckc/truss-ui</strong><p>Core components, tokens, fonts and icons.</p></Card>
			<Card href="/docs/packages/" padding="sm"><strong>@ruckc/truss-chart</strong><p>Line, bar, donut and histogram charts in SVG.</p></Card>
			<Card href="/docs/packages/" padding="sm"><strong>@ruckc/truss-graph</strong><p>A node/edge editor with custom nodes and edge routers.</p></Card>
			<Card href="/docs/packages/" padding="sm"><strong>@ruckc/truss-ol</strong><p>An OpenLayers map styled by the tokens.</p></Card>
			<Card href="/docs/packages/" padding="sm"><strong>@ruckc/truss-markdown</strong><p>Safe Markdown with highlighted code, no HTML injection.</p></Card>
			<Card href="/docs/packages/" padding="sm"><strong>@ruckc/truss-chat</strong><p>Chat thread, messages, tool calls, composer and question form.</p></Card>
		</div>
	</section>

	<Callout intent="primary" title="This site is the demo">Every page here is built with Truss UI itself: the shell, navigation, tables, playgrounds and forms. Try the <a href="/forms/">form controls</a>, <a href="/table/">data table modes</a>, <a href="/graph/">graph editor</a> and <a href="/charts/">charts</a>.</Callout>
</div>

<style>
	.home { max-width: 1040px; margin: 0 auto; padding: 40px 24px 96px; display: grid; gap: 40px; }
	.hero h1 { margin: 0; font-size: clamp(36px, 6vw, 56px); letter-spacing: -0.02em; }
	.lede { max-width: 62ch; margin: 12px 0 20px; font-size: 18px; line-height: 1.55; color: var(--tr-on-surface-variant); }
	.cta { display: flex; flex-wrap: wrap; gap: 10px; }
	.install { display: inline-block; margin: 20px 0 0; padding: 10px 16px; background: var(--tr-surface-container); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); font: var(--tr-text-md) var(--tr-font-mono); }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 14px; }
	.grid h2 { margin: 0 0 6px; font-size: var(--tr-text-lg); }
	.grid p, .pk p { margin: 0; color: var(--tr-on-surface-variant); line-height: 1.5; }
	.h { margin: 0 0 12px; font-size: 20px; }
	.pk { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 12px; }
	.pk p { margin-top: 4px; font-size: var(--tr-text-sm); }
</style>
