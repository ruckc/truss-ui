<script lang="ts">
	import { Button, ImageCropper, type CropRect, type CropResult } from '@ruckc/truss-ui';

	const photo = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e86a3a"/><stop offset="1" stop-color="#3a6ae8"/></linearGradient></defs><rect width="640" height="400" fill="url(#g)"/><circle cx="320" cy="200" r="110" fill="#ffffff" fill-opacity="0.8"/></svg>')}`;
	let preview = $state('');
	let info = $state('');

	function done(r: CropResult) {
		if (preview) URL.revokeObjectURL(preview);
		preview = r.blob ? URL.createObjectURL(r.blob) : '';
		info = `${r.rect.width} x ${r.rect.height} px, ${r.blob?.size ?? 0} bytes`;
	}

	let redactions = $state<CropRect[]>([]);
	let shot = $state('');
	let draft = $state<{ src: string; redactions: CropRect[] }>();
	// a draft is the picture and its rectangles: restore both in one go, so the new src keeps the restored rectangles
	const save = () => (draft = { src: shot, redactions: $state.snapshot(redactions) });
	function restore() {
		shot = draft!.src;
		redactions = draft!.redactions;
	}
	let redacted = $state('');
	function burned(r: CropResult) {
		if (redacted) URL.revokeObjectURL(redacted);
		redacted = r.blob ? URL.createObjectURL(r.blob) : '';
	}
	const screenshot = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#f4f5f7"/><rect width="640" height="44" fill="#2d3a8c"/><text x="20" y="28" font-family="sans-serif" font-size="16" fill="#fff">Account settings</text><text x="20" y="96" font-family="sans-serif" font-size="15" fill="#222">Email: jane.doe@example.com</text><text x="20" y="132" font-family="sans-serif" font-size="15" fill="#222">Card: 4111 1111 1111 1111</text><text x="20" y="168" font-family="sans-serif" font-size="15" fill="#222">The Save button does nothing when I click it.</text><rect x="20" y="200" width="96" height="34" rx="6" fill="#2d3a8c"/><text x="46" y="222" font-family="sans-serif" font-size="14" fill="#fff">Save</text></svg>')}`;
	shot = screenshot;
	const redactCode = `<!-- a feedback screenshot: black out what must not be sent, then upload the Blob -->
<ImageCropper src={screenshot} tools={['redact']} bind:redactions oncrop={(r) => attach(r.blob)} />

<!-- crop and redact in one editor; a redaction outside the crop is dropped, one across its edge is clipped -->
<ImageCropper src={url} tools={['crop', 'redact']} bind:mode bind:redactions fill="#000" />

<!-- restore a saved draft: the picture first, then its rectangles (or both in the same update).
     Rectangles set before an await and the src after it are cleared by the new src. -->
async function restore(saved) {
	const url = URL.createObjectURL(await saved.blob); // wait for everything first
	src = url;
	redactions = saved.redactions;
}`;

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

<h2>Recipe: redact a screenshot before sending it</h2>
<p>
	With <code>tools</code> including <code>'redact'</code>, drag on the picture to cover a region with a filled rectangle (<code>fill</code>, black by default). Drag a rectangle
	to move it and its handles to resize it; <em>Remove redaction</em> or <kbd>Delete</kbd> deletes the selected one. From the keyboard, <em>Add redaction</em> places one
	in the middle, and each rectangle is a focus stop with the crop box's keys (arrows move, <kbd>Shift</kbd> with an arrow resizes, <kbd>+</kbd> and <kbd>-</kbd> scale).
	The rectangles are kept in <code>redactions</code> (bindable, in source pixels, so they stay put when the picture is zoomed or resized). A new <code>src</code> on its own
	clears them (and drops a draw or drag still in progress). To restore a saved draft, set <code>src</code> first and <code>redactions</code> after it, or both in the
	same update, as <em>Restore draft</em> does: rectangles set in one tick and the <code>src</code> in a later one (after an <code>await</code>, say) are cleared by the new picture.
</p>
<p>
	The export burns them into the pixels: the area is cleared and filled, so neither the canvas nor the Blob holds anything of what was under a redaction (and a freshly
	encoded Blob carries no metadata of the original). The <code>fill</code> is read once through a canvas and used, opaque, on screen and in the export; a value it cannot
	parse falls back to black. A redaction that is not a rectangle of finite numbers makes <code>crop()</code> reject with a <code>RedactionError</code> and export nothing. With both tools a redaction wholly outside the crop is dropped and one across its edge is clipped;
	<code>CropResult.redactions</code> lists what was burned, in the export's pixels. <code>tools={['redact']}</code> has no crop box and exports the whole picture.
</p>
<div class="demo">
	<div class="cell" style="max-width: 640px">
		<ImageCropper src={shot} alt="A settings page with an email address and a card number" tools={['redact']} bind:redactions oncrop={burned} />
		<p>
			{redactions.length} redaction{redactions.length === 1 ? '' : 's'}
			<Button size="sm" variant="outlined" onclick={save}>Save draft</Button>
			<Button size="sm" variant="outlined" disabled={!draft} onclick={restore}>Restore draft</Button>
		</p>
		{#if redacted}<img src={redacted} alt="The redacted screenshot" style="max-width: 100%" />{/if}
	</div>
</div>
<pre><code>{redactCode}</code></pre>
