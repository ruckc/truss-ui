<script lang="ts">
	import { Button, Lightbox } from '@ruckc/truss-ui';

	const pic = (n: number) =>
		`data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="hsl(${n * 70} 50% 42%)"/><text x="600" y="430" text-anchor="middle" font-size="160" fill="#fff">${n}</text></svg>`)}`;
	const items = [1, 2, 3, 4].map((n) => ({ src: pic(n), alt: `Sample picture ${n}`, caption: `Picture ${n} of 4: a caption is shown and announced.` }));
	let open = $state(false);
	let index = $state(0);

	const code = `<Lightbox {items} bind:open bind:index loop />
<Button onclick={() => (open = true)}>Open viewer</Button>`;
</script>

<h2>Recipe: a picture viewer</h2>
<p>
	<code>Lightbox</code> is a native modal <code>&lt;dialog&gt;</code>, so the page behind is inert and focus returns to the button that opened it.
	Arrow keys, a swipe or the side buttons move between pictures. The mouse wheel, a two-finger pinch, double-click, the zoom buttons and <kbd>+</kbd> <kbd>-</kbd> <kbd>0</kbd> zoom;
	a zoomed picture is dragged, or moved with the arrow keys. Escape, the close button or a swipe down closes it. Bind <code>open</code> and <code>index</code> to drive it.
</p>
<div class="demo">
	<div class="cell">
		<Button onclick={() => (open = true)}>Open viewer</Button>
		<p>Last shown: picture {index + 1}</p>
		<Lightbox {items} bind:open bind:index loop />
	</div>
</div>
<pre><code>{code}</code></pre>
