<script lang="ts">
	import { MediaPlayer } from '@ruckc/truss-ui';

	/** A few seconds of silence, so the demo needs no media file. */
	function wav(seconds: number) {
		const rate = 8000, n = rate * seconds, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer);
		const tag = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
		tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
		v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, n * 2, true);
		let bin = '';
		for (let i = 0; i < b.length; i += 0x8000) bin += String.fromCharCode(...b.subarray(i, i + 0x8000));
		return `data:audio/wav;base64,${btoa(bin)}`;
	}
	const clip = wav(12);
	const captions = [{ src: `data:text/vtt;charset=utf-8,${encodeURIComponent('WEBVTT\n\n00:00.000 --> 00:06.000\nA caption track plays here.\n')}`, label: 'English', srclang: 'en' }];

	const code = `<MediaPlayer kind="video" label="Product tour" src={[{ src: '/tour.webm', type: 'video/webm' }, { src: '/tour.mp4', type: 'video/mp4' }]}
  poster="/tour.jpg" tracks={[{ src: '/tour.en.vtt', label: 'English', srclang: 'en' }]} />
<MediaPlayer kind="audio" label="Episode 12" src="/episode-12.mp3" />`;
</script>

<h2>Recipe: video with captions, and audio</h2>
<p>
	Custom controls: play and pause, a seek slider that reads "0:05 of 0:12", mute and volume, a captions button (a menu when there are several tracks) and fullscreen for video.
	The sliders are native range inputs, so every key a slider should answer to works. Until the component mounts, on the server, and with <code>native</code>, the browser's own controls are shown, so playback never depends on JavaScript.
	The demo media is a few seconds of silence.
</p>
<div class="demo">
	<div class="cell" style="max-width: 560px"><MediaPlayer kind="video" label="Product tour" src={clip} tracks={captions} /></div>
	<div class="cell" style="max-width: 560px"><MediaPlayer kind="audio" label="Episode 12" src={clip} /></div>
</div>
<pre><code>{code}</code></pre>
