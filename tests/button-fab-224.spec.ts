import { test, expect } from './fixtures';

// #224: Button variant="fab": round, elevated, icon-only, sized like any Button.
const base = { variant: 'fab', intent: 'primary', size: 'md', icon: true, label: false };
const fab = (h: { page: import('@playwright/test').Page }) => h.page.locator('.tr-btn');
const box = (l: import('@playwright/test').Locator) => l.evaluate((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { w: Math.round(r.width), h: Math.round(r.height), radius: s.borderTopLeftRadius, shadow: s.boxShadow, bg: s.backgroundColor }; });

test.describe('Button variant="fab"', () => {
	test('is a circle with the elevation shadow and an accessible name', async ({ h }) => {
		await h.mount('Button', base);
		const b = fab(h);
		await expect(b).toHaveAccessibleName('Action');
		await expect(b).toHaveAttribute('data-variant', 'fab');
		const m = await box(b);
		expect(m.w).toBe(m.h);
		expect(m.radius).toBe('50%');
		// the shadow is the --tr-elevation-3 token, measured against a probe that uses it directly
		const probe = await b.evaluate((e) => { const d = document.createElement('div'); d.style.boxShadow = 'var(--tr-elevation-3)'; e.parentElement!.append(d); const v = getComputedStyle(d).boxShadow; d.remove(); return v; });
		expect(m.shadow).toBe(probe);
		expect(await h.audit()).toEqual([]);
	});
	test('sizes follow Button: the width is the height of each size', async ({ h }) => {
		const sizes: Record<string, number> = {};
		for (const size of ['sm', 'md', 'lg']) {
			await h.mount('Button', { ...base, size });
			const m = await box(fab(h));
			expect(m.w).toBe(m.h);
			sizes[size] = m.w;
		}
		expect(sizes.sm).toBeLessThan(sizes.md);
		expect(sizes.md).toBeLessThan(sizes.lg);
		await h.mount('Button', { ...base, variant: 'filled', size: 'lg' });
		expect((await box(fab(h))).h).toBe(sizes.lg);
	});
	test('lifts on hover, is flat when disabled, and a pressed fab keeps its elevation and ring', async ({ h }) => {
		await h.mount('Button', base);
		const b = fab(h);
		const rest = (await box(b)).shadow;
		await b.hover();
		await h.page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
		expect((await box(b)).shadow).not.toBe(rest);
		await h.mount('Button', { ...base, disabled: true });
		expect((await box(fab(h))).shadow).toBe('none');
		await h.mount('Button', { ...base, pressed: true });
		await expect(fab(h)).toHaveAttribute('aria-pressed', 'true');
		expect((await box(fab(h))).shadow).toContain('inset');
	});
	test('children are not rendered, and a missing icon or label warns', async ({ h }) => {
		await h.mount('Button', { ...base, label: true });
		await expect(fab(h).locator('.label')).toHaveCount(0);
		expect(h.warnings.some((w) => w.includes('fab'))).toBe(true); // label: true drops the aria-label
		h.warnings.length = 0;
		await h.mount('Button', { ...base, icon: false });
		expect(h.warnings.some((w) => w.includes('fab'))).toBe(true);
		h.warnings.length = 0;
		await h.mount('Button', base);
		expect(h.warnings).toEqual([]);
	});
	for (const theme of ['light', 'dark'] as const)
		test(`icon contrast against the fab background (${theme})`, async ({ h }) => {
			await h.theme(theme);
			await h.mount('Button', { ...base, intent: 'secondary' });
			expect(await h.audit()).toEqual([]);
		});
	test('floats where the consumer puts it (bottom-right over a positioned container)', async ({ h }) => {
		await h.mount('Button', base);
		await fab(h).evaluate((e) => {
			const map = document.createElement('div');
			map.style.cssText = 'position:relative;width:300px;height:200px';
			e.replaceWith(map);
			map.append(e);
			e.style.cssText = 'position:absolute;right:16px;bottom:16px';
		});
		const [outer, inner] = await Promise.all([fab(h).evaluate((e) => e.parentElement!.getBoundingClientRect().toJSON()), fab(h).evaluate((e) => e.getBoundingClientRect().toJSON())]);
		expect(Math.round(outer.right - inner.right)).toBe(16);
		expect(Math.round(outer.bottom - inner.bottom)).toBe(16);
	});
});
