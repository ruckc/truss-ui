import type { Locator } from '@playwright/test';
import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// PlaybackControls (#375): a transport for an animation that is not a media element. The owned clock runs on requestAnimationFrame, so the
// tests that play use short intervals and durations and poll for the outcome instead of counting frames.

type Combo = Record<string, unknown>;
const BASE: Combo = { mode: 'labelled', ticks: 'marks', loop: false, clock: true, speeds: 'default', named: true, rtl: false, labels: false };
const mount = (h: Harness, combo: Combo = {}, props: Record<string, unknown> = {}) => h.mount('PlaybackControls', { ...BASE, ...combo }, { props });
const root = (h: Harness) => h.stage.getByTestId('pc');
const btn = (h: Harness, name: string) => root(h).getByRole('button', { name, exact: true });
const slider = (h: Harness) => root(h).getByRole('slider');
const speedMenu = (h: Harness) => root(h).getByRole('combobox', { name: 'Speed' });
const setRange = (l: Locator, v: number) => l.evaluate((el: HTMLInputElement, n) => { el.value = String(n); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
const args = async (h: Harness, name: string) => (await h.events(name)).map((e) => e.args);

test.describe('PlaybackControls (#375)', () => {
	test('a named toolbar with named controls, a slider that reads the step label, a tick per step, and no violations', async ({ h }) => {
		await mount(h);
		await expect(root(h)).toHaveAttribute('role', 'toolbar');
		await expect(root(h)).toHaveAccessibleName('Assembly animation');
		for (const name of ['Previous step', 'Play', 'Next step']) await expect(btn(h, name)).toBeVisible();
		await expect(btn(h, 'Play')).toHaveAttribute('aria-keyshortcuts', /k/i);
		await expect(slider(h)).toHaveAccessibleName('Position');
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 1 of 6: Base');
		await expect(slider(h)).toHaveAttribute('max', '5');
		await expect(speedMenu(h)).toHaveValue('1×');
		await expect(root(h).locator('.tick')).toHaveCount(6);
		await expect(root(h).locator('.readout')).toHaveText('1 / 6Base');
		// at the start, previous is soft disabled: it keeps focus but does nothing
		await expect(btn(h, 'Previous step')).toHaveAttribute('aria-disabled', 'true');
		expect(await h.audit()).toEqual([]);
		await expectNoAxeViolations(h);
		await h.theme('dark');
		await expectNoAxeViolations(h);
	});

	test('the toolbar name defaults to the label; tick labels, numbered steps and no ticks', async ({ h }) => {
		await mount(h, { named: false, mode: 'steps', ticks: 'labels' });
		await expect(root(h)).toHaveAccessibleName('Playback controls');
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 1 of 12');
		await expect(root(h).locator('.tl')).toHaveText(Array.from({ length: 12 }, (_, i) => String(i + 1)));
		await expect(root(h).locator('.readout')).toHaveText('1 / 12');
		await mount(h, { ticks: 'labels' });
		await expect(root(h).locator('.tl')).toHaveText(['Base', 'Axle', 'Wheels', 'Chassis', 'Motor', 'Roof']);
		// the labels sit under their ticks: the first starts at the slider's start, the last ends past its end, centred on the thumb positions
		const s = (await slider(h).boundingBox())!;
		const first = (await root(h).locator('.tick').first().boundingBox())!, lastTick = (await root(h).locator('.tick').last().boundingBox())!;
		expect(Math.abs(first.x - (s.x + 7))).toBeLessThan(1.5);
		expect(Math.abs(lastTick.x - (s.x + s.width - 7))).toBeLessThan(1.5);
		await mount(h, { ticks: 'none' });
		await expect(root(h).locator('.ticks')).toHaveCount(0);
		await mount(h, {}, { steps: 150 });
		await expect(root(h).locator('.ticks')).toHaveCount(0); // too many to mark
		await mount(h, { ticks: 'labels', mode: 'time' });
		await expect(root(h).locator('.ticks')).toHaveCount(0); // continuous: no ticks
	});

	test('previous and next step, report onstep and onchange, and wrap with loop', async ({ h }) => {
		await mount(h);
		await btn(h, 'Next step').click();
		await btn(h, 'Next step').click();
		expect(await h.val('value')).toBe(2);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 3 of 6: Wheels');
		expect(await args(h, 'step')).toEqual([[1, 'Axle'], [2, 'Wheels']]);
		expect(await args(h, 'change')).toEqual([[1], [2]]);
		await btn(h, 'Previous step').click();
		expect(await h.val('value')).toBe(1);
		await h.set('value', 5);
		await expect(btn(h, 'Next step')).toHaveAttribute('aria-disabled', 'true');
		await btn(h, 'Next step').click({ force: true });
		expect(await h.val('value')).toBe(5);
		// a value set by the app is not reported
		expect((await args(h, 'change')).length).toBe(3);
		await mount(h, { loop: true });
		await expect(btn(h, 'Previous step')).not.toHaveAttribute('aria-disabled');
		await btn(h, 'Previous step').click();
		expect(await h.val('value')).toBe(5);
		await btn(h, 'Next step').click();
		expect(await h.val('value')).toBe(0);
	});

	test('the slider scrubs; a value out of range or between steps is shown held and rounded', async ({ h }) => {
		await mount(h);
		await setRange(slider(h), 4);
		expect(await h.val('value')).toBe(4);
		expect(await args(h, 'step')).toEqual([[4, 'Motor']]);
		await h.set('value', 9);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 6 of 6: Roof');
		await h.set('value', 1.6);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 3 of 6: Wheels');
		await h.set('value', Number.NaN);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 1 of 6: Base');
		await mount(h, { mode: 'time' });
		await setRange(slider(h), 0.5);
		expect(await h.val('value')).toBe(0.5);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', '0:02 of 0:04');
		expect(await h.events('step')).toEqual([]);
		expect(await args(h, 'change')).toEqual([[0.5]]);
		// the track fill follows, through the CSSOM
		expect(await slider(h).evaluate((el) => el.style.getPropertyValue('--_p'))).toBe('50%');
	});

	test('keys anywhere in the toolbar: Space and K play and pause, arrows step, Home and End jump', async ({ h }) => {
		await mount(h, {}, { clock: false });
		await slider(h).focus();
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowUp');
		expect(await h.val('value')).toBe(2);
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowDown');
		expect(await h.val('value')).toBe(0);
		await h.page.keyboard.press('End');
		expect(await h.val('value')).toBe(5);
		await h.page.keyboard.press('Home');
		expect(await h.val('value')).toBe(0);
		await h.page.keyboard.press('Space');
		expect(await h.val('playing')).toBe(true);
		await expect(btn(h, 'Pause')).toBeVisible();
		await h.page.keyboard.press('k');
		expect(await h.val('playing')).toBe(false);
		await h.page.keyboard.press('Shift+K');
		expect(await h.val('playing')).toBe(true);
		await h.page.keyboard.press('K');
		// on a button, Space presses that button; arrows still step
		await btn(h, 'Next step').focus();
		await h.page.keyboard.press('Space');
		expect(await h.val('value')).toBe(1);
		expect(await h.val('playing')).toBe(false);
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('value')).toBe(2);
		// modified keys, other keys and keys in the speed menu are left alone
		await h.page.keyboard.press('Control+ArrowRight');
		await h.page.keyboard.press('x');
		expect(await h.val('value')).toBe(2);
		await speedMenu(h).focus();
		await h.page.keyboard.press('k');
		expect(await h.val('playing')).toBe(false);
		// a key handled before it reached the toolbar is left alone
		await slider(h).evaluate((el) => el.addEventListener('keydown', (e) => e.preventDefault(), { once: true }));
		await slider(h).focus();
		await h.page.keyboard.press('End');
		expect(await h.val('value')).toBe(2);
	});

	test('continuous mode: skip back and forward by a tenth, or by jump seconds; the keys move the same way', async ({ h }) => {
		await mount(h, { mode: 'time' });
		for (const name of ['Skip back', 'Skip forward']) await expect(btn(h, name)).toBeVisible();
		await expect(slider(h)).toHaveAttribute('aria-valuetext', '0:00 of 0:04');
		await expect(root(h).locator('.readout')).toHaveText(['0:00', '0:04']);
		await btn(h, 'Skip forward').click();
		expect(await h.val('value')).toBeCloseTo(0.1, 5);
		await slider(h).focus();
		await h.page.keyboard.press('End');
		expect(await h.val('value')).toBe(1);
		await expect(btn(h, 'Skip forward')).toHaveAttribute('aria-disabled', 'true');
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('value')).toBeCloseTo(0.9, 5);
		await mount(h, { mode: 'time' }, { jump: 2 });
		await btn(h, 'Skip forward').click();
		expect(await h.val('value')).toBe(0.5);
		await mount(h, { mode: 'time' }, { jump: 0, duration: 0 }); // nonsense values fall back to a tenth of a 1 s span
		await btn(h, 'Skip forward').click();
		expect(await h.val('value')).toBeCloseTo(0.1, 5);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', '0:00 of 0:01');
	});

	test('the owned clock steps through to the last step and stops; Play at the end starts over', async ({ h }) => {
		await mount(h, {}, { interval: 0.04 });
		await btn(h, 'Play').click();
		await expect.poll(() => h.val('playing'), { timeout: 5000 }).toBe(false);
		expect(await h.val('value')).toBe(5);
		const steps = (await args(h, 'step')).map((a) => a[0]);
		expect(steps.at(-1)).toBe(5);
		expect(steps).toEqual([...steps].sort((a, b) => (a as number) - (b as number)));
		await expect(btn(h, 'Play')).toBeVisible();
		await btn(h, 'Play').click();
		await expect.poll(async () => (await args(h, 'step')).some((a, i, all) => i > 0 && a[0] === 0 && all[i - 1][0] === 5)).toBe(true);
		// the second run ends on the last step too (a short run: wait for it rather than race it with Pause)
		await expect.poll(() => h.val('playing'), { timeout: 5000 }).toBe(false);
		expect(await h.val('value')).toBe(5);
		// Pause stops a long-interval run where it is
		await mount(h, {}, { interval: 30 });
		await btn(h, 'Play').click();
		await btn(h, 'Pause').click();
		expect(await h.val('playing')).toBe(false);
		expect(await h.val('value')).toBe(0);
	});

	test('with loop the clock wraps and keeps playing; a nonsense interval and speed fall back to 1', async ({ h }) => {
		await mount(h, { loop: true }, { interval: 0.03, speed: 2 });
		await btn(h, 'Play').click();
		await expect.poll(async () => (await args(h, 'step')).some((a) => a[0] === 0), { timeout: 5000 }).toBe(true);
		expect(await h.val('playing')).toBe(true);
		await btn(h, 'Pause').click();
		await mount(h, {}, { interval: 0, speed: 0, value: 4 });
		await btn(h, 'Play').click();
		await expect.poll(() => h.val('value'), { timeout: 5000 }).toBe(5);
		expect(await h.val('playing')).toBe(false);
	});

	test('continuous clock: runs 0..1 over the duration times the speed, stops at 1 or loops', async ({ h }) => {
		await mount(h, { mode: 'time' }, { duration: 0.4 });
		await btn(h, 'Play').click();
		await expect.poll(() => h.val('playing'), { timeout: 5000 }).toBe(false);
		expect(await h.val('value')).toBe(1);
		const seen = (await args(h, 'change')).map((a) => a[0] as number);
		expect(seen.length).toBeGreaterThan(1);
		expect(seen).toEqual([...seen].sort((a, b) => a - b));
		await mount(h, { mode: 'time', loop: true }, { duration: 0.3 });
		await speedMenu(h).selectOption('2×');
		expect(await h.val('speed')).toBe(2);
		await btn(h, 'Play').click();
		await expect.poll(async () => { const v = (await args(h, 'change')).map((a) => a[0] as number); return v.some((x, i) => i > 0 && x < v[i - 1]); }, { timeout: 5000 }).toBe(true);
		expect(await h.val('playing')).toBe(true);
		await btn(h, 'Pause').click();
	});

	test('clock={false}: playing is the app’s to act on, and the value it writes is shown, not reported', async ({ h }) => {
		await mount(h, { mode: 'time', clock: false });
		await btn(h, 'Play').click();
		expect(await h.val('playing')).toBe(true);
		await h.settle(200);
		expect(await h.val('value')).toBe(0);
		await h.set('value', 0.25);
		await expect(slider(h)).toHaveAttribute('aria-valuetext', '0:01 of 0:04');
		expect(await h.events('change')).toEqual([]);
	});

	test('autoplay starts on mount, but not under prefers-reduced-motion', async ({ h }) => {
		await mount(h, { mode: 'time', loop: true }, { autoplay: true });
		expect(await h.val('playing')).toBe(true);
		await expect.poll(() => h.val('value')).toBeGreaterThan(0);
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			await mount(h, { mode: 'time', loop: true }, { autoplay: true });
			await h.settle(150);
			expect(await h.val('playing')).toBe(false);
			expect(await h.val('value')).toBe(0);
			// the visitor can still press Play
			await btn(h, 'Play').click();
			expect(await h.val('playing')).toBe(true);
		} finally {
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		}
	});

	test('the speed menu: its choices, a bound speed outside them, and none', async ({ h }) => {
		await mount(h);
		await expect(speedMenu(h).locator('option')).toHaveText(['0.25×', '0.5×', '1×', '1.5×', '2×']);
		await speedMenu(h).selectOption('0.5×');
		expect(await h.val('speed')).toBe(0.5);
		await h.set('speed', 3);
		await expect(speedMenu(h).locator('option')).toHaveText(['0.25×', '0.5×', '1×', '1.5×', '2×', '3×']);
		await expect(speedMenu(h)).toHaveValue('3×');
		await mount(h, { speeds: 'none' });
		await expect(root(h).getByRole('combobox')).toHaveCount(0);
	});

	test('one step or none: nothing to play, every control is disabled and the keys do nothing', async ({ h }) => {
		for (const steps of [1, 0, ['Only']]) {
			await mount(h, {}, { steps, autoplay: true });
			expect(await h.val('playing')).toBe(false);
			await expect(slider(h)).toBeDisabled();
			for (const name of ['Previous step', 'Play', 'Next step']) await expect(btn(h, name)).toHaveAttribute('aria-disabled', 'true');
			await btn(h, 'Play').focus();
			await h.page.keyboard.press('k');
			expect(await h.val('playing')).toBe(false);
		}
		await expect(root(h).locator('.readout')).toHaveText('1 / 1Only');
		await mount(h, {}, { steps: 0 });
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Step 0 of 0');
		await expect(root(h).locator('.readout')).toHaveText('0 / 0');
	});

	test('right to left: the slider and the previous/next icons are mirrored, and Left steps forward', async ({ h }) => {
		await mount(h, { rtl: true, ticks: 'labels' });
		expect(await slider(h).evaluate((el) => getComputedStyle(el).direction)).toBe('rtl');
		const flip = (name: string) => btn(h, name).locator('svg').evaluate((el) => getComputedStyle(el).transform);
		expect(await flip('Previous step')).toBe('matrix(-1, 0, 0, 1, 0, 0)');
		expect(await flip('Next step')).toBe('matrix(-1, 0, 0, 1, 0, 0)');
		expect(await flip('Play')).toBe('none');
		// the first tick (step 1) is at the right end, under the thumb's start
		const s = (await slider(h).boundingBox())!, first = (await root(h).locator('.tick').first().boundingBox())!;
		expect(Math.abs(first.x - (s.x + s.width - 7))).toBeLessThan(1.5);
		const label = (await root(h).locator('.tl').first().boundingBox())!;
		expect(Math.abs(label.x + label.width / 2 - first.x)).toBeLessThan(1.5);
		await slider(h).focus();
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('value')).toBe(1);
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('value')).toBe(0);
		await mount(h, { rtl: false });
		expect(await flip('Next step')).toBe('none');
	});

	test('French labels name every control and read the slider', async ({ h }) => {
		await mount(h, { labels: true, named: false });
		const t = FR.PlaybackControls;
		await expect(root(h)).toHaveAccessibleName(t.controls);
		for (const name of [t.previous, t.play, t.next]) await expect(btn(h, name)).toBeVisible();
		await expect(slider(h)).toHaveAttribute('aria-valuetext', 'Étape 1 sur 6 : Base');
		await expect(root(h).getByRole('combobox', { name: t.speed }).locator('option')).toHaveText(['0,25 ×', '0,5 ×', '1 ×', '1,5 ×', '2 ×']);
		await expect(root(h).locator('.readout')).toHaveText('1 sur 6Base');
		await mount(h, { labels: true, mode: 'time' });
		for (const name of [t.back, t.forward]) await expect(btn(h, name)).toBeVisible();
		await expect(slider(h)).toHaveAttribute('aria-valuetext', '0:00 sur 0:04');
		await btn(h, t.play).click();
		await expect(btn(h, t.pause)).toBeVisible();
		await btn(h, t.pause).click();
	});

	test('unmounting while playing stops the clock: no change is reported afterwards', async ({ h }) => {
		await mount(h, { mode: 'time', loop: true }, { duration: 0.5 });
		await btn(h, 'Play').click();
		await expect.poll(async () => (await h.events('change')).length).toBeGreaterThan(2);
		await h.clear();
		const before = await h.page.evaluate(() => (window as any).__h.state().events.length);
		await h.settle(200);
		expect(await h.page.evaluate(() => (window as any).__h.state().events.length)).toBe(before);
	});

	test('a queued frame that fires after the clock stopped does nothing', async ({ h }) => {
		// hold the component's frames, stop the clock, then let the held frame run
		await h.page.evaluate(() => {
			const held: FrameRequestCallback[] = [];
			(window as any).__pcHeld = held;
			(window as any).__pcRaf = window.requestAnimationFrame;
			window.requestAnimationFrame = (cb) => { held.push(cb); return held.length; };
			(window as any).__pcCaf = window.cancelAnimationFrame;
			window.cancelAnimationFrame = () => {};
		});
		try {
			await mount(h, { mode: 'time' }, { clock: true });
			await btn(h, 'Play').click();
			await btn(h, 'Pause').click();
			await h.page.evaluate(() => { for (const cb of (window as any).__pcHeld.splice(0)) cb(performance.now() + 100); });
			expect(await h.events('change')).toEqual([]);
		} finally {
			await h.page.evaluate(() => {
				window.requestAnimationFrame = (window as any).__pcRaf;
				window.cancelAnimationFrame = (window as any).__pcCaf;
				for (const k of ['__pcHeld', '__pcRaf', '__pcCaf']) delete (window as any)[k];
			});
		}
	});

	test('touch screens get 44px controls', async ({ browser }) => {
		const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 700, height: 700 } });
		try {
			const page = await ctx.newPage();
			await page.goto(`http://localhost:${process.env.PW_PORT ?? 5199}/__harness`);
			await page.locator('#stage[data-ready="true"]').waitFor();
			await page.evaluate((c) => (window as any).__h.mount('PlaybackControls', c, {}), BASE);
			expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			const pc = page.getByTestId('pc');
			for (const l of [pc.getByRole('button', { name: 'Play' }), pc.getByRole('button', { name: 'Next step' }), pc.getByRole('combobox'), pc.getByRole('slider')])
				expect((await l.boundingBox())!.height).toBeGreaterThanOrEqual(36); // the slider gives up 8px to its ticks
			expect((await pc.getByRole('button', { name: 'Play' }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
			expect((await pc.getByRole('button', { name: 'Play' }).boundingBox())!.width).toBeGreaterThanOrEqual(44);
		} finally {
			await ctx.close();
		}
	});
});
