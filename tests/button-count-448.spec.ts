import { test, expect, withFreshPage, originOf, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';
import { measureBell, iconPlacement, inline, coverShare, endOver, meets, endLimit, maxEnd } from './button-count-geometry';
import type { M } from './button-count-geometry';

// #448: an icon-only md or lg count badge may stick out 10px past the inline end (6px at sm or with a label, so it stays off a Toolbar
// neighbour's icon, and 6px over the top for all), never past the inline start, so at the
// default size a "12" sits on the corner of a 16px icon on a fine pointer, as it already did on a coarse one; `countMax` caps the
// number (`9+`) and `countDisplay="dot"` draws a dot with the count kept in the accessible name. The #440 rules still hold: placed
// from the centre, inside a 48px bar, mirrored in RTL.
const sizes = ['sm', 'md', 'lg'] as const;
const counts = [3, 12, 88, 250] as const;
const maxes = [9, 99] as const;
const dirs = ['ltr', 'rtl'] as const;
const fine = { viewport: { width: 390, height: 800 } };
// hasTouch alone emulates a coarse primary pointer and keeps the 390px layout viewport
const coarse = { ...fine, hasTouch: true };
/** The icon's top inline-end 6×6 corner, as a share of the icon box: what a badge on the corner covers. */
const corner = (m: M) => 36 / (m.icon.w * m.icon.h);

/** On screen, inside the 48px bar, within the overhang limits, meeting the icon and placed by the #442 rule (with the #448 limits). */
function common(m: M, dir: 'ltr' | 'rtl', what: string) {
	expect(m.badge.y, `${what}: on screen`).toBeGreaterThanOrEqual(0);
	expect(m.badge.y + m.badge.h, `${what}: inside the bar`).toBeLessThanOrEqual(m.bar.y + m.bar.h);
	expect(m.badge.y - m.pad.y, `${what}: at most 6px over the top`).toBeGreaterThanOrEqual(-6.5);
	expect(endOver(m, dir), `${what}: at most the limit past the inline end`).toBeLessThanOrEqual(maxEnd(m) + 0.5);
	expect(inline(m, dir).start, `${what}: never before the inline start`).toBeGreaterThanOrEqual(-0.5);
	expect(meets(m.badge, m.icon), `${what}: on the icon`).toBe(true);
	expect(m.ring, `${what}: the 2px surface ring`).toMatch(/0px 0px 0px 2px/);
	iconPlacement(m, dir, what);
}

/** Every size, count, cap and direction, plus the dot, on one pointer; returns the icon coverage table. */
async function sweep(p: Harness, pointer: 'fine' | 'coarse') {
	const rows: string[] = [];
	for (const size of sizes)
		for (const dir of dirs) {
			for (const countMax of maxes)
				for (const count of counts) {
					await p.mount('BellBar', { size, count, countMax, dir });
					const m = await measureBell(p);
					const what = `${pointer} ${size} ${dir} ${count} max ${countMax}`;
					const text = count > countMax ? `${countMax}+` : String(count);
					expect(m.text, `${what}: the text`).toBe(text);
					common(m, dir, what);
					const cover = coverShare(m);
					if (dir === 'ltr') rows.push(`${pointer} ${size} ${text}: ${(cover * 100).toFixed(1)}%`);
					if (pointer === 'coarse' || size !== 'sm') {
						// a 1- or 2-character count ("3", "12", "88", "9+") sits on the corner: it covers only the 6×6 corner of the icon
						if (text.length <= 2) {
							expect(inline(m, dir).start, `${what}: on the corner`).toBeCloseTo(inline(m, dir).iconEnd - 6, 0);
							expect(cover, `${what}: covers only the corner`).toBeLessThanOrEqual(corner(m) + 0.005);
						}
						// '99+' at the default fine size is pushed in by the 10px limit: it covers about 22% of the icon (31% with the old 6px limit)
						expect(cover, `${what}: at most 22% of the icon`).toBeLessThanOrEqual(0.225);
					} else {
						// 24px sm on a fine pointer (a 22px padding box): too narrow for icon + badge, so the 6px top and end limits push a wide count in.
						// sm keeps the 6px end limit so the badge stays off a Toolbar neighbour's icon: '12' covers 38% of the icon and '99+' 44%, as before #448
						expect(cover, `${what}: at most 38% / 44% of the icon`).toBeLessThanOrEqual(text.length <= 2 ? 0.385 : 0.445);
					}
				}
			// the dot: centred on the icon's corner (4px each way), whatever the count
			for (const count of [3, 250]) {
				await p.mount('BellBar', { size, count, dir, countDisplay: 'dot' });
				const m = await measureBell(p);
				const what = `${pointer} ${size} ${dir} dot ${count}`;
				expect(m.dot, `${what}: the dot`).toBe(true);
				common(m, dir, what);
				expect(inline(m, dir).start, `${what}: centred on the corner`).toBeCloseTo(inline(m, dir).iconEnd - 4, 0);
				expect(coverShare(m), `${what}: covers a 4×4 corner`).toBeCloseTo(16 / (m.icon.w * m.icon.h), 2);
				if (dir === 'ltr' && count === 3) rows.push(`${pointer} ${size} dot: ${(coverShare(m) * 100).toFixed(1)}%`);
			}
		}
	return rows;
}

test.describe('Button count badge: 10px overhang, countMax and the dot (#448)', () => {
	test.describe.configure({ timeout: 300_000 });

	for (const pointer of ['fine', 'coarse'] as const)
		test(`${pointer} pointer: icon coverage at sm, md and lg for 3, 12, 88 and 250 with countMax 9 and 99, and the dot, in LTR and RTL`, async ({ h, browser }, info) => {
			await withFreshPage(browser, originOf(h), async (p) => {
				expect(await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(pointer === 'coarse');
				const rows = await sweep(p, pointer);
				info.annotations.push({ type: 'icon coverage', description: rows.join('; ') });
			}, pointer === 'coarse' ? coarse : fine);
		});

	test('the reported case: default size, fine pointer, 16px icon, "12" sits on the corner and does not cover the icon', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const dir of dirs) {
				await p.mount('BellBar', { count: 12, dir });
				const m = await measureBell(p);
				expect([m.btn.h, m.icon.w]).toEqual([32, 16]);
				const { start, iconEnd } = inline(m, dir);
				// it used to be pushed 1.2px further in by the 6px limit (23% of the icon covered)
				expect(start, `${dir}: on the corner`).toBeCloseTo(iconEnd - 6, 0);
				expect(coverShare(m), `${dir}: only the 6×6 corner`).toBeLessThanOrEqual(36 / 256 + 0.005);
				expect(endOver(m, dir), `${dir}: sticks out past the inline end, within 10px`).toBeGreaterThan(6);
				expect(endOver(m, dir)).toBeLessThanOrEqual(10.5);
				expect(m.badge.y - m.pad.y, `${dir}: the top is unchanged`).toBeCloseTo(-3, 0);
			}
		}, fine);
	});

	test('labelled buttons keep the 6px corner; the labelled dot sits 4px over and past it; fab and a collapsed label take the icon placement', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const dir of dirs)
				for (const size of sizes) {
					await p.mount('BellBar', { kind: 'label', size, count: 12, countMax: 9, dir });
					let m = await measureBell(p);
					expect(m.text).toBe('9+');
					expect(endOver(m, dir), `label ${size} ${dir}: 6px past the inline end`).toBeCloseTo(6, 0);
					expect(m.badge.y - m.pad.y, `label ${size} ${dir}: the corner`).toBeCloseTo(Math.max(-6, m.pad.h / 2 - 22), 0);
					await p.mount('BellBar', { kind: 'label', size, count: 12, countDisplay: 'dot', dir });
					m = await measureBell(p);
					expect([m.badge.w, m.badge.h, m.text]).toEqual([8, 8, '']);
					expect(endOver(m, dir), `label dot ${size} ${dir}: 4px past the inline end`).toBeCloseTo(4, 0);
					expect(m.badge.y - m.pad.y, `label dot ${size} ${dir}: 4px over the top`).toBeCloseTo(Math.max(-4, m.pad.h / 2 - 20), 0);
					for (const kind of ['fab', 'collapse', 'link'] as const)
						for (const countDisplay of ['number', 'dot'] as const) {
							await p.mount('BellBar', { kind, size, count: 250, countMax: 9, countDisplay, dir });
							common(await measureBell(p), dir, `${kind} ${size} ${dir} ${countDisplay}`);
						}
				}
		}, fine);
	});

	test('coarse 48px bar: every kind keeps the badge and the dot inside it, also in a comfortable density', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const kind of ['icon', 'fab', 'link', 'collapse', 'label', 'expanded'] as const)
				for (const size of sizes)
					for (const density of [undefined, 'comfortable'] as const)
						for (const countDisplay of ['number', 'dot'] as const)
							for (const dir of dirs) {
								await p.mount('BellBar', { kind, size, density, count: 250, countMax: 9, countDisplay, dir });
								const m = await measureBell(p);
								const what = `${kind} ${size} ${density ?? 'default'} ${countDisplay} ${dir}`;
								expect(m.bar.h, `${what}: the bar`).toBe(48);
								expect(m.badge.y, `${what}: on screen`).toBeGreaterThanOrEqual(0);
								expect(m.badge.y + m.badge.h, `${what}: inside the bar`).toBeLessThanOrEqual(m.bar.y + m.bar.h);
								expect(m.badge.x, `${what}: inside the bar`).toBeGreaterThanOrEqual(m.bar.x);
								expect(m.badge.x + m.badge.w, `${what}: inside the bar`).toBeLessThanOrEqual(m.bar.x + m.bar.w);
							}
		}, coarse);
	});

	test('the accessible name carries the capped text, and the dot carries the count', async ({ h }) => {
		const bell = h.stage.getByTestId('bell');
		await h.mount('BellBar', { count: 12, countMax: 9 });
		await expect(bell).toHaveAccessibleName('Notifications, 9+');
		await h.mount('BellBar', { count: 3, countDisplay: 'dot' });
		await expect(bell).toHaveAccessibleName('Notifications, 3');
		await expect(bell.locator('.count')).toHaveText('');
		await h.mount('BellBar', { count: 250, countDisplay: 'dot' });
		await expect(bell).toHaveAccessibleName('Notifications, 99+');
		await h.mount('BellBar', { kind: 'label', count: 40, countMax: 9, countDisplay: 'dot' });
		await expect(bell).toHaveAccessibleName(/^Alerts\s*, 9\+$/);
		await h.mount('BellBar', { kind: 'collapse', count: 4, countDisplay: 'dot' });
		await expect(bell).toHaveAccessibleName('Alerts, 4');
		await h.mount('BellBar', { count: 0, countDisplay: 'dot' });
		await expect(bell.locator('.count')).toHaveCount(0);
		await expect(bell).toHaveAccessibleName('Notifications');
	});

	test('every text length (1 to 4 characters, "999+" included) at sm, compact sm, md and lg: never past the inline start, within the limits', async ({ h, browser }, info) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			const rows: string[] = [];
			// "3", "9+", "12", "99+", "999+" (countMax 999 is the largest cap), "999" at the cap
			const cases = [{ count: 3 }, { count: 12, countMax: 9 }, { count: 12 }, { count: 250 }, { count: 999, countMax: 999 }, { count: 5000, countMax: 99999 }] as const;
			for (const [size, density] of [['sm', undefined], ['sm', 'compact'], ['md', undefined], ['lg', undefined]] as const)
				for (const dir of dirs)
					for (const c of cases) {
						await p.mount('BellBar', { size, density, dir, ...c });
						const m = await measureBell(p);
						const what = `${size} ${density ?? 'default'} ${dir} ${m.text}`;
						if (density === 'compact') expect(m.btn.h, `${what}: a 20px button`).toBe(20);
						common(m, dir, what);
						const { start } = inline(m, dir);
						// wider than the button plus the limit: it starts exactly at the inline start (not over the previous control)
						if (m.badge.w > m.pad.w + endLimit(m)) expect(start, `${what}: at the inline start`).toBeCloseTo(0, 0);
						if (dir === 'ltr') rows.push(`${size}${density ? ' compact' : ''} ${m.text}: start ${start.toFixed(1)}, end +${endOver(m, dir).toFixed(1)}, ${(coverShare(m) * 100).toFixed(0)}%`);
					}
			info.annotations.push({ type: 'lengths', description: rows.join('; ') });
		}, fine);
	});

	test('forced colors: the dot and the badge keep a visible, non-Canvas paint with a Canvas ring', async ({ h }) => {
		await h.page.emulateMedia({ forcedColors: 'active' });
		try {
			for (const countDisplay of ['dot', 'number'] as const)
				for (const kind of ['icon', 'label'] as const) {
					await h.mount('BellBar', { kind, count: 12, countMax: 9, countDisplay });
					const paint = await h.page.evaluate(() => {
						const probe = document.createElement('div');
						probe.style.cssText = 'background: Canvas; color: CanvasText; forced-color-adjust: none';
						document.body.append(probe);
						const canvas = getComputedStyle(probe).backgroundColor;
						probe.remove();
						const badge = document.querySelector('[data-testid="bell"] .count') as HTMLElement;
						const s = getComputedStyle(badge), r = badge.getBoundingClientRect();
						return { forced: matchMedia('(forced-colors: active)').matches, canvas, bg: s.backgroundColor, fg: s.color, ring: s.boxShadow, w: r.width, h: r.height };
					});
					const what = `${kind} ${countDisplay}`;
					expect(paint.forced, 'forced colors are emulated').toBe(true);
					expect(paint.w * paint.h, `${what}: has a box`).toBeGreaterThan(40);
					expect(paint.bg, `${what}: painted`).not.toMatch(/rgba\(.*, 0\)|transparent/);
					expect(paint.bg, `${what}: not the Canvas colour`).not.toBe(paint.canvas);
					expect(paint.ring, `${what}: a Canvas ring separates it from the icon`).toContain(paint.canvas);
					if (countDisplay === 'number') expect(paint.fg, `${what}: the text contrasts with the badge`).not.toBe(paint.bg);
				}
		} finally {
			await h.page.emulateMedia({ forcedColors: 'none' });
		}
	});

	test('Toolbar neighbours: at sm, compact sm and md the badge, ring included, never reaches the next button\'s icon, in LTR and RTL', async ({ h }, info) => {
		const rows: string[] = [];
		for (const [size, density] of [['sm', undefined], ['sm', 'compact'], ['md', undefined]] as const)
			for (const dir of dirs)
				for (const c of [{ count: 3 }, { count: 12, countMax: 9 }, { count: 88 }, { count: 250 }, { count: 3, countDisplay: 'dot' }] as const) {
					await h.mount('ToolbarBells', { size, density, dir, ...c });
					const g = await h.page.evaluate(() => {
						const r = (e: Element) => { const x = e.getBoundingClientRect(); return { l: x.left, r: x.right, t: x.top, b: x.bottom }; };
						const bell = document.querySelector('[data-testid="bell"]')!, next = document.querySelector('[data-testid="next"]')!;
						const badge = r(bell.querySelector('.count')!);
						// the 2px ring is part of what covers
						const ring = { l: badge.l - 2, r: badge.r + 2, t: badge.t - 2, b: badge.b + 2 };
						return { ring, next: r(next), icon: r(next.querySelector('svg.tr-icon')!), bell: r(bell), gap: parseFloat(getComputedStyle(bell.parentElement!).columnGap) };
					});
					const what = `${size} ${density ?? 'default'} ${dir} ${JSON.stringify(c)}`;
					const ltr = dir === 'ltr';
					expect(ltr ? g.next.l > g.bell.r : g.next.r < g.bell.l, `${what}: the neighbour follows in inline order`).toBe(true);
					// how far the ring reaches into the neighbour's icon box, and into its button box (inline axis; they share a row)
					const intoIcon = ltr ? g.ring.r - g.icon.l : g.icon.r - g.ring.l;
					const intoBtn = ltr ? g.ring.r - g.next.l : g.next.r - g.ring.l;
					const limit = size === 'sm' ? 6 : 10;
					expect(intoIcon, `${what}: off the neighbour's icon`).toBeLessThanOrEqual(0.5);
					expect(intoBtn, `${what}: into the neighbour's button by at most the overhang (and ring) minus the gap`).toBeLessThanOrEqual(limit + 2 - g.gap + 0.5);
					if (ltr) rows.push(`${size}${density ? ' compact' : ''} ${JSON.stringify(c)}: ${(-intoIcon).toFixed(1)}px clear`);
				}
		info.annotations.push({ type: 'neighbour clearance', description: rows.join('; ') });
	});

	for (const theme of ['light', 'dark'] as const)
		test(`axe, ${theme}`, async ({ h }) => {
			await h.theme(theme);
			for (const kind of ['icon', 'fab', 'link', 'collapse', 'label'] as const) {
				await h.mount('BellBar', { kind, count: 12, countMax: 9 });
				await expectNoAxeViolations(h);
				await h.mount('BellBar', { kind, count: 3, countDisplay: 'dot', dir: 'rtl' });
				await expectNoAxeViolations(h);
			}
		});
});
