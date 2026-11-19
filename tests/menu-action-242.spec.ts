import type { Browser } from '@playwright/test';
import { test, expect } from './fixtures';
import type { Harness } from './fixtures';
import { wanted } from './helpers';

// ───────────────────────────── MenuItem secondary action (#242)
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const names = async (h: Harness, ev: string) => (await h.events(ev)).map((e: any) => e.args[0]);

if (wanted('Menu'))
	test.describe('MenuItem action', () => {
		const menu = (h: Harness) => h.page.getByRole('menu', { name: 'Chats' });
		const item = (h: Harness, n: string) => menu(h).getByRole('menuitem', { name: n, exact: true });
		const act = (h: Harness, n: string) => menu(h).getByRole('menuitem', { name: `Archive, ${n}`, exact: true });
		const open = async (h: Harness, props = {}) => { await h.mount('MenuAction', props); await h.stage.getByTestId('mb').click(); await expect(menu(h)).toBeVisible(); };

		test('is a sibling menu item named "Archive, <row>": the row keeps its own name and nothing is nested', async ({ h }) => {
			await open(h);
			await expect(item(h, 'Weekly headcount')).toBeVisible();
			await expect(act(h, 'Weekly headcount')).toHaveCount(1);
			const nested = await menu(h).evaluate((m) => [...m.querySelectorAll('[role=menuitem] button, [role=menuitem] [role=menuitem], button button')].length);
			expect(nested).toBe(0);
			expect(await act(h, 'Budget review').evaluate((e) => e.parentElement!.tagName + ':' + (e.parentElement!.getAttribute('role')))).toBe('LI:none');
			expect(await h.audit()).toEqual([]);
		});

		test('is hidden at rest and revealed on row hover and on focus, and the row does not get wider', async ({ h }) => {
			await open(h);
			await h.page.mouse.move(0, 0);
			const a = act(h, 'Budget review');
			const row = item(h, 'Budget review');
			await expect(a).toHaveCSS('opacity', '0');
			const w = (await row.boundingBox())!.width;
			await row.hover();
			await expect(a).toHaveCSS('opacity', '1');
			await h.page.mouse.move(0, 0);
			await expect(a).toHaveCSS('opacity', '0');
			await h.page.keyboard.press('ArrowDown');
			await expect(row).toBeFocused();
			await expect(a).toHaveCSS('opacity', '1');
			expect((await row.boundingBox())!.width).toBe(w);
			// the meta is not covered by the action
			const m = (await menu(h).getByText('3h ago').nth(1).boundingBox())!;
			const b = (await a.boundingBox())!;
			expect(m.x + m.width).toBeLessThanOrEqual(b.x);
		});

		test('is always visible on a coarse pointer, and a tap on it runs the action without selecting the row', async ({ browser }: { browser: Browser }) => {
			const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } });
			const page = await ctx.newPage();
			await page.goto(`${base}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate(() => (window as any).__h.mount('MenuAction', {}, {}));
			expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			await page.locator('#stage').getByTestId('mb').tap();
			const m = page.getByRole('menu', { name: 'Chats' });
			await expect(m.getByRole('menuitem', { name: 'Archive, Roadmap', exact: true })).toHaveCSS('opacity', '1');
			const box = (await m.getByRole('menuitem', { name: 'Archive, Roadmap', exact: true }).boundingBox())!;
			expect(box.width).toBeGreaterThanOrEqual(32);
			await m.getByRole('menuitem', { name: 'Archive, Roadmap', exact: true }).tap();
			const ev = await page.evaluate(() => (window as any).__h.state().events.map((e: any) => e.name + ':' + e.args[0]));
			expect(ev).toEqual(['archive:Roadmap']);
			await ctx.close();
		});

		test('clicking it runs the action and does not select the row; the menu stays open and focus moves to the next row', async ({ h }) => {
			await open(h);
			await act(h, 'Weekly headcount').click();
			expect(await names(h, 'archive')).toEqual(['Weekly headcount']);
			expect(await names(h, 'select')).toEqual([]);
			await expect(menu(h)).toBeVisible();
			await expect(menu(h).getByRole('menuitem', { name: 'Weekly headcount', exact: true })).toHaveCount(0);
			await expect(item(h, 'Budget review')).toBeFocused();
			await act(h, 'Roadmap').click(); // several rows in one visit
			await act(h, 'Budget review').click();
			await expect(h.stage.getByTestId('state')).toHaveText('');
			await expect(menu(h)).toBeHidden(); // nothing left to focus: the menu closes
			expect(await names(h, 'select')).toEqual([]);
		});

		test('keepOpen: false closes the menu and returns focus to the trigger', async ({ h }) => {
			await open(h, { keepOpen: false });
			await act(h, 'Budget review').click();
			await expect(menu(h)).toBeHidden();
			await expect(h.stage.getByTestId('mb')).toBeFocused();
			expect(await names(h, 'archive')).toEqual(['Budget review']);
		});

		test('keyboard: ArrowRight reaches the action, ArrowLeft returns, Enter runs it, arrows keep the roving focus', async ({ h }) => {
			await h.mount('MenuAction', {});
			await h.stage.getByTestId('mb').focus();
			await h.page.keyboard.press('Enter');
			await expect(item(h, 'Weekly headcount')).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await expect(act(h, 'Weekly headcount')).toBeFocused();
			await h.page.keyboard.press('ArrowRight'); // nothing further right
			await expect(act(h, 'Weekly headcount')).toBeFocused();
			await h.page.keyboard.press('ArrowLeft');
			await expect(item(h, 'Weekly headcount')).toBeFocused();
			await expect(menu(h)).toBeVisible(); // ArrowLeft in the root menu does not close it
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowDown'); // leaves from the action to the next row
			await expect(item(h, 'Budget review')).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('Enter');
			expect(await names(h, 'archive')).toEqual(['Budget review']);
			expect(await names(h, 'select')).toEqual([]);
			await expect(item(h, 'Roadmap')).toBeFocused();
			await h.page.keyboard.press('ArrowRight');
			await h.page.keyboard.press('ArrowUp');
			await expect(item(h, 'Weekly headcount')).toBeFocused();
			await h.page.keyboard.press('Escape');
			await expect(menu(h)).toBeHidden();
		});

		test('keyboard: Delete and Backspace on a row run its action', async ({ h }) => {
			await h.mount('MenuAction', {});
			await h.stage.getByTestId('mb').focus();
			await h.page.keyboard.press('Enter');
			await h.page.keyboard.press('Delete');
			await expect(item(h, 'Budget review')).toBeFocused();
			await h.page.keyboard.press('Backspace');
			expect(await names(h, 'archive')).toEqual(['Weekly headcount', 'Budget review']);
			await expect(item(h, 'Roadmap')).toBeFocused();
			expect(await h.audit()).toEqual([]);
		});

		test('works in a context menu', async ({ h }) => {
			await h.mount('MenuAction', {});
			await h.stage.getByTestId('ctx-target').click({ button: 'right' });
			await expect(menu(h)).toBeVisible();
			await act(h, 'Roadmap').click();
			await expect(menu(h)).toBeVisible();
			expect(await names(h, 'archive')).toEqual(['Roadmap']);
			expect(await names(h, 'select')).toEqual([]);
			await h.page.keyboard.press('Escape');
		});

		test('works in a plain Menu; not rendered on a disabled item or one with a submenu; danger tints it', async ({ h }) => {
			await h.mount('MenuAction', {});
			const m = h.stage.getByTestId('plain').getByRole('menu', { name: 'Plain' });
			await expect(m.getByRole('menuitem', { name: /^Archive, / })).toHaveCount(0);
			await expect(m.getByRole('menuitem', { name: 'Remove, Danger', exact: true })).toHaveCount(1);
			const danger = await m.getByRole('menuitem', { name: 'Remove, Danger', exact: true }).evaluate((e) => getComputedStyle(e).color);
			const probe = await m.evaluate((e) => { const d = document.createElement('i'); d.style.color = 'var(--tr-danger)'; e.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
			expect(danger).toBe(probe);
			await m.getByRole('menuitem', { name: 'Remove, Danger', exact: true }).click();
			expect(await names(h, 'archive')).toEqual(['Danger']);
			expect(await h.audit()).toEqual([]);
		});
	});
