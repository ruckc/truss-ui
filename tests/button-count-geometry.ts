import { expect } from './fixtures';
import type { Harness } from './fixtures';

// Geometry of Button's count badge in the BellBar harness, shared by the #440 and #442 specs.
export type Box = { x: number; y: number; w: number; h: number };

export const measureBell = (h: Harness) => h.page.evaluate(async () => {
	// the badge width is in ch of the badge font: measure once it has loaded (a fresh page may still use the fallback)
	await document.fonts.ready;
	const b = document.querySelector('[data-testid="bell"]') as HTMLElement;
	const r = (e: Element): Box => { const x = e.getBoundingClientRect(); return { x: x.left, y: x.top, w: x.width, h: x.height }; };
	const badge = b.querySelector('.count') as HTMLElement;
	// the padding box (the badge's containing block), unrounded
	const s = getComputedStyle(b), bw = (k: string) => parseFloat(s.getPropertyValue(`border-${k}-width`)), o = r(b);
	const pad = { x: o.x + bw('left'), y: o.y + bw('top'), w: o.w - bw('left') - bw('right'), h: o.h - bw('top') - bw('bottom') };
	// the text's own width, to check it fits the CSS-computed badge width
	const range = document.createRange();
	range.selectNodeContents(badge);
	return {
		btn: o, pad, icon: r(b.querySelector('svg.tr-icon')!), badge: r(badge), bar: r(document.querySelector('[data-testid="bar"]')!),
		size: b.dataset.size, text: badge.textContent, digits: badge.dataset.digits, dot: badge.dataset.dot !== undefined, textW: range.getBoundingClientRect().width, ring: getComputedStyle(badge).boxShadow
	};
});
export type M = Awaited<ReturnType<typeof measureBell>>;
type Dir = 'ltr' | 'rtl';

/** Overlapping or touching (a half pixel of rounding allowed). */
export const meets = (a: Box, b: Box) => a.x <= b.x + b.w + 0.5 && b.x <= a.x + a.w + 0.5 && a.y <= b.y + b.h + 0.5 && b.y <= a.y + a.h + 0.5;
/** How far the badge's inline end sits past the padding box's inline end (negative: inside). */
export const endOver = (m: M, dir: Dir) => (dir === 'ltr' ? m.badge.x + m.badge.w - (m.pad.x + m.pad.w) : m.pad.x - m.badge.x);
/** Inline offset of a physical x (an edge) from the padding box's inline start. */
const inl = (m: M, dir: Dir, x: number) => (dir === 'ltr' ? x - m.pad.x : m.pad.x + m.pad.w - x);
/** The badge's inline-start edge, the icon's inline centre and inline end, all from the padding box's inline start. */
export const inline = (m: M, dir: Dir) => ({
	start: inl(m, dir, dir === 'ltr' ? m.badge.x : m.badge.x + m.badge.w),
	centre: inl(m, dir, m.icon.x + m.icon.w / 2),
	iconEnd: inl(m, dir, dir === 'ltr' ? m.icon.x + m.icon.w : m.icon.x)
});
/** The area of the badge over the icon box, as a share of the icon box. */
export const coverShare = (m: M) => {
	const w = Math.max(0, Math.min(m.badge.x + m.badge.w, m.icon.x + m.icon.w) - Math.max(m.badge.x, m.icon.x));
	const h = Math.max(0, Math.min(m.badge.y + m.badge.h, m.icon.y + m.icon.h) - Math.max(m.badge.y, m.icon.y));
	return (w * h) / (m.icon.w * m.icon.h);
};

/**
 * #448: how far an icon-only badge may stick out past the inline end of the padding box: 10px at md and lg, 6px at sm (whose icon is
 * 4px, or 2px in compact, from the edge, so more would reach a neighbour's icon in a Toolbar). With a label it is 6px; over the top 6px.
 */
export const endLimit = (m: M) => (m.size === 'sm' ? 6 : 10);
/**
 * The most it may stick out past the inline end: the limit, unless the badge is wider than the padding box plus the limit (a long count
 * on a small button), where it starts at the button's inline start instead and sticks out by the rest.
 */
export const maxEnd = (m: M) => Math.max(endLimit(m), m.badge.w - m.pad.w);

/**
 * #442, icon-only placement: the badge's lower inline-start corner overlaps the icon's upper inline-end corner by 6px each way and
 * the badge grows toward the inline end; where that would overhang the padding box by more than the limit it is pushed back over the
 * icon only as far as the limit needs, but never past the inline start (start = max(0, min(corner, padding width + limit - badge width)),
 * top = max(-6, corner)). #448: the inline-end limit is 10px at md and lg (it was 6px, as it still is at sm and over the top), and the dot (countDisplay="dot", 8px) overlaps the corner by 4px
 * each way, so it is centred on it. On a 44px touch target or larger it covers at most the icon's top inline-end quadrant, unless
 * the limit forces it further in.
 */
export function iconPlacement(m: M, dir: Dir, what: string) {
	const { start, centre, iconEnd } = inline(m, dir);
	const top = m.badge.y - m.pad.y, room = m.pad.w + endLimit(m) - m.badge.w, ov = m.dot ? 4 : 6;
	expect(start, `${what}: inline start on the icon's corner, or as far out as the limit allows, never before the inline start`).toBeCloseTo(Math.max(0, Math.min(iconEnd - ov, room)), 0);
	expect(top, `${what}: bottom ${ov}px below the icon's top, or as high as 6px allows`).toBeCloseTo(Math.max(-6, m.icon.y - m.pad.y + ov - m.badge.h), 0);
	if (m.dot) {
		expect([m.badge.w, m.badge.h, m.text], `${what}: an empty 8px dot`).toEqual([8, 8, '']);
		return;
	}
	// the text fits its CSS-computed width (1ch per tabular digit, "+" included)
	expect(m.textW, `${what}: the count fits the badge`).toBeLessThanOrEqual(m.badge.w - 2);
	expect(m.digits, `${what}: data-digits`).toBe(String(m.text!.length));
	if (m.pad.w >= 42) {
		expect(coverShare(m), `${what}: covers at most a quadrant of the icon`).toBeLessThanOrEqual(0.25 + 0.01);
		if (room >= centre) expect(start, `${what}: starts at or past the icon's centre`).toBeGreaterThanOrEqual(centre - 0.5);
	}
}
