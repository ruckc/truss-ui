import { test, expect } from './fixtures';

// #119: Shell asideNarrow="sheet" (docked bottom sheet) and asideFlush.
const PHONE = { width: 375, height: 700 };
const DESK = { width: 1200, height: 800 };
const KEY = 'shell-sheet-test';
const props = { breakpoint: 840, asideNarrow: 'sheet', tall: true };

const grip = (h: any) => h.stage.getByRole('separator', { name: /Resize details/ });
const sheet = (h: any) => h.stage.locator('aside.tr-drawer');
const height = async (loc: any) => Math.round((await loc.boundingBox())!.height);
const seed = (h: any, v: string | null) => h.page.evaluate(([k, x]: [string, string | null]) => (x === null ? localStorage.removeItem(k) : localStorage.setItem(k, x)), [`${KEY}:height`, v]);
const stored = (h: any) => h.page.evaluate((k: string) => localStorage.getItem(k), `${KEY}:height`);

test.describe('Shell sheet (#119)', () => {
	test('page and sheet are both visible, interactive, non-modal and scroll independently', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Shell', props, { width: 327 });
		const s = h.stage;
		await expect(sheet(h)).toBeVisible();
		await expect.poll(() => height(sheet(h)), { timeout: 10000 }).toBe(Math.round(PHONE.height * 0.45));
		await expect(s.getByTestId('aside-content')).toBeVisible();
		await expect(s.locator('main#tr-main')).toBeVisible();
		await expect(h.page.locator('dialog[open]')).toHaveCount(0);
		await expect(h.page.locator('[aria-modal]')).toHaveCount(0);
		await expect(h.page.locator('[inert]')).toHaveCount(0);
		// the sheet is a row under main, above the footer, and about 45% of the viewport
		await h.settle(600);
		const [m, a, f, hd] = await Promise.all(['main#tr-main', 'aside.tr-drawer', '.ft', '.hd'].map((q) => s.locator(q).boundingBox()));
		expect(a!.y).toBeGreaterThanOrEqual(m!.y + m!.height - 1);
		expect(a!.y + a!.height).toBeLessThanOrEqual(f!.y + 1);
		expect(Math.abs(a!.height - PHONE.height * 0.45)).toBeLessThan(2);
		// main scrolls on its own while the header stays fixed
		await s.getByTestId('main-last').scrollIntoViewIfNeeded();
		expect((await s.locator('.hd').boundingBox())!.y).toBe(hd!.y);
		expect(await s.locator('main#tr-main').evaluate((e: HTMLElement) => e.scrollTop)).toBeGreaterThan(100);
		expect((await sheet(h).boundingBox())!.y).toBe(a!.y);
		await s.getByTestId('main-last').click();
		// the page stays interactive: its button takes focus and the header toggle works
		await expect(s.getByTestId('main-last')).toBeFocused();
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await expect(s.getByTestId('aside-state')).toHaveText('false');
		await expect.poll(() => height(sheet(h))).toBe(0);
		await expect(grip(h)).toHaveCount(0);
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await expect(s.getByTestId('aside-state')).toHaveText('true');
		await expect.poll(() => height(sheet(h))).toBeGreaterThan(250);
		// the sheet's own close button closes it too
		await s.getByRole('button', { name: 'Close drawer' }).click();
		await expect(s.getByTestId('aside-state')).toHaveText('false');
	});

	test('the sheet body scrolls and nothing is clipped', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Shell', { ...props, asideFlush: false }, { width: 327 });
		const body = sheet(h).locator('.body');
		await expect(body).toBeVisible();
		expect(await body.evaluate((e: Element) => getComputedStyle(e).overflowY)).toBe('auto');
		expect(await body.evaluate((e: Element) => getComputedStyle(e).paddingTop)).toBe('16px');
		const [a, b] = await Promise.all([sheet(h).boundingBox(), body.boundingBox()]);
		expect(b!.y + b!.height).toBeLessThanOrEqual(a!.y + a!.height + 1);
	});

	test('narrowing and widening keep asideOpen as it is', async ({ h }) => {
		await h.page.setViewportSize(DESK);
		await h.mount('Shell', props, { width: 327 });
		await expect(h.stage.locator('aside.as')).toBeVisible();
		await h.page.setViewportSize(PHONE);
		await expect(h.stage.getByTestId('aside-state')).toHaveText('true');
		await expect(sheet(h)).toBeVisible();
		await h.stage.getByRole('button', { name: 'Toggle aside' }).click();
		await h.page.setViewportSize(DESK);
		await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
		await expect(h.stage.locator('aside')).toHaveCount(0);
	});

	test('desktop keeps the column and its vertical-width grip', async ({ h }) => {
		await h.page.setViewportSize(DESK);
		await h.mount('Shell', props);
		await expect(h.stage.locator('aside.as')).toBeVisible();
		await expect(h.stage.getByRole('separator', { name: /Resize details/ })).toHaveAttribute('aria-orientation', 'vertical');
		await expect(h.stage.locator('aside.tr-drawer')).toHaveCount(0);
	});

	test('without an aside snippet no sheet is rendered', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Shell', { ...props, aside: false }, { width: 327 });
		await expect(h.stage.locator('aside')).toHaveCount(0);
		await expect(h.stage.locator('main#tr-main')).toBeVisible();
	});

	test('the grip resizes by pointer and keyboard, clamped, and the value persists', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await seed(h, null);
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		const g = grip(h);
		await expect.poll(() => height(sheet(h)), { timeout: 10000 }).toBe(Math.round(PHONE.height * 0.45));
		await expect(g).toHaveAttribute('aria-orientation', 'horizontal');
		await expect(g).toHaveAttribute('aria-valuemin', '120');
		const start = Number(await g.getAttribute('aria-valuenow'));
		expect(start).toBe(Math.round(PHONE.height * 0.45));
		// keyboard: Up grows, Down shrinks, other keys are ignored
		await g.focus();
		await g.press('ArrowUp');
		expect(Number(await g.getAttribute('aria-valuenow'))).toBe(start + 16);
		await g.press('ArrowDown');
		await g.press('ArrowDown');
		expect(Number(await g.getAttribute('aria-valuenow'))).toBe(start - 16);
		await g.press('Home');
		expect(Number(await g.getAttribute('aria-valuenow'))).toBe(start - 16);
		expect(await stored(h)).toBe(String(start - 16));
		await expect(h.stage.getByTestId('aside-height')).toHaveText(String(start - 16));
		// pointer: dragging up by 60 px grows by 60
		await h.settle(350);
		const box = (await g.boundingBox())!;
		const x = box.x + box.width / 2, y = box.y + box.height / 2;
		await h.page.mouse.move(x, y);
		await h.page.mouse.down();
		await h.page.mouse.move(x, y - 60, { steps: 4 });
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-resizing', 'true');
		await h.page.mouse.up();
		await expect(h.stage.locator('.shell')).toHaveAttribute('data-resizing', 'false');
		await expect.poll(async () => Number(await g.getAttribute('aria-valuenow'))).toBe(start - 16 + 60);
		await expect.poll(() => height(sheet(h))).toBe(start - 16 + 60);
		// clamped: far up stops 120 px short of main's room, far down at 120
		const max = Number(await g.getAttribute('aria-valuemax'));
		await h.settle(350);
		const b2 = (await g.boundingBox())!;
		await h.page.mouse.move(b2.x + 50, b2.y + 4);
		await h.page.mouse.down();
		await h.page.mouse.move(b2.x + 50, 0, { steps: 4 });
		await h.page.mouse.up();
		await expect.poll(async () => Number(await g.getAttribute('aria-valuenow'))).toBe(max);
		await h.settle(350);
		expect((await h.stage.locator('main#tr-main').boundingBox())!.height).toBeGreaterThanOrEqual(118);
		await h.settle(350);
		const b3 = (await g.boundingBox())!;
		await h.page.mouse.move(b3.x + 50, b3.y + 4);
		await h.page.mouse.down();
		await h.page.mouse.move(b3.x + 50, PHONE.height, { steps: 4 });
		await h.page.mouse.up();
		await expect.poll(async () => Number(await g.getAttribute('aria-valuenow'))).toBe(120);
		expect(await stored(h)).toBe('120');
		// remounting restores it
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		expect(Number(await grip(h).getAttribute('aria-valuenow'))).toBe(120);
	});

	test('restore: clamps, ignores junk, nothing stored without a key, broken storage tolerated, width key untouched', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		const val = async () => Number(await grip(h).getAttribute('aria-valuenow'));
		await seed(h, '99999');
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		const max = Number(await grip(h).getAttribute('aria-valuemax'));
		expect(await val()).toBe(max);
		await seed(h, '5');
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		expect(await val()).toBe(120);
		await seed(h, 'banana');
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		expect(await val()).toBe(Math.round(PHONE.height * 0.45));
		expect(await stored(h)).toBe('banana');
		await seed(h, '200');
		await h.mount('Shell', { ...props, storageKey: KEY, asideHeight: 200 }, { width: 327 });
		expect(await val()).toBe(200);
		await seed(h, null);
		await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
		expect(await stored(h)).toBeNull();
		await h.mount('Shell', props, { width: 327 });
		expect(await stored(h)).toBeNull();
		const orig = await h.page.evaluate(() => ((window as any).__getItem ??= Storage.prototype.getItem));
		void orig;
		await h.page.evaluate(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; });
		try {
			await h.mount('Shell', { ...props, storageKey: KEY }, { width: 327 });
			expect(await val()).toBe(Math.round(PHONE.height * 0.45));
		} finally {
			await h.page.evaluate(() => { Storage.prototype.getItem = (window as any).__getItem; });
		}
		// the width key still follows the old format
		await h.page.evaluate((k: string) => localStorage.setItem(k, '400'), KEY);
		await h.page.setViewportSize(DESK);
		await h.mount('Shell', { ...props, storageKey: KEY });
		expect(Number(await h.stage.getByRole('separator', { name: /Resize details/ }).getAttribute('aria-valuenow'))).toBe(400);
	});
});

test.describe('Shell asideFlush (#119)', () => {
	const log = (h: any) => h.stage.getByTestId('log');
	const fillsAndLogScrolls = async (h: any, bodySel: string) => {
		const body = h.stage.locator(bodySel);
		await expect(body).toBeVisible();
		expect(await body.evaluate((e: Element) => getComputedStyle(e).paddingTop)).toBe('0px');
		expect(await body.evaluate((e: HTMLElement) => e.scrollHeight <= e.clientHeight + 1)).toBe(true);
		expect(await body.evaluate((e: Element) => getComputedStyle(e).display)).toBe('flex');
		expect(await log(h).evaluate((e: HTMLElement) => e.scrollHeight > e.clientHeight)).toBe(true);
		const [b, c, comp] = await Promise.all([body.boundingBox(), h.stage.getByTestId('chat').boundingBox(), h.stage.getByTestId('composer').boundingBox()]);
		// edge to edge and the composer reaches the bottom
		expect(Math.abs(c!.x - b!.x)).toBeLessThan(1);
		expect(Math.abs(c!.width - b!.width)).toBeLessThan(1);
		expect(comp!.y + comp!.height).toBeLessThanOrEqual(b!.y + b!.height + 1);
		expect(comp!.y + comp!.height).toBeGreaterThan(b!.y + b!.height - 40);
		await log(h).evaluate((e: HTMLElement) => (e.scrollTop = e.scrollHeight));
		expect(await log(h).evaluate((e: HTMLElement) => e.scrollTop)).toBeGreaterThan(100);
		expect(await body.evaluate((e: HTMLElement) => e.scrollTop)).toBe(0);
	};

	test('column', async ({ h }) => {
		await h.page.setViewportSize(DESK);
		await h.mount('Shell', { breakpoint: 840, asideFlush: true });
		await fillsAndLogScrolls(h, 'aside.as .as-body');
	});
	test('panel', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Shell', { breakpoint: 840, asideFlush: true, asideNarrow: 'panel' }, { width: 327 });
		await fillsAndLogScrolls(h, 'aside.as[data-panel="true"] .as-body');
	});
	test('sheet at phone width', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Shell', { ...props, asideFlush: true }, { width: 327 });
		await fillsAndLogScrolls(h, 'aside.tr-drawer .body');
		await expect(h.stage.getByTestId('main-last')).toHaveCount(1);
		await h.stage.getByTestId('composer').fill('hello');
		await expect(h.stage.getByTestId('composer')).toHaveValue('hello');
	});
	test('not flush by default: padding and outer scroll stay', async ({ h }) => {
		await h.page.setViewportSize(DESK);
		await h.mount('Shell', { breakpoint: 840 });
		const body = h.stage.locator('aside.as .as-body');
		expect(await body.evaluate((e: Element) => getComputedStyle(e).paddingTop)).toBe('12px');
		expect(await body.evaluate((e: Element) => getComputedStyle(e).overflowY)).toBe('auto');
	});
});
