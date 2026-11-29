import type { Browser, CDPSession, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #304: ContextMenu long-press (touch), imperative open(x, y) / close(), onopen(e) => entries, viewport clamping with submenus.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const menu = (p: Page) => p.getByRole('menu', { name: 'Map location' });

/** A synthetic touch long-press on `sel` (the shared page has no touch screen): pointerdown, hold `ms`, pointerup, then the click that follows. */
async function press(p: Page, sel: string, o: { ms?: number; drift?: number; x?: number; y?: number } = {}) {
	await p.locator(sel).evaluate(async (el, { ms, drift, x, y }) => {
		const r = el.getBoundingClientRect();
		const cx = x ?? r.left + 40, cy = y ?? r.top + 40;
		const ev = (type: string, dx = 0) => new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', isPrimary: true, pointerId: 7, clientX: cx + dx, clientY: cy });
		el.dispatchEvent(ev('pointerdown'));
		if (drift) el.dispatchEvent(ev('pointermove', drift));
		await new Promise((res) => setTimeout(res, ms));
		el.dispatchEvent(ev('pointerup', drift));
		(el as any).__clicked = !el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: cx, clientY: cy }));
	}, { ms: o.ms ?? 600, drift: o.drift ?? 0, x: o.x, y: o.y });
}

test.describe('ContextMenu (#304)', () => {
	test('right-click passes the point, the target and the event to onopen, whose entries replace items', async ({ h }) => {
		await h.mount('ContextMenuApi');
		const map = h.page.getByTestId('inner');
		const b = (await map.boundingBox())!;
		await map.click({ button: 'right', position: { x: 5, y: 5 } });
		await expect(menu(h.page)).toBeVisible();
		await expect(h.page.getByTestId('last')).toHaveText(`mouse ${Math.round(b.x + 5)},${Math.round(b.y + 5)} inner norect contextmenu`);
		await expect(menu(h.page).getByRole('menuitem', { name: 'Copy coordinates' })).toBeVisible();
		await expect(menu(h.page).getByRole('menuitem', { name: 'Static item' })).toHaveCount(0);
		// the menu sits at the point
		const m = (await h.page.locator('.pop').boundingBox())!;
		expect(Math.round(m.x)).toBe(Math.round(b.x + 5));
		expect(Math.round(m.y)).toBe(Math.round(b.y + 5));
		await expect(menu(h.page).getByRole('menuitem').first()).toBeFocused();
		expect(await h.axe({ include: 'page' })).toEqual([]);
		await h.page.keyboard.press('Escape');
		await expect(menu(h.page)).toHaveCount(0);
		expect((await h.events('close')).length).toBe(1);
	});

	test('onopen returning nothing shows items; returning [] opens nothing', async ({ h }) => {
		await h.mount('ContextMenuApi', { dynamic: false });
		await h.page.getByTestId('inner').click({ button: 'right' });
		await expect(menu(h.page).getByRole('menuitem', { name: 'Static item' })).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.mount('ContextMenuApi', { empty: true });
		await h.page.getByTestId('inner').click({ button: 'right' });
		expect((await h.events('open')).length).toBe(1);
		await expect(menu(h.page)).toHaveCount(0);
		// no items and no entries from onopen: nothing to open
		await h.mount('ContextMenuApi', { dynamic: false, noItems: true });
		await h.page.getByTestId('inner').click({ button: 'right' });
		expect((await h.events('open')).length).toBe(1);
		await expect(menu(h.page)).toHaveCount(0);
	});

	test('the keyboard opens at the focused element with its rect; Escape returns focus to it', async ({ h }) => {
		await h.mount('ContextMenuApi');
		const f = h.page.getByTestId('focusable');
		await f.focus();
		await h.page.keyboard.press('Shift+F10');
		await expect(menu(h.page)).toBeVisible();
		await expect(h.page.getByTestId('last')).toContainText('keyboard');
		await expect(h.page.getByTestId('last')).toContainText('focusable rect keydown');
		await h.page.keyboard.press('Escape');
		await expect(f).toBeFocused();
		await h.page.keyboard.press('ContextMenu');
		await expect(menu(h.page)).toBeVisible();
		// choosing an item closes and returns focus too
		await menu(h.page).getByRole('menuitem', { name: 'Copy coordinates' }).click();
		await expect(menu(h.page)).toHaveCount(0);
		expect((await h.events('copy')).length).toBe(1);
		await expect(f).toBeFocused();
	});

	test('with nothing focused, focus returns to the focusable element that was pressed', async ({ h }) => {
		await h.mount('ContextMenuApi');
		await h.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
		await h.page.getByTestId('focusable').dispatchEvent('contextmenu', { clientX: 30, clientY: 30 });
		await expect(menu(h.page)).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByTestId('focusable')).toBeFocused();
	});

	test('open(x, y) clamps to the viewport, passes the target, and close() returns focus', async ({ h }) => {
		await h.mount('ContextMenuApi');
		const opener = h.page.getByTestId('api-open');
		await opener.click();
		await expect(menu(h.page)).toBeVisible();
		await expect(h.page.getByTestId('last')).toContainText('api');
		await expect(h.page.getByTestId('last')).toContainText('api-open norect noevent');
		const vp = h.page.viewportSize()!;
		const m = (await h.page.locator('.pop').boundingBox())!;
		expect(Math.round(m.x + m.width)).toBe(vp.width - 4);
		expect(Math.round(m.y + m.height)).toBe(vp.height - 4);
		// a submenu at the right edge opens to the left of its item, and at the bottom grows upward
		await menu(h.page).getByRole('menuitem', { name: 'More' }).hover();
		const sub = h.page.locator('.sub').first();
		await expect(sub).toHaveAttribute('data-flip-x', 'true');
		await expect(sub).toHaveAttribute('data-flip-y', 'true');
		const s = (await sub.boundingBox())!, li = (await menu(h.page).getByRole('menuitem', { name: 'More' }).boundingBox())!;
		expect(s.x + s.width).toBeLessThanOrEqual(li.x);
		expect(s.y + s.height).toBeLessThanOrEqual(vp.height);
		await h.page.getByTestId('api-close').click();
		await expect(menu(h.page)).toHaveCount(0);
		await expect(opener).toBeFocused();
		// close() when closed does nothing
		await h.page.getByTestId('api-close').click();
		expect((await h.events('close')).length).toBe(1);
	});

	test('open() near the corner keeps a 4px margin and submenus open to the right', async ({ h }) => {
		await h.mount('ContextMenuApi');
		await h.page.getByTestId('api-open-near').click();
		const m = (await h.page.locator('.pop').boundingBox())!;
		expect(Math.round(m.x)).toBe(20);
		await menu(h.page).getByRole('menuitem', { name: 'More' }).hover();
		await expect(h.page.locator('.sub').first()).not.toHaveAttribute('data-flip-x');
		// a press outside, a scroll or leaving the window closes it
		await h.page.mouse.click(500, 500);
		await expect(menu(h.page)).toHaveCount(0);
		await h.page.getByTestId('api-open-near').click();
		await h.page.evaluate(() => window.dispatchEvent(new Event('scroll')));
		await expect(menu(h.page)).toHaveCount(0);
		await h.page.getByTestId('api-open-near').click();
		await h.page.evaluate(() => window.dispatchEvent(new Event('blur')));
		await expect(menu(h.page)).toHaveCount(0);
	});

	test('a touch long-press opens at the finger and swallows the following click; a drift or a short tap does not', async ({ h }) => {
		await h.mount('ContextMenuApi');
		await press(h.page, '[data-testid="map"]', { ms: 200 });
		await expect(menu(h.page)).toHaveCount(0);
		await press(h.page, '[data-testid="map"]', { drift: 30 });
		await expect(menu(h.page)).toHaveCount(0);
		await press(h.page, '[data-testid="map"]');
		await expect(menu(h.page)).toBeVisible();
		await expect(h.page.getByTestId('last')).toContainText('touch');
		await expect(h.page.getByTestId('last')).toContainText('map norect pointerdown');
		expect(await h.page.getByTestId('map').evaluate((e) => (e as any).__clicked)).toBe(true);
		// the press marker lingers briefly after the lift (the shared long-press timing), then clears; the menu stays
		await expect(h.page.locator('[data-tr-pressing]')).toHaveCount(0, { timeout: 3000 });
		await expect(menu(h.page)).toBeVisible();
		// the contextmenu Android fires for the same press does not open it a second time
		await h.page.getByTestId('map').evaluate((el) => {
			el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 9, clientX: 50, clientY: 50 }));
			el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 50, clientY: 50 }));
			el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch', isPrimary: true, pointerId: 9 }));
		});
		expect((await h.events('open')).length).toBe(1);
	});

	test('a link entry with onselect runs it on a plain click; a modified click keeps the link and still closes', async ({ h }) => {
		await h.mount('ContextMenuApi');
		await h.page.getByTestId('inner').click({ button: 'right' });
		await menu(h.page).getByRole('menuitem', { name: 'Directions to here (opens in new tab)' }).click();
		expect((await h.events('directions')).length).toBe(1);
		await expect(menu(h.page)).toHaveCount(0);
		await h.page.getByTestId('inner').click({ button: 'right' });
		const link = menu(h.page).getByRole('menuitem', { name: 'Directions to here (opens in new tab)' });
		// the browser would open a tab for Ctrl+click: stop it at the window, after the menu has seen the click
		const prevented = await link.evaluate((a) => {
			const stop = (e: Event) => e.preventDefault();
			window.addEventListener('click', stop);
			const ev = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
			a.dispatchEvent(ev);
			window.removeEventListener('click', stop);
			return ev.defaultPrevented;
		});
		expect(prevented).toBe(true);
		expect((await h.events('directions')).length).toBe(1);
		await expect(menu(h.page)).toHaveCount(0);
	});

	test('translated labels name the menu', async ({ h }) => {
		await h.mount('ContextMenu', { labels: true });
		await h.stage.getByTestId('ctx-target').click({ button: 'right' });
		await expect(h.page.getByRole('menu', { name: 'Menu contextuel' })).toBeVisible();
	});

	test('longPress takes a time in ms, and is off when false', async ({ h }) => {
		await h.mount('ContextMenuApi', { longPress: 900 });
		await press(h.page, '[data-testid="map"]', { ms: 600 });
		await expect(menu(h.page)).toHaveCount(0);
		await press(h.page, '[data-testid="map"]', { ms: 1000 });
		await expect(menu(h.page)).toBeVisible();
		await h.mount('ContextMenuApi', { longPress: false });
		await press(h.page, '[data-testid="map"]');
		await expect(menu(h.page)).toHaveCount(0);
	});
});

async function phone(browser: Browser) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	const cdp = await ctx.newCDPSession(page);
	await page.evaluate(() => (window as any).__h.mount('ContextMenuApi', {}, {}));
	return { ctx, page, cdp };
}
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchEnd', x?: number, y?: number) =>
	cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x!, y: y! }] });

test('a real touch long-press opens the menu on a phone (#304)', async ({ browser }) => {
	const { ctx, page, cdp } = await phone(browser);
	const b = (await page.getByTestId('map').boundingBox())!;
	await touch(cdp, 'touchStart', b.x + 60, b.y + 60);
	await page.waitForTimeout(650);
	await touch(cdp, 'touchEnd');
	await expect(page.getByRole('menu', { name: 'Map location' })).toBeVisible();
	await expect(page.getByTestId('last')).toContainText(`touch ${Math.round(b.x + 60)},${Math.round(b.y + 60)}`);
	await ctx.close();
});
