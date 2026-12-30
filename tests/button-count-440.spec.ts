import { test, expect, withFreshPage, originOf, expectNoAxeViolations } from './fixtures';
import type { Harness } from './fixtures';

// #440: Button's count badge is anchored to the icon (icon-only buttons) or placed from the centre (labelled ones), so a 44px touch
// target or a density does not push it off a 48px app bar at the top of the viewport, nor away from the bell; and it never sticks
// out of the button more than it used to (6px over the top, 6px past the inline end of the padding box).
type Box = { x: number; y: number; w: number; h: number };
const phone = { viewport: { width: 375, height: 700 } };
// hasTouch alone emulates a coarse primary pointer and keeps the 375px layout viewport (isMobile would widen it to the content)
const coarse = { ...phone, hasTouch: true };
const iconKinds = ['icon', 'fab', 'link', 'collapse'] as const;
const labelKinds = ['label', 'expanded'] as const;
type Kind = (typeof iconKinds)[number] | (typeof labelKinds)[number];
const sizes = ['sm', 'md', 'lg'] as const;
const densities = ['compact', undefined, 'comfortable'] as const;
const counts = [3, 42, 250] as const;
const dirs = ['ltr', 'rtl'] as const;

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
/** How far the badge's inline end sits past the padding box's inline end (negative: inside). */
const endOver = (m: M, dir: 'ltr' | 'rtl') => (dir === 'ltr' ? m.badge.x + m.badge.w - (m.pad.x + m.pad.w) : m.pad.x - m.badge.x);

function check(m: M, kind: Kind, dir: 'ltr' | 'rtl', what: string) {
	// on screen, inside the 48px bar
	expect(m.badge.y, `${what}: badge top`).toBeGreaterThanOrEqual(0);
	expect(m.badge.y + m.badge.h, `${what}: badge bottom inside the bar`).toBeLessThanOrEqual(m.bar.y + m.bar.h);
	expect(m.badge.x, `${what}: badge inside the bar`).toBeGreaterThanOrEqual(m.bar.x);
	expect(m.badge.x + m.badge.w, `${what}: badge inside the bar`).toBeLessThanOrEqual(m.bar.x + m.bar.w);
	expect(m.ring, `${what}: the 2px surface ring`).toMatch(/0px 0px 0px 2px/);
	// never more overhang than before: 6px over the top, 6px past the inline end
	const top = m.badge.y - m.pad.y, end = endOver(m, dir);
	expect(top, `${what}: overhang over the top`).toBeGreaterThanOrEqual(-6.5);
	expect(end, `${what}: overhang past the inline end`).toBeLessThanOrEqual(6.5);
	if ((iconKinds as readonly string[]).includes(kind)) {
		expect(meets(m.badge, m.icon), `${what}: badge meets the icon`).toBe(true);
		// top 8px above the glyph, inline end 8px past the glyph's, each clamped to the 6px overhang; the inline end is fixed, so a
		// wide count grows back over the icon
		const iconEnd = dir === 'ltr' ? m.pad.x + m.pad.w - (m.icon.x + m.icon.w) : m.icon.x - m.pad.x;
		expect(top, `${what}: top from the icon`).toBeCloseTo(Math.max(-6, m.icon.y - m.pad.y - 8), 0);
		expect(end, `${what}: inline end from the icon`).toBeCloseTo(-Math.max(-6, iconEnd - 8), 0);
	} else {
		// the inline-end corner, 6px out, and 6px over the top of a button up to 32px tall, never more than 22px above the centre
		expect(end, `${what}: the corner`).toBeCloseTo(6, 0);
		expect(top, `${what}: the corner`).toBeCloseTo(Math.max(-6, m.pad.h / 2 - 22), 0);
	}
}

async function sweep(h: Harness, touch: boolean, opts: { counts?: readonly number[] } = {}) {
	for (const kind of [...iconKinds, ...labelKinds])
		for (const size of sizes)
			for (const density of densities)
				for (const count of opts.counts ?? counts)
					for (const dir of dirs) {
						await h.mount('BellBar', { kind, size, density, count, dir });
						const m = await measure(h);
						const what = `${kind} ${size} ${density ?? 'default'} ${count} ${dir} ${touch ? 'coarse' : 'fine'}`;
						if (touch) expect(m.btn.h, `${what}: the touch target applies`).toBeGreaterThanOrEqual(44);
						check(m, kind, dir, what);
					}
}

test.describe('Button count badge in an app bar (#440)', () => {
	// fresh pages load the harness cold, and each sweep mounts a few hundred bars
	test.describe.configure({ timeout: 600_000 });

	test('coarse pointer at 375px: on screen, on the icon or the corner, and no more overhang, for every kind, size, density, count and direction', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			expect(await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			// the reported case: md minimal bell in the 48px bar is 44px tall
			await p.mount('BellBar', {});
			const m = await measure(p);
			expect(m.btn.h).toBe(44);
			expect(m.bar.y).toBe(0);
			await sweep(p, true);
			// a theme with taller controls
			await p.trussTheme('tactile');
			await sweep(p, true, { counts: [3, 250] });
			await p.trussTheme(null);
		}, coarse);
	});

	test('fine pointer at 375px: the same, in classic and in a theme with taller controls', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			expect(await p.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(false);
			await sweep(p, false);
			await p.trussTheme('tactile');
			await p.mount('BellBar', {});
			expect((await measure(p)).btn.h, 'tactile controls are taller than classic').toBeGreaterThan(32);
			await sweep(p, false, { counts: [3, 250] });
			await p.trussTheme(null);
		}, phone);
	});

	test('fine pointer, default density: a labelled badge keeps its old place (6px over and past a 24/32px button)', async ({ h }) => {
		for (const kind of labelKinds)
			for (const size of ['sm', 'md'] as const) {
				await h.mount('BellBar', { kind, size });
				const m = await measure(h);
				expect(m.badge.y - m.pad.y).toBeCloseTo(-6, 1);
				expect(m.badge.x + m.badge.w - (m.pad.x + m.pad.w)).toBeCloseTo(6, 1);
			}
	});

	test('99+ stays on screen and on the icon, and the accessible names are unchanged', async ({ h, browser }) => {
		await withFreshPage(browser, originOf(h), async (p) => {
			await p.mount('BellBar', { count: 250 });
			const m = await measure(p);
			expect(m.text).toBe('99+');
			check(m, 'icon', 'ltr', '99+');
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName('Notifications, 99+');
			await p.mount('BellBar', { kind: 'label', count: 5 });
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName(/^Alerts\s*, 5$/);
			await p.mount('BellBar', { kind: 'collapse', count: 5 });
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName('Alerts, 5');
			await p.mount('BellBar', { kind: 'expanded', count: 5 });
			await expect(p.stage.getByTestId('bell')).toHaveAccessibleName(/^Alerts\s*, 5$/);
		}, coarse);
	});

	for (const theme of ['light', 'dark'] as const)
		test(`axe, ${theme}`, async ({ h }) => {
			await h.theme(theme);
			for (const kind of [...iconKinds, ...labelKinds]) {
				await h.mount('BellBar', { kind });
				await expectNoAxeViolations(h);
				await h.mount('BellBar', { kind, dir: 'rtl', density: 'comfortable', count: 250 });
				await expectNoAxeViolations(h);
			}
		});
});
