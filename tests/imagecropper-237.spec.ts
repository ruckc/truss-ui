import { test, expect, type Harness } from './fixtures';

// ImageCropper (#237). The picture is a 200x100 data: URL with four solid quadrants; nothing is fetched.

const GIF = 'R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, width?: number) =>
	h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, ...combo }, { props, width });
const box = (h: Harness) => h.stage.getByRole('group', { name: 'Crop area' });
const handle = (h: Harness, which: string) => box(h).locator(`[data-h="${which}"]`);
const value = async (h: Harness) => (await h.val('value')) as { x: number; y: number; width: number; height: number };
const status = (h: Harness) => h.stage.getByRole('status');
const ready = async (h: Harness) => {
	await expect(box(h)).toBeVisible();
	await expect.poll(() => h.val('value')).toBeTruthy();
};
const center = async (l: ReturnType<typeof box>) => {
	const b = (await l.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const dragBy = async (h: Harness, from: { x: number; y: number }, dx: number, dy: number) => {
	await h.page.mouse.move(from.x, from.y);
	await h.page.mouse.down();
	await h.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 2 });
	await h.page.mouse.move(from.x + dx, from.y + dy, { steps: 2 });
	await h.page.mouse.up();
};
const crops = async (h: Harness) => (await h.events('crop')).map((e) => e.args[0] as any);

test.describe('ImageCropper', () => {
	test('shows a centred crop box over the picture, with ratio presets and actions', async ({ h }) => {
		await mount(h);
		await ready(h);
		expect(await value(h)).toEqual({ x: 20, y: 10, width: 160, height: 80 });
		await expect(box(h)).toHaveAttribute('aria-roledescription', 'crop box');
		await expect(box(h)).toHaveAttribute('tabindex', '0');
		await expect(h.stage.getByRole('radiogroup', { name: 'Aspect ratio' }).getByRole('radio')).toHaveCount(4);
		await expect(h.stage.getByRole('button', { name: 'Crop' })).toBeEnabled();
		await expect(h.stage.getByRole('button', { name: 'Reset' })).toBeEnabled();
		expect(await h.audit()).toEqual([]);
		await h.theme('dark');
		expect(await h.audit()).toEqual([]);
	});

	test('dragging the box moves it and stops at the image edges', async ({ h }) => {
		await mount(h);
		await ready(h);
		const c = await center(box(h));
		await dragBy(h, c, 10, 5);
		expect(await value(h)).toEqual({ x: 30, y: 15, width: 160, height: 80 });
		await dragBy(h, await center(box(h)), 300, 300);
		expect(await value(h)).toEqual({ x: 40, y: 20, width: 160, height: 80 });
		await dragBy(h, await center(box(h)), -300, -300);
		expect(await value(h)).toEqual({ x: 0, y: 0, width: 160, height: 80 });
	});

	test('dragging a handle resizes the box from that side', async ({ h }) => {
		await mount(h);
		await ready(h);
		await dragBy(h, await center(handle(h, 'e')), 10, 0);
		expect(await value(h)).toEqual({ x: 20, y: 10, width: 170, height: 80 });
		await dragBy(h, await center(handle(h, 'nw')), 10, 10);
		expect(await value(h)).toEqual({ x: 30, y: 20, width: 160, height: 70 });
		await dragBy(h, await center(handle(h, 'n')), 0, 10);
		expect(await value(h)).toEqual({ x: 30, y: 30, width: 160, height: 60 });
	});

	test('a ratio preset reshapes the box and every resize keeps the ratio', async ({ h }) => {
		await mount(h);
		await ready(h);
		await h.stage.getByRole('radio', { name: '1:1' }).click();
		expect(await h.val('aspect')).toBe(1);
		let v = await value(h);
		expect(v.width).toBeCloseTo(v.height, 6);
		await dragBy(h, await center(handle(h, 'se')), -10, 0);
		v = await value(h);
		expect(v.width).toBeCloseTo(v.height, 6);
		await h.stage.getByRole('radio', { name: '16:9' }).click();
		v = await value(h);
		expect(v.width / v.height).toBeCloseTo(16 / 9, 6);
		await h.stage.getByRole('radio', { name: 'Free' }).click();
		expect(await h.val('aspect')).toBeUndefined();
		// a ratio set by the owner reshapes it too
		await h.set('aspect', 2);
		await expect.poll(async () => { const w = await value(h); return +(w.width / w.height).toFixed(3); }).toBe(2);
	});

	test('starts with a ratio when one is given', async ({ h }) => {
		await mount(h, { aspect: 1 });
		await ready(h);
		expect(await value(h)).toEqual({ x: 60, y: 10, width: 80, height: 80 });
		await expect(h.stage.getByRole('radio', { name: '1:1' })).toBeChecked();
	});

	test('arrow keys move the box, Shift resizes it, plus and minus scale it, and the new size is announced', async ({ h }) => {
		await mount(h);
		await ready(h);
		await box(h).focus();
		await box(h).press('ArrowRight');
		expect(await value(h)).toEqual({ x: 22, y: 10, width: 160, height: 80 });
		await expect(status(h)).toHaveText('160 by 80 pixels, from 22, 10');
		await box(h).press('ArrowDown');
		await box(h).press('ArrowLeft');
		await box(h).press('ArrowUp');
		expect(await value(h)).toEqual({ x: 20, y: 10, width: 160, height: 80 });
		await box(h).press('Shift+ArrowRight');
		await box(h).press('Shift+ArrowDown');
		expect(await value(h)).toEqual({ x: 20, y: 10, width: 162, height: 82 });
		await box(h).press('Shift+ArrowLeft');
		await box(h).press('Shift+ArrowUp');
		expect(await value(h)).toEqual({ x: 20, y: 10, width: 160, height: 80 });
		await box(h).press('-');
		const small = await value(h);
		expect(small.width).toBeCloseTo(160 / 1.1, 6);
		await box(h).press('_');
		await box(h).press('+');
		await box(h).press('=');
		expect((await value(h)).width).toBeGreaterThan(small.width);
		await box(h).press('Control+ArrowRight');
		await box(h).press('x');
		await expect(box(h)).toBeFocused();
	});

	test('the keyboard keeps a ratio too', async ({ h }) => {
		await mount(h, { aspect: 2 });
		await ready(h);
		await box(h).focus();
		await box(h).press('Shift+ArrowDown');
		await box(h).press('Shift+ArrowRight');
		const v = await value(h);
		expect(v.width / v.height).toBeCloseTo(2, 6);
	});

	test('Crop hands over the canvas and Blob of exactly the boxed pixels', async ({ h }) => {
		await mount(h);
		await ready(h);
		await h.stage.getByRole('button', { name: 'Crop' }).click();
		// the Blob is encoded off the main thread, and a busy runner can take more than the default 5s to hand it back
		await expect.poll(async () => (await crops(h)).length, { timeout: 15_000 }).toBe(1);
		const [r] = await crops(h);
		expect(r).toMatchObject({ w: 160, h: 80, rect: { x: 20, y: 10, width: 160, height: 80 }, type: 'image/png', px: [255, 0, 0, 255] });
		expect(r.size).toBeGreaterThan(50);
	});

	test('the crop follows where the box sits, and the Blob type is the one asked for', async ({ h }) => {
		await mount(h, {}, { value: { x: 150, y: 70, width: 40, height: 20 }, type: 'image/jpeg', quality: 0.8 });
		await ready(h);
		await h.stage.getByRole('button', { name: 'Crop' }).click();
		await expect.poll(async () => (await crops(h)).length).toBe(1);
		const [r] = await crops(h);
		expect(r).toMatchObject({ w: 40, h: 20, rect: { x: 150, y: 70, width: 40, height: 20 }, type: 'image/jpeg' });
		// JPEG smears a little: the yellow quadrant stays yellow-ish
		expect(r.px[0]).toBeGreaterThan(200);
		expect(r.px[1]).toBeGreaterThan(200);
		expect(r.px[2]).toBeLessThan(60);
	});

	test('crop() and reset() work without the buttons', async ({ h }) => {
		await mount(h, { actions: false });
		await ready(h);
		await expect(h.stage.getByRole('button', { name: /Crop|Reset/ })).toHaveCount(0);
		await box(h).focus();
		await box(h).press('ArrowRight');
		await h.page.evaluate(async () => { await (window as any).__h.call('crop'); });
		expect((await crops(h))[0].rect).toMatchObject({ x: 22, y: 10 });
		await h.page.evaluate(() => (window as any).__h.call('reset'));
		await expect.poll(async () => (await value(h)).x).toBe(20);
	});

	test('no ratio presets when the list is empty', async ({ h }) => {
		await mount(h, { aspects: 'none' });
		await ready(h);
		await expect(h.stage.getByRole('radiogroup')).toHaveCount(0);
	});

	test('a new src starts over with a fresh box', async ({ h }) => {
		await h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true }, { bind: ['src'] });
		await ready(h);
		const square = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#369"/></svg>')}`;
		await h.set('src', square);
		await expect.poll(async () => (await h.val('value'))?.width).toBe(80);
		expect(await value(h)).toEqual({ x: 10, y: 10, width: 80, height: 80 });
	});

	test('a scaled-down picture still maps the pointer to source pixels', async ({ h }) => {
		await mount(h, {}, {}, 148);
		await ready(h);
		const shown = (await h.stage.locator('img').boundingBox())!.width;
		expect(shown).toBeLessThan(200);
		await dragBy(h, await center(box(h)), -5, 0);
		expect((await value(h)).x).toBeCloseTo(20 - 5 * (200 / shown), 0);
	});

	test('a picture that fails to load says so, and cannot be cropped', async ({ h }) => {
		await mount(h, { source: 'broken' });
		await expect(h.stage.getByRole('alert')).toHaveText('The image could not be loaded.');
		await expect(h.stage.getByRole('button', { name: 'Crop' })).toBeDisabled();
		await expect(h.stage.getByRole('button', { name: 'Reset' })).toBeDisabled();
		await expect(box(h)).toHaveCount(0);
		await h.page.evaluate(() => (window as any).__h.call('reset'));
		await expect(h.page.evaluate(() => (window as any).__h.call('crop'))).rejects.toThrow(/has not loaded/);
	});

	test('a picture from another origin without CORS cannot be read, and the cropper says so', async ({ h }) => {
		await h.page.route('http://other.test/p.gif', (route) => route.fulfill({ contentType: 'image/gif', body: Buffer.from(GIF, 'base64') }));
		try {
			await mount(h, {}, { src: 'http://other.test/p.gif' });
			await ready(h);
			await h.stage.getByRole('button', { name: 'Crop' }).click();
			await expect(h.stage.getByRole('alert')).toContainText('cannot be cropped here');
			expect(await h.events('crop')).toEqual([]);
		} finally {
			await h.page.unroute('http://other.test/p.gif');
		}
	});
});
