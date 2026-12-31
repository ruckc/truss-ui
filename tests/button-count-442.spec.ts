import { test, expect, withFreshPage, originOf } from './fixtures';
import { measureBell, iconPlacement, inline, coverShare, endOver, endLimit } from './button-count-geometry';

// #442: on an icon-only Button the count badge sits on the icon's top inline-end corner and grows toward the inline end, so a wide
// count ("12", "99+") no longer hides a 16px bell; it still never overhangs the button by more than 6px and stays in a 48px bar
// (#440). The full kind × size × density × count × direction sweep, with these checks, is in button-count-440.spec.ts.
// 88: a wide two-digit count, so the text-fit check also meets wide digits in a font without tabular figures
const counts = [3, 12, 88, 250] as const;
const dirs = ['ltr', 'rtl'] as const;
// the reported case: a 390px phone, coarse pointer (hasTouch alone keeps the 390px layout viewport)
const enzarb = { viewport: { width: 390, height: 800 }, hasTouch: true };
const phone = { viewport: { width: 390, height: 800 } };

test.describe('Button count badge clears the icon (#442)', () => {
	test.describe.configure({ timeout: 300_000 });

	test('coarse 44px bell: the badge covers only the icon\'s top inline-end quadrant and grows away from it, in classic and tactile', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const theme of [null, 'tactile'] as const) {
				await p.trussTheme(theme);
				for (const dir of dirs) {
					const starts: number[] = [];
					for (const count of counts) {
						await p.mount('BellBar', { count, dir });
						const m = await measureBell(p);
						const what = `${theme ?? 'classic'} ${dir} ${count}`;
						expect(m.btn.h, `${what}: the touch target`).toBe(44);
						iconPlacement(m, dir, what);
						const { start, centre, iconEnd } = inline(m, dir);
						// strictly the corner quadrant here: past the icon's centre, bottom above its middle
						expect(start, `${what}: past the icon's centre`).toBeGreaterThanOrEqual(centre - 0.5);
						expect(m.badge.y + m.badge.h, `${what}: above the icon's middle`).toBeLessThanOrEqual(m.icon.y + m.icon.h / 2 + 0.5);
						expect(coverShare(m), `${what}: covers at most a quadrant`).toBeLessThanOrEqual(0.25);
						expect(iconEnd - start, `${what}: overlaps the icon's corner`).toBeGreaterThan(2);
						expect(m.badge.y - m.pad.y, `${what}: overhang over the top`).toBeGreaterThanOrEqual(-6.5);
						// #448 changes this on purpose: the limit is 10px at md (was 6px), so "99+" is no longer held 6px out but sits on the corner like the
						// shorter counts (about 7px past the inline end)
						expect(endOver(m, dir), `${what}: overhang past the inline end`).toBeLessThanOrEqual(endLimit(m) + 0.5);
						expect(m.badge.y, `${what}: inside the bar`).toBeGreaterThanOrEqual(m.bar.y);
						starts.push(start);
					}
					// 3 and 12 share the inline-start edge: the wider count grows toward the inline end
					expect(starts[1], `${theme ?? 'classic'} ${dir}: 12 starts where 3 does`).toBeCloseTo(starts[0], 0);
				}
			}
			await p.trussTheme(null);
		}, enzarb);
	});

	// #448 changes this on purpose: the inline-end limit of an icon-only md badge is 10px (was 6px; sm keeps 6px), so "at the limit" means
	// 10px past the inline end at md; there a 2-character count now sits on the corner instead of at the limit (button-count-448.spec.ts measures it)
	test('fine sm and md: a wide count is pushed back over the icon only as far as the limit (6px at sm, 10px at md) needs', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const size of ['sm', 'md'] as const)
				for (const dir of dirs)
					for (const count of counts) {
						await p.mount('BellBar', { size, count, dir });
						const m = await measureBell(p);
						const what = `${size} ${dir} ${count}`;
						iconPlacement(m, dir, what);
						const { start, iconEnd } = inline(m, dir);
						// either on the corner, or exactly at the 6px limit
						const atCorner = Math.abs(start - (iconEnd - 6)) < 0.5, atLimit = Math.abs(endOver(m, dir) - endLimit(m)) < 0.5;
						expect(atCorner || atLimit, `${what}: on the corner or at the limit`).toBe(true);
						expect(m.badge.y - m.pad.y, `${what}: overhang over the top`).toBeGreaterThanOrEqual(-6.5);
					}
		}, phone);
	});
});
