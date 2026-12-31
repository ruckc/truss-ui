import { resolveIcon } from '@ruckc/truss-ui';

/** An icon as canvas paths: path data to stroke and to fill, in a square viewBox of side `box`. */
export type GlyphData = { stroke: string; fill: string; box: number; strokeWidth: number };

const num = (attrs: Record<string, string>, k: string) => Number(attrs[k] ?? 0);

/** Attributes of one SVG tag (`<rect x="1" y="2"/>` → `{ x: '1', y: '2' }`). */
function attrsOf(src: string): Record<string, string> {
	const out: Record<string, string> = {};
	for (const m of src.matchAll(/([a-z-]+)="([^"]*)"/g)) out[m[1]] = m[2];
	return out;
}

/** Path data for a shape element: a circle and an ellipse as two arcs, a rect as a closed outline. */
function shapePath(tag: string, a: Record<string, string>): string {
	if (tag === 'path') return a.d ?? '';
	if (tag === 'rect') return `M${num(a, 'x')} ${num(a, 'y')}h${num(a, 'width')}v${num(a, 'height')}h${-num(a, 'width')}Z`;
	const rx = tag === 'circle' ? num(a, 'r') : num(a, 'rx');
	const ry = tag === 'circle' ? rx : num(a, 'ry');
	const cx = num(a, 'cx');
	const cy = num(a, 'cy');
	return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
}

/**
 * Turns the inner markup of a truss icon (`<path d=…/>`, `<circle/>`, `<ellipse/>`, `<rect/>`, `<g fill=… stroke=…>`) into path data for a
 * canvas: what is stroked (the default) and what is filled (`fill` set to anything but `none`; `stroke="none"` turns the stroke off).
 * Attributes on a `<g>` apply to the shapes inside it. Unknown tags are skipped.
 */
export function parseIconMarkup(markup: string): { stroke: string; fill: string } {
	const stroke: string[] = [];
	const fill: string[] = [];
	const groups: Record<string, string>[] = [];
	for (const m of markup.matchAll(/<(\/?)([a-z]+)\b([^>]*?)(\/?)>/g)) {
		const [, close, tag, rest, self] = m;
		if (tag === 'g') {
			if (close) groups.pop();
			else if (!self) groups.push(attrsOf(rest));
			continue;
		}
		if (close || !['path', 'rect', 'circle', 'ellipse'].includes(tag)) continue;
		const a = Object.assign({}, ...groups, attrsOf(rest)) as Record<string, string>;
		const d = shapePath(tag, a);
		if (a.fill !== undefined && a.fill !== 'none') fill.push(d);
		if (a.stroke !== 'none') stroke.push(d);
	}
	return { stroke: stroke.join(''), fill: fill.join('') };
}

/**
 * The glyph for an icon name: the app's own icons first (`icons` prop: filled path data on a 24-unit grid), then icons registered with
 * truss-ui (`registerIcons`) and the built-in set (stroked markup on a 16-unit grid, or the definition's own viewBox). An unknown name is empty.
 */
export function glyphData(name: string, appIcons: Record<string, string | string[]> | undefined): GlyphData {
	const own = appIcons?.[name];
	if (own !== undefined) return { stroke: '', fill: ([] as string[]).concat(own).join(''), box: 24, strokeWidth: 0 };
	const def = resolveIcon(name);
	const box = Number((def.viewBox ?? '0 0 16 16').split(/\s+/)[2]) || 16;
	const parsed = parseIconMarkup(def.path);
	return { ...parsed, box, strokeWidth: typeof def.strokeWidth === 'number' ? def.strokeWidth : (1.5 * box) / 16 };
}

export type Glyph = { stroke: Path2D | null; fill: Path2D | null; box: number; strokeWidth: number };

/** Path2D objects per icon name, built once (cleared when the `icons` prop changes). */
export class GlyphCache {
	private map = new Map<string, Glyph>();
	constructor(private appIcons: Record<string, string | string[]> | undefined) {}
	get(name: string): Glyph {
		let g = this.map.get(name);
		if (!g) {
			const d = glyphData(name, this.appIcons);
			g = { stroke: d.stroke ? new Path2D(d.stroke) : null, fill: d.fill ? new Path2D(d.fill) : null, box: d.box, strokeWidth: d.strokeWidth };
			this.map.set(name, g);
		}
		return g;
	}
}
