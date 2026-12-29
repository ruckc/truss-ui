import type { Page } from '@playwright/test';
import { test, expect, withFreshPage, originOf, type Harness } from './fixtures';

// #437: ResponsivePanel `resizable`: a separator on the side panel's inner edge (drag, keys, clamps, persist); the bottom sheet is unchanged.
const panel = (p: Page) => p.getByRole('region', { name: 'Panel' });
const sep = (p: Page) => p.getByRole('separator', { name: 'Resize panel' });
const pw = async (p: Page) => Math.round((await panel(p).boundingBox())!.width);
const mount = (h: Harness, props: Record<string, unknown> = {}, combo: Record<string, unknown> = {}) => h.mount('ResponsivePanel', combo, { props: { resizable: true, ...props } });
const wide = (h: Harness) => h.page.setViewportSize({ width: 1100, height: 800 });
/** Centre of the separator, then a drag by `dx`, checking it is marked as resizing midway. */
async function drag(h: Harness, dx: number) {
	const b = (await sep(h.page).boundingBox())!;
	const x = b.x + b.width / 2, y = b.y + b.height / 2;
	await h.page.mouse.move(x, y);
	await h.page.mouse.down();
	await h.page.mouse.move(x + dx, y, { steps: 5 });
	await expect(panel(h.page)).toHaveAttribute('data-resizing', 'true');
	await h.page.mouse.up();
	await expect(panel(h.page)).not.toHaveAttribute('data-resizing');
}

test.describe('ResponsivePanel resizable (#437)', () => {
	test('off by default: no separator, no resizing attribute, the panel still clips', async ({ h }) => {
		await wide(h);
		await h.mount('ResponsivePanel', {});
		await expect(h.page.getByRole('separator')).toHaveCount(0);
		expect(await panel(h.page).evaluate((e) => [e.hasAttribute('data-resizing'), getComputedStyle(e).overflow])).toEqual([false, 'hidden']);
	});

	test('left panel: the separator is on the right edge, an accessible window splitter, and the keys step, jump and reset', async ({ h }) => {
		await wide(h);
		await mount(h, { minWidth: 200, maxWidth: '40rem' });
		const s = sep(h.page);
		await expect(s).toHaveAttribute('aria-orientation', 'vertical');
		await expect(s).toHaveAttribute('tabindex', '0');
		await expect(s).toHaveAttribute('aria-valuenow', '360');
		await expect(s).toHaveAttribute('aria-valuemin', '200');
		await expect(s).toHaveAttribute('aria-valuemax', '640');
		const p = (await panel(h.page).boundingBox())!, b = (await s.boundingBox())!;
		expect(b.width).toBe(8);
		expect(b.x + b.width / 2).toBeCloseTo(p.x + p.width, 0); // centred on the inner edge
		expect(await panel(h.page).evaluate((e) => getComputedStyle(e).overflow)).toBe('visible');
		expect(await s.evaluate((e) => getComputedStyle(e).cursor)).toBe('col-resize');

		await s.focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('376px');
		await expect(s).toHaveAttribute('aria-valuenow', '376');
		expect(await pw(h.page)).toBe(376);
		await h.page.keyboard.press('Shift+ArrowRight');
		expect(await h.val('width')).toBe('456px');
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('440px');
		await h.page.keyboard.press('Shift+ArrowLeft');
		expect(await h.val('width')).toBe('360px');
		await h.page.keyboard.press('End');
		expect(await h.val('width')).toBe('640px');
		await h.page.keyboard.press('ArrowRight'); // clamps at the max
		expect(await h.val('width')).toBe('640px');
		await h.page.keyboard.press('Home');
		expect(await h.val('width')).toBe('200px');
		await h.page.keyboard.press('ArrowLeft'); // clamps at the min
		expect(await h.val('width')).toBe('200px');
		expect(await pw(h.page)).toBe(200);
		await h.page.keyboard.press('Tab'); // other keys are left alone
		await s.focus();
		await h.page.keyboard.press('Enter'); // back to the mount width, as given
		expect(await h.val('width')).toBe('360px');
		expect(await pw(h.page)).toBe(360);
		expect(h.errors).toEqual([]);
	});

	test('right panel: the separator is on the left edge and ArrowLeft grows it', async ({ h }) => {
		await wide(h);
		await mount(h, {}, { side: 'right' });
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		expect(b.x + b.width / 2).toBeCloseTo(p.x, 0);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('376px');
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('344px');
		const after = (await panel(h.page).boundingBox())!;
		expect(Math.round(after.x + after.width)).toBe(Math.round(p.x + p.width)); // the outer edge stays put
	});

	test('right to left: a left panel sits on the right, its separator on its left edge, and ArrowLeft grows it', async ({ h }) => {
		await wide(h);
		await mount(h, { appDir: 'rtl' });
		const app = (await h.page.getByTestId('app').boundingBox())!;
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		expect(Math.round(p.x + p.width)).toBe(Math.round(app.x + app.width));
		expect(b.x + b.width / 2).toBeCloseTo(p.x, 0);
		// the border follows the separator to the inner edge
		expect(await panel(h.page).evaluate((e) => [getComputedStyle(e).borderLeftWidth, getComputedStyle(e).borderRightWidth])).toEqual(['1px', '0px']);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('376px');
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('360px');
		await drag(h, -50); // dragging left grows it too
		expect(await h.val('width')).toBe('410px');
	});

	test('right to left: a right panel sits on the left and ArrowRight grows it', async ({ h }) => {
		await wide(h);
		await mount(h, { appDir: 'rtl' }, { side: 'right' });
		const app = (await h.page.getByTestId('app').boundingBox())!;
		const p = (await panel(h.page).boundingBox())!, b = (await sep(h.page).boundingBox())!;
		expect(Math.round(p.x)).toBe(Math.round(app.x));
		expect(b.x + b.width / 2).toBeCloseTo(p.x + p.width, 0);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe('376px');
	});

	test('dragging follows the pointer and clamps to minWidth and maxWidth; the text is not selected meanwhile', async ({ h }) => {
		await wide(h);
		await mount(h, { minWidth: 240, maxWidth: 500 });
		await drag(h, 100);
		expect(await h.val('width')).toBe('460px');
		expect(await pw(h.page)).toBe(460);
		await drag(h, 300);
		expect(await h.val('width')).toBe('500px');
		await drag(h, -600);
		expect(await h.val('width')).toBe('240px');
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '240');
		// a right panel grows when dragged left
		await mount(h, {}, { side: 'right' });
		const b = (await sep(h.page).boundingBox())!;
		await h.page.mouse.move(b.x + b.width / 2, b.y + 100);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width / 2 - 40, b.y + 100, { steps: 4 });
		expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('none');
		await h.page.mouse.up();
		expect(await h.page.evaluate(() => document.documentElement.style.userSelect)).toBe('');
		expect(await h.val('width')).toBe('400px');
	});

	test('never wider than the parent, by drag or End, even when maxWidth is larger', async ({ h }) => {
		await wide(h);
		await mount(h, { appWidth: 500, maxWidth: 2000 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuemax', '500');
		await sep(h.page).focus();
		await h.page.keyboard.press('End');
		expect(await h.val('width')).toBe('500px');
		expect(await pw(h.page)).toBe(500);
		await h.page.keyboard.press('Enter');
		await drag(h, 400);
		expect(await h.val('width')).toBe('500px');
	});

	test('bind:width both ways: a number stays a number, and a write from the app moves the edge', async ({ h }) => {
		await wide(h);
		await mount(h, { width: 300 });
		expect(await pw(h.page)).toBe(300);
		await sep(h.page).focus();
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('width')).toBe(316);
		await h.set('width', 250);
		expect(await pw(h.page)).toBe(250);
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '250');
		await h.set('width', '20rem');
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '320');
		await h.page.keyboard.press('ArrowLeft');
		expect(await h.val('width')).toBe('304px');
		await h.page.keyboard.press('Enter'); // the mount width, a number again
		expect(await h.val('width')).toBe(300);
	});

	test('relative lengths are measured: a percent width and a rem minWidth', async ({ h }) => {
		await wide(h);
		await mount(h, { width: '50%', minWidth: '10rem', appWidth: 800 });
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '400');
		await sep(h.page).focus();
		await h.page.keyboard.press('Home');
		expect(await h.val('width')).toBe('160px');
		await h.page.keyboard.press('Enter');
		expect(await h.val('width')).toBe('50%');
		expect(await pw(h.page)).toBe(400);
	});

	test('persist: restored on a remount; a number is stored bare; a bad stored value and broken storage are ignored; off without resizable', async ({ h }) => {
		const KEY = 'rp-width-437-remount';
		const stored = () => h.page.evaluate((k) => localStorage.getItem(k), KEY);
		await wide(h);
		await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		try {
			await mount(h, { persist: KEY });
			await expect.poll(stored).toBe('360px');
			await sep(h.page).focus();
			await h.page.keyboard.press('Shift+ArrowRight');
			await expect.poll(stored).toBe('440px');
			await h.reset();
			await mount(h, { persist: KEY });
			await expect.poll(() => pw(h.page)).toBe(440);
			expect(await h.val('width')).toBe('440px');
			// a number is stored bare and read back as a number
			await h.page.evaluate((k) => localStorage.setItem(k, '300'), KEY);
			await mount(h, { persist: KEY, width: 200 });
			await expect.poll(() => h.val('width')).toBe(300);
			await expect.poll(stored).toBe('300');
			// something that is not a plain length is ignored (and overwritten)
			await h.page.evaluate((k) => localStorage.setItem(k, '1px;}body{x:y'), KEY);
			await mount(h, { persist: KEY });
			await expect.poll(stored).toBe('360px');
			expect(await pw(h.page)).toBe(360);
			// a stored value equal to the prop changes nothing
			await mount(h, { persist: KEY });
			expect(await h.val('width')).toBe('360px');
			expect(await stored()).toBe('360px');
			// storage that throws: the panel still works, nothing is remembered
			await h.page.evaluate(() => { (window as any).__getItem = Storage.prototype.getItem; Storage.prototype.getItem = () => { throw new Error('denied'); }; });
			await mount(h, { persist: KEY });
			await sep(h.page).focus();
			await h.page.keyboard.press('ArrowRight');
			expect(await h.val('width')).toBe('376px');
		} finally {
			await h.page.evaluate(() => { if ((window as any).__getItem) Storage.prototype.getItem = (window as any).__getItem; delete (window as any).__getItem; });
		}
		// without resizable nothing is read or written
		await h.page.evaluate((k) => localStorage.removeItem(k), KEY);
		await h.mount('ResponsivePanel', {}, { props: { persist: KEY } });
		await h.settle();
		expect(await stored()).toBeNull();
	});

	test('persist: the width survives a real page reload', async ({ browser, h }) => {
		test.setTimeout(240_000); // a fresh page loads the whole harness, twice (slow on a cold dev server)
		await withFreshPage(browser, originOf(h), async (f) => {
			const KEY = 'rp-width-437';
			await f.page.setViewportSize({ width: 1100, height: 800 });
			await f.page.evaluate(() => localStorage.clear());
			await mount(f, { persist: KEY });
			await sep(f.page).focus();
			await f.page.keyboard.press('Shift+ArrowRight');
			await expect.poll(() => f.page.evaluate((k) => localStorage.getItem(k), KEY)).toBe('440px');
			await f.page.reload();
			await f.page.locator('#stage[data-ready="true"]').waitFor();
			await mount(f, { persist: KEY });
			await expect.poll(() => pw(f.page)).toBe(440);
			expect(await f.val('width')).toBe('440px');
			await expect(sep(f.page)).toHaveAttribute('aria-valuenow', '440');
		});
	});

	test('narrow: still a bottom sheet with its snaps and no separator; back at the side the separator returns', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 800 });
		await mount(h, {}, { snap: 1 });
		const b = (await panel(h.page).boundingBox())!;
		expect(Math.round(b.height)).toBe(400);
		expect(Math.round(b.width)).toBe(390);
		await expect(sep(h.page)).toHaveCount(0); // not displayed, so not in the accessibility tree or the tab order
		await expect(panel(h.page).locator('.edge')).toBeHidden();
		await expect(panel(h.page).locator('.edge')).not.toHaveAttribute('aria-valuenow');
		// even a scripted key or press on the hidden separator does nothing to a sheet
		await panel(h.page).locator('.edge').evaluate((e) => {
			e.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
			e.dispatchEvent(new PointerEvent('pointerdown', { button: 0, pointerId: 1, bubbles: true }));
		});
		expect(await h.val('width')).toBe('360px');
		await expect(panel(h.page)).not.toHaveAttribute('data-resizing');
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeVisible();
		expect(await panel(h.page).evaluate((e) => getComputedStyle(e).overflow)).toBe('hidden');
		await h.page.setViewportSize({ width: 1100, height: 800 });
		await expect(sep(h.page)).toBeVisible();
		await expect(sep(h.page)).toHaveAttribute('aria-valuenow', '360');
		await expect(h.page.getByRole('button', { name: 'Resize panel' })).toBeHidden();
	});

	test('translated label, an explicit handleLabel, and axe in light and dark', async ({ h }) => {
		await wide(h);
		await mount(h, {}, { labels: true });
		await expect(h.page.getByRole('separator', { name: 'Redimensionner le panneau' })).toBeVisible();
		await mount(h, { handleLabel: 'Resize layers' });
		await expect(h.page.getByRole('separator', { name: 'Resize layers' })).toBeVisible();
		await mount(h);
		await sep(h.page).focus();
		for (const t of ['light', 'dark'] as const) {
			await h.theme(t);
			expect(await h.axe()).toEqual([]);
		}
		await h.theme('system');
		expect(await h.audit()).toEqual([]);
	});

	test('coarse pointer: a 24px hit area centred on the edge, and the panel does not move', async ({ browser, h }) => {
		test.setTimeout(240_000); // a fresh page loads the whole harness
		await withFreshPage(browser, originOf(h), async (f) => {
			expect(await f.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
			await mount(f);
			const p = (await panel(f.page).boundingBox())!, b = (await sep(f.page).boundingBox())!;
			expect(b.width).toBe(24);
			expect(b.x + b.width / 2).toBeCloseTo(p.x + p.width, 0);
			expect(Math.round(p.width)).toBe(360);
			await f.page.touchscreen.tap(b.x + b.width / 2, b.y + 50); // a tap does not resize
			expect(await f.val('width')).toBe('360px');
		}, { hasTouch: true, isMobile: true, viewport: { width: 1100, height: 800 } });
	});

	test('two resizable panels on one page, left and right, each with its own persist key: no interference, restored on a remount, mirrored right to left', async ({ h }) => {
		const f = h;
		const clear = () => f.page.evaluate(() => ['rp-tools', 'rp-layers'].forEach((k) => localStorage.removeItem(k)));
		{
			await f.page.setViewportSize({ width: 1100, height: 800 });
			await clear();
			const both = (extra: Record<string, unknown> = {}) => f.mount('ResponsivePanel', {}, { props: { pair: true, resizable: true, persist: 'rp-tools', persist2: 'rp-layers', width2: '300px', ...extra }, bind: ['width2'] });
			const tools = f.page.getByRole('separator', { name: 'Resize tools' }), layers = f.page.getByRole('separator', { name: 'Resize layers' });
			const box = (name: string) => f.page.getByRole('region', { name }).boundingBox().then((b) => b!);
			await both();
			const app = (await f.page.getByTestId('app').boundingBox())!;
			// the right panel's separator is on its left edge, the left panel's on its right edge
			const l = await box('Tools'), r = await box('Layers');
			expect(Math.round(r.x + r.width)).toBe(Math.round(app.x + app.width));
			expect((await layers.boundingBox())!.x + 4).toBeCloseTo(r.x, 0);
			expect((await tools.boundingBox())!.x + 4).toBeCloseTo(l.x + l.width, 0);
			await expect(layers).toHaveAttribute('aria-valuenow', '300');

			await layers.focus();
			await f.page.keyboard.press('ArrowLeft'); // widens the right panel
			await f.page.keyboard.press('Shift+ArrowLeft');
			expect(await f.val('width2')).toBe('396px');
			expect(await f.val('width')).toBe('360px');
			expect(Math.round((await box('Tools')).width)).toBe(360);
			const r2 = await box('Layers');
			expect(Math.round(r2.width)).toBe(396);
			expect(Math.round(r2.x + r2.width)).toBe(Math.round(app.x + app.width)); // its outer edge stays on the row's edge
			// dragging the left panel moves only the left panel
			const t = (await tools.boundingBox())!;
			await f.page.mouse.move(t.x + t.width / 2, t.y + 100);
			await f.page.mouse.down();
			await f.page.mouse.move(t.x + t.width / 2 + 60, t.y + 100, { steps: 4 });
			await f.page.mouse.up();
			expect(await f.val('width')).toBe('420px');
			expect(await f.val('width2')).toBe('396px');
			await expect.poll(() => f.page.evaluate(() => [localStorage.getItem('rp-tools'), localStorage.getItem('rp-layers')])).toEqual(['420px', '396px']);
			// Enter resets each to its own mount width
			await layers.focus();
			await f.page.keyboard.press('Enter');
			expect(await f.val('width2')).toBe('300px');
			expect(await f.val('width')).toBe('420px');
			await f.page.keyboard.press('ArrowLeft');

			await f.reset();
			await both();
			await expect.poll(async () => [Math.round((await box('Tools')).width), Math.round((await box('Layers')).width)]).toEqual([420, 316]);
			expect(await f.val('width2')).toBe('316px');
			expect(await f.audit()).toEqual([]);
			expect(await f.axe()).toEqual([]);

			// right to left the row is mirrored: the right panel docks on the left, its separator on its right edge, and ArrowRight widens it
			await clear();
			await both({ appDir: 'rtl' });
			const rr = await box('Layers');
			expect(Math.round(rr.x)).toBe(Math.round(app.x));
			expect((await layers.boundingBox())!.x + 4).toBeCloseTo(rr.x + rr.width, 0);
			await layers.focus();
			await f.page.keyboard.press('ArrowRight');
			expect(await f.val('width2')).toBe('316px');
			await tools.focus();
			await f.page.keyboard.press('ArrowLeft'); // the left panel is on the right now: ArrowLeft widens it
			expect(await f.val('width')).toBe('376px');
			expect(await f.val('width2')).toBe('316px');
			await clear();
		}
	});
});
