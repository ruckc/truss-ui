import type { Page } from '@playwright/test';
import { test, expect, withFreshPage, originOf, type Harness } from './fixtures';

// #437: ResponsivePanel `resizable`: a separator on the side panel's inner edge (drag, keys, clamps, persist); the bottom sheet is unchanged.
const panel = (p: Page) => p.getByRole('region', { name: 'Panel' });
const sep = (p: Page) => p.getByRole('separator', { name: 'Resize panel' });
const pw = async (p: Page) => Math.round((await panel(p).boundingBox())!.width);
const mount = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}, bind?: string[]) => h.mount('ResponsivePanel', combo, { props: { resizable: true, ...props }, bind });
type Box = { x: number; y: number; width: number; height: number };
/** The hit area starts on the panel's 1px inner border and reaches outward: on the right edge `b.x` is the border, on the left edge `b.x + b.width` is. */
function onEdge(b: Box, p: Box, edge: 'left' | 'right') {
	if (edge === 'right') expect(b.x).toBeCloseTo(p.x + p.width - 1, 0);
	else expect(b.x + b.width).toBeCloseTo(p.x + 1, 0);
}
const wide = (h: Harness) => h.page.setViewportSize({ width: 1100, height: 800 });
/** Centre of the separator, then a drag by `dx`, checking it is marked as resizing midway. */
async function drag(h: Harness, dx: number) {
	const b = (await sep(h.page).boundingBox())!;
	const x = b.x + b.width / 2, y = b.y + b.height / 2;
	await h.page.mouse.move(x, y);
	await h.page.mouse.down();
	await h.page.mouse.move(x + dx, y, { steps: 5 });
	await expect(panel(h.page)).toHaveAttribute('data-resizing', 'true');
	await h.page.mouse.up();
	await expect(panel(h.page)).not.toHaveAttribute('data-resizing');
}

test.describe('ResponsivePanel resizable (#437)', () => {
	// PW_CPU_THROTTLE=8 runs the spec on a slowed CPU (CDP), like a loaded CI runner: frames and observer callbacks fall between the key presses
	const throttle = Number(process.env.PW_CPU_THROTTLE ?? 0);
	test.slow(throttle > 1, "a throttled CPU runs axe and the long tests several times slower");
	if (throttle > 1) {
		test.beforeEach(async ({ h }) => { (await h.page.context().newCDPSession(h.page)).send('Emulation.setCPUThrottlingRate', { rate: throttle }); });
		test.afterEach(async ({ h }) => { (await h.page.context().newCDPSession(h.page)).send('Emulation.setCPUThrottlingRate', { rate: 1 }); });
	}

	test('a late ResizeObserver report never rolls the width back past a newer key step', async ({ h }) => {
		await wide(h);
		// hold the panel's own resize reports (the observer that also watches the row) until the test lets them through: a loaded browser delivers them late
		await h.page.evaluate(() => {
			const w = window as any, Real = ResizeObserver, held: (() => void)[] = [];
			w.__ro = { Real, held };
			w.ResizeObserver = class {
				r: ResizeObserver; hold = false;
				constructor(cb: ResizeObserverCallback) {
					this.r = new Real((entries) => {
						const snap = entries.map((e) => ({ target: e.target, borderBoxSize: e.borderBoxSize, contentRect: e.contentRect })) as unknown as ResizeObserverEntry[];
						if (this.hold) held.push(() => cb(snap, this as unknown as ResizeObserver));
						else cb(snap, this as unknown as ResizeObserver);
					});
				}
				observe(t: Element, o?: ResizeObserverOptions) { if ((t as HTMLElement).dataset?.testid === 'app') this.hold = true; this.r.observe(t, o); }
				unobserve(t: Element) { this.r.unobserve(t); }
				disconnect() { this.r.disconnect(); }
			};
		});
		const frames = () => h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
		const release = (all: boolean) => h.page.evaluate((a) => { const q = (window as any).__ro.held; do q.shift()?.(); while (a && q.length); }, all);
		try {
			await mount(h);
			await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
			await frames();
			await release(true);
			await sep(h.page).focus();
			await h.page.keyboard.press('ArrowRight'); // 376: its report is held
			await frames();
			await h.page.keyboard.press('Shift+ArrowRight'); // 456
			await frames();
			await release(false); // the 376 report arrives only now
			await frames();
			await h.page.keyboard.press('ArrowLeft');
			expect(await h.val('width')).toBe('440px'); // from 456, not from the stale 376
			await release(true);
			await frames();
			await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '440');
		} finally {
			await h.page.evaluate(() => { const w = window as any; w.__ro.held.length = 0; w.ResizeObserver = w.__ro.Real; delete w.__ro; });
		}
	});
	test('off by default: no separator, no resizing attribute, the panel still clips', async ({ h }) => {
		await wide(h);
		await h.mount('ResponsivePanel', {});
		await expect(h.page.getByRole('separator')).toHaveCount(0);
		expect(await panel(h.page).evaluate((e) => [e.hasAttribute('data-resizing'), getComputedStyle(e).overflow])).toEqual([false, 'hidden']);
	});

	test('left panel: the separator is on the right edge, an accessible window splitter, and the keys step, jump and reset', async ({ h }) => {
		await wide(h);
		await mount(h, { minWidth: 200, maxWidth: '40rem' });
		const s = sep(h.page);
		await expect(s).toHaveAttribute('aria-orientation', 'vertical');
		await expect(s).toHaveAttribute('tabindex', '0');
		await expect(s).toHaveAttribute('aria-valuenow', '360');
		await expect(s).toHaveAttribute('aria-valuemin', '200');
		await expect(s).toHaveAttribute('aria-valuemax', '640');
		const p = (await panel(h.page).boundingBox())!, b = (await s.boundingBox())!;
		expect(b.width).toBe(8);
		onEdge(b, p, 'right');
		// it does not cover the body (nor its scrollbar)
		const body = (await panel(h.page).locator('.body').boundingBox())!;
		expect(b.x).toBeGreaterThanOrEqual(body.x + body.width - 0.5);
		expect(await panel(h.page).evaluate((e) => getComputedStyle(e).overflow)).toBe('visible');
		expect(await s.evaluate((e) => getComputedStyle(e).cursor)).toBe('col-resize');

		await s.focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('376px');
		await expect(s).toHaveAttribute('aria-valuenow', '376');
		await expect.poll(() => pw(h.page)).toBe(376);
		await h.page.keyboard.press('Shift+ArrowRight');
		expect(await h.val('width')).toBe('456px');
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('440px');
		await h.page.keyboard.press('Shift+ArrowLeft');
		expect(await h.val('width')).toBe('360px');
		await h.page.keyboard.press('End');
		expect(await h.val('width')).toBe('640px');
		await h.page.keyboard.press('ArrowRight'); // clamps at the max
		expect(await h.val('width')).toBe('640px');
		await h.page.keyboard.press('Home');
		expect(await h.val('width')).toBe('200px');
		await h.page.keyboard.press('ArrowLeft'); // clamps at the min
		expect(await h.val('width')).toBe('200px');
		await expect.poll(() => pw(h.page)).toBe(200);
		await h.page.keyboard.press('Tab'); // other keys are left alone
		await s.focus();
		await h.page.keyboard.press('Enter'); // back to the mount width, as given
		expect(await h.val('width')).toBe('360px');
		await expect.poll(() => pw(h.page)).toBe(360);
		expect(h.errors).toEqual([]);
	});

	test('right panel: the separator is on the left edge and ArrowLeft grows it', async ({ h }) => {
		await wide(h);
		await mount(h, {}, { side: 'right' });
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		onEdge(b, p, 'left');
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('376px');
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('344px');
		const after = (await panel(h.page).boundingBox())!;
		expect(Math.round(after.x + after.width)).toBe(Math.round(p.x + p.width)); // the outer edge stays put
	});

	test('right to left: a left panel sits on the right, its separator on its left edge, and ArrowLeft grows it', async ({ h }) => {
		await wide(h);
		await mount(h, { appDir: 'rtl' });
		const app = (await h.page.getByTestId('app').boundingBox())!;
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		expect(Math.round(p.x + p.width)).toBe(Math.round(app.x + app.width));
		onEdge(b, p, 'left');
		// the border follows the separator to the inner edge
		expect(await panel(h.page).evaluate((e) => [getComputedStyle(e).borderLeftWidth, getComputedStyle(e).borderRightWidth])).toEqual(['1px', '0px']);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('376px');
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('360px');
		await drag(h, -50); // dragging left grows it too
		expect(await h.val('width')).toBe('410px');
	});

	test('right to left: a right panel sits on the left and ArrowRight grows it', async ({ h }) => {
		await wide(h);
		await mount(h, { appDir: 'rtl' }, { side: 'right' });
		const app = (await h.page.getByTestId('app').boundingBox())!;
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		expect(Math.round(p.x)).toBe(Math.round(app.x));
		onEdge(b, p, 'right');
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('376px');
	});

	test('dragging follows the pointer and clamps to minWidth and maxWidth; the text is not selected meanwhile', async ({ h }) => {
		await wide(h);
		await mount(h, { minWidth: 240, maxWidth: 500 });
		await drag(h, 100);
		expect(await h.val('width')).toBe('460px');
		await expect.poll(() => pw(h.page)).toBe(460);
		await drag(h, 300);
		expect(await h.val('width')).toBe('500px');
		await drag(h, -600);
		expect(await h.val('width')).toBe('240px');
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '240');
		// a right panel grows when dragged left
		await mount(h, {}, { side: 'right' });
		const b = (await sep(h.page).boundingBox())!;
		await h.page.mouse.move(b.x + b.width / 2, b.y + 100);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width / 2 - 40, b.y + 100, { steps: 4 });
		expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('none');
		await h.page.mouse.up();
		expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('');
		expect(await h.val('width')).toBe('400px');
	});

	test('never wider than the parent less the reserve, by drag or End, even when maxWidth is larger', async ({ h }) => {
		await wide(h);
		await mount(h, { appWidth: 500, maxWidth: 2000 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuemax', '380'); // 500 - the default reserve of 120 for the map
		await sep(h.page).focus();
		await h.page.keyboard.press('End');
		expect(await h.val('width')).toBe('380px');
		await expect.poll(() => pw(h.page)).toBe(380);
		expect(Math.round((await h.page.getByTestId('map').boundingBox())!.width)).toBe(120);
		await h.page.keyboard.press('Enter');
		await drag(h, 400);
		expect(await h.val('width')).toBe('380px');
		// reserve 0: up to the whole parent
		await mount(h, { appWidth: 500, reserve: 0 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuemax', '500');
		await sep(h.page).focus();
		await h.page.keyboard.press('End');
		await expect.poll(() => pw(h.page)).toBe(500);
	});

	test('the parent shrinking below the width clamps the bound and the stored width', async ({ h }) => {
		const KEY = 'rp-shrink-437';
		await wide(h);
		await h.page.evaluate((k) => localStorage.setItem(k, '600px'), KEY);
		try {
			await mount(h, { appWidth: 1000, persist: KEY });
			await expect.poll(() => h.val('width')).toBe('600px');
			await h.page.getByTestId('app').evaluate((e) => (e.style.width = '500px'));
			await expect.poll(() => h.val('width')).toBe('380px');
			expect(await h.page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('380px');
			await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '380');
		} finally {
			await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		}
	});

	test('measuring the range keeps an inline width the app set on the panel, and its priority', async ({ h }) => {
		await wide(h);
		await mount(h, { appWidth: 1000 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuemax', '880');
		for (const pri of ['', 'important']) {
			await panel(h.page).evaluate((e, pr) => e.style.setProperty('width', '333px', pr), pri);
			await h.page.getByTestId('app').evaluate((e, wd) => (e.style.width = wd), pri ? '900px' : '950px'); // re-measures the range
			await expect(sep(h.page)).toHaveAttribute('aria-valuemax', pri ? '780' : '830');
			expect(await panel(h.page).evaluate((e) => [e.style.getPropertyValue('width'), e.style.getPropertyPriority('width')])).toEqual(['333px', pri]);
		}
	});

	test('bind:width to an undefined value: the default applies, and a resize writes the width back', async ({ h }) => {
		await wide(h);
		await mount(h, { width: undefined }, {}, ['width']);
		expect(await h.val('width')).toBeUndefined();
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
		await expect.poll(() => pw(h.page)).toBe(360);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('376px');
		await h.page.keyboard.press('Enter'); // back to the mount value: undefined, the default
		expect(await h.val('width')).toBeUndefined();
		await expect.poll(() => pw(h.page)).toBe(360);
	});

	test('a drag cut short by the switch to a sheet ends cleanly, and a focused separator hands its focus to the sheet handle', async ({ h }) => {
		await wide(h);
		await mount(h);
		const b = (await sep(h.page).boundingBox())!;
		const x = b.x + b.width / 2, y = b.y + 100;
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x + 40, y, { steps: 3 });
		expect(await h.val('width')).toBe('400px');
		await h.page.setViewportSize({ width: 390, height: 800 });
		await expect(panel(h.page)).not.toHaveAttribute('data-resizing');
		await h.page.mouse.move(x + 200, y, { steps: 3 }); // nothing follows any more
		await h.page.mouse.up();
		expect(await h.val('width')).toBe('400px');
		expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('');
		// back at the side, then the separator focused while the viewport narrows
		await h.page.setViewportSize({ width: 1100, height: 800 });
		await expect(sep(h.page)).toHaveAttribute('tabindex', '0');
		await sep(h.page).focus();
		await h.page.setViewportSize({ width: 390, height: 800 });
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeFocused();
		expect(h.errors).toEqual([]);
	});

	test('a sheetBelow that is not a length means no sheet: the separator stays and works', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, { appWidth: 380 }, { sheetBelow: 'wide' });
		await expect(sep(h.page)).toBeVisible();
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeHidden();
		await sep(h.page).focus();
		await h.page.keyboard.press('Home');
		expect(await h.val('width')).toBe('120px');
	});

	test('a 20-step drag reads layout a bounded number of times and writes storage once, at its end', async ({ h }) => {
		const KEY = 'rp-perf-437';
		await wide(h);
		await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		await mount(h, { persist: KEY });
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
		const b = (await sep(h.page).boundingBox())!;
		const x = b.x + b.width / 2, y = b.y + 100;
		await h.page.evaluate(() => {
			const w = window as any;
			w.__count = { rects: 0, sets: 0 };
			w.__orig = [Element.prototype.getBoundingClientRect, Storage.prototype.setItem];
			Element.prototype.getBoundingClientRect = function (this: Element) { w.__count.rects++; return w.__orig[0].call(this); };
			Storage.prototype.setItem = function (this: Storage, k: string, v: string) { w.__count.sets++; return w.__orig[1].call(this, k, v); };
		});
		try {
			await h.page.mouse.move(x, y);
			await h.page.mouse.down();
			await h.page.mouse.move(x + 100, y, { steps: 20 });
			await h.page.mouse.up();
			await h.page.waitForTimeout(500);
			const c = await h.page.evaluate(() => (window as any).__count);
			expect(c.rects).toBeLessThanOrEqual(4);
			expect(c.sets).toBe(1);
			expect(await h.page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('460px');
		} finally {
			await h.page.evaluate((k) => {
				const w = window as any;
				[Element.prototype.getBoundingClientRect, Storage.prototype.setItem] = w.__orig;
				delete w.__orig;
				delete w.__count;
				localStorage.removeItem(k);
			}, KEY);
		}
	});

	test('bind:width both ways: a number stays a number, and a write from the app moves the edge', async ({ h }) => {
		await wide(h);
		await mount(h, { width: 300 });
		await expect.poll(() => pw(h.page)).toBe(300);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe(316);
		await h.set('width', 250);
		await expect.poll(() => pw(h.page)).toBe(250);
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '250');
		await h.set('width', '20rem');
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '320');
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('304px');
		await h.page.keyboard.press('Enter'); // the mount width, a number again
		expect(await h.val('width')).toBe(300);
	});

	test('relative lengths are measured: a percent width and a rem minWidth', async ({ h }) => {
		await wide(h);
		await mount(h, { width: '50%', minWidth: '10rem', appWidth: 800 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '400');
		await sep(h.page).focus();
		await h.page.keyboard.press('Home');
		expect(await h.val('width')).toBe('160px');
		await h.page.keyboard.press('Enter');
		expect(await h.val('width')).toBe('50%');
		await expect.poll(() => pw(h.page)).toBe(400);
	});

	test('persist: written only after a resize, restored on a remount in the prop type, bad values ignored, in-range clamped, forgotten by Enter', async ({ h }) => {
		const KEY = 'rp-width-437-remount';
		const stored = () => h.page.evaluate((k) => localStorage.getItem(k), KEY);
		const put = (v: string) => h.page.evaluate(([k, x]) => localStorage.setItem(k, x), [KEY, v] as const);
		await wide(h);
		await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		try {
			await mount(h, { persist: KEY });
			await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
			await h.settle(400);
			expect(await stored()).toBeNull(); // nothing is written on mount
			await sep(h.page).focus();
			await h.page.keyboard.press('Shift+ArrowRight');
			await expect.poll(stored).toBe('440px');
			await h.reset();
			await mount(h, { persist: KEY });
			await expect.poll(() => pw(h.page)).toBe(440);
			expect(await h.val('width')).toBe('440px');
			// restored in the type the prop has: a number stays a number
			await mount(h, { persist: KEY, width: 200 });
			await expect.poll(() => h.val('width')).toBe(440);
			// anything but a positive px length is ignored (and left alone)
			for (const bad of ['foo', '0', '5', '0px', '-5px', 'calc(100000px * 10)', '1px;}body{x:y']) {
				await put(bad);
				await mount(h, { persist: KEY });
				await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
				await h.settle(50);
				expect(await h.val('width'), bad).toBe('360px');
				expect(await stored()).toBe(bad);
			}
			// a px length out of range is clamped into it
			await put('5px');
			await mount(h, { persist: KEY });
			await expect.poll(() => h.val('width')).toBe('120px');
			await put('99999px');
			await mount(h, { persist: KEY });
			const max = await sep(h.page).getAttribute('aria-valuemax');
			await expect.poll(() => h.val('width')).toBe(`${max}px`);
			// Enter goes back to the mount width and forgets the stored one
			await sep(h.page).focus();
			await h.page.keyboard.press('Enter');
			expect(await h.val('width')).toBe('360px');
			expect(await stored()).toBeNull();
			// storage that throws: the panel still works, nothing is remembered
			await h.page.evaluate(() => {
				const w = window as any;
				w.__orig = [Storage.prototype.getItem, Storage.prototype.setItem];
				Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new Error('denied'); };
			});
			await mount(h, { persist: KEY });
			await sep(h.page).focus();
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('width')).toBe('376px');
			await h.settle(400);
		} finally {
			await h.page.evaluate(() => { const w = window as any; if (w.__orig) [Storage.prototype.getItem, Storage.prototype.setItem] = w.__orig; delete w.__orig; });
		}
		// without resizable nothing is read or written
		await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		await h.mount('ResponsivePanel', {}, { props: { persist: KEY } });
		await h.settle();
		expect(await stored()).toBeNull();
	});

	test('narrow: still a bottom sheet with its snaps and no separator; back at the side the separator returns', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, {}, { snap: 1 });
		const b = (await panel(h.page).boundingBox())!;
		expect(Math.round(b.height)).toBe(400);
		expect(Math.round(b.width)).toBe(390);
		await expect(sep(h.page)).toHaveCount(0); // not displayed, so not in the accessibility tree or the tab order
		await expect(panel(h.page).locator('.edge')).toBeHidden();
		await expect(panel(h.page).locator('.edge')).not.toHaveAttribute('aria-valuenow');
		// even a scripted key or press on the hidden separator does nothing to a sheet
		await panel(h.page).locator('.edge').evaluate((e) => {
			e.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
			e.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true }));
		});
		expect(await h.val('width')).toBe('360px');
		await expect(panel(h.page)).not.toHaveAttribute('data-resizing');
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeVisible();
		expect(await panel(h.page).evaluate((e) => getComputedStyle(e).overflow)).toBe('hidden');
		await h.page.setViewportSize({ width: 1100, height: 800 });
		await expect(sep(h.page)).toBeVisible();
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeHidden();
	});

	test('translated label, an explicit handleLabel, and axe in light and dark', async ({ h }) => {
		await wide(h);
		await mount(h, {}, { labels: true });
		await expect(h.page.getByRole('separator', { name: 'Redimensionner le panneau' })).toBeVisible();
		await mount(h, { handleLabel: 'Resize layers' });
		await expect(h.page.getByRole('separator', { name: 'Resize layers' })).toBeVisible();
		await mount(h);
		await sep(h.page).focus();
		for (const t of ['light', 'dark'] as const) {
			await h.theme(t);
			expect(await h.axe()).toEqual([]);
		}
		await h.theme('system');
		expect(await h.audit()).toEqual([]);
	});

	test('coarse pointer: a 24px hit area on the edge, the panel does not move, and a finger drag resizes', async ({ browser, h }) => {
		test.setTimeout(240_000); // a fresh page loads the whole harness
		await withFreshPage(browser, originOf(h), async (f) => {
			expect(await f.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			await mount(f);
			const p = (await panel(f.page).boundingBox())!, b = (await sep(f.page).boundingBox())!;
			expect(b.width).toBe(24);
			onEdge(b, p, 'right');
			expect(Math.round(p.width)).toBe(360);
			await f.page.touchscreen.tap(b.x + b.width / 2, b.y + 50); // a tap does not resize
			expect(await f.val('width')).toBe('360px');
			// a finger drag (real touch events) resizes
			const cdp = await f.page.context().newCDPSession(f.page);
			const x = b.x + b.width / 2, y = b.y + 100;
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
			for (let i = 1; i <= 5; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 10, y }] });
			await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
			await expect.poll(() => f.val('width')).toBe('410px');
			expect(Math.round((await panel(f.page).boundingBox())!.width)).toBe(410);
		}, { hasTouch: true, isMobile: true, viewport: { width: 1100, height: 800 } });
	});

	test('two resizable panels on one page, left and right, each with its own persist key: no interference, restored on a remount, mirrored right to left', async ({ h }) => {
		const f = h;
		const clear = () => f.page.evaluate(() => ['rp-tools', 'rp-layers'].forEach((k) => localStorage.removeItem(k)));
		{
			await f.page.setViewportSize({ width: 1100, height: 800 });
			await clear();
			const both = (extra: Record<string, unknown> = {}) => f.mount('ResponsivePanel', {}, { props: { pair: true, resizable: true, persist: 'rp-tools', persist2: 'rp-layers', width2: '300px', ...extra }, bind: ['width2'] });
			const tools = f.page.getByRole('separator', { name: 'Resize tools' }), layers = f.page.getByRole('separator', { name: 'Resize layers' });
			const box = (name: string) => f.page.getByRole('region', { name }).boundingBox().then((b) => b!);
			await both();
			const app = (await f.page.getByTestId('app').boundingBox())!;
			// the right panel's separator is on its left edge, the left panel's on its right edge
			const l = await box('Tools'), r = await box('Layers');
			expect(Math.round(r.x + r.width)).toBe(Math.round(app.x + app.width));
			onEdge((await layers.boundingBox())!, r, 'left');
			onEdge((await tools.boundingBox())!, l, 'right');
			await expect(tools).toHaveAttribute('aria-valuemax', String(Math.round(app.width - 300 - 120))); // the row less the other panel and the reserve
			await expect(layers).toHaveAttribute('aria-valuenow', '300');

			await layers.focus();
			await f.page.keyboard.press('ArrowLeft'); // widens the right panel
			await f.page.keyboard.press('ArrowLeft');
			expect(await f.val('width2')).toBe('332px');
			expect(await f.val('width')).toBe('360px');
			expect(Math.round((await box('Tools')).width)).toBe(360);
			const r2 = await box('Layers');
			expect(Math.round(r2.width)).toBe(332);
			expect(Math.round(r2.x + r2.width)).toBe(Math.round(app.x + app.width)); // its outer edge stays on the row's edge
			// dragging the left panel moves only the left panel
			const t = (await tools.boundingBox())!;
			await f.page.mouse.move(t.x + t.width / 2, t.y + 100);
			await f.page.mouse.down();
			await f.page.mouse.move(t.x + t.width / 2 + 20, t.y + 100, { steps: 4 });
			await f.page.mouse.up();
			expect(await f.val('width')).toBe('380px');
			expect(await f.val('width2')).toBe('332px');
			await expect.poll(() => f.page.evaluate(() => [localStorage.getItem('rp-tools'), localStorage.getItem('rp-layers')])).toEqual(['380px', '332px']);
			// Enter resets each to its own mount width
			await layers.focus();
			await f.page.keyboard.press('Enter');
			expect(await f.val('width2')).toBe('300px');
			expect(await f.val('width')).toBe('380px');
			await f.page.keyboard.press('ArrowLeft');

			await f.reset();
			await both();
			await expect.poll(async () => [Math.round((await box('Tools')).width), Math.round((await box('Layers')).width)]).toEqual([380, 316]);
			expect(await f.val('width2')).toBe('316px');
			expect(await f.audit()).toEqual([]);
			expect(await f.axe()).toEqual([]);

			// right to left the row is mirrored: the right panel docks on the left, its separator on its right edge, and ArrowRight widens it
			await clear();
			await both({ appDir: 'rtl' });
			const rr = await box('Layers');
			expect(Math.round(rr.x)).toBe(Math.round(app.x));
			onEdge((await layers.boundingBox())!, rr, 'right');
			await layers.focus();
			await f.page.keyboard.press('ArrowRight');
			expect(await f.val('width2')).toBe('316px');
			await tools.focus();
			await f.page.keyboard.press('ArrowLeft'); // the left panel is on the right now: ArrowLeft widens it
			expect(await f.val('width')).toBe('376px');
			expect(await f.val('width2')).toBe('316px');

			// End on both separators: the map keeps the reserve and the right panel stays on screen
			await f.reset(); // (writes the RTL widths still pending, then they are cleared)
			await clear();
			await both();
			await tools.focus();
			await f.page.keyboard.press('End');
			await layers.focus();
			await f.page.keyboard.press('End');
			await tools.focus();
			await f.page.keyboard.press('End');
			const map = (await f.page.getByTestId('map').boundingBox())!, rEnd = await box('Layers');
			expect(Math.round(map.width)).toBeGreaterThanOrEqual(120);
			expect(rEnd.x + rEnd.width).toBeLessThanOrEqual(app.x + app.width + 0.5);
			expect(Math.round(rEnd.width)).toBe(300);
			await expect(layers).toBeInViewport();

			// one key on two mounted panels: a development warning
			await both({ persist2: 'rp-tools' });
			await expect.poll(() => f.warnings.some((w) => /share the persist key "rp-tools"/.test(w))).toBe(true);
			f.warnings.length = 0;
			await clear();
		}
	});
});
