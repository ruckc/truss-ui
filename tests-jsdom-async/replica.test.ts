import { afterEach, describe, expect, it } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import Replica from './Replica.svelte';

const words = ['Apple', 'Banana', 'Cherry', 'Date', 'Elder', 'Fig', 'Grape', 'Honey', 'Iced', 'Jam', 'Kale', 'Lemon'];
const all = words.map((w, i) => ({
	id: 'id' + i, title: w + ' pie', description: i % 3 ? 'desc ' + w : '', imageUrl: i % 2 ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=#' + i : undefined,
	isFavorite: i % 4 === 0, archivedAt: i % 5 === 0 ? 1 : null, canEdit: i % 3 !== 0, isPlanned: i % 2 === 0, calories: i * 10,
	votes: { wantAgain: i % 2, neutral: 1, dontWantAgain: 0 }
}));
const titles = () => [...document.querySelectorAll('[data-title]')].map((e) => e.textContent);
const settle = async (ms = 60) => { await new Promise((r) => setTimeout(r, ms)); await tick(); flushSync(); };
let inst: Record<string, unknown> | undefined;
afterEach(() => { if (inst) unmount(inst); inst = undefined; document.body.innerHTML = ''; });
const want = (t: string) => all.filter((r) => r.title.toLowerCase().includes(t)).map((r) => r.title);

describe.each([false, true])('fuzz wrap=%s', (wrap) => {
	it('converges for random typing and select toggles', async () => {
		let seed = 12345;
		const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
		const getRecipes = async ({ q }: { q: string }) => {
			await new Promise((r) => setTimeout(r, Math.floor(rnd() * 30)));
			return all.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()));
		};
		inst = mount(Replica, { target: document.body, props: { getRecipes, wrap } }) as Record<string, unknown>;
		await settle(100);
		const q = document.querySelector<HTMLInputElement>('[data-testid=q]')!;
		const terms = ['', 'a', 'e', 'i', 'ap', 'an', 'ch', 'r', 'ra', 'ie', 'o', 'zz', 'l', 'le'];
		for (let round = 0; round < 25; round++) {
			let last = '';
			for (let k = 0; k < 1 + Math.floor(rnd() * 4); k++) {
				last = terms[Math.floor(rnd() * terms.length)];
				q.value = last;
				q.dispatchEvent(new Event('input', { bubbles: true }));
				if (rnd() < 0.3) document.querySelector<HTMLButtonElement>('[data-testid=sel]')!.click();
				await new Promise((r) => setTimeout(r, Math.floor(rnd() * 12)));
			}
			await settle(150);
			expect(titles(), `round ${round} last=${last}`).toEqual(want(last));
		}
		// 25 rounds that each wait 150 ms or more add up to ~4.5 s, too close to the 5 s default on a slow CI runner
	}, 30_000);
});

describe.each([false, true])('replica wrap=%s', (wrap) => {
	it('converges', async () => {
		let n = 0;
		const getRecipes = async ({ q }: { q: string }) => {
			await new Promise((r) => setTimeout(r, [20, 2, 9, 1][n++ % 4]));
			return all.filter((r) => r.title.toLowerCase().includes(q.toLowerCase()));
		};
		inst = mount(Replica, { target: document.body, props: { getRecipes, wrap } }) as Record<string, unknown>;
		await settle(100);
		expect(titles()).toEqual(want(''));
		const q = document.querySelector<HTMLInputElement>('[data-testid=q]')!;
		for (const seq of [['a', 'ap', 'app'], ['e', 'el', 'ei'], ['', 'i', 'ie', 'ice'], ['r', 'ra'], ['']]) {
			for (const term of seq) {
				q.value = term;
				q.dispatchEvent(new Event('input', { bubbles: true }));
				await new Promise((r) => setTimeout(r, 3));
			}
			await settle(200);
			expect(titles(), seq.join('>')).toEqual(want(seq.at(-1)!));
		}
	});
});
