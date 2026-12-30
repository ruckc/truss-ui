import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { sample, title as caseTitle, wanted } from './helpers';

// #441: FloatingPanel surface="bare": no background, blur or border, only the elevation shadow, following the radius.

if (wanted('FloatingPanel') || wanted('FloatingPanelPill') || wanted('FloatingPanelBare'))
	test.describe('FloatingPanel surface="bare" (#441)', () => {
		const base = { anchor: 'top-right', title: false, toggle: 'never', open: true, count: 1 };
		const mount = (h: Harness, c: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => h.mount('FloatingPanel', { ...base, ...c }, { width: 700, props });
		const bare = { surface: 'bare' };
		const fp = (h: Harness, i = 0) => h.stage.getByTestId(`fp-${i}`);
		const box = async (l: ReturnType<Harness['stage']['locator']>) => (await l.boundingBox())!;
		const surface = (h: Harness, i = 0) => fp(h, i).locator('.surface');
		const px = (v: string) => parseFloat(v);
		const paint = (h: Harness, i = 0) =>
			surface(h, i).evaluate((e) => {
				const c = getComputedStyle(e);
				return {
					bg: c.backgroundColor, img: c.backgroundImage, filter: c.backdropFilter, shadow: c.boxShadow, overflow: c.overflow, radius: c.borderTopLeftRadius,
					border: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth], borderStyle: c.borderTopStyle,
					outline: { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor }
				};
			});

		const expectBare = (p: Awaited<ReturnType<typeof paint>>, height: number) => {
			expect(p.bg).toBe('rgba(0, 0, 0, 0)');
			expect(p.img).toBe('none');
			expect(p.filter).toBe('none');
			expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
			expect(p.borderStyle).toBe('none');
			expect(p.shadow).not.toBe('none');
			expect(p.shadow).toMatch(/rgba?\(/);
			expect(px(p.radius)).toBeGreaterThanOrEqual(height / 2);
			expect(p.overflow).toBe('visible');
		};

		test('default surface is unchanged: background, border, no data-surface', async ({ h }) => {
			await mount(h, { shape: 'pill' });
			expect(await fp(h).getAttribute('data-surface')).toBeNull();
			const p = await paint(h);
			expect(p.bg).not.toBe('rgba(0, 0, 0, 0)');
			expect(p.border).toEqual(['1px', '1px', '1px', '1px']);
			expect(p.outline.style).toBe('none');
			expect((await box(surface(h))).width).toBe(42);
		});

		test('pill: transparent, no border or blur, a shadow, fully rounded', async ({ h }) => {
			await mount(h, { shape: 'pill' }, bare);
			expect(await fp(h).getAttribute('data-surface')).toBe('bare');
			const s = await box(surface(h));
			expectBare(await paint(h), s.height);
			// sm padding around the 32px button, and no 1px border: 40 x 40
			expect([s.width, s.height]).toEqual([40, 40]);
			expect((await paint(h)).outline.style).toBe('none');
			expect(await h.audit()).toEqual([]);
		});

		for (const avatar of [undefined, 'plain'] as const)
			test(`pill with padding="none" hugs a 32px round ${avatar ? 'Avatar' : 'button'} exactly: 32 x 32, a circular shadow`, async ({ h }) => {
				await mount(h, { shape: 'pill', padding: 'none' }, { ...bare, avatar });
				const child = avatar ? fp(h).locator('.tr-avatar') : fp(h).getByTestId('fp-btn-0');
				const [c, s] = [await box(child), await box(surface(h))];
				expect([c.width, c.height]).toEqual([32, 32]);
				expect([s.x, s.y, s.width, s.height]).toEqual([c.x, c.y, 32, 32]);
				const p = await paint(h);
				expectBare(p, 32);
				expect(px(p.radius)).toBeGreaterThanOrEqual(16);
				// the panel's own box is the surface: the stack measures exactly this
				expect(await fp(h).evaluate((e: HTMLElement) => [e.offsetWidth, e.offsetHeight])).toEqual([32, 32]);
				const canvas = await box(h.stage.getByTestId('canvas'));
				expect(Math.round(canvas.x + canvas.width - (s.x + s.width))).toBe(12);
				expect(Math.round(s.y - canvas.y)).toBe(12);
			});

		test('an Avatar MenuButton: the pill hugs the trigger, whose focus ring and hover show unclipped over a transparent surface', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' }, { ...bare, avatar: 'menu' });
			const trig = fp(h).getByTestId('fp-mb-0');
			const [t, s] = [await box(trig), await box(surface(h))];
			expect([s.x, s.y, s.width, s.height]).toEqual([t.x, t.y, t.width, t.height]);
			expect(await fp(h).locator('.body').evaluate((e) => getComputedStyle(e).overflow)).toBe('visible');
			// hover: the trigger paints its own background, the surface stays transparent
			await trig.hover();
			expect(await trig.evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
			expect((await paint(h)).bg).toBe('rgba(0, 0, 0, 0)');
			// focus: the trigger's ring is drawn outside its box; no ancestor up to the canvas clips it
			await h.page.mouse.move(0, 0);
			await h.stage.getByTestId('outside').focus();
			await h.page.keyboard.press('Tab');
			await expect(trig).toBeFocused();
			expect(await trig.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
			const clipped = await trig.evaluate((e) => {
				const out: string[] = [];
				for (let p = e.parentElement; p && p.dataset.testid !== 'canvas'; p = p.parentElement) if (getComputedStyle(p).overflow !== 'visible') out.push(p.className);
				return out;
			});
			expect(clipped).toEqual([]);
			expect(await h.audit()).toEqual([]);
		});

		test('a bare card: transparent, no border, a shadow on its own radius; header-free, no warning', async ({ h }) => {
			await mount(h, { anchor: 'top-left' }, bare);
			const s = await box(surface(h));
			const p = await paint(h);
			expect(p.bg).toBe('rgba(0, 0, 0, 0)');
			expect(p.filter).toBe('none');
			expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
			expect(p.shadow).not.toBe('none');
			expect(px(p.radius)).toBeGreaterThan(0);
			expect(px(p.radius)).toBeLessThan(s.height / 2); // a card keeps its card radius
			expect(Math.round(s.width)).toBe(192); // still 12rem
			await h.settle(50);
			expect(h.warnings).toEqual([]);
		});

		test('stack: a bare 32px pill above a default card; the card sits at its real bottom + 8px', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true, padding: 'none' }, { pillFirst: true, bareFirst: true });
			await h.settle(100);
			expect(await fp(h, 1).getAttribute('data-surface')).toBeNull();
			const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
			expect([a.width, a.height]).toEqual([32, 32]);
			expect(a.x + a.width).toBe(b.x + b.width);
			expect(b.y).toBe(a.y + a.height + 8);
			expect(await fp(h, 1).evaluate((e: HTMLElement) => e.style.getPropertyValue('--fp-offset'))).toBe('40px');
		});

		test('stack at bottom-right: the card sits above a bare pill by its real height', async ({ h }) => {
			await mount(h, { stack: true, count: 2, title: true, anchor: 'bottom-right', padding: 'none' }, { pillFirst: true, bareFirst: true });
			await h.settle(100);
			const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
			expect(a.height).toBe(32);
			expect(b.y + b.height + 8).toBe(a.y);
		});

		for (const anchor of ['top-right', 'top-left'] as const)
			test(`RTL (${anchor}): a bare pill stays on the anchor edge, flush with the card below it`, async ({ h }) => {
				await mount(h, { stack: true, count: 2, title: true, anchor, padding: 'none', toggle: 'always' }, { pillFirst: true, bareFirst: true, dir: 'rtl' });
				await h.settle(100);
				expect(await fp(h).evaluate((e) => getComputedStyle(e).direction)).toBe('rtl');
				const canvas = await box(h.stage.getByTestId('canvas'));
				const [a, b] = [await box(surface(h, 0)), await box(surface(h, 1))];
				const t = await box(fp(h).locator('.tog'));
				expect([a.width, a.height]).toEqual([32, 32]);
				if (anchor === 'top-right') {
					expect(a.x + a.width).toBe(b.x + b.width);
					expect(Math.round(t.x + t.width)).toBe(Math.round(a.x + a.width));
					expect(Math.round(canvas.x + canvas.width - (a.x + a.width))).toBe(12);
				} else {
					expect(a.x).toBe(b.x);
					expect(Math.round(t.x)).toBe(Math.round(a.x));
					expect(Math.round(a.x - canvas.x)).toBe(12);
				}
				// each panel holds its tuck button above its surface: the second panel starts at the first one's real bottom + 8px
				const [p0, p1] = [await box(fp(h, 0)), await box(fp(h, 1))];
				expect(p0.height).toBe(36 + 4 + 32);
				expect(p1.y).toBe(p0.y + p0.height + 8);
			});

		test('the tuck button still tucks a bare pill and keeps its own surface', async ({ h }) => {
			await mount(h, { shape: 'pill', toggle: 'always', padding: 'none' }, bare);
			const tog = fp(h).locator('.tog');
			const tc = await tog.evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, border: c.borderTopWidth }; });
			expect(tc.bg).not.toBe('rgba(0, 0, 0, 0)');
			expect(tc.border).toBe('1px');
			await tog.click();
			await expect(surface(h)).toBeHidden();
			await expect(tog).toHaveAttribute('aria-expanded', 'false');
			await tog.click();
			await expect(surface(h)).toBeVisible();
			expect((await box(surface(h))).width).toBe(32);
		});

		test('forced colors: a bare surface gets a 1px system-coloured outline (no layout change); the default surface keeps its border', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' }, bare);
			try {
				await h.page.emulateMedia({ forcedColors: 'active' });
				expect(await h.page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
				const p = await paint(h);
				expect(p.outline.style).toBe('solid');
				expect(p.outline.width).toBe('1px');
				expect(p.outline.color).not.toBe('rgba(0, 0, 0, 0)'); // forced to a system colour
				expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
				expect((await box(surface(h))).width).toBe(32);
				expect(await h.axe()).toEqual([]);
				await mount(h, { shape: 'pill' });
				const d = await paint(h);
				expect(d.outline.style).toBe('none');
				expect(d.border).toEqual(['1px', '1px', '1px', '1px']);
			} finally {
				await h.page.emulateMedia({ forcedColors: 'none' });
			}
			await mount(h, { shape: 'pill', padding: 'none' }, bare);
			expect((await paint(h)).outline.style).toBe('none');
		});

		test('dev warning: a bare card with a title or actions warns; a bare pill with a title and a labelled bare card do not', async ({ h }) => {
			await mount(h, { title: true }, bare);
			await expect.poll(() => h.warnings.join('\n')).toContain('surface="bare"> has no background');
			h.warnings.length = 0;
			await mount(h, { title: false, withActions: true }, bare);
			await expect.poll(() => h.warnings.join('\n')).toContain('surface="bare"> has no background');
			h.warnings.length = 0;
			await mount(h, { shape: 'pill', title: true }, bare);
			await h.settle(100);
			expect(h.warnings).toEqual([]);
			await mount(h, { title: false }, bare);
			await h.settle(100);
			expect(h.warnings).toEqual([]);
		});

		for (const scheme of ['light', 'dark'] as const)
			test(`axe: a bare Avatar MenuButton pill stacked above a card, and a bare card, ${scheme}`, async ({ h }) => {
				await h.theme(scheme);
				await mount(h, { stack: true, count: 2, title: true, padding: 'none', toggle: 'always' }, { pillFirst: true, bareFirst: true, avatar: 'menu' });
				expect(await h.axe()).toEqual([]);
				await mount(h, { shape: 'pill', padding: 'none' }, { ...bare, avatar: 'plain' });
				expect(await h.axe()).toEqual([]);
				await mount(h, { anchor: 'top-left', toggle: 'always' }, bare);
				expect(await h.axe()).toEqual([]);
			});
	});

if (wanted('FloatingPanelBare'))
	test.describe('FloatingPanelBare matrix (#441)', () => {
		for (const [i, c] of sample('FloatingPanelBare').entries()) {
			test(caseTitle(i, c), async ({ h }) => {
				await h.mount('FloatingPanelBare', c, { width: 700 });
				await h.settle(60);
				const canvas = (await h.stage.getByTestId('canvas').boundingBox())!;
				const p = (await h.stage.getByTestId('fp-0').boundingBox())!;
				if ((c.anchor as string).startsWith('top')) expect(Math.round(p.y - canvas.y)).toBe(12);
				else expect(Math.round(canvas.y + canvas.height - (p.y + p.height))).toBe(12);
				if ((c.anchor as string).endsWith('left')) expect(Math.round(p.x - canvas.x)).toBe(12);
				else expect(Math.round(canvas.x + canvas.width - (p.x + p.width))).toBe(12);
				await expect(h.stage.locator('.fp[data-surface="bare"]')).toHaveCount(c.count as number);
				await expect(h.stage.locator('header')).toHaveCount(0);
				if (c.open) {
					const s = h.stage.getByTestId('fp-0').locator('.surface');
					const cs = await s.evaluate((e) => { const k = getComputedStyle(e); return { bg: k.backgroundColor, b: k.borderTopWidth, sh: k.boxShadow, r: parseFloat(k.borderTopLeftRadius) }; });
					expect(cs.bg).toBe('rgba(0, 0, 0, 0)');
					expect(cs.b).toBe('0px');
					expect(cs.sh).not.toBe('none');
					if (c.shape === 'pill') expect(cs.r).toBeGreaterThanOrEqual((await s.boundingBox())!.height / 2);
					if (c.shape === 'pill' && c.padding === 'none' && c.avatar !== 'menu') expect((await s.boundingBox())!.width).toBe(32);
				}
				expect(await h.audit()).toEqual([]);
			});
		}
	});
