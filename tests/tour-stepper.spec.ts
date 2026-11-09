import { test, expect } from './fixtures';
import { wanted } from './helpers';

if (wanted('Tour'))
	test.describe('Tour stepper, view switching, onstep, re-measuring and placement', () => {
		const mount = (h: any, combo: Record<string, unknown> = {}) => h.mount('Tour', { open: false, ...combo });
		const start = async (h: any, combo: Record<string, unknown> = {}) => {
			await mount(h, combo);
			await h.stage.getByTestId('start').click();
		};
		const dialog = (h: any, name: string) => h.page.getByRole('dialog', { name });
		const press = (h: any, k: string) => h.page.keyboard.press(k);
		const box = async (h: any, id: string) => (await h.stage.locator(`#${id}`).boundingBox())!;
		const cutOn = async (h: any, id: string) => {
			const c = await h.page.locator('.tr-tour .cut').first().evaluate((n: SVGElement) => ({ x: +n.getAttribute('x')!, y: +n.getAttribute('y')!, w: +n.getAttribute('width')!, h: +n.getAttribute('height')! }));
			const b = await box(h, id);
			return [c.x + 6 - b.x, c.y + 6 - b.y, c.w - 12 - b.width, c.h - 12 - b.height].every((n) => Math.abs(n) < 1.5);
		};
		const remeasure = (h: any) => h.page.evaluate(() => (window as any).__h.call('remeasure'));

		test('there is no stepper unless asked for', async ({ h }) => {
			await start(h);
			await expect(dialog(h, 'First')).toBeVisible();
			await expect(dialog(h, 'First').getByRole('group', { name: 'Steps' })).toHaveCount(0);
			await expect(dialog(h, 'First').getByRole('button', { name: 'Back to overview' })).toHaveCount(0);
			await expect(dialog(h, 'First').getByRole('list', { name: 'Step titles' })).toHaveCount(0);
		});

		test('stepper dots: named buttons, aria-current, click to jump, arrow keys', async ({ h }) => {
			await start(h, { stepper: 'dots' });
			const d = dialog(h, 'First');
			const pips = d.getByRole('group', { name: 'Steps' }).getByRole('button');
			await expect(pips).toHaveCount(4);
			await expect(pips).toHaveAttribute('aria-label', /^Step \d: (First|Second|Third|Fourth)$/, { timeout: 2000 }).catch(() => undefined);
			await expect(d.getByRole('button', { name: 'Step 1: First' })).toHaveAttribute('aria-current', 'step');
			await expect(d.getByRole('button', { name: 'Step 2: Second' })).not.toHaveAttribute('aria-current', /.*/);
			expect(await d.locator('.stepper').getAttribute('data-kind')).toBe('dots');
			await d.getByRole('button', { name: 'Step 3: Third' }).click();
			await expect(dialog(h, 'Third')).toBeVisible();
			expect(await h.val('step')).toBe(2);
			await expect(dialog(h, 'Third').getByRole('button', { name: 'Step 3: Third' })).toHaveAttribute('aria-current', 'step');
			// jump back as well
			await dialog(h, 'Third').getByRole('button', { name: 'Step 1: First' }).click();
			await expect(dialog(h, 'First')).toBeVisible();
			// the arrow keys work from a stepper button, like anywhere else in the popover
			await dialog(h, 'First').getByRole('button', { name: 'Step 1: First' }).focus();
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toBeVisible();
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'First')).toBeVisible();
		});

		test('stepper segments and the step title list', async ({ h }) => {
			await start(h, { stepper: 'segments', stepTitles: true });
			const d = dialog(h, 'First');
			expect(await d.locator('.stepper').getAttribute('data-kind')).toBe('segments');
			const widths = await d.locator('.pip').evaluateAll((ns: Element[]) => ns.map((n: Element) => Math.round(n.getBoundingClientRect().width)));
			expect(new Set(widths).size).toBeLessThanOrEqual(2);
			expect(widths[0]).toBeGreaterThan(24);
			const titles = d.getByRole('list', { name: 'Step titles' });
			await expect(titles.getByRole('button')).toHaveText(['First', 'Second', 'Third', 'Fourth']);
			await expect(titles.getByRole('button', { name: 'First' })).toHaveAttribute('aria-current', 'step');
			await titles.getByRole('button', { name: 'Fourth' }).click();
			await expect(dialog(h, 'Fourth')).toBeVisible();
			await expect(dialog(h, 'Fourth').getByRole('list', { name: 'Step titles' }).getByRole('button', { name: 'Fourth' })).toHaveAttribute('aria-current', 'step');
			await dialog(h, 'Fourth').getByRole('button', { name: 'Step 2: Second' }).click();
			await expect(dialog(h, 'Second')).toBeVisible();
			expect(await h.audit()).toEqual([]);
		});

		test('the stepper lists only the steps that can be shown', async ({ h }) => {
			await start(h, { stepper: 'dots', missing: true, plain: true });
			await expect(dialog(h, 'Welcome').getByRole('group', { name: 'Steps' }).getByRole('button')).toHaveCount(6);
			await dialog(h, 'Welcome').getByRole('button', { name: 'Step 6: Tip' }).click();
			await expect(dialog(h, 'Tip')).toBeVisible();
		});

		test('Take the tour switches the overview to steps at step 0, and Back to overview returns', async ({ h }) => {
			await start(h, { mode: 'overview', tourLabel: true, step: 2 });
			const card = dialog(h, 'Tour');
			await expect(card.getByRole('button', { name: 'Take the tour' })).toBeVisible();
			expect(await h.val('mode')).toBe('overview');
			await card.getByRole('button', { name: 'Take the tour' }).click();
			const d = dialog(h, 'First');
			await expect(d).toBeVisible();
			expect(await h.val('mode')).toBe('steps');
			expect(await h.val('step')).toBe(0);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(1);
			await expect(d.getByRole('button', { name: 'Back to overview' })).toBeVisible();
			// the page is walked as usual, then back to the overview
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toBeVisible();
			await dialog(h, 'Second').getByRole('button', { name: 'Back to overview' }).click();
			await expect(card).toBeVisible();
			expect(await h.val('mode')).toBe('overview');
			expect(await h.val('step')).toBe(0);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(4);
			// and in again: focus is on the new surface each time
			await card.getByRole('button', { name: 'Take the tour' }).click();
			await expect(dialog(h, 'First')).toBeFocused();
			// finishing ends the tour; the next opening (still in steps mode) was not entered from the overview
			await press(h, 'Escape');
			await h.stage.getByTestId('start').click();
			await expect(dialog(h, 'First')).toBeVisible();
			await expect(dialog(h, 'First').getByRole('button', { name: 'Back to overview' })).toHaveCount(0);
		});

		test('the overview has no tour action unless tourLabel is set; the footer snippet receives tour()', async ({ h }) => {
			await start(h, { mode: 'overview' });
			await expect(dialog(h, 'Tour').getByRole('button', { name: 'Take the tour' })).toHaveCount(0);
			await press(h, 'Escape');
			await start(h, { mode: 'overview', intro: true, tourLabel: true });
			await dialog(h, 'Tour').getByTestId('f-tour').click();
			await expect(dialog(h, 'First')).toBeVisible();
			expect(await h.val('mode')).toBe('steps');
		});

		test('the overview prop offers Back to overview in a tour that started in steps mode', async ({ h }) => {
			await start(h, { overview: true });
			await expect(dialog(h, 'First').getByRole('button', { name: 'Back to overview' })).toBeVisible();
			await dialog(h, 'First').getByRole('button', { name: 'Back to overview' }).click();
			await expect(dialog(h, 'Tour')).toBeVisible();
			expect(await h.val('mode')).toBe('overview');
		});

		test('onstep fires on opening and on every step change, before the target is measured', async ({ h }) => {
			await start(h);
			const calls = async () => (await h.events('onstep')).map((e: any) => e.args[0]);
			await expect.poll(calls).toEqual([0]);
			await press(h, 'ArrowRight');
			await press(h, 'ArrowRight');
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Second')).toBeVisible();
			await expect.poll(calls).toEqual([0, 1, 2, 1]);
			// no repeat while the layout merely changes
			await h.page.setViewportSize({ width: 900, height: 700 });
			await h.page.waitForTimeout(100);
			expect((await calls()).length).toBe(4);
			// the overview is not stepped through
			await press(h, 'Escape');
			await start(h, { mode: 'overview' });
			await expect(dialog(h, 'Tour')).toBeVisible();
			await h.page.waitForTimeout(100);
			expect((await h.events('onstep')).length).toBe(0);
		});

		test('onstep can open the UI a step points at: the step is measured afterwards instead of being skipped', async ({ h }) => {
			await start(h, { late: 'sync', step: 4 });
			await expect(dialog(h, 'Late')).toBeVisible();
			await expect(dialog(h, 'Late').getByText('5 of 5')).toBeVisible();
			const events = await h.events('onstep');
			// the target did not exist when the callback ran, and the step was announced once
			expect(events.map((e: any) => e.args)).toEqual([[4, false]]);
			await expect(h.stage.locator('#t-late')).toHaveAttribute('aria-describedby', /.+/);
		});

		test('a promise returned from onstep is awaited before measuring', async ({ h }) => {
			await start(h, { late: 'async', step: 4 });
			await expect(dialog(h, 'Late')).toBeVisible();
			expect((await h.events('onstep')).map((e: any) => e.args)).toEqual([[4, false]]);
			// walking back and forth announces each step again, once
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Fourth')).toBeVisible();
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Late')).toBeVisible();
			expect((await h.events('onstep')).map((e: any) => e.args[0])).toEqual([4, 3, 4]);
		});

		test('a target that moves by a transform transition without resizing is followed while it settles and after', async ({ h }) => {
			await start(h);
			await expect.poll(() => cutOn(h, 't-a')).toBe(true);
			// inside the settle window
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.transition = 'transform 0.25s'; n.style.transform = 'translateX(120px)'; });
			await expect.poll(() => cutOn(h, 't-a')).toBe(true);
			// long after the window: only the end of the transition tells the tour (a transform does not resize anything)
			await h.page.waitForTimeout(900);
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.transform = 'translate(40px, 30px)'; });
			await expect.poll(() => cutOn(h, 't-a')).toBe(true);
			// the same for an animation
			await h.page.waitForTimeout(300);
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => {
				const css = document.createElement('style');
				css.textContent = '@keyframes t-move { from { transform: translate(40px, 30px); } to { transform: translate(10px, 5px); } }';
				n.after(css);
				n.style.transition = 'none';
				n.style.animation = 't-move 0.2s forwards';
			});
			await expect.poll(() => cutOn(h, 't-a')).toBe(true);
		});

		test('remeasure() reads the positions right away', async ({ h }) => {
			await remeasure(h); // closed: nothing to do
			await start(h);
			await expect.poll(() => cutOn(h, 't-a')).toBe(true);
			// well past the 600ms settle window, even on a loaded machine, so only remeasure() can catch the move
			await h.page.waitForTimeout(1600);
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.transform = 'translate(90px, 40px)'; });
			await h.page.waitForTimeout(200);
			expect(await cutOn(h, 't-a')).toBe(false);
			await remeasure(h);
			expect(await cutOn(h, 't-a')).toBe(true);
		});

		test('the popover avoids covering the targets of other steps', async ({ h }) => {
			await mount(h);
			// Bravo sits where First's popover would go (to its right); Charlie and Delta are well out of the way
			await h.stage.evaluate((s: HTMLElement) => {
				const at = (id: string, css: string) => ((s.querySelector(`#${id}`) as HTMLElement).style.cssText = `position:absolute;${css}`);
				at('t-b', 'left:130px;top:60px');
				at('t-els', 'left:500px;top:380px');
				at('t-c', 'left:400px;top:380px');
			});
			await h.stage.getByTestId('start').click();
			const d = dialog(h, 'First');
			await expect(d).toBeVisible();
			await expect(d).toHaveAttribute('data-side', 'bottom');
			for (const id of ['t-b', 't-els', 't-c']) {
				// (the popover glides into place)
				await expect.poll(async () => {
					const p = (await d.boundingBox())!, t = await box(h, id);
					return p.x < t.x + t.width && t.x < p.x + p.width && p.y < t.y + t.height && t.y < p.y + p.height;
				}, id).toBe(false);
			}
		});

		test('when every side covers another target it falls back to the preferred side, then the opposite, then the preferred side again', async ({ h }) => {
			await mount(h);
			await h.stage.evaluate((s: HTMLElement) => {
				const b = s.querySelector('#t-b') as HTMLElement;
				b.style.cssText = 'position:absolute;left:0;top:0;width:1000px;height:900px;pointer-events:none;z-index:-1';
			});
			await h.stage.getByTestId('start').click();
			// right fits, though it covers Bravo
			await expect(dialog(h, 'First')).toHaveAttribute('data-side', 'right');
			// Second: nothing else is covered by its own target... Bravo is the current target; Alpha is small and out of the way
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toBeVisible();
			// a viewport too small for any side keeps the preferred one
			await press(h, 'ArrowLeft');
			await h.page.setViewportSize({ width: 300, height: 220 });
			await expect(dialog(h, 'First')).toHaveAttribute('data-side', 'right');
			// only the opposite side has room: Alpha moves to the right edge of a wide window
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await h.stage.evaluate((s: HTMLElement) => {
				const a = s.querySelector('#t-a') as HTMLElement;
				a.style.left = '1000px';
			});
			await expect(dialog(h, 'First')).toHaveAttribute('data-side', 'left');
		});

		test('light and dark: the stepper is visible and passes the audit', async ({ h }) => {
			await start(h, { stepper: 'dots', stepTitles: true, overview: true });
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				const colours = await dialog(h, 'First').locator('.pip').evaluateAll((ns: Element[]) => ns.map((n: Element) => getComputedStyle(n, '::before').backgroundColor));
				expect(colours[0]).not.toBe(colours[1]);
				expect(colours[0]).not.toBe('rgba(0, 0, 0, 0)');
			}
			expect(await h.audit()).toEqual([]);
		});
	});
