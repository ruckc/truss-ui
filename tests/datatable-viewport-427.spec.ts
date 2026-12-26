import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// #427: maxHeight="viewport" sizes a page-level table (toolbar, scroller and pager) to the viewport below its top, at least 240px, and
// follows window resizes and content above it; scrolling the page changes nothing. The default stays 420px.

/** The table's height, its top in the page, the viewport height, and whether the pager stays inside the table. */
const geo = (h: Harness) =>
	h.stage.evaluate((st) => {
		const root = st.querySelector<HTMLElement>('.tr-table')!, pager = root.querySelector('nav.pager')!;
		const t = root.getBoundingClientRect(), p = pager.getBoundingClientRect();
		return { height: t.height, top: t.top + scrollY, vh: innerHeight, pagerInside: p.bottom <= t.bottom + 0.5, scrolls: root.querySelector('.tr-table-wrap')!.scrollHeight > root.querySelector('.tr-table-wrap')!.clientHeight };
	});
/** The table reaches 16px above the bottom of the viewport from its top in the page (within a pixel of rounding). */
const fitted = async (h: Harness) => {
	await expect.poll(async () => { const g = await geo(h); return Math.abs(g.height - (g.vh - g.top - 16)); }).toBeLessThan(1.5);
	return geo(h);
};
const mountPage = (h: Harness, props: Record<string, unknown> = {}) => h.mount('DataTable', { rows: 120 }, { props: { pagination: true, pageSize: 50, maxHeight: 'viewport', ...props } });

if (wanted('DataTable')) {
	test.describe('DataTable maxHeight="viewport" (#427)', () => {
		test('the table, pager included, reaches down to the bottom of the viewport, and follows a window resize', async ({ h }) => {
			await mountPage(h);
			await expect(h.stage.locator('.tr-table')).toHaveAttribute('data-viewport', 'true');
			const g = await fitted(h);
			expect(g.pagerInside).toBe(true);
			expect(g.scrolls).toBe(true);
			expect(g.height).toBeGreaterThan(420); // the 900px test viewport gives more than the 420px default

			await h.page.setViewportSize({ width: 1100, height: 700 });
			const small = await fitted(h);
			expect(small.height).toBeLessThan(g.height - 150);
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await fitted(h);
			expect(await h.axe()).toEqual([]);
		});

		test('content above that grows moves the top, and the table gives up that height; never below 240px', async ({ h }) => {
			await mountPage(h);
			const g = await fitted(h);
			await h.stage.evaluate((st) => { const d = document.createElement('div'); d.id = 'above'; d.style.height = '100px'; st.prepend(d); });
			const lower = await fitted(h);
			expect(lower.top).toBeCloseTo(g.top + 100, 0);
			expect(lower.height).toBeCloseTo(g.height - 100, 0);
			// two changes in one frame are measured once, after both
			await h.stage.evaluate((st) => { const d = st.querySelector<HTMLElement>('#above')!; d.style.height = '150px'; d.style.height = '200px'; });
			expect((await fitted(h)).top).toBeCloseTo(g.top + 200, 0);
			await h.stage.evaluate((st) => { st.querySelector<HTMLElement>('#above')!.style.height = '2000px'; });
			await expect.poll(async () => (await geo(h)).height).toBeCloseTo(240, 0);
			expect((await geo(h)).pagerInside).toBe(true);
		});

		test('a previous sibling that grows inside a fixed-height parent still moves the top', async ({ h }) => {
			await h.page.evaluate(() => {
				const st = document.getElementById('stage')!;
				const d = document.createElement('div');
				d.id = 'sibling-427';
				d.style.height = '0px';
				st.before(d);
				// the stage's parent keeps its height, so only the sibling resizes
				const p = st.parentElement!;
				p.dataset.was427 = p.style.height;
				p.style.height = `${p.getBoundingClientRect().height + 3000}px`;
			});
			try {
				await mountPage(h);
				const g = await fitted(h);
				await h.page.evaluate(() => { document.getElementById('sibling-427')!.style.height = '120px'; });
				const moved = await fitted(h);
				expect(moved.top).toBeCloseTo(g.top + 120, 0);
			} finally {
				await h.page.evaluate(() => {
					document.getElementById('sibling-427')?.remove();
					const p = document.getElementById('stage')!.parentElement!;
					p.style.height = p.dataset.was427 ?? '';
					delete p.dataset.was427;
				});
			}
		});

		test('scrolling the page changes nothing: the top is measured in the page, not in the viewport', async ({ h }) => {
			await mountPage(h);
			await h.stage.evaluate((st) => { st.style.paddingBottom = '2000px'; });
			const g = await fitted(h);
			await h.page.evaluate(() => scrollTo(0, 300));
			await h.page.waitForTimeout(100);
			expect((await geo(h)).height).toBeCloseTo(g.height, 0);
			// a resize while scrolled still measures from the top of the page
			await h.page.setViewportSize({ width: 1100, height: 800 });
			await fitted(h);
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await h.page.evaluate(() => scrollTo(0, 0));
		});

		test('a sibling inserted before the table after mount, inside a fixed-height parent, moves the top', async ({ h }) => {
			await mountPage(h);
			// the stage (the table's parent) gets a fixed height, so inserting into it resizes nothing that is observed
			await h.stage.evaluate((st) => { st.style.height = '3000px'; });
			const g = await fitted(h);
			await h.stage.evaluate((st) => { const d = document.createElement('div'); d.id = 'inserted-427'; d.style.height = '90px'; st.prepend(d); });
			expect((await fitted(h)).top).toBeCloseTo(g.top + 90, 0);
			// and the inserted element is watched from then on
			await h.stage.evaluate((st) => { st.querySelector<HTMLElement>('#inserted-427')!.style.height = '40px'; });
			expect((await fitted(h)).top).toBeCloseTo(g.top + 40, 0);
			// and removing it moves the top back
			await h.stage.evaluate((st) => { st.querySelector('#inserted-427')!.remove(); });
			expect((await fitted(h)).top).toBeCloseTo(g.top, 0);
		});

		test('an animation or transition that ends on an ancestor re-measures; one inside the table does not', async ({ h }) => {
			await mountPage(h);
			const g = await fitted(h);
			const vt = () => h.stage.locator('.tr-table').evaluate((el) => parseFloat(el.style.getPropertyValue('--vt')));
			expect(await vt()).toBeCloseTo(g.top, 0);
			// a transform moves the table without resizing anything, so only the end of the animation tells the table to look again
			await h.stage.evaluate((st) => { st.style.transform = 'translateY(50px)'; });
			await h.stage.evaluate((st) => { st.querySelector('td')!.dispatchEvent(new Event('transitionend', { bubbles: true })); });
			await h.page.waitForTimeout(100);
			expect(await vt()).toBeCloseTo(g.top, 0);
			await h.stage.evaluate((st) => { st.dispatchEvent(new Event('transitionend', { bubbles: true })); });
			await expect.poll(vt).toBeCloseTo(g.top + 50, 0);
			await h.stage.evaluate((st) => { st.style.transform = ''; st.dispatchEvent(new Event('animationend', { bubbles: true })); });
			await expect.poll(vt).toBeCloseTo(g.top, 0);
		});

		/** The table's measured --vt, its top and bottom in the viewport, and the viewport height. */
		const inLayer = (h: Harness, sel: string) =>
			h.page.evaluate((s) => {
				const t = document.querySelector<HTMLElement>(`${s} .tr-table`)!, r = t.getBoundingClientRect();
				const running = document.getAnimations().filter((a) => a.playState === 'running' && a.effect?.getComputedTiming().iterations !== Infinity).length;
				return { vt: parseFloat(t.style.getPropertyValue('--vt')), top: r.top, bottom: r.bottom, vh: innerHeight, running };
			}, sel);

		test('in a modal Dialog on a scrolled page, the top is where the table sits in the viewport, read again after the pop-in', async ({ h }) => {
			await h.mount('DataTableViewport', { mode: 'dialog' }, { props: { open: false }, bind: ['open'] });
			await h.page.evaluate(() => scrollTo(0, 600));
			expect(await h.page.evaluate(() => scrollY)).toBe(600);
			await h.set('open', true);
			// the harness's pop-in starts 150px low and lasts 500ms, and only moves a transform: a read during it is off until the animation ends
			await expect.poll(async () => { const r = await inLayer(h, 'dialog'); return r.running === 0 && Math.abs(r.vt - Math.round(r.top)) <= 1; }, { timeout: 4000 }).toBe(true);
			const r = await inLayer(h, 'dialog');
			expect(r.vt).toBeLessThan(r.vh); // the page's 600px scroll is not added in
			expect(r.bottom).toBeLessThanOrEqual(r.vh - 15);
			expect(await h.axe({ include: 'dialog' })).toEqual([]);
			await h.page.evaluate(() => scrollTo(0, 0));
		});

		test('in a position: fixed panel on a scrolled page, the page scroll is not added to the top', async ({ h }) => {
			await h.mount('DataTableViewport', { mode: 'fixed' });
			await h.page.evaluate(() => scrollTo(0, 600));
			// a resize while scrolled measures again
			await h.page.setViewportSize({ width: 1100, height: 850 });
			await expect.poll(async () => { const r = await inLayer(h, '.fixed-427'); return Math.abs(r.vt - Math.round(r.top)); }).toBeLessThanOrEqual(1);
			const r = await inLayer(h, '.fixed-427');
			expect(r.top).toBeLessThan(300);
			expect(r.bottom).toBeCloseTo(r.vh - 16, 0);
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await h.page.evaluate(() => scrollTo(0, 0));
		});

		test('the default stays 420px; height="fill" ignores "viewport"; switching to a length drops the measurement', async ({ h }) => {
			await h.mount('DataTable', { rows: 120 }, { props: { pagination: true, pageSize: 50, maxHeight: undefined } }); // the harness sets its own; undefined leaves the default
			await expect(h.stage.locator('.tr-table')).not.toHaveAttribute('data-viewport');
			const d = await geo(h);
			expect(d.height).toBeLessThanOrEqual(420.5);
			expect(d.height).toBeGreaterThan(400);
			expect(await h.stage.locator('.tr-table').evaluate((el) => el.style.getPropertyValue('--vt'))).toBe('');

			await h.mount('DataTable', { rows: 120 }, { props: { pagination: true, pageSize: 50, maxHeight: 'viewport', height: 'fill' } });
			await expect(h.stage.locator('.tr-table')).not.toHaveAttribute('data-viewport');
			await expect(h.stage.locator('.tr-table')).toHaveAttribute('data-fill', 'true');

			await h.mount('DataTable', { rows: 120 }, { props: { pagination: true, pageSize: 50, maxHeight: 'viewport' }, bind: ['maxHeight'] });
			const vt = () => h.stage.locator('.tr-table').evaluate((el) => el.style.getPropertyValue('--vt'));
			await expect.poll(vt).toMatch(/^\d+px$/);
			// back to a length: the measurement goes, and the length caps the table again
			await h.set('maxHeight', '300px');
			await expect.poll(vt).toBe('');
			await expect.poll(async () => (await geo(h)).height).toBeLessThanOrEqual(300.5);
			await h.clear();
			expect(h.errors).toEqual([]);
		});
	});
}
