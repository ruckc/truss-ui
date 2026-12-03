import { test, expect } from './fixtures';

// #297: at ~820px the last nav item ran into the actions slot (a Button with a count badge). The nav now yields
// (the items move into the menu drawer) before it can touch the actions.
const NAMES = ['Dashboard', 'Orders', 'Products', 'Customers', 'Reports'];
const WIDTHS = [600, 650, 700, 750, 800, 820, 850, 900, 950, 1000, 1100, 1200, 1300];

for (const menuAlign of ['center', 'end'] as const) {
	test.describe(`Navbar nav vs actions (menuAlign ${menuAlign})`, () => {
		for (const width of WIDTHS) {
			test(`${width}px: the nav never overlaps the actions and every item stays reachable`, async ({ h }) => {
				await h.page.setViewportSize({ width, height: 700 });
				await h.mount('NavbarOverlap', { collapseBelow: 560, menuAlign }, { width });
				const ab = (await h.stage.getByTestId('actions').boundingBox())!;
				const visible: string[] = [];
				let right = 0;
				for (const n of NAMES) {
					const l = h.stage.getByRole('link', { name: n });
					if (await l.isVisible()) {
						visible.push(n);
						const b = (await l.boundingBox())!;
						right = Math.max(right, b.x + b.width);
						const hit = b.x < ab.x + ab.width && b.x + b.width > ab.x && b.y < ab.y + ab.height && b.y + b.height > ab.y;
						expect(hit, `${n} intersects the actions at ${width}px`).toBe(false);
					}
				}
				if (visible.length) expect(right).toBeLessThanOrEqual(ab.x - 4);
				if (visible.length === NAMES.length) return;
				// not in the bar: all of them are in the menu drawer behind the menu button
				expect(visible).toEqual([]);
				await h.stage.getByRole('button', { name: 'Menu' }).click();
				for (const n of NAMES) await expect(h.page.getByRole('dialog').getByRole('link', { name: n })).toBeVisible();
			});
		}
	});
}

test('the nav comes back when the bar widens again, and the drawer closes', async ({ h }) => {
	await h.page.setViewportSize({ width: 1100, height: 700 });
	await h.mount('NavbarOverlap', { collapseBelow: 560 }, { width: 650 });
	await expect(h.stage.getByRole('link', { name: 'Orders' })).toBeHidden();
	await h.stage.getByRole('button', { name: 'Menu' }).click();
	await expect(h.page.getByRole('dialog')).toBeVisible();
	await h.page.evaluate(() => ((document.querySelector('#stage') as HTMLElement).style.width = '1100px'));
	await expect(h.stage.getByRole('link', { name: 'Orders' })).toBeVisible();
	await expect(h.stage.getByRole('button', { name: 'Menu' })).toBeHidden();
	await expect(h.page.getByRole('dialog')).toHaveCount(0);
});
