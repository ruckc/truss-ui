import { test, expect, type Harness } from './fixtures';

// Carousel (#237): the WAI-ARIA carousel pattern on a scroll-snap strip.

const mount = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}) => h.mount('Carousel', { count: 4, dots: true, arrows: true, loop: true, autoplay: false, linked: true, ...combo }, { props });
const region = (h: Harness) => h.stage.getByRole('region', { name: 'Stories' });
const strip = (h: Harness) => region(h).locator('.vp');
const dots = (h: Harness) => region(h).getByRole('group', { name: 'Choose a slide' }).getByRole('button');
const next = (h: Harness) => region(h).getByRole('button', { name: 'Next slide' });
const prev = (h: Harness) => region(h).getByRole('button', { name: 'Previous slide' });
const current = async (h: Harness) => (await dots(h).evaluateAll((els) => els.findIndex((e) => e.getAttribute('aria-current') === 'true')));
/** The strip has finished scrolling to slide `i`. */
const settledAt = (h: Harness, i: number) =>
	expect.poll(() => strip(h).evaluate((el) => Math.round(Math.abs(el.scrollLeft) / el.clientWidth))).toBe(i);
/** Which slide is in view, by where it is on screen (whatever the direction). */
const shown = (h: Harness) => strip(h).evaluate((el) => {
	const box = el.getBoundingClientRect();
	return [...el.querySelectorAll('.sl')].findIndex((s) => Math.abs(s.getBoundingClientRect().left - box.left) < 1);
});
/**
 * Every slide the carousel moved to, in order (`onchange`). Autoplay is checked on this history, not by polling the current slide:
 * four slides at 250 ms come round every second, the same period as expect.poll's later retries, so a poll could see slide 0 on
 * every try while the carousel rotated as it should.
 */
const changes = async (h: Harness) => (await h.events('change')).map((e) => e.args[0] as number);

test.describe('Carousel', () => {
	test('follows the WAI-ARIA carousel pattern', async ({ h }) => {
		await mount(h);
		await expect(region(h)).toHaveAttribute('aria-roledescription', 'carousel');
		const slides = region(h).locator('[aria-roledescription="slide"]');
		await expect(slides).toHaveCount(4);
		await expect(slides.nth(0)).toHaveAttribute('role', 'group');
		await expect(slides.nth(0)).toHaveAttribute('aria-label', '1 of 4');
		await expect(slides.nth(3)).toHaveAttribute('aria-label', '4 of 4');
		await expect(strip(h)).toHaveAttribute('aria-live', 'polite');
		await expect(strip(h)).toHaveAttribute('tabindex', '0');
		await expect(dots(h)).toHaveCount(4);
		await expect(dots(h).nth(0)).toHaveAttribute('aria-current', 'true');
		await expect(dots(h).nth(1)).not.toHaveAttribute('aria-current', /.*/);
		await expect(dots(h).nth(1)).toHaveAccessibleName('Go to slide 2');
		// only the current slide is interactive
		expect(await slides.evaluateAll((els) => els.map((e) => (e as HTMLElement).inert))).toEqual([false, true, true, true]);
		expect(await h.audit()).toEqual([]);
	});

	test('next, previous and the dots move the strip and report the change', async ({ h }) => {
		await mount(h);
		await next(h).click();
		await settledAt(h, 1);
		expect(await current(h)).toBe(1);
		await dots(h).nth(3).click();
		await settledAt(h, 3);
		expect(await current(h)).toBe(3);
		await prev(h).click();
		await settledAt(h, 2);
		expect(await region(h).locator('[aria-roledescription="slide"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).inert))).toEqual([true, true, false, true]);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([1, 3, 2]);
		// the focus moved to a clickable control on the new slide
		await region(h).locator('a[data-link="3"]').focus();
		await expect(region(h).locator('a[data-link="3"]')).toBeFocused();
	});

	test('loop wraps from the last slide to the first and back; without it the buttons disable at the ends', async ({ h }) => {
		await mount(h, {}, { loop: true });
		await prev(h).click();
		await settledAt(h, 3);
		await next(h).click();
		await settledAt(h, 0);
		await mount(h, {}, { loop: false });
		await expect(prev(h)).toBeDisabled();
		await dots(h).nth(3).click();
		await settledAt(h, 3);
		await expect(next(h)).toBeDisabled();
		await expect(prev(h)).toBeEnabled();
	});

	test('arrow keys, Home and End on the strip move between slides', async ({ h }) => {
		await mount(h);
		await strip(h).focus();
		await strip(h).press('ArrowRight');
		await settledAt(h, 1);
		await strip(h).press('End');
		await settledAt(h, 3);
		await strip(h).press('ArrowLeft');
		await settledAt(h, 2);
		await strip(h).press('Home');
		await settledAt(h, 0);
		await strip(h).press('Control+ArrowRight');
		await strip(h).press('a');
		await settledAt(h, 0);
		expect(await current(h)).toBe(0);
	});

	test('a swipe (a scroll that settles on another slide) updates the current slide', async ({ h }) => {
		await mount(h);
		await strip(h).evaluate((el) => el.scrollTo({ left: el.clientWidth * 2, behavior: 'instant' }));
		await expect.poll(() => current(h)).toBe(2);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([2]);
		// a scroll that comes back to the same slide changes nothing. Both moves go in one task, so the scroll settles once, where it
		// started: as two evaluate calls a busy page settled in between, and the nudge alone (a directional scroll on a mandatory
		// snap strip) had legitimately snapped to the next slide.
		await strip(h).evaluate((el) => { el.scrollBy({ left: 10, behavior: 'instant' }); el.scrollTo({ left: el.clientWidth * 2, behavior: 'instant' }); });
		await h.settle(200);
		expect((await h.events('change')).length).toBe(1);
	});

	test("a scroll that ends part-way through the carousel's own move does not send it back; the visitor's input takes over", async ({ h }) => {
		await mount(h);
		// Next starts a smooth move to slide 2; a scrollend while it is still on the way (what an overtaken move fires, when autoplay
		// moves on faster than a busy page scrolls) must not read the strip there: that sent `index` back and stalled autoplay
		const at = await strip(h).evaluate(async (el) => {
			(el.closest('section')!.querySelector('[aria-label="Next slide"]') as HTMLElement).click();
			await new Promise((r) => setTimeout(r, 0));
			const pos = el.scrollLeft;
			el.dispatchEvent(new Event('scrollend'));
			return { pos, w: el.clientWidth };
		});
		expect(at.pos).toBeLessThan(at.w / 2); // still nearer slide 1, where reading the strip would have put it
		expect(await current(h)).toBe(1);
		await settledAt(h, 1);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([1]);
		// a plain press on a slide's content is not a swipe (a mouse cannot drag the strip): the move is still the carousel's
		await next(h).click();
		await strip(h).evaluate(async (el) => {
			el.querySelector('[data-current="true"] img')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
			await new Promise((r) => setTimeout(r, 0));
			el.dispatchEvent(new Event('scrollend'));
		});
		expect(await current(h)).toBe(2);
		await settledAt(h, 2);
		// the visitor's own scrolling input on the strip hands it back to them, even in the middle of such a move: a wheel...
		await next(h).click();
		await strip(h).evaluate((el) => { el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, deltaX: 100 })); el.scrollTo({ left: el.clientWidth * 1, behavior: 'instant' }); });
		await expect.poll(() => current(h)).toBe(1);
		await settledAt(h, 1);
		// ...or a middle-button autoscroll
		await next(h).click();
		await strip(h).evaluate((el) => { el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 1 })); el.scrollTo({ left: el.clientWidth * 3, behavior: 'instant' }); });
		await expect.poll(() => current(h)).toBe(3);
		await settledAt(h, 3);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([1, 2, 3, 1, 2, 3]);
	});

	test('with a fractional slide width, a scroll after several moves (scrollIntoView, find-in-page) still sets the slide', async ({ h }) => {
		// clientWidth rounds 480.6 to 481 (or 480): slide i rests i x 0.4-0.6 px off i x clientWidth, more than 1 px from slide 3 on
		await mount(h, { width: 480.6 }, { count: 8, loop: false });
		// each move has to finish, not just get past half-way (which is what settledAt sees): a scroll that cuts into the carousel's own
		// move is that move ending part-way, and is rightly not read as the visitor's
		const restingOn = (i: number) => expect.poll(() => strip(h).evaluate((el, i) => Math.abs(el.querySelectorAll('.sl')[i].getBoundingClientRect().left - el.getBoundingClientRect().left), i)).toBeLessThan(1);
		for (let i = 1; i <= 5; i++) {
			await next(h).click();
			await restingOn(i);
		}
		expect(await strip(h).evaluate((el) => Math.abs(el.scrollLeft - 5 * el.clientWidth))).toBeGreaterThan(1);
		expect(await current(h)).toBe(5);
		// a scroll that is no input on the strip: the carousel's move is done, so it is the visitor's
		await strip(h).evaluate((el) => el.querySelectorAll('.sl')[0].scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'start' }));
		await expect.poll(() => current(h)).toBe(0);
		await settledAt(h, 0);
		expect(await strip(h).locator('.sl').first().evaluate((el) => (el as HTMLElement).inert)).toBe(false);
		expect(await changes(h)).toEqual([1, 2, 3, 4, 5, 0]);
	});

	test('without scrollend (older browsers) a swipe still settles, after a pause in the scrolling', async ({ h }) => {
		// the carousel checks for scrollend when it mounts: hide it for this mount, and keep the event itself from reaching the strip
		// for the whole test, so that only the fallback can settle it (both put back on the shared page whatever happens)
		const restore = () => h.page.evaluate(() => {
			const s = (window as any).__noScrollend;
			if (!s) return;
			if (s.d) Object.defineProperty(s.o, 'onscrollend', s.d);
			window.removeEventListener('scrollend', s.stop, true);
			delete (window as any).__noScrollend;
		});
		try {
			const hidden = await h.page.evaluate(() => {
				const stop = (e: Event) => e.stopImmediatePropagation();
				window.addEventListener('scrollend', stop, true);
				(window as any).__noScrollend = { stop };
				for (let o: object | null = window; o; o = Object.getPrototypeOf(o)) {
					const d = Object.getOwnPropertyDescriptor(o, 'onscrollend');
					if (d) { Object.assign((window as any).__noScrollend, { o, d }); delete (o as any).onscrollend; break; }
				}
				return !('onscrollend' in window);
			});
			expect(hidden).toBe(true);
			await mount(h);
			await h.page.evaluate(() => { const s = (window as any).__noScrollend; if (s.d) Object.defineProperty(s.o, 'onscrollend', s.d); s.d = undefined; });
			await strip(h).evaluate((el) => el.scrollTo({ left: el.clientWidth * 2, behavior: 'instant' }));
			await expect.poll(() => current(h)).toBe(2);
			// the carousel's own smooth move pauses along the way too: none of those pauses may set the slide
			await next(h).click();
			await settledAt(h, 3);
			expect(await current(h)).toBe(3);
			expect((await h.events('change')).map((e) => e.args[0])).toEqual([2, 3]);
		} finally {
			await restore();
		}
	});

	test('starts on the given slide; jumping to the current slide does nothing', async ({ h }) => {
		await mount(h, { index: 2 });
		expect(await current(h)).toBe(2);
		await settledAt(h, 2);
		await dots(h).nth(2).click();
		await strip(h).press('Home');
		await settledAt(h, 0);
		await strip(h).press('Home');
		await h.settle(150);
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([0]);
	});

	test('a single slide has no buttons, dots or autoplay control', async ({ h }) => {
		await mount(h, { autoplay: true }, { count: 1 });
		await expect(region(h).getByRole('button')).toHaveCount(0);
		await expect(region(h).locator('a[data-link]')).toHaveCount(1);
	});

	test('dots and arrows can be switched off, and a ratio fixes the height', async ({ h }) => {
		await mount(h, { ratio: 2 }, { dots: false, arrows: false });
		await expect(dots(h)).toHaveCount(0);
		await expect(prev(h)).toHaveCount(0);
		const box = (await strip(h).boundingBox())!;
		expect(box.width / box.height).toBeCloseTo(2, 1);
	});

	test.describe('autoplay', () => {
		test('rotates, shows a stop button, and stops and restarts from it', async ({ h }) => {
			await mount(h, { autoplay: true, interval: 250 });
			await expect(strip(h)).toHaveAttribute('aria-live', 'off');
			await expect(region(h)).toHaveAttribute('data-rotating', 'true');
			await expect.poll(async () => (await changes(h)).slice(0, 2)).toEqual([1, 2]);
			const stop = region(h).getByRole('button', { name: 'Stop automatic slide show' });
			await stop.click();
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
			await expect(strip(h)).toHaveAttribute('aria-live', 'polite');
			const at = await current(h);
			const made = (await changes(h)).length;
			await h.settle(700);
			expect(await current(h)).toBe(at);
			expect(await changes(h)).toHaveLength(made);
			// pressing Start runs it even though the pointer and focus are inside
			await region(h).getByRole('button', { name: 'Start automatic slide show' }).click();
			await expect(region(h)).toHaveAttribute('data-rotating', 'true');
			// it moves on from where it stopped
			await expect.poll(async () => (await changes(h))[made]).toBe((at + 1) % 4);
			// and Stop clears that again
			await region(h).getByRole('button', { name: 'Stop automatic slide show' }).click();
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
		});

		test('pauses while the pointer is over it and while focus is inside it', async ({ h }) => {
			await mount(h, { autoplay: true, interval: 250 });
			await region(h).hover();
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
			const at = await current(h);
			await h.settle(700);
			expect(await current(h)).toBe(at);
			await h.page.mouse.move(0, 0);
			await expect(region(h)).toHaveAttribute('data-rotating', 'true');
			await dots(h).first().focus();
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
			// moving focus between controls inside keeps it paused
			await next(h).focus();
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
			await h.stage.getByTestId('outside').focus();
			await expect(region(h)).toHaveAttribute('data-rotating', 'true');
		});

		test('pauses while the tab is hidden', async ({ h }) => {
			await mount(h, { autoplay: true, interval: 250 });
			await h.page.evaluate(() => {
				Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await expect(region(h)).toHaveAttribute('data-rotating', 'false');
			await h.page.evaluate(() => {
				delete (document as any).hidden;
				document.dispatchEvent(new Event('visibilitychange'));
			});
			await expect(region(h)).toHaveAttribute('data-rotating', 'true');
		});

		test('is off under reduced motion, also when the preference changes while it runs', async ({ h }) => {
			try {
				await h.page.emulateMedia({ reducedMotion: 'reduce' });
				await mount(h, { autoplay: true, interval: 250 });
				await expect(region(h).getByRole('button', { name: /automatic slide show/ })).toHaveCount(0);
				await expect(region(h)).toHaveAttribute('data-rotating', 'false');
				await expect(strip(h)).toHaveAttribute('aria-live', 'polite');
				await expect(strip(h)).toHaveCSS('scroll-behavior', 'auto');
				await h.settle(600);
				expect(await current(h)).toBe(0);
				expect(await changes(h)).toEqual([]);
				await h.page.emulateMedia({ reducedMotion: 'no-preference' });
				await expect(region(h).getByRole('button', { name: 'Stop automatic slide show' })).toBeVisible();
				await expect.poll(async () => (await changes(h))[0]).toBe(1);
				await h.page.emulateMedia({ reducedMotion: 'reduce' });
				await expect(region(h).getByRole('button', { name: /automatic slide show/ })).toHaveCount(0);
			} finally {
				await h.page.emulateMedia({ reducedMotion: 'no-preference' });
			}
		});

		test('holds at the last slide when it does not loop', async ({ h }) => {
			await mount(h, { autoplay: true, interval: 200 }, { loop: false, count: 2 });
			await expect.poll(() => current(h)).toBe(1);
			await h.settle(600);
			expect(await current(h)).toBe(1);
		});
	});

	test.describe('right to left (#366)', () => {
		test('next, previous, the dots and the keys scroll to the slide (scrollLeft runs negative); the first slide is on the right', async ({ h }) => {
			await mount(h, { dir: 'rtl' });
			await expect(region(h)).toHaveAttribute('dir', 'rtl');
			// the previous button sits on the right, its chevron turned to point there
			const [p, n] = [(await prev(h).boundingBox())!, (await next(h).boundingBox())!];
			expect(p.x).toBeGreaterThan(n.x);
			expect(await prev(h).locator('svg').evaluate((e) => getComputedStyle(e).transform)).toBe('matrix(-1, 0, 0, 1, 0, 0)');
			await next(h).click();
			await settledAt(h, 1);
			expect(await strip(h).evaluate((el) => el.scrollLeft)).toBeLessThan(0);
			await expect.poll(() => shown(h)).toBe(1);
			await dots(h).nth(3).click();
			await settledAt(h, 3);
			await expect.poll(() => shown(h)).toBe(3);
			await prev(h).click();
			await settledAt(h, 2);
			await expect.poll(() => shown(h)).toBe(2);
			// the arrow keys go the way the slides lie: ArrowLeft is the next one
			await strip(h).focus();
			await strip(h).press('ArrowLeft');
			await settledAt(h, 3);
			await strip(h).press('ArrowRight');
			await settledAt(h, 2);
			await strip(h).press('Home');
			await settledAt(h, 0);
			await expect.poll(() => shown(h)).toBe(0);
			// all of them settled where they were sent: none of the moves was read back as a swipe somewhere else
			expect(await changes(h)).toEqual([1, 3, 2, 3, 2, 0]);
			expect(await current(h)).toBe(0);
		});

		test("a swipe sets the slide, and the carousel's own move is recognised (not read back part-way)", async ({ h }) => {
			await mount(h, { dir: 'rtl' });
			await strip(h).evaluate((el) => el.scrollTo({ left: -el.clientWidth * 2, behavior: 'instant' }));
			await expect.poll(() => current(h)).toBe(2);
			// an overtaken move's scrollend part-way does not send it back
			const pos = await strip(h).evaluate(async (el) => {
				(el.closest('section')!.querySelector('[aria-label="Next slide"]') as HTMLElement).click();
				await new Promise((r) => setTimeout(r, 0));
				const at = el.scrollLeft;
				el.dispatchEvent(new Event('scrollend'));
				return at / el.clientWidth;
			});
			expect(pos).toBeGreaterThan(-2.5);
			expect(await current(h)).toBe(3);
			// and once its move is done (resting on the slide, not just past half-way), a later scroll that is no input on the strip
			// (scrollIntoView) is the visitor's again
			await expect.poll(() => shown(h)).toBe(3);
			await h.settle(100);
			await strip(h).evaluate((el) => el.querySelectorAll('.sl')[1].scrollIntoView({ behavior: 'instant', block: 'nearest', inline: 'start' }));
			await expect.poll(() => current(h)).toBe(1);
			expect(await changes(h)).toEqual([2, 3, 1]);
		});

		test('autoplay scrolls through the slides', async ({ h }) => {
			await mount(h, { autoplay: true, interval: 250, dir: 'rtl' }, { loop: false });
			await expect.poll(() => changes(h), { timeout: 8000 }).toEqual([1, 2, 3]);
			// it holds at the last slide, and the strip shows it
			await settledAt(h, 3);
			await expect.poll(() => shown(h)).toBe(3);
			await h.settle(400);
			expect(await changes(h)).toEqual([1, 2, 3]);
		});
	});

	test('light and dark themes have no violations', async ({ h }) => {
		await mount(h, { autoplay: true });
		await h.theme('dark');
		expect(await h.audit()).toEqual([]);
	});
});
