<script lang="ts">
	import { Gallery } from '@ruckc/truss-ui';

	const pic = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="hsl(${n * 55} 50% 42%)"/><text x="600" y="430" text-anchor="middle" font-size="160" fill="#fff">${n}</text></svg>`)}`;
	const items = [1, 2, 3, 4, 5, 6].map((n) => ({ src: pic(n), alt: `Trip photo ${n}`, caption: `Day ${n}` }));

	const code = `<Gallery label="Trip photos" items={[{ src: '/trip/1.jpg', thumb: '/trip/1-small.jpg', alt: 'The harbour', caption: 'Day 1' }, ...]} captions />`;
</script>

<h2>Recipe: a thumbnail grid that opens a viewer</h2>
<p>
	Each thumbnail is a button. Pressing one opens a <code>Lightbox</code> at that picture, and closing it puts focus back on the thumbnail. Give each item a smaller <code>thumb</code> to keep the grid light;
	<code>columns</code> sets the smallest thumbnail width and <code>ratio</code> the crop.
</p>
<div class="demo">
	<div class="cell"><Gallery label="Trip photos" {items} captions ratio={4 / 3} /></div>
</div>
<pre><code>{code}</code></pre>
