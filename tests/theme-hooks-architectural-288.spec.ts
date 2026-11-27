import { test, expect, type Harness } from './fixtures';

/**
 * #288 phase 2, the hooks added for the Architectural theme: the press transform, the active-item shadow of list surfaces,
 * the Tree selected row and the Slider rail. Each is read with its classic value as the fallback (unset = 1.x, proven pixel-for-pixel
 * by theme-pixels), and a value set on an ancestor reaches the component.
 */

const hook = (h: Harness, vars: Record<string, string | null>) =>
	h.stage.evaluate((el, v) => { for (const [k, x] of Object.entries(v)) x == null ? (el as HTMLElement).style.removeProperty(k) : (el as HTMLElement).style.setProperty(k, x); }, vars);
const css = (h: Harness, sel: string, prop: string) => h.page.locator(sel).first().evaluate((el, p) => getComputedStyle(el).getPropertyValue(p).trim(), prop);
/** What a colour expression resolves to on the stage (normalised by the browser, so it compares with a computed value). */
const colour = (h: Harness, expr: string) => h.stage.evaluate((el, e) => { const p = document.createElement('i'); p.style.color = e; el.append(p); const c = getComputedStyle(p).color; p.remove(); return c; }, expr);

test.describe('theme hooks for Architectural (#288)', () => {
	test.beforeEach(async ({ h }) => { await h.trussTheme(null); });

	test('--tr-press-transform replaces the Button press scale; unset it is the classic scale, and reduced motion keeps a translate still', async ({ h }) => {
		await h.mount('Button', { variant: 'filled', intent: 'primary', size: 'md', label: true });
		const b = h.stage.locator('.tr-btn').first();
		const pressed = async () => {
			const box = (await b.boundingBox())!;
			await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
			await h.page.mouse.down();
			await expect.poll(() => b.evaluate((el) => el.getAnimations().length)).toBe(0);
			const t = await b.evaluate((el) => getComputedStyle(el).transform);
			await h.page.mouse.up();
			return t;
		};
		expect(await pressed()).toBe('matrix(0.98, 0, 0, 0.98, 0, 0)');
		await hook(h, { '--tr-press-transform': 'translateY(calc(1px * var(--tr-motion-distance)))' });
		expect(await pressed()).toBe('matrix(1, 0, 0, 1, 0, 1)');
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await hook(h, { '--tr-press-transform': 'translateY(calc(1px * var(--tr-motion-distance)))' }); // re-resolve under the new media
		expect(await pressed()).toBe('matrix(1, 0, 0, 1, 0, 0)');
		await h.page.emulateMedia({ reducedMotion: 'no-preference' });
	});

	test('--tr-item-active-shadow: the hovered Menu item (keyboard focus keeps the ring) and the active Select option', async ({ h }) => {
		await h.mount('Menu', { icons: false });
		const item = h.stage.getByRole('menuitem').first();
		await item.hover();
		expect(await item.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
		await hook(h, { '--tr-item-active-shadow': 'inset 2px 0 0 rgb(255, 0, 0)' });
		expect(await item.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('rgb(255, 0, 0) 2px 0px 0px 0px inset');
		// keyboard focus: the focus ring, not the edge
		await h.page.mouse.move(0, 0);
		await item.focus();
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowUp');
		await expect(item).toBeFocused();
		expect(await item.evaluate((el) => getComputedStyle(el).boxShadow)).not.toContain('rgb(255, 0, 0) 2px');

		await hook(h, { '--tr-item-active-shadow': null });
		await h.mount('Select', { label: true });
		await h.stage.getByRole('combobox').first().click();
		await h.page.keyboard.press('ArrowDown');
		const active = h.page.locator(".opt[data-active='true']").first();
		await expect(active).toBeVisible();
		expect(await active.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('none');
		await hook(h, { '--tr-item-active-shadow': 'inset 2px 0 0 rgb(255, 0, 0)' });
		expect(await active.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('rgb(255, 0, 0) 2px 0px 0px 0px inset');
	});

	test('--tr-item-active-shadow and --tr-item-hover-bg on the active CommandPalette result; unset, the classic primary edge', async ({ h }) => {
		await h.page.evaluate(() => localStorage.removeItem('truss-lab-recents'));
		await h.mount('PaletteLab', {});
		await h.stage.getByTestId('open-palette').click();
		const opt = h.page.locator("dialog[open] .opt[aria-selected='true']").first();
		await expect(opt).toBeVisible();
		expect(await opt.evaluate((el) => getComputedStyle(el).boxShadow)).toBe(`${await colour(h, 'var(--tr-primary)')} 2px 0px 0px 0px inset`);
		expect(await opt.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(await colour(h, 'var(--tr-surface-container-highest)'));
		await hook(h, { '--tr-item-active-shadow': 'inset 2px 0 0 rgb(255, 0, 0)', '--tr-item-hover-bg': 'rgb(0, 0, 255)' });
		expect(await opt.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('rgb(255, 0, 0) 2px 0px 0px 0px inset');
		expect(await opt.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(0, 0, 255)');
		await h.page.keyboard.press('Escape');
	});

	test('Tree selected row: --tr-tree-selected-bg/-edge, then the DataTable row hooks, then classic; focus uses --tr-focus-color', async ({ h }) => {
		await h.mount('Tree', { expanded: ['a'], selected: 'a1' });
		const sel = "#stage li[data-selected='true']";
		const classicBg = await colour(h, 'color-mix(in srgb, var(--tr-primary-container) 60%, transparent)');
		expect(await css(h, sel, 'background-color')).toBe(classicBg);
		expect(await css(h, sel, 'box-shadow')).toBe(`${await colour(h, 'var(--tr-primary)')} 3px 0px 0px 0px inset`);
		await hook(h, { '--tr-row-selected-bg': 'rgb(1, 2, 3)', '--tr-row-selected-edge': 'inset 3px 0 0 rgb(4, 5, 6)' });
		expect(await css(h, sel, 'background-color')).toBe('rgb(1, 2, 3)');
		expect(await css(h, sel, 'box-shadow')).toBe('rgb(4, 5, 6) 3px 0px 0px 0px inset');
		await hook(h, { '--tr-tree-selected-bg': 'rgb(7, 8, 9)', '--tr-tree-selected-edge': 'none' });
		expect(await css(h, sel, 'background-color')).toBe('rgb(7, 8, 9)');
		expect(await css(h, sel, 'box-shadow')).toBe('none');
		await hook(h, { '--tr-focus-color': 'rgb(255, 0, 0)' });
		await h.page.locator(sel).focus();
		await h.page.keyboard.press('ArrowDown');
		const focused = h.page.locator('#stage li:focus-visible');
		await expect(focused).toHaveCount(1);
		expect(await focused.evaluate((el) => getComputedStyle(el).boxShadow)).toBe('rgb(255, 0, 0) 0px 0px 0px 2px inset');
	});

	test('a sortable DataTable header follows the label transform (the sort button does not reset it to the UA none)', async ({ h }) => {
		await h.mount('DataTable', { rows: 7 });
		const head = h.stage.locator('thead button.head').first();
		await expect(head).toBeVisible();
		expect(await head.evaluate((el) => getComputedStyle(el).textTransform)).toBe('none');
		await hook(h, { '--tr-label-transform': 'uppercase' });
		expect(await head.evaluate((el) => getComputedStyle(el).textTransform)).toBe('uppercase');
	});

	test('Slider: --tr-slider-rail-bg/-shadow/-radius, --tr-slider-fill and --tr-slider-thumb-radius, classic when unset', async ({ h }) => {
		await h.mount('Slider', { label: true });
		const rail = '#stage .rail', fill = '#stage .fill', thumb = '#stage .thumb';
		expect(await css(h, rail, 'background-color')).toBe(await colour(h, 'var(--tr-surface-container-highest)'));
		expect(await css(h, rail, 'box-shadow')).toBe(`${await colour(h, 'var(--tr-outline-variant)')} 0px 0px 0px 1px inset`);
		expect(await css(h, rail, 'border-top-left-radius')).toBe('2px');
		expect(await css(h, fill, 'background-color')).toBe(await colour(h, 'var(--tr-primary)'));
		expect(await css(h, thumb, 'border-top-left-radius')).toBe('50%');
		await hook(h, { '--tr-slider-rail-bg': 'rgb(1, 2, 3)', '--tr-slider-rail-shadow': 'none', '--tr-slider-rail-radius': '0px', '--tr-slider-fill': 'rgb(4, 5, 6)', '--tr-slider-thumb-radius': '1px' });
		expect(await css(h, rail, 'background-color')).toBe('rgb(1, 2, 3)');
		expect(await css(h, rail, 'box-shadow')).toBe('none');
		expect(await css(h, fill, 'border-top-left-radius')).toBe('0px');
		expect(await css(h, fill, 'background-color')).toBe('rgb(4, 5, 6)');
		expect(await css(h, thumb, 'border-top-left-radius')).toBe('1px');
	});
});
