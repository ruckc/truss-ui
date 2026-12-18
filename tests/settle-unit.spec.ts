import { test, expect } from './fixtures';

// settle.ts (#373): an <img> that settled before it was watched is still reported, once, and not after it was let go or given another source.

test.describe('settled / settle', () => {
	test('reports what a complete image did, unless it was let go or given another source first', async ({ h }) => {
		await h.mount('Avatar', { name: 'A B' });
		const out = await h.page.evaluate(async () => {
			// the module the components use, as the dev server serves it
			const url = '/src/lib/settle.ts';
			const { settled, settle } = (await import(/* @vite-ignore */ url)) as typeof import('../src/lib/settle');
			const tick = () => new Promise((r) => setTimeout(r, 50));
			const img = async (src: string) => {
				const i = new Image();
				i.src = src;
				document.body.append(i);
				await new Promise((r) => { i.onload = i.onerror = r; });
				return i;
			};
			const log: string[] = [];
			const watch = (i: HTMLImageElement, name: string) => settled(i, () => log.push(`${name} load`), () => log.push(`${name} error`));
			const png = await img('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7');
			const svg = await img(`data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>')}`);
			const bad = await img('data:image/png;base64,AAAA');
			watch(png, 'png'); watch(svg, 'svg'); watch(bad, 'bad');
			watch(bad, 'gone')();
			const moved = await img(png.src);
			watch(moved, 'moved');
			moved.src = `${moved.src}#x`;
			await tick();
			// the attachment: reported once when attached, then by its events, and by neither once detached
			const fresh = await img('data:image/png;base64,AAAA');
			const detach = settle(() => log.push('settle load'), () => log.push('settle error'))(fresh) as () => void;
			await tick();
			fresh.dispatchEvent(new Event('error'));
			detach();
			fresh.dispatchEvent(new Event('error'));
			await tick();
			for (const i of [png, svg, bad, moved, fresh]) i.remove();
			return log.sort();
		});
		expect(out).toEqual(['bad error', 'png load', 'settle error', 'settle error', 'svg load']);
	});

	test('without decode() (as in jsdom) an image without a size counts as failed, and one with a size as loaded', async ({ h }) => {
		await h.mount('Avatar', { name: 'A B' });
		const out = await h.page.evaluate(async () => {
			const url = '/src/lib/settle.ts';
			const { settled } = (await import(/* @vite-ignore */ url)) as typeof import('../src/lib/settle');
			const load = async (src: string) => {
				const i = new Image();
				i.src = src;
				await new Promise((r) => { i.onload = i.onerror = r; });
				Object.defineProperty(i, 'decode', { value: undefined });
				return i;
			};
			const log: string[] = [];
			settled(await load('data:image/png;base64,AAAA'), () => log.push('bad load'), () => log.push('bad error'));
			settled(await load('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), () => log.push('gif load'), () => log.push('gif error'));
			await new Promise((r) => setTimeout(r, 50));
			return log.sort();
		});
		expect(out).toEqual(['bad error', 'gif load']);
	});
});
