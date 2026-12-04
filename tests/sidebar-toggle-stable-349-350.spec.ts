import { test, expect, formatAxe } from './fixtures';
import type { Harness } from './fixtures';
import type { Locator } from '@playwright/test';

// #349: AppShell `navToggle="always"`: the start-of-bar toggle also collapses and expands the docked sidebar.
// #350: Sidebar item icons keep their x and y collapsed, expanded and in the #347 peek overlay (and custom Shell content can do the same).

const FAST = { open: 40, close: 40 };
const toggle = (h: Harness) => h.stage.getByTestId('nav-toggle');
const navSb = (h: Harness) => h.stage.locator('div.sb nav.sb');

/** Wait for running transitions and animations (the width transition, the peek's slide) under `el`. */
const settled = (l: Locator) => l.evaluate((e) => Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))));

type Box = { id: string; x: number; y: number; w: number };
/** The icon box of every item (rows with `data-peek-id`) under `scope`, in viewport px. */
async function icons(scope: Locator): Promise<Box[]> {
	await settled(scope);
	return scope.evaluate((el) =>
		[...el.querySelectorAll('[data-peek-id]')].map((i) => {
			const r = i.querySelector('.ic, .tr-sidebar-icon')!.getBoundingClientRect();
			return { id: i.getAttribute('data-peek-id')!, x: r.x, y: r.y, w: r.width };
		})
	);
}
function same(a: Box[], b: Box[], what: string) {
	expect(b.map((x) => x.id), what).toEqual(a.map((x) => x.id));
	for (let i = 0; i < a.length; i++) {
		expect(Math.abs(a[i].x - b[i].x), `${what}: ${a[i].id} x ${a[i].x} vs ${b[i].x}`).toBeLessThanOrEqual(0.5);
		expect(Math.abs(a[i].y - b[i].y), `${what}: ${a[i].id} y ${a[i].y} vs ${b[i].y}`).toBeLessThanOrEqual(0.5);
		expect(a[i].w).toBe(b[i].w);
	}
}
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

test.describe('Sidebar icons keep their place (#350)', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
		await h.page.evaluate(() => document.documentElement.removeAttribute('dir'));
	});

	for (const dir of ['ltr', 'rtl'] as const) {
		test(`standalone Sidebar with headings, a group, badges and shortcuts: collapsed = peek = expanded (${dir})`, async ({ h }) => {
			if (dir === 'rtl') await h.page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
			await h.mount('Sidebar', { collapsed: true, headings: true, children: true, badges: true, shortcut: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 } } });
			const rail = h.stage.locator('nav.sb:not(.peek)');
			const railBox = (await rail.boundingBox())!;
			const collapsed = await icons(rail);
			expect(collapsed.length).toBe(4); // a, b, g and the collapse button
			// the icon sits at the inset from the rail's inline-start edge (18px), the rail is inset * 2 + the icon box (56px)
			expect(railBox.width).toBe(56);
			const inset = dir === 'ltr' ? collapsed[0].x - railBox.x : railBox.x + railBox.width - (collapsed[0].x + collapsed[0].w);
			expect(inset).toBe(18);
			await hoverRail(h, 'nav.sb');
			const peek = h.stage.locator('nav.peek');
			await expect(peek).toBeVisible();
			await settled(peek);
			const pb = (await peek.boundingBox())!;
			// the overlay's start edge is the rail's
			if (dir === 'ltr') expect(Math.abs(pb.x - railBox.x)).toBeLessThanOrEqual(0.5);
			else expect(Math.abs(pb.x + pb.width - (railBox.x + railBox.width))).toBeLessThanOrEqual(0.5);
			same(collapsed, await icons(peek), 'peek');
			await h.page.keyboard.press('Escape');
			await expect(peek).toHaveCount(0);
			await h.set('collapsed', false);
			await expect(rail).toHaveAttribute('data-collapsed', 'false');
			same(collapsed, await icons(rail), 'expanded');
		});
	}

	test('in a Shell, with two headings and a group: rail = peek = expanded, the overlay starts at the rail', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 }, groups: true } });
		const region = h.stage.locator('div.sb');
		const rb = (await region.boundingBox())!;
		const collapsed = await icons(region);
		expect(collapsed.map((b) => b.id)).toEqual(['home', 'docs', 'grp', 'cog', 'tr-collapse']);
		await hoverRail(h, 'div.sb');
		const peek = h.stage.locator('div.peek');
		await expect(peek).toBeVisible();
		await settled(peek);
		const pb = (await peek.boundingBox())!;
		expect(Math.abs(pb.x - rb.x)).toBeLessThanOrEqual(0.5);
		expect(Math.abs(pb.y - rb.y)).toBeLessThanOrEqual(0.5);
		same(collapsed, await icons(peek), 'peek');
		await h.page.keyboard.press('Escape');
		await h.page.mouse.move(700, 300);
		await expect(peek).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'false');
		same(collapsed, await icons(region), 'expanded');
	});

	test('a floating-chrome theme (tactile) keeps them too', async ({ h }) => {
		await h.trussTheme('tactile');
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 }, groups: true } });
		const region = h.stage.locator('div.sb');
		const collapsed = await icons(region);
		await hoverRail(h, 'div.sb');
		const peek = h.stage.locator('div.peek');
		await expect(peek).toBeVisible();
		same(collapsed, await icons(peek), 'peek');
		await h.page.keyboard.press('Escape');
		await h.page.mouse.move(700, 300);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		await expect(navSb(h)).toHaveAttribute('data-collapsed', 'false');
		same(collapsed, await icons(region), 'expanded');
	});

	test('custom Shell sidebar content with the .tr-sidebar-* utilities lines up with Sidebar', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 }, custom: true } });
		const region = h.stage.locator('div.sb');
		const rb = (await region.boundingBox())!;
		expect(rb.width).toBe(56);
		const collapsed = await icons(region);
		expect(collapsed.map((b) => b.id)).toEqual(['home', 'docs']);
		expect(collapsed[0].x - rb.x).toBe(18);
		expect(collapsed[0].w).toBe(20);
		await hoverRail(h, 'div.sb');
		const peek = h.stage.locator('div.peek');
		await expect(peek).toBeVisible();
		same(collapsed, await icons(peek), 'peek');
		await h.page.keyboard.press('Escape');
		await h.page.mouse.move(700, 300);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		await expect(h.stage.getByTestId('sb-api')).toHaveAttribute('data-collapsed', 'false');
		same(collapsed, await icons(region), 'expanded');
		// the same place as an item-based Sidebar's icons
		await h.mount('Shell', { sidebarCollapsed: true }, {});
		const sb = await icons(h.stage.locator('div.sb'));
		expect(sb[0].x).toBe(collapsed[0].x);
	});

	test('axe clean: collapsed rail with a hidden heading, and expanded', async ({ h }) => {
		await h.mount('Sidebar', { collapsed: true, headings: true, children: true });
		let v = await h.axe();
		expect(v, formatAxe(v)).toEqual([]);
		await expect(h.stage.getByText('Main')).toBeHidden(); // the heading keeps its box in the rail, its text hidden (and not exposed)
		await h.set('collapsed', false);
		await expect(h.stage.getByText('Main')).toBeVisible();
		v = await h.axe();
		expect(v, formatAxe(v)).toEqual([]);
	});
});
