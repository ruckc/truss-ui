import { test, expect } from './fixtures';

const W = { width: 1200, height: 800 };
const N = { width: 600, height: 800 };
const base = { breakpoint: 840 };

test.describe('Shell asideNarrow, restore and storageKey (#98)', () => {
	test('drawer is the default below the breakpoint and stays modal', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('Shell', { ...base, asideOpen: false });
		const s = h.stage;
		await expect(s.getByTestId('aside-content')).toHaveCount(0);
		await s.getByTestId('open-aside').click();
		await expect(h.page.getByRole('dialog', { name: 'Details' })).toBeVisible();
		await expect(s.locator('main#tr-main')).toBeVisible();
	});

	test('drawer mode closes an open aside on narrowing and reopens it on widening', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('Shell', { ...base });
		const s = h.stage;
		await expect(s.locator('aside[aria-label="Details"]')).toBeVisible();
		await h.page.setViewportSize(N);
		await expect(s.getByTestId('aside-state')).toHaveText('false');
		await expect(s.locator('aside')).toHaveCount(0);
		await h.page.setViewportSize(W);
		await expect(s.getByTestId('aside-state')).toHaveText('true');
		await expect(s.locator('aside[aria-label="Details"]')).toBeVisible();
	});

	test('drawer mode does not reopen an aside that was closed before narrowing', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('Shell', { ...base, asideOpen: false });
		await h.page.setViewportSize(N);
		await h.page.setViewportSize(W);
		await expect(h.stage.getByTestId('aside-state')).toHaveText('false');
		await expect(h.stage.locator('aside')).toHaveCount(0);
	});

	test('panel mode replaces main under the header, non-modal, no grip', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('Shell', { ...base, asideNarrow: 'panel', asideOpen: true });
		const s = h.stage;
		const panel = s.locator('aside[aria-label="Details"]');
		await expect(panel).toBeVisible();
		await expect(s.getByTestId('aside-content')).toBeVisible();
		await expect(h.page.getByRole('dialog')).toHaveCount(0);
		await expect(h.page.locator('[class*=backdrop]')).toHaveCount(0);
		await expect(s.locator('main#tr-main')).toBeHidden();
		await expect(s.locator('main#tr-main')).toHaveCount(1); // kept mounted
		await expect(s.getByRole('separator')).toHaveCount(0);
		const hd = await s.locator('.hd').boundingBox();
		const pb = await panel.boundingBox();
		const ft = await s.locator('.ft').boundingBox();
		expect(pb!.y).toBeGreaterThanOrEqual(hd!.y + hd!.height - 1);
		expect(pb!.y + pb!.height).toBeLessThanOrEqual(ft!.y + 1);
		expect(pb!.height).toBeGreaterThan(300);
		// the header stays usable (not covered)
		await s.getByRole('button', { name: 'Toggle theme' }).click();
		await h.theme('system');
	});

	test('panel mode toggles with asideOpen', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('Shell', { ...base, asideNarrow: 'panel', asideOpen: false });
		const s = h.stage;
		await expect(s.locator('main#tr-main')).toBeVisible();
		await expect(s.locator('aside')).toHaveCount(0);
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await expect(s.locator('aside[aria-label="Details"]')).toBeVisible();
		await expect(s.locator('main#tr-main')).toBeHidden();
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await expect(s.locator('aside')).toHaveCount(0);
		await expect(s.getByTestId('content')).toBeVisible();
	});

	test('panel mode leaves asideOpen alone when resizing', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('Shell', { ...base, asideNarrow: 'panel', asideOpen: true });
		const s = h.stage;
		await h.page.setViewportSize(N);
		await expect(s.getByTestId('aside-state')).toHaveText('true');
		await expect(s.locator('main#tr-main')).toBeHidden();
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await h.page.setViewportSize(W);
		await expect(s.getByTestId('aside-state')).toHaveText('false');
		await expect(s.locator('main#tr-main')).toBeVisible();
		await s.getByRole('button', { name: 'Toggle aside' }).click();
		await expect(s.getByRole('separator', { name: /Resize details/ })).toBeVisible();
		await expect(s.locator('main#tr-main')).toBeVisible();
	});

	test('panel mode without an aside snippet keeps main', async ({ h }) => {
		await h.page.setViewportSize(N);
		await h.mount('Shell', { ...base, asideNarrow: 'panel', aside: false });
		await expect(h.stage.locator('main#tr-main')).toBeVisible();
	});

	test.describe('storageKey', () => {
		const KEY = 'shell-w-test';
		const width = async (h: any) => Number(await h.stage.getByRole('separator', { name: /Resize details/ }).getAttribute('aria-valuenow'));
		const seed = (h: any, v: string | null) => h.page.evaluate(([k, x]: [string, string | null]) => (x === null ? localStorage.removeItem(k) : localStorage.setItem(k, x)), [KEY, v]);
		const stored = (h: any) => h.page.evaluate((k: string) => localStorage.getItem(k), KEY);

		test('restores, clamps, ignores junk, and writes changes', async ({ h }) => {
			await h.page.setViewportSize(W);
			await seed(h, '500');
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(500);
			const grip = h.stage.getByRole('separator', { name: /Resize details/ });
			await grip.focus();
			await grip.press('ArrowLeft');
			expect(await stored(h)).toBe('516');

			await seed(h, '9999');
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(720);
			await seed(h, '10');
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(240);
			await seed(h, 'banana');
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(320);
			expect(await stored(h)).toBe('320');
			await seed(h, '320');
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(320);
			await seed(h, null);
			await h.mount('Shell', { storageKey: KEY });
			expect(await width(h)).toBe(320);
			expect(await stored(h)).toBe('320');
		});

		test('without a key nothing is stored; broken storage is tolerated', async ({ h }) => {
			await h.page.setViewportSize(W);
			await seed(h, null);
			await h.mount('Shell', {});
			expect(await stored(h)).toBeNull();
			const orig = () => h.page.evaluate(() => ((window as any).__getItem ??= Storage.prototype.getItem));
			await orig();
			await h.page.evaluate(() => { Storage.prototype.getItem = () => { throw new Error('blocked'); }; });
			try {
				await h.mount('Shell', { storageKey: KEY });
				expect(await width(h)).toBe(320);
			} finally {
				await h.page.evaluate(() => { Storage.prototype.getItem = (window as any).__getItem; });
			}
		});
	});

	test('RTL: the grip sits on the inline-start edge; ArrowRight and a rightward drag widen the aside', async ({ h }) => {
		await h.page.setViewportSize(W);
		await h.mount('Shell', { ...base, rtl: true });
		const grip = h.stage.getByRole('separator');
		const [g, a] = await Promise.all([grip.boundingBox(), h.stage.locator('aside').boundingBox()]);
		expect(Math.abs(g!.x + g!.width / 2 - (a!.x + a!.width))).toBeLessThanOrEqual(1);
		// the border is on the same edge
		expect(await h.stage.locator('aside').evaluate((e) => getComputedStyle(e).borderRightWidth)).toBe('1px');
		await grip.focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(grip).toHaveAttribute('aria-valuenow', '336');
		await h.page.keyboard.press('ArrowLeft');
		await expect(grip).toHaveAttribute('aria-valuenow', '320');
		await h.page.keyboard.press('Home'); // not a resize key
		await expect(grip).toHaveAttribute('aria-valuenow', '320');
		// dragging toward the inline start (rightwards here) widens it
		const c = (await grip.boundingBox())!;
		await h.page.mouse.move(c.x + c.width / 2, c.y + c.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(c.x + c.width / 2 + 40, c.y + c.height / 2, { steps: 4 });
		await h.page.mouse.up();
		await expect(grip).toHaveAttribute('aria-valuenow', '360');
	});
});
