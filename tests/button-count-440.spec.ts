import { test, expect, withFreshPage, originOf, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';

// #440: Button's count badge is anchored to the icon (icon-only buttons) or placed from the centre (labelled ones), so a 44px touch
// target or a density does not push it off a 48px app bar at the top of the viewport, nor away from the bell.
type Box = { x: number; y: number; w: number; h: number };
const phone = { viewport: { width: 375, height: 700 } };
// hasTouch alone emulates a coarse primary pointer and keeps the 375px layout viewport (isMobile would widen it to the content)
const coarse = { ...phone, hasTouch: true };

const measure = (h: Harness) => h.page.evaluate(() => {
	const b = document.querySelector('[data-testid="bell"]') as HTMLElement;
	const r = (e: Element): Box => { const x = e.getBoundingClientRect(); return { x: x.left, y: x.top, w: x.width, h: x.height }; };
	const badge = b.querySelector('.count')!;
	// the padding box (the badge's containing block), unrounded
	const s = getComputedStyle(b), bw = (k: string) => parseFloat(s.getPropertyValue(`border-${k}-width`)), o = r(b);
	const pad = { x: o.x + bw('left'), y: o.y + bw('top'), w: o.w - bw('left') - bw('right'), h: o.h - bw('top') - bw('bottom') };
	return { btn: o, pad, icon: r(b.querySelector('svg.tr-icon')!), badge: r(badge), bar: r(document.querySelector('[data-testid="bar"]')!), text: badge.textContent, ring: getComputedStyle(badge).boxShadow };
});
type M = Awaited<ReturnType<typeof measure>>;
/** Overlapping or touching (a half pixel of rounding allowed). */
const meets = (a: Box, b: Box) => a.x <= b.x + b.w + 0.5 && b.x <= a.x + a.w + 0.5 && a.y <= b.y + b.h + 0.5 && b.y <= a.y + a.h + 0.5;
/** The badge's offset from the icon's centre (what must not change with the touch target or density). */
const offset = (m: M) => ({ dx: Math.round(m.badge.x + m.badge.w / 2 - (m.icon.x + m.icon.w / 2)), dy: Math.round(m.badge.y - m.icon.y) });

function inBar(m: M, what: string) {
	expect(m.badge.y, `${what}: badge top`).toBeGreaterThanOrEqual(0);
	expect(m.badge.y + m.badge.h, `${what}: badge bottom inside the 48px bar`).toBeLessThanOrEqual(m.bar.y + m.bar.h);
	expect(m.badge.x, `${what}: badge inside the bar`).toBeGreaterThanOrEqual(m.bar.x);
	expect(m.badge.x + m.badge.w, `${what}: badge inside the bar`).toBeLessThanOrEqual(m.bar.x + m.bar.w);
	expect(m.ring, `${what}: the 2px surface ring`).toMatch(/0px 0px 0px 2px/);
}

async function iconCases(h: Harness, touch: boolean) {
	const seen: Record<string, { dx: number; dy: number }> = {};
	for (const kind of ['icon', 'fab', 'link', 'collapse'] as const)
		for (const size of ['sm', 'md', 'lg'] as const)
			for (const density of [undefined, 'compact', 'comfortable'] as const) {
				await h.mount('BellBar', { kind, size, density });
				const m = await measure(h);
				const what = `${kind} ${size} ${density ?? 'default'} ${touch ? 'coarse' : 'fine'}`;
				if (touch) expect(m.btn.h, `${what}: the touch target applies`).toBeGreaterThanOrEqual(44);
				inBar(m, what);
				expect(meets(m.badge, m.icon), `${what}: badge meets the icon`).toBe(true);
				// at the icon's top inline-end corner: right of its centre, its top above the icon's
				expect(m.badge.x + m.badge.w / 2, what).toBeGreaterThan(m.icon.x + m.icon.w / 2);
				expect(m.badge.y, what).toBeLessThan(m.icon.y);
				// the same place on the icon whatever the box size: per icon size, one offset across sizes, densities and kinds
				const key = String(m.icon.w);
				seen[key] ??= offset(m);
				expect(offset(m), `${what}: same offset from the icon`).toEqual(seen[key]);
			}
	return seen;
}

test.describe('Button count badge in an app bar (#440)', () => {
	// fresh touch pages load the harness cold
	test.describe.configure({ timeout: 240_000 });
	test('coarse pointer at 375px: an icon-only bell keeps its badge on screen and on the icon, at every size, density and kind', async ({ h, browser }) => {
		let touchOffsets: Record<string, unknown> = {};
		await withFreshPage(browser, originOf(h), async (p) => {
			expect(await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			// the reported case: md minimal bell in the 48px bar is 44px tall
			await p.mount('BellBar', {});
			const m = await measure(p);
			expect(m.btn.h).toBe(44);
			expect(m.bar.y).toBe(0);
			touchOffsets = await iconCases(p, true);
		}, coarse);
		// a fine pointer puts the badge at the same place on the icon
		await withFreshPage(browser, originOf(h), async (p) => {
			expect(await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
			expect(await iconCases(p, false)).toEqual(touchOffsets);
		}, phone);
	});

	test('a labelled bell keeps its badge at the inline-end corner, inside the bar, on both pointers', async ({ h, browser }) => {
		for (const ctx of [coarse, phone])
			await withFreshPage(browser, originOf(h), async (p) => {
				for (const size of ['sm', 'md', 'lg'] as const)
					for (const density of [undefined, 'compact', 'comfortable'] as const) {
						await p.mount('BellBar', { kind: 'label', size, density });
						const m = await measure(p);
						const what = `label ${size} ${density ?? 'default'}`;
						inBar(m, what);
						expect(m.badge.x + m.badge.w, `${what}: 6px past the inline end`).toBeCloseTo(m.pad.x + m.pad.w + 6, 0);
						// above the label's middle line: never pushed down onto the text by a taller box
						expect(m.badge.y + m.badge.h, `${what}: above the centre`).toBeLessThanOrEqual(m.pad.y + m.pad.h / 2 + 0.5);
					}
			}, ctx);
	});

	test('fine pointer, default density: a labelled badge keeps its old place (6px over a 24/32px button)', async ({ h }) => {
		for (const size of ['sm', 'md'] as const) {
			await h.mount('BellBar', { kind: 'label', size });
			const m = await measure(h);
			expect(m.badge.y - m.pad.y).toBeCloseTo(-6, 1);
			expect(m.badge.x + m.badge.w - (m.pad.x + m.pad.w)).toBeCloseTo(6, 1);
		}
	});

	test('RTL mirrors the badge to the icon\'s inline end (its left) and the corner of a labelled button', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			for (const kind of ['icon', 'fab', 'link', 'collapse'] as const) {
				await p.mount('BellBar', { kind });
				const ltr = offset(await measure(p));
				await p.mount('BellBar', { kind, dir: 'rtl' });
				const m = await measure(p);
				inBar(m, `${kind} rtl`);
				expect(meets(m.badge, m.icon)).toBe(true);
				expect(m.badge.x + m.badge.w / 2).toBeLessThan(m.icon.x + m.icon.w / 2);
				expect(offset(m)).toEqual({ dx: -ltr.dx, dy: ltr.dy });
			}
			await p.mount('BellBar', { kind: 'label', dir: 'rtl' });
			const m = await measure(p);
			inBar(m, 'label rtl');
			expect(m.badge.x).toBeCloseTo(m.pad.x - 6, 0);
		}, coarse);
	});

	test('99+ grows away from the icon, stays on screen, and the name is unchanged', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			await p.mount('BellBar', { count: 250 });
			const m = await measure(p);
			expect(m.text).toBe('99+');
			inBar(m, '99+');
			expect(meets(m.badge, m.icon)).toBe(true);
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName('Notifications, 99+');
			await p.mount('BellBar', { kind: 'label', count: 5 });
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName(/^Alerts\s*, 5$/);
			await p.mount('BellBar', { kind: 'collapse', count: 5 });
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName('Alerts, 5');
		}, coarse);
	});

	for (const theme of ['light', 'dark'] as const)
		test(`axe, ${theme}`, async ({ h }) => {
			await h.theme(theme);
			for (const kind of ['icon', 'fab', 'link', 'label', 'collapse'] as const) {
				await h.mount('BellBar', { kind });
				await expectNoAxeViolations(h);
				await h.mount('BellBar', { kind, dir: 'rtl', density: 'comfortable' });
				await expectNoAxeViolations(h);
			}
		});
});
