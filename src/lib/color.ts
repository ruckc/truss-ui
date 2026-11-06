export type RGB = { r: number; g: number; b: number };
export type HSV = { h: number; s: number; v: number };

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
const h2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');

/** Accepts #rgb, #rgba, #rrggbb, #rrggbbaa (with or without #). */
export function parseHex(text: string): (RGB & { a: number }) | null {
	let t = text.trim().replace(/^#/, '');
	if (/^[0-9a-f]{3,4}$/i.test(t)) t = t.replace(/./g, '$&$&');
	if (!/^([0-9a-f]{6}|[0-9a-f]{8})$/i.test(t)) return null;
	const n = (i: number) => parseInt(t.slice(i, i + 2), 16);
	return { r: n(0), g: n(2), b: n(4), a: t.length === 8 ? n(6) / 255 : 1 };
}
export const toHex = ({ r, g, b }: RGB, a?: number) => `#${h2(r)}${h2(g)}${h2(b)}${a != null && a < 1 ? h2(a * 255) : ''}`;

export function rgbToHsv({ r, g, b }: RGB): HSV {
	const R = r / 255, G = g / 255, B = b / 255;
	const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
	let h = 0;
	if (d) h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
	return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}
export function hsvToRgb({ h, s, v }: HSV): RGB {
	const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
	return { r: Math.round(f(5) * 255), g: Math.round(f(3) * 255), b: Math.round(f(1) * 255) };
}
/** WCAG relative luminance contrast ratio. */
export function contrast(a: RGB, b: RGB) {
	const L = ({ r, g, b }: RGB) => [r, g, b].map((c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
	const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}
export { clamp };
