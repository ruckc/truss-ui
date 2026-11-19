import { test, expect } from './fixtures';

// The pure helpers behind Lightbox, Carousel, ImageCropper and MediaPlayer (#237), run in the page.

// through JSON, so a computed -0 reads as 0
const lib = async <T = any>(h: any, fn: string, ...a: unknown[]): Promise<T> => {
	const r = await h.lib(`media.${fn}`, ...a);
	return r === undefined ? r : JSON.parse(JSON.stringify(r));
};
const near = (a: any, b: any) => {
	for (const k of Object.keys(b)) expect(a[k], k).toBeCloseTo(b[k], 6);
};

test.describe('media helpers: time and index', () => {
	test('formatTime reads m:ss and h:mm:ss and survives junk', async ({ h }) => {
		expect(await lib(h, 'formatTime', 65)).toBe('1:05');
		expect(await lib(h, 'formatTime', 3725.9)).toBe('1:02:05');
		expect(await lib(h, 'formatTime', 0)).toBe('0:00');
		expect(await lib(h, 'formatTime', -4)).toBe('0:00');
		expect(await lib(h, 'formatTime', null)).toBe('0:00');
		expect(await h.page.evaluate(() => (window as any).__h.lib.media.formatTime(NaN))).toBe('0:00');
		expect(await h.page.evaluate(() => (window as any).__h.lib.media.formatTime(Infinity))).toBe('0:00');
	});

	test('stepIndex wraps when looping and holds at the ends otherwise', async ({ h }) => {
		expect(await lib(h, 'stepIndex', 2, 1, 3, true)).toBe(0);
		expect(await lib(h, 'stepIndex', 0, -1, 3, true)).toBe(2);
		expect(await lib(h, 'stepIndex', 0, -7, 3, true)).toBe(2);
		expect(await lib(h, 'stepIndex', 2, 1, 3, false)).toBe(2);
		expect(await lib(h, 'stepIndex', 0, -1, 3, false)).toBe(0);
		expect(await lib(h, 'stepIndex', 1, 1, 3, false)).toBe(2);
		expect(await lib(h, 'stepIndex', 5, 0, 3, false)).toBe(2);
		expect(await lib(h, 'stepIndex', 1, 1, 0, true)).toBe(0);
	});

	test('clamp', async ({ h }) => {
		expect(await lib(h, 'clamp', 5, 0, 3)).toBe(3);
		expect(await lib(h, 'clamp', -5, 0, 3)).toBe(0);
		expect(await lib(h, 'clamp', 2, 0, 3)).toBe(2);
	});
});

test.describe('media helpers: zoom, pan, pinch, swipe', () => {
	test('clampView centres at scale 1 and limits the travel above it', async ({ h }) => {
		expect(await lib(h, 'clampView', { scale: 1, x: 50, y: -50 }, 400, 300, 4)).toEqual({ scale: 1, x: 0, y: 0 });
		expect(await lib(h, 'clampView', { scale: 2, x: 500, y: -500 }, 400, 300, 4)).toEqual({ scale: 2, x: 200, y: -150 });
		expect(await lib(h, 'clampView', { scale: 9, x: 0, y: 0 }, 400, 300, 4)).toEqual({ scale: 4, x: 0, y: 0 });
		expect(await lib(h, 'clampView', { scale: 0.2, x: 0, y: 0 }, 400, 300, 4)).toEqual({ scale: 1, x: 0, y: 0 });
	});

	test('zoomAt keeps the point under the pointer still', async ({ h }) => {
		const v = await lib(h, 'zoomAt', { scale: 1, x: 0, y: 0 }, 2, 100, 50, 400, 300, 4);
		expect(v).toEqual({ scale: 2, x: -100, y: -50 });
		// zooming back out at the same point returns home
		expect(await lib(h, 'zoomAt', v, 1, 100, 50, 400, 300, 4)).toEqual({ scale: 1, x: 0, y: 0 });
		// never past the maximum
		expect((await lib(h, 'zoomAt', v, 40, 0, 0, 400, 300, 4)).scale).toBe(4);
	});

	test('pinchScale follows the finger spread, and ignores a zero start', async ({ h }) => {
		expect(await lib(h, 'pinchScale', 1.5, 100, 200)).toBe(3);
		expect(await lib(h, 'pinchScale', 2, 0, 50)).toBe(2);
	});

	test('swipeIntent: sideways moves, downwards closes, short drags do nothing', async ({ h }) => {
		expect(await lib(h, 'swipeIntent', -80, 10)).toBe('next');
		expect(await lib(h, 'swipeIntent', 80, -10)).toBe('prev');
		expect(await lib(h, 'swipeIntent', 20, 5)).toBeNull();
		expect(await lib(h, 'swipeIntent', 10, 120)).toBe('close');
		expect(await lib(h, 'swipeIntent', 10, 60)).toBeNull();
		expect(await lib(h, 'swipeIntent', 10, -200)).toBeNull();
		expect(await lib(h, 'swipeIntent', 0, 0)).toBeNull();
		expect(await lib(h, 'swipeIntent', -30, 0, 20)).toBe('next');
	});
});

test.describe('media helpers: crop geometry', () => {
	test('initialCrop centres a box with the aspect ratio inside the image', async ({ h }) => {
		near(await lib(h, 'initialCrop', 200, 100, undefined), { x: 20, y: 10, width: 160, height: 80 });
		near(await lib(h, 'initialCrop', 200, 100, 1), { x: 60, y: 10, width: 80, height: 80 });
		near(await lib(h, 'initialCrop', 100, 200, 2), { x: 10, y: 80, width: 80, height: 40 });
		near(await lib(h, 'initialCrop', 200, 100, 2, 1), { x: 0, y: 0, width: 200, height: 100 });
	});

	test('moveCrop slides the box and stops at the image edges', async ({ h }) => {
		const r = { x: 20, y: 10, width: 160, height: 80 };
		expect(await lib(h, 'moveCrop', r, 10, 5, 200, 100)).toEqual({ x: 30, y: 15, width: 160, height: 80 });
		expect(await lib(h, 'moveCrop', r, 100, 100, 200, 100)).toEqual({ x: 40, y: 20, width: 160, height: 80 });
		expect(await lib(h, 'moveCrop', r, -100, -100, 200, 100)).toEqual({ x: 0, y: 0, width: 160, height: 80 });
	});

	test('resizeCrop, free: each handle moves only its own sides', async ({ h }) => {
		const r = { x: 50, y: 20, width: 100, height: 60 };
		const go = (handle: string, dx: number, dy: number) => lib(h, 'resizeCrop', r, handle, dx, dy, 200, 100);
		expect(await go('e', 10, 99)).toEqual({ x: 50, y: 20, width: 110, height: 60 });
		expect(await go('w', -10, 99)).toEqual({ x: 40, y: 20, width: 110, height: 60 });
		expect(await go('s', 99, 10)).toEqual({ x: 50, y: 20, width: 100, height: 70 });
		expect(await go('n', 99, -10)).toEqual({ x: 50, y: 10, width: 100, height: 70 });
		expect(await go('se', 10, 10)).toEqual({ x: 50, y: 20, width: 110, height: 70 });
		expect(await go('nw', -10, -10)).toEqual({ x: 40, y: 10, width: 110, height: 70 });
		expect(await go('ne', 10, -10)).toEqual({ x: 50, y: 10, width: 110, height: 70 });
		expect(await go('sw', -10, 10)).toEqual({ x: 40, y: 20, width: 110, height: 70 });
	});

	test('resizeCrop, free: stays inside the image and above the minimum', async ({ h }) => {
		const r = { x: 50, y: 20, width: 100, height: 60 };
		expect(await lib(h, 'resizeCrop', r, 'se', 500, 500, 200, 100)).toEqual({ x: 50, y: 20, width: 150, height: 80 });
		expect(await lib(h, 'resizeCrop', r, 'nw', -500, -500, 200, 100)).toEqual({ x: 0, y: 0, width: 150, height: 80 });
		expect(await lib(h, 'resizeCrop', r, 'se', -500, -500, 200, 100, undefined, 12)).toEqual({ x: 50, y: 20, width: 12, height: 12 });
		expect(await lib(h, 'resizeCrop', r, 'nw', 500, 500, 200, 100)).toEqual({ x: 142, y: 72, width: 8, height: 8 });
	});

	test('resizeCrop with an aspect ratio keeps it on corners and edges', async ({ h }) => {
		const r = { x: 60, y: 10, width: 80, height: 80 };
		const go = (handle: string, dx: number, dy: number) => lib(h, 'resizeCrop', r, handle, dx, dy, 200, 100, 1);
		// a corner takes the larger of the two moves; the opposite corner stays fixed
		near(await go('se', 10, 0), { x: 60, y: 10, width: 90, height: 90 });
		near(await go('se', 0, 10), { x: 60, y: 10, width: 90, height: 90 });
		near(await go('nw', -10, 0), { x: 50, y: 0, width: 90, height: 90 });
		// an edge keeps the other axis centred, and the room runs out at the image edge
		near(await go('e', -20, 0), { x: 60, y: 20, width: 60, height: 60 });
		near(await go('w', 20, 0), { x: 80, y: 20, width: 60, height: 60 });
		near(await go('s', 0, -20), { x: 70, y: 10, width: 60, height: 60 });
		near(await go('n', 0, 20), { x: 70, y: 30, width: 60, height: 60 });
		near(await go('e', 500, 0), { x: 60, y: 0, width: 100, height: 100 });
		near(await go('s', 0, 500), { x: 55, y: 10, width: 90, height: 90 });
		// a wide ratio is held when shrinking to the minimum
		const tiny = await lib(h, 'resizeCrop', { x: 10, y: 10, width: 40, height: 20 }, 'se', -500, -500, 200, 100, 2, 8);
		near(tiny, { x: 10, y: 10, width: 16, height: 8 });
	});

	test('scaleCrop grows and shrinks about the centre within the image', async ({ h }) => {
		const r = { x: 60, y: 10, width: 80, height: 80 };
		near(await lib(h, 'scaleCrop', r, 0.5, 200, 100), { x: 80, y: 30, width: 40, height: 40 });
		near(await lib(h, 'scaleCrop', r, 5, 200, 100), { x: 50, y: 0, width: 100, height: 100 });
		near(await lib(h, 'scaleCrop', r, 0.001, 200, 100, undefined, 10), { x: 95, y: 45, width: 10, height: 10 });
		// with an aspect ratio the height follows the width
		near(await lib(h, 'scaleCrop', { x: 40, y: 20, width: 120, height: 60 }, 0.5, 200, 100, 2), { x: 70, y: 35, width: 60, height: 30 });
	});

	test('reshapeCrop moves to a new ratio about the same centre', async ({ h }) => {
		const r = { x: 20, y: 10, width: 160, height: 80 };
		expect(await lib(h, 'reshapeCrop', r, undefined, 200, 100)).toEqual(r);
		const sq = await lib(h, 'reshapeCrop', r, 1, 200, 100);
		expect(sq.width).toBeCloseTo(sq.height, 6);
		expect(sq.x + sq.width / 2).toBeCloseTo(100, 6);
		expect(sq.y + sq.height / 2).toBeCloseTo(50, 6);
		// a tall ratio near the image edge is capped by the room
		const tall = await lib(h, 'reshapeCrop', { x: 0, y: 0, width: 40, height: 40 }, 0.1, 200, 100);
		expect(tall.x).toBeGreaterThanOrEqual(0);
		expect(tall.width / tall.height).toBeCloseTo(0.1, 6);
	});

	test('cropPixels rounds to whole pixels inside the image', async ({ h }) => {
		expect(await lib(h, 'cropPixels', { x: 10.4, y: 20.6, width: 50.5, height: 30.2 }, 200, 100)).toEqual({ x: 10, y: 21, width: 51, height: 30 });
		expect(await lib(h, 'cropPixels', { x: 190, y: 95, width: 50, height: 50 }, 200, 100)).toEqual({ x: 190, y: 95, width: 10, height: 5 });
		expect(await lib(h, 'cropPixels', { x: -5, y: 0, width: 0, height: 0 }, 200, 100)).toEqual({ x: 0, y: 0, width: 1, height: 1 });
		expect(await lib(h, 'cropPixels', { x: 400, y: 400, width: 5, height: 5 }, 200, 100)).toEqual({ x: 199, y: 99, width: 1, height: 1 });
	});
});
