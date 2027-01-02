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
		// in the page flow above a tall spacer: the page can scroll, so a wheel that chained out of the menu would show
		await h.mount('MenuHeight', { spacer: true });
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
		// wheeling on at the end does not scroll the page (overscroll-behavior: contain)
		for (let i = 0; i < 3; i++) await h.page.mouse.wheel(0, 400);
		await h.page.waitForTimeout(200);
		expect(await h.page.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1000)).toBe(true);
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
		// a longer type-ahead window, so slow key presses on a busy runner still build one search; the waits below end a search
		await h.lib('menuFit.setTypeaheadMs', 1500);
		try {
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
			await h.page.waitForTimeout(2000);
			await h.page.keyboard.press('a');
			await expect(item('Apple')).toBeFocused();
			await shown(h.page, item('Apple'), m);
			await h.page.keyboard.press('a');
			await expect(item('Apricot')).toBeFocused();
			await h.page.waitForTimeout(2000);
			await h.page.keyboard.type('item 42');
			await expect(item('Item 42')).toBeFocused();
			await shown(h.page, item('Item 42'), m);
			// no item matches: focus stays; a key with a modifier is not typed
			await h.page.waitForTimeout(2000);
			await h.page.keyboard.press('q');
			await expect(item('Item 42')).toBeFocused();
			await h.page.keyboard.press('Control+b');
			await expect(item('Item 42')).toBeFocused();
			await h.page.waitForTimeout(2000);
			await h.page.keyboard.press('b');
			await expect(item('Banana')).toBeFocused();
			// Space with nothing typed still activates the item
			await h.page.waitForTimeout(2000);
			await h.page.keyboard.press(' ');
			expect((await h.events('item-2')).length).toBe(1);
			await expect(m).toHaveCount(0);
		} finally { await h.lib('menuFit.setTypeaheadMs', 500); }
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
	test('the page scrolling closes an open submenu, and focus inside it returns to its item', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 600 });
		await h.mount('MenuHeight', { mode: 'sub', count: 8, spacer: true });
		await openButton(h);
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowRight');
		const sub = h.page.getByRole('menu', { name: 'More' }), more = h.page.getByRole('menuitem', { name: 'More' });
		await expect(sub.getByRole('menuitem').first()).toBeFocused();
		// the wheel over the page, away from the menu
		await h.page.mouse.move(700, 500);
		await h.page.mouse.wheel(0, 150);
		await expect.poll(() => h.page.evaluate(() => scrollY)).toBeGreaterThan(0);
		await expect(sub).toHaveCount(0);
		await expect(more).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByRole('menu', { name: 'Long' })).toHaveCount(0);
	});

	test('nested submenus: a sub-submenu is placed and limited too, and scrolling its parent submenu with focus in it returns focus to its item', async ({ h }) => {
		await h.page.setViewportSize({ width: 1100, height: 400 });
		await h.mount('MenuHeight', { mode: 'sub', nested: true });
		await openButton(h);
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowRight');
		const sub = h.page.getByRole('menu', { name: 'More' });
		await expect(sub).toBeVisible();
		await inside(h.page, sub);
		expect(await scrolls(sub)).toBe(true);
		// type-ahead back to "Deeper" (the first entry) and open it
		await h.page.keyboard.press('End');
		await h.page.keyboard.press('d');
		const deeper = sub.getByRole('menuitem', { name: 'Deeper' });
		await expect(deeper).toBeFocused();
		await h.page.keyboard.press('ArrowRight');
		const deep = h.page.getByRole('menu', { name: 'Deeper' });
		await expect(deep.getByRole('menuitem', { name: 'Deep 1', exact: true })).toBeFocused();
		await inside(h.page, deep);
		expect(await scrolls(deep)).toBe(true);
		const s = await box(surface(sub)), d = await box(surface(deep));
		// beside it, past its scrollbar gutter (tucked 2px inside its edge, as submenus always were)
		expect(d.x).toBeGreaterThanOrEqual(s.x + s.width - 4);
		// End inside the sub-submenu scrolls it, not its parent: it stays open
		await h.page.keyboard.press('End');
		await shown(h.page, deep.getByRole('menuitem', { name: 'Deep 60' }), deep);
		await expect(deep).toBeVisible();
		// wheel the parent submenu: the sub-submenu closes and focus goes back to "Deeper", where Escape still closes the menu
		// (the pointer rests on "Deeper" itself: hovering another row would switch submenus by hover instead)
		const db = await box(deeper);
		await h.page.mouse.move(db.x + 20, db.y + db.height / 2);
		await h.page.mouse.wheel(0, 200);
		await expect(deep).toHaveCount(0);
		await expect(deeper).toBeFocused();
		// the same when the parent submenu scrolls with no pointer involved
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('End');
		await expect(deep.getByRole('menuitem', { name: 'Deep 60' })).toBeFocused();
		await sub.evaluate((el) => { el.scrollTop = 0; });
		await expect(deep).toHaveCount(0);
		await expect(deeper).toBeFocused();
		await h.page.keyboard.press('Escape');
		await expect(h.page.getByRole('menu', { name: 'Long' })).toHaveCount(0);
	});

	test('an endless animation on an ancestor does not keep a submenu opened during the opening animation from being placed again', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'sub', at: 'bottom' });
		await h.page.evaluate(() => {
			document.documentElement.style.setProperty('--tr-popup-enter-dur', '800ms');
			document.getElementById('stage')!.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1000, iterations: Infinity });
		});
		try {
			await h.page.getByTestId('mb').click();
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('ArrowRight');
			const sub = h.page.getByRole('menu', { name: 'More' });
			await expect(sub).toBeVisible();
			await h.page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
			await h.page.evaluate(() => new Promise(requestAnimationFrame));
			await inside(h.page, sub);
		} finally {
			await h.page.evaluate(() => { document.documentElement.style.removeProperty('--tr-popup-enter-dur'); document.getAnimations().forEach((a) => a.cancel()); });
		}
	});

	test('while only the visual viewport changes (the keyboard) a menu keeps the side it opened on and only its height limit follows', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 900 });
		await h.mount('MenuHeight', { count: 20, spacer: true });
		await h.page.evaluate(() => {
			(document.querySelector('[data-testid=mb]')!.closest('.mb')!.parentElement as HTMLElement).style.setProperty('padding-top', '350px');
			const vv: any = new EventTarget();
			vv.height = 900; vv.offsetTop = 0; vv.width = 900;
			Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
		});
		try {
			const m = await openButton(h);
			const t = await box(h.page.getByTestId('mb'));
			expect((await box(surface(m))).y).toBeGreaterThanOrEqual(t.y + t.height);
			// more room above than below now, but it stays below, shorter
			await h.page.evaluate(() => { const vv: any = window.visualViewport; vv.height = 500; vv.dispatchEvent(new Event('resize')); });
			await expect.poll(async () => { const s = await box(surface(m)); return s.y + s.height; }).toBeLessThanOrEqual(500 - MARGIN + 1);
			expect((await box(surface(m))).y).toBeGreaterThanOrEqual(t.y + t.height);
			expect(await scrolls(m)).toBe(true);
		} finally {
			await h.page.evaluate(() => { delete (window as any).visualViewport; });
		}
	});

	test('the visual viewport\'s offsetTop (iOS panning for the keyboard) is kept clear: popover, submenu and context menu', async ({ h }) => {
		const stub = (top: number, height: number) => h.page.evaluate(([t, ht]) => {
			const vv: any = new EventTarget();
			vv.height = ht; vv.offsetTop = t; vv.width = 900;
			Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
		}, [top, height] as const);
		const visible = async (m: Locator) => {
			const s = await box(surface(m));
			expect(s.y, 'below the panned-away top').toBeGreaterThanOrEqual(150 + MARGIN - 1);
			expect(s.y + s.height, 'above the keyboard').toBeLessThanOrEqual(550 - MARGIN + 1);
		};
		await h.page.setViewportSize({ width: 900, height: 900 });
		try {
			// a MenuButton low in the visible part opens above, up to the visible top; it follows a visual viewport scroll
			await h.mount('MenuHeight', { spacer: true });
			await h.page.evaluate(() => (document.querySelector('[data-testid=mb]')!.closest('.mb')!.parentElement as HTMLElement).style.setProperty('padding-top', '500px'));
			await stub(0, 550);
			const m = await openButton(h);
			await h.page.evaluate(() => { const vv: any = window.visualViewport; vv.offsetTop = 150; vv.height = 400; vv.dispatchEvent(new Event('scroll')); });
			await expect.poll(async () => (await box(surface(m))).y).toBeGreaterThanOrEqual(150 + MARGIN - 1);
			await visible(m);
			await h.page.keyboard.press('Escape');
			// a tall submenu
			await stub(150, 400);
			await h.mount('MenuHeight', { mode: 'sub', spacer: true });
			await h.page.evaluate(() => (document.querySelector('[data-testid=mb]')!.closest('.mb')!.parentElement as HTMLElement).style.setProperty('padding-top', '250px'));
			await openButton(h);
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('ArrowRight');
			await visible(h.page.getByRole('menu', { name: 'More' }));
			await h.page.keyboard.press('Escape');
			// a context menu
			await h.mount('MenuHeight', { mode: 'context' });
			await stub(150, 400);
			await h.page.getByTestId('open').click();
			await visible(h.page.getByRole('menu', { name: 'Long context' }));
		} finally {
			await h.page.evaluate(() => { delete (window as any).visualViewport; });
		}
	});

	test('viewport changes are handled once per frame', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 600 });
		await h.mount('MenuHeight', { mode: 'sub' });
		await h.page.evaluate(() => {
			const vv: any = new EventTarget();
			vv.height = 600; vv.offsetTop = 0; vv.width = 900;
			Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
		});
		try {
			await openButton(h);
			await h.page.keyboard.press('ArrowDown');
			await h.page.keyboard.press('ArrowRight');
			await expect(h.page.getByRole('menu', { name: 'More' })).toBeVisible();
			// five keyboard steps in one frame: the submenu's limit is written once, for the last
			const limits = await h.page.evaluate(async () => {
				const sub = document.querySelector<HTMLElement>('.sub')!, seen: string[] = [];
				const mo = new MutationObserver(() => seen.push(sub.style.getPropertyValue('--tr-menu-max-h')));
				mo.observe(sub, { attributes: true, attributeFilter: ['style'] });
				const vv: any = window.visualViewport;
				for (const ht of [550, 500, 450, 400, 350]) { vv.height = ht; vv.dispatchEvent(new Event('resize')); await Promise.resolve(); }
				await new Promise(requestAnimationFrame);
				await new Promise(requestAnimationFrame);
				mo.disconnect();
				return [...new Set(seen)];
			});
			expect(limits).toEqual([`${350 - 2 * MARGIN - 2}px`]);
		} finally {
			await h.page.evaluate(() => { delete (window as any).visualViewport; });
		}
	});

	test('a Popover of other content never takes the menu height limit', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 400 });
		await h.mount('MenuHeight', { mode: 'popover' });
		await h.page.getByTestId('pop').click();
		const pop = h.page.locator('.tr-popover');
		await expect(h.page.getByTestId('tall')).toBeVisible();
		await expect(pop).not.toHaveAttribute('data-tr-menu-fit');
		expect(await pop.evaluate((el: HTMLElement) => el.style.getPropertyValue('--tr-menu-max-h'))).toBe('');
	});
	test('moving from one submenu to the next at the right edge: each is placed from scratch and opens to the left, inside the viewport', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'subs' });
		await h.page.getByTestId('mb').click();
		const names = ['Sort', 'Group', 'Color', 'Export'];
		// down all four, back up, and the same entry twice (away and back)
		for (const name of [...names, ...[...names].reverse(), 'Group', 'Color', 'Group']) {
			const item = h.page.getByRole('menuitem', { name, exact: true });
			const b = await box(item);
			await h.page.mouse.move(b.x + 10, b.y + b.height / 2);
			const sub = h.page.getByRole('menu', { name });
			await expect(sub).toBeVisible();
			const s = await box(surface(sub));
			expect(s.x, `${name}: left edge`).toBeGreaterThanOrEqual(0);
			expect(s.x + s.width, `${name}: right edge`).toBeLessThanOrEqual(1280);
			expect(s.x + s.width, `${name}: opens to the left of its item`).toBeLessThanOrEqual(b.x + 1);
		}
	});

	test('a touch tap on a row with a submenu opens the submenu and chooses nothing from it, even where the submenu opens over the row', async ({ h }) => {
		// too narrow for the submenu on either side: it is shifted over its row, under the finger
		await h.page.setViewportSize({ width: 300, height: 600 });
		await h.mount('MenuHeight', { mode: 'subs' });
		await h.page.getByTestId('mb').click();
		const row = h.page.getByRole('menuitem', { name: 'Group', exact: true });
		const b = await box(row);
		for (const pointerType of ['touch', 'pen']) {
			// the tap's events as a touch screen sends them: pointerenter first, then the click at the same point (hit-tested again after the enter)
			const chose = await h.page.evaluate(async ([x, y, type]) => {
				const at = document.elementFromPoint(x, y)!;
				const opts = { bubbles: true, pointerType: type, clientX: x, clientY: y, isPrimary: true };
				at.closest('li')!.dispatchEvent(new PointerEvent('pointerenter', { ...opts, bubbles: false }));
				at.dispatchEvent(new PointerEvent('pointerdown', opts));
				await new Promise(requestAnimationFrame);
				const under = document.elementFromPoint(x, y)!;
				under.dispatchEvent(new PointerEvent('pointerup', opts));
				(under as HTMLElement).click();
				await new Promise(requestAnimationFrame);
				return under.textContent?.trim();
			}, [b.x + b.width / 2, b.y + b.height / 2, pointerType] as const);
			expect(chose, pointerType).toBe('Group');
			await expect(h.page.getByRole('menu', { name: 'Group' }), pointerType).toBeVisible();
			expect(await h.events(), pointerType).toEqual([]);
			await h.page.keyboard.press('ArrowLeft');
			await expect(h.page.getByRole('menu', { name: 'Group' })).toHaveCount(0);
		}
		// (the tap's click on the row is what opened it above); a mouse hover still opens it
		await h.page.mouse.move(b.x + 10, b.y + b.height / 2);
		await expect(h.page.getByRole('menu', { name: 'Group' })).toBeVisible();
	});

	test('a third level keeps its parent submenu\'s direction: at the right edge it opens to the left of level 2, clear of level 1', async ({ h }) => {
		await h.page.setViewportSize({ width: 1280, height: 700 });
		await h.mount('MenuHeight', { mode: 'subs' });
		await h.page.getByTestId('mb').click();
		const hover = async (name: string) => { const b = await box(h.page.getByRole('menuitem', { name, exact: true })); await h.page.mouse.move(b.x + 10, b.y + b.height / 2); };
		await hover('Export');
		await hover('Format');
		const l1 = await box(surface(h.page.getByRole('menu', { name: 'More actions' })));
		const l2 = await box(surface(h.page.getByRole('menu', { name: 'Export' })));
		const l3m = h.page.getByRole('menu', { name: 'Format' });
		await expect(l3m).toBeVisible();
		const l3 = await box(surface(l3m));
		expect(l2.x + l2.width).toBeLessThanOrEqual(l1.x + 4);
		expect(l3.x + l3.width, 'level 3 left of level 2').toBeLessThanOrEqual(l2.x + 4);
		expect(l3.x + l3.width, 'level 3 clear of level 1').toBeLessThanOrEqual(l1.x);
		expect(l3.x).toBeGreaterThanOrEqual(0);
		// and its entries work
		await l3m.getByRole('menuitem', { name: 'JSON' }).click();
		expect((await h.events('JSON')).length).toBe(1);
	});

	test('a context menu low on the screen: every submenu, the lower rows\' included, stays above the bottom edge', async ({ h }) => {
		await h.page.setViewportSize({ width: 900, height: 500 });
		await h.mount('MenuHeight', { mode: 'ctxsubs' });
		await h.page.getByTestId('open').click();
		const names = ['Sort', 'Group', 'Color', 'Export'];
		for (const name of [...names, ...[...names].reverse()]) {
			const b = await box(h.page.getByRole('menuitem', { name, exact: true }));
			await h.page.mouse.move(b.x + 10, b.y + b.height / 2);
			const sub = h.page.getByRole('menu', { name });
			await expect(sub).toBeVisible();
			const s = await box(surface(sub));
			expect(s.y, `${name}: top`).toBeGreaterThanOrEqual(0);
			expect(s.y + s.height, `${name}: bottom`).toBeLessThanOrEqual(500);
		}
	});
});
