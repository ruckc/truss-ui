import type { Locator } from '@playwright/test';
import { test, expect, type Harness } from './fixtures';

// Lightbox and Gallery (#237). Every picture is a local data: URL.

const dlg = (h: Harness) => h.page.getByRole('dialog', { name: 'Image viewer' });
const open = async (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}) => {
	await h.mount('Lightbox', { count: 3, captions: true, ...combo }, { props });
	await h.stage.getByTestId('opener').click();
	await expect(dlg(h)).toBeVisible();
};
const pic = (h: Harness) => dlg(h).locator('img.pic');
/** The picture's zoom and offset, read from its computed transform. */
const view = (l: Locator) =>
	l.evaluate((el) => {
		const m = new DOMMatrix(getComputedStyle(el).transform);
		return { scale: +m.a.toFixed(3), x: Math.round(m.e), y: Math.round(m.f) };
	});
const scaleOf = async (h: Harness) => (await view(pic(h))).scale;
const stateText = (h: Harness) => h.stage.getByTestId('state');
const stageBox = async (h: Harness) => (await dlg(h).locator('.stage').boundingBox())!;
const swipe = async (h: Harness, dx: number, dy = 0) => {
	const b = await stageBox(h);
	const x = b.x + b.width / 2, y = b.y + b.height / 2;
	await h.page.mouse.move(x, y);
	await h.page.mouse.down();
	await h.page.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 });
	await h.page.mouse.move(x + dx, y + dy, { steps: 3 });
	await h.page.mouse.up();
};

test.describe('Lightbox', () => {
	test('is a named modal dialog that renders nothing while closed', async ({ h }) => {
		await h.mount('Lightbox', { count: 3, captions: true });
		await expect(h.stage.locator('dialog.tr-lightbox')).toHaveCount(1);
		await expect(h.stage.locator('dialog.tr-lightbox img')).toHaveCount(0);
		await expect(h.stage.locator('dialog.tr-lightbox')).toBeHidden();
		await h.stage.getByTestId('opener').click();
		await expect(dlg(h)).toBeVisible();
		expect(await dlg(h).evaluate((d: HTMLDialogElement) => d.matches(':modal'))).toBe(true);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await expect(dlg(h).getByText('Caption 1', { exact: true })).toBeVisible();
		await expect(dlg(h).getByText('1 / 3')).toBeVisible();
		await expect(dlg(h).getByRole('status')).toHaveText('Image 1 of 3: Caption 1');
		expect(await h.audit()).toEqual([]);
	});

	test('can start open at an index, and an alt falls back to the caption', async ({ h }) => {
		await h.mount('Lightbox', { count: 3, captions: true, open: true, start: 2 }, { props: { items: [{ src: 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==', caption: 'Only a caption' }, { src: 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==' }], index: 0 } });
		await expect(dlg(h)).toBeVisible();
		await expect(pic(h)).toHaveAttribute('alt', 'Only a caption');
		await dlg(h).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', '');
		await expect(dlg(h).locator('.cap')).toHaveText('');
		await expect(dlg(h).getByRole('status')).toHaveText('Image 2 of 2');
	});

	test('arrow keys, Home and End move between pictures; the ends hold unless it loops', async ({ h }) => {
		await open(h);
		await expect(dlg(h).getByRole('button', { name: 'Previous image' })).toBeDisabled();
		await dlg(h).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
		await expect(dlg(h).getByText('Caption 2', { exact: true })).toBeVisible();
		await expect(dlg(h).getByRole('status')).toHaveText('Image 2 of 3: Caption 2');
		await dlg(h).press('End');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 3');
		await expect(dlg(h).getByRole('button', { name: 'Next image' })).toBeDisabled();
		await dlg(h).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 3');
		await dlg(h).press('Home');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await dlg(h).press('ArrowLeft');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await dlg(h).getByRole('button', { name: 'Next image' }).click();
		await dlg(h).getByRole('button', { name: 'Previous image' }).click();
		await expect(stateText(h)).toHaveText('open:0');
		expect((await h.events('change')).map((e) => e.args[0])).toEqual([1, 2, 0, 1, 0]);
	});

	test('Home on the first picture and a stale close event change nothing', async ({ h }) => {
		await open(h);
		await dlg(h).press('Home');
		expect(await h.events('change')).toEqual([]);
		// a close that was queued before the viewer was reopened must not close it again
		await dlg(h).evaluate((d: HTMLDialogElement) => { d.close(); d.showModal(); });
		await h.settle(100);
		await expect(dlg(h)).toBeVisible();
		await expect(stateText(h)).toHaveText('open:0');
	});

	test('loop wraps around in both directions', async ({ h }) => {
		await open(h, {}, { loop: true });
		await dlg(h).press('ArrowLeft');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 3');
		await dlg(h).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await expect(dlg(h).getByRole('button', { name: 'Previous image' })).toBeEnabled();
	});

	test('a single picture has no counter and no previous or next buttons, and Home and End do nothing', async ({ h }) => {
		await open(h, { count: 1 });
		await expect(dlg(h).getByText('1 / 1')).toHaveCount(0);
		await expect(dlg(h).getByRole('button', { name: /Previous image|Next image/ })).toHaveCount(0);
		await dlg(h).press('End');
		await dlg(h).press('ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
	});

	test('Escape and the close button close it and focus returns to the opener', async ({ h }) => {
		await open(h);
		await expect(h.stage.getByTestId('opener')).not.toBeFocused();
		await dlg(h).press('Escape');
		await expect(dlg(h)).toBeHidden();
		await expect(h.stage.getByTestId('opener')).toBeFocused();
		await expect(stateText(h)).toHaveText('closed:0');
		await h.stage.getByTestId('opener').click();
		await dlg(h).getByRole('button', { name: 'Close viewer' }).click();
		await expect(dlg(h)).toBeHidden();
		await expect(h.stage.getByTestId('opener')).toBeFocused();
		await expect.poll(async () => (await h.events('close')).length).toBe(2);
	});

	test('onclose runs exactly once for every way of closing', async ({ h }) => {
		const closes = async () => (await h.events('close')).length;
		const settled = async (n: number) => { await expect.poll(closes).toBe(n); await h.settle(120); expect(await closes()).toBe(n); };
		await open(h);
		await dlg(h).press('Escape');
		await settled(1);
		await h.stage.getByTestId('opener').click();
		await dlg(h).getByRole('button', { name: 'Close viewer' }).click();
		await settled(2);
		await h.stage.getByTestId('opener').click();
		await swipe(h, 5, 220);
		await settled(3);
		await h.stage.getByTestId('opener').click();
		const b = await stageBox(h);
		await h.page.mouse.click(b.x + 4, b.y + 4);
		await settled(4);
		// the owner setting open = false from outside
		await h.mount('Lightbox', { count: 3, captions: true }, { bind: ['open'], props: { open: true } });
		await expect(dlg(h)).toBeVisible();
		await h.set('open', false);
		await expect(dlg(h)).toBeHidden();
		await settled(1);
	});

	test('a click on the empty stage closes it; a click on the picture does not', async ({ h }) => {
		await open(h);
		await pic(h).click();
		await expect(dlg(h)).toBeVisible();
		const b = await stageBox(h);
		await h.page.mouse.click(b.x + 4, b.y + 4);
		await expect(dlg(h)).toBeHidden();
	});

	test('+, - and 0 zoom; the zoom buttons follow the limits', async ({ h }) => {
		await open(h, {}, { maxZoom: 2 });
		const zoomIn = dlg(h).getByRole('button', { name: 'Zoom in' });
		const zoomOut = dlg(h).getByRole('button', { name: 'Zoom out' });
		await expect(zoomOut).toBeDisabled();
		await dlg(h).press('+');
		await expect.poll(() => scaleOf(h)).toBe(1.5);
		await zoomIn.click();
		await expect.poll(() => scaleOf(h)).toBe(2);
		await expect(zoomIn).toBeDisabled();
		await dlg(h).press('-');
		await expect.poll(() => scaleOf(h)).toBe(1.333);
		await zoomOut.click();
		await expect.poll(() => scaleOf(h)).toBe(1);
		await dlg(h).press('=');
		await dlg(h).press('_');
		await dlg(h).press('+');
		await dlg(h).press('0');
		await expect.poll(() => scaleOf(h)).toBe(1);
		await dlg(h).press('Control+ArrowRight');
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
	});

	test('a zoomed picture is panned with the arrow keys, which stop moving between pictures', async ({ h }) => {
		await open(h);
		await dlg(h).press('+');
		await dlg(h).press('+');
		await dlg(h).press('ArrowLeft');
		await expect.poll(() => view(pic(h)).then((v) => v.x)).toBeGreaterThan(0);
		await dlg(h).press('ArrowRight');
		await dlg(h).press('ArrowRight');
		await expect.poll(() => view(pic(h)).then((v) => v.x)).toBeLessThan(0);
		await dlg(h).press('ArrowUp');
		await expect.poll(() => view(pic(h)).then((v) => v.y)).toBeGreaterThan(0);
		await dlg(h).press('ArrowDown');
		await dlg(h).press('ArrowDown');
		await expect.poll(() => view(pic(h)).then((v) => v.y)).toBeLessThan(0);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		// vertical arrows do nothing at scale 1
		await dlg(h).press('0');
		await dlg(h).press('ArrowUp');
		await expect.poll(() => view(pic(h))).toEqual({ scale: 1, x: 0, y: 0 });
	});

	test('the wheel zooms about the pointer; double-click toggles zoom; a new picture starts unzoomed', async ({ h }) => {
		await open(h);
		const b = await stageBox(h);
		await h.page.mouse.move(b.x + b.width / 2 + 100, b.y + b.height / 2);
		await h.page.mouse.wheel(0, -300);
		await expect.poll(() => scaleOf(h)).toBeGreaterThan(1.5);
		expect((await view(pic(h))).x).toBeLessThan(0);
		await h.page.mouse.wheel(0, 3000);
		await expect.poll(() => scaleOf(h)).toBe(1);
		await pic(h).dblclick();
		await expect.poll(() => scaleOf(h)).toBe(2);
		await pic(h).dblclick();
		await expect.poll(() => scaleOf(h)).toBe(1);
		await pic(h).dblclick();
		await expect.poll(() => scaleOf(h)).toBe(2);
		await dlg(h).getByRole('button', { name: 'Next image' }).click();
		await expect.poll(() => scaleOf(h)).toBe(1);
	});

	test('a pinch gesture on a trackpad (the wheel with Control held) zooms more gently', async ({ h }) => {
		await open(h);
		const b = await stageBox(h);
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await h.page.keyboard.down('Control');
		await h.page.mouse.wheel(0, -100);
		await h.page.keyboard.up('Control');
		await expect.poll(() => scaleOf(h)).toBeGreaterThan(1.5);
		expect(await scaleOf(h)).toBeLessThan(3);
	});

	test('a pinch with two fingers zooms and one finger pans the zoomed picture', async ({ h }) => {
		await open(h);
		const b = await stageBox(h);
		const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
		const fire = (type: string, id: number, x: number, y: number) =>
			dlg(h).locator('.stage').evaluate((el, a) => el.dispatchEvent(new PointerEvent(a.type, { pointerId: a.id, pointerType: 'touch', clientX: a.x, clientY: a.y, button: 0, bubbles: true })), { type, id, x, y });
		await fire('pointerdown', 1, cx - 40, cy);
		await fire('pointerdown', 2, cx + 40, cy);
		for (const spread of [80, 120, 160]) {
			await fire('pointermove', 1, cx - spread, cy);
			await fire('pointermove', 2, cx + spread, cy);
		}
		await expect.poll(() => scaleOf(h)).toBeGreaterThan(1.8);
		await fire('pointerup', 1, cx - 160, cy);
		await fire('pointerup', 2, cx + 160, cy);
		const zoomed = await view(pic(h));
		// one finger drags the zoomed picture
		await fire('pointerdown', 3, cx, cy);
		await fire('pointermove', 3, cx + 30, cy + 20);
		await fire('pointermove', 3, cx + 60, cy + 40);
		await fire('pointerup', 3, cx + 60, cy + 40);
		await expect.poll(() => view(pic(h)).then((v) => v.x)).toBeGreaterThan(zoomed.x + 40);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
	});

	test('a pinch while unzoomed cancels the swipe and does not change the picture', async ({ h }) => {
		await open(h);
		const b = await stageBox(h);
		const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
		const fire = (type: string, id: number, x: number, y: number) =>
			dlg(h).locator('.stage').evaluate((el, a) => el.dispatchEvent(new PointerEvent(a.type, { pointerId: a.id, pointerType: 'touch', clientX: a.x, clientY: a.y, button: 0, bubbles: true })), { type, id, x, y });
		await fire('pointerdown', 1, cx, cy);
		await fire('pointermove', 1, cx - 30, cy);
		await fire('pointermove', 1, cx - 120, cy);
		await fire('pointerdown', 2, cx + 40, cy);
		await fire('pointermove', 2, cx + 60, cy);
		await fire('pointermove', 2, cx + 90, cy);
		await fire('pointerup', 2, cx + 90, cy);
		await fire('pointerup', 1, cx - 120, cy);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
	});

	test('a swipe moves to the next or previous picture; short drags and a swipe down behave', async ({ h }) => {
		await open(h);
		await swipe(h, -140);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
		await swipe(h, 140);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await swipe(h, -20);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await swipe(h, 10, -150);
		await expect(dlg(h)).toBeVisible();
		await swipe(h, 5, 80);
		await expect(dlg(h)).toBeVisible();
		await expect.poll(() => view(pic(h))).toEqual({ scale: 1, x: 0, y: 0 });
		await swipe(h, 5, 220);
		await expect(dlg(h)).toBeHidden();
		await expect(stateText(h)).toHaveText('closed:0');
	});

	test('dragging a zoomed picture pans it instead of moving on; a cancelled drag or a right click does nothing', async ({ h }) => {
		await open(h);
		await dlg(h).press('+');
		await dlg(h).press('+');
		await swipe(h, -90, 0);
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		await expect.poll(() => view(pic(h)).then((v) => v.x)).toBeLessThan(0);
		await dlg(h).press('0');
		const b = await stageBox(h);
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await h.page.mouse.down({ button: 'right' });
		await h.page.mouse.move(b.x + b.width / 2 - 150, b.y + b.height / 2, { steps: 3 });
		await h.page.mouse.up({ button: 'right' });
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
		// a pointercancel mid-swipe drops the gesture
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width / 2 - 100, b.y + b.height / 2, { steps: 3 });
		await dlg(h).locator('.stage').evaluate((el) => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 1, bubbles: true })));
		await h.page.mouse.up();
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 1');
	});

	test('zoomable off hides the zoom buttons and ignores keys, wheel, double-click and pinch', async ({ h }) => {
		await open(h, {}, { zoomable: false });
		await expect(dlg(h).getByRole('button', { name: /Zoom/ })).toHaveCount(0);
		await dlg(h).press('+');
		const b = await stageBox(h);
		await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
		await h.page.mouse.wheel(0, -400);
		await pic(h).dblclick();
		expect(await view(pic(h))).toEqual({ scale: 1, x: 0, y: 0 });
		const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
		const fire = (type: string, id: number, x: number) =>
			dlg(h).locator('.stage').evaluate((el, a) => el.dispatchEvent(new PointerEvent(a.type, { pointerId: a.id, pointerType: 'touch', clientX: a.x, clientY: a.y, button: 0, bubbles: true })), { type, id, x, y: cy });
		await fire('pointerdown', 1, cx - 40);
		await fire('pointerdown', 2, cx + 40);
		await fire('pointermove', 1, cx - 120);
		await fire('pointermove', 2, cx + 120);
		await fire('pointerup', 1, cx - 120);
		await fire('pointerup', 2, cx + 120);
		expect(await view(pic(h))).toEqual({ scale: 1, x: 0, y: 0 });
	});

	test('an empty list opens to an empty dialog, and the owner can close it', async ({ h }) => {
		await h.mount('Lightbox', { count: 0 });
		await h.stage.getByTestId('opener').click();
		await expect(h.stage.locator('dialog.tr-lightbox img')).toHaveCount(0);
		await h.page.keyboard.press('Escape');
		await expect(stateText(h)).toHaveText('closed:0');
	});

	test('an index past the end shows the last picture', async ({ h }) => {
		await h.mount('Lightbox', { count: 2, open: true, start: 0 }, { props: { index: 9 } });
		await expect(pic(h)).toHaveAttribute('alt', 'Picture 2');
	});

	test('works in the dark theme with no violations', async ({ h }) => {
		await h.theme('dark');
		await open(h);
		expect(await h.audit()).toEqual([]);
		await h.theme('light');
		expect(await h.audit()).toEqual([]);
	});
});

test.describe('Gallery', () => {
	const thumbs = (h: Harness) => h.stage.getByRole('list', { name: 'Trip photos' }).getByRole('button');
	const viewer = (h: Harness) => h.page.getByRole('dialog', { name: 'Trip photos, image viewer' });

	test('renders one named thumbnail button per picture, with captions when asked', async ({ h }) => {
		await h.mount('Gallery', { count: 4, captions: true, ratio: 1.5, loop: false, zoomable: true, columns: '6rem' });
		await expect(thumbs(h)).toHaveCount(4);
		await expect(thumbs(h).first()).toHaveAccessibleName('Picture 1');
		await expect(h.stage.getByText('Caption 3', { exact: true })).toBeVisible();
		const box = await thumbs(h).first().boundingBox();
		expect(box!.width / box!.height).toBeCloseTo(1.5, 1);
		expect(await h.audit()).toEqual([]);
	});

	test('a thumbnail opens the viewer at that picture; closing returns focus to it', async ({ h }) => {
		await h.mount('Gallery', { count: 4, captions: false, ratio: 1, loop: false, zoomable: true });
		await thumbs(h).nth(2).click();
		await expect(viewer(h)).toBeVisible();
		await expect(viewer(h).locator('img.pic')).toHaveAttribute('alt', 'Picture 3');
		expect(await h.val('open')).toBe(true);
		await viewer(h).press('ArrowRight');
		await expect(viewer(h).locator('img.pic')).toHaveAttribute('alt', 'Picture 4');
		await viewer(h).press('Escape');
		await expect(viewer(h)).toBeHidden();
		await expect(thumbs(h).nth(2)).toBeFocused();
		await expect.poll(() => h.val('open')).toBe(false);
		await thumbs(h).first().click();
		await expect(viewer(h).locator('img.pic')).toHaveAttribute('alt', 'Picture 1');
	});

	test('the owner can open the viewer without a thumbnail, and closing it leaves focus alone', async ({ h }) => {
		await h.mount('Gallery', { count: 3, captions: false, ratio: 1, loop: false, zoomable: true });
		await h.set('open', true);
		await expect(viewer(h)).toBeVisible();
		await viewer(h).press('Escape');
		await expect(viewer(h)).toBeHidden();
		await expect.poll(() => h.val('open')).toBe(false);
	});

	test('names fall back to the caption, then to a number; a thumb URL feeds the grid', async ({ h }) => {
		const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
		await h.mount('Gallery', { count: 1 }, { props: { items: [{ src: gif, caption: 'Sunset', thumb: gif }, { src: gif }, { src: gif, alt: 'Named' }], label: 'Trip photos' } });
		await expect(thumbs(h).nth(0)).toHaveAccessibleName('Sunset');
		await expect(thumbs(h).nth(1)).toHaveAccessibleName('Image 2');
		await expect(thumbs(h).nth(2)).toHaveAccessibleName('Named');
	});
});
