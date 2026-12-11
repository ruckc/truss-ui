import { test, expect, expectNoAxeViolations, type Harness } from './fixtures';
import { FR } from '../src/harness/french';

// ImageCropper redaction (#372). The picture is the 200x100 four-quadrant data: URL (red, green, blue, yellow): no pixel of it is black, so
// a black pixel in the export can only come from a redaction, and a quadrant colour under one would be a leak.

type Rect = { x: number; y: number; width: number; height: number };
const mount = (h: Harness, combo: Record<string, unknown> = {}, props: Record<string, unknown> = {}, width?: number) =>
	h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, tools: 'both', ...combo }, { props, width });
const ready = async (h: Harness) => {
	await expect(h.stage.locator('.stage[data-ready="true"]')).toBeAttached();
	await expect.poll(() => h.val('value')).toBeTruthy();
};
const rd = (h: Harness, n: number, total: number) => h.stage.getByRole('group', { name: `Redaction ${n} of ${total}` });
const reds = async (h: Harness) => (await h.val('redactions')) as Rect[];
const status = (h: Harness) => h.stage.getByRole('status');
const add = (h: Harness) => h.stage.getByRole('button', { name: 'Add redaction' });
const del = (h: Harness) => h.stage.getByRole('button', { name: 'Remove redaction' });
/** A point on the picture, in its own (source) pixels when it is shown at full size. */
const at = async (h: Harness, x: number, y: number) => {
	const b = (await h.stage.locator('img').boundingBox())!;
	return { x: b.x + x, y: b.y + y };
};
const drag = async (h: Harness, from: { x: number; y: number }, dx: number, dy: number) => {
	await h.page.mouse.move(from.x, from.y);
	await h.page.mouse.down();
	await h.page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 2 });
	await h.page.mouse.move(from.x + dx, from.y + dy, { steps: 2 });
	await h.page.mouse.up();
};
const center = async (l: ReturnType<Harness['stage']['locator']>) => {
	const b = (await l.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const round = (r: Rect) => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });

/**
 * Crop through the component, decode the exported Blob on its own (not the component's canvas) and read every pixel back. For each expected
 * burned area (in the export's pixels) count the pixels that are not exactly `fill`, and report the colour just outside it.
 */
const exported = (h: Harness, areas: Rect[]) =>
	h.page.evaluate(async (areas) => {
		const r = await (window as any).__h.call('crop');
		const bmp = await createImageBitmap(r.blob as Blob);
		const c = document.createElement('canvas');
		c.width = bmp.width;
		c.height = bmp.height;
		const x = c.getContext('2d')!;
		x.drawImage(bmp, 0, 0);
		const d = x.getImageData(0, 0, c.width, c.height).data;
		const px = (i: number, j: number) => Array.from(d.slice((j * c.width + i) * 4, (j * c.width + i) * 4 + 4));
		const inside = areas.map((a) => {
			const seen = new Map<string, number>();
			for (let j = a.y; j < a.y + a.height; j++) for (let i = a.x; i < a.x + a.width; i++) {
				const k = px(i, j).join(',');
				seen.set(k, (seen.get(k) ?? 0) + 1);
			}
			return Object.fromEntries(seen);
		});
		return { w: c.width, h: c.height, rect: r.rect, redactions: r.redactions, type: (r.blob as Blob).type, inside, all: Array.from(d) };
	}, areas);
const pixel = (all: number[], w: number, i: number, j: number) => all.slice((j * w + i) * 4, (j * w + i) * 4 + 4);
/** Per-pixel noise, no channel below 40 (so never black): the colour of source pixel (i, j). */
const noiseAt = (i: number, j: number) => [40 + ((i * 37 + j * 91) % 200), 40 + (((i * 53) ^ (j * 17)) % 200), 40 + (((i + j) * 29) % 200), 255];
/** A 200x100 PNG of that noise, as a data: URL made in the page. */
const noise = (h: Harness) =>
	h.page.evaluate((src) => {
		const at = new Function(`return ${src}`)() as (i: number, j: number) => number[];
		const c = document.createElement('canvas');
		c.width = 200;
		c.height = 100;
		const x = c.getContext('2d')!;
		const d = x.createImageData(200, 100);
		for (let j = 0; j < 100; j++) for (let i = 0; i < 200; i++) d.data.set(at(i, j), (j * 200 + i) * 4);
		x.putImageData(d, 0, 0);
		return c.toDataURL('image/png');
	}, noiseAt.toString());

test.describe('ImageCropper redaction (#372)', () => {
	test('without redaction tools nothing changes: no tool switcher, no redaction buttons, the export is the plain crop', async ({ h }) => {
		await h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true });
		await ready(h);
		await expect(h.stage.getByRole('radiogroup')).toHaveCount(1);
		await expect(h.stage.getByRole('radiogroup', { name: 'Aspect ratio' })).toBeVisible();
		await expect(add(h)).toHaveCount(0);
		await expect(h.stage.getByRole('group', { name: /Redaction/ })).toHaveCount(0);
		const r = await exported(h, []);
		expect(r).toMatchObject({ w: 160, h: 80, rect: { x: 20, y: 10, width: 160, height: 80 }, redactions: [], type: 'image/png' });
		expect(pixel(r.all, 160, 0, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(r.all, 159, 0, 0)).toEqual([255, 0, 0, 255]);
		expect(pixel(r.all, 160, 159, 79)).toEqual([255, 255, 0, 255]);
	});

	test('a pointer drag draws a black rectangle in source pixels, selects and focuses it, and announces it; a click or a line draws nothing', async ({ h }) => {
		await mount(h);
		await ready(h);
		await h.stage.getByRole('radio', { name: 'Redact' }).click();
		expect(await h.val('mode')).toBe('redact');
		// the aspect presets belong to the crop tool
		await expect(h.stage.getByRole('radiogroup', { name: 'Aspect ratio' })).toHaveCount(0);
		await expect(del(h)).toBeDisabled();
		await drag(h, await at(h, 10, 10), 50, 30);
		expect((await reds(h)).map(round)).toEqual([{ x: 10, y: 10, width: 50, height: 30 }]);
		await expect(rd(h, 1, 1)).toBeFocused();
		await expect(rd(h, 1, 1)).toHaveAttribute('aria-roledescription', 'redaction');
		await expect(rd(h, 1, 1)).toHaveAttribute('data-sel', 'true');
		await expect(rd(h, 1, 1).locator('[data-h]')).toHaveCount(8);
		await expect(status(h)).toHaveText('Redaction added, 50 by 30 pixels, from 10, 10');
		expect(await rd(h, 1, 1).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe('rgb(0, 0, 0)');
		await expect(del(h)).toBeEnabled();
		// dragging up and to the left works too, and stops at the picture's edges
		await drag(h, await at(h, 190, 90), -60, 300);
		expect((await reds(h)).map(round)[1]).toEqual({ x: 130, y: 90, width: 60, height: 10 });
		// a plain click on the picture draws nothing and drops the selection; so does a line with no height
		await h.page.mouse.click((await at(h, 100, 50)).x, (await at(h, 100, 50)).y);
		await expect(rd(h, 1, 2)).toHaveAttribute('data-sel', 'false');
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'false');
		await expect(del(h)).toBeDisabled();
		await drag(h, await at(h, 80, 60), 40, 0);
		expect(await reds(h)).toHaveLength(2);
	});

	test('touch draws too', async ({ h }) => {
		await mount(h, { mode: 'redact' });
		await ready(h);
		const p = await at(h, 20, 20);
		const cdp = await h.page.context().newCDPSession(h.page);
		try {
			const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
			await touch('touchStart', p.x, p.y);
			await touch('touchMove', p.x + 20, p.y + 10);
			await touch('touchMove', p.x + 40, p.y + 20);
			await touch('touchEnd', 0, 0);
		} finally {
			await cdp.detach();
		}
		await expect.poll(async () => (await reds(h)).map(round)).toEqual([{ x: 20, y: 20, width: 40, height: 20 }]);
	});

	test('a pointer selects a rectangle, drags it, resizes it from a handle, and Remove deletes it and moves focus on', async ({ h }) => {
		await mount(h, { mode: 'redact', redactions: [{ x: 10, y: 10, width: 40, height: 20 }, { x: 120, y: 60, width: 30, height: 20 }] });
		await ready(h);
		await expect(rd(h, 1, 2)).toBeVisible();
		await drag(h, await center(rd(h, 2, 2)), 10, 5);
		await expect(rd(h, 2, 2)).toBeFocused();
		expect((await reds(h)).map(round)[1]).toEqual({ x: 130, y: 65, width: 30, height: 20 });
		// past the edge it stops
		await drag(h, await center(rd(h, 2, 2)), 300, 300);
		expect((await reds(h)).map(round)[1]).toEqual({ x: 170, y: 80, width: 30, height: 20 });
		await drag(h, await center(rd(h, 2, 2).locator('[data-h="nw"]')), -20, -10);
		expect((await reds(h)).map(round)[1]).toEqual({ x: 150, y: 70, width: 50, height: 30 });
		// the first one is untouched
		expect((await reds(h))[0]).toEqual({ x: 10, y: 10, width: 40, height: 20 });
		await del(h).click();
		expect(await reds(h)).toEqual([{ x: 10, y: 10, width: 40, height: 20 }]);
		await expect(status(h)).toHaveText('Redaction removed, 1 left');
		await expect(rd(h, 1, 1)).toBeFocused();
		await del(h).click();
		expect(await reds(h)).toEqual([]);
		await expect(status(h)).toHaveText('Redaction removed, 0 left');
		await expect(add(h)).toBeFocused();
		await expect(del(h)).toBeDisabled();
	});

	test('the keyboard creates, moves, resizes and deletes rectangles, with the changes announced', async ({ h }) => {
		await mount(h, { mode: 'redact' });
		await ready(h);
		await add(h).focus();
		await h.page.keyboard.press('Enter');
		await expect(rd(h, 1, 1)).toBeFocused();
		expect(await reds(h)).toEqual([{ x: 75, y: 37.5, width: 50, height: 25 }]);
		// the burned pixels: 37.5..62.5 grows to 37..63
		await expect(status(h)).toHaveText('Redaction added, 50 by 26 pixels, from 75, 37');
		await expect(rd(h, 1, 1)).toHaveAccessibleDescription(/Arrow keys move the redaction/);
		const one = rd(h, 1, 1);
		await one.press('ArrowRight');
		await one.press('ArrowDown');
		expect(await reds(h)).toEqual([{ x: 77, y: 39.5, width: 50, height: 25 }]);
		await expect(status(h)).toHaveText('50 by 26 pixels, from 77, 39');
		await one.press('ArrowLeft');
		await one.press('ArrowUp');
		await one.press('Shift+ArrowRight');
		await one.press('Shift+ArrowDown');
		expect(await reds(h)).toEqual([{ x: 75, y: 37.5, width: 52, height: 27 }]);
		await one.press('Shift+ArrowLeft');
		await one.press('Shift+ArrowUp');
		await one.press('-');
		expect((await reds(h))[0].width).toBeCloseTo(50 / 1.1, 6);
		await one.press('+');
		expect((await reds(h))[0].width).toBeCloseTo(50, 6);
		// other keys and modified keys are left alone
		await one.press('Control+ArrowRight');
		await one.press('Control+Delete');
		await one.press('x');
		expect(await reds(h)).toHaveLength(1);
		// a second one is placed a little further along, so they do not stack exactly
		await add(h).click();
		expect((await reds(h))[1]).toEqual({ x: 83, y: 45.5, width: 50, height: 25 });
		await expect(rd(h, 2, 2)).toBeFocused();
		// Tab reaches each rectangle, and focusing one selects it
		await h.page.keyboard.press('Shift+Tab');
		await expect(rd(h, 1, 2)).toBeFocused();
		await expect(rd(h, 1, 2)).toHaveAttribute('data-sel', 'true');
		await h.page.keyboard.press('Delete');
		await expect(status(h)).toHaveText('Redaction removed, 1 left');
		await expect(rd(h, 1, 1)).toBeFocused();
		expect(await reds(h)).toEqual([{ x: 83, y: 45.5, width: 50, height: 25 }]);
		await h.page.keyboard.press('Backspace');
		expect(await reds(h)).toEqual([]);
		await expect(add(h)).toBeFocused();
	});

	test('the export burns every redaction in: each pixel under one is the fill colour, one partly outside the crop is clipped and one wholly outside is dropped', async ({ h }) => {
		// default crop: x 20..180, y 10..90. The first is inside with fractional edges, the second straddles the crop's top-left corner,
		// the third is wholly in the cropped-out band on the right. The picture is per-pixel noise, so a single leaked pixel would show
		const redactions = [{ x: 40.4, y: 20.6, width: 30.2, height: 15.1 }, { x: 5, y: 2, width: 30, height: 20 }, { x: 185, y: 30, width: 10, height: 10 }];
		await mount(h, { mode: 'redact', redactions }, { src: await noise(h) });
		await ready(h);
		// expected, worked out here: grown outward to whole pixels, then clipped to the crop and moved into its pixels
		const a = { x: 40 - 20, y: 20 - 10, width: 71 - 40, height: 36 - 20 };
		const b = { x: 0, y: 0, width: 35 - 20, height: 22 - 10 };
		const r = await exported(h, [a, b]);
		expect(r.redactions).toEqual([a, b]);
		expect(r.inside).toEqual([{ '0,0,0,255': a.width * a.height }, { '0,0,0,255': b.width * b.height }]);
		// every pixel outside them is exactly the picture's (export pixel i, j is source pixel i + 20, j + 10)
		const inA = (i: number, j: number, q: { x: number; y: number; width: number; height: number }) => i >= q.x && i < q.x + q.width && j >= q.y && j < q.y + q.height;
		let wrong = 0;
		for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
			if (inA(i, j, a) || inA(i, j, b)) continue;
			if (pixel(r.all, r.w, i, j).join() !== noiseAt(i + 20, j + 10).join()) wrong++;
		}
		expect(wrong).toBe(0);
		// the canvas handed to oncrop is burned too
		const [ev] = (await h.events('crop')).map((e) => e.args[0] as any);
		expect(ev.px).toEqual([0, 0, 0, 255]);
		expect(ev.redactions).toEqual([a, b]);
	});

	test('a JPEG export burns the redactions in too: nothing of the noise under one survives the encoding', async ({ h }) => {
		// aligned to the 16-pixel JPEG blocks of the export (crop at 20, 10), so the inside is whole black blocks
		await mount(h, { mode: 'redact', redactions: [{ x: 36, y: 26, width: 64, height: 48 }] }, { src: await noise(h), type: 'image/jpeg', quality: 0.9 });
		await ready(h);
		// the decoder's chroma upsampling blends across block edges, so the check keeps 4 pixels in from them
		const r = await exported(h, [{ x: 20, y: 20, width: 56, height: 40 }]);
		expect(r.type).toBe('image/jpeg');
		const brightest = Math.max(...Object.keys(r.inside[0]).flatMap((k) => k.split(',').slice(0, 3).map(Number)));
		// the noise never goes below 40 on any channel
		expect(brightest).toBeLessThan(12);
	});

	for (const [fill, css, px] of [
		['#ff00ff', 'rgb(255, 0, 255)', [255, 0, 255, 255]],
		['oklch(62.8% 0.2577 29.23)', 'rgb(255, 0, 0)', [255, 0, 0, 255]],
		// a see-through or transparent colour is made opaque: the preview and the export never show what is under a redaction
		['rgb(0 0 255 / 0.5)', 'rgb(0, 0, 255)', [0, 0, 255, 255]],
		['transparent', 'rgb(0, 0, 0)', [0, 0, 0, 255]],
		['not a colour', 'rgb(0, 0, 0)', [0, 0, 0, 255]],
		// a non-string (a CanvasPattern could paint the picture back) is black
		[42, 'rgb(0, 0, 0)', [0, 0, 0, 255]]
	] as const) {
		test(`fill ${JSON.stringify(fill)} is the same opaque colour on screen and in the export`, async ({ h }) => {
			await mount(h, { mode: 'redact', redactions: [{ x: 30, y: 20, width: 20, height: 10 }], fill }, { src: await noise(h) });
			await ready(h);
			expect(await rd(h, 1, 1).evaluate((e) => getComputedStyle(e).backgroundColor)).toBe(css);
			expect((await exported(h, [{ x: 10, y: 10, width: 20, height: 10 }])).inside).toEqual([{ [px.join(',')]: 200 }]);
		});
	}

	test('a malformed redaction fails closed: crop() rejects with a RedactionError, nothing is exported, and the Crop button says so', async ({ h }) => {
		await mount(h, { mode: 'redact', redactions: [{ x: 10, y: 10, width: 20, height: 20 }, { x: 1, y: 1, w: 5, h: 5 }] });
		await ready(h);
		const attempt = () => h.page.evaluate(() => (window as any).__h.call('crop').then(() => 'exported', (e: Error) => `${e.name}: ${e.message}`));
		expect(await attempt()).toBe('RedactionError: Redaction 2 is not a rectangle of finite numbers (width, height): nothing was exported.');
		await h.set('redactions', [{ x: '10', y: 10, width: 20, height: 20 }]);
		expect(await attempt()).toMatch(/Redaction 1 .*\(x\)/);
		await h.page.evaluate(() => (window as any).__h.set('redactions', [{ x: 1, y: NaN, width: Infinity, height: 2 }]));
		expect(await attempt()).toMatch(/Redaction 1 .*\(y, width\)/);
		await h.page.evaluate(() => (window as any).__h.set('redactions', [null]));
		expect(await attempt()).toMatch(/Redaction 1 .*\(x, y, width, height\)/);
		await h.set('redactions', [{ x: 1, y: 2, width: 3 }]);
		await h.stage.getByRole('button', { name: 'Crop' }).click();
		await expect(h.stage.getByRole('alert')).toHaveText('A redaction is not a valid rectangle, so nothing was exported.');
		expect(await h.events('crop')).toEqual([]);
	});

	test('crop and redaction together: the crop box moves the window the redactions are cut to', async ({ h }) => {
		await mount(h, { redactions: [{ x: 100, y: 40, width: 40, height: 40 }] });
		await ready(h);
		// in the crop tool the rectangles show but are not focus stops, and the crop box is
		await expect(h.stage.locator('.rd')).toHaveCount(1);
		await expect(h.stage.locator('.layer')).toHaveAttribute('inert', '');
		await h.stage.locator('.rd').focus();
		await expect(h.stage.locator('.rd')).not.toBeFocused();
		const box = h.stage.getByRole('group', { name: 'Crop area' });
		await box.focus();
		for (let i = 0; i < 5; i++) await box.press('ArrowLeft');
		for (let i = 0; i < 5; i++) await box.press('ArrowUp');
		expect(await h.val('value')).toEqual({ x: 10, y: 0, width: 160, height: 80 });
		const r = await exported(h, [{ x: 90, y: 40, width: 40, height: 40 }]);
		expect(r.rect).toEqual({ x: 10, y: 0, width: 160, height: 80 });
		expect(r.redactions).toEqual([{ x: 90, y: 40, width: 40, height: 40 }]);
		expect(r.inside).toEqual([{ '0,0,0,255': 1600 }]);
		// in the redact tool the crop box only shows the kept area: no handles, not a focus stop, and a press on it draws
		await h.stage.getByRole('radio', { name: 'Redact' }).click();
		await expect(h.stage.locator('.box')).toHaveAttribute('inert', '');
		await expect(h.stage.locator('.layer')).not.toHaveAttribute('inert');
		await expect(h.stage.locator('.box [data-h]')).toHaveCount(0);
		await drag(h, await at(h, 20, 10), 20, 20);
		expect((await reds(h)).map(round)[1]).toEqual({ x: 20, y: 10, width: 20, height: 20 });
		expect(await h.val('value')).toEqual({ x: 10, y: 0, width: 160, height: 80 });
		await h.stage.getByRole('radio', { name: 'Crop' }).click();
		expect(await h.val('mode')).toBe('crop');
		await expect(box).toBeVisible();
		await expect(h.stage.getByRole('radiogroup', { name: 'Aspect ratio' })).toBeVisible();
	});

	test('the redact tool alone has no crop box and redacts the whole picture', async ({ h }) => {
		await mount(h, { tools: 'redact', redactions: [{ x: 190, y: 95, width: 20, height: 20 }] });
		await ready(h);
		await expect(h.stage.getByRole('radiogroup')).toHaveCount(0);
		await expect(h.stage.getByRole('group', { name: 'Crop area' })).toHaveCount(0);
		await expect(add(h)).toBeVisible();
		// Reset belongs to the crop box; Done exports
		await expect(h.stage.getByRole('button', { name: /Crop|Reset/ })).toHaveCount(0);
		await h.stage.getByRole('button', { name: 'Done' }).click();
		await expect.poll(async () => (await h.events('crop')).length, { timeout: 15_000 }).toBe(1);
		expect(((await h.events('crop'))[0].args[0] as any).w).toBe(200);
		const r = await exported(h, [{ x: 190, y: 95, width: 10, height: 5 }]);
		expect(r).toMatchObject({ w: 200, h: 100, rect: { x: 0, y: 0, width: 200, height: 100 }, redactions: [{ x: 190, y: 95, width: 10, height: 5 }] });
		expect(r.inside).toEqual([{ '0,0,0,255': 50 }]);
		expect(pixel(r.all, 200, 0, 0)).toEqual([255, 0, 0, 255]);
	});

	test('rectangles live in source pixels: on a scaled-down picture they are drawn there and follow it when it is resized', async ({ h }) => {
		await mount(h, { mode: 'redact' }, {}, 148);
		await ready(h);
		const img = h.stage.locator('img');
		const shown = (await img.boundingBox())!.width;
		expect(shown).toBeLessThan(200);
		const k = 200 / shown;
		await drag(h, await at(h, 10, 10), 40, 20);
		const [r] = await reds(h);
		expect(r.x).toBeCloseTo(10 * k, 0);
		expect(r.width).toBeCloseTo(40 * k, 0);
		// a wider stage shows the picture at full size: the rectangle keeps its source pixels and is drawn where they now are
		await h.stage.evaluate((e) => ((e as HTMLElement).style.width = '600px'));
		await expect.poll(async () => (await img.boundingBox())!.width).toBe(200);
		expect((await reds(h))[0]).toEqual(r);
		const ib = (await img.boundingBox())!, b = (await rd(h, 1, 1).boundingBox())!;
		expect(b.x - ib.x).toBeCloseTo(r.x, 0);
		expect(b.width).toBeCloseTo(r.width, 0);
		await h.stage.evaluate((e) => ((e as HTMLElement).style.width = ''));
	});

	test('right-to-left: the picture is not mirrored, so a drag still covers the pixels under the pointer', async ({ h }) => {
		await mount(h, { mode: 'redact' });
		await h.stage.evaluate((el) => ((el as HTMLElement).dir = 'rtl'));
		try {
			await ready(h);
			await drag(h, await at(h, 150, 20), 30, 40);
			expect((await reds(h)).map(round)).toEqual([{ x: 150, y: 20, width: 30, height: 40 }]);
			const ib = (await h.stage.locator('img').boundingBox())!, b = (await rd(h, 1, 1).boundingBox())!;
			expect(Math.round(b.x - ib.x)).toBe(150);
			await rd(h, 1, 1).press('ArrowRight');
			expect((await reds(h)).map(round)[0].x).toBe(152);
			// the buttons follow the page's direction: Add comes first, at the right
			const a = (await add(h).boundingBox())!, d = (await del(h).boundingBox())!;
			expect(a.x).toBeGreaterThan(d.x);
			expect(await h.audit()).toEqual([]);
		} finally {
			await h.stage.evaluate((el) => ((el as HTMLElement).dir = ''));
		}
	});

	test('axe finds nothing in either tool, light and dark', async ({ h }) => {
		await mount(h, { mode: 'redact', redactions: [{ x: 10, y: 10, width: 40, height: 20 }, { x: 120, y: 60, width: 30, height: 20 }] });
		await ready(h);
		await rd(h, 1, 2).focus();
		await expectNoAxeViolations(h);
		expect(await h.audit()).toEqual([]);
		await h.theme('dark');
		await expectNoAxeViolations(h);
		await h.stage.getByRole('radio', { name: 'Crop' }).click();
		await expectNoAxeViolations(h);
	});

	test('the texts are translatable', async ({ h }) => {
		await mount(h, { labels: true, mode: 'redact' });
		await ready(h);
		await expect(h.stage.getByRole('radiogroup', { name: FR.ImageCropper.tool })).toBeVisible();
		await expect(h.stage.getByRole('radio', { name: FR.ImageCropper.redactTool })).toBeChecked();
		await expect(h.stage.getByRole('radio', { name: FR.ImageCropper.cropTool })).toBeVisible();
		await h.stage.getByRole('button', { name: FR.ImageCropper.addRedaction }).click();
		const one = h.stage.getByRole('group', { name: FR.ImageCropper.redactArea(1, 1) });
		await expect(one).toBeFocused();
		await expect(one).toHaveAttribute('aria-roledescription', FR.ImageCropper.redaction);
		await expect(one).toHaveAccessibleDescription(FR.ImageCropper.redactHint);
		await expect(status(h)).toHaveText(FR.ImageCropper.added(50, 26, 75, 37));
		await h.stage.getByRole('button', { name: FR.ImageCropper.removeRedaction }).click();
		await expect(status(h)).toHaveText(FR.ImageCropper.removed(0));
	});

	test('a new picture clears the rectangles', async ({ h }) => {
		await h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, tools: 'both', mode: 'redact', redactions: [{ x: 10, y: 10, width: 20, height: 20 }] }, { bind: ['src'] });
		await ready(h);
		await expect(h.stage.locator('.rd')).toHaveCount(1);
		const square = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#369"/></svg>')}`;
		await h.set('src', square);
		await expect.poll(async () => (await h.val('value'))?.width).toBe(80);
		expect(await reds(h)).toEqual([]);
		await expect(h.stage.locator('.rd')).toHaveCount(0);
	});

	test('a new src set together with new redactions keeps them (restoring a draft); a new src alone still clears them', async ({ h }) => {
		await h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, tools: 'both', mode: 'redact', redactions: [{ x: 10, y: 10, width: 20, height: 20 }] }, { bind: ['src'] });
		await ready(h);
		const svg = (fill: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="${fill}"/></svg>`)}`;
		await h.page.evaluate(([s]) => {
			(window as any).__h.set('src', s);
			(window as any).__h.set('redactions', [{ x: 5, y: 5, width: 10, height: 10 }]);
		}, [svg('#369')]);
		await expect.poll(async () => (await h.val('value'))?.width).toBe(80);
		expect(await reds(h)).toEqual([{ x: 5, y: 5, width: 10, height: 10 }]);
		await expect(rd(h, 1, 1)).toBeVisible();
		// edits after the restore belong to this picture, and go with it
		await rd(h, 1, 1).press('ArrowRight');
		await h.set('src', svg('#963'));
		await expect.poll(async () => (await reds(h)).length).toBe(0);
		await expect(h.stage.locator('.rd')).toHaveCount(0);
	});

	test('the selection follows its rectangle when the owner reorders the list', async ({ h }) => {
		const A = { x: 10, y: 10, width: 40, height: 20 }, B = { x: 120, y: 60, width: 30, height: 20 };
		await mount(h, { mode: 'redact', redactions: [A, B] });
		await ready(h);
		await rd(h, 2, 2).click();
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'true');
		await h.set('redactions', [B, A]);
		await expect(rd(h, 1, 2)).toHaveAttribute('data-sel', 'true');
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'false');
		await del(h).click();
		expect(await reds(h)).toEqual([A]);
		// a list without the selected rectangle selects nothing
		await rd(h, 1, 1).click();
		await h.set('redactions', [B]);
		await expect(rd(h, 1, 1)).toHaveAttribute('data-sel', 'false');
		await expect(del(h)).toBeDisabled();
	});

	test('bind:mode reports the tool in use, and an empty tools list is the crop tool', async ({ h }) => {
		await mount(h, { tools: 'redact' });
		await ready(h);
		await expect.poll(() => h.val('mode')).toBe('redact');
		await mount(h, {}, { tools: [] });
		await ready(h);
		await expect(h.stage.getByRole('group', { name: 'Crop area' })).toBeVisible();
		await expect(h.stage.getByRole('radiogroup', { name: 'Tool' })).toHaveCount(0);
		expect(await h.val('mode')).toBe('crop');
	});

	test('in the crop tool the crop box tells a screen reader how many redactions will be burned in', async ({ h }) => {
		await mount(h, { tools: 'none', redactions: [{ x: 10, y: 10, width: 20, height: 20 }, { x: 50, y: 50, width: 20, height: 20 }] });
		await ready(h);
		const box = h.stage.getByRole('group', { name: 'Crop area' });
		await expect(box).toHaveAccessibleDescription(/Arrow keys move the crop box.*2 redactions will be burned into the export/);
		// the rectangles' own description is there too, even without the redact tool
		await expect(h.stage.locator('.rd').first()).toHaveAttribute('aria-describedby', /-rhint$/);
		expect(await h.stage.locator('.rd').first().evaluate((e) => !!document.getElementById(e.getAttribute('aria-describedby')!))).toBe(true);
		await h.set('redactions', [{ x: 10, y: 10, width: 20, height: 20 }]);
		await expect(box).toHaveAccessibleDescription(/1 redaction will be burned into the export/);
		await h.set('redactions', []);
		await expect(box).toHaveAccessibleDescription('Arrow keys move the crop box. Shift and an arrow key resize it. Plus and minus grow and shrink it.');
	});

	test('handles keep a hit area of at least 24px, and on a thin rectangle its middle still drags it', async ({ h }) => {
		await mount(h, { mode: 'redact', redactions: [{ x: 40, y: 20, width: 100, height: 60 }, { x: 20, y: 85, width: 100, height: 10 }] });
		await ready(h);
		await rd(h, 1, 2).click();
		const b = (await rd(h, 1, 2).boundingBox())!;
		// 12px outside the corner (so a 24px square around it) still hits the corner handle
		for (const [dx, dy] of [[-11.5, -11.5], [11.5, 11.5]]) {
			expect(await h.page.evaluate(([x, y]) => (document.elementFromPoint(x, y) as HTMLElement | null)?.dataset.h, [b.x + dx, b.y + dy])).toBe('nw');
		}
		await rd(h, 2, 2).click();
		await drag(h, await center(rd(h, 2, 2)), 10, -20);
		expect((await reds(h))[1]).toEqual({ x: 30, y: 65, width: 100, height: 10 });
	});

	test('of two identical rectangles the one pressed stays selected, and dragging it moves that one', async ({ h }) => {
		const A = { x: 60, y: 30, width: 40, height: 30 };
		await mount(h, { mode: 'redact', redactions: [{ ...A }, { ...A }] });
		await ready(h);
		await rd(h, 2, 2).click();
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'true');
		await expect(rd(h, 1, 2)).toHaveAttribute('data-sel', 'false');
		await expect(rd(h, 2, 2).locator('[data-h]')).toHaveCount(8);
		await drag(h, await center(rd(h, 2, 2)), 20, 10);
		expect(await reds(h)).toEqual([A, { x: 80, y: 40, width: 40, height: 30 }]);
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'true');
		await rd(h, 2, 2).press('ArrowLeft');
		expect((await reds(h))[1].x).toBe(78);
		await expect(rd(h, 2, 2)).toHaveAttribute('data-sel', 'true');
	});

	test('redactions that are not an array show nothing and make crop() reject with a RedactionError', async ({ h }) => {
		await mount(h, { mode: 'redact' });
		await ready(h);
		await h.set('redactions', null);
		await expect(h.stage.locator('.rd')).toHaveCount(0);
		const attempt = () => h.page.evaluate(() => (window as any).__h.call('crop').then(() => 'exported', (e: Error) => `${e.name}: ${e.message}`));
		expect(await attempt()).toBe('RedactionError: The redactions must be an array: nothing was exported.');
		await h.stage.getByRole('button', { name: 'Crop' }).click();
		await expect(h.stage.getByRole('alert')).toHaveText('A redaction is not a valid rectangle, so nothing was exported.');
		expect(await h.events('crop')).toEqual([]);
		// Add still works from there
		await add(h).click();
		expect(await reds(h)).toHaveLength(1);
	});

	test('a draw or a drag still in progress when the picture changes is dropped, not added to the new picture', async ({ h }) => {
		await h.mount('ImageCropper', { source: 'ok', aspects: 'default', actions: true, tools: 'both', mode: 'redact', redactions: [{ x: 10, y: 10, width: 20, height: 20 }] }, { bind: ['src'] });
		await ready(h);
		const square = `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#369"/></svg>')}`;
		const from = await at(h, 100, 40);
		await h.page.mouse.move(from.x, from.y);
		await h.page.mouse.down();
		await h.page.mouse.move(from.x + 20, from.y + 20, { steps: 2 });
		await h.set('src', square);
		await expect.poll(async () => (await h.val('value'))?.width).toBe(80);
		await h.page.mouse.move(from.x + 30, from.y + 30, { steps: 2 });
		await h.page.mouse.up();
		expect(await reds(h)).toEqual([]);
		await expect(h.stage.locator('.rd')).toHaveCount(0);
		// a drag of an existing rectangle too: restore one, start dragging it, change the picture again
		await h.page.evaluate(([s]) => {
			(window as any).__h.set('src', s);
			(window as any).__h.set('redactions', [{ x: 10, y: 10, width: 40, height: 40 }]);
		}, [square.replace('369', '693')]);
		await expect(rd(h, 1, 1)).toBeVisible();
		const c = await center(rd(h, 1, 1));
		await h.page.mouse.move(c.x, c.y);
		await h.page.mouse.down();
		await h.page.mouse.move(c.x + 5, c.y + 5, { steps: 2 });
		await h.set('src', square);
		await expect.poll(async () => (await reds(h)).length).toBe(0);
		await h.page.mouse.move(c.x + 15, c.y + 15, { steps: 2 });
		await h.page.mouse.up();
		expect(await reds(h)).toEqual([]);
	});
});
