// Pure helpers behind Lightbox (zoom and swipe), Carousel (index wrapping), ImageCropper (crop geometry) and MediaPlayer (time text).
// No DOM: everything here takes and returns plain numbers, so it runs on the server and is tested through the harness `lib`.

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

// ───────────── time

/** `65` becomes `1:05`, `3725` becomes `1:02:05`. Anything that is not a finite, non-negative number reads `0:00`. */
export function formatTime(seconds: number): string {
	const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
	const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
	const pad = (n: number) => String(n).padStart(2, '0');
	return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

// ───────────── carousel

/** The slide `index` points at, after moving by `step`: wrapped around when `loop`, else held at the ends. `count` 0 gives 0. */
export function stepIndex(index: number, step: number, count: number, loop: boolean): number {
	if (count <= 0) return 0;
	const n = index + step;
	return loop ? ((n % count) + count) % count : clamp(n, 0, count - 1);
}

// ───────────── lightbox: zoom, pan, pinch, swipe

/** A zoom level and where the picture sits: `x` and `y` are the offset (px) of its centre from the centre of the stage. */
export interface View { scale: number; x: number; y: number }
export const HOME: View = { scale: 1, x: 0, y: 0 };

/** Keep a view inside the stage: at scale 1 it is centred, above it the picture can travel until its edge meets the stage's. */
export function clampView(v: View, stageW: number, stageH: number, max: number): View {
	const scale = clamp(v.scale, 1, max);
	const mx = (stageW * (scale - 1)) / 2, my = (stageH * (scale - 1)) / 2;
	return { scale, x: clamp(v.x, -mx, mx), y: clamp(v.y, -my, my) };
}

/** Change the scale while the point (`px`, `py`, measured from the stage centre) stays under the same part of the picture. */
export function zoomAt(v: View, scale: number, px: number, py: number, stageW: number, stageH: number, max: number): View {
	const s = clamp(scale, 1, max);
	const k = s / v.scale;
	return clampView({ scale: s, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, stageW, stageH, max);
}

/** The scale a pinch reaches: the starting scale times how much the two fingers moved apart. */
export function pinchScale(startScale: number, startDistance: number, distance: number): number {
	return startDistance > 0 ? (startScale * distance) / startDistance : startScale;
}

/** What a finished one-finger drag means at scale 1: sideways past `threshold` goes to the next or previous picture, downwards past twice that closes. */
export function swipeIntent(dx: number, dy: number, threshold = 48): 'next' | 'prev' | 'close' | null {
	const ax = Math.abs(dx), ay = Math.abs(dy);
	if (ax >= ay) return ax >= threshold ? (dx < 0 ? 'next' : 'prev') : null;
	return dy >= threshold * 2 ? 'close' : null;
}

// ───────────── image cropper (all rectangles in source pixels)

export interface CropRect { x: number; y: number; width: number; height: number }
export type CropHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

/** A centred box covering `fill` (0 to 1) of the largest box of that aspect ratio (width over height) that fits the image. Free (no `aspect`) covers the same share of the whole image. */
export function initialCrop(imgW: number, imgH: number, aspect: number | undefined, fill = 0.8): CropRect {
	let w = imgW * fill, h = imgH * fill;
	if (aspect) {
		if (w / h > aspect) w = h * aspect;
		else h = w / aspect;
	}
	return { x: (imgW - w) / 2, y: (imgH - h) / 2, width: w, height: h };
}

/** Slide the box by (`dx`, `dy`), stopping at the image edges. */
export function moveCrop(r: CropRect, dx: number, dy: number, imgW: number, imgH: number): CropRect {
	return { ...r, x: clamp(r.x + dx, 0, imgW - r.width), y: clamp(r.y + dy, 0, imgH - r.height) };
}

/**
 * Drag one handle by (`dx`, `dy`). The side opposite the handle stays put (an edge handle keeps the other axis centred when an `aspect` is held).
 * The box never leaves the image or shrinks below `min` pixels, and keeps `aspect` (width over height) when one is given.
 */
export function resizeCrop(r: CropRect, handle: CropHandle, dx: number, dy: number, imgW: number, imgH: number, aspect?: number, min = 8): CropRect {
	const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
	const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
	const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
	// the room the box has to grow into on each axis, measured from the fixed side (or both ways from the centre)
	const roomX = hx > 0 ? imgW - r.x : hx < 0 ? r.x + r.width : 2 * Math.min(cx, imgW - cx);
	const roomY = hy > 0 ? imgH - r.y : hy < 0 ? r.y + r.height : 2 * Math.min(cy, imgH - cy);
	let w = r.width + hx * dx, h = r.height + hy * dy;
	if (aspect) {
		const want = hx && hy ? Math.max(w, h * aspect) : hx ? w : h * aspect;
		const lo = Math.max(min, min * aspect), hi = Math.min(roomX, roomY * aspect);
		w = clamp(want, Math.min(lo, hi), hi);
		h = w / aspect;
	} else {
		w = hx ? clamp(w, Math.min(min, roomX), roomX) : r.width;
		h = hy ? clamp(h, Math.min(min, roomY), roomY) : r.height;
	}
	return { x: hx > 0 ? r.x : hx < 0 ? r.x + r.width - w : cx - w / 2, y: hy > 0 ? r.y : hy < 0 ? r.y + r.height - h : cy - h / 2, width: w, height: h };
}

/** Grow (`by` above 1) or shrink the box about its centre, keeping its aspect ratio and staying inside the image. */
export function scaleCrop(r: CropRect, by: number, imgW: number, imgH: number, aspect?: number, min = 8): CropRect {
	const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
	const ratio = r.width / r.height;
	const maxW = Math.min(2 * Math.min(cx, imgW - cx), 2 * Math.min(cy, imgH - cy) * ratio);
	const w = clamp(r.width * by, Math.min(Math.max(min, min * ratio), maxW), maxW);
	const h = aspect ? w / aspect : (r.height * w) / r.width;
	return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
}

/** Make the box take on a new aspect ratio (width over height) with about the same area, staying centred where it was and inside the image. `undefined` leaves it as it is. */
export function reshapeCrop(r: CropRect, aspect: number | undefined, imgW: number, imgH: number): CropRect {
	if (!aspect) return r;
	const cx = r.x + r.width / 2, cy = r.y + r.height / 2;
	const maxW = Math.min(2 * Math.min(cx, imgW - cx), 2 * Math.min(cy, imgH - cy) * aspect);
	const w = Math.min(maxW, Math.sqrt(r.width * r.height * aspect));
	const h = w / aspect;
	return { x: cx - w / 2, y: cy - h / 2, width: w, height: h };
}

/** The whole-pixel area of the source image a crop box covers, never empty and never past the image. */
export function cropPixels(r: CropRect, imgW: number, imgH: number): CropRect {
	const x = clamp(Math.round(r.x), 0, imgW - 1), y = clamp(Math.round(r.y), 0, imgH - 1);
	return { x, y, width: clamp(Math.round(r.width), 1, imgW - x), height: clamp(Math.round(r.height), 1, imgH - y) };
}

/** A redaction that is not a rectangle of finite numbers (`x`, `y`, `width`, `height`). Nothing is exported: dropping it would ship what it was meant to hide. */
export class RedactionError extends Error {
	override name = 'RedactionError';
}

/**
 * The redactions to burn into a crop of `area` (whole source pixels), in the crop's own pixels. Each rectangle grows outward to whole pixels,
 * so a pixel it touches at all is covered; one wholly outside `area` is dropped and one partly inside is clipped to it.
 * Throws a `RedactionError` when `rects` is not an array or any of them is not a rectangle of finite numbers (a misnamed field, a string from JSON, `NaN`): it fails closed.
 */
export function redactPixels(rects: readonly CropRect[], area: CropRect): CropRect[] {
	if (!Array.isArray(rects)) throw new RedactionError('The redactions must be an array: nothing was exported.');
	rects.forEach((r, i) => {
		const bad = (['x', 'y', 'width', 'height'] as const).filter((k) => typeof r?.[k] !== 'number' || !Number.isFinite(r[k]));
		if (bad.length) throw new RedactionError(`Redaction ${i + 1} is not a rectangle of finite numbers (${bad.join(', ')}): nothing was exported.`);
	});
	return rects.map((r) => growPixels(r, area)).filter((r) => !!r);
}

/** One rectangle grown outward to whole pixels and clipped to `area`, in `area`'s own pixels; `undefined` when nothing of it is left (no validation: see `redactPixels`). */
export function growPixels(r: CropRect, area: CropRect): CropRect | undefined {
	const x0 = Math.max(Math.floor(Math.min(r.x, r.x + r.width)), area.x), y0 = Math.max(Math.floor(Math.min(r.y, r.y + r.height)), area.y);
	const x1 = Math.min(Math.ceil(Math.max(r.x, r.x + r.width)), area.x + area.width), y1 = Math.min(Math.ceil(Math.max(r.y, r.y + r.height)), area.y + area.height);
	return x1 > x0 && y1 > y0 ? { x: x0 - area.x, y: y0 - area.y, width: x1 - x0, height: y1 - y0 } : undefined;
}
