import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #202: the `device` store (settles after hydration, follows media queries live) and the DesktopOnly gate.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

async function open(browser: Browser, o: BrowserContextOptions, init?: () => void) {
	const ctx = await browser.newContext(o);
	if (init) await ctx.addInitScript(init);
	const page = await ctx.newPage();
	await page.goto(`${base}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	const mount = (c: object = {}) => page.evaluate((x) => { (window as any).__mounts = 0; return (window as any).__h.mount('DesktopOnly', x, { width: 360 }); }, c);
	return { ctx, page, mount };
}
const flag = (page: Page, k: string) => page.locator(`[data-flag="${k}"]`);
const flags = async (page: Page) => Object.fromEntries(await page.locator('[data-flag]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-flag'), e.textContent])));
const mounts = (page: Page) => page.evaluate(() => (window as any).__mounts ?? 0);

test.describe('device store and DesktopOnly (#202)', () => {
	test('a desktop: fine, hover, not phone, not compact; the children mount', async ({ h }) => {
		await h.mount('DesktopOnly', { flags: true });
		await expect(flag(h.page, 'fine')).toHaveText('true');
		await expect(flag(h.page, 'hover')).toHaveText('true');
		expect(await flags(h.page)).toMatchObject({ phone: 'false', narrow: 'false', coarse: 'false', touch: 'false', compactEditing: 'false', reducedMotion: 'false' });
		await expect(h.stage.getByTestId('editor')).toBeVisible();
		await expect(h.stage.locator('[data-desktop-only]')).toHaveCount(0);
	});

	test('a narrow desktop window is narrow and phone-sized by width, and follows resizes live', async ({ h }) => {
		await h.mount('DesktopOnly', { flags: true, gate: 'off' });
		await h.page.setViewportSize({ width: 500, height: 800 });
		await expect(flag(h.page, 'narrow')).toHaveText('true');
		await expect(flag(h.page, 'phone')).toHaveText('true');
		await expect(flag(h.page, 'compactEditing')).toHaveText('true');
		await h.page.setViewportSize({ width: 641, height: 800 });
		await expect(flag(h.page, 'narrow')).toHaveText('false');
		await expect(flag(h.page, 'compactEditing')).toHaveText('false');
	});

	test('configureDevice replaces a query (an empty one keeps the old), and resetDevice restores the defaults', async ({ h }) => {
		await h.mount('DesktopOnly', { flags: true, gate: 'off' });
		await h.page.setViewportSize({ width: 800, height: 800 });
		await expect(flag(h.page, 'phone')).toHaveText('false');
		await h.lib('deviceMod.configureDevice', { phone: '(max-width: 900px)', narrow: '' });
		await expect(flag(h.page, 'phone')).toHaveText('true');
		await expect(flag(h.page, 'narrow')).toHaveText('false'); // still the default 640px query
		await h.lib('deviceMod.resetDevice');
		await expect(flag(h.page, 'phone')).toHaveText('false');
		await h.page.setViewportSize({ width: 500, height: 800 });
		await expect(flag(h.page, 'phone')).toHaveText('true'); // listening again after the reset
	});

	test('a custom title and description replace the default wording, and no summary leaves just the message', async ({ h }) => {
		await h.mount('DesktopOnly', { gate: 'on' }, { props: { title: 'Use a bigger screen', description: 'Try a laptop.' } });
		await expect(h.stage.getByText('Use a bigger screen')).toBeVisible();
		await expect(h.stage.getByText('Try a laptop.')).toBeVisible();
		await expect(h.stage.locator('.summary')).toHaveCount(0);
		await h.mount('DesktopOnly', { gate: 'on', summary: true });
		await expect(h.stage.locator('.summary').getByTestId('summary')).toBeVisible();
		await expect(h.stage.getByText('This needs a larger screen')).toBeVisible();
	});

	test('without matchMedia the store stays a desktop but settles, and configureDevice before the first read is kept', async ({ h }) => {
		await h.page.evaluate(() => { (window as any).__mm = window.matchMedia; Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true }); (window as any).__h.lib.deviceMod.resetDevice(); (window as any).__h.lib.deviceMod.configureDevice({ phone: '(max-width: 100px)' }); });
		try {
			await h.mount('DesktopOnly', { flags: true });
			await expect(h.stage.getByTestId('editor')).toBeVisible();
			expect(await flags(h.page)).toMatchObject({ phone: 'false', fine: 'true', hover: 'true', compactEditing: 'false' });
		} finally {
			await h.page.evaluate(() => { Object.defineProperty(window, 'matchMedia', { value: (window as any).__mm, configurable: true }); (window as any).__h.lib.deviceMod.resetDevice(); });
		}
	});

	test('reduced motion is read', async ({ h }) => {
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		await h.mount('DesktopOnly', { flags: true });
		await expect(flag(h.page, 'reducedMotion')).toHaveText('true');
		await h.page.emulateMedia({ reducedMotion: null });
		await expect(flag(h.page, 'reducedMotion')).toHaveText('false');
	});

	test('a phone: coarse, touch, no hover; the editor is never mounted and the gate shows the message', async ({ browser }) => {
		const { ctx, page, mount } = await open(browser, { hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } });
		await mount({ flags: true, what: 'The SQL workbench', summary: true });
		await expect(flag(page, 'phone')).toHaveText('true');
		expect(await flags(page)).toMatchObject({ coarse: 'true', touch: 'true', fine: 'false', hover: 'false', compactEditing: 'true' });
		await expect(page.getByText('The SQL workbench needs a larger screen')).toBeVisible();
		await expect(page.getByTestId('summary')).toBeVisible();
		await expect(page.getByTestId('editor')).toHaveCount(0);
		expect(await mounts(page)).toBe(0);
		await ctx.close();
	});

	test('a small touch tablet (coarse, under 1024px) is compactEditing; a large one is not', async ({ browser }) => {
		const { ctx, page, mount } = await open(browser, { hasTouch: true, isMobile: true, viewport: { width: 820, height: 1000 } });
		await mount({ flags: true });
		await expect(flag(page, 'compactEditing')).toHaveText('true');
		expect(await flags(page)).toMatchObject({ phone: 'false', coarse: 'true' });
		await expect(page.getByTestId('editor')).toHaveCount(0);
		await page.setViewportSize({ width: 1180, height: 820 });
		await expect(flag(page, 'compactEditing')).toHaveText('false');
		await expect(page.getByTestId('editor')).toBeVisible();
		await ctx.close();
	});

	test('`when` overrides the store: on closes the gate and off opens it, whatever the device', async ({ h }) => {
		await h.page.evaluate(() => ((window as any).__mounts = 0));
		await h.mount('DesktopOnly', { gate: 'on' });
		await expect(h.stage.getByText('This needs a larger screen')).toBeVisible();
		await expect(h.stage.getByTestId('editor')).toHaveCount(0);
		expect(await mounts(h.page)).toBe(0);
		await h.mount('DesktopOnly', { gate: 'off' });
		await expect(h.stage.getByTestId('editor')).toBeVisible();
	});

	const stub = (h: any, src: string) => h.page.evaluate((s: string) => { (window as any).__copied = []; (window as any).__shared = []; new Function(s)(); }, src);
	const unstub = (h: any) => h.page.evaluate(() => { delete (navigator as any).clipboard; delete (navigator as any).share; });

	test('Copy link copies the page URL and toasts; Share is absent without navigator.share', async ({ h }) => {
		await stub(h, `Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t) => { window.__copied.push(t); } }, configurable: true }); Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });`);
		try {
			await h.mount('DesktopOnly', { gate: 'on' });
			await expect(h.stage.getByRole('button', { name: 'Share' })).toHaveCount(0);
			await h.stage.getByRole('button', { name: 'Copy link' }).click();
			await expect(h.page.locator('.toast').getByText('Link copied')).toBeVisible();
			expect(await h.page.evaluate(() => (window as any).__copied)).toEqual([h.page.url()]);
		} finally { await unstub(h); }
	});

	test('when the clipboard refuses, a toast shows the URL to copy by hand', async ({ h }) => {
		await stub(h, `Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('denied'); } }, configurable: true });`);
		try {
			await h.mount('DesktopOnly', { gate: 'on' });
			await h.stage.getByRole('button', { name: 'Copy link' }).click();
			await expect(h.page.locator('.toast').getByText(`Copy this link: ${h.page.url()}`)).toBeVisible();
		} finally { await unstub(h); }
	});

	test('Share appears only with navigator.share, shares the page, and a dismissed sheet is silent', async ({ h }) => {
		await stub(h, `let n = 0; Object.defineProperty(navigator, 'share', { value: async (d) => { window.__shared.push(d); if (n++) throw new DOMException('cancelled', 'AbortError'); }, configurable: true });`);
		try {
			await h.mount('DesktopOnly', { gate: 'on' });
			const share = h.stage.getByRole('button', { name: 'Share' });
			await expect(share).toBeVisible();
			await share.click();
			await expect.poll(() => h.page.evaluate(() => (window as any).__shared.length)).toBe(1);
			expect(await h.page.evaluate(() => (window as any).__shared[0].url)).toBe(h.page.url());
			await share.click(); // rejects with AbortError: nothing is shown and no error is raised
			await expect.poll(() => h.page.evaluate(() => (window as any).__shared.length)).toBe(2);
		} finally { await unstub(h); }
	});
});
