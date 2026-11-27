/**
 * Colours for code that cannot use CSS directly: canvas drawing (DensityChart, Map) and colour maths (the code editors' palette).
 * A token's raw value can be any CSS colour (`#hex`, `rgb()`, `oklch()`, `color-mix()`, `light-dark()`…), so these helpers let the
 * browser resolve it where it is used (the theme, `color-scheme` and `currentColor` in effect at an element) and return plain sRGB
 * that a canvas and a hex/rgb parser both accept (#288). Client only: on the server, or where the browser cannot resolve, they
 * return `null` / leave the token out, and callers keep their fallbacks.
 */

/** [r, g, b] in 0-255 and alpha in 0-1. */
export type Rgba = [number, number, number, number];

const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));

/** `#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()` / `rgba()` (comma or space syntax, alpha as a number or a percentage); `null` for anything else. */
export function parseRgb(input: string): Rgba | null {
	const s = input.trim().toLowerCase();
	let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
	if (m) {
		let h = m[1];
		if (h.length <= 4) h = [...h].map((c) => c + c).join('');
		const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
		return [n(0), n(2), n(4), h.length === 8 ? n(6) / 255 : 1];
	}
	m = /^rgba?\(\s*(-?[\d.]+)[\s,]+(-?[\d.]+)[\s,]+(-?[\d.]+)\s*(?:[,/]\s*([\d.]+)(%?))?\s*\)$/.exec(s);
	if (!m) return null;
	const a = m[4] == null ? 1 : m[5] ? +m[4] / 100 : +m[4];
	return [clamp(+m[1]), clamp(+m[2]), clamp(+m[3]), Math.min(1, a)];
}

const hex2 = (n: number) => n.toString(16).padStart(2, '0');
/** `#rrggbb` when opaque, else `rgba(r, g, b, a)`: forms every canvas and every hex/rgb parser accepts. */
export const formatRgb = ([r, g, b, a]: Rgba): string => (a >= 1 ? `#${hex2(r)}${hex2(g)}${hex2(b)}` : `rgba(${r}, ${g}, ${b}, ${Math.round(a * 1000) / 1000})`);

// elements that cannot hold a styled child: the probe goes to the nearest ancestor that can
const REPLACED = new Set(['canvas', 'img', 'input', 'select', 'textarea', 'video', 'audio', 'iframe', 'object', 'embed', 'picture', 'br', 'hr']);
const host = (el?: Element | null): Element => {
	let n: Element | null = el ?? null;
	while (n && (n.namespaceURI !== 'http://www.w3.org/1999/xhtml' || REPLACED.has(n.localName))) n = n.parentElement;
	return n ?? document.documentElement;
};

let ctx: CanvasRenderingContext2D | undefined;
const converted = new Map<string, Rgba>();
/**
 * Any colour the browser computed (`oklch(…)`, `color(srgb …)`, `oklab(…)`) to sRGB, by painting one canvas pixel. Only reached in a
 * browser that resolved a CSS Color 4 value (CSS.supports said yes), which always has a 2D canvas.
 */
function toRgb(computed: string): Rgba {
	const direct = parseRgb(computed);
	if (direct) return direct;
	let out = converted.get(computed);
	if (out) return out;
	if (!ctx) {
		const c = document.createElement('canvas');
		c.width = c.height = 1;
		ctx = c.getContext('2d', { willReadFrequently: true })!;
	}
	ctx.clearRect(0, 0, 1, 1);
	ctx.fillStyle = '#000';
	ctx.fillStyle = computed;
	ctx.fillRect(0, 0, 1, 1);
	const d = ctx.getImageData(0, 0, 1, 1).data;
	out = [d[0], d[1], d[2], Math.round((d[3] / 255) * 1000) / 1000];
	converted.set(computed, out);
	return out;
}

const supported = (value: string) => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('color', value);

/**
 * Resolves CSS colour strings at `el` (default the document): `light-dark()` follows the `color-scheme` there, `currentColor` its
 * text colour, and the result is sRGB in the form `formatRgb` gives. Hex and `rgb()` need no DOM. `null` for an empty or invalid
 * value, or when the browser cannot resolve it (the server, a DOM without CSS support).
 */
export function resolveColors(values: readonly string[], el?: Element | null): (string | null)[] {
	let probe: HTMLElement | null = null;
	const out = values.map((v) => {
		const s = v.trim();
		if (!s) return null;
		const quick = parseRgb(s);
		if (quick) return formatRgb(quick);
		if (!supported(s)) return null;
		if (!probe) {
			const at = host(el);
			probe = document.createElement('span');
			probe.setAttribute('aria-hidden', 'true');
			probe.style.setProperty('display', 'none');
			at.appendChild(probe);
		}
		// background-color is not inherited, so the probe reads exactly this value (not its parent's)
		probe.style.setProperty('background-color', s);
		return formatRgb(toRgb(getComputedStyle(probe).backgroundColor));
	});
	(probe as HTMLElement | null)?.remove();
	return out;
}

/** One colour: see `resolveColors`. */
export const resolveColor = (value: string, el?: Element | null): string | null => resolveColors([value], el)[0];

/**
 * The colour tokens (custom properties) `names` as computed at `el`, resolved to sRGB (`#rrggbb` / `rgba()`). A token that is
 * undefined there, or not a colour, is left out, so `tokens[name] ?? fallback` keeps working. Reads the subtree `el` is in, so a
 * `data-truss-theme` or `data-theme` subtree gets its own values.
 */
export function readColorTokens(el: Element, names: readonly string[]): Record<string, string> {
	const cs = getComputedStyle(el);
	const raw = names.map((n) => cs.getPropertyValue(n));
	const res = resolveColors(raw, el);
	const out: Record<string, string> = {};
	names.forEach((n, i) => { if (res[i]) out[n] = res[i]!; });
	return out;
}

/**
 * Calls `cb` when the tokens at `el` may have changed: `data-theme` or `data-truss-theme` on `el` or any ancestor, a class on
 * `<html>`, or the OS colour scheme. Returns a stop function.
 */
export function onThemeChange(el: Element, cb: () => void): () => void {
	const mo = new MutationObserver(cb);
	for (let n: Element | null = el; n; n = n.parentElement)
		mo.observe(n, { attributes: true, attributeFilter: n === document.documentElement ? ['data-theme', 'data-truss-theme', 'class'] : ['data-theme', 'data-truss-theme'] });
	const mq = matchMedia('(prefers-color-scheme: dark)');
	mq.addEventListener('change', cb);
	return () => { mo.disconnect(); mq.removeEventListener('change', cb); };
}
