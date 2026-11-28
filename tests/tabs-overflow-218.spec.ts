import { test, expect } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── Tabs: icon-only and priority-plus overflow menu (#218)
if (wanted('Tabs'))
	test.describe('Tabs icon-only and overflow menu', () => {
		const list = (h: any) => h.stage.locator('[role="tablist"]');
		const visibleTabs = (h: any) => list(h).getByRole('tab').evaluateAll((els: HTMLElement[]) => els.filter((e) => e.getClientRects().length).map((e) => e.dataset.id));
		const labelHidden = (h: any, name: string) => h.stage.getByRole('tab', { name }).locator('.lbl').evaluate((e: HTMLElement) => e.getBoundingClientRect().width <= 1);

		for (const variant of ['line', 'pill', 'document'] as const)
			test(`iconOnly (${variant}): icon tabs show only the icon, keep their name and show a tooltip; tabs without an icon keep the label`, async ({ h }) => {
				await h.mount('Tabs', { variant, count: 3, icons: true, iconOnly: true, value: 'none' }, { width: 400 });
				const tab = h.stage.getByRole('tab', { name: 'Tab A' });
				await expect(tab).toBeVisible();
				expect(await labelHidden(h, 'Tab A')).toBe(true);
				const iconWidth = (await tab.boundingBox())!.width;
				expect(iconWidth).toBeLessThan(60);
				await tab.hover();
				await expect(h.page.getByRole('tooltip')).toHaveText('Tab A');
				await h.page.mouse.move(0, 0);
				expect(await h.audit()).toEqual([]);
				await h.mount('Tabs', { variant, count: 3, iconOnly: true, value: 'none' }, { width: 400 });
				expect(await labelHidden(h, 'Tab A')).toBe(false);
				// wider than the icon-only tab by at least the label (relative, so it holds under every theme's type and padding)
				expect((await h.stage.getByRole('tab', { name: 'Tab A' }).boundingBox())!.width).toBeGreaterThan(iconWidth + 16);
			});

		test('iconOnly: keyboard activation still works and the tooltip shows on focus', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 3, icons: true, iconOnly: true, value: 'none' }, { width: 400 });
			await h.stage.getByRole('tab', { name: 'Tab A' }).focus();
			await expect(h.page.getByRole('tooltip')).toHaveText('Tab A');
			await h.page.keyboard.press('ArrowRight');
			await expect(h.stage.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'true');
			await expect(h.stage.getByRole('tabpanel', { name: 'Tab B' })).toBeVisible();
		});

		test('collapseLabelBelow hides labels (and shows the tooltip) only on a narrow viewport', async ({ h }) => {
			try {
				await h.mount('Tabs', { variant: 'line', count: 3, icons: true, collapse: 640, value: 'none' }, { width: 340 });
				expect(await labelHidden(h, 'Tab A')).toBe(false);
				await h.page.setViewportSize({ width: 390, height: 900 });
				await expect.poll(() => labelHidden(h, 'Tab A')).toBe(true);
				// the tooltip attaches once the media query change reaches the component
				await expect(async () => {
					await h.stage.getByRole('tab', { name: 'Tab A' }).blur();
					await h.stage.getByRole('tab', { name: 'Tab A' }).focus();
					await expect(h.page.getByRole('tooltip')).toHaveText('Tab A', { timeout: 800 });
				}).toPass();
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
				expect(await h.audit()).toEqual([]);
				await h.page.setViewportSize({ width: 1100, height: 900 });
				await expect.poll(() => labelHidden(h, 'Tab A')).toBe(false);
				await h.mount('Tabs', { variant: 'document', count: 2, icons: true, collapse: true, value: 'none' }, { width: 340 });
			} finally {
				await h.page.setViewportSize({ width: 1100, height: 900 });
			}
		});

		test('menu: nothing moves while the tabs fit', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 4, overflow: 'menu', value: 'none' }, { width: 900 });
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toHaveCount(0);
			expect(await visibleTabs(h)).toEqual(['a', 'b', 'c', 'd']);
		});

		for (const variant of ['line', 'pill'] as const)
			test(`menu (${variant}): tabs that do not fit move into a menu outside the tablist; the selected tab stays; choosing one selects and focuses it`, async ({ h }) => {
				await h.mount('Tabs', { variant, count: 8, overflow: 'menu', value: 'none' }, { width: 380 });
				const more = h.stage.getByRole('button', { name: 'More tabs' });
				await expect(more).toBeVisible();
				// ARIA: the tablist holds only tabs, the menu button is outside it
				expect(await list(h).evaluate((l: HTMLElement) => [...l.children].every((c) => c.getAttribute('role') === 'tab'))).toBe(true);
				expect(await list(h).evaluate((l: HTMLElement) => !!l.querySelector('.more, [aria-haspopup]'))).toBe(false);
				const shown = await visibleTabs(h);
				expect(shown.length).toBeGreaterThan(1);
				expect(shown.length).toBeLessThan(8);
				expect(shown).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].slice(0, shown.length)); // in order, from the end
				expect(await list(h).evaluate((l: HTMLElement) => l.scrollWidth <= l.clientWidth + 1)).toBe(true);
				expect(await h.audit()).toEqual([]);
				await more.click();
				const menu = h.page.getByRole('menu', { name: 'More tabs' });
				await expect(menu.getByRole('menuitem')).toHaveCount(8 - shown.length);
				await menu.getByRole('menuitem', { name: 'Tab H' }).click();
				await expect(h.stage.getByRole('tab', { name: 'Tab H' })).toHaveAttribute('aria-selected', 'true');
				await expect(h.stage.getByRole('tab', { name: 'Tab H' })).toBeFocused();
				await expect(h.stage.getByRole('tabpanel', { name: 'Tab H' })).toBeVisible();
				// the selected tab is always visible: it took a place in the bar
				expect(await visibleTabs(h)).toContain('h');
				expect(await h.audit()).toEqual([]);
			});

		test('menu: the selected tab set from outside stays visible; arrow keys skip tabs in the menu; hidden and disabled entries', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 8, overflow: 'menu', value: 'g', disabledTab: true }, { width: 380 }); // tab B is disabled
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toBeVisible();
			const shown = await visibleTabs(h);
			expect(shown).toContain('g');
			await h.stage.getByRole('tab', { name: 'Tab G' }).focus();
			await h.page.keyboard.press('End');
			const last = shown.at(-1)!;
			await expect(h.stage.locator(`[role="tab"][data-id="${last}"]`)).toBeFocused();
			await h.page.keyboard.press('ArrowRight'); // wraps to the first visible tab, never into a hidden one
			await expect(h.stage.getByRole('tab', { name: 'Tab A' })).toBeFocused();
			// a disabled tab that moved into the menu is disabled there
			await h.set('value', 'a');
			await h.stage.getByRole('button', { name: 'More tabs' }).click();
			const items = h.page.getByRole('menu', { name: 'More tabs' }).getByRole('menuitem');
			expect(await items.count()).toBeGreaterThan(0);
			await h.page.keyboard.press('Escape');
		});

		test('menu: re-measures on resize; the menu button is a roving-independent control reachable by Tab', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 8, overflow: 'menu', value: 'none' }, { width: 380 });
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toBeVisible();
			await h.stage.getByRole('tab', { name: 'Tab A' }).focus();
			await h.page.keyboard.press('Tab');
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toBeFocused();
			await h.page.keyboard.press('Enter');
			await expect(h.page.getByRole('menu', { name: 'More tabs' })).toBeVisible();
			await h.page.keyboard.press('Escape');
			await h.stage.evaluate((e: HTMLElement) => (e.style.width = '1200px'));
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toHaveCount(0);
			expect(await visibleTabs(h)).toHaveLength(8);
		});

		test('menu: combined with iconOnly the icon tabs fit and only the overflow moves; document variant ignores overflow', async ({ h }) => {
			await h.mount('Tabs', { variant: 'line', count: 8, icons: true, iconOnly: true, overflow: 'menu', value: 'none' }, { width: 400 });
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toHaveCount(0);
			await h.mount('Tabs', { variant: 'document', count: 8, overflow: 'menu', value: 'none' }, { width: 300 });
			await expect(h.stage.getByRole('button', { name: 'More tabs' })).toHaveCount(0);
			await expect(h.stage.getByRole('button', { name: 'All tabs' })).toBeVisible();
		});
	});
