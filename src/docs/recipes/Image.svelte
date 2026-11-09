<script lang="ts">
	import { Image } from '@ruckc/truss-ui';

	const svg = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160"><rect width="90" height="160" fill="#36c"/><circle cx="45" cy="30" r="18" fill="#fff"/></svg>')}`;

	const code = `<Image ratio="1 / 1.1" fit="cover" position="top">
  <enhanced:img src="./shot.png?w=900;600;300" alt="Phone screenshot" sizes="316px" />
</Image>`;
</script>

<h2>Recipe: a custom picture (enhanced-img) and a crop position</h2>
<p>
	Pass the image as <code>children</code> to replace the built-in <code>&lt;img&gt;</code>, for example the <code>&lt;picture&gt;</code> that <code>@sveltejs/enhanced-img</code> produces.
	The component fills the frame with the descendant <code>img</code>, applies <code>fit</code> and <code>position</code> (<code>object-position</code>, for example <code>top</code> to crop a tall screenshot from the top) and watches its <code>load</code> and <code>error</code> events, including an image that finished before hydration.
</p>
<div class="demo">
	<div class="cell" style="width: 160px">
		<Image ratio="1 / 1" fit="cover" position="top">
			<picture><source srcset={svg} type="image/svg+xml" /><img src={svg} alt="Tall sample cropped from the top" /></picture>
		</Image>
	</div>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: prerendered pages</h2>
<p>
	On the server, and until the component mounts, the image is plain and visible: no placeholder, no opacity fade. Once mounted, the placeholder and fade begin only if the image is not yet complete, so a prerendered above-the-fold image is never hidden waiting for JavaScript and a cached one never flashes the skeleton.
</p>
