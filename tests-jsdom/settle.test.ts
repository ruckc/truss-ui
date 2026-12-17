import { afterEach, describe, expect, it, vi } from 'vitest';
import { settle } from '../src/lib/settle';

// What settle() reports for an image that was done before its listeners were added (#373).
const image = (src: string, naturalWidth: number, decode?: () => Promise<void>) => {
	const img = document.createElement('img');
	img.setAttribute('src', src);
	Object.defineProperty(img, 'complete', { value: true });
	Object.defineProperty(img, 'naturalWidth', { value: naturalWidth });
	if (decode) img.decode = decode;
	return img;
};
const turn = () => new Promise((r) => setTimeout(r));
const watch = (img: HTMLImageElement) => {
	const load = vi.fn(), error = vi.fn();
	return { load, error, stop: settle(load, error)(img) as () => void };
};
afterEach(() => vi.restoreAllMocks());

describe('settle', () => {
	it('a complete image with a size has loaded', async () => {
		const w = watch(image('/a.png', 10));
		await turn();
		expect([w.load.mock.calls.length, w.error.mock.calls.length]).toEqual([1, 0]);
	});
	it('a complete image without a size has failed only if it cannot be decoded (an SVG without a size has no natural width in some browsers)', async () => {
		const svg = watch(image('/a.svg', 0, () => Promise.resolve()));
		const broken = watch(image('/b.png', 0, () => Promise.reject(new Error('EncodingError'))));
		const old = watch(image('/c.png', 0));
		await turn();
		expect([svg.load.mock.calls.length, svg.error.mock.calls.length]).toEqual([1, 0]);
		expect([broken.load.mock.calls.length, broken.error.mock.calls.length]).toEqual([0, 1]);
		expect([old.load.mock.calls.length, old.error.mock.calls.length]).toEqual([0, 1]);
	});
	it('says nothing about an image that has another source, or is gone, by the time the answer is there', async () => {
		let reject = (_: Error) => {};
		const pending = () => new Promise<void>((_, r) => (reject = r));
		const img = image('/a.png', 0, pending);
		const w = watch(img);
		img.setAttribute('src', '/b.png');
		reject(new Error('changed'));
		const gone = watch(image('/a.png', 0, pending));
		gone.stop();
		reject(new Error('gone'));
		await turn();
		for (const x of [w, gone]) expect([x.load.mock.calls.length, x.error.mock.calls.length]).toEqual([0, 0]);
		// a change of source is told by the events
		img.dispatchEvent(new Event('load'));
		expect(w.load).toHaveBeenCalledTimes(1);
	});
});
