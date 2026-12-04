import { test, expect, formatAxe } from './fixtures';
import type { Harness } from './fixtures';

// #347: opt-in `peekOnHover`: a collapsed sidebar shows its expanded content as an overlay above `main`, without reflowing `main`.

const FAST = { open: 40, close: 40 };
const rail = (h: Harness) => h.stage.locator('div.sb');
const overlay = (h: Harness) => h.stage.locator('div.peek');
const shell = (h: Harness) => h.stage.locator('.shell');
/** Let the opening fade and slide finish before measuring. */
const settled = (h: Harness, sel: string) => h.stage.locator(sel).evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));
const mainWidth = (h: Harness) => h.stage.locator('main').evaluate((m) => m.getBoundingClientRect().width);

/** Rest the pointer on the rail's background, below its items. */
async function hoverRail(h: Harness, sel = 'div.sb') {
	const b = (await h.stage.locator(sel).first().boundingBox())!;
	await h.page.mouse.move(b.x + b.width / 2, Math.min(b.y + 300, b.y + b.height - 60));
}

test.describe('Shell peekOnHover', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
		await h.page.setViewportSize({ width: 1100, height: 900 });
		await h.page.emulateMedia({ reducedMotion: null });
		await h.page.evaluate(() => document.documentElement.removeAttribute('dir'));
	});

	test('off by default: hovering the collapsed rail does nothing', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekDelays: FAST } });
		await hoverRail(h);
		await h.settle(200);
		await expect(overlay(h)).toHaveCount(0);
		await expect(shell(h)).toHaveAttribute('data-peeking', 'false');
	});

	test('hover opens after the open delay, over main, without reflowing it; leaving closes after the close delay', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 300, close: 300 } } });
		const w0 = await mainWidth(h);
		const railBox = (await rail(h).boundingBox())!;
		await hoverRail(h);
		await h.settle(120);
		await expect(overlay(h)).toHaveCount(0);
		await expect(overlay(h)).toBeVisible();
		await expect(shell(h)).toHaveAttribute('data-peeking', 'true');
		expect(await mainWidth(h)).toBe(w0);
		await settled(h, 'div.peek');
		// not clipped by .sb's overflow: visible, wider than the rail, same top and height, at the rail's start edge, elevated
		const ob = (await overlay(h).boundingBox())!;
		expect(ob.width).toBeGreaterThan(railBox.width + 100);
		expect(Math.abs(ob.y - railBox.y)).toBeLessThan(1);
		expect(Math.abs(ob.height - railBox.height)).toBeLessThan(1);
		expect(Math.abs(ob.x - railBox.x)).toBeLessThan(1);
		expect(await overlay(h).evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
		expect(await overlay(h).evaluate((e) => e.matches(':popover-open'))).toBe(true);
		await expect(overlay(h).getByText('Docs')).toBeVisible();
		await expect(rail(h)).toHaveAttribute('inert', '');
		// leave: still open shortly after, closed after the delay
		await h.page.mouse.move(700, 300);
		await h.settle(120);
		await expect(overlay(h)).toBeVisible();
		await expect(overlay(h)).toHaveCount(0);
		await expect(rail(h)).not.toHaveAttribute('inert');
		expect(await mainWidth(h)).toBe(w0);
		// leaving the rail before the open delay cancels the peek
		await hoverRail(h);
		await h.page.mouse.move(700, 300);
		await h.settle(400);
		await expect(overlay(h)).toHaveCount(0);
		// coming back into the overlay before the close delay keeps it open
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		const b = (await overlay(h).boundingBox())!;
		await h.page.mouse.move(b.x + b.width + 20, b.y + 100);
		await h.page.mouse.move(b.x + b.width - 20, b.y + 100);
		await h.settle(400);
		await expect(overlay(h)).toBeVisible();
	});

	test('keyboard: Tab into the rail opens it at once, focus on the matching item, rail inert; Escape closes and restores focus', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 5000, close: 40 } } });
		await h.stage.getByRole('button', { name: 'Toggle theme' }).focus();
		await h.page.keyboard.press('Tab');
		await expect(overlay(h)).toBeVisible();
		await expect(rail(h)).toHaveAttribute('inert', '');
		const home = overlay(h).getByRole('button', { name: 'Home' });
		await expect(home).toBeFocused();
		// Tab moves on within the overlay
		await h.page.keyboard.press('Tab');
		await expect(overlay(h).getByRole('button', { name: 'Docs' })).toBeFocused();
		// the pointer passing through does not close it while the keyboard is in it
		await hoverRail(h);
		await h.page.mouse.move(700, 300);
		await h.settle(150);
		await expect(overlay(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(overlay(h)).toHaveCount(0);
		await expect(rail(h).locator('[data-peek-id="docs"]')).toBeFocused();
		// moving within the rail does not reopen it
		await h.page.keyboard.press('Shift+Tab');
		await expect(rail(h).locator('[data-peek-id="home"]')).toBeFocused();
		await expect(overlay(h)).toHaveCount(0);
		// focus leaving the overlay closes it
		await h.page.keyboard.press('Shift+Tab');
		await h.page.keyboard.press('Tab');
		await expect(overlay(h)).toBeVisible();
		await h.page.keyboard.press('Shift+Tab');
		await expect(overlay(h)).toHaveCount(0);
		await expect(h.stage.getByRole('button', { name: 'Toggle theme' })).toBeFocused();
	});

	test('focus matches by href; Enter on a link closes it and returns focus to the rail', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: FAST, hrefs: true } });
		await h.stage.getByRole('button', { name: 'Toggle theme' }).focus();
		await h.page.keyboard.press('Tab');
		await h.page.keyboard.press('Tab');
		await expect(overlay(h).locator('a[href="#docs"]')).toBeFocused();
		await h.page.keyboard.press('Enter');
		await expect(overlay(h)).toHaveCount(0);
		await expect(rail(h).locator('a[href="#docs"]')).toBeFocused();
		await expect(h.stage.locator('div.sb [aria-current="page"]')).toHaveAttribute('href', '#docs');
	});

	test('an outside press closes it', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 } } });
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		await h.stage.getByTestId('content').click();
		await expect(overlay(h)).toHaveCount(0);
	});

	test('clicking an item activates it and closes the peek, which does not reopen under the pointer', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 } } });
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		await overlay(h).getByRole('button', { name: 'Docs' }).click({ position: { x: 20, y: 10 } }); // over the rail's column
		await expect(overlay(h)).toHaveCount(0);
		await expect(rail(h).locator('[data-peek-id="docs"]')).toHaveAttribute('aria-current', 'page');
		await h.page.mouse.move(40, 300, { steps: 3 }); // still over the rail
		await h.settle(200);
		await expect(overlay(h)).toHaveCount(0);
		// once the pointer has left, hovering opens it again
		await h.page.mouse.move(700, 300);
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		// a disclosure button does not close it; the overlay's Expand button pins the sidebar open
		await overlay(h).getByRole('button', { name: 'Expand sidebar' }).click();
		await expect(overlay(h)).toHaveCount(0);
		await expect(rail(h).locator('nav.sb')).toHaveAttribute('data-collapsed', 'false');
	});

	test('a touch tap on the rail background opens it; a tap on a rail item keeps its own action', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 40 } } });
		const tap = (sel: string) => h.stage.locator(sel).evaluate((el) => {
			const r = el.getBoundingClientRect();
			const at = { bubbles: true, cancelable: true, composed: true, clientX: r.x + r.width / 2, clientY: el.matches('.sb') ? r.y + 300 : r.y + r.height / 2, pointerType: 'touch', isPrimary: true, pointerId: 7 };
			const t = el.matches('.sb') ? el.querySelector('nav.sb > ul')! : el;
			for (const type of ['pointerover', 'pointerenter', 'pointerdown', 'pointerup']) t.dispatchEvent(new PointerEvent(type, at));
			t.dispatchEvent(new PointerEvent('click', at));
			for (const type of ['pointerout', 'pointerleave']) t.dispatchEvent(new PointerEvent(type, at));
		});
		await tap('div.sb [data-peek-id="docs"]');
		await h.settle(150);
		await expect(overlay(h)).toHaveCount(0);
		await expect(h.stage.locator('div.sb [data-peek-id="docs"]')).toHaveAttribute('aria-current', 'page');
		await tap('div.sb');
		await expect(overlay(h)).toBeVisible();
		await h.settle(150); // the touch pointerleave does not close it
		await expect(overlay(h)).toBeVisible();
	});

	test('the snippet gets { collapsed, peeking }', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: FAST } });
		const railApi = rail(h).getByTestId('sb-api');
		await expect(railApi).toHaveAttribute('data-collapsed', 'true');
		await expect(railApi).toHaveAttribute('data-peeking', 'false');
		await hoverRail(h);
		const peekApi = overlay(h).getByTestId('sb-api');
		await expect(peekApi).toHaveAttribute('data-collapsed', 'false');
		await expect(peekApi).toHaveAttribute('data-peeking', 'true');
		await expect(railApi).toHaveAttribute('data-peeking', 'false');
	});

	test('right-to-left: the overlay opens from the rail on the right', async ({ h }) => {
		await h.page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: FAST, sidebarSide: 'start' } });
		const rb = (await rail(h).boundingBox())!;
		expect(rb.x).toBeGreaterThan(500);
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		await settled(h, 'div.peek');
		const ob = (await overlay(h).boundingBox())!;
		expect(Math.abs(ob.x + ob.width - (rb.x + rb.width))).toBeLessThan(1);
		expect(ob.x).toBeLessThan(rb.x);
	});

	test('reduced motion: no animation; otherwise it fades in', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: FAST } });
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		expect(await overlay(h).evaluate((e) => getComputedStyle(e).animationName)).not.toBe('none');
		await h.page.mouse.move(700, 300);
		await expect(overlay(h)).toHaveCount(0);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		const m = await overlay(h).evaluate((e) => ({ name: getComputedStyle(e).animationName, transition: getComputedStyle(e).transitionDuration, running: e.getAnimations({ subtree: true }).length }));
		expect(m.name).toBe('none');
		expect(m.transition).toBe('0s');
		expect(m.running).toBe(0);
	});

	test('drawer mode below the breakpoint is unaffected', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true, narrow: true }, { props: { peekOnHover: true, peekDelays: FAST } });
		await expect(rail(h)).toHaveCount(0);
		await h.page.mouse.move(20, 300);
		await h.settle(150);
		await expect(h.page.locator('.peek')).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).click();
		const drawer = h.page.getByRole('dialog', { name: 'Navigation' });
		await expect(drawer).toBeVisible();
		await expect(drawer.getByTestId('sb-api')).toHaveAttribute('data-peeking', 'false');
		await expect(drawer.getByRole('button', { name: 'Docs' })).toBeVisible();
		await h.page.mouse.move(150, 300);
		await h.settle(150);
		await expect(h.page.locator('.peek')).toHaveCount(0);
	});

	test('narrowing below the breakpoint while peeking closes it', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 }, breakpoint: 700 } });
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		await h.page.setViewportSize({ width: 650, height: 900 });
		await expect(h.page.locator('.peek')).toHaveCount(0);
		await expect(shell(h)).toHaveAttribute('data-peeking', 'false');
	});

	test('default delays; Escape with focus elsewhere just closes; touch moves over the overlay do not close it', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true } });
		await hoverRail(h);
		await h.settle(60);
		await expect(overlay(h)).toHaveCount(0); // 150 ms by default
		await expect(overlay(h)).toBeVisible();
		await overlay(h).evaluate((el) => { for (const type of ['pointerenter', 'pointerleave']) el.dispatchEvent(new PointerEvent(type, { pointerType: 'touch' })); });
		await h.settle(450); // a touch leave does not start the close delay
		await expect(overlay(h)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(overlay(h)).toHaveCount(0);
		await expect(h.page.locator('body')).toBeFocused();
		await h.page.mouse.move(700, 300);
		await hoverRail(h);
		await expect(overlay(h)).toBeVisible();
		await h.page.mouse.move(700, 300);
		await h.settle(150);
		await expect(overlay(h)).toBeVisible(); // 300 ms by default
		await expect(overlay(h)).toHaveCount(0);
	});

	test('a mouse click on a rail item does not open it; expanding the sidebar during the open delay cancels it', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: { open: 400, close: 40 } } });
		await rail(h).locator('[data-peek-id="docs"]').click();
		await expect(rail(h).locator('[data-peek-id="docs"]')).toHaveAttribute('aria-current', 'page');
		await h.page.mouse.move(700, 300);
		await h.settle(500);
		await expect(overlay(h)).toHaveCount(0);
		await hoverRail(h);
		await h.stage.getByRole('button', { name: 'Toggle navigation' }).press('Enter');
		await expect(rail(h).locator('nav.sb')).toHaveAttribute('data-collapsed', 'false');
		await h.settle(500);
		await expect(overlay(h)).toHaveCount(0);
		await expect(shell(h)).toHaveAttribute('data-peeking', 'false');
	});

	test('axe clean while peeking', async ({ h }) => {
		await h.mount('Shell', { sidebarCollapsed: true }, { props: { peekOnHover: true, peekDelays: FAST } });
		await h.stage.getByRole('button', { name: 'Toggle theme' }).focus();
		await h.page.keyboard.press('Tab');
		await expect(overlay(h)).toBeVisible();
		const v = await h.axe();
		expect(v, formatAxe(v)).toEqual([]);
	});

	test('AppShell passes peekOnHover and peekDelays through', async ({ h }) => {
		await h.mount('AppShell', {}, { props: { sidebar: true, sidebarCollapsed: true, peekOnHover: true, peekDelays: FAST } });
		const r = h.stage.locator('div.sb');
		const w0 = await mainWidth(h);
		const b = (await r.boundingBox())!;
		await h.page.mouse.move(b.x + b.width / 2, b.y + 250);
		const peek = h.stage.locator('div.peek');
		await expect(peek).toBeVisible();
		await expect(peek.getByTestId('toggle-sidebar')).toHaveAttribute('data-peeking', 'true');
		await expect(peek.getByTestId('toggle-sidebar')).toHaveText('Toggle');
		expect(await mainWidth(h)).toBe(w0);
		await h.page.mouse.move(700, 300);
		await expect(peek).toHaveCount(0);
		// keyboard into custom content: matched by position, else the first item; Escape returns by position
		await h.stage.getByTestId('toast').focus();
		await h.page.keyboard.press('Shift+Tab'); // onto the rail's last item, which the overlay does not have
		await expect(peek).toBeVisible();
		await expect(peek.getByTestId('toggle-sidebar')).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(peek).toHaveCount(0);
		await expect(r.getByTestId('toggle-sidebar')).toBeFocused();
		// off by default
		await h.mount('AppShell', {}, { props: { sidebar: true, sidebarCollapsed: true, peekDelays: FAST } });
		await h.page.mouse.move(b.x + b.width / 2, b.y + 250);
		await h.settle(150);
		await expect(h.stage.locator('div.peek')).toHaveCount(0);
	});
});

test.describe('Sidebar peekOnHover', () => {
	test.afterEach(async ({ h }) => {
		await h.page.mouse.move(1090, 890);
	});

	test('a standalone collapsed Sidebar peeks too: hover, keyboard by item, Escape, outside press', async ({ h }) => {
		await h.mount('Sidebar', { collapsed: true, children: true, headings: true }, { props: { peekOnHover: true, peekDelays: FAST } });
		const railNav = h.stage.locator('nav.sb:not(.peek)');
		const peek = h.stage.locator('nav.peek');
		const w0 = (await railNav.boundingBox())!.width;
		await hoverRail(h, 'nav.sb');
		await expect(peek).toBeVisible();
		await expect(railNav).toHaveAttribute('data-peeking', 'true');
		await expect(railNav).toHaveAttribute('inert', '');
		expect((await railNav.boundingBox())!.width).toBe(w0);
		expect((await peek.boundingBox())!.width).toBeGreaterThan(w0 + 100);
		await expect(peek.getByText('Child 1')).toBeHidden(); // the group is closed
		await h.page.mouse.move(700, 300);
		await expect(peek).toHaveCount(0);
		// keyboard: the same item by id
		await h.stage.locator('nav.sb [data-peek-id="b"]').focus();
		await h.page.keyboard.press('Shift+Tab');
		await expect(peek).toBeVisible();
		await expect(peek.locator('[data-peek-id="a"]')).toBeFocused();
		await h.page.keyboard.press('Tab');
		await h.page.keyboard.press('Tab');
		await expect(peek.locator('[data-peek-id="g"]')).toBeFocused();
		// a disclosure keeps it open and the ids stay unique
		await h.page.keyboard.press('Enter');
		await expect(peek.getByText('Child 1')).toBeVisible();
		await expect(peek).toBeVisible();
		const dupes = await h.page.evaluate(() => { const ids = [...document.querySelectorAll('[id]')].map((e) => e.id); return ids.filter((x, i) => ids.indexOf(x) !== i); });
		expect(dupes).toEqual([]);
		await h.page.keyboard.press('Escape');
		await expect(peek).toHaveCount(0);
		await expect(railNav.locator('[data-peek-id="g"]')).toBeFocused();
		// outside press
		await hoverRail(h, 'nav.sb');
		await expect(peek).toBeVisible();
		await h.page.mouse.click(700, 300);
		await expect(peek).toHaveCount(0);
	});

	test('off by default, and not when expanded', async ({ h }) => {
		await h.mount('Sidebar', { collapsed: true }, { props: { peekDelays: FAST } });
		await hoverRail(h, 'nav.sb');
		await h.settle(150);
		await expect(h.stage.locator('nav.peek')).toHaveCount(0);
		await h.mount('Sidebar', { collapsed: false }, { props: { peekOnHover: true, peekDelays: FAST } });
		await hoverRail(h, 'nav.sb');
		await h.settle(150);
		await expect(h.stage.locator('nav.peek')).toHaveCount(0);
	});

	test('clicking an item closes it; axe clean while peeking', async ({ h }) => {
		await h.mount('Sidebar', { collapsed: true, shortcut: true, badges: true }, { props: { peekOnHover: true, peekDelays: { open: 40, close: 5000 } } });
		await hoverRail(h, 'nav.sb');
		const peek = h.stage.locator('nav.peek');
		await expect(peek).toBeVisible();
		const v = await h.axe();
		expect(v, formatAxe(v)).toEqual([]);
		await peek.getByRole('button', { name: 'Bravo' }).click();
		await expect(peek).toHaveCount(0);
		await expect(h.stage.locator('nav.sb [data-peek-id="b"]')).toHaveAttribute('aria-current', 'page');
	});
});
