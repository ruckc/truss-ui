import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import AsyncEach from './AsyncEach.svelte';

const all = [
	{ id: 1, title: 'Apple pie' },
	{ id: 2, title: 'Banana bread' },
	{ id: 3, title: 'Cherry tart' },
	{ id: 4, title: 'Date cake' },
	{ id: 5, title: 'Elderberry jam' }
];
const fetchList = async (q: string) => {
	await new Promise((r) => setTimeout(r, 5));
	return all.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()));
};
const titles = () => [...document.querySelectorAll('[data-title]')].map((e) => e.textContent);
const settle = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); await tick(); flushSync(); };

let inst: Record<string, unknown> | undefined;
afterEach(() => { if (inst) unmount(inst); inst = undefined; document.body.innerHTML = ''; });

describe.each(['card', 'stand'] as const)('rapid typing, out-of-order responses, %s', (kind) => {
	it('converges to the last term', async () => {
		let n = 0;
		const slow = async (q: string) => {
			await new Promise((r) => setTimeout(r, [30, 3, 20, 1, 12][n++ % 5]));
			return all.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()));
		};
		inst = mount(AsyncEach, { target: document.body, props: { kind, fetchList: slow } }) as Record<string, unknown>;
		await settle(100);
		const q = document.querySelector<HTMLInputElement>('[data-testid=q]')!;
		for (const term of ['c', 'ch', 'cha', 'a', 'an', 'e']) {
			q.value = term;
			q.dispatchEvent(new Event('input', { bubbles: true }));
			await new Promise((r) => setTimeout(r, 4));
		}
		await settle(300);
		expect(titles()).toEqual(all.filter((r) => r.title.toLowerCase().includes('e')).map((r) => r.title));
	});
});

describe.each(['card', 'stand'] as const)('async keyed each of %s', (kind) => {
	it('converges after each search', async () => {
		inst = mount(AsyncEach, { target: document.body, props: { kind, fetchList } }) as Record<string, unknown>;
		await settle();
		expect(titles()).toEqual(all.map((r) => r.title));
		const q = document.querySelector<HTMLInputElement>('[data-testid=q]')!;
		for (const term of ['a', 'e', 'an', 'ch', '', 'cake', 'r', '']) {
			q.value = term;
			q.dispatchEvent(new Event('input', { bubbles: true }));
			await settle();
			expect(titles(), term).toEqual(all.filter((r) => r.title.toLowerCase().includes(term)).map((r) => r.title));
		}
	});
});
