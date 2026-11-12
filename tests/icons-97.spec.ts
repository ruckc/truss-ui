import { test, expect } from './fixtures';
import { icons } from '../src/lib/icons/paths';

const names = Object.keys(icons);

// github is a filled brand mark that deliberately spans the full box.
// Built-in set expansion (#97, #93): every glyph renders and stays inside the 16×16 viewBox.
test.describe('icons: full built-in set', () => {
	test('has the expected glyphs', () => {
		for (const n of ['cog', 'arrow-left', 'eye-off', 'grip', 'sparkles', 'zap', 'thumbs-down', 'layers', 'locate', 'compass', 'install', 'cloud-download', 'print', 'list', 'folder-plus', 'file-plus']) {
			expect(names).toContain(n);
		}
	});

	test('every glyph renders at 16 and 32 and fits the 16x16 box', async ({ h }) => {
		for (const name of names.filter((n) => n !== 'github')) {
			for (const size of [16, 32]) {
				await h.mount('Icon', { name, size, title: false });
				const svg = h.stage.locator('svg.tr-icon');
				await expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
				const r = await svg.evaluate((e: SVGSVGElement) => {
					const b = e.getBBox();
					return { n: e.children.length, len: e.innerHTML.length, x: b.x, y: b.y, r: b.x + b.width, b: b.y + b.height };
				});
				expect(r.n, name).toBeGreaterThan(0);
				expect(r.len, name).toBeGreaterThan(20);
				expect(r.x, name).toBeGreaterThanOrEqual(0.75);
				expect(r.y, name).toBeGreaterThanOrEqual(0.75);
				expect(r.r, name).toBeLessThanOrEqual(15.25);
				expect(r.b, name).toBeLessThanOrEqual(15.25);
			}
		}
	});

	test('folder-plus and file-plus extend folder and file with a plus (#161)', () => {
		expect(icons['folder-plus']).toContain(icons.folder);
		expect(icons['file-plus']).toContain(icons.file);
		expect(icons['folder-plus']).not.toBe(icons.folder);
		expect(icons['file-plus']).not.toBe(icons.file);
	});

	test('mirror pairs differ', () => {
		expect(icons['thumbs-up']).not.toBe(icons['thumbs-down']);
		expect(icons.undo).not.toBe(icons.redo);
	});

	test('cog and sun render different geometry', async ({ h }) => {
		const geo = async (name: string) => {
			await h.mount('Icon', { name, size: 32, title: false });
			return h.stage.locator('svg.tr-icon').evaluate((e: SVGSVGElement) => e.innerHTML);
		};
		const [cog, sun] = [await geo('cog'), await geo('sun')];
		expect(cog).not.toBe(sun);
		// the gear is one closed toothed outline with many vertices; the sun is rays
		expect((cog.match(/L/g) ?? []).length).toBeGreaterThan(24);
	});

	test('the docs gallery lists exactly the names in the map', async ({ page }) => {
		await page.goto('/docs/icon/');
		const listed = await page.locator('[data-testid="icon-gallery"] li').evaluateAll((els) => els.map((e) => e.getAttribute('data-icon')));
		expect(listed).toEqual(names);
		await expect(page.locator('[data-testid="icon-gallery"] li svg').first()).toBeVisible();
	});
});
