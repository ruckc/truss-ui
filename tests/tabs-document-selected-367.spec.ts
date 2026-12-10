import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';
import { colours, contrast, over, parseColor } from './color-util';

/**
 * #367 the document variant's selected tab sits on the sheet (--tr-surface), not on a theme's selected pill, so the theme's line/pill
 * selected colours (--tr-tab-selected-color / -bg / -shadow) must not reach it: expressive's inverted pill painted its label
 * --tr-surface on --tr-surface. Every shipped theme, light and dark: the selected label reaches 4.5:1 on what is behind it.
 */

const THEMES = ['classic', 'architectural', 'expressive', 'tactile'];
const PILL = { variant: 'pill', count: 4, labels: true, iconOnly: false, overflow: 'none', disabledTab: false, icons: false, value: 'none', closable: false, dirty: false, long: 'none', maxw: 'none' };
const DOC = { variant: 'document', count: 4, closable: true, dirty: true, value: 'none' };

/** Chromium can keep `light-dark(a, b)` in a computed colour: pick the branch for the scheme */
const pick = (v: string, dark: boolean): string => {
	v = v.trim();
	if (!v.startsWith('light-dark(')) return v;
	const body = v.slice(11, -1);
	for (let i = 0, depth = 0; i < body.length; i++) {
		if (body[i] === '(') depth++;
		else if (body[i] === ')') depth--;
		else if (body[i] === ',' && depth === 0) return pick(dark ? body.slice(i + 1) : body.slice(0, i), dark);
	}
	return v;
};

/** the selected document tab's label contrast against what is behind it (light-dark() resolved for the scheme) */
const labelContrast = async (sel: Locator, dark: boolean) => {
	const { fg, bg } = await colours(sel.locator('.lbl'));
	const back = parseColor(pick(bg, dark));
	return { ratio: contrast(over(pick(fg, dark), back), back), fg, bg };
};

test.describe('Tabs variant="document": the selected tab', () => {
	for (const mode of ['light', 'dark'] as const)
		for (const theme of THEMES)
			test(`its label reaches 4.5:1 on its background, hovered too (${theme}, ${mode})`, async ({ h }) => {
				await h.trussTheme(theme);
				await h.theme(mode);
				await h.mount('Tabs', DOC);
				await h.page.mouse.move(1, 1);
				await h.animations();
				const sel = h.stage.locator('[role="tab"][aria-selected="true"]').first();
				await expect(sel).toBeVisible();
				const rest = await labelContrast(sel, mode === 'dark');
				expect(rest.ratio, `${theme} ${mode}: ${rest.fg} on ${rest.bg}`).toBeGreaterThanOrEqual(4.5);
				// no theme's pill fill or shadow lands on the document tab either
				expect(await sel.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgba(0, 0, 0, 0)');
				expect(await sel.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
				// nor the line list's track (a pill well behind the strip)
				expect(await h.stage.locator('[role="tablist"]').first().evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.padding, c.borderTopLeftRadius]; })).toEqual(['rgba(0, 0, 0, 0)', '0px', '0px']);
				// hovered: the selected label keeps the document colour (it outranks the tab hover colour) on the .tab hover fill
				await sel.hover();
				await h.animations();
				const hover = await labelContrast(sel, mode === 'dark');
				expect(hover.ratio, `${theme} ${mode} hovered: ${hover.fg} on ${hover.bg}`).toBeGreaterThanOrEqual(4.5);
			});

	for (const theme of ['classic', 'expressive'])
		test(`--tr-tab-document-selected-color sets the label; --tr-tab-selected-color does not reach it (${theme})`, async ({ h }) => {
			await h.trussTheme(theme);
			await h.mount('Tabs', DOC);
			const sel = h.stage.locator('[role="tab"][aria-selected="true"]').first();
			const color = () => sel.evaluate((el) => getComputedStyle(el).color);
			await h.animations();
			const before = await color();
			try {
				await h.stage.evaluate((el) => el.style.setProperty('--tr-tab-selected-color', 'rgb(1, 2, 3)'));
				await h.animations();
				expect(await color()).toBe(before);
				await h.stage.evaluate((el) => el.style.setProperty('--tr-tab-document-selected-color', 'rgb(4, 5, 6)'));
				// the label colour transitions (--tr-dur): wait for it to land
				await expect.poll(color).toBe('rgb(4, 5, 6)');
			} finally {
				await h.stage.evaluate((el) => { el.style.removeProperty('--tr-tab-selected-color'); el.style.removeProperty('--tr-tab-document-selected-color'); });
			}
		});
});

test.describe('Tabs variant="document": its rules stay on its own strip', () => {
	test('a pill Tabs in a document Tabs\' panel keeps its own track and selected pill (tactile)', async ({ h }) => {
		await h.trussTheme('tactile');
		// the same component renders both, so the nested copy carries the same svelte hash as the document Tabs around it
		await h.mount('Tabs', PILL);
		const list = (root: Locator) => root.locator('[role="tablist"]').first();
		const track = (l: Locator) => l.evaluate((el) => { const c = getComputedStyle(el); return [c.backgroundColor, c.padding, c.borderTopLeftRadius, c.boxShadow]; });
		const alone = await track(list(h.stage));
		expect(alone[0]).not.toBe('rgba(0, 0, 0, 0)');
		const html = await h.stage.locator('[data-variant="pill"]').first().evaluate((el) => el.outerHTML);
		await h.mount('Tabs', DOC);
		await h.stage.locator('[role="tabpanel"]').first().evaluate((el, x) => { el.insertAdjacentHTML('beforeend', x); }, html);
		const nested = h.stage.locator('[role="tabpanel"] [data-variant="pill"]').first();
		await expect(nested).toBeVisible();
		expect(await track(list(nested))).toEqual(alone);
	});
});
