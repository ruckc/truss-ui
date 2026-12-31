import { test, expect, withFreshPage, originOf, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';
import { measureBell, iconPlacement, inline, coverShare, endOver, meets, ICON_END_LIMIT } from './button-count-geometry';
import type { M } from './button-count-geometry';

// #448: an icon-only count badge may stick out 10px past the inline end (6px with a label, and 6px over the top for both), so at the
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

/** On screen, inside the 48px bar, within the overhang limits, meeting the icon and placed by the #442 rule (with the 10px limit). */
function common(m: M, dir: 'ltr' | 'rtl', what: string) {
	expect(m.badge.y, `${what}: on screen`).toBeGreaterThanOrEqual(0);
	expect(m.badge.y + m.badge.h, `${what}: inside the bar`).toBeLessThanOrEqual(m.bar.y + m.bar.h);
	expect(m.badge.y - m.pad.y, `${what}: at most 6px over the top`).toBeGreaterThanOrEqual(-6.5);
	expect(endOver(m, dir), `${what}: at most 10px past the inline end`).toBeLessThanOrEqual(ICON_END_LIMIT + 0.5);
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
						// 24px sm on a fine pointer (a 22px padding box): too narrow for icon + badge, so the 6px top and 10px end limits push a wide count in.
						// '12' covers about a quarter of the icon (38% with the old 6px limit) and '99+' at most 37% (44% before)
						expect(cover, `${what}: at most 37% of the icon`).toBeLessThanOrEqual(text.length <= 2 ? 0.3 : 0.37);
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
