<script lang="ts">
	import { Scroller } from '@ruckc/truss-ui';

	const shot = (hue: number, n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 460"><rect width="260" height="460" fill="hsl(${hue} 55% 45%)"/><text x="130" y="236" text-anchor="middle" font-size="32" fill="#fff">Screen ${n}</text></svg>`)}`;
	const shots = [1, 2, 3, 4, 5].map((n) => ({ n, src: shot(n * 60, n) }));

	const code = `<Scroller label="Library screenshots" itemWidth="260px" gap={4} snap="start">
  <img src="/shots/library.png" alt="The song library" />
  <img src="/shots/practice.png" alt="Practice mode" />
  <img src="/shots/settings.png" alt="Settings" />
</Scroller>`;
	const controls = `<Scroller label="Featured cards" itemWidth="18rem" snap="center" controls>
  <Card>...</Card>
  <Card>...</Card>
</Scroller>`;
</script>

<h2>Recipe: a strip of screenshots</h2>
<p>
	Each direct child is one item, <code>itemWidth</code> sets its width, and images inside fill it with rounded corners from the radius tokens.
	The strip is a <code>region</code> named by <code>label</code>. It takes <code>tabindex="0"</code> only when the screenshots do not fit, so keyboard users can scroll it with the arrow keys
	and a strip that fits adds no tab stop. <code>snap</code> is <code>start</code>, <code>center</code> or <code>none</code>.
</p>
<div class="demo">
	<div class="cell" style="max-width: 640px">
		<Scroller label="Library screenshots" itemWidth="160px" gap={4} snap="start">
			{#each shots as s (s.n)}<img src={s.src} alt="Screen {s.n}" />{/each}
		</Scroller>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: previous and next buttons</h2>
<p>
	<code>controls</code> adds buttons over the strip while it overflows; each disables at its end. Edges that have more content fade out (turn that off with <code>fade=&#123;false&#125;</code>).
	Scrolling is smooth, and instant when the visitor prefers reduced motion.
</p>
<div class="demo">
	<div class="cell" style="max-width: 640px">
		<Scroller label="More screens" itemWidth="160px" snap="center" controls>
			{#each shots as s (s.n)}<img src={s.src} alt="Screen {s.n}" />{/each}
		</Scroller>
	</div>
</div>
<pre><code>{controls}</code></pre>
