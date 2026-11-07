<script lang="ts">
	import { ImageCompare } from '@ruckc/truss-ui';

	const svg = (fill: string, text: string) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><circle cx="80" cy="45" r="30" fill="${fill}"/><text x="80" y="50" text-anchor="middle" font-size="12" fill="#fff">${text}</text></svg>`)}`;
	let position = $state(50);
	let mode = $state<'split' | 'side-by-side' | 'before' | 'after'>('split');

	const code = `<ImageCompare before="/source.png" after="/traced.svg" bind:position ratio="4/3" checkerboard />`;
	const modes = `<ImageCompare before={src} after={traced} bind:mode toolbar />`;
	const custom = `<ImageCompare orientation="vertical" beforeLabel="Original" afterLabel="Traced">
  {#snippet before()}<canvas bind:this={a}></canvas>{/snippet}
  {#snippet after()}<canvas bind:this={b}></canvas>{/snippet}
</ImageCompare>`;
</script>

<h2>Recipe: compare a source with its output</h2>
<p>
	Pass two image URLs. The divider is one <code>slider</code>: drag anywhere on the frame, or focus it and use the arrow keys (1%), Page Up / Page Down (10%), Home and End.
	<code>checkerboard</code> sits behind transparent images and follows the light and dark theme. Bind <code>position</code> to read or set the divider (0 to 100).
</p>
<div class="demo">
	<div class="cell">
		<ImageCompare before={svg('#c33', 'Before')} after={svg('#36c', 'After')} bind:position checkerboard ratio="16/9" />
		<p>Position: {Math.round(position)}%</p>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: four views with the built-in toolbar</h2>
<p><code>toolbar</code> adds a switcher for <code>mode</code>: the split divider, both images side by side, or either one alone.</p>
<div class="demo">
	<div class="cell"><ImageCompare before={svg('#c33', 'Before')} after={svg('#36c', 'After')} bind:mode toolbar /></div>
</div>
<pre><code>{modes}</code></pre>

<h2>Recipe: custom content, vertical divider</h2>
<p><code>before</code> and <code>after</code> also take snippets, so a canvas or an inline SVG can be compared. Each side is named by its label.</p>
<pre><code>{custom}</code></pre>
