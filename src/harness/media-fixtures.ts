// Local fixtures for the media components: no network. Every URL here is a data: URL built on the spot.

const svgUrl = (s: string) => `data:image/svg+xml;utf8,${encodeURIComponent(s)}`;

/** A 400x300 picture in a hue picked by `n`, labelled with `n`. */
export const pic = (n: number, w = 400, h = 300) =>
	svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="hsl(${(n * 67) % 360} 55% 45%)"/><text x="${w / 2}" y="${h / 2}" text-anchor="middle" font-size="48" fill="#fff">${n}</text></svg>`);

/** 200x100 with four solid quadrants (red, green, blue, yellow), so a crop's pixels tell where it came from. */
export const quadrants = () =>
	svgUrl('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="100" viewBox="0 0 200 100"><rect width="100" height="50" fill="#ff0000"/><rect x="100" width="100" height="50" fill="#00ff00"/><rect y="50" width="100" height="50" fill="#0000ff"/><rect x="100" y="50" width="100" height="50" fill="#ffff00"/></svg>');

/** `seconds` of 8 kHz silence as a WAV file (plays in `<audio>` and `<video>` in every browser). */
export function wav(seconds: number): string {
	const rate = 8000, n = rate * seconds, bytes = new Uint8Array(44 + n * 2), v = new DataView(bytes.buffer);
	const tag = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
	tag(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); tag(8, 'WAVE'); tag(12, 'fmt ');
	v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
	v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); tag(36, 'data'); v.setUint32(40, n * 2, true);
	let bin = '';
	for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return `data:audio/wav;base64,${btoa(bin)}`;
}

/** A WebVTT caption file with one cue. */
export const vtt = (text: string) => `data:text/vtt;charset=utf-8,${encodeURIComponent(`WEBVTT\n\n00:00.000 --> 00:02.000\n${text}\n`)}`;
