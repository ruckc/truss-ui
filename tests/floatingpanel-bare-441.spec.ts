import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { sample, title as caseTitle, wanted } from './helpers';

// #441: FloatingPanel surface="bare": no background, blur, border or box-shadow; a drop-shadow filter (--tr-fp-bare-shadow) that follows what the content paints.

/** The layers of a computed `filter`: each drop-shadow's blur in px (Chromium serialises them as `drop-shadow(<colour> <x> <y> <blur>)`). */
const dropShadows = (filter: string) => [...filter.matchAll(/drop-shadow\((.*?\)?)\s*(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px\)/g)].map((m) => ({ x: +m[2], y: +m[3], blur: +m[4] }));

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
					bg: c.backgroundColor, img: c.backgroundImage, backdrop: c.backdropFilter, filter: c.filter, shadow: c.boxShadow, overflow: c.overflow, radius: c.borderTopLeftRadius,
					border: [c.borderTopWidth, c.borderRightWidth, c.borderBottomWidth, c.borderLeftWidth], borderStyle: c.borderTopStyle,
					outline: { style: c.outlineStyle, width: c.outlineWidth, color: c.outlineColor }
				};
			});

		const expectBare = (p: Awaited<ReturnType<typeof paint>>, height: number) => {
			expect(p.bg).toBe('rgba(0, 0, 0, 0)');
			expect(p.img).toBe('none');
			expect(p.backdrop).toBe('none');
			expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
			expect(p.borderStyle).toBe('none');
			// no box-shadow at all (a theme's elevation would bring its rings and inset highlights); the shadow is the filter
			expect(p.shadow).toBe('none');
			// only soft drop shadows: no zero-blur layer that would draw a ring, nothing else in the filter
			const layers = dropShadows(p.filter);
			expect(layers.length).toBeGreaterThan(0);
			expect(p.filter.match(/[a-z-]+\(/g)!.filter((f) => !['drop-shadow(', 'rgb(', 'rgba(', 'oklch(', 'color(', 'color-mix('].includes(f))).toEqual([]);
			for (const l of layers) expect(l.blur).toBeGreaterThan(0);
			expect(px(p.radius)).toBeGreaterThanOrEqual(height / 2);
			expect(p.overflow).toBe('visible');
		};

		/**
		 * Read rendered pixels (screenshot decoded in the page): how much darker than the bare canvas each point just outside the child is.
		 * `at` gives points 1.5px outside each edge midpoint of `child`, and a reference point on the open canvas.
		 */
		const shade = async (h: Harness, child: ReturnType<Harness['stage']['locator']>) => {
			const c = await box(child);
			const canvas = await box(h.stage.getByTestId('canvas'));
			const [cx, cy] = [c.x + c.width / 2, c.y + c.height / 2];
			const pts = { top: [cx, c.y - 1.5], bottom: [cx, c.y + c.height + 1.5], left: [c.x - 1.5, cy], right: [c.x + c.width + 1.5, cy], ref: [canvas.x + 200, canvas.y + 300] };
			const clip = { x: Math.floor(canvas.x), y: Math.floor(canvas.y), width: Math.floor(canvas.width), height: Math.floor(canvas.height) };
			const png = (await h.page.screenshot({ clip, animations: 'disabled' })).toString('base64');
			const rel = Object.fromEntries(Object.entries(pts).map(([k, [x, y]]) => [k, [Math.floor(x - clip.x), Math.floor(y - clip.y)]]));
			const sums = await h.page.evaluate(async ({ data, p, w }) => {
				const img = new Image();
				img.src = 'data:image/png;base64,' + data;
				await img.decode();
				const cv = document.createElement('canvas');
				[cv.width, cv.height] = [img.width, img.height];
				const g = cv.getContext('2d')!;
				g.drawImage(img, 0, 0);
				const scale = img.width / w;
				return Object.fromEntries(Object.entries(p).map(([k, [x, y]]) => { const d = g.getImageData(Math.floor(x * scale), Math.floor(y * scale), 1, 1).data; return [k, d[0] + d[1] + d[2]]; }));
			}, { data: png, p: rel, w: clip.width });
			return Object.fromEntries(['top', 'bottom', 'left', 'right'].map((k) => [k, sums.ref - sums[k]])) as Record<'top' | 'bottom' | 'left' | 'right', number>;
		};

		test('default surface is unchanged: background, border, elevation box-shadow, no filter, no data-surface', async ({ h }) => {
			await mount(h, { shape: 'pill' });
			expect(await fp(h).getAttribute('data-surface')).toBeNull();
			const p = await paint(h);
			expect(p.bg).not.toBe('rgba(0, 0, 0, 0)');
			expect(p.border).toEqual(['1px', '1px', '1px', '1px']);
			expect(p.shadow).not.toBe('none');
			expect(p.filter).toBe('none');
			expect(p.outline.style).toBe('none');
			expect((await box(surface(h))).width).toBe(42);
		});

		for (const theme of [null, 'architectural', 'expressive', 'tactile'] as const)
			for (const scheme of ['light', 'dark'] as const)
				test(`pill in ${theme ?? 'classic'} ${scheme}: transparent, no border, blur or box-shadow, a ring-free drop shadow, fully rounded`, async ({ h }) => {
					await h.trussTheme(theme);
					await h.theme(scheme);
					await mount(h, { shape: 'pill' }, bare);
					expect(await fp(h).getAttribute('data-surface')).toBe('bare');
					const s = await box(surface(h));
					expectBare(await paint(h), s.height);
					// sm padding around the 32px button, and no 1px border: 40 x 40
					expect([s.width, s.height]).toEqual([40, 40]);
					expect((await paint(h)).outline.style).toBe('none');
					await mount(h, { shape: 'pill', padding: 'none' }, { ...bare, avatar: 'menu' });
					expectBare(await paint(h), 36);
					if (scheme === 'light') {
						// the shadow starts at the avatar's own edge (a circle, or architectural's rounded square), not 2px out at the trigger's box
						const d = await shade(h, fp(h).locator('.tr-avatar'));
						for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(d[side], side).toBeGreaterThanOrEqual(4);
					}
					expect(await h.axe()).toEqual([]);
				});

		for (const avatar of [undefined, 'plain'] as const)
			test(`pill with padding="none" is the size of a 32px round ${avatar ? 'Avatar' : 'button'}: 32 x 32, its shadow from the child's edge`, async ({ h }) => {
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
				const d = await shade(h, child);
				for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(d[side], side).toBeGreaterThanOrEqual(4);
			});

		test('an Avatar MenuButton: no gap between the avatar and its shadow; focus ring and hover unclipped; the menu opens in the top layer under the trigger', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' }, { ...bare, avatar: 'menu' });
			const trig = fp(h).getByTestId('fp-mb-0');
			const av = trig.locator('.tr-avatar');
			const [t, s, a] = [await box(trig), await box(surface(h)), await box(av)];
			expect([s.x, s.y, s.width, s.height]).toEqual([t.x, t.y, t.width, t.height]);
			// the trigger's 2px transparent padding is the ring that a box-shadow left showing the map: 1.5px outside the avatar is already in its shadow
			expect([a.width, a.height]).toEqual([32, 32]);
			expect(a.x - t.x).toBe(2);
			const d = await shade(h, av);
			for (const side of ['top', 'bottom', 'left', 'right'] as const) expect(d[side], side).toBeGreaterThanOrEqual(4);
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
			// the filter makes the surface a containing block; the menu is in the top layer, so it is placed against the viewport as usual
			await h.page.keyboard.press('Enter');
			const menu = h.page.getByRole('menu');
			await expect(menu).toBeVisible();
			const pop = menu.locator('xpath=ancestor-or-self::*[@popover][1]');
			expect(await pop.evaluate((e) => e.matches(':popover-open'))).toBe(true);
			const m = await box(menu);
			expect(m.y).toBeGreaterThanOrEqual(t.y + t.height);
			expect(m.y - (t.y + t.height)).toBeLessThan(16);
			expect(Math.abs(m.x + m.width - (t.x + t.width))).toBeLessThan(16); // align="end"
			expect(m.width).toBeGreaterThan(t.width);
			await h.page.keyboard.press('Escape');
			await expect(menu).toBeHidden();
			await expect(trig).toBeFocused();
		});

		test('prefers-reduced-transparency does not bring the background back', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' }, bare);
			const cdp = await h.page.context().newCDPSession(h.page);
			try {
				await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-transparency', value: 'reduce' }] });
				expect(await h.page.evaluate(() => matchMedia('(prefers-reduced-transparency: reduce)').matches)).toBe(true);
				expectBare(await paint(h), 32);
				await mount(h, { shape: 'pill' });
				expect((await paint(h)).bg).not.toBe('rgba(0, 0, 0, 0)'); // the rule is live: the default surface turns opaque
			} finally {
				await cdp.send('Emulation.setEmulatedMedia', { features: [] });
				await cdp.detach();
			}
		});

		test('a bare card: transparent, no border, the drop shadow; header-free, no warning', async ({ h }) => {
			await mount(h, { anchor: 'top-left' }, bare);
			const s = await box(surface(h));
			const p = await paint(h);
			expect(p.bg).toBe('rgba(0, 0, 0, 0)');
			expect(p.backdrop).toBe('none');
			expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
			expect(p.shadow).toBe('none');
			expect(dropShadows(p.filter).length).toBeGreaterThan(0);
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

		test('forced colors: a bare surface drops its filter and gets a 1px system-coloured outline (no layout change); the default surface keeps its border', async ({ h }) => {
			await mount(h, { shape: 'pill', padding: 'none' }, bare);
			try {
				await h.page.emulateMedia({ forcedColors: 'active' });
				expect(await h.page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
				const p = await paint(h);
				expect(p.outline.style).toBe('solid');
				expect(p.outline.width).toBe('1px');
				expect(p.outline.color).not.toBe('rgba(0, 0, 0, 0)'); // forced to a system colour
				expect(p.border).toEqual(['0px', '0px', '0px', '0px']);
				expect(p.filter).toBe('none'); // no shadow is drawn here, so none is asked for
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
			expect(dropShadows((await paint(h)).filter).length).toBeGreaterThan(0);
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
					const cs = await s.evaluate((e) => { const k = getComputedStyle(e); return { bg: k.backgroundColor, b: k.borderTopWidth, sh: k.boxShadow, f: k.filter, r: parseFloat(k.borderTopLeftRadius) }; });
					expect(cs.bg).toBe('rgba(0, 0, 0, 0)');
					expect(cs.b).toBe('0px');
					expect(cs.sh).toBe('none');
					expect(dropShadows(cs.f).length).toBeGreaterThan(0);
					for (const l of dropShadows(cs.f)) expect(l.blur).toBeGreaterThan(0);
					if (c.kind !== 'card') expect(cs.r).toBeGreaterThanOrEqual((await s.boundingBox())!.height / 2);
					if ((c.kind === 'pill' || c.kind === 'pill-avatar') && c.padding === 'none') expect((await s.boundingBox())!.width).toBe(32);
				}
				expect(await h.audit()).toEqual([]);
			});
		}
	});
