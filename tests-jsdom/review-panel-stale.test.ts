import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import ReviewPanel from '../packages/pdf/src/lib/ReviewPanel.svelte';
import type { PdfGoToResult, PdfTarget, ReviewItem } from '../packages/pdf/src/lib/types';

// ReviewPanel reports each move through onnavigate once the viewer's goTo settles. A goTo that settles after a newer move,
// or after the panel is gone, must not report (the viewer resolves superseded calls too); and an action that settles
// after the panel is gone must not touch it. A fake viewer whose goTo promises the test resolves by hand makes the order exact.

type Pending = { target: PdfTarget; resolve: (r: PdfGoToResult) => void };
const ok = { ok: true } as unknown as PdfGoToResult;
const items: ReviewItem[] = [
	{ id: 'a', page: 1, title: 'Alpha' },
	{ id: 'b', page: 2, title: 'Bravo' }
] as ReviewItem[];

let inst: Record<string, unknown> | undefined;
// jsdom lacks what the panel uses around the logic under test: the filter bar (SegmentedControl) measures its segments with a
// ResizeObserver, and a move scrolls the current item into view
const hadRO = "ResizeObserver" in globalThis;
const hadScroll = "scrollIntoView" in Element.prototype;
beforeAll(() => {
	if (!hadRO) (globalThis as any).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
	if (!hadScroll) (Element.prototype as any).scrollIntoView = () => {};
});
afterAll(() => {
	if (!hadRO) delete (globalThis as any).ResizeObserver;
	if (!hadScroll) delete (Element.prototype as any).scrollIntoView;
});
afterEach(() => {
	if (inst) unmount(inst);
	inst = undefined;
	document.body.innerHTML = '';
});

function setup(props: Record<string, unknown> = {}) {
	const calls: Pending[] = [];
	const viewer = { goTo: (target: PdfTarget) => new Promise<PdfGoToResult>((resolve) => calls.push({ target, resolve })) };
	const navigated: [string, PdfGoToResult][] = [];
	inst = mount(ReviewPanel, { target: document.body, props: { items, viewer, onnavigate: (it: ReviewItem, r: PdfGoToResult) => navigated.push([it.id, r]), ...props } }) as Record<string, unknown>;
	flushSync();
	const select = (id: string) => {
		document.querySelector<HTMLButtonElement>(`[data-item-id="${id}"] button.item`)!.click();
		flushSync();
	};
	const destroy = () => {
		unmount(inst!);
		inst = undefined;
	};
	return { calls, navigated, select, destroy };
}
const settled = () => new Promise((r) => setTimeout(r, 0));

describe('ReviewPanel: late results', () => {
	it('a goTo that settles after the panel is destroyed does not call onnavigate', async () => {
		const { calls, navigated, select, destroy } = setup();
		select('a');
		expect(calls.map((c) => c.target)).toEqual([{ page: 1 }]);
		destroy();
		calls[0].resolve(ok);
		await settled();
		expect(navigated).toEqual([]);
	});

	it('a superseded goTo does not report: only the latest move calls onnavigate', async () => {
		const { calls, navigated, select } = setup();
		select('a');
		select('b');
		expect(calls.map((c) => c.target)).toEqual([{ page: 1 }, { page: 2 }]);
		calls[1].resolve(ok);
		await settled();
		calls[0].resolve(ok);
		await settled();
		expect(navigated.map(([id]) => id)).toEqual(['b']);
	});

	it('an action that settles after the panel is destroyed does not throw', async () => {
		const rejections: unknown[] = [];
		const onRejection = (e: unknown) => rejections.push(e);
		process.on('unhandledRejection', onRejection);
		try {
			for (const outcome of ['resolve', 'reject'] as const) {
				let finish!: { resolve: () => void; reject: (e: Error) => void };
				const { calls, select, destroy } = setup({
					actions: [{ id: 'accept', label: 'Accept' }],
					onaction: () => new Promise<void>((resolve, reject) => (finish = { resolve, reject }))
				});
				select('a');
				calls[0].resolve(ok);
				await settled();
				[...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim() === 'Accept')!.click();
				flushSync();
				expect(finish).toBeDefined();
				destroy();
				if (outcome === 'resolve') finish.resolve();
				else finish.reject(new Error('nope'));
				await tick();
				await settled();
				await settled();
			}
		} finally {
			process.off('unhandledRejection', onRejection);
		}
		expect(rejections).toEqual([]);
	});
});
