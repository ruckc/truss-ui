import { readColorTokens, resolveColor, safeColor } from '@ruckc/truss-ui';
import type { Intent } from './types.js';

/** The theme colours the canvas paints with, resolved to sRGB from the truss tokens where the chart sits. */
export type Palette = {
	surface: string;
	onSurface: string;
	onSurfaceVariant: string;
	outline: string;
	outlineVariant: string;
	container: string;
	containerHigh: string;
	primary: string;
	onPrimary: string;
	primaryContainer: string;
	success: string;
	warning: string;
	danger: string;
	focus: string;
	font: string;
};

const TOKENS = {
	surface: '--tr-surface',
	onSurface: '--tr-on-surface',
	onSurfaceVariant: '--tr-on-surface-variant',
	outline: '--tr-outline',
	outlineVariant: '--tr-outline-variant',
	container: '--tr-surface-container',
	containerHigh: '--tr-surface-container-high',
	primary: '--tr-primary',
	onPrimary: '--tr-on-primary',
	primaryContainer: '--tr-primary-container',
	success: '--tr-success',
	warning: '--tr-warning',
	danger: '--tr-danger',
	focus: '--tr-focus-ring'
} as const;

/** Light-theme fallbacks, used only where a token is missing (no truss stylesheet loaded). */
const FALLBACK: Omit<Palette, 'font'> = {
	surface: '#ffffff',
	onSurface: '#1b1c1f',
	onSurfaceVariant: '#44474e',
	outline: '#74777f',
	outlineVariant: '#c4c6cf',
	container: '#eceef4',
	containerHigh: '#e6e8ee',
	primary: '#1f5fbf',
	onPrimary: '#ffffff',
	primaryContainer: '#d8e2ff',
	success: '#1e7a3c',
	warning: '#8a5a00',
	danger: '#b3261e',
	focus: '#1f5fbf'
};

/** Reads the palette at `el` (its subtree's `data-theme` / `data-truss-theme` included). */
export function readPalette(el: Element): Palette {
	const names = Object.values(TOKENS);
	const got = readColorTokens(el, names);
	const out = { font: getComputedStyle(el).fontFamily || 'sans-serif' } as Palette;
	for (const [k, token] of Object.entries(TOKENS) as [keyof typeof TOKENS, string][]) out[k] = got[token] ?? FALLBACK[k];
	return out;
}

/** The colour of an intent (neutral is the outline colour). */
export const intentColor = (p: Palette, intent: Intent | undefined): string | undefined =>
	intent === 'neutral' ? p.outline : intent === 'primary' || intent === 'success' || intent === 'warning' || intent === 'danger' ? p[intent] : undefined;

/**
 * Colours from the data, checked with `safeColor` and resolved at the chart (so `var(--token)` and `light-dark()` work on a canvas), cached
 * per value until the theme changes. Anything `safeColor` rejects, or the browser cannot resolve, is `undefined`: the caller's default applies.
 */
export class ColorCache {
	private map = new Map<string, string | undefined>();
	constructor(private el: Element) {}
	get(value: unknown): string | undefined {
		if (typeof value !== 'string') return undefined;
		if (!this.map.has(value)) {
			const safe = safeColor(value);
			this.map.set(value, safe === undefined ? undefined : (resolveColor(safe, this.el) ?? undefined));
		}
		return this.map.get(value);
	}
	clear() {
		this.map.clear();
	}
}

/** `rgba()` of a resolved colour at an opacity (for halos, fills behind selections and dimming). */
export function alpha(color: string, a: number): string {
	const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
	if (m) return `rgba(${parseInt(m[1], 16)}, ${parseInt(m[2], 16)}, ${parseInt(m[3], 16)}, ${a})`;
	const r = /^rgba\(([^,]+),([^,]+),([^,]+),\s*([\d.]+)\)$/.exec(color);
	return r ? `rgba(${r[1]},${r[2]},${r[3]}, ${Number(r[4]) * a})` : color;
}
