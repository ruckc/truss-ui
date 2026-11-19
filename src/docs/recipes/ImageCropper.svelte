<script lang="ts">
	import { ImageCropper, type CropResult } from '@ruckc/truss-ui';

	const photo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e86a3a"/><stop offset="1" stop-color="#3a6ae8"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="320" cy="200" r="110" fill="#ffffff" fill-opacity="0.8"/></svg>')}`;
	let preview = $state('');
	let info = $state('');

	function done(r: CropResult) {
		if (preview) URL.revokeObjectURL(preview);
		preview = r.blob ? URL.createObjectURL(r.blob) : '';
		info = `${r.rect.width} x ${r.rect.height} px, ${r.blob?.size ?? 0} bytes`;
	}

	const code = `<ImageCropper src={url} oncrop={(r) => upload(r.blob)} />

<!-- or drive it yourself -->
<ImageCropper bind:this={cropper} src={url} actions={false} aspect={1} />
const { canvas, blob } = await cropper.crop();`;
</script>

<h2>Recipe: crop to an aspect ratio</h2>
<p>
	Drag the box to move it and a handle to resize it, or pick a ratio. The box is a focus stop: arrow keys move it, <kbd>Shift</kbd> with an arrow resizes it, <kbd>+</kbd> and <kbd>-</kbd> grow and shrink it.
	The result is a canvas and a Blob at the source resolution (<code>type</code> and <code>quality</code> choose the encoding), produced in the browser; nothing is uploaded.
	A picture from another origin needs CORS headers and <code>crossorigin="anonymous"</code>.
</p>
<div class="demo">
	<div class="cell" style="max-width: 560px">
		<ImageCropper src={photo} alt="A gradient with a white disc" oncrop={done} />
		{#if preview}<p>Cropped to {info}:</p><img src={preview} alt="The cropped result" style="max-width: 100%" />{/if}
	</div>
</div>
<pre><code>{code}</code></pre>
