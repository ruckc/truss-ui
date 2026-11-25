import type { Browser, CDPSession, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #263: a role=tooltip always has an accessible name. #264: a touch long-press shows the tip (a tap still does not, #193).
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function phone(browser: Browser) {
	const ctx = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 400, height: 700 } });
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	const cdp = await ctx.newCDPSession(page);
	const mount = (n: string, c: object = {}) => page.evaluate(([a, b]) => (window as any).__h.mount(a, b, {}), [n, c] as const);
	return { ctx, page, cdp, mount };
}
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
	cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: x!, y: y! }] });
const centre = async (page: Page, sel: string) => { const b = (await page.locator(sel).boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
const tips = (page: Page) => page.locator('[role="tooltip"]');
const watchClicks = (page: Page, sel: string) => page.locator(sel).evaluate((e) => { (e as any).__n = 0; e.addEventListener('click', () => (e as any).__n++); });
const clicks = (page: Page, sel: string) => page.locator(sel).evaluate((e) => (e as any).__n as number);

/** Every role=tooltip on the page has an accessible name (Playwright computes it from the accessibility tree), the same rule as axe `aria-tooltip-name`. */
async function expectNamedTips(page: Page) {
	const n = await tips(page).count();
	expect(n).toBeGreaterThan(0);
	await expect(page.getByRole('tooltip', { name: /.+/ })).toHaveCount(n);
}

test.describe('tooltip accessible name (#263)', () => {
	test('an icon-only Button tip repeating its name keeps its text, so the tooltip is named', async ({ h }) => {
		await h.mount('Button', { icon: true });
		await h.stage.locator('button').focus();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 500 });
		await expect(h.page.getByRole('tooltip', { name: 'Action' })).toHaveCount(1);
		await expect(h.stage.locator('button')).not.toHaveAttribute('aria-describedby', /.+/); // not read twice
		await expectNamedTips(h.page);
	});

	test('with a shortcut the text stays hidden from the description, and the keys name the tooltip', async ({ h }) => {
		await h.mount('Button', { icon: true, shortcut: 'mod+s' });
		await h.stage.locator('button').focus();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 500 });
		await expect(tips(h.page).locator('.txt')).toHaveAttribute('aria-hidden', 'true');
		await expectNamedTips(h.page);
	});

	test('an open modal Drawer, whose close button has focus, has no unnamed tooltip', async ({ h }) => {
		await h.mount('Drawer', { position: 'right', size: 'md', footer: true });
		await expect(h.page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 1000 });
		await expectNamedTips(h.page);
	});
});

test.describe('touch long-press (#264)', () => {
	test('a Tooltip target shows its tip after a 500 ms hold, keeps it while held, hides it after the lift, and the click is swallowed', async ({ browser }) => {
		const { ctx, page, cdp, mount } = await phone(browser);
		await mount('Tooltip', { delay: 0 });
		const sel = '[data-testid="tip-target"]';
		await watchClicks(page, sel);
		const [x, y] = await centre(page, sel);
		await touch(cdp, 'touchStart', x, y);
		await page.waitForTimeout(250);
		await expect(tips(page)).toHaveCount(0);
		await expect(page.locator('.host')).toHaveAttribute('data-tr-pressing', '');
		await expect(tips(page)).toHaveCount(1, { timeout: 1000 });
		await page.waitForTimeout(800);
		await expect(tips(page)).toHaveCount(1);
		await touch(cdp, 'touchEnd');
		await page.waitForTimeout(300);
		await expect(tips(page)).toHaveCount(1);
		await expect(tips(page)).toHaveCount(0, { timeout: 3000 });
		await expect(page.locator('.host')).not.toHaveAttribute('data-tr-pressing', '');
		expect(await clicks(page, sel)).toBe(0);
		await ctx.close();
	});

	test('an icon-only Button shows its tip on long-press without activating, and the next tap closes it and works', async ({ browser }) => {
		const { ctx, page, cdp, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const sel = '#stage button';
		await watchClicks(page, sel);
		const [x, y] = await centre(page, sel);
		await touch(cdp, 'touchStart', x, y);
		await expect(tips(page)).toHaveText('Action', { timeout: 1500 });
		await touch(cdp, 'touchEnd');
		await page.waitForTimeout(500);
		expect(await clicks(page, sel)).toBe(0);
		await page.locator('body').tap({ position: { x: 5, y: 5 } });
		await expect(tips(page)).toHaveCount(0);
		await page.locator(sel).tap(); // a short tap: no tip, normal activation (#193)
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		expect(await clicks(page, sel)).toBe(1);
		await ctx.close();
	});

	test('a hold shorter than 500 ms and a touch that drifts more than 10 px show nothing', async ({ browser }) => {
		const { ctx, page, cdp, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const [x, y] = await centre(page, '#stage button');
		await touch(cdp, 'touchStart', x, y);
		await page.waitForTimeout(300);
		await touch(cdp, 'touchEnd');
		await page.waitForTimeout(500);
		await expect(tips(page)).toHaveCount(0);
		await touch(cdp, 'touchStart', x, y);
		await touch(cdp, 'touchMove', x + 4, y); // within the slop
		await touch(cdp, 'touchMove', x + 20, y); // beyond it
		await page.waitForTimeout(800);
		await expect(tips(page)).toHaveCount(0);
		await touch(cdp, 'touchEnd');
		await ctx.close();
	});

	test('a small drift keeps the press alive', async ({ browser }) => {
		const { ctx, page, cdp, mount } = await phone(browser);
		await mount('Button', { icon: true });
		const [x, y] = await centre(page, '#stage button');
		await touch(cdp, 'touchStart', x, y);
		await touch(cdp, 'touchMove', x + 3, y + 3);
		await expect(tips(page)).toHaveCount(1, { timeout: 1500 });
		await touch(cdp, 'touchEnd');
		await ctx.close();
	});

	test('tooltip={false} opts out; a MenuButton trigger shows its tip', async ({ browser }) => {
		const { ctx, page, cdp, mount } = await phone(browser);
		await mount('Button', { icon: true, tooltip: false });
		const [x, y] = await centre(page, '#stage button');
		await touch(cdp, 'touchStart', x, y);
		await page.waitForTimeout(800);
		await expect(tips(page)).toHaveCount(0);
		await touch(cdp, 'touchEnd');
		await mount('MenuButton', { iconOnly: true });
		const [mx, my] = await centre(page, '#stage button');
		await touch(cdp, 'touchStart', mx, my);
		await expect(tips(page)).toHaveCount(1, { timeout: 1500 });
		await touch(cdp, 'touchEnd');
		await ctx.close();
	});

	test('keyboard focus still shows a tip, and a mouse hover too', async ({ h }) => {
		await h.mount('Button', { icon: true });
		await h.stage.locator('button').focus();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 500 });
		await h.stage.locator('button').blur();
		await expect(tips(h.page)).toHaveCount(0);
		await h.stage.locator('button').hover();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 1000 });
	});

	test('focus that follows a tap opens no tip; a key press restores focus tips', async ({ h }) => {
		await h.mount('Button', { icon: true });
		const btn = h.stage.locator('button');
		await btn.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 9 });
		await btn.dispatchEvent('pointerup', { pointerType: 'touch', isPrimary: true, pointerId: 9 });
		await btn.focus();
		await h.settle(700);
		await expect(tips(h.page)).toHaveCount(0);
		await btn.blur();
		await h.page.keyboard.press('Shift');
		await btn.focus();
		await expect(tips(h.page)).toHaveCount(1, { timeout: 500 });
	});

	test('a touch pointer leaving does not hide a long-press tip early, and a mouse pointerdown never starts one', async ({ h }) => {
		await h.mount('Button', { icon: true });
		const btn = h.stage.locator('button');
		await btn.dispatchEvent('pointerdown', { pointerType: 'mouse', isPrimary: true });
		await h.settle(700);
		await expect(tips(h.page)).toHaveCount(0);
		await btn.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 7 });
		await expect(tips(h.page)).toHaveCount(1, { timeout: 1500 });
		await btn.dispatchEvent('pointerleave', { pointerType: 'touch' });
		await h.settle(200);
		await expect(tips(h.page)).toHaveCount(1);
		await btn.dispatchEvent('pointermove', { pointerType: 'touch', pointerId: 7, clientX: 0, clientY: 0 }); // after it showed: no effect
		await btn.dispatchEvent('pointercancel', { pointerType: 'touch', pointerId: 7 });
		await btn.dispatchEvent('contextmenu');
		await expect(tips(h.page)).toHaveCount(0, { timeout: 3000 });
	});
});
