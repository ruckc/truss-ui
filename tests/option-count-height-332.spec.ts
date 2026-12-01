import { test, expect, type Harness } from './fixtures';

// #332: the option list of Combobox and MultiSelect shows a match count, grows to `listMaxHeight`, and fades where it scrolls on.
const names = [
	...Array.from({ length: 14 }, (_, i) => `Riverwood ${String(i + 1).padStart(2, '0')}`),
	...Array.from({ length: 46 }, (_, i) => `Other place ${i + 1}`)
];
const options = names.map((label, i) => ({ value: `v${i}`, label }));
const few = options.slice(0, 3);
const KINDS = ['Combobox', 'MultiSelect'] as const;
type Kind = (typeof KINDS)[number];

const mount = (h: Harness, kind: Kind, props: Record<string, unknown> = {}, combo = {}, fns?: Record<string, string>) =>
	h.mount(kind, combo, { props: { options, ariaLabel: 'Pick', ...(kind === 'MultiSelect' ? { value: [] } : {}), ...props }, fns });
const count = (h: Harness) => h.stage.locator('.tr-option-count');
const live = (h: Harness) => h.stage.locator('[role="status"]');
const list = (h: Harness) => h.stage.getByRole('listbox');
const input = (h: Harness) => h.stage.getByRole('combobox');
const typeQ = async (h: Harness, q: string) => { await input(h).click(); await input(h).fill(q); };
const wrap = (h: Harness) => list(h).locator('xpath=..');
const fadeOpacity = (h: Harness, which: '::before' | '::after') => wrap(h).evaluate((el, w) => getComputedStyle(el, w).opacity, which);
const loader = (body: string) => ({ loadOptions: `() => async (q) => { const all = ${JSON.stringify(options)}.filter((o) => o.label.toLowerCase().includes(q.toLowerCase())); ${body} }` });

for (const kind of KINDS) {
	test.describe(`${kind} · count and height (#332)`, () => {
		test('the count follows the query, singular and plural', async ({ h }) => {
			await mount(h, kind);
			await typeQ(h, 'riverwood');
			await expect(count(h)).toHaveText('14 matches');
			await input(h).fill('riverwood 07');
			await expect(count(h)).toHaveText('1 match');
			await input(h).fill('zzz');
			await expect(h.stage.getByRole('option')).toHaveCount(0);
			await expect(count(h)).toHaveCount(0);
			await expect(live(h)).toHaveText('No matches');
		});

		test('without a query the total shows only while the list overflows', async ({ h }) => {
			await mount(h, kind);
			await input(h).click();
			await expect(count(h)).toHaveText('60 options');
			await h.reset();
			await mount(h, kind, { options: few });
			await input(h).click();
			await expect(list(h)).toBeVisible();
			await expect(count(h)).toHaveCount(0);
			await h.reset();
			await mount(h, kind, { options: options.slice(0, 1), listMaxHeight: 20 });
			await input(h).click();
			await expect(count(h)).toHaveText('1 option');
		});

		test('loadOptions: a total reads "Showing n of total", plain results count what loaded', async ({ h }) => {
			await mount(h, kind, { options: undefined, debounce: 10 }, {}, loader('return { options: all.slice(0, 5), total: 1240 };'));
			await typeQ(h, 'o');
			await expect(count(h)).toHaveText('Showing 5 of 1,240');
			await h.reset();
			await mount(h, kind, { options: undefined, debounce: 10 }, {}, loader('return { options: all.slice(0, 5), total: 5 };'));
			await typeQ(h, 'o');
			await expect(count(h)).toHaveText('5 matches');
			await h.reset();
			await mount(h, kind, { options: undefined, debounce: 10 }, {}, loader('return all;'));
			await typeQ(h, 'riverwood');
			await expect(count(h)).toHaveText('14 matches');
			await h.reset();
			await mount(h, kind, { options: undefined, debounce: 10 }, {}, loader('return { options: all.slice(0, 5) };'));
			await typeQ(h, 'riverwood');
			await expect(count(h)).toHaveText('5 matches');
			await expect(h.stage.getByRole('option')).toHaveCount(5);
		});

		test('the live region is polite and announces once typing pauses', async ({ h }) => {
			await mount(h, kind);
			await input(h).click();
			await expect(live(h)).toHaveAttribute('aria-live', 'polite');
			await h.page.evaluate(() => {
				const w = window as any;
				w.__announced = [];
				const el = document.querySelector('#stage [role="status"]')!;
				new MutationObserver(() => w.__announced.push(el.textContent)).observe(el, { childList: true, characterData: true, subtree: true });
			});
			await input(h).pressSequentially('riverwood', { delay: 25 });
			await expect(live(h)).toHaveText('14 matches');
			const seen = await h.page.evaluate(() => (window as any).__announced as string[]);
			expect(seen.filter((t) => t && t !== '60 options')).toEqual(['14 matches']);
		});

		test('French labels', async ({ h }) => {
			// the harness builds `labels` from FR, and its options are the harness people
			await h.mount(kind, { labels: true, value: kind === 'MultiSelect' ? [] : 'none' });
			await typeQ(h, 'a');
			await expect(count(h)).toHaveText('4 résultats');
			await input(h).fill('bravo');
			await expect(count(h)).toHaveText('1 résultat');
			await h.reset();
			await h.mount(kind, { labels: true, value: kind === 'MultiSelect' ? [] : 'none' }, { props: { debounce: 10 }, fns: loader('return { options: all.slice(0, 5), total: 1240 };') });
			await typeQ(h, 'o');
			await expect(count(h)).toHaveText('5 sur 1 240');
		});

		test('listMaxHeight takes px and CSS lengths', async ({ h }) => {
			await h.page.setViewportSize({ width: 900, height: 800 });
			await mount(h, kind, { listMaxHeight: 120 });
			await input(h).click();
			expect((await list(h).boundingBox())!.height).toBeCloseTo(120, 0);
			await h.reset();
			await mount(h, kind, { listMaxHeight: '25vh' });
			await input(h).click();
			expect((await list(h).boundingBox())!.height).toBeCloseTo(200, 0);
			await h.reset();
			await mount(h, kind, { listMaxHeight: 500 });
			await input(h).click();
			expect((await list(h).boundingBox())!.height).toBeCloseTo(500, 0);
		});

		test('the default height keeps the popover inside a short viewport', async ({ h }) => {
			await h.page.setViewportSize({ width: 700, height: 340 });
			await mount(h, kind);
			await input(h).click();
			await expect(list(h)).toBeVisible();
			const pop = await h.stage.locator('[data-tr-popover]').boundingBox();
			expect(pop!.y).toBeGreaterThanOrEqual(0);
			expect(pop!.y + pop!.height).toBeLessThanOrEqual(340);
			expect((await list(h).boundingBox())!.height).toBeLessThanOrEqual(171);
			await h.page.setViewportSize({ width: 700, height: 1000 });
			await h.reset();
			await mount(h, kind);
			await input(h).click();
			expect((await list(h).boundingBox())!.height).toBeCloseTo(360, 0);
		});

		test('the fade shows only in the direction the list scrolls', async ({ h }) => {
			await h.page.setViewportSize({ width: 900, height: 800 });
			await mount(h, kind, { listMaxHeight: 160 });
			await input(h).click();
			await expect(wrap(h)).toHaveAttribute('data-below', 'true');
			await expect(wrap(h)).toHaveAttribute('data-above', 'false');
			await expect.poll(() => fadeOpacity(h, '::after')).toBe('1');
			expect(await fadeOpacity(h, '::before')).toBe('0');
			await list(h).evaluate((el) => { el.scrollTop = 120; });
			await expect(wrap(h)).toHaveAttribute('data-above', 'true');
			await expect(wrap(h)).toHaveAttribute('data-below', 'true');
			await list(h).evaluate((el) => { el.scrollTop = el.scrollHeight; });
			await expect(wrap(h)).toHaveAttribute('data-below', 'false');
			await expect.poll(() => fadeOpacity(h, '::before')).toBe('1');
			await expect.poll(() => fadeOpacity(h, '::after')).toBe('0');
			await input(h).fill('riverwood 07');
			await expect(wrap(h)).toHaveAttribute('data-above', 'false');
			await expect(wrap(h)).toHaveAttribute('data-below', 'false');
			await expect.poll(() => fadeOpacity(h, '::before')).toBe('0');
		});

		test('a virtualized list keeps its rows with a custom height', async ({ h }) => {
			const big = Array.from({ length: 500 }, (_, i) => ({ value: `o${i}`, label: `Option ${i}` }));
			await mount(h, kind, { options: big, listMaxHeight: 150, virtualizeAbove: 100 });
			await input(h).click();
			expect((await list(h).boundingBox())!.height).toBeCloseTo(150, 0);
			const rows = h.stage.getByRole('option');
			await expect(rows.first()).toHaveText('Option 0');
			expect(await rows.count()).toBeLessThan(20);
			await expect(rows.first()).toHaveAttribute('aria-setsize', '500');
			await expect(wrap(h)).toHaveAttribute('data-below', 'true');
			await expect(count(h)).toHaveText('500 options');
			await input(h).press('ArrowUp'); // wraps to the last option, which scrolls into view
			await expect(h.stage.locator('[role="option"][aria-posinset="500"]')).toHaveText('Option 499');
			expect(await rows.count()).toBeLessThan(20);
			await expect(wrap(h)).toHaveAttribute('data-above', 'true');
			await input(h).fill('Option 49');
			await expect(count(h)).toHaveText('11 matches');
			await expect(rows).toHaveCount(11);
			await expect(rows.first()).toHaveText('Option 49');
			await expect(wrap(h)).toHaveAttribute('data-above', 'false');
		});

		test('showCount={false} drops the line and the live region', async ({ h }) => {
			await mount(h, kind, { showCount: false });
			await typeQ(h, 'riverwood');
			await expect(h.stage.getByRole('option')).toHaveCount(14);
			await expect(count(h)).toHaveCount(0);
			await expect(live(h)).toHaveCount(0);
		});
	});
}

test('MultiSelect: the Create row is not counted as a match', async ({ h }) => {
	await mount(h, 'MultiSelect', { allowCreate: true });
	await typeQ(h, 'riverwood 0');
	await expect(h.stage.getByRole('option')).toHaveCount(10);
	await expect(count(h)).toHaveText('9 matches');
});
