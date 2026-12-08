import { test, expect } from './fixtures';
import { wanted } from './helpers';

// Drawer: non-modal docked mode (#88). Dialog: xl / full sizes and a width prop (#90).

const RESIZE = `(ev) => (s) => ev('resize', s)`;
const CLOSE = `(ev) => () => ev('close')`;
const DOCKED = { position: 'right', size: 'md', footer: false };

/** Make the stage a flex row (or column) holding the drawer plus a content sibling, like an app shell does. */
const shell = (h: any, dir: 'row' | 'column' = 'row', where: 'afterbegin' | 'beforeend' = 'afterbegin') =>
	h.page.evaluate(([d, w]: string[]) => {
		const s = document.getElementById('stage')!;
		s.style.cssText = `display:flex;flex-direction:${d};padding:0;width:900px;height:500px;`;
		s.insertAdjacentHTML(w as InsertPosition, '<div id="main" style="flex:1;min-width:0;min-height:0"><button id="outside">Outside</button></div>');
	}, [dir, where]);

const box = async (h: any, sel: string) => (await h.page.locator(sel).boundingBox())!;

if (wanted('Drawer')) {
	test.describe('Drawer docked', () => {
		test('is an in-flow complementary landmark, not a modal dialog', async ({ h }) => {
			await h.mount('Drawer', DOCKED, { props: { modal: false } });
			await shell(h);
			await expect(h.page.locator('dialog')).toHaveCount(0);
			const aside = h.page.getByRole('complementary', { name: 'Settings' });
			await expect(aside).toBeVisible();
			await expect(aside).toHaveJSProperty('tagName', 'ASIDE');
			await expect(h.stage.getByText('Drawer body')).toBeVisible();
			await h.page.waitForTimeout(250);
			// a flex sibling: the content gives up exactly the drawer's width, and the page stays interactive (no scrim, nothing inert)
			expect(Math.round((await box(h, 'aside')).width)).toBe(420);
			expect(Math.round((await box(h, '#main')).width)).toBe(900 - 420);
			await h.page.locator('#outside').click();
			await expect(h.page.locator('#outside')).toBeFocused();
			await expect(h.page.locator('#main')).not.toHaveAttribute('inert');
		});

		test('open binding collapses and restores it, and onclose fires from the close button', async ({ h }) => {
			await h.mount('Drawer', DOCKED, { props: { modal: false }, fns: { onclose: CLOSE } });
			await shell(h);
			await h.page.waitForTimeout(250);
			await h.stage.getByRole('button', { name: 'Close drawer' }).click();
			await expect.poll(() => h.val('open')).toBe(false);
			await expect.poll(async () => Math.round((await box(h, 'aside')).width)).toBe(0);
			await expect(h.page.locator('aside')).toHaveAttribute('inert', '');
			await expect(h.page.locator('aside')).toBeHidden();
			expect((await h.events('close')).length).toBe(1);
			expect(Math.round((await box(h, '#main')).width)).toBe(900);
			await h.set('open', true);
			await expect(h.page.locator('aside')).toBeVisible();
			await expect.poll(async () => Math.round((await box(h, 'aside')).width)).toBe(420);
		});

		test('Escape inside closes it; closeOnEscape false keeps it open; Escape outside does nothing', async ({ h }) => {
			await h.mount('Drawer', DOCKED, { props: { modal: false } });
			await shell(h);
			await h.page.locator('#outside').focus();
			await h.page.keyboard.press('Escape');
			expect(await h.val('open')).toBe(true);
			await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
			await h.page.keyboard.press('Escape');
			await expect.poll(() => h.val('open')).toBe(false);

			await h.mount('Drawer', DOCKED, { props: { modal: false, closeOnEscape: false } });
			await h.stage.getByRole('button', { name: 'Close drawer' }).focus();
			await h.page.keyboard.press('Escape');
			expect(await h.val('open')).toBe(true);
		});

		test('width, height and left/bottom positions', async ({ h }) => {
			await h.mount('Drawer', { ...DOCKED, position: 'left' }, { props: { modal: false, width: '300px' } });
			await shell(h, 'row', 'beforeend');
			await h.page.waitForTimeout(250);
			expect(Math.round((await box(h, 'aside')).width)).toBe(300);
			expect(Math.round((await box(h, 'aside')).x)).toBe(Math.round((await box(h, '#stage')).x));

			await h.mount('Drawer', { ...DOCKED, position: 'bottom' }, { props: { modal: false, height: '150px' } });
			await shell(h, 'column');
			await h.page.waitForTimeout(250);
			const b = await box(h, 'aside');
			expect(Math.round(b.height)).toBe(150);
			expect(Math.round(b.width)).toBe(900);
			expect(Math.round((await box(h, '#main')).height)).toBe(350);
			// the presets still apply without width/height
			await h.mount('Drawer', { ...DOCKED, size: 'sm', position: 'bottom' }, { props: { modal: false } });
			await shell(h, 'column');
			await h.page.waitForTimeout(250);
			expect(Math.round((await box(h, 'aside')).height)).toBe(220);
		});

		test('bottomBelow moves it to the bottom on a narrow viewport (number, string, and live resize)', async ({ h }) => {
			await h.mount('Drawer', DOCKED, { props: { modal: false, bottomBelow: 700 } });
			await expect(h.page.locator('aside')).toHaveAttribute('data-pos', 'right');
			await h.page.setViewportSize({ width: 600, height: 900 });
			await expect(h.page.locator('aside')).toHaveAttribute('data-pos', 'bottom');
			await h.page.setViewportSize({ width: 1100, height: 900 });
			await expect(h.page.locator('aside')).toHaveAttribute('data-pos', 'right');

			await h.mount('Drawer', DOCKED, { props: { modal: false, bottomBelow: '80rem' } }); // 1280px > the 1100px viewport
			await expect(h.page.locator('aside')).toHaveAttribute('data-pos', 'bottom');
			await h.mount('Drawer', DOCKED, { props: { modal: false, bottomBelow: '40rem' } });
			await expect(h.page.locator('aside')).toHaveAttribute('data-pos', 'right');
		});

		test('onresize reports the size as it opens, closes and when its width changes', async ({ h }) => {
			await h.mount('Drawer', DOCKED, { props: { modal: false }, fns: { onresize: RESIZE } });
			await shell(h);
			await expect.poll(async () => (await h.events('resize')).at(-1)?.args[0]).toMatchObject({ width: 420 });
			await h.stage.getByRole('button', { name: 'Close drawer' }).click();
			await expect.poll(async () => (await h.events('resize')).at(-1)?.args[0]).toMatchObject({ width: 0 });
		});

		test('modal stays the default; modal drawers take width and bottomBelow too', async ({ h }) => {
			await h.mount('Drawer', DOCKED);
			await expect(h.page.getByRole('dialog', { name: 'Settings' })).toBeVisible();
			await expect(h.page.locator('aside')).toHaveCount(0);
			await h.page.waitForTimeout(300);
			expect(Math.round((await box(h, 'dialog')).width)).toBe(420);
			await h.page.keyboard.press('Escape');
			await expect.poll(() => h.val('open')).toBe(false);
			await h.page.waitForTimeout(80);

			await h.mount('Drawer', DOCKED, { props: { width: '500px', bottomBelow: 1200 } });
			await expect(h.page.locator('dialog')).toHaveAttribute('data-pos', 'bottom');
			await h.mount('Drawer', DOCKED, { props: { width: '500px' } });
			await h.page.waitForTimeout(300);
			expect(Math.round((await box(h, 'dialog')).width)).toBe(500);
		});
	});
}

if (wanted('Dialog')) {
	test.describe('Dialog sizes', () => {
		// the layout viewport minus a vertical scrollbar (CI browsers draw one): the dialog's cap is relative to this, not to the window size
		const avail = async (h: any) => (await h.page.evaluate(() => document.documentElement.clientWidth)) - 32;
		const dims = async (h: any) => {
			// measure after the open animation (`pop`, which scales from 0.98) has ended, not after a fixed delay:
			// on a slow or busy runner 250ms was not enough and boxes came out at 98% of their size
			await h.page.locator('dialog[open]').evaluate((d: Element) => Promise.all(d.getAnimations({ subtree: true }).map((a) => a.finished)));
			const b = await box(h, 'dialog');
			return { w: Math.round(b.width), h: Math.round(b.height) };
		};

		test('xl is 1100px, capped to the viewport', async ({ h }) => {
			await h.mount('Dialog', { size: 'xl', footer: false, alert: false });
			expect((await dims(h)).w).toBe(await avail(h)); // a 16px margin each side of the viewport
			await h.page.setViewportSize({ width: 1400, height: 900 });
			expect((await dims(h)).w).toBe(1100);
			await h.page.setViewportSize({ width: 1100, height: 900 });
		});

		test('full fills the viewport minus margins in both directions', async ({ h }) => {
			await h.mount('Dialog', { size: 'full', footer: true, alert: false });
			const d = await dims(h);
			expect(d.w).toBe(await avail(h));
			expect(d.h).toBe(900 - 64);
			// the footer stays pinned to the bottom edge of the dialog
			const dlg = await box(h, 'dialog');
			const foot = await box(h, 'dialog footer');
			expect(Math.round(foot.y + foot.height)).toBe(Math.round(dlg.y + dlg.height) - 1);
		});

		test('width overrides the size, and stays capped to the viewport', async ({ h }) => {
			await h.mount('Dialog', { size: 'lg', footer: false, alert: false }, { props: { width: '900px' } });
			expect((await dims(h)).w).toBe(900);
			await h.mount('Dialog', { size: 'sm', footer: false, alert: false }, { props: { width: '50vw' } });
			expect((await dims(h)).w).toBe(550);
			await h.mount('Dialog', { size: 'full', footer: false, alert: false }, { props: { width: '600px' } });
			const d = await dims(h);
			expect(d).toEqual({ w: 600, h: 900 - 64 });
			await h.mount('Dialog', { size: 'md', footer: false, alert: false }, { props: { width: '5000px' } });
			expect((await dims(h)).w).toBe(await avail(h));
		});

		test('the internal --w override and a style attribute keep working', async ({ h }) => {
			await h.mount('Dialog', { size: 'md', footer: false, alert: false }, { props: { style: '--w: 640px' } });
			expect((await dims(h)).w).toBe(640);
			await h.mount('Dialog', { size: 'md', footer: false, alert: false }, { props: { style: 'color: red', width: '700px' } });
			expect((await dims(h)).w).toBe(700);
			await expect(h.page.locator('dialog')).toHaveCSS('color', 'rgb(255, 0, 0)');
		});
	});
}
