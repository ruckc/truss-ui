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
