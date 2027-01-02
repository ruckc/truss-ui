import type { Locator } from '@playwright/test';
import { test, expect } from './fixtures';

// #463: follow-ups to #455 (Left in a third level, hover after a wheel scroll, diagonal moves into a submenu, a third level over the first).
type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator) => (await l.boundingBox())!;
/** The surface a menu sits in (the ContextMenu's box, the submenu's box). */
const surface = (m: Locator) => m.locator('xpath=..');
/** The area two boxes share, ignoring `tuck` px of sideways overlap (a submenu sits a few px inside its parent's edge). */
const shared = (a: Box, b: Box, tuck = 4) => Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) - tuck) * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

test.describe('Menu follow-ups (#463)', () => {
	test('ArrowLeft in a third level goes back one level at a time', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'subs' });
		await h.page.getByTestId('mb').focus();
		await h.page.keyboard.press('Enter');
		const item = (name: string) => h.page.getByRole('menuitem', { name, exact: true });
		await expect(item('Sort')).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(item('Export')).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(item('Export option 1')).toBeFocused();
		await h.page.keyboard.press('End');
		await expect(item('Format')).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		await expect(item('CSV')).toBeFocused();
		// Left from level 3: back to its row in level 2, which stays open
		await h.page.keyboard.press('ArrowLeft');
		await expect(item('Format')).toBeFocused();
		await expect(h.page.getByRole('menu', { name: 'Format' })).toHaveCount(0);
		await expect(h.page.getByRole('menu', { name: 'Export' })).toBeVisible();
		// Left again: level 1
		await h.page.keyboard.press('ArrowLeft');
		await expect(item('Export')).toBeFocused();
		await expect(h.page.getByRole('menu', { name: 'Export' })).toHaveCount(0);
		await expect(h.page.getByRole('menu', { name: 'More actions' })).toBeVisible();
	});

	test('after a wheel scroll, moving the mouse within the row now under it opens its submenu; touch and pen moves do not', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 420 });
		await h.mount('MenuHeight', { mode: 'longsubs', count: 30 });
		await h.page.getByTestId('mb').click();
		const m = h.page.getByRole('menu', { name: 'Long' });
		await expect(m).toBeVisible();
		expect(await m.evaluate((el) => el.scrollHeight > el.clientHeight + 1)).toBe(true);
		const r3 = await box(h.page.getByRole('menuitem', { name: 'Row 3', exact: true }));
		const x = r3.x + 20, y = r3.y + r3.height / 2;
		await h.page.mouse.move(x, y);
		await expect(h.page.getByRole('menu', { name: 'Row 3' })).toBeVisible();
		await h.page.mouse.wheel(0, 90);
		await expect.poll(() => m.evaluate((el) => el.scrollTop)).toBeGreaterThan(30);
		// the scroll closed Row 3's submenu; whichever row is under the pointer now opens at the next move within it
		await expect(h.page.getByRole('menu', { name: 'Row 3' })).toHaveCount(0);
		const under = await h.page.evaluate(([px, py]) => document.elementFromPoint(px, py)!.closest('[role="menuitem"]')!.textContent!.trim(), [x, y]);
		expect(under).not.toBe('Row 3');
		await h.page.mouse.move(x + 3, y);
		await expect(h.page.getByRole('menu', { name: under })).toBeVisible();
		// touch and pen: a move over another row opens nothing (#455: their pointerenter comes with the tap, which opens on click)
		await h.page.keyboard.press('Escape');
		await h.page.getByTestId('mb').click();
		await expect(m).toBeVisible();
		for (const pointerType of ['touch', 'pen']) {
			const opened = await h.page.evaluate(async (type) => {
				const row = [...document.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent!.trim() === 'Row 2')!;
				const r = row.getBoundingClientRect();
				const opts = { bubbles: true, pointerType: type, clientX: r.x + 20, clientY: r.y + r.height / 2, isPrimary: true };
				row.closest('li')!.dispatchEvent(new PointerEvent('pointerenter', { ...opts, bubbles: false }));
				row.dispatchEvent(new PointerEvent('pointermove', opts));
				row.dispatchEvent(new PointerEvent('pointermove', { ...opts, clientX: opts.clientX + 5 }));
				await new Promise(requestAnimationFrame);
				return row.getAttribute('aria-expanded');
			}, pointerType);
			expect(opened, pointerType).toBe('false');
		}
	});

	test('a diagonal move from a row into its submenu crosses the next row without opening it', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'ctxsubs', x: 100, y: 100 });
		await h.page.getByTestId('open').click();
		const sort = await box(h.page.getByRole('menuitem', { name: 'Sort', exact: true }));
		const group = await box(h.page.getByRole('menuitem', { name: 'Group', exact: true }));
		await h.page.mouse.move(sort.x + sort.width - 60, sort.y + sort.height / 2);
		const sub = h.page.getByRole('menu', { name: 'Sort' });
		await expect(sub).toBeVisible();
		const target = h.page.getByRole('menuitem', { name: 'Sort option 3' });
		const t = await box(target);
		const s = await box(surface(sub));
		expect(s.x, 'the submenu opens to the right').toBeGreaterThan(sort.x + sort.width - 4);
		// the straight line to the third option crosses the Group row inside the first menu
		const from = { x: sort.x + sort.width - 60, y: sort.y + sort.height / 2 }, to = { x: t.x + 30, y: t.y + t.height / 2 };
		const at = (f: number) => ({ x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f });
		const crosses = Array.from({ length: 21 }, (_, k) => at(k / 20)).some((p) => p.y > group.y + 2 && p.y < group.y + group.height - 2 && p.x < group.x + group.width - 2);
		expect(crosses, 'the path crosses the Group row').toBe(true);
		// a longer wait than the 300/120 ms defaults, so the steps of one move on a busy runner still fall inside it (the geometry is what is tested)
		await h.lib('menuFit.setMenuAim', 3000, 1500);
		try {
			await h.page.mouse.move(to.x, to.y, { steps: 20 });
		} finally {
			await h.lib('menuFit.setMenuAim', 300, 120);
		}
		await expect(sub).toBeVisible();
		await expect(h.page.getByRole('menu', { name: 'Group' })).toHaveCount(0);
		expect(await h.page.evaluate(([px, py]) => document.elementFromPoint(px, py)!.closest('[role="menuitem"]')!.textContent!.trim(), [to.x, to.y])).toBe('Sort option 3');
		// resting on the submenu keeps it; the pointer reached it, so nothing is waiting to open
		await h.page.waitForTimeout(400);
		await expect(sub).toBeVisible();
		await expect(h.page.getByRole('menu', { name: 'Group' })).toHaveCount(0);
		await target.click();
		expect((await h.events('Sort-3')).length).toBe(1);
	});

	test('a move down the first menu (not towards the submenu) opens the next row at once, and a pause on a crossed row opens it', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'ctxsubs', x: 100, y: 100 });
		await h.page.getByTestId('open').click();
		const sort = await box(h.page.getByRole('menuitem', { name: 'Sort', exact: true }));
		const group = await box(h.page.getByRole('menuitem', { name: 'Group', exact: true }));
		await h.page.mouse.move(sort.x + 20, sort.y + sort.height / 2);
		await expect(h.page.getByRole('menu', { name: 'Sort' })).toBeVisible();
		// straight down: Group opens
		await h.page.mouse.move(sort.x + 20, group.y + group.height / 2, { steps: 5 });
		await expect(h.page.getByRole('menu', { name: 'Group' })).toBeVisible();
		await expect(h.page.getByRole('menu', { name: 'Sort' })).toHaveCount(0);
		// heading towards Group's submenu but stopping on the Color row: Color opens once the pointer rests
		const color = await box(h.page.getByRole('menuitem', { name: 'Color', exact: true }));
		await h.page.mouse.move(group.x + group.width - 40, color.y + 4, { steps: 5 });
		await expect(h.page.getByRole('menu', { name: 'Color' })).toBeVisible();
		await expect(h.page.getByRole('menu', { name: 'Group' })).toHaveCount(0);
	});

	test('a third level with no room beside its parent does not open back over the first menu when another position avoids it', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'ctxsubs', x: 812, y: 100, deep: true });
		await h.page.getByTestId('open').click();
		const hover = async (name: string) => { const b = await box(h.page.getByRole('menuitem', { name, exact: true })); await h.page.mouse.move(b.x + 10, b.y + b.height / 2); };
		await hover('Export');
		await expect(h.page.getByRole('menu', { name: 'Export' })).toBeVisible();
		await hover('Format');
		const l3m = h.page.getByRole('menu', { name: 'Format' });
		await expect(l3m).toBeVisible();
		const l1 = await box(surface(h.page.getByRole('menu', { name: 'Row actions' })));
		const l2 = await box(surface(h.page.getByRole('menu', { name: 'Export' })));
		const l3 = await box(surface(l3m));
		expect(l2.x, 'level 2 opens to the right of level 1').toBeGreaterThan(l1.x + l1.width - 6);
		// level 3 fits neither beside level 2 on the right nor clear of level 1 on the left: it is shifted over level 2 instead of covering level 1
		expect(shared(l3, l1), 'level 3 covers none of level 1').toBe(0);
		expect(l3.x).toBeGreaterThanOrEqual(0);
		expect(l3.x + l3.width).toBeLessThanOrEqual(1280);
		// the row that opened it keeps its label visible, and level 3 works
		const fmt = await box(h.page.getByRole('menuitem', { name: 'Format', exact: true }));
		expect(l3.x, 'the Format label stays visible').toBeGreaterThan(fmt.x + 60);
		await l3m.getByRole('menuitem', { name: 'JSON' }).click();
		expect((await h.events('JSON')).length).toBe(1);
	});
});
