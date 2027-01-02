import type { Locator, Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// #455: a menu (MenuButton, ContextMenu, a submenu) taller than the room it has is limited to that room and scrolls inside it.
const MARGIN = 8;
type Box = { x: number; y: number; width: number; height: number };
const box = async (l: Locator) => (await l.boundingBox())!;
/** `inner` lies inside `outer` (half a pixel of rounding either way). */
function within(inner: Box, outer: Box, what: string) {
	expect(inner.y, `${what}: top`).toBeGreaterThanOrEqual(outer.y - 0.5);
	expect(inner.y + inner.height, `${what}: bottom`).toBeLessThanOrEqual(outer.y + outer.height + 0.5);
}
const viewport = (p: Page, height = p.viewportSize()!.height) => ({ x: 0, y: 0, width: p.viewportSize()!.width, height });
/** The surface a menu sits in (the Popover, the ContextMenu's box, the submenu's box). */
const surface = (m: Locator) => m.locator('xpath=..');
/** The surface stays inside the viewport, `MARGIN` from the edge it would otherwise cross. */
async function inside(p: Page, m: Locator, height?: number) {
	const s = await box(surface(m));
	const vp = viewport(p, height);
	expect(s.y, 'top').toBeGreaterThanOrEqual(0);
	expect(s.y + s.height, 'bottom').toBeLessThanOrEqual(vp.height - MARGIN + 1);
}
const scrolls = (m: Locator) => m.evaluate((el) => el.scrollHeight > el.clientHeight + 1);
/** The item is shown: inside its menu's scrolled box and the viewport. */
async function shown(p: Page, item: Locator, m: Locator) {
	const b = await box(item);
	within(b, await box(m), 'inside the menu');
	within(b, viewport(p), 'inside the viewport');
}
async function openButton(h: Harness) {
	await h.page.getByTestId('mb').click();
	const m = h.page.getByRole('menu', { name: 'Long' });
	await expect(m).toBeVisible();
	return m;
}

test.describe('Menu height (#455)', () => {
	test('a 60-item menu in a short viewport stays inside it and scrolls; the last item is reached by scrolling and by End, and clicking it works', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight');
		let m = await openButton(h);
		await inside(h.page, m);
		expect(await scrolls(m)).toBe(true);
		// the headings and the divider scroll with the items: they are inside the scrolling list
		await expect(m.locator('.heading').first()).toHaveText('Fruit');
		await expect(m.locator(':scope > .sep')).toHaveCount(1);
		const last = m.getByRole('menuitem', { name: 'Zucchini' });
		// by scrolling (the wheel over the menu), which does not scroll the page behind it
		const mb = await box(m);
		await h.page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2);
		for (let i = 0; i < 20 && !(await last.evaluate((el) => { const r = el.getBoundingClientRect(), u = el.closest('ul')!.getBoundingClientRect(); return r.bottom <= u.bottom + 0.5; })); i++) await h.page.mouse.wheel(0, 400);
		await shown(h.page, last, m);
		expect(await h.page.evaluate(() => scrollY)).toBe(0);
		await last.click();
		expect((await h.events('last')).length).toBe(1);
		await expect(m).toHaveCount(0);
		// by End
		m = await openButton(h);
		await h.page.keyboard.press('End');
		await expect(last).toBeFocused();
		await shown(h.page, last, m);
		await h.page.keyboard.press('Enter');
		expect((await h.events('last')).length).toBe(2);
	});

	test('keyboard: arrows, Home and type-ahead scroll the active item into view', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight');
		const m = await openButton(h);
		const item = (name: string) => m.getByRole('menuitem', { name, exact: true });
		await expect(item('Apple')).toBeFocused();
		// ArrowUp from the first item wraps to the last one
		await h.page.keyboard.press('ArrowUp');
		await expect(item('Zucchini')).toBeFocused();
		await shown(h.page, item('Zucchini'), m);
		await h.page.keyboard.press('Home');
		await expect(item('Apple')).toBeFocused();
		await shown(h.page, item('Apple'), m);
		for (let i = 0; i < 20; i++) await h.page.keyboard.press('ArrowDown');
		await expect(item('Item 18')).toBeFocused();
		await shown(h.page, item('Item 18'), m);
		// type-ahead: the next item starting with the letter, one letter repeated cycles, several letters typed together match the prefix
		await h.page.keyboard.press('z');
		await expect(item('Zucchini')).toBeFocused();
		await shown(h.page, item('Zucchini'), m);
		await h.page.waitForTimeout(600);
		await h.page.keyboard.press('a');
		await expect(item('Apple')).toBeFocused();
		await shown(h.page, item('Apple'), m);
		await h.page.keyboard.press('a');
		await expect(item('Apricot')).toBeFocused();
		await h.page.waitForTimeout(600);
		await h.page.keyboard.type('item 42');
		await expect(item('Item 42')).toBeFocused();
		await shown(h.page, item('Item 42'), m);
		// no item matches: focus stays; a key with a modifier is not typed
		await h.page.waitForTimeout(600);
		await h.page.keyboard.press('q');
		await expect(item('Item 42')).toBeFocused();
		await h.page.keyboard.press('Control+b');
		await expect(item('Item 42')).toBeFocused();
		await h.page.waitForTimeout(600);
		await h.page.keyboard.press('b');
		await expect(item('Banana')).toBeFocused();
		// Space with nothing typed still activates the item
		await h.page.waitForTimeout(600);
		await h.page.keyboard.press(' ');
		expect((await h.events('item-2')).length).toBe(1);
		await expect(m).toHaveCount(0);
	});

	test('a menu at the bottom of the viewport opens on the side with more room, above, and scrolls there', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 500 });
		await h.mount('MenuHeight', { at: 'bottom' });
		const m = await openButton(h);
		const s = await box(surface(m)), t = await box(h.page.getByTestId('mb'));
		expect(s.y + s.height).toBeLessThanOrEqual(t.y + 0.5);
		expect(s.y).toBeGreaterThanOrEqual(MARGIN - 0.5);
		expect(await scrolls(m)).toBe(true);
		await h.page.keyboard.press('End');
		await shown(h.page, m.getByRole('menuitem', { name: 'Zucchini' }), m);
	});

	test('a submenu opened near the bottom stays inside the viewport and scrolls; End and a click reach its last item', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'sub', at: 'bottom' });
		await openButton(h);
		await h.page.keyboard.press('ArrowDown');
		await expect(h.page.getByRole('menuitem', { name: 'More' })).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		const sub = h.page.getByRole('menu', { name: 'More' });
		await expect(sub).toBeVisible();
		await inside(h.page, sub);
		expect(await scrolls(sub)).toBe(true);
		const last = sub.getByRole('menuitem', { name: 'Zucchini' });
		await h.page.keyboard.press('End');
		await expect(last).toBeFocused();
		await shown(h.page, last, sub);
		// the submenu sits beside its item, not over it
		const item = await box(h.page.getByRole('menuitem', { name: 'More' })), s = await box(surface(sub));
		expect(s.x).toBeGreaterThanOrEqual(item.x + item.width);
		await last.click();
		expect((await h.events('last')).length).toBe(1);
	});

	test('a submenu opened while the menu is still animating in ends up beside its item, inside the viewport', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'sub', at: 'bottom' });
		// a slow opening animation (a transform on the popover, which is the submenu's containing block while it runs)
		await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-popup-enter-dur', '800ms'));
		await h.page.getByTestId('mb').click();
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowRight');
		const sub = h.page.getByRole('menu', { name: 'More' });
		await expect(sub).toBeVisible();
		await h.page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
		await h.page.evaluate(() => new Promise(requestAnimationFrame));
		await inside(h.page, sub);
		const item = await box(h.page.getByRole('menuitem', { name: 'More' })), s = await box(surface(sub));
		expect(s.x).toBeGreaterThanOrEqual(item.x + item.width);
		await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-popup-enter-dur'));
	});

	test('the limit follows a resize of the window while open, and of the visual viewport (an on-screen keyboard)', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 900 });
		await h.mount('MenuHeight', { count: 20 });
		const m = await openButton(h);
		expect(await scrolls(m)).toBe(false);
		await h.page.setViewportSize({ width: 900, height: 360 });
		await expect.poll(() => scrolls(m)).toBe(true);
		await inside(h.page, m);
		await h.page.keyboard.press('End');
		await shown(h.page, m.getByRole('menuitem', { name: 'Zucchini' }), m);
		await h.page.setViewportSize({ width: 900, height: 900 });
		await expect.poll(() => scrolls(m)).toBe(false);
		// the keyboard covers the bottom of the page: the visual viewport shrinks while the window keeps its size
		await h.page.evaluate(() => {
			const vv: any = new EventTarget();
			vv.height = 900; vv.offsetTop = 0; vv.width = 900;
			Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
		});
		// re-open, so the menu listens to the stand-in
		await h.page.keyboard.press('Escape');
		await openButton(h);
		expect(await scrolls(m)).toBe(false);
		await h.page.evaluate(() => { const vv: any = window.visualViewport; vv.height = 380; vv.dispatchEvent(new Event('resize')); });
		await expect.poll(() => scrolls(m)).toBe(true);
		await inside(h.page, m, 380);
		await h.page.evaluate(() => { delete (window as any).visualViewport; });
	});

	test('without a visual viewport the window height applies', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight');
		await h.page.evaluate(() => Object.defineProperty(window, 'visualViewport', { value: null, configurable: true }));
		const m = await openButton(h);
		await inside(h.page, m);
		expect(await scrolls(m)).toBe(true);
		await h.page.evaluate(() => { delete (window as any).visualViewport; });
	});

	test('compact density: still limited and scrolling, items keep their compact height and at least the 24px target size', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { density: 'compact' });
		const m = await openButton(h);
		await inside(h.page, m);
		expect(await scrolls(m)).toBe(true);
		const first = await box(m.getByRole('menuitem', { name: 'Apple' }));
		expect(first.height).toBeCloseTo(26, 0);
		expect(first.height).toBeGreaterThanOrEqual(24);
		await h.page.keyboard.press('End');
		await shown(h.page, m.getByRole('menuitem', { name: 'Zucchini' }), m);
	});

	test('only a menu that does not fit scrolls: a short one keeps its natural size with no scrollbar or gutter', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'short' });
		let m = await openButton(h);
		expect(await scrolls(m)).toBe(false);
		await expect(surface(m)).not.toHaveAttribute('data-tr-menu-fit');
		expect(await m.evaluate((el: HTMLElement) => [getComputedStyle(el).overflowY, el.offsetWidth - el.clientWidth])).toEqual(['visible', 0]);
		await h.page.keyboard.press('Escape');
		await h.mount('MenuHeight');
		m = await openButton(h);
		expect(await scrolls(m)).toBe(true);
		await expect(surface(m)).toHaveAttribute('data-tr-menu-fit', 'true');
		expect(await m.evaluate((el) => [getComputedStyle(el).overflowY, getComputedStyle(el).scrollbarGutter, getComputedStyle(el).overscrollBehaviorY])).toEqual(['auto', 'stable', 'contain']);
	});

	test('a context menu opened at the bottom edge stays inside the viewport and scrolls; End and a click reach its last item', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'context' });
		await h.page.getByTestId('open').click();
		const m = h.page.getByRole('menu', { name: 'Long context' });
		await expect(m).toBeVisible();
		await inside(h.page, m);
		expect((await box(surface(m))).y).toBeGreaterThanOrEqual(MARGIN - 0.5);
		expect(await scrolls(m)).toBe(true);
		const last = m.getByRole('menuitem', { name: 'Zucchini' });
		await h.page.keyboard.press('End');
		await expect(last).toBeFocused();
		await shown(h.page, last, m);
		await last.click();
		expect((await h.events('last')).length).toBe(1);
		await expect(m).toHaveCount(0);
	});
});
