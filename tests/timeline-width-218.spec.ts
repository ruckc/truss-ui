import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Timeline time column width (#218)
if (wanted('Timeline'))
	test.describe('Timeline timeWidth', () => {
		const geo = (h: any) =>
			h.stage.locator('ol.tl > li').first().evaluate((li: HTMLElement) => {
				const r = (e: Element) => e.getBoundingClientRect();
				const time = li.querySelector('time')!, mk = li.querySelector('.mk')!, what = li.querySelector('.what')!;
				const line = getComputedStyle(li, '::before');
				return { li: r(li), time: r(time), mk: r(mk), what: r(what), timeH: r(time).height, lineW: line.width, lineH: parseFloat(line.height), lineCol: line.gridColumnStart };
			});

		test('default is 96px and unchanged; the connector sits under the marker and spans to the next row', async ({ h }) => {
			await h.mount('Timeline', { count: 3, icons: true, descriptions: true });
			const g = await geo(h);
			expect(g.time.width).toBe(96);
			expect(g.mk.x).toBe(g.li.x + 96 + 12);
			expect(g.what.x).toBe(g.li.x + 96 + 12 + 20 + 12);
			expect(g.lineCol).toBe('2');
			expect(g.lineW).toBe('2px');
			expect(Math.abs(g.lineH - (g.what.height - 20 + 18))).toBeLessThanOrEqual(1);
			expect(await h.audit()).toEqual([]);
		});

		for (const [tw, px] of [['140px', 140], [120, 120]] as const)
			test(`timeWidth ${tw} sets the column and the connector follows`, async ({ h }) => {
				await h.mount('Timeline', { count: 3, timeWidth: tw });
				const g = await geo(h);
				expect(g.time.width).toBe(px);
				expect(g.mk.x).toBe(g.li.x + px + 12);
			});

		test('a long timestamp wraps at the default width, not with timeWidth auto, which is shared by every row', async ({ h }) => {
			await h.mount('Timeline', { count: 3, longTime: true });
			const fixedH = (await geo(h)).timeH;
			expect(fixedH).toBeGreaterThan(30);
			await h.mount('Timeline', { count: 3, longTime: true, timeWidth: 'auto' });
			const g = await geo(h);
			expect(g.timeH).toBeLessThan(25);
			const widths = await h.stage.locator('ol.tl time').evaluateAll((els: HTMLElement[]) => els.map((e) => e.getBoundingClientRect().width));
			expect(new Set(widths).size).toBe(1);
			expect(widths[0]).toBeGreaterThan(96);
			expect(g.mk.x).toBeCloseTo(g.li.x + g.time.width + 12, 0);
			const xs = await h.stage.locator('ol.tl .mk').evaluateAll((els: HTMLElement[]) => els.map((e) => e.getBoundingClientRect().x));
			expect(new Set(xs).size).toBe(1);
		});

		test('auto is capped so a very long timestamp cannot squeeze the content out', async ({ h }) => {
			await h.mount('Timeline', { count: 2, longTime: true, timeWidth: 'auto' }, { width: 200 });
			const g = await geo(h);
			expect(g.time.width).toBeLessThanOrEqual(g.li.width / 2 + 1);
			expect(g.what.width).toBeGreaterThan(20);
		});

		test('--tr-timeline-time-width sets the default for a subtree', async ({ h }) => {
			await h.mount('Timeline', { count: 2 });
			await h.stage.evaluate((e: HTMLElement) => e.style.setProperty('--tr-timeline-time-width', '60px'));
			expect((await geo(h)).time.width).toBe(60);
			await h.stage.evaluate((e: HTMLElement) => e.style.removeProperty('--tr-timeline-time-width'));
		});

		test('phone width stacks the time under the title and the connector stays at the marker', async ({ h }) => {
			try {
				await h.mount('Timeline', { count: 3, descriptions: true, timeWidth: 'auto' }, { width: 340 });
				await h.page.setViewportSize({ width: 390, height: 800 });
				await expect.poll(async () => (await geo(h)).lineCol).toBe('1');
				const g = await geo(h);
				expect(g.mk.x).toBe(g.li.x);
				expect(g.time.y).toBeGreaterThanOrEqual(g.what.y + g.what.height - 1);
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});
	});
