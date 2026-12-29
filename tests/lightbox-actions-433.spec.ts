import type { CDPSession } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// #433: per-picture actions in the Lightbox bar and on Gallery thumbnails, a list that shrinks while the viewer is open, and stable item keys.

const THEMES = ['classic', 'architectural', 'expressive', 'tactile'];

/** Emulates a touch screen (coarse pointer) for the duration of `fn`. */
async function coarse(h: Harness, fn: () => Promise<void>) {
	const cdp: CDPSession = await h.page.context().newCDPSession(h.page);
	await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
	await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }] });
	try {
		await expect.poll(() => h.page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
		await fn();
	} finally {
		await cdp.send('Emulation.setEmulatedMedia', { features: [] });
		await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
		await cdp.detach();
	}
}

test.describe('Lightbox actions', () => {
	const dlg = (h: Harness) => h.page.getByRole('dialog', { name: 'Image viewer' });
	const pic = (h: Harness) => dlg(h).locator('img.pic');
	const stateText = (h: Harness) => h.stage.getByTestId('state');
	const more = (h: Harness) => dlg(h).getByRole('button', { name: 'More actions' });
	const menu = (h: Harness) => h.page.getByRole('menu', { name: 'More actions' });
	const open = async (h: Harness, props: Record<string, unknown> = {}, bind: string[] = []) => {
		await h.mount('LightboxActions', {}, { props, bind });
		await h.stage.getByTestId('opener').click();
		await expect(dlg(h)).toBeVisible();
	};
	const scale = (h: Harness) => pic(h).evaluate((el) => +new DOMMatrix(getComputedStyle(el).transform).a.toFixed(3));

	test('render in the bar before zoom and close, act on the shown picture, and Tab reaches them', async ({ h }) => {
		await open(h);
		const names = await dlg(h).locator('.bar button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')));
		expect(names).toEqual(['Download', 'More actions', 'Zoom out', 'Zoom in', 'Close viewer']);
		// the viewer opens with focus on its own first control, not on an action, so the arrow keys page at once; Shift+Tab reaches the actions
		await expect(dlg(h).getByRole('button', { name: 'Zoom in' })).toBeFocused();
		await h.page.keyboard.press('Shift+Tab');
		await expect(more(h)).toBeFocused();
		await h.page.keyboard.press('Shift+Tab');
		await expect(dlg(h).getByRole('button', { name: 'Download' })).toBeFocused();
		await h.page.keyboard.press('Tab');
		await expect(more(h)).toBeFocused();
		await dlg(h).getByRole('button', { name: 'Download' }).click();
		await dlg(h).getByRole('button', { name: 'Zoom in' }).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
		await dlg(h).getByRole('button', { name: 'Download' }).click();
		expect((await h.events('download')).map((e) => e.args)).toEqual([['Picture 1', 0], ['Picture 2', 1]]);
		// icon-only actions get their name as a tooltip
		await h.page.mouse.move(0, 0);
		await dlg(h).getByRole('button', { name: 'Download' }).hover();
		await expect(dlg(h).locator('.tr-tip, [role=tooltip]').first()).toContainText('Download');
	});

	test("the viewer's keys do nothing while focus is in an action or in the menu it opened; Escape there closes only the menu", async ({ h }) => {
		await open(h);
		const download = dlg(h).getByRole('button', { name: 'Download' });
		await download.focus();
		for (const k of ['ArrowRight', 'End', '+', 'ArrowLeft']) await h.page.keyboard.press(k);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		expect(await scale(h)).toBe(1);
		await more(h).focus();
		await h.page.keyboard.press('Enter');
		await expect(menu(h)).toBeVisible();
		await expect(menu(h).getByRole('menuitem', { name: 'Edit caption' })).toBeFocused();
		for (const k of ['ArrowDown', 'ArrowRight', 'ArrowLeft', 'End', 'Home', '+']) await h.page.keyboard.press(k);
		await expect(menu(h)).toBeVisible();
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		expect(await scale(h)).toBe(1);
		await h.page.keyboard.press('Escape');
		await expect(menu(h)).toBeHidden();
		await h.settle(150);
		await expect(dlg(h)).toBeVisible();
		await expect(more(h)).toBeFocused();
		await expect(stateText(h)).toHaveText('open:0:3');
		// on a plain action (no menu open) Escape closes the viewer as anywhere else in it
		await h.page.keyboard.press('Escape');
		await expect(dlg(h)).toBeHidden();
		await expect(h.stage.getByTestId('opener')).toBeFocused();
	});

	test('a menu item acts on the shown picture', async ({ h }) => {
		await open(h);
		await dlg(h).press('End');
		await more(h).click();
		await menu(h).getByRole('menuitem', { name: 'Edit caption' }).click();
		expect((await h.events('edit')).map((e) => e.args)).toEqual([['Picture 3', 2]]);
		await expect(dlg(h)).toBeVisible();
	});

	test('deleting the last picture shown clamps the index and announces it; deleting the only one left closes the viewer', async ({ h }) => {
		await open(h);
		await dlg(h).press('End');
		await more(h).click();
		await menu(h).getByRole('menuitem', { name: 'Delete' }).click();
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
		await expect(stateText(h)).toHaveText('open:1:2');
		await expect(dlg(h).getByRole('status')).toHaveText('Image 2 of 2: Caption 2');
		await expect(dlg(h).getByText('2 / 2')).toBeVisible();
		await expect(more(h)).toBeFocused();
		await more(h).click();
		await menu(h).getByRole('menuitem', { name: 'Delete' }).click();
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await expect(dlg(h).getByRole('status')).toHaveText('Image 1 of 1: Caption 1');
		await expect(dlg(h).getByText('1 / 1')).toHaveCount(0);
		await expect(more(h)).toBeFocused();
		await more(h).click();
		await menu(h).getByRole('menuitem', { name: 'Delete' }).click();
		await expect(dlg(h)).toBeHidden();
		await expect(stateText(h)).toHaveText('closed:0:0');
		await expect(h.stage.getByTestId('opener')).toBeFocused();
		await expect.poll(async () => (await h.events('close')).length).toBe(1);
		expect((await h.events('remove')).map((e) => e.args[0])).toEqual(['Picture 3', 'Picture 2', 'Picture 1']);
	});

	test('deleting a picture in the middle shows the next one at the same index, unzoomed', async ({ h }) => {
		await open(h);
		await dlg(h).press('+');
		await expect.poll(() => scale(h)).toBe(1.5);
		await more(h).click();
		await menu(h).getByRole('menuitem', { name: 'Delete' }).click();
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
		await expect(stateText(h)).toHaveText('open:0:2');
		await expect(dlg(h).getByRole('status')).toHaveText('Image 1 of 2: Caption 2');
		await expect.poll(() => scale(h)).toBe(1);
	});

	test('focus on a control that goes away moves to the first action, or to the close button when there are none', async ({ h }) => {
		await open(h, { count: 2 }, ['count']);
		await dlg(h).getByRole('button', { name: 'Next image' }).focus();
		await h.set('count', 1);
		await expect(dlg(h).getByRole('button', { name: 'Next image' })).toHaveCount(0);
		await expect(dlg(h).getByRole('button', { name: 'Download' })).toBeFocused();
		await expect(dlg(h).getByRole('status')).toHaveText('Image 1 of 1: Caption 1');
		// the owner emptying the list closes the viewer and focus goes back to what opened it
		await h.set('count', 0);
		await expect(dlg(h)).toBeHidden();
		await expect(h.stage.getByTestId('opener')).toBeFocused();

		await open(h, { count: 3, actions: false }, ['count']);
		await expect(dlg(h).getByRole('button', { name: 'Zoom in' })).toBeFocused();
		await dlg(h).press('End');
		await dlg(h).getByRole('button', { name: 'Previous image' }).focus();
		await h.set('count', 1);
		await expect(dlg(h).getByRole('button', { name: 'Close viewer' })).toBeFocused();
		await expect(stateText(h)).toHaveText('open:0:1');
		// a list that grows again changes nothing else
		await h.set('count', 3);
		await expect(dlg(h).getByRole('status')).toHaveText('Image 1 of 3: Caption 1');
		await expect(dlg(h).getByRole('button', { name: 'Close viewer' })).toBeFocused();
	});

	test('a bound index set out of range is pulled back to the last picture', async ({ h }) => {
		await open(h, {}, ['index']);
		await h.set('index', 7);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 3');
		await expect(stateText(h)).toHaveText('open:2:3');
		await h.set('index', -4);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await expect(stateText(h)).toHaveText('open:0:3');
	});

	for (const theme of THEMES)
		test(`the actions are legible on the viewer's bar, menu open too, light and dark (${theme})`, async ({ h }) => {
			await h.trussTheme(theme);
			for (const mode of ['light', 'dark'] as const) {
				await h.theme(mode);
				await open(h);
				await dlg(h).getByRole('button', { name: 'Download' }).hover();
				expect(await h.axe()).toEqual([]);
				await more(h).click();
				await expect(menu(h)).toBeVisible();
				expect(await h.axe()).toEqual([]);
				expect(await h.audit()).toEqual([]);
				await h.page.keyboard.press('Escape');
				await expect(menu(h)).toBeHidden();
			}
		});
});

test.describe('Gallery actions and keys', () => {
	const list = (h: Harness) => h.stage.getByRole('list', { name: 'Trip photos' });
	const thumb = (h: Harness, name: string) => list(h).getByRole('button', { name, exact: true });
	const actionsFor = (h: Harness, name: string) => list(h).getByRole('button', { name: `Actions for ${name}` });
	const menuFor = (h: Harness, name: string) => h.page.getByRole('menu', { name: `Actions for ${name}` });
	const viewer = (h: Harness) => h.page.getByRole('dialog', { name: 'Trip photos, image viewer' });
	const stateText = (h: Harness) => h.stage.getByTestId('state');
	const opacity = (h: Harness, name: string) => actionsFor(h, name).evaluate((b) => +getComputedStyle(b.closest('.ia')!).opacity);

	test('the overlay sits beside the thumbnail button, not inside it, and shows on hover and on keyboard focus', async ({ h }) => {
		await h.mount('GalleryActions', {});
		await expect(list(h).locator('button.th')).toHaveCount(4);
		await expect(list(h).locator('button button, button [role="button"], button a')).toHaveCount(0);
		await expect(list(h).locator('li').first().getByRole('button')).toHaveCount(2);
		await h.page.mouse.move(0, 0);
		await expect.poll(() => opacity(h, 'Picture 2')).toBe(0);
		await thumb(h, 'Picture 2').hover();
		await expect.poll(() => opacity(h, 'Picture 2')).toBe(1);
		await expect.poll(() => opacity(h, 'Picture 3')).toBe(0);
		await h.page.mouse.move(0, 0);
		await expect.poll(() => opacity(h, 'Picture 2')).toBe(0);
		// keyboard: the thumbnail, then its actions, are tab stops; focus on either shows them
		await thumb(h, 'Picture 1').focus();
		await expect.poll(() => opacity(h, 'Picture 1')).toBe(1);
		await h.page.keyboard.press('Tab');
		await expect(actionsFor(h, 'Picture 1')).toBeFocused();
		await expect.poll(() => opacity(h, 'Picture 1')).toBe(1);
		await h.page.keyboard.press('Tab');
		await expect(thumb(h, 'Picture 2')).toBeFocused();
		await expect.poll(() => opacity(h, 'Picture 1')).toBe(0);
		expect(await h.audit()).toEqual([]);
	});

	test('with a coarse pointer the overlay is always shown', async ({ h }) => {
		await h.mount('GalleryActions', {});
		await coarse(h, async () => {
			for (const n of [1, 2, 3, 4]) await expect.poll(() => opacity(h, `Picture ${n}`)).toBe(1);
		});
	});

	test('pressing an action, by pointer or by key, never opens the viewer', async ({ h }) => {
		await h.mount('GalleryActions', {});
		await thumb(h, 'Picture 3').hover();
		await actionsFor(h, 'Picture 3').click();
		await expect(menuFor(h, 'Picture 3')).toBeVisible();
		await menuFor(h, 'Picture 3').getByRole('menuitem', { name: 'Download' }).click();
		expect((await h.events('download')).map((e) => e.args)).toEqual([['Picture 3', 2]]);
		await actionsFor(h, 'Picture 3').focus();
		await h.page.keyboard.press('Enter');
		await expect(menuFor(h, 'Picture 3')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(menuFor(h, 'Picture 3')).toBeHidden();
		await h.page.keyboard.press('Space');
		await expect(menuFor(h, 'Picture 3')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await h.settle(100);
		await expect(viewer(h)).toBeHidden();
		await expect(stateText(h)).toHaveText('closed:0:4');
	});

	test("removing one item leaves the other thumbnails' img elements in place (keyed by id)", async ({ h }) => {
		await h.mount('GalleryActions', {});
		await list(h).locator('img').evaluateAll((imgs) => imgs.forEach((img, i) => ((img as any).__mark = i + 1)));
		await thumb(h, 'Picture 2').hover();
		await actionsFor(h, 'Picture 2').click();
		await menuFor(h, 'Picture 2').getByRole('menuitem', { name: 'Delete' }).click();
		await expect(list(h).locator('button.th')).toHaveCount(3);
		expect(await list(h).locator('button.th').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')))).toEqual(['Picture 1', 'Picture 3', 'Picture 4']);
		expect(await list(h).locator('img').evaluateAll((imgs) => imgs.map((img) => (img as any).__mark))).toEqual([1, 3, 4]);
		// the index each snippet gets follows the new positions
		await thumb(h, 'Picture 4').hover();
		await actionsFor(h, 'Picture 4').click();
		await menuFor(h, 'Picture 4').getByRole('menuitem', { name: 'Download' }).click();
		expect((await h.events('download')).map((e) => e.args)).toEqual([['Picture 4', 2]]);
	});

	test('without ids the thumbnails are keyed by position, and removing one still works', async ({ h }) => {
		await h.mount('GalleryActions', { ids: false });
		await thumb(h, 'Picture 1').hover();
		await actionsFor(h, 'Picture 1').click();
		await menuFor(h, 'Picture 1').getByRole('menuitem', { name: 'Delete' }).click();
		expect(await list(h).locator('button.th').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label')))).toEqual(['Picture 2', 'Picture 3', 'Picture 4']);
		expect(await list(h).locator('img').evaluateAll((imgs) => imgs.map((img) => (img as HTMLImageElement).src.includes('%3E2%3C')))).toEqual([true, false, false]);
	});

	test("the viewer carries lightboxActions; deleting there updates the grid, and closing focuses the last picture seen's thumbnail", async ({ h }) => {
		await h.mount('GalleryActions', {});
		await thumb(h, 'Picture 2').click();
		await expect(viewer(h)).toBeVisible();
		const del = viewer(h).getByTestId('delete');
		await expect(del).toHaveAccessibleName('Delete Picture 2');
		await del.click();
		await expect(viewer(h).locator('img.pic')).toHaveAttribute('alt', 'Picture 3');
		await expect(del).toHaveAccessibleName('Delete Picture 3');
		// the button that was pressed is still there, so focus stays on it
		await expect(del).toBeFocused();
		await expect(list(h).locator('button.th')).toHaveCount(3);
		await expect(stateText(h)).toHaveText('open:1:3');
		await viewer(h).press('Escape');
		await expect(viewer(h)).toBeHidden();
		// the thumbnail that opened the viewer is gone: focus goes to the one of the picture last shown
		await expect(thumb(h, 'Picture 3')).toBeFocused();
		// a thumbnail that is still there gets focus back as before
		await thumb(h, 'Picture 4').click();
		await viewer(h).locator('.stage').press('ArrowLeft');
		await viewer(h).press('Escape');
		await expect(thumb(h, 'Picture 4')).toBeFocused();
	});

	test('deleting every picture from the viewer closes it', async ({ h }) => {
		await h.mount('GalleryActions', { count: 2 });
		await thumb(h, 'Picture 1').click();
		await viewer(h).getByTestId('delete').click();
		await viewer(h).getByTestId('delete').click();
		await expect(viewer(h)).toBeHidden();
		await expect(stateText(h)).toHaveText('closed:0:0');
		await expect(list(h).locator('li')).toHaveCount(0);
	});

	test('no axe violations with the overlays showing and in the viewer, light and dark', async ({ h }) => {
		for (const mode of ['light', 'dark'] as const) {
			await h.theme(mode);
			await h.mount('GalleryActions', {});
			await coarse(h, async () => {
				await expect.poll(() => opacity(h, 'Picture 1')).toBe(1);
				expect(await h.axe()).toEqual([]);
			});
			await thumb(h, 'Picture 1').click();
			await expect(viewer(h)).toBeVisible();
			expect(await h.axe()).toEqual([]);
			await viewer(h).press('Escape');
		}
	});
});
