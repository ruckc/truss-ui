<script lang="ts">
	import { Carousel } from '@ruckc/truss-ui';

	const pic = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="360" viewBox="0 0 800 360"><rect width="800" height="360" fill="hsl(${n * 80} 50% 40%)"/><text x="400" y="220" text-anchor="middle" font-size="120" fill="#fff">${n}</text></svg>`)}`;
	const stories = [1, 2, 3, 4].map((n) => ({ n, src: pic(n) }));
	let index = $state(0);

	const code = `<Carousel label="Featured stories" items={stories} bind:index autoplay interval={6000}>
  {#snippet slide(story)}<img src={story.src} alt={story.title} />{/snippet}
</Carousel>`;
</script>

<h2>Recipe: featured stories</h2>
<p>
	The WAI-ARIA carousel pattern: a <code>region</code> with <code>aria-roledescription="carousel"</code>, slides named "2 of 4", previous and next buttons, dots, and a live region that is
	<code>off</code> while it rotates by itself. Slides sit in a scroll-snap strip, so touch swipes and trackpads work natively, and only the current slide is interactive.
	Add <code>autoplay</code> for a start/stop button; rotation pauses while the pointer is over the carousel or focus is inside it, and never runs under reduced motion.
</p>
<div class="demo">
	<div class="cell" style="max-width: 560px">
		<Carousel label="Featured stories" items={stories} bind:index>
			{#snippet slide(story)}<img src={story.src} alt="Story {story.n}" style="display:block;width:100%;height:auto" />{/snippet}
		</Carousel>
		<p>Showing slide {index + 1}</p>
	</div>
</div>
<pre><code>{code}</code></pre>
