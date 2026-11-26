import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #193: a tap on a touch screen must not open a Tooltip (hover is emulated and focus follows), neither the Tooltip component
// nor the tip src/lib/tip.ts attaches to icon-only Buttons and MenuButton triggers. Keyboard focus and a mouse still do.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function phone(browser: Browser) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	const mount = (n: string, c: object = {}, o: object = {}) => page.evaluate(([a, b, d]) => (window as any).__h.mount(a, b, d), [n, c, o] as const);
	return { ctx, page, mount };
}
const tips = (page: Page) => page.locator('[role="tooltip"]');
const countClicks = (page: Page, sel: string) => page.locator(sel).evaluate((e) => { (e as any).__n = 0; e.addEventListener('click', () => (e as any).__n++); });
const clicks = (page: Page, sel: string) => page.locator(sel).evaluate((e) => (e as any).__n as number);

test.describe('Tooltip on touch (#193)', () => {
	test('a tap on a Tooltip target does not open the tip, but the tap still reaches the control', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
		await mount('Tooltip', { delay: 0, shortcut: true });
		await countClicks(page, '[data-testid="tip-target"]');
		await page.getByTestId('tip-target').tap();
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		await expect(page.getByTestId('tip-target')).toBeFocused();
		expect(await clicks(page, '[data-testid="tip-target"]')).toBe(1);
		await page.getByTestId('tip-target').tap();
		await page.waitForTimeout(300);
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});

	test('a Tooltip still opens for the keyboard after a tap, and for a mouse', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Tooltip', { delay: 0 });
		const target = page.getByTestId('tip-target');
		await target.tap();
		await target.evaluate((e: HTMLElement) => e.blur());
		await expect(tips(page)).toHaveCount(0);
		await page.keyboard.press('Shift'); // a key press clears the touch state, so the focus after it shows the tip
		await target.evaluate((e: HTMLElement) => e.focus());
		await expect(target).toBeFocused();
		await expect(tips(page)).toHaveCount(1, { timeout: 500 });
		await page.keyboard.press('Escape');
		await expect(tips(page)).toHaveCount(0);
		// a mouse on a hybrid device
		await target.evaluate((e: HTMLElement) => e.blur());
		await target.dispatchEvent('pointerenter', { pointerType: 'mouse' });
		await expect(tips(page)).toHaveCount(1, { timeout: 500 });
		await target.dispatchEvent('pointerleave', { pointerType: 'mouse' });
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});

	test('a mouse press after a touch clears the touch state', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Tooltip', { delay: 0 });
		const target = page.getByTestId('tip-target');
		await target.tap();
		await target.dispatchEvent('pointerdown', { pointerType: 'mouse' });
		// a mouse press on the control is a use, not a request for a hint (#270): its focus shows nothing, but a mouse hover is no longer ignored as touch
		await target.evaluate((e: HTMLElement) => { e.blur(); e.focus(); });
		await expect(tips(page)).toHaveCount(0);
		await target.dispatchEvent('pointerenter', { pointerType: 'mouse' });
		await expect(tips(page)).toHaveCount(1, { timeout: 500 });
		await ctx.close();
	});

	test('an icon-only Button (automatic name tooltip) does not open on tap, and the click still fires', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const btn = page.getByRole('button', { name: 'Action' });
		await countClicks(page, '#stage button');
		await btn.tap();
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		expect(await clicks(page, '#stage button')).toBe(1);
		await ctx.close();
	});

	test('an explicit Button tooltip and a shortcut tooltip do not open on tap either; the keyboard still opens them', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Button', { icon: true, tooltip: 'Add a new item' });
		const btn = page.getByRole('button').first();
		await btn.tap();
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		await btn.evaluate((e: HTMLElement) => e.blur());
		await page.keyboard.press('Shift');
		await btn.evaluate((e: HTMLElement) => e.focus());
		await expect(tips(page)).toHaveText('Add a new item', { timeout: 500 });
		await ctx.close();
	});

	test('a MenuButton trigger opens its menu on tap without a tip over it', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('MenuButton', { trigger: true });
		await page.getByRole('button').first().tap();
		await expect(page.getByRole('menu')).toBeVisible();
		await page.waitForTimeout(400);
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});
});

// #216: the remaining paths on 1.36.1
test.describe('Tooltip on touch (#216)', () => {
	test('a tap that opens a MenuButton, then a tap on an item, leaves no tip when focus returns to the trigger', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('MenuButton', { trigger: true });
		const trigger = page.getByRole('button').first();
		await trigger.tap();
		await expect(page.getByRole('menu')).toBeVisible();
		await page.getByRole('menuitem').first().tap();
		await expect(page.getByRole('menu')).toHaveCount(0);
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		await trigger.tap();
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});

	test('a tap elsewhere followed by focus landing on a tip target (focus handed back) does not open the tip', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const btn = page.getByRole('button', { name: 'Action' });
		await btn.evaluate((e: HTMLElement) => e.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse', bubbles: true })));
		await page.locator('body').tap({ position: { x: 5, y: 5 } }); // a touch on something else: the button never sees it
		await btn.evaluate((e: HTMLElement) => e.focus());
		await page.waitForTimeout(400);
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});

	test('a tip opened by the keyboard closes on the next tap anywhere', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const btn = page.getByRole('button', { name: 'Action' });
		await page.keyboard.press('Shift');
		await btn.evaluate((e: HTMLElement) => e.focus());
		await expect(tips(page)).toHaveCount(1, { timeout: 500 });
		await page.locator('body').tap({ position: { x: 5, y: 5 } });
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});

	test('a Tooltip opened by the keyboard closes on a tap elsewhere', async ({ browser }) => {
		const { ctx, page, mount } = await phone(browser);
		await mount('Tooltip', { delay: 0 });
		await page.keyboard.press('Shift');
		await page.getByTestId('tip-target').evaluate((e: HTMLElement) => e.focus());
		await expect(tips(page)).toHaveCount(1, { timeout: 500 });
		await page.locator('body').tap({ position: { x: 5, y: 5 } });
		await expect(tips(page)).toHaveCount(0);
		await ctx.close();
	});
});

test.describe('touch-sourced events on a desktop page (#193)', () => {
	const tip = (h: any) => h.page.locator('[role="tooltip"]');
	for (const name of ['Button', 'Tooltip'] as const)
		test(`${name}: touch hover and a focus after a touch press are ignored; a key press or mouse press re-enables them`, async ({ h }) => {
			if (name === 'Button') await h.mount('Button', { icon: true }); else await h.mount('Tooltip', { delay: 0 });
			const el = h.stage.locator(name === 'Button' ? 'button' : '[data-testid="tip-target"]');
			await el.dispatchEvent('pointerenter', { pointerType: 'touch' });
			await h.settle(500);
			await expect(tip(h)).toHaveCount(0);
			await el.dispatchEvent('pointerdown', { pointerType: 'touch' });
			await el.evaluate((e: HTMLElement) => e.focus());
			await h.settle(300);
			await expect(tip(h)).toHaveCount(0);
			await el.evaluate((e: HTMLElement) => e.blur());
			await h.page.keyboard.press('Shift');
			await el.evaluate((e: HTMLElement) => e.focus());
			await expect(tip(h)).toHaveCount(1, { timeout: 1000 });
			await el.evaluate((e: HTMLElement) => e.blur());
			await expect(tip(h)).toHaveCount(0);
			await el.dispatchEvent('pointerdown', { pointerType: 'touch' });
			await el.dispatchEvent('pointerdown', { pointerType: 'mouse' });
			await el.evaluate((e: HTMLElement) => e.focus());
			// a mouse press on the control is a use, not a request for a hint (#270): its focus shows nothing until a key press
			await h.settle(300);
			await expect(tip(h)).toHaveCount(0);
			await el.evaluate((e: HTMLElement) => e.blur());
			await h.page.keyboard.press('Shift');
			await el.evaluate((e: HTMLElement) => e.focus());
			await expect(tip(h)).toHaveCount(1, { timeout: 1000 });
		});
});

test.describe('a focused icon-only Button whose name changes while its tip is open', () => {
	test('the tip reopens with the new name', async ({ h }) => {
		await h.mount('Button', { icon: true });
		const btn = h.stage.locator('button');
		await btn.focus();
		await expect(h.page.locator('[role="tooltip"]')).toHaveText('Action', { timeout: 500 });
		await btn.evaluate((e: HTMLElement) => e.setAttribute('aria-label', 'Renamed'));
		await expect(h.page.locator('[role="tooltip"]')).toHaveText('Renamed', { timeout: 500 });
	});
});

test.describe('Tooltip with a mouse (#193 regression)', () => {
	test('hover and focus still open it on a fine pointer', async ({ h }) => {
		await h.mount('Tooltip', { delay: 0 });
		await h.stage.getByTestId('tip-target').hover();
		await expect(h.page.locator('[role="tooltip"]')).toHaveCount(1, { timeout: 500 });
		await h.page.mouse.move(0, 0);
		await expect(h.page.locator('[role="tooltip"]')).toHaveCount(0);
		await h.stage.getByTestId('tip-target').focus();
		await expect(h.page.locator('[role="tooltip"]')).toHaveCount(1, { timeout: 500 });
	});
});
