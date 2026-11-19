import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Tabs: long labels are cut with an ellipsis inside a maximum tab width (#245)
if (wanted('Tabs'))
	test.describe('Tabs long labels (#245)', () => {
		const LONG = 'with a very long descriptive label that cannot possibly fit in a narrow tab strip';
		const geometry = (h: any) =>
			h.stage.locator('[role="tablist"]').evaluate((l: HTMLElement) => {
				const lr = l.getBoundingClientRect();
				const tabs = [...l.querySelectorAll<HTMLElement>('[role="tab"]')].map((t) => {
					const r = t.getBoundingClientRect();
					const lbl = t.querySelector<HTMLElement>('.lbl')!;
					return { w: r.width, right: r.right, left: r.left, cut: lbl.scrollWidth > lbl.clientWidth, ell: getComputedStyle(lbl).textOverflow };
				});
				return { listRight: lr.right, listW: lr.width, tabs, doc: document.documentElement.scrollWidth <= document.documentElement.clientWidth };
			});

		for (const variant of ['line', 'pill', 'document'] as const)
			for (const width of [390, 1100])
				for (const long of ['one', 'many'] as const)
					test(`${variant}, ${long} long label(s), ${width}px viewport, narrow container: the label is cut and the tab stays in the strip`, async ({ h }) => {
						await h.page.setViewportSize({ width, height: 900 });
						await h.mount('Tabs', { variant, count: 3, long, value: 'none' }, { width: 300 });
						const g = await geometry(h);
						expect(g.doc).toBe(true);
						const first = g.tabs[0];
						expect(first.ell).toBe('ellipsis');
						expect(first.cut).toBe(true);
						expect(first.left + first.w).toBeLessThanOrEqual(g.listRight + 1);
						expect(first.w).toBeLessThanOrEqual(g.listW + 1);
						const tab = h.stage.getByRole('tab').first();
						await expect(tab).toHaveAccessibleName(new RegExp(`^Tab A ${LONG}$`));
						await tab.hover();
						await expect(h.page.getByRole('tooltip')).toHaveText(`Tab A ${LONG}`);
						expect(await h.audit()).toEqual([]);
					});

		test('no tooltip when the label fits; maxTabWidth caps the tab', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 3, value: 'none' }, { width: 400 });
			const tab = h.stage.getByRole('tab').first();
			expect((await geometry(h)).tabs[0].cut).toBe(false);
			await tab.hover();
			await h.page.waitForTimeout(600);
			await expect(h.page.getByRole('tooltip')).toHaveCount(0);
			await h.mount('Tabs', { variant: 'line', count: 3, long: 'one', maxw: 120, value: 'none' }, { width: 600 });
			const g = await geometry(h);
			expect(g.tabs[0].w).toBeCloseTo(120, 0);
			expect(g.tabs[0].cut).toBe(true);
		});

		test('the document strip still scrolls and its "All tabs" menu shows full labels', async ({ h }) => {
			await h.mount('Tabs', { variant: 'document', count: 8, long: 'many', value: 'none' }, { width: 400 });
			await expect(h.stage.getByRole('button', { name: 'Scroll tabs right' })).toBeVisible();
			await h.stage.getByRole('button', { name: 'All tabs' }).click();
			const item = h.page.getByRole('menuitem').first();
			await expect(item).toContainText(`Tab A ${LONG}`);
		});

		test('overflow="menu" and iconOnly still work with long labels', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 4, long: 'many', overflow: 'menu', value: 'none' }, { width: 500 });
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toBeVisible();
			const g = await geometry(h);
			expect(g.tabs.every((t: any) => t.right <= g.listRight + 1 || t.w === 0)).toBe(true);
			await h.mount('Tabs', { variant: 'line', count: 3, long: 'many', icons: true, iconOnly: true, value: 'none' }, { width: 400 });
			const tab = h.stage.getByRole('tab').first();
			expect((await tab.boundingBox())!.width).toBeLessThan(60);
			await tab.hover();
			await expect(h.page.getByRole('tooltip')).toHaveText(`Tab A ${LONG}`);
		});

		test('closable document tabs keep the close button and dirty dot visible', async ({ h }) => {
			await h.mount('Tabs', { variant: 'document', count: 2, long: 'many', closable: true, dirty: true, value: 'none' }, { width: 300 });
			const r = await h.stage.locator('.tab').first().evaluate((t: HTMLElement) => {
				const tr = t.getBoundingClientRect();
				const c = t.querySelector('.close')!.getBoundingClientRect();
				const d = t.querySelector('.dot')!.getBoundingClientRect();
				return { closeIn: c.right <= tr.right + 1 && c.width >= 20, dotIn: d.width === 8 && d.right <= tr.right };
			});
			expect(r).toEqual({ closeIn: true, dotIn: true });
		});
	});
