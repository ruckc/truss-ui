import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';
import { colours, contrast } from './color-util';

const SPACE = { 1: 4, 4: 16, 8: 40 } as Record<number, number>;
const overflows = (loc: any): Promise<boolean> => loc.evaluate((n: HTMLElement) => n.scrollWidth > n.clientWidth + 1);

if (wanted('Scroller'))
	test.describe('Scroller', () => {
		for (const [i, c] of sample('Scroller').entries()) {
			test(title(i, c), async ({ h }) => {
				await h.mount('Scroller', c);
				const region = h.stage.getByRole('region', { name: 'Screenshots' });
				await expect(region).toHaveCount(1);
				await expect(region).toHaveAttribute('data-snap', c.snap as string);
				// focusable exactly when it overflows
				const over = await overflows(region);
				if (over) await expect(region).toHaveAttribute('tabindex', '0');
				else await expect(region).not.toHaveAttribute('tabindex', /.*/);
				const items = region.locator('[data-shot]');
				await expect(items).toHaveCount(c.count as number);
				const track = region.locator('.track');
				await expect(track).toHaveCSS('column-gap', `${SPACE[c.gap as number]}px`);
				if (c.itemWidth !== 'none') for (const w of await items.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))) expect(w).toBeCloseTo(160, 0);
				const align = { start: 'start', center: 'center', none: 'none' }[c.snap as string]!;
				await expect(items.first()).toHaveCSS('scroll-snap-align', align === 'none' ? 'none' : align);
				await expect(region).toHaveCSS('scroll-snap-type', c.snap === 'none' ? 'none' : 'x mandatory');
				// controls exist only while overflowing, edge fade only when asked for and there is more beyond the edge
				await expect(h.stage.getByRole('button')).toHaveCount(c.controls && over ? 2 : 0);
				await expect(region).toHaveAttribute('data-fade-start', 'false');
				await expect(region).toHaveAttribute('data-fade-end', String(!!(c.fade && over)));
				expect(await h.audit()).toEqual([]);
			});
		}

		test('images inside fill their item with rounded corners from the radius token', async ({ h }) => {
			for (const wrapped of [false, true]) {
				await h.mount('Scroller', { itemWidth: '160px', gap: 4, snap: 'start', wrapped, count: 3 });
				const img = h.stage.locator('img').first();
				await expect(img).toHaveCSS('border-top-left-radius', '8px');
				expect(Math.round((await img.boundingBox())!.width)).toBe(160);
			}
		});

		test('keyboard: the overflowing region takes focus and scrolls with the arrow keys', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 5, snap: 'none' });
			const region = h.stage.getByRole('region', { name: 'Screenshots' });
			await region.focus();
			await expect(region).toBeFocused();
			await region.press('ArrowRight');
			await expect.poll(() => region.evaluate((n) => n.scrollLeft)).toBeGreaterThan(0);
		});

		test('a strip that fits is not focusable and shows no buttons; resizing makes it focusable', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 2, controls: true, snap: 'start' });
			const region = h.stage.getByRole('region', { name: 'Screenshots' });
			await expect(region).not.toHaveAttribute('tabindex', /.*/);
			await expect(h.stage.getByRole('button')).toHaveCount(0);
			await h.stage.evaluate((n) => { n.style.width = '260px'; });
			await expect(region).toHaveAttribute('tabindex', '0');
			await expect(h.stage.getByRole('button')).toHaveCount(2);
			await h.stage.evaluate((n) => { n.style.width = '900px'; });
			await expect(region).not.toHaveAttribute('tabindex', /.*/);
		});

		test('previous and next buttons page the strip and disable at the ends', async ({ h }) => {
			// 12 items: one page (80% of the view) must stop short of the end, or the "fades at both ends" check below only
			// holds while the smooth scroll is still on its way there (with 5 items the strip overflows by 164px, a page is ~550px)
			await h.mount('Scroller', { itemWidth: '160px', count: 12, controls: true, snap: 'none' }, { props: { prevLabel: 'Back', nextLabel: 'Forward' } });
			const region = h.stage.getByRole('region', { name: 'Screenshots' });
			const prev = h.stage.getByRole('button', { name: 'Back' });
			const next = h.stage.getByRole('button', { name: 'Forward' });
			await expect(prev).toBeDisabled();
			await expect(next).toBeEnabled();
			await next.click();
			await expect.poll(() => region.evaluate((n) => n.scrollLeft)).toBeGreaterThan(100);
			await expect(prev).toBeEnabled();
			await expect(region).toHaveAttribute('data-fade-start', 'true');
			await expect(region).toHaveAttribute('data-fade-end', 'true');
			expect(await region.evaluate((n) => getComputedStyle(n).maskImage)).toContain('linear-gradient');
			// a smooth scroll still running can reach the end (disabling Next) between the check and the click
			for (let k = 0; k < 8 && (await next.isEnabled()); k++) {
				await next.click({ timeout: 1000 }).catch(() => {});
				await h.page.waitForTimeout(450);
			}
			await expect(next).toBeDisabled();
			await expect(region).toHaveAttribute('data-fade-end', 'false');
			await prev.click();
			await expect.poll(() => region.evaluate((n) => n.scrollLeft + n.clientWidth < n.scrollWidth - 2)).toBe(true);
		});

		test('fade can be turned off, and only one side fades at the start', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 5, fade: true });
			const region = h.stage.getByRole('region', { name: 'Screenshots' });
			// overflow is measured by a ResizeObserver, so the fade can appear a frame later
			await expect.poll(() => region.evaluate((n) => getComputedStyle(n).maskImage)).toContain('linear-gradient');
			await h.mount('Scroller', { itemWidth: '160px', count: 5, fade: false });
			expect(await h.stage.getByRole('region').evaluate((n) => getComputedStyle(n).maskImage)).toBe('none');
		});

		test('both edges fade in the middle of the strip', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 8, snap: 'none' });
			const region = h.stage.getByRole('region');
			await region.evaluate((n) => { n.scrollLeft = 200; });
			await expect(region).toHaveAttribute('data-fade-start', 'true');
			expect(await region.evaluate((n) => getComputedStyle(n).maskImage)).toContain('calc');
		});

		test('reduced motion makes scrolling instant, otherwise it is smooth', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 8, controls: true, snap: 'none' });
			const region = h.stage.getByRole('region');
			await expect(region).toHaveCSS('scroll-behavior', 'smooth');
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			try {
				await expect(region).toHaveCSS('scroll-behavior', 'auto');
				await h.stage.getByRole('button', { name: 'Next' }).click();
				// instant: the whole page is scrolled by the time the next frame is
				await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
				const expected = await region.evaluate((n) => Math.round(n.clientWidth * 0.8));
				expect(await region.evaluate((n) => Math.round(n.scrollLeft))).toBe(expected);
			} finally {
				await h.page.emulateMedia({ reducedMotion: null });
			}
		});

		test('375px phone: the strip scrolls inside its box and the page does not overflow', async ({ h }) => {
			await h.page.setViewportSize({ width: 375, height: 700 });
			await h.mount('Scroller', { narrow: true, itemWidth: '260px', gap: 4, count: 4, snap: 'start', controls: true }, { width: 375 });
			const region = h.stage.getByRole('region');
			expect((await region.boundingBox())!.width).toBeLessThanOrEqual(375);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
			await expect(region).toHaveAttribute('tabindex', '0');
			await h.stage.getByRole('button', { name: 'Next' }).click();
			await expect.poll(() => region.evaluate((n) => n.scrollLeft)).toBeGreaterThan(0);
			// snapped to an item edge once scrolling settles
			await expect.poll(async () => region.evaluate((n) => { const first = n.querySelectorAll('[data-shot]')[1] as HTMLElement; return Math.abs(first.getBoundingClientRect().left - n.getBoundingClientRect().left) < 2 || n.scrollLeft % (260 + 16) < 2; })).toBe(true);
		});

		test('the control buttons are readable in light and dark', async ({ h }) => {
			for (const theme of ['light', 'dark'] as const) {
				await h.mount('Scroller', { theme, itemWidth: '160px', count: 5, controls: true });
				const next = h.stage.getByRole('button', { name: 'Next' });
				const { fg, bg } = await colours(next);
				expect(contrast(fg, bg), `${theme} theme`).toBeGreaterThanOrEqual(3);
			}
		});

		test('with no children it is an empty, unfocusable region, and null class is tolerated', async ({ h }) => {
			await h.mount('Scroller', { empty: true }, { props: { class: null } });
			const region = h.stage.getByRole('region', { name: 'Screenshots' });
			await expect(region).toHaveCount(1);
			await expect(region).not.toHaveAttribute('tabindex', /.*/);
			await expect(region.locator('.track > *')).toHaveCount(0);
		});

		test('forwards class and rest props to the wrapper', async ({ h }) => {
			await h.mount('Scroller', { itemWidth: '160px', count: 2 }, { props: { class: 'extra', 'data-x': 'y' } });
			const wrap = h.stage.getByTestId('lp');
			await expect(wrap).toHaveClass(/extra/);
			await expect(wrap).toHaveAttribute('data-x', 'y');
		});
	});
