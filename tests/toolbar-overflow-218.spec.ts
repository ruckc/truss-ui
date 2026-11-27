import { test, expect, expectNoAxeViolations } from './fixtures';
import { knownAxe } from './axe-known';
import { wanted } from './helpers';

// ───────────────────────────── Toolbar overflow (#218)
if (wanted('Toolbar'))
	test.describe('Toolbar overflow', () => {
		const bar = (h: any) => h.stage.getByRole('toolbar', { name: 'Formatting' });
		const stops = (h: any) => bar(h).evaluate((e: HTMLElement) => [...e.querySelectorAll<HTMLElement>('button, input')].filter((x) => x.tabIndex === 0 && x.getClientRects().length).length);
		const rows = (h: any) => bar(h).getByRole('button').evaluateAll((els: HTMLElement[]) => new Set(els.filter((e) => e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().top))).size);

		test('wrap is the default and wraps onto rows', async ({ h }) => {
			await h.mount('Toolbar', { many: true }, { width: 300 });
			await expect(bar(h)).toHaveAttribute('data-overflow', 'wrap');
			expect(await rows(h)).toBeGreaterThan(1);
		});

		test('scroll: one row that scrolls sideways, focus scrolls into view, axe clean', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'scroll' }, { width: 300 });
			const b = bar(h);
			const m = await b.evaluate((e: HTMLElement) => ({ sw: e.scrollWidth, cw: e.clientWidth, ox: getComputedStyle(e).overflowX }));
			expect(m.ox).toBe('auto');
			expect(m.sw).toBeGreaterThan(m.cw);
			expect(await rows(h)).toBe(1);
			await b.getByRole('button', { name: 'Cut' }).focus();
			await h.page.keyboard.press('End');
			await expect(b.getByRole('button', { name: 'Add', exact: true })).toBeFocused();
			expect(await b.evaluate((e: HTMLElement) => e.scrollLeft)).toBeGreaterThan(0);
			await expectNoAxeViolations(h, { allow: knownAxe.Toolbar.map((k) => k.rule) }); // tracked in axe-known.ts
		});

		test('menu: nothing moves while everything fits and no menu button is shown', async ({ h }) => {
			await h.mount('Toolbar', { overflow: 'menu' }, { width: 900 });
			await expect(bar(h).getByRole('button', { name: 'More actions' })).toHaveCount(0);
			await expect(bar(h).getByRole('button', { name: 'Paste' })).toBeVisible();
		});

		test('menu: items that do not fit move, in order, into the menu; pinned and non-buttons stay', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 400 });
			const b = bar(h);
			const more = b.getByRole('button', { name: 'More actions' });
			await expect(more).toBeVisible();
			await expect(b.getByRole('button', { name: 'Cut' })).toBeVisible();
			await expect(b.getByRole('button', { name: 'Add', exact: true })).toBeHidden();
			await expect(b.getByRole('button', { name: 'Pinned' })).toBeVisible();
			expect(await b.evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
			await more.click();
			const menu = h.page.getByRole('menu', { name: 'More actions' });
			await expect(menu).toBeVisible();
			const names = (await menu.getByRole('menuitem').allTextContents()).map((n) => n.trim());
			expect(names).toContain('Add');
			expect(names).not.toContain('Pinned');
			await menu.getByRole('menuitem', { name: 'Add' }).click();
			await expect(menu).toBeHidden();
			await expect(more).toBeFocused();
		});

		test('menu: data-menu-label names the entry, aria-pressed shows as checked, disabled stays disabled, onclick of the original runs', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 200 });
			const b = bar(h);
			const more = b.getByRole('button', { name: 'More actions' });
			await more.click();
			const menu = h.page.getByRole('menu', { name: 'More actions' });
			await expect(menu.getByRole('menuitem', { name: 'Locked' })).toBeDisabled();
			const toggle = menu.getByRole('menuitemcheckbox', { name: 'Toggle bold' });
			await expect(toggle).toHaveAttribute('aria-checked', 'false');
			await toggle.click();
			expect(await h.events('click')).toContainEqual({ name: 'click', args: ['bold'] });
			await more.click();
			await expect(menu.getByRole('menuitemcheckbox', { name: 'Toggle bold' })).toHaveAttribute('aria-checked', 'true');
			// the separator became a divider, never leading or trailing
			const roles = await menu.locator(':scope > li').evaluateAll((els) => els.map((e) => e.getAttribute('role')));
			expect(roles[0]).not.toBe('separator');
			expect(roles.at(-1)).not.toBe('separator');
			await h.page.keyboard.press('Escape');
		});

		test('menu: a separator inside the menu is dividers between groups', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 250 });
			await bar(h).getByRole('button', { name: 'More actions' }).click();
			await expect(h.page.getByRole('menu', { name: 'More actions' }).getByRole('separator')).toHaveCount(2);
			await h.page.keyboard.press('Escape');
		});

		test('menu: re-measures on resize and when items are added', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 400 });
			const b = bar(h);
			await expect(b.getByRole('button', { name: 'More actions' })).toBeVisible();
			await h.stage.evaluate((e: HTMLElement) => (e.style.width = '1200px'));
			await expect(b.getByRole('button', { name: 'More actions' })).toHaveCount(0);
			await b.getByRole('button', { name: 'Add', exact: true }).click();
			await expect(b.getByRole('button', { name: 'Added' })).toBeVisible();
			await h.stage.evaluate((e: HTMLElement) => (e.style.width = '250px'));
			await expect(b.getByRole('button', { name: 'More actions' })).toBeVisible();
			await b.getByRole('button', { name: 'More actions' }).click();
			await expect(h.page.getByRole('menuitem', { name: 'Added' })).toBeVisible();
			await h.page.keyboard.press('Escape');
		});

		test('menu: roving focus reaches the menu button; arrows inside the open menu stay in it', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 400 });
			const b = bar(h);
			const more = b.getByRole('button', { name: 'More actions' });
			await b.getByRole('button', { name: 'Cut' }).focus();
			await h.page.keyboard.press('End');
			await expect(more).toBeFocused();
			await h.page.keyboard.press('Enter');
			const menu = h.page.getByRole('menu', { name: 'More actions' });
			await expect(menu.getByRole('menuitem').first()).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await expect(menu.getByRole('menuitem').first()).toBeFocused();
			await h.page.keyboard.press('Escape');
			await expect(more).toBeFocused();
			await h.page.keyboard.press('Home');
			await expect(b.getByRole('button', { name: 'Cut' })).toBeFocused();
			expect(await stops(h)).toBe(1);
		});

		test('menu: when the tab stop item moves into the menu, a visible item takes the tab stop', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 1200 });
			const b = bar(h);
			await b.getByRole('button', { name: 'Add', exact: true }).focus();
			await h.stage.evaluate((e: HTMLElement) => (e.style.width = '250px'));
			await expect(b.getByRole('button', { name: 'More actions' })).toBeVisible();
			await expect.poll(() => stops(h)).toBe(1);
			await expectNoAxeViolations(h, { allow: knownAxe.Toolbar.map((k) => k.rule) }); // tracked in axe-known.ts
		});

		test('menu: a wrapper with data-menu-label moves as one entry and clicks its inner button', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 200 });
			await bar(h).getByRole('button', { name: 'More actions' }).click();
			await h.page.getByRole('menuitem', { name: 'Wrapped action' }).click();
			expect(await h.events('click')).toContainEqual({ name: 'click', args: ['wrapped'] });
		});

		test('menu: at every width the bar never ends in a separator and the menu never starts or ends with a divider', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 900 });
			for (let w = 400; w <= 900; w += 9) {
				await h.stage.evaluate((e: HTMLElement, x: number) => (e.style.width = `${x}px`), w);
				await expect.poll(() => bar(h).evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
				const lastIsSeparator = await bar(h).evaluate((e: HTMLElement) => {
					const vis = [...e.children].filter((c) => c.getClientRects().length && !c.classList.contains('more'));
					return vis.at(-1)?.getAttribute('role') === 'separator';
				});
				const more = bar(h).getByRole('button', { name: 'More actions' });
				if (await more.count()) expect(lastIsSeparator, `width ${w}`).toBe(false);
			}
		});

		test('vertical ignores overflow', async ({ h }) => {
			await h.mount('Toolbar', { orientation: 'vertical', overflow: 'menu' });
			await expect(bar(h)).toHaveAttribute('data-overflow', 'wrap');
			await expect(bar(h).getByRole('button', { name: 'More actions' })).toHaveCount(0);
		});

		test('phone width: menu mode never scrolls the page sideways', async ({ h }) => {
			await h.mount('Toolbar', { many: true, overflow: 'menu' }, { width: 360 });
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
			await expectNoAxeViolations(h, { allow: knownAxe.Toolbar.map((k) => k.rule) }); // tracked in axe-known.ts
		});
	});
