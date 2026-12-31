import type { Browser, Page } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// #215: BottomSheet (snap points, drag with velocity, tap to cycle, keyboard, bound height/inset, on-screen keyboard)
// and the public useVisualViewport() helper with the --tr-keyboard-inset variable.
const W = 390, H = 800;
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const sheet = (p: Page) => p.getByRole('region', { name: 'Sheet' });
const handle = (p: Page) => p.getByRole('button', { name: 'Resize sheet' });
const hOf = async (p: Page) => Math.round((await sheet(p).boundingBox())!.height);
const settled = (p: Page) => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
const mount = (h: Harness, c: Record<string, any> = {}) => h.mount('BottomSheet', c);
const center = async (p: Page) => { const b = (await handle(p).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
/**
 * The sheet reads velocity from the events' own timeStamps, so a gesture is replayed with explicit CDP timestamps (#446):
 * the wall-clock gaps between Playwright's input calls (long on a loaded runner) never show up as a slower pointer.
 * `at(ms)` is the CDP timestamp `ms` of event time after the gesture starts. A gesture starts no earlier than 50 ms after the last event stamped
 * so far (a release is stamped ahead of the wall clock), so event time never runs backwards from one gesture to the next.
 */
let lastStamp = 0;
const eventClock = () => {
	const t0 = Math.max(Date.now() / 1000, lastStamp + 0.05);
	return (ms: number) => (lastStamp = Math.max(lastStamp, t0 + ms / 1000), t0 + ms / 1000);
};
/** A mouse drag by dy px in `steps` moves 16 ms apart; `pause` ms of event time pass before the release, so the pointer carries no velocity. */
async function drag(p: Page, dy: number, pause = 0, steps = 6) {
	const { x, y } = await center(p);
	const cdp = await p.context().newCDPSession(p);
	const at = eventClock();
	const mouse = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', my: number, ms: number) =>
		cdp.send('Input.dispatchMouseEvent', { type, x, y: my, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, timestamp: at(ms) });
	// the button is always let go and the session detached, so a gesture that fails part-way leaves no button down on the shared page
	let done = false;
	try {
		await mouse('mousePressed', y, 0);
		for (let i = 1; i <= steps; i++) await mouse('mouseMoved', y + (dy * i) / steps, 16 * i);
		await mouse('mouseReleased', y + dy, 16 * steps + pause);
		done = true;
	} finally {
		if (!done) await mouse('mouseReleased', y + dy, 16 * steps + pause).catch(() => {});
		await cdp.detach().catch(() => {});
	}
	await settled(p);
}
const vars = (p: Page) => p.evaluate(() => { const s = document.documentElement.style; return [s.getPropertyValue('--tr-vvh'), s.getPropertyValue('--tr-vv-top'), s.getPropertyValue('--tr-keyboard-inset')]; });

test.beforeEach(async ({ h }) => { await h.page.setViewportSize({ width: W, height: H }); });

test.describe('BottomSheet', () => {
	test('renders at the peek, non-modal, with the handle wired up', async ({ h }) => {
		await mount(h, { snap: 0 });
		expect(await hOf(h.page)).toBe(120);
		await expect(handle(h.page)).toHaveAttribute('aria-expanded', 'false');
		const body = await h.page.locator('.tr-bottom-sheet .body').getAttribute('id');
		await expect(handle(h.page)).toHaveAttribute('aria-controls', body!);
		expect(await handle(h.page).evaluate((e) => e.children.length)).toBe(0);
		// the page behind stays interactive: nothing is modal and a click reaches it
		await h.page.getByTestId('behind').click();
		expect(await h.page.evaluate(() => document.querySelector('dialog[open]'))).toBeNull();
		expect(await h.audit()).toEqual([]);
	});

	test('rests at the snap it is given: peek, half and full of the viewport', async ({ h }) => {
		await mount(h, { snap: 1 });
		expect(await hOf(h.page)).toBe(H / 2);
		await expect(handle(h.page)).toHaveAttribute('aria-expanded', 'true');
		await h.set('snap', 2);
		await settled(h.page);
		expect(await hOf(h.page)).toBe(H);
		await h.set('snap', 9); // out of range clamps to the last
		await settled(h.page);
		expect(await hOf(h.page)).toBe(H);
	});

	test('configurable snaps in px', async ({ h }) => {
		await mount(h, { snaps: 'px', snap: 1 });
		expect(await hOf(h.page)).toBe(200);
		await h.set('snap', 2);
		await settled(h.page);
		expect(await hOf(h.page)).toBe(320);
	});

	test('tapping the handle cycles the snaps and wraps', async ({ h }) => {
		await mount(h, { snap: 0 });
		for (const [i, px] of [[1, H / 2], [2, H], [0, 120]] as const) {
			await handle(h.page).click();
			await settled(h.page);
			expect(await h.val('snap')).toBe(i);
			expect(await hOf(h.page)).toBe(px);
		}
	});

	test('a slow drag follows the pointer and settles on the nearest snap', async ({ h }) => {
		await mount(h, { snap: 0 });
		const { x, y } = await center(h.page);
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x, y - 100, { steps: 5 });
		expect(await hOf(h.page)).toBe(220); // follows the pointer
		await expect(sheet(h.page)).toHaveAttribute('data-dragging', 'true');
		await h.page.waitForTimeout(150);
		await h.page.mouse.up();
		await settled(h.page);
		expect(await h.val('snap')).toBe(0); // 220 is nearer to 120 than to 400
		expect(await hOf(h.page)).toBe(120);
		await drag(h.page, -230, 150);
		expect(await h.val('snap')).toBe(1);
		expect(await hOf(h.page)).toBe(H / 2);
	});

	test('a drag is clamped to the first and last snap and does not count as a tap', async ({ h }) => {
		await mount(h, { snap: 1 });
		await drag(h.page, 600, 150);
		expect(await h.val('snap')).toBe(0);
		await drag(h.page, -900, 150);
		expect(await h.val('snap')).toBe(2);
		expect(await hOf(h.page)).toBe(H);
	});

	test('a quick flick goes a snap further than a slow drag of the same distance', async ({ h }) => {
		await mount(h, { snap: 0 });
		await drag(h.page, -60, 150, 4);
		expect(await h.val('snap')).toBe(0);
		await drag(h.page, -60, 0, 2);
		expect(await h.val('snap')).toBe(1);
		await drag(h.page, 60, 0, 2); // flick down from half
		expect(await h.val('snap')).toBe(0);
	});

	test('however fast the flick, it goes one snap further, not past several (the velocity nudge is bounded)', async ({ h }) => {
		await mount(h, { snap: 0 });
		// back-to-back events: microseconds apart, so the measured velocity is enormous (stamped explicitly: a synthetic event's own
		// timeStamp is coarsened, so two dispatched within one tick could read as simultaneous and carry no velocity at all)
		await h.page.evaluate(() => {
			const el = document.querySelector('.tr-bottom-sheet .handle')!;
			const r = el.getBoundingClientRect();
			const t0 = performance.now();
			const ev = (t: string, y: number, target: EventTarget, us: number) => {
				const e = new PointerEvent(t, { pointerId: 9, clientX: r.x + 50, clientY: y, button: 0, bubbles: true, isPrimary: true });
				Object.defineProperty(e, 'timeStamp', { value: t0 + us / 1000 });
				target.dispatchEvent(e);
			};
			ev('pointerdown', r.y + 10, el, 0);
			ev('pointermove', r.y - 20, window, 5);
			ev('pointermove', r.y - 50, window, 10);
			ev('pointerup', r.y - 50, window, 15);
		});
		await settled(h.page);
		expect(await h.val('snap')).toBe(1);
	});

	test('a flick a busy main thread coalesced into one pointermove still carries its velocity (#446)', async ({ h }) => {
		await mount(h, { snap: 0 });
		// the whole 60 px flick arrives as a single pointermove whose coalesced events hold the points the pointer passed through
		await h.page.evaluate(() => {
			const el = document.querySelector('.tr-bottom-sheet .handle')!;
			const r = el.getBoundingClientRect();
			const t0 = performance.now();
			const pe = (t: string, y: number, ms: number, init: PointerEventInit = {}) => {
				const e = new PointerEvent(t, { pointerId: 11, clientX: r.x + 50, clientY: y, button: 0, bubbles: true, isPrimary: true, ...init });
				Object.defineProperty(e, 'timeStamp', { value: t0 + ms });
				return e;
			};
			el.dispatchEvent(pe('pointerdown', r.y + 10, 0));
			const pts = [1, 2, 3, 4].map((i) => pe('pointermove', r.y + 10 - 15 * i, 16 * i));
			window.dispatchEvent(pe('pointermove', r.y - 50, 64, { coalescedEvents: pts }));
			window.dispatchEvent(pe('pointerup', r.y - 50, 64));
		});
		await settled(h.page);
		expect(await h.val('snap')).toBe(1);
	});

	test('without getCoalescedEvents (Safari, an insecure origin) every pointermove is still a velocity sample', async ({ h }) => {
		await mount(h, { snap: 0 });
		// the page is shared by the worker: the method is put back whatever happens
		try {
			await h.page.evaluate(() => {
				const w = window as unknown as { __gce?: PropertyDescriptor };
				w.__gce = Object.getOwnPropertyDescriptor(PointerEvent.prototype, 'getCoalescedEvents');
				delete (PointerEvent.prototype as Partial<PointerEvent>).getCoalescedEvents;
				const el = document.querySelector('.tr-bottom-sheet .handle')!;
				const r = el.getBoundingClientRect();
				const t0 = performance.now();
				const pe = (t: string, y: number, ms: number) => {
					const e = new PointerEvent(t, { pointerId: 12, clientX: r.x + 50, clientY: y, button: 0, bubbles: true, isPrimary: true });
					Object.defineProperty(e, 'timeStamp', { value: t0 + ms });
					return e;
				};
				el.dispatchEvent(pe('pointerdown', r.y + 10, 0));
				for (const i of [1, 2, 3, 4]) window.dispatchEvent(pe('pointermove', r.y + 10 - 15 * i, 16 * i));
				window.dispatchEvent(pe('pointerup', r.y - 50, 64));
			});
			await settled(h.page);
			expect(await h.val('snap')).toBe(1);
		} finally {
			await h.page.evaluate(() => {
				const w = window as unknown as { __gce?: PropertyDescriptor };
				if (w.__gce) Object.defineProperty(PointerEvent.prototype, 'getCoalescedEvents', w.__gce);
				delete w.__gce;
			});
		}
	});

	test('a press that barely moves is a tap, and a cancelled drag settles on the nearest snap', async ({ h }) => {
		await mount(h, { snap: 0 });
		const { x, y } = await center(h.page);
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x, y - 1);
		await h.page.mouse.up();
		await settled(h.page);
		expect(await h.val('snap')).toBe(1);
		await h.page.evaluate(() => {
			const el = document.querySelector('.tr-bottom-sheet .handle')!;
			const r = el.getBoundingClientRect();
			const ev = (t: string, y: number, target: EventTarget) => target.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: r.x + 50, clientY: y, button: 0, bubbles: true, isPrimary: true }));
			ev('pointerdown', r.y + 10, el);
			ev('pointerdown', r.y + 10, el); // a second press while one drag runs is ignored
			ev('pointermove', r.y + 200, window);
			ev('pointermove', r.y + 250, window);
			ev('pointercancel', r.y + 250, window);
		});
		await settled(h.page);
		expect(await h.val('snap')).toBe(0); // dragged down to 150px, which is nearest the peek
	});

	test('a secondary mouse button does not start a drag', async ({ h }) => {
		await mount(h, { snap: 0 });
		const { x, y } = await center(h.page);
		await h.page.mouse.move(x, y);
		await h.page.mouse.down({ button: 'right' });
		await h.page.mouse.move(x, y - 100, { steps: 3 });
		await h.page.mouse.up({ button: 'right' });
		expect(await hOf(h.page)).toBe(120);
	});

	test('the handle takes arrow keys, Home and End; Escape lowers one snap', async ({ h }) => {
		await mount(h, { snap: 0 });
		await handle(h.page).focus();
		for (const [key, snap] of [['ArrowUp', 1], ['ArrowUp', 2], ['ArrowUp', 2], ['ArrowDown', 1], ['End', 2], ['Home', 0], ['ArrowDown', 0]] as const) {
			await h.page.keyboard.press(key);
			expect(await h.val('snap')).toBe(snap);
		}
		await h.page.keyboard.press('x');
		expect(await h.val('snap')).toBe(0);
		await h.set('snap', 2);
		await handle(h.page).focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(1);
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(0);
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(0);
		await expect(handle(h.page)).toBeFocused();
	});

	test('Escape from inside the sheet lowers it, but not when it came from a layer above', async ({ h }) => {
		await mount(h, { snap: 2, field: true });
		await h.page.getByLabel('Message').focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(1);
		await h.page.evaluate(() => {
			const p = document.createElement('div');
			p.setAttribute('data-tr-popover', '');
			p.tabIndex = 0;
			p.id = 'fake-pop';
			document.querySelector('.tr-bottom-sheet .body')!.append(p);
		});
		await h.page.locator('#fake-pop').focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('snap')).toBe(1);
	});

	test('bind:height and bind:inset follow the sheet and let the content behind pad itself', async ({ h }) => {
		await mount(h, { snap: 0 });
		await expect.poll(() => h.val('height')).toBe(120);
		expect(await h.val('inset')).toBe(120);
		expect(await h.page.getByTestId('behind').evaluate((e) => getComputedStyle(e).paddingBottom)).toBe('120px');
		await h.set('snap', 1);
		await expect.poll(() => h.val('height')).toBe(400);
		expect(await h.val('inset')).toBe(400);
		await handle(h.page).focus();
		await h.page.keyboard.press('Home');
		await expect.poll(() => h.val('height')).toBe(120);
	});

	test('respects reduced motion', async ({ h }) => {
		await mount(h, { snap: 0 });
		expect(parseFloat(await sheet(h.page).evaluate((e) => getComputedStyle(e).transitionDuration))).toBeGreaterThan(0.001);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		expect(parseFloat(await sheet(h.page).evaluate((e) => getComputedStyle(e).transitionDuration))).toBeLessThan(0.001);
		await h.page.emulateMedia({ reducedMotion: null });
	});

	test('is a fixed overlay along the bottom edge', async ({ h }) => {
		await mount(h, { snap: 0 });
		expect(await sheet(h.page).evaluate((e) => getComputedStyle(e).position)).toBe('fixed');
		const b = (await sheet(h.page).boundingBox())!;
		expect(Math.round(b.y + b.height)).toBe(H);
		expect(b.width).toBe(W);
	});
});

test.describe('on-screen keyboard (#215)', () => {
	const stub = (h: Harness) => h.page.evaluate((full) => {
		const vv: any = new EventTarget();
		vv.height = full; vv.offsetTop = 0; vv.width = 390;
		Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
	}, H);
	const keyboard = (h: Harness, height: number, offsetTop = 0) => h.page.evaluate(([ht, top]) => {
		const vv: any = window.visualViewport;
		vv.height = ht; vv.offsetTop = top;
		vv.dispatchEvent(new Event('resize'));
		return Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
	}, [height, offsetTop] as const);
	test.beforeEach(async ({ h }) => { await stub(h); });
	test.afterEach(async ({ h }) => { await h.page.evaluate(() => { delete (window as any).visualViewport; }); });

	test('sets --tr-keyboard-inset, rides above the keyboard, shrinks the full snap and clears on unmount', async ({ h }) => {
		await mount(h, { snap: 2, field: true });
		expect(await vars(h.page)).toEqual([`${H}px`, '0px', '0px']);
		expect(await hOf(h.page)).toBe(H);
		await keyboard(h, 500);
		expect(await vars(h.page)).toEqual(['500px', '0px', '300px']);
		const b = (await sheet(h.page).boundingBox())!;
		expect(Math.round(b.y + b.height)).toBe(500);
		expect(Math.round(b.height)).toBe(500);
		await expect.poll(() => h.val('height')).toBe(500);
		expect(await h.val('inset')).toBe(800);
		// the half snap resolves against the visible viewport, and the inset adds the keyboard
		await h.set('snap', 1);
		await settled(h.page);
		await expect.poll(() => h.val('height')).toBe(250);
		expect(await h.val('inset')).toBe(550);
		await keyboard(h, 800);
		await expect.poll(() => h.val('inset')).toBe(400);
		await h.clear();
		await expect.poll(() => vars(h.page)).toEqual(['', '', '']);
	});

	test('the offset of a scrolled visual viewport is not counted as the keyboard', async ({ h }) => {
		await mount(h, { snap: 0 });
		await keyboard(h, 500, 100);
		expect((await vars(h.page))[2]).toBe('200px');
		await keyboard(h, 800, 50); // taller than what is left: never negative
		expect((await vars(h.page))[2]).toBe('0px');
	});

	test('useVisualViewport works as a function and an action, ref-counted', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const path = '/src/lib/viewport.ts';
			const m = await import(/* @vite-ignore */ path);
			const read = () => document.documentElement.style.getPropertyValue('--tr-keyboard-inset');
			const a = m.useVisualViewport(), b = m.useVisualViewport(document.body);
			const on = read();
			a();
			const still = read();
			b.destroy();
			return [on, still, read()];
		});
		expect(r).toEqual(['0px', '0px', '']);
	});

	test('without visualViewport nothing is set and the sheet still works', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).visualViewport; Object.defineProperty(window, 'visualViewport', { value: null, configurable: true }); });
		await mount(h, { snap: 1 });
		expect(await vars(h.page)).toEqual(['', '', '']);
		expect(await hOf(h.page)).toBe(H / 2);
	});
});

async function phone(browser: Browser) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: W, height: H }, baseURL: base });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	await page.evaluate(() => (window as any).__h.mount('BottomSheet', { snap: 0 }, {}));
	const cdp = await ctx.newCDPSession(page);
	// `ms`: event time since the gesture's touchStart (see eventClock), which restarts the clock
	let at = eventClock();
	const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number, ms = 0) => {
		if (type === 'touchStart') at = eventClock();
		return cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }], timestamp: at(ms) });
	};
	const val = (k: string) => page.evaluate((key) => (window as any).__h.state().vals[key], k);
	return { ctx, page, touch, val };
}

test.describe('BottomSheet on touch', () => {
	test('dragging the handle with a finger follows it for the whole gesture and snaps by velocity', async ({ browser }) => {
		const { ctx, page, touch, val } = await phone(browser);
		const { x, y } = await center(page);
		await touch('touchStart', x, y);
		for (let i = 1; i <= 6; i++) {
			await touch('touchMove', x, y - i * 30, 20 * i);
		}
		// every step is still being followed: the implicit touch capture did not end the drag
		expect(await hOf(page)).toBe(120 + 180);
		await touch('touchEnd', x, y - 180, 20 * 6 + 200); // rested 200 ms: no velocity
		await settled(page);
		expect(await val('snap')).toBe(1); // 300 is nearer to 400 than to 120
		// a quick flick up from half reaches full
		const b = await center(page);
		await touch('touchStart', b.x, b.y);
		await touch('touchMove', b.x, b.y - 40, 16);
		await touch('touchMove', b.x, b.y - 80, 32);
		await touch('touchEnd', b.x, b.y - 80, 32);
		await settled(page);
		expect(await val('snap')).toBe(2);
		await ctx.close();
	});

	test('a tap on the handle cycles the snaps', async ({ browser }) => {
		const { ctx, page, val } = await phone(browser);
		await handle(page).tap();
		await settled(page);
		expect(await val('snap')).toBe(1);
		await handle(page).tap();
		await settled(page);
		expect(await val('snap')).toBe(2);
		await ctx.close();
	});
});
