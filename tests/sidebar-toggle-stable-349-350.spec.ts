import { test, expect, formatAxe } from './fixtures';
import type { Harness } from './fixtures';

// #349: AppShell `navToggle="always"`: the start-of-bar toggle also collapses and expands the docked sidebar.

const FAST = { open: 40, close: 40 };
const toggle = (h: Harness) => h.stage.getByTestId('nav-toggle');
const navSb = (h: Harness) => h.stage.locator('div.sb nav.sb');

/** Rest the pointer on the rail's background, below its items. */
async function hoverRail(h: Harness, sel: string) {
	const b = (await h.stage.locator(sel).first().boundingBox())!;
	await h.page.mouse.move(b.x + b.width / 2, Math.min(b.y + 300, b.y + b.height - 60));
}

test.describe('AppShell navToggle="always" (#349)', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
		await h.page.setViewportSize({ width: 1100, height: 900 });
	});

	test('docked: before the brand, collapses and expands the sidebar, aria-expanded / aria-controls / names follow', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, navToggle: 'always' } });
		const t = toggle(h);
		await expect(t).toBeVisible();
		const order = await h.stage.locator('header.tr-app-bar').evaluate((hd) => [hd.querySelector('button, a')!.getAttribute('data-testid'), !!(hd.querySelector('[data-testid="nav-toggle"]')!.compareDocumentPosition(hd.querySelector('a.brand')!) & Node.DOCUMENT_POSITION_FOLLOWING)]);
		expect(order).toEqual(['nav-toggle', true]);
		await expect(t).toHaveAccessibleName('Collapse navigation');
		await expect(t).toHaveAttribute('aria-expanded', 'true');
		// aria-controls names the sidebar region, which holds the Sidebar
		const id = (await t.getAttribute('aria-controls'))!;
		expect(id).toBeTruthy();
		const region = h.page.locator(`[id="${id}"]`);
		await expect(region).toHaveCount(1);
		await expect(region).toHaveClass(/\bsb\b/);
		await expect(region.locator('nav.sb')).toHaveCount(1);
		await t.click();
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'true');
		await expect(h.stage.getByTestId('bound')).toContainText('|true|false|');
		await expect(t).toHaveAttribute('aria-expanded', 'false');
		await expect(t).toHaveAccessibleName('Expand navigation');
		await expect(t).toHaveAttribute('aria-controls', id);
		// the keyboard works the same; the drawer never opens above the breakpoint
		await t.press('Enter');
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'false');
		await expect(h.stage.getByTestId('bound')).toContainText('|false|false|');
		await expect(t).toHaveAccessibleName('Collapse navigation');
		await expect(h.page.getByRole('dialog', { name: 'Navigation' })).toHaveCount(0);
	});

	test('narrow: the same button is the drawer toggle as before; widening switches it back', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, navToggle: 'always' } });
		await h.page.setViewportSize({ width: 600, height: 900 });
		const t = toggle(h);
		await expect(t).toBeVisible();
		await expect(t).toHaveAccessibleName('Navigation menu');
		await expect(t).toHaveAttribute('aria-expanded', 'false');
		await expect(t).not.toHaveAttribute('aria-controls');
		await t.click();
		const drawer = h.page.getByRole('dialog', { name: 'Navigation' });
		await expect(drawer).toBeVisible();
		await expect(t).toHaveAttribute('aria-expanded', 'true');
		await expect.poll(async () => (await drawer.boundingBox())!.x).toBe(0);
		await h.page.keyboard.press('Escape');
		await expect(drawer).toBeHidden();
		await expect(t).toBeFocused();
		await expect(h.stage.getByTestId('bound')).toContainText('|false|false|'); // sidebarCollapsed untouched
		await h.page.setViewportSize({ width: 1100, height: 900 });
		await expect(t).toHaveAccessibleName('Collapse navigation');
		await expect(t).toHaveAttribute('aria-expanded', 'true');
	});

	test('navToggle={true} is unchanged: hidden when docked, the drawer toggle when narrow', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, navToggle: true } });
		await expect(toggle(h)).toBeHidden();
		await h.page.setViewportSize({ width: 600, height: 900 });
		await expect(toggle(h)).toBeVisible();
		await expect(toggle(h)).toHaveAccessibleName('Navigation menu');
		await expect(toggle(h)).not.toHaveAttribute('aria-controls');
	});

	test('French labels', async ({ h }) => {
		await h.mount('AppShell', { labels: true }, { props: { sidebarItems: true, navToggle: 'always' } });
		await expect(toggle(h)).toHaveAccessibleName('Réduire la navigation');
		await toggle(h).click();
		await expect(toggle(h)).toHaveAccessibleName('Développer la navigation');
		await h.page.setViewportSize({ width: 600, height: 900 });
		await expect(toggle(h)).toHaveAccessibleName('Menu de navigation');
	});

	test('with the Sidebar\'s own button hidden (collapsible={false}) the toggle is the only control', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, sidebarCollapsible: false, navToggle: 'always' } });
		await expect(navSb(h).locator('button.collapse')).toHaveCount(0);
		await toggle(h).click();
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'true');
	});

	test('peek: expanding from the toggle closes the peek; collapsing under the pointer does not open one until it leaves the rail', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, sidebarCollapsed: true, navToggle: 'always', peekOnHover: true, peekDelays: { open: 40, close: 5000 } } });
		const peek = h.stage.locator('div.peek');
		await hoverRail(h, 'div.sb');
		await expect(peek).toBeVisible();
		// by keyboard (no outside press): the toggle expands, the peek closes
		await toggle(h).press('Enter');
		await expect(peek).toHaveCount(0);
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'false');
		// with the mouse: the press outside closes it and the click expands
		await toggle(h).press('Enter');
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'true');
		await h.page.mouse.move(700, 300);
		await hoverRail(h, 'div.sb');
		await expect(peek).toBeVisible();
		await toggle(h).click();
		await expect(peek).toHaveCount(0);
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'false');
		// collapse by keyboard with the pointer resting on the sidebar where the rail will be: no peek while it stays there
		await h.page.mouse.move(28, 300);
		await toggle(h).press('Enter');
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'true');
		await h.page.mouse.move(30, 310, { steps: 3 });
		await h.settle(250);
		await expect(peek).toHaveCount(0);
		// once the pointer has left, hovering opens it again
		await h.page.mouse.move(700, 300);
		await hoverRail(h, 'div.sb');
		await expect(peek).toBeVisible();
	});

	test('axe clean, expanded and collapsed', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebarItems: true, navToggle: 'always' } });
		let v = await h.axe({ allow: ['label-content-name-mismatch'] });
		expect(v, formatAxe(v)).toEqual([]);
		await toggle(h).click();
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'true');
		v = await h.axe({ allow: ['label-content-name-mismatch'] });
		expect(v, formatAxe(v)).toEqual([]);
	});
});
