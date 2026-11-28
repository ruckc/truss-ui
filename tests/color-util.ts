import type { Locator, Page } from '@playwright/test';

/** [r, g, b] in 0-255 sRGB (gamut-clipped) and alpha in 0-1. */
export type Rgba = [number, number, number, number];

const enc = (x: number) => 255 * Math.max(0, Math.min(1, x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055));
const dec = (x: number) => (Math.abs(x) <= 0.04045 ? x / 12.92 : Math.sign(x) * ((Math.abs(x) + 0.055) / 1.055) ** 2.4);
const mul = (m: number[][], v: number[]) => m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
/** XYZ (D65) to linear sRGB. */
const XYZ_SRGB = [[3.2409699419, -1.5373831776, -0.4986107603], [-0.9692436363, 1.8759675015, 0.0415550574], [0.0556300797, -0.2039769589, 1.0569715142]];
/** XYZ D50 to D65 (Bradford). */
const D50_D65 = [[0.9554734528, -0.0230985368, 0.0632593086], [-0.0283697093, 1.009995458, 0.0210413989], [0.0123140016, -0.0205076964, 1.3303659366]];
/** linear display-p3 to XYZ (D65). */
const P3_XYZ = [[0.4865709486, 0.2656676932, 0.1982172852], [0.2289745641, 0.6917385218, 0.0792869141], [0, 0.0451133819, 1.0439443689]];
const oklabLin = (L: number, a: number, b: number) => {
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
};
const labLin = (L: number, a: number, b: number) => {
	const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200, e = 216 / 24389, k = 24389 / 27;
	const f = (t: number) => (t ** 3 > e ? t ** 3 : (116 * t - 16) / k);
	const xyz50 = [(f(fx) * 0.3457) / 0.3585, L > k * e ? fy ** 3 : L / k, (f(fz) * (1 - 0.3457 - 0.3585)) / 0.3585];
	return mul(XYZ_SRGB, mul(D50_D65, xyz50));
};
const polar = (c: number, h: number): [number, number] => [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];

/**
 * Any colour a browser computes, to sRGB: `#hex`, `rgb()` / `rgba()`, `color(srgb | srgb-linear | display-p3 …)`, `oklab()`, `oklch()`,
 * `lab()`, `lch()` (what Chromium serialises `color-mix()` and CSS Color 4 values as); `transparent` is [0, 0, 0, 0]. Throws on anything
 * else, so a test never reads an unknown syntax's digits as channels (#294: a regex parser read `oklch(L C H)` as `rgb(L, C, H)`).
 */
export function parseColor(input: string): Rgba {
	const s = input.trim().toLowerCase();
	if (s === 'transparent') return [0, 0, 0, 0];
	const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
	if (hex) {
		let h = hex[1];
		if (h.length <= 4) h = [...h].map((c) => c + c).join('');
		const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
		return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
	}
	const fn = /^([a-z-]+)\((.*)\)$/.exec(s);
	if (!fn) throw new Error(`parseColor: not a colour: ${input}`);
	const name = fn[1];
	let body = fn[2].trim(), space = '';
	if (name === 'color') [space, body] = [body.split(/\s+/)[0], body.slice(body.split(/\s+/)[0].length)];
	const [chan, alpha] = body.split('/');
	const num = (t: string, pct = 1) => (t === 'none' ? 0 : t.endsWith('%') ? (parseFloat(t) / 100) * pct : parseFloat(t));
	const parts = chan.split(/[\s,]+/).filter(Boolean);
	let a = alpha != null ? num(alpha.trim()) : 1;
	if ((name === 'rgb' || name === 'rgba') && parts.length === 4) a = num(parts.pop()!);
	if (parts.length !== 3 || parts.some((t) => t !== 'none' && Number.isNaN(parseFloat(t)))) throw new Error(`parseColor: expected three channels: ${input}`);
	a = Math.max(0, Math.min(1, a));
	if (name === 'rgb' || name === 'rgba') return [...parts.map((t) => Math.max(0, Math.min(255, num(t, 255)))), a] as Rgba;
	let lin: number[];
	if (name === 'color' && space === 'srgb') lin = parts.map((t) => dec(num(t)));
	else if (name === 'color' && space === 'srgb-linear') lin = parts.map((t) => num(t));
	else if (name === 'color' && space === 'display-p3') lin = mul(XYZ_SRGB, mul(P3_XYZ, parts.map((t) => dec(num(t)))));
	else if (name === 'oklab') lin = oklabLin(num(parts[0]), num(parts[1], 0.4), num(parts[2], 0.4));
	else if (name === 'oklch') lin = oklabLin(num(parts[0]), ...polar(num(parts[1], 0.4), num(parts[2])));
	else if (name === 'lab') lin = labLin(num(parts[0], 100), num(parts[1], 125), num(parts[2], 125));
	else if (name === 'lch') lin = labLin(num(parts[0], 100), ...polar(num(parts[1], 150), num(parts[2])));
	else throw new Error(`parseColor: unsupported colour syntax: ${input}`);
	return [...lin.map(enc), a] as Rgba;
}

/** `fg` composited over an opaque `bg` (each any CSS colour, or already parsed). */
export const over = (fg: string | Rgba, bg: string | Rgba): Rgba => {
	const f = typeof fg === 'string' ? parseColor(fg) : fg, b = typeof bg === 'string' ? parseColor(bg) : bg;
	return [f[0] * f[3] + b[0] * (1 - f[3]), f[1] * f[3] + b[1] * (1 - f[3]), f[2] * f[3] + b[2] * (1 - f[3]), 1];
};

/** Relative luminance of any CSS colour (alpha ignored: composite a translucent one with `over` first). */
export const luminance = (c: string | Rgba) => {
	const [r, g, b] = (typeof c === 'string' ? parseColor(c) : c).slice(0, 3).map((v) => {
		const x = v / 255;
		return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio between two colours (any CSS colour syntax, or already parsed). */
export const contrast = (a: string | Rgba, b: string | Rgba) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};

/** The element's text colour and the first non-transparent background behind it. */
export const colours = (el: Locator): Promise<{ fg: string; bg: string }> =>
	el.evaluate((n) => {
		let bg = 'rgb(255, 255, 255)';
		for (let e: Element | null = n; e; e = e.parentElement) {
			const c = getComputedStyle(e).backgroundColor;
			if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
		}
		return { fg: getComputedStyle(n).color, bg };
	});

/** Resolve a CSS expression (`var(--tr-text-2xl)`) to its computed value in the page. */
export const computedOf = (page: Page, prop: string, value: string) =>
	page.evaluate(([p, v]: [string, string]) => {
		const probe = document.createElement('div');
		probe.style.setProperty(p, v);
		document.body.appendChild(probe);
		const out = getComputedStyle(probe).getPropertyValue(p);
		probe.remove();
		return out;
	}, [prop, value] as [string, string]);

/** Resolve a CSS expression the way it resolves inside `el`'s parent, so theme and density wrappers apply. */
export const resolvedIn = (el: Locator, prop: string, value: string): Promise<string> =>
	el.evaluate((n, [p, v]) => {
		const probe = document.createElement('div');
		probe.style.setProperty(p, v);
		(n.parentElement ?? document.body).appendChild(probe);
		const out = getComputedStyle(probe).getPropertyValue(p);
		probe.remove();
		return out;
	}, [prop, value] as [string, string]);
