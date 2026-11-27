import { test, expect } from './fixtures';
import { wanted } from './helpers';

if (wanted('Tour'))
	test.describe('Tour', () => {
		const mount = (h: any, combo: Record<string, unknown> = {}) => h.mount('Tour', { open: false, ...combo });
		const start = async (h: any, combo: Record<string, unknown> = {}) => {
			await mount(h, combo);
			await h.stage.getByTestId('start').click();
		};
		const dialog = (h: any, name: string) => h.page.getByRole('dialog', { name });
		const cut = (h: any, i = 0) =>
			h.page.locator('.tr-tour .cut').nth(i).evaluate((n: SVGElement) => ({ x: +n.getAttribute('x')!, y: +n.getAttribute('y')!, w: +n.getAttribute('width')!, h: +n.getAttribute('height')! }));
		const box = async (h: any, id: string) => (await h.stage.locator(`#${id}`).boundingBox())!;
		const expectCutOn = async (h: any, id: string) => {
			await expect.poll(async () => {
				const c = await cut(h), b = await box(h, id);
				return [c.x + 6 - b.x, c.y + 6 - b.y, c.w - 12 - b.width, c.h - 12 - b.height].map((n) => Math.abs(n) < 1.5);
			}).toEqual([true, true, true, true]);
		};
		const expectBeside = (h: any, name: string, id: string) =>
			expect.poll(async () => {
				const p = (await dialog(h, name).boundingBox())!, t = await box(h, id);
				return p.x + p.width <= t.x + 1 || p.x >= t.x + t.width - 1;
			}).toBe(true);
		const press = (h: any, k: string) => h.page.keyboard.press(k);

		test('is closed until opened and renders a fixed overlay, not a native dialog', async ({ h }) => {
			await mount(h);
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			await h.stage.getByTestId('start').click();
			const root = h.page.locator('.tr-tour');
			await expect(root).toHaveCount(1);
			expect(await root.evaluate((n: HTMLElement) => getComputedStyle(n).position)).toBe('fixed');
			expect(await h.page.locator('dialog[open]').count()).toBe(0);
			const d = dialog(h, 'First');
			await expect(d).toBeVisible();
			await expect(d).not.toHaveAttribute('aria-modal', 'true');
			await expect(h.page.getByText('This is the first control.')).toBeVisible();
			expect(await h.val('open')).toBe(true);
		});

		test('Next / Back / Done walk the steps and finish', async ({ h }) => {
			await start(h, { content: true });
			await expect(dialog(h, 'First').getByText('1 of 4')).toBeVisible();
			await expect(dialog(h, 'First').getByRole('button', { name: 'Back' })).toBeDisabled();
			await dialog(h, 'First').getByRole('button', { name: 'Next' }).click();
			await expect(dialog(h, 'Second').getByText('2 of 4')).toBeVisible();
			await expect(dialog(h, 'Second').getByTestId('rich')).toBeVisible();
			expect(await h.val('step')).toBe(1);
			await dialog(h, 'Second').getByRole('button', { name: 'Back' }).click();
			await expect(dialog(h, 'First')).toBeVisible();
			for (const n of ['Second', 'Third', 'Fourth']) {
				await dialog(h, n === 'Second' ? 'First' : n === 'Third' ? 'Second' : 'Third').getByRole('button', { name: 'Next' }).click();
				await expect(dialog(h, n)).toBeVisible();
			}
			await expect(dialog(h, 'Fourth').getByRole('button', { name: 'Skip' })).toHaveCount(0);
			await dialog(h, 'Fourth').getByRole('button', { name: 'Done' }).click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('finish')).length).toBe(1);
			expect((await h.events('skip')).length).toBe(0);
			expect(await h.val('step')).toBe(0);
			expect(await h.val('open')).toBe(false);
		});

		test('arrow keys go forward and back, except while typing', async ({ h }) => {
			await start(h, { content: true });
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toBeVisible();
			await dialog(h, 'Second').getByTestId('rich-input').focus();
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Second')).toBeVisible();
			await dialog(h, 'Second').focus();
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'First')).toBeVisible();
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'First')).toBeVisible();
		});

		test('a key handled by something else is left alone', async ({ h }) => {
			await start(h);
			await h.page.evaluate(() => addEventListener('keydown', (e) => e.preventDefault(), { capture: true, once: true }));
			await press(h, 'Escape');
			await expect(dialog(h, 'First')).toBeVisible();
			await press(h, 'Escape');
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
		});

		test('Escape and Skip end the tour and return focus', async ({ h }) => {
			await mount(h);
			const startBtn = h.stage.getByTestId('start');
			await startBtn.focus();
			await press(h, 'Enter');
			await expect(dialog(h, 'First')).toBeFocused();
			await press(h, 'Escape');
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			await expect(startBtn).toBeFocused();
			expect((await h.events('skip')).length).toBe(1);

			await startBtn.click();
			await dialog(h, 'First').getByRole('button', { name: 'Skip' }).click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			await expect(startBtn).toBeFocused();
			expect((await h.events('skip')).length).toBe(2);
			expect((await h.events('finish')).length).toBe(0);
		});

		test('focus is trapped inside the popover', async ({ h }) => {
			await start(h);
			const d = dialog(h, 'First');
			await expect(d).toBeFocused();
			const inside = () => h.page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
			for (let i = 0; i < 6; i++) { await press(h, 'Tab'); expect(await inside()).toBe(true); }
			// from the first control, Shift+Tab wraps to the last one
			await d.focus();
			await press(h, 'Shift+Tab');
			await expect(d.getByRole('button', { name: 'Next' })).toBeFocused();
			await press(h, 'Tab');
			await expect(d.getByRole('button', { name: 'Skip' })).toBeFocused();
			// focus that lands on the page is pulled back
			await h.page.evaluate(() => document.getElementById('t-b')!.focus());
			await expect(d).toBeFocused();
			// focus on nothing: Tab enters the popover
			await h.page.evaluate(() => (document.activeElement as HTMLElement).blur());
			await d.evaluate((n: HTMLElement) => n.blur());
			await press(h, 'Tab');
			expect(await inside()).toBe(true);
		});

		test('targets point at the step text only while spotlit, keeping existing references', async ({ h }) => {
			await start(h);
			const a = h.stage.locator('#t-a');
			const id = await dialog(h, 'First').locator('.text').getAttribute('id');
			await expect(a).toHaveAttribute('aria-describedby', id!);
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toBeVisible();
			await expect(a).not.toHaveAttribute('aria-describedby', /.*/);
			await expect(h.stage.locator('#t-b')).toHaveAttribute('aria-describedby', /.+/);
			// a step without text leaves its target alone; a pre-existing reference is kept
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Third')).toBeVisible();
			await expect(h.stage.locator('#t-els')).not.toHaveAttribute('aria-describedby', /.*/);
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Fourth')).toBeVisible();
			const tid = await dialog(h, 'Fourth').locator('.text').getAttribute('id');
			await expect(h.stage.locator('#t-c')).toHaveAttribute('aria-describedby', `t-note ${tid}`);
			await press(h, 'Escape');
			await expect(h.stage.locator('#t-c')).toHaveAttribute('aria-describedby', 't-note');
			await expect(h.stage.locator('#t-b')).not.toHaveAttribute('aria-describedby', /.*/);
		});

		test('describes a target by extra content when there is no text', async ({ h }) => {
			await start(h, { content: true, step: 2 });
			await expect(dialog(h, 'Third')).toBeVisible();
			const id = await dialog(h, 'Third').locator('.extra').getAttribute('id');
			await expect(h.stage.locator('#t-els')).toHaveAttribute('aria-describedby', id!);
		});

		test('the spotlight matches the target rectangle and follows the step', async ({ h }) => {
			await start(h);
			await expectCutOn(h, 't-a');
			expect(await h.page.locator('.tr-tour .cut').count()).toBe(1);
			await press(h, 'ArrowRight');
			await expectCutOn(h, 't-b');
			await press(h, 'ArrowRight');
			await expectCutOn(h, 't-els');
			// the popover sits beside the target without covering it
			await expectBeside(h, 'Third', 't-els');
		});

		test('popover is placed on the requested side, flips, and stays in the viewport', async ({ h }) => {
			await start(h);
			let p = (await dialog(h, 'First').boundingBox())!, t = await box(h, 't-a');
			await expect(dialog(h, 'First')).toHaveAttribute('data-side', 'right');
			expect(p.x).toBeGreaterThanOrEqual(t.x + t.width);
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second')).toHaveAttribute('data-side', 'left');
			p = (await dialog(h, 'Second').boundingBox())!; t = await box(h, 't-b');
			expect(p.x + p.width).toBeLessThanOrEqual(t.x);
			// Third prefers the left, which has no room beside it: it flips to the right
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Third')).toHaveAttribute('data-side', 'right');
			// Fourth wants the bottom: with a short viewport it flips to the top
			await press(h, 'ArrowRight');
			const f = await box(h, 't-c');
			await h.page.setViewportSize({ width: 1280, height: Math.round(f.y + f.height + 40) });
			await expect(dialog(h, 'Fourth')).toHaveAttribute('data-side', 'top');
			// a narrow viewport keeps it on screen
			await h.page.setViewportSize({ width: 300, height: 700 });
			await expect.poll(async () => { const b = (await dialog(h, 'Fourth').boundingBox())!; return b.x >= 0 && b.x + b.width <= 300; }).toBe(true);
			await press(h, 'ArrowLeft');
			await press(h, 'ArrowLeft');
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'First')).toHaveAttribute('data-side', 'right');
		});

		test('repositions after resize, scroll and target layout changes', async ({ h }) => {
			await start(h, { far: true });
			await expectCutOn(h, 't-a');
			// the page is scrolled: the spotlight follows the target
			await h.page.evaluate(() => window.scrollBy(0, 30));
			await expectCutOn(h, 't-a');
			// the target changes size
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.width = '180px'; n.style.height = '60px'; });
			await expectCutOn(h, 't-a');
			// the window is resized and the target moves with it
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.left = '50%'; });
			await h.page.setViewportSize({ width: 900, height: 600 });
			await expectCutOn(h, 't-a');
			// the popover follows too
			await expectBeside(h, 'First', 't-a');
		});

		test('an off-screen target is scrolled into view', async ({ h }) => {
			await start(h, { far: true });
			for (let i = 0; i < 3; i++) await press(h, 'ArrowRight');
			await expect(dialog(h, 'Fourth')).toBeVisible();
			await expect.poll(async () => { const b = await box(h, 't-c'); return b.y >= 0 && b.y + b.height <= 720; }).toBe(true);
			await expectCutOn(h, 't-c');
			expect(await h.page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
		});

		test('steps with a missing target or an invalid selector are skipped', async ({ h }) => {
			await start(h, { missing: true });
			await expect(dialog(h, 'First').getByText('1 of 4')).toBeVisible();
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Second').getByText('2 of 4')).toBeVisible();
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'First')).toBeVisible();
			await h.page.keyboard.press('Escape');
			// a start step that is missing moves on to the next one that exists
			await h.set('step', 1);
			await h.stage.getByTestId('start').click();
			await expect(dialog(h, 'Second')).toBeVisible();
			expect(await h.val('step')).toBe(3);
		});

		test('a target removed during the tour is skipped in the direction of travel', async ({ h }) => {
			await start(h, { step: 1 });
			await expect(dialog(h, 'Second')).toBeVisible();
			// going back onto a step whose target has gone moves on the other way
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => n.remove());
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Second')).toBeVisible();
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'Third')).toBeVisible();
			// an element target that left the document is missing too: Back goes past it
			await h.stage.locator('#t-els').evaluate((n: HTMLElement) => n.remove());
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Second')).toBeVisible();
			// with every later target gone, Next finishes, even when pressed before the tour has re-measured the page
			await h.stage.locator('#t-c').evaluate((n: HTMLElement) => n.remove());
			await press(h, 'ArrowRight');
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('finish')).length).toBe(1);
		});

		test('Next and Back act on the page as it is when pressed, not as last measured', async ({ h }) => {
			await start(h, { step: 1 });
			await expect(dialog(h, 'Second')).toBeVisible();
			// remove the next target and press in the same task, before any frame or resize could re-measure
			await h.page.evaluate(() => {
				document.querySelector('#t-els')?.remove();
				document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
			});
			await expect(dialog(h, 'Fourth')).toBeVisible();
			await h.page.evaluate(() => {
				document.querySelector('#t-b')?.remove();
				document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
			});
			await expect(dialog(h, 'First')).toBeVisible();
		});

		test('closes straight away when no target can be found', async ({ h }) => {
			await mount(h);
			await h.stage.evaluate((s) => s.querySelectorAll('#t-a, #t-b, #t-els, #t-c').forEach((n) => n.remove()));
			await h.stage.getByTestId('start').click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('finish')).length).toBe(1);
		});

		test('overview shows one numbered callout per step with a connector and spotlight each', async ({ h }) => {
			await start(h, { mode: 'overview', content: true });
			const card = dialog(h, 'Tour');
			await expect(card).toBeFocused();
			await expect(card.locator('.callout')).toHaveCount(4);
			await expect(card.locator('.callout .badge')).toHaveText(['1', '2', '3', '4']);
			await expect(card.getByRole('heading', { name: 'Second' })).toBeVisible();
			await expect(card.getByTestId('rich')).toHaveCount(2);
			await expect(h.page.locator('.tr-tour .mark')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(4);
			// each connector ends on its target's spotlight
			for (const [i, id] of ['t-a', 't-b', 't-els', 't-c'].entries()) {
				const t = await box(h, id);
				await expect.poll(async () => {
					const l = await h.page.locator('.tr-tour .link').nth(i).evaluate((n: SVGElement) => ({ x: +n.getAttribute('x2')!, y: +n.getAttribute('y2')! }));
					return l.x >= t.x - 1 && l.x <= t.x + t.width + 1 && l.y >= t.y - 1 && l.y <= t.y + t.height + 1;
				}).toBe(true);
			}
			// all four targets point at their callout text
			await expect(h.stage.locator('#t-a')).toHaveAttribute('aria-describedby', /.+/);
			await expect(h.stage.locator('#t-els')).toHaveAttribute('aria-describedby', /.+/);
			await press(h, 'ArrowRight'); // steps-only key
			await expect(card).toBeVisible();
			await card.getByRole('button', { name: 'Done' }).click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('finish')).length).toBe(1);
			await expect(h.stage.locator('#t-a')).not.toHaveAttribute('aria-describedby', /.*/);
		});

		test('overview skips missing targets and Escape skips', async ({ h }) => {
			await start(h, { mode: 'overview', missing: true });
			await expect(dialog(h, 'Tour').locator('.callout')).toHaveCount(4);
			await expect(dialog(h, 'Tour').getByRole('heading', { name: 'Gone' })).toHaveCount(0);
			await press(h, 'Escape');
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('skip')).length).toBe(1);
		});

		test('overview connectors follow a resize', async ({ h }) => {
			await start(h, { mode: 'overview' });
			await h.stage.locator('#t-a').evaluate((n: HTMLElement) => { n.style.left = '50%'; });
			await h.page.setViewportSize({ width: 1000, height: 700 });
			const t = await box(h, 't-a');
			await expect.poll(async () => {
				const l = await h.page.locator('.tr-tour .link').first().evaluate((n: SVGElement) => +n.getAttribute('x2')!);
				return l >= t.x - 1 && l <= t.x + t.width + 1;
			}).toBe(true);
		});

		test('reduced motion removes transitions and the connector animation', async ({ h }) => {
			await start(h, { mode: 'overview' });
			const link = h.page.locator('.tr-tour .link').first();
			await expect(link).toHaveCount(1);
			expect(await link.evaluate((n: Element) => getComputedStyle(n).animationName)).toMatch(/draw$/);
			expect(await h.page.locator('.tr-tour .ring').first().evaluate((n: Element) => getComputedStyle(n).transitionDuration)).not.toBe('0s');
			await h.page.emulateMedia({ reducedMotion: 'reduce' });
			expect(await link.evaluate((n: Element) => getComputedStyle(n).animationName)).toBe('none');
			expect(await h.page.locator('.tr-tour .ring').first().evaluate((n: Element) => getComputedStyle(n).transitionDuration)).toMatch(/^(1e-05s|0s)(, (1e-05s|0s))*$/);
			await press(h, 'Escape');
			await start(h);
			await expect(dialog(h, 'First')).toBeVisible();
			expect(await dialog(h, 'First').evaluate((n: Element) => getComputedStyle(n).transitionDuration)).toMatch(/^(1e-05s|0s)(, (1e-05s|0s))*$/);
			await h.page.emulateMedia({ reducedMotion: 'no-preference' });
		});

		test('themes: popover and backdrop use tokens in light and dark', async ({ h }) => {
			await start(h);
			for (const t of ['light', 'dark'] as const) {
				await h.theme(t);
				const bg = await dialog(h, 'First').evaluate((n: Element) => getComputedStyle(n).backgroundColor);
				expect(bg).not.toBe('rgba(0, 0, 0, 0)');
				expect(await h.page.locator('.tr-tour .scrim').evaluate((n: Element) => getComputedStyle(n).fill)).not.toBe('none');
			}
			expect(await h.audit()).toEqual([]);
		});

		test('overview lists steps without a target, with no badge, mark, cut or line', async ({ h }) => {
			await start(h, { mode: 'overview', plain: true });
			const card = dialog(h, 'Tour');
			await expect(card.locator('.callout')).toHaveCount(6);
			await expect(card.locator('.callout').first()).toContainText('Welcome');
			await expect(card.locator('.callout').first().locator('.badge')).toHaveCount(0);
			await expect(card.locator('.callout .badge')).toHaveText(['1', '2', '3', '4']);
			await expect(h.page.locator('.tr-tour .mark')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(4);
			await expect(h.page.locator('.tr-tour .link')).toHaveCount(4);
			// the closing tip has only content: its text is not attached to any target
			await expect(card.locator('.callout').last().getByTestId('rich')).toBeVisible();
			expect(await h.audit()).toEqual([]);
		});

		test('overview lists plain steps next to missing-target skips', async ({ h }) => {
			await start(h, { mode: 'overview', plain: true, missing: true });
			await expect(dialog(h, 'Tour').locator('.callout')).toHaveCount(6);
			await expect(dialog(h, 'Tour').getByRole('heading', { name: 'Gone' })).toHaveCount(0);
		});

		test('steps mode shows a plain step as a centred card without a spotlight, counted and navigable', async ({ h }) => {
			await start(h, { plain: true });
			const d = dialog(h, 'Welcome');
			await expect(d).toBeVisible();
			await expect(d).toBeFocused();
			await expect(d.getByText('1 of 6')).toBeVisible();
			await expect(d).toHaveAttribute('data-side', 'centre');
			await expect(d).toHaveAttribute('aria-describedby', /.+/);
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(0);
			await expect(h.page.locator('.tr-tour .ring')).toHaveCount(0);
			const [b, vp] = [(await d.boundingBox())!, h.page.viewportSize()!];
			expect(Math.abs(b.x + b.width / 2 - vp.width / 2)).toBeLessThan(2);
			expect(Math.abs(b.y + b.height / 2 - vp.height / 2)).toBeLessThan(2);
			await expect(d.getByRole('button', { name: 'Back' })).toBeDisabled();
			await press(h, 'ArrowRight');
			await expect(dialog(h, 'First').getByText('2 of 6')).toBeVisible();
			await expect(h.page.locator('.tr-tour .cut')).toHaveCount(1);
			await press(h, 'ArrowLeft');
			await expect(dialog(h, 'Welcome')).toBeVisible();
			// walk to the closing plain step: it has content only and is described by it
			await h.set('step', 5);
			const tip = dialog(h, 'Tip');
			await expect(tip.getByText('6 of 6')).toBeVisible();
			await expect(tip).toHaveAttribute('aria-describedby', /.+/);
			await expect(tip.getByRole('button', { name: 'Skip' })).toHaveCount(0);
			await tip.getByRole('button', { name: 'Done' }).click();
			expect((await h.events('finish')).length).toBe(1);
		});

		test('a step index past the end moves to a step that exists', async ({ h }) => {
			await start(h, { plain: true });
			await h.set('step', 99);
			await expect(dialog(h, 'Tip')).toBeVisible();
		});

		test('overview header, children and footer: composed card, footer receives finish and skip', async ({ h }) => {
			await start(h, { mode: 'overview', intro: true });
			const card = dialog(h, 'Tour');
			await expect(card).toBeFocused();
			const head = card.getByTestId('intro-title'), lead = card.getByTestId('intro-lead'), first = card.locator('.callout').first();
			const y = async (l: any) => (await l.boundingBox())!.y;
			expect(await y(head)).toBeLessThan(await y(lead));
			expect(await y(lead)).toBeLessThan(await y(first));
			await expect(card.getByTestId('disclaimer')).toBeVisible();
			// the footer replaces the default Done row
			await expect(card.getByRole('button', { name: 'Done' })).toHaveCount(0);
			await expect(card.getByTestId('f-go')).toBeVisible();
			await card.getByTestId('f-skip').click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('skip')).length).toBe(1);
			await h.stage.getByTestId('start').click();
			await dialog(h, 'Tour').getByTestId('f-go').click();
			await expect(h.page.locator('.tr-tour')).toHaveCount(0);
			expect((await h.events('finish')).length).toBe(1);
		});

		test('overview keeps focus trapped with a custom footer, and with nothing focusable at all', async ({ h }) => {
			await start(h, { mode: 'overview', intro: true });
			const card = dialog(h, 'Tour');
			await press(h, 'Tab');
			await expect(card.getByTestId('f-skip')).toBeFocused();
			await press(h, 'Tab');
			await expect(card.getByTestId('f-go')).toBeFocused();
			await press(h, 'Tab');
			await expect(card.getByTestId('f-skip')).toBeFocused();
			await press(h, 'Shift+Tab');
			await expect(card.getByTestId('f-go')).toBeFocused();
			await press(h, 'Escape');
			await expect(h.stage.getByTestId('start')).toBeFocused();
			await start(h, { mode: 'overview', bare: true });
			await expect(dialog(h, 'Tour')).toBeFocused();
			await press(h, 'Tab');
			await expect(dialog(h, 'Tour')).toBeFocused();
			await press(h, 'Shift+Tab');
			await expect(dialog(h, 'Tour')).toBeFocused();
			await expect(dialog(h, 'Tour').getByTestId('intro-title')).toBeVisible();
			await expect(dialog(h, 'Tour').locator('.intro')).toHaveCount(0);
			await press(h, 'Escape');
		});

		test('card placement: bottom by default, centre on request', async ({ h }) => {
			await start(h, { mode: 'overview' });
			const vp = h.page.viewportSize()!;
			let b = (await dialog(h, 'Tour').boundingBox())!;
			expect(b.y + b.height).toBeGreaterThan(vp.height - 60);
			await press(h, 'Escape');
			await start(h, { mode: 'overview', placement: 'centre' });
			await expect(dialog(h, 'Tour')).toHaveAttribute('data-placement', 'centre');
			b = (await dialog(h, 'Tour').boundingBox())!;
			expect(Math.abs(b.y + b.height / 2 - vp.height / 2)).toBeLessThan(2);
			expect(Math.abs(b.x + b.width / 2 - vp.width / 2)).toBeLessThan(2);
		});
	});
