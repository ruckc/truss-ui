import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

/** The stage's content width (its padding is not available to the component). */
const inner = (h: any): Promise<number> => h.stage.evaluate((n: HTMLElement) => { const s = getComputedStyle(n); return n.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
const px = (s: string) => parseFloat(s);
/** The pixel value a spacing token resolves to. */
const space = (n: number) => ({ 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 7: 32, 8: 40, 9: 48, 10: 64, 11: 80, 12: 96 })[n]!;

// ───────────────────────────── Container
if (wanted('Container'))
	test.describe('Container', () => {
		for (const [i, c] of sample('Container').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Container', c, { width: 1400 });
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				await expect(el).toHaveClass(/tr-container/);
				const w = (await el.boundingBox())!.width;
				const cap = { sm: 640, md: 896, lg: 1152, full: 1400 }[c.size as string]!;
				expect(Math.round(w)).toBe(Math.round(Math.min(cap, await inner(h))));
				expect(await h.audit()).toEqual([]);
			});
		}
		test('gutters hold at 320px and the box never overflows', async ({ h }) => {
			await h.mount('Container', { size: 'lg' }, { width: 320 });
			const el = h.stage.getByTestId('lp');
			const pad = await el.evaluate((n) => getComputedStyle(n).paddingLeft);
			expect(px(pad)).toBeGreaterThanOrEqual(16);
			expect(Math.round((await el.boundingBox())!.width)).toBe(Math.round(await inner(h)));
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('forwards class and rest props', async ({ h }) => {
			await h.mount('Container', { as: 'section', rest: { class: 'extra', 'aria-label': 'Page' } });
			const el = h.stage.getByTestId('lp');
			await expect(el).toHaveClass(/extra/);
			await expect(el).toHaveClass(/tr-container/);
			await expect(el).toHaveAttribute('aria-label', 'Page');
		});
	});

// ───────────────────────────── Stack
if (wanted('Stack'))
	test.describe('Stack', () => {
		for (const [i, c] of sample('Stack').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Stack', c);
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, dir: s.flexDirection, gap: s.rowGap }; });
				expect(cs.d).toBe('flex');
				expect(cs.dir).toBe('column');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				// children are stacked vertically, separated by exactly the gap
				const [a, b] = await Promise.all([0, 1].map((k) => h.stage.locator('[data-box]').nth(k).boundingBox()));
				expect(Math.round(b!.y - (a!.y + a!.height))).toBe(space(c.gap as number));
				const box = (await el.boundingBox())!;
				if (c.align === 'stretch') expect(Math.round(a!.width)).toBe(Math.round(box.width));
				else expect(a!.width).toBeLessThan(box.width);
				if (c.align === 'start') expect(Math.round(a!.x)).toBe(Math.round(box.x));
				if (c.align === 'end') expect(Math.round(a!.x + a!.width)).toBe(Math.round(box.x + box.width));
				expect(await h.audit()).toEqual([]);
			});
		}
	});

// ───────────────────────────── Cluster
if (wanted('Cluster'))
	test.describe('Cluster', () => {
		for (const [i, c] of sample('Cluster').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Cluster', c, { width: 600 });
				const el = h.stage.getByTestId('lp');
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, wrap: s.flexWrap, gap: s.columnGap, jc: s.justifyContent }; });
				expect(cs.d).toBe('flex');
				expect(cs.wrap).toBe('wrap');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				const [a, b] = await Promise.all([0, 1].map((k) => h.stage.locator('[data-box]').nth(k).boundingBox()));
				expect(Math.round(a!.y)).toBe(Math.round(b!.y)); // same row
				const box = (await el.boundingBox())!;
				if (c.justify === 'between') {
					const last = (await h.stage.locator('[data-box]').nth(2).boundingBox())!;
					expect(Math.round(last.x + last.width)).toBe(Math.round(box.x + box.width));
				} else {
					expect(Math.round(b!.x - (a!.x + a!.width))).toBe(space(c.gap as number));
				}
				if (c.justify === 'start') expect(Math.round(a!.x)).toBe(Math.round(box.x));
				expect(await h.audit()).toEqual([]);
			});
		}
		test('wraps instead of overflowing', async ({ h }) => {
			await h.mount('Cluster', { gap: 4 }, { width: 200 });
			const ys = await h.stage.locator('[data-box]').evaluateAll((n) => new Set(n.map((e) => Math.round(e.getBoundingClientRect().top))).size);
			expect(ys).toBeGreaterThan(1);
		});
	});

// ───────────────────────────── Grid
if (wanted('Grid'))
	test.describe('Grid', () => {
		const cols = (h: any) => h.stage.getByTestId('lp').evaluate((n: HTMLElement) => getComputedStyle(n).gridTemplateColumns.split(' ').length);
		for (const [i, c] of sample('Grid').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Grid', c, { width: 900 });
				const el = h.stage.getByTestId('lp');
				await expect(el).toHaveJSProperty('tagName', (c.as as string).toUpperCase());
				const cs = await el.evaluate((n) => { const s = getComputedStyle(n); return { d: s.display, gap: s.columnGap }; });
				expect(cs.d).toBe('grid');
				expect(px(cs.gap)).toBe(space(c.gap as number));
				// every column is at least `min` wide, and as many as fit are used
				const minPx = parseFloat(c.min as string) * 16;
				const n = await cols(h);
				expect(n).toBe(Math.floor(((await inner(h)) + space(c.gap as number)) / (minPx + space(c.gap as number))));
				const w = (await h.stage.locator('[data-box]').first().boundingBox())!.width;
				expect(w).toBeGreaterThanOrEqual(minPx - 0.5);
				expect(await h.audit()).toEqual([]);
			});
		}
		test('reflows without media queries and never overflows at 320px', async ({ h }) => {
			await h.mount('Grid', { min: '16rem', gap: 4 }, { width: 1200 });
			const wide = await cols(h);
			await h.mount('Grid', { min: '16rem', gap: 4 }, { width: 320 });
			expect(wide).toBeGreaterThan(2);
			expect(await cols(h)).toBe(1);
			const el = h.stage.getByTestId('lp');
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('a min wider than the container still fits (single column)', async ({ h }) => {
			await h.mount('Grid', { min: '40rem' }, { width: 320 });
			const el = h.stage.getByTestId('lp');
			expect(await el.evaluate((n) => n.scrollWidth <= n.clientWidth)).toBe(true);
		});
		test('forwards class, style and rest props', async ({ h }) => {
			await h.mount('Grid', { rest: { class: 'extra', style: 'outline: 1px solid red', 'data-x': '1' } });
			const el = h.stage.getByTestId('lp');
			await expect(el).toHaveClass(/extra/);
			await expect(el).toHaveAttribute('data-x', '1');
			expect(await el.evaluate((n) => getComputedStyle(n).display)).toBe('grid');
			expect(await el.evaluate((n) => (n as HTMLElement).style.outline)).toContain('red');
		});
	});

