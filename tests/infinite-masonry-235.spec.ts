import { test, expect, type Harness } from './fixtures';

// #235: InfiniteScroll (sentinel + Load more fallback + live announcements) and Masonry.

const items = (h: Harness) => h.stage.locator('[data-testid="items"] li');
const box = (h: Harness) => h.stage.locator('.box');
const status = (h: Harness) => h.stage.locator('[role="status"]');
const more = (h: Harness) => h.stage.getByRole('button', { name: /Load more|Try again/ });
const toEnd = (h: Harness) => box(h).evaluate((e) => { e.scrollTop = e.scrollHeight; });
/** Run `fn` with IntersectionObserver missing, as in an old browser. */
async function withoutObserver(h: Harness, fn: () => Promise<void>) {
	await h.page.evaluate(() => { (window as any).__io = window.IntersectionObserver; (window as any).IntersectionObserver = undefined; });
	try { await fn(); } finally { await h.page.evaluate(() => { (window as any).IntersectionObserver = (window as any).__io; }); }
}

test.describe('InfiniteScroll', () => {
	test('loads the next page when the end scrolls into view, until there is no more', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30 });
		await expect(items(h)).toHaveCount(10);
		expect(await h.events('load')).toHaveLength(0);
		// with an observer the button is gone: scrolling is the way
		await expect(more(h)).toHaveCount(0);
		await toEnd(h);
		await expect(items(h)).toHaveCount(20);
		await expect(status(h)).toHaveText('More items loaded');
		await toEnd(h);
		await expect(items(h)).toHaveCount(30);
		await expect(h.stage.getByText('No more items').first()).toBeVisible();
		await expect(status(h)).toHaveText('No more items');
		await toEnd(h);
		expect(await h.events('load')).toHaveLength(2);
		expect(await h.audit()).toEqual([]);
	});
	test('announces loading while a page is pending', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, delay: 600 });
		await toEnd(h);
		await expect(status(h)).toHaveText('Loading…');
		await expect(h.stage.locator('.infinite')).toHaveAttribute('data-loading', 'true');
		await expect(items(h)).toHaveCount(20);
	});
	test('a page that does not fill the view keeps loading until it does', async ({ h }) => {
		// no scroller: the viewport is the root, and 10 rows do not fill it
		await h.mount('InfiniteScroll', { pageSize: 5, max: 60, inScroller: false, rootMargin: '200px' });
		await expect.poll(() => items(h).count(), { timeout: 8000 }).toBeGreaterThan(30);
		// the page itself scrolls from here
		await expect(async () => {
			await h.page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
			await expect(items(h)).toHaveCount(60, { timeout: 500 });
		}).toPass({ timeout: 8000 });
		await expect(status(h)).toHaveText('No more items');
		await h.page.evaluate(() => window.scrollTo(0, 0));
	});
	test('rootMargin loads ahead of the end', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, rootMargin: '500px' });
		await expect(items(h)).toHaveCount(30, { timeout: 8000 });
	});
	test('the Load more button is the fallback without IntersectionObserver', async ({ h }) => {
		await withoutObserver(h, async () => {
			await h.mount('InfiniteScroll', { pageSize: 10, max: 20 });
			await toEnd(h);
			await h.page.waitForTimeout(150);
			await expect(items(h)).toHaveCount(10);
			await more(h).click();
			await expect(items(h)).toHaveCount(20);
			// no more: the button goes, the end text shows
			await expect(more(h)).toHaveCount(0);
			await expect(h.stage.getByText('No more items').first()).toBeVisible();
		});
	});
	test('button="always" keeps the button next to automatic loading; "never" hides it', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, button: 'always' });
		await expect(more(h)).toBeVisible();
		// click without scrolling: a real click scrolls the button, and the sentinel next to it, into view, and on a slow runner
		// the observer then loads a page before the click loads another (30 rows, not 20)
		await more(h).dispatchEvent('click');
		await expect(items(h)).toHaveCount(20);
		expect(await h.events('load')).toHaveLength(1);
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, button: 'never' });
		await expect(more(h)).toHaveCount(0);
		await withoutObserver(h, async () => {
			await h.mount('InfiniteScroll', { pageSize: 10, max: 30, button: 'never' });
			await expect(more(h)).toHaveCount(0);
		});
	});
	test('a second click while a page is loading does not load twice', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, button: 'always', delay: 100 });
		await more(h).evaluate((e) => { (e as HTMLElement).click(); (e as HTMLElement).click(); });
		await expect(items(h)).toHaveCount(20);
		expect(await h.events('load')).toHaveLength(1);
	});
	test('a failed load announces the error and offers Try again', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, failTimes: 1 });
		await toEnd(h);
		await expect(status(h)).toHaveText('Could not load more items');
		const retry = h.stage.getByRole('button', { name: 'Try again' });
		await expect(retry).toBeVisible();
		await h.page.waitForTimeout(150);
		expect(await h.events('load')).toHaveLength(1);
		await retry.focus();
		await h.page.keyboard.press('Enter');
		await expect(items(h)).toHaveCount(20);
		await expect(h.stage.getByRole('button', { name: 'Try again' })).toHaveCount(0);
		await expect(status(h)).toHaveText('More items loaded');
	});
	test('an onload that returns nothing leaves clearing loading to the page', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 20, sync: true });
		await toEnd(h);
		await expect(items(h)).toHaveCount(20);
		await expect(h.stage.locator('.infinite')).not.toHaveAttribute('data-loading', /.*/);
	});
	test('an onload that returns nothing: "loaded" is announced when the page clears loading, not before (#369)', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, sync: true, delay: 200 });
		// every text the live region takes, with whether the page was still loading at that moment
		await h.page.evaluate(() => {
			const st = document.querySelector('#stage [role=status]')!;
			const inf = document.querySelector('#stage .infinite')!;
			const log: [string, boolean][] = ((window as any).__said = []);
			new MutationObserver(() => log.push([st.textContent ?? '', inf.hasAttribute('data-loading')])).observe(st, { childList: true, characterData: true, subtree: true });
		});
		await toEnd(h);
		await expect(items(h)).toHaveCount(20);
		await expect(status(h)).toHaveText('More items loaded');
		await expect(h.stage.locator('.infinite')).not.toHaveAttribute('data-loading', /.*/);
		// it said "Loading…" while the page loaded and "More items loaded" only once it had (it used to say "loaded" at once)
		expect(await h.page.evaluate(() => (window as any).__said)).toEqual([['Loading…', true], ['More items loaded', false]]);
		expect(await h.events('load')).toHaveLength(1);
	});
	test('an href makes the button a link that loads in place', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 30, button: 'always', href: '?page=2' });
		const link = h.stage.getByRole('link', { name: 'Load more' });
		await expect(link).toHaveAttribute('href', '?page=2');
		const url = h.page.url();
		// dispatch the click: scrolling the link into view would also start the automatic load
		const prevented = await link.evaluate((e) => { const ev = new MouseEvent('click', { bubbles: true, cancelable: true }); e.dispatchEvent(ev); return ev.defaultPrevented; });
		expect(prevented).toBe(true);
		await expect(items(h)).toHaveCount(20);
		expect(h.page.url()).toBe(url);
	});
	test('a custom end label, and none', async ({ h }) => {
		await h.mount('InfiniteScroll', { pageSize: 10, max: 10, endLabel: 'That is all' });
		await expect(h.stage.getByText('That is all').first()).toBeVisible();
		await expect(status(h)).toHaveText('That is all');
		await h.mount('InfiniteScroll', { pageSize: 10, max: 10, endLabel: '' });
		await expect(status(h)).toHaveText('');
		await expect(h.stage.locator('.status')).toHaveCount(0);
	});
	test('the button is server-rendered state until mounted: it is a real button in a tab stop', async ({ h }) => {
		await withoutObserver(h, async () => {
			await h.mount('InfiniteScroll', { pageSize: 10, max: 20, inScroller: false });
			await h.page.keyboard.press('Tab');
			await expect(more(h)).toBeFocused();
		});
	});
	test('is readable in the dark theme', async ({ h }) => {
		await h.theme('dark');
		await h.mount('InfiniteScroll', { pageSize: 10, max: 10 });
		expect(await h.audit()).toEqual([]);
	});
});

const cards = (h: Harness) => h.stage.locator('[data-testid="mas"] > li');
const rects = (h: Harness) => cards(h).evaluateAll((els) => els.map((e) => { const r = (e.firstElementChild as HTMLElement).getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; }));
const heightsOf = (n: number, tall: number[] = []) => Array.from({ length: n }, (_, i) => [60, 120, 90, 150, 70][i % 5] + (tall.includes(i) ? 100 : 0));

test.describe('Masonry', () => {
	test('places each item in the shortest column, matching placeMasonry', async ({ h }) => {
		await h.mount('Masonry', { count: 12, columns: 3, gap: 3 }, { width: 600 });
		await expect(h.stage.locator('[data-testid="mas"]')).toHaveAttribute('data-mode', 'grid');
		await expect.poll(async () => (await rects(h))[3].t).toBeGreaterThan(0);
		const got = await rects(h);
		const want = await h.page.evaluate((hs) => (window as any).__h.lib.masonryMod.placeMasonry(hs, 3, 12), heightsOf(12));
		const left0 = got[0].l;
		const colW = got[0].w;
		got.forEach((r, i) => {
			expect(r.h, `height ${i}`).toBe(heightsOf(12)[i]);
			expect(r.t - got[0].t, `top ${i}`).toBe(want.items[i].top);
			expect(Math.round((r.l - left0) / (colW + 12)), `column ${i}`).toBe(want.items[i].column);
		});
		// the first row fills the columns left to right
		expect(got.slice(0, 3).map((r) => r.t)).toEqual([got[0].t, got[0].t, got[0].t]);
		// items in one column never overlap
		for (let a = 0; a < got.length; a++) for (let b = a + 1; b < got.length; b++) if (got[a].l === got[b].l) expect(got[a].t + got[a].h <= got[b].t || got[b].t + got[b].h <= got[a].t).toBe(true);
		expect(await h.audit()).toEqual([]);
	});
	test('the DOM order is the source order; a keyed list reorders with its data', async ({ h }) => {
		await h.mount('Masonry', { count: 8, columns: 2, keyed: true });
		expect(await cards(h).evaluateAll((els) => els.map((e) => (e.firstElementChild as HTMLElement).dataset.n))).toEqual(['0', '1', '2', '3', '4', '5', '6', '7']);
		await h.page.evaluate(() => (window as any).__h.call('reverse'));
		await expect(cards(h).first().locator('.card')).toHaveText('Card 7');
		expect(await h.stage.locator('[data-testid="mas"]').evaluate((e) => e.tagName)).toBe('UL');
	});
	test('fits as many columns as minColumnWidth allows, and reflows when the container resizes', async ({ h }) => {
		await h.mount('Masonry', { count: 10, minColumnWidth: 200, gap: 3 }, { width: 700 });
		const colsOf = async () => new Set((await rects(h)).map((r) => r.l)).size;
		await expect.poll(colsOf).toBe(3); // (700 + 12) / (200 + 12) = 3
		await h.stage.evaluate((e) => { e.style.width = '500px'; });
		await expect.poll(colsOf).toBe(2);
		await h.stage.evaluate((e) => { e.style.width = '150px'; });
		await expect.poll(colsOf).toBe(1);
		await h.stage.evaluate((e) => { e.style.width = '1000px'; });
		await expect.poll(colsOf).toBe(4);
	});
	test('reflows when an item changes height', async ({ h }) => {
		await h.mount('Masonry', { count: 6, columns: 3 });
		const tops = (tall: number[]) => h.page.evaluate((hs) => (window as any).__h.lib.masonryMod.placeMasonry(hs, 3, 12).items.map((i: { top: number }) => i.top), heightsOf(6, tall));
		const placed = async () => { const got = await rects(h); return got.map((r) => r.t - got[0].t); };
		// items are measured in stages: wait for the whole layout, not for the first change
		await expect.poll(placed).toEqual(await tops([]));
		await h.page.evaluate(() => (window as any).__h.call('grow', 0));
		// item 0 is 100px taller, so item 3 (which sat under item 0) moves to the next shortest column
		await expect.poll(placed).toEqual(await tops([0]));
		expect(await tops([0])).not.toEqual(await tops([]));
	});
	test('the gap token sets the space between columns', async ({ h }) => {
		await h.mount('Masonry', { count: 4, columns: 2, gap: 5 });
		expect(await h.stage.locator('[data-testid="mas"]').evaluate((e) => getComputedStyle(e).columnGap)).toBe('20px');
	});
	test('an empty masonry renders an empty list', async ({ h }) => {
		await h.mount('Masonry', { count: 0 });
		await expect(cards(h)).toHaveCount(0);
	});
	test('is readable in the dark theme', async ({ h }) => {
		await h.theme('dark');
		await h.mount('Masonry', { count: 5, columns: 2 });
		expect(await h.audit()).toEqual([]);
	});
});

test.describe('masonry helpers', () => {
	const call = (h: Harness, fn: string, ...a: unknown[]) => h.page.evaluate(([f, args]) => (window as any).__h.lib.masonryMod[f as string](...(args as unknown[])), [fn, a] as const);
	test('columnCount', async ({ h }) => {
		expect(await call(h, 'columnCount', 700, 200, 12)).toBe(3);
		expect(await call(h, 'columnCount', 100, 200, 12)).toBe(1);
		expect(await call(h, 'columnCount', 0, 200, 12)).toBe(1);
		expect(await call(h, 'columnCount', NaN, 200, 12)).toBe(1);
		expect(await call(h, 'columnCount', 400, 0, 0)).toBe(400);
	});
	test('placeMasonry takes the leftmost column on a tie and handles no items and fractional columns', async ({ h }) => {
		expect(await call(h, 'placeMasonry', [10, 10, 10], 2, 4)).toEqual({ items: [{ column: 0, top: 0, height: 10 }, { column: 1, top: 0, height: 10 }, { column: 0, top: 14, height: 10 }], height: 24 });
		expect(await call(h, 'placeMasonry', [], 3, 4)).toEqual({ items: [], height: 0 });
		expect((await call(h, 'placeMasonry', [5, 5], 0.4, 0)).items.map((i: { column: number }) => i.column)).toEqual([0, 0]);
	});
});
