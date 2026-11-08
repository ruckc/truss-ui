import { test, expect } from './fixtures';
import { sample, title, wanted } from './helpers';

/** Room on every side of the trigger; the mouse is parked in a corner so an earlier test's hover cannot leak in. */
const roomy = async (h: any) => {
	await h.page.mouse.move(2, 2);
	await h.page.evaluate(() => { document.getElementById('stage')!.style.padding = '220px 320px'; });
};

// ───────────────────────────── HoverCard
if (wanted('HoverCard'))
	test.describe('HoverCard', () => {
		for (const [i, c] of sample('HoverCard').entries()) {
			test(title(i, c), async ({ h }) => {
				await roomy(h);
				await h.mount('HoverCard', c);
				const trigger = h.stage.getByTestId('hc-trigger');
				const card = h.page.getByRole('dialog', { name: 'Record preview' });
				await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
				await expect(trigger).toHaveAttribute('aria-expanded', 'false');
				await expect(card).toHaveCount(0);

				// hover intent: not instant, then opens; focus stays where it was
				await trigger.hover();
				if (c.timing === 'default') { await h.page.waitForTimeout(150); await expect(card).toHaveCount(0); }
				await expect(card).toBeVisible();
				await expect(trigger).toHaveAttribute('aria-expanded', 'true');
				expect(await h.page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
				await expect(card).not.toHaveAttribute('aria-modal', 'true');
				expect(await h.page.getByRole('tooltip').count()).toBe(0);
				if (c.load) await expect(card.getByTestId('hc-body')).toContainText('Ada Lovelace');
				else await expect(card.getByTestId('hc-body')).toContainText('Static preview');

				// placement is on the requested side of the trigger (all sides have room in the padded stage)
				const t = (await trigger.boundingBox())!, b = (await card.boundingBox())!;
				if (c.placement === 'top') expect(b.y + b.height).toBeLessThanOrEqual(t.y + 1);
				if (c.placement === 'bottom') expect(b.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
				if (c.placement === 'left') expect(b.x + b.width).toBeLessThanOrEqual(t.x + 1);
				if (c.placement === 'right') expect(b.x).toBeGreaterThanOrEqual(t.x + t.width - 1);

				// grace period: travelling into the card keeps it open and its content is interactive
				await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 });
				await h.page.waitForTimeout(400);
				await expect(card).toBeVisible();
				await card.getByTestId('hc-action').click();
				await expect(card).toBeVisible();

				// leaving both closes it
				await h.page.mouse.move(2, 2);
				await expect(card).toHaveCount(0);
				await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			});
		}

		test('shows a skeleton while loading', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', load: true, timing: 'fast' });
			const card = h.page.getByRole('dialog', { name: 'Record preview' });
			await h.stage.getByTestId('hc-trigger').hover();
			await expect(card.getByRole('status')).toHaveCount(1);
			await expect(card.getByTestId('hc-body')).toContainText('Ada Lovelace');
			await expect(card.getByRole('status')).toHaveCount(0);
		});

		test('keyboard: Enter opens and focuses the card, Escape closes and returns focus', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', load: false, timing: 'default' });
			const trigger = h.stage.getByTestId('hc-trigger');
			const card = h.page.getByRole('dialog', { name: 'Record preview' });
			await trigger.focus();
			await expect(trigger).toBeFocused();
			await expect(card).toHaveCount(0); // focus alone does not open it
			await h.page.keyboard.press('Enter');
			await expect(trigger).toHaveAttribute('aria-expanded', 'true');
			await expect(card).toBeVisible();
			await expect.poll(() => h.page.evaluate(() => location.hash)).not.toBe('#rec'); // the opening key did not follow the link
			await expect(card.getByTestId('hc-action')).toBeFocused();
			await h.page.keyboard.press('Escape');
			await expect(card).toHaveCount(0);
			await expect(trigger).toBeFocused();
			await expect(trigger).toHaveAttribute('aria-expanded', 'false');
			await h.page.keyboard.press(' ');
			await expect(trigger).toHaveAttribute('aria-expanded', 'true');
			await expect(card.getByTestId('hc-action')).toBeFocused();
			// tabbing out of the card closes it
			await h.page.keyboard.press('Tab');
			await expect(card).toHaveCount(0);
		});

		test('outside press closes', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', load: false, timing: 'fast' });
			const card = h.page.getByRole('dialog', { name: 'Record preview' });
			await h.stage.getByTestId('hc-trigger').hover();
			await expect(card).toBeVisible();
			await h.page.mouse.click(2, 2);
			await expect(card).toHaveCount(0);
		});

		test('touch long-press opens without navigating', async ({ h }) => {
			await roomy(h);
			await h.mount('HoverCard', { placement: 'bottom', load: false, timing: 'default' });
			const trigger = h.stage.getByTestId('hc-trigger');
			const card = h.page.getByRole('dialog', { name: 'Record preview' });
			const fire = (type: string) => trigger.evaluate((el, t) => {
				const r = el.getBoundingClientRect();
				el.dispatchEvent(new PointerEvent(t, { pointerType: 'touch', pointerId: 7, bubbles: true, clientX: r.x + 5, clientY: r.y + 5 }));
			}, type);
			// a short tap does not open it
			await fire('pointerdown'); await fire('pointerup');
			await h.page.waitForTimeout(650);
			await expect(card).toHaveCount(0);
			// a held press opens after ~500ms
			await fire('pointerdown');
			await h.page.waitForTimeout(250);
			await expect(card).toHaveCount(0);
			await expect(card).toBeVisible({ timeout: 1500 });
			await fire('pointerup');
			const prevented = await trigger.evaluate((el) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true }); el.dispatchEvent(e); return e.defaultPrevented; });
			expect(prevented).toBe(true); // the click that ends a long-press is swallowed
			await expect(card).toBeVisible();
		});

		test('placement flips when there is no room', async ({ h }) => {
			await h.page.mouse.move(2, 2);
			await h.mount('HoverCard', { placement: 'top', load: false, timing: 'fast' });
			// the stage sits at the top of the viewport, so a top card has no room and flips below
			const trigger = h.stage.getByTestId('hc-trigger');
			await trigger.hover();
			const card = h.page.getByRole('dialog', { name: 'Record preview' });
			await expect(card).toBeVisible();
			const t = (await trigger.boundingBox())!, b = (await card.boundingBox())!;
			expect(b.y).toBeGreaterThanOrEqual(t.y + t.height - 1);
		});
	});
