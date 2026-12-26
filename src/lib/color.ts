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

// ---- colours that go into generated stylesheets
const NAMED = new Set(
	('aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood cadetblue chartreuse chocolate coral ' +
		'cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange ' +
		'darkorchid darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey ' +
		'dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ' +
		'ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink ' +
		'lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine ' +
		'mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose ' +
		'moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru ' +
		'pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue ' +
		'slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen ' +
		'currentcolor transparent accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext graytext highlight ' +
		'highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext').split(' ')
);
const HEX_COLOR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const COLOR_FN = /^(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\((.*)\)$/is;
const VAR = /^var\(\s*--[\w-]+\s*(?:,(.*))?\)$/s;
/** What can end a declaration, a rule or the `<style>` element, escape a character, start an at-rule or a comment, or load a resource. */
const UNSAFE = /[;{}<>\\"'`@!]|\/\*|url\s*\(|expression\s*\(|image\s*\(|image-set\s*\(|src\s*\(|element\s*\(/i;

/**
 * Parentheses and square brackets that open and close in order, each closed by its own kind (`(]` is refused); with `whole`, the outermost
 * pair closes at the very end (`rgb(1 2 3)`, not `rgb(1) x(2)`).
 */
function balanced(s: string, whole: boolean): boolean {
	const open: string[] = [];
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (c === '(' || c === '[') open.push(c);
		else if (c === ')' || c === ']') {
			if (open.pop() !== (c === ')' ? '(' : '[')) return false;
			if (whole && !open.length && i !== s.length - 1) return false;
		}
	}
	return !open.length;
}

/**
 * Whether `value` is safe to write into a generated stylesheet as (part of) one declaration's value: it cannot end the declaration, the rule
 * or the `<style>` element, escape a character, open a comment or an at-rule, or load anything (`url(`, `image-set(`, ...), and its
 * parentheses balance. Says nothing about whether it is valid CSS. For values that come from app data (a gradient a user saved, for example).
 * Since 1.85.0.
 */
export function isSafeCssValue(value: unknown): value is string {
	return typeof value === 'string' && value.length <= 1000 && !UNSAFE.test(value) && balanced(value, false);
}

/**
 * `value` as a CSS colour that is safe to write into a generated stylesheet (`GeneratedStyle`, the first-paint rules of a server-rendered page),
 * or `undefined` for anything else. Accepts a hex colour (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`), a named colour (`rebeccapurple`, `transparent`,
 * `currentColor`, the system colours), a colour function (`rgb()`, `rgba()`, `hsl()`, `hsla()`, `hwb()`, `lab()`, `lch()`, `oklab()`, `oklch()`,
 * `color()`, `color-mix()`, `light-dark()`) whose arguments hold only numbers, units, names, arithmetic (`calc(255 * .5)`) and nested functions,
 * and `var(--name)` with an optional fallback that is empty or passes this check itself. Anything that could end the rule or load a resource (`red}body{display:none}`, `url(...)`) is refused.
 *
 * The truss components that take colours from app data (`Graph`'s `edgeKinds`, `categories` and node `color`, chart series colours, ...) run them
 * through this and treat a refused colour as no colour at all. Run your own values through it before you put them into a `GeneratedStyle`.
 * Since 1.85.0.
 */
export function safeColor(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const v = value.trim();
	if (!v || v.length > 200 || UNSAFE.test(v)) return undefined;
	if (HEX_COLOR.test(v)) return v;
	if (/^[a-z]+$/i.test(v)) return NAMED.has(v.toLowerCase()) ? v : undefined;
	const vr = VAR.exec(v);
	// an empty fallback (`var(--x,)`) is valid CSS: the property is empty when the variable is not set
	if (vr && balanced(v, true)) return vr[1] == null || !vr[1].trim() || safeColor(vr[1]) ? v : undefined;
	const fn = COLOR_FN.exec(v);
	return fn && balanced(v, true) && /^[\w\s.,%/*+\-#()]*$/.test(fn[1]) ? v : undefined;
}
