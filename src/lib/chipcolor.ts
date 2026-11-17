import { contrast, parseHex, toHex, type RGB } from './color.js';

/** `#rgb` or `#rrggbb` only: no alpha, no names, no functions, so nothing but a colour can reach a `style` attribute. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

const LIGHT: RGB = { r: 251, g: 251, b: 254 }; // --tr-surface (light)
const DARK: RGB = { r: 17, g: 19, b: 24 }; // --tr-surface (dark)
const WHITE: RGB = { r: 255, g: 255, b: 255 };
const BLACK: RGB = { r: 0, g: 0, b: 0 };
const MIN = 4.5;

const mix = (a: RGB, b: RGB, t: number): RGB => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t });
const round = (c: RGB): RGB => ({ r: Math.round(c.r), g: Math.round(c.g), b: Math.round(c.b) });

/** Black or white, whichever reads better on `bg`. */
const onSolid = (bg: RGB) => (contrast(BLACK, bg) >= contrast(WHITE, bg) ? BLACK : WHITE);

/** Moves `fg` toward black or white (whichever the background allows) until it reads at 4.5:1 on `bg`. */
function readable(fg: RGB, bg: RGB): RGB {
	if (contrast(fg, bg) >= MIN) return round(fg);
	const to = onSolid(bg);
	// black or white reads at 4.58:1 or better on any background, so the walk always ends by t = 1
	for (let t = 0.05; ; t += 0.05) {
		const c = round(mix(fg, to, Math.min(t, 1)));
		if (contrast(c, bg) >= MIN) return c;
	}
}

/** The parsed colour, or `undefined` for anything that is not a 3 or 6 digit hex colour. */
export function chipHex(color: unknown): RGB | undefined {
	if (typeof color !== 'string' || !HEX.test(color)) return undefined;
	const p = parseHex(color)!;
	return { r: p.r, g: p.g, b: p.b };
}

/**
 * Inline CSS variables for a chip painted with a custom colour, or `undefined` when `color` is not a hex colour.
 * Light and dark values are both emitted (as `light-dark()`), so server markup is theme-correct without JavaScript.
 *
 * - `--chip-c`: the colour (borders, the pressed container)
 * - `--chip-tint`: tonal background
 * - `--chip-text`: text on the tonal background, 4.5:1
 * - `--chip-ot`: text for the outlined variant, 4.5:1 against the page surface
 * - `--chip-on`: text on the colour itself (pressed ToggleChip), 4.5:1
 */
export function chipColor(color: unknown): string | undefined {
	const base = chipHex(color);
	if (!base) return undefined;
	const tintL = round(mix(base, WHITE, 0.85));
	const tintD = round(mix(DARK, base, 0.28));
	const pair = (l: RGB, d: RGB) => `light-dark(${toHex(l)},${toHex(d)})`;
	return [
		`--chip-c:${toHex(base)}`,
		`--chip-tint:${pair(tintL, tintD)}`,
		`--chip-text:${pair(readable(base, tintL), readable(base, tintD))}`,
		`--chip-ot:${pair(readable(base, LIGHT), readable(base, DARK))}`,
		`--chip-on:${toHex(onSolid(base))}`
	].join(';');
}

/** `chipColor` merged with a caller's own `style` (theirs last, so they can still override). */
export const chipStyle = (color: unknown, style?: unknown) => [chipColor(color), typeof style === 'string' ? style : undefined].filter(Boolean).join(';') || undefined;
