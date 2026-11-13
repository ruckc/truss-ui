import { test, expect, type Harness } from './fixtures';

// #188: Dialog, Drawer and FormDialog follow window.visualViewport (the on-screen keyboard) on narrow screens.
// The keyboard is simulated by stubbing window.visualViewport (an EventTarget) and dispatching resize on it.

const VW = 390;
const FULL = 800;

const stub = (h: Harness) =>
	h.page.evaluate((full) => {
		const vv: any = new EventTarget();
		vv.height = full; vv.offsetTop = 0; vv.width = 390;
		Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
	}, FULL);
const keyboard = (h: Harness, height: number, offsetTop = 0) =>
	h.page.evaluate(([ht, top]) => {
		const vv: any = window.visualViewport;
		vv.height = ht; vv.offsetTop = top;
		vv.dispatchEvent(new Event('resize'));
		// let the open animation finish so bounding boxes are final
		return Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {})));
	}, [height, offsetTop] as const);
const vars = (h: Harness) =>
	h.page.evaluate(() => {
		const s = document.documentElement.style;
		return [s.getPropertyValue('--tr-vvh'), s.getPropertyValue('--tr-vv-top')];
	});
/** Fill the body with inputs so the content is taller than the shrunken viewport; the last one sits near the bottom. */
const fill = (h: Harness, sel: string) =>
	h.page.evaluate((s) => {
		const body = document.querySelector(s)!;
		body.innerHTML = Array.from({ length: 14 }, (_, i) => `<input id="f${i}" aria-label="Field ${i}" style="display:block;margin:0 0 12px;width:100%;box-sizing:border-box">`).join('');
	}, sel);
const within = (b: { x: number; y: number; width: number; height: number }, top: number, height: number) => {
	expect(b.y).toBeGreaterThanOrEqual(top - 0.5);
	expect(b.y + b.height).toBeLessThanOrEqual(top + height + 0.5);
};
const inBody = async (h: Harness) => {
	const f = (await h.page.locator('#f13').boundingBox())!;
	const b = (await h.page.locator('dialog .body').boundingBox())!;
	return f.y >= b.y - 0.5 && f.y + f.height <= b.y + b.height + 0.5;
};

test.beforeEach(async ({ h }) => {
	await h.page.setViewportSize({ width: VW, height: FULL });
	await stub(h);
});
test.afterEach(async ({ h }) => {
	await h.page.evaluate(() => { delete (window as any).visualViewport; });
	await h.page.setViewportSize({ width: 1100, height: 900 });
});

test.describe('keyboard-aware overlays (#188)', () => {
	test('Dialog: variables track the viewport and clear on close; the dialog fits; footer stays visible; focused field scrolls into view', async ({ h }) => {
		await h.mount('Dialog', { title: 'Edit', size: 'md', alert: false, footer: true }, { bind: ['open'], props: { open: true } });
		await expect(h.page.locator('dialog')).toBeVisible();
		expect(await vars(h)).toEqual([`${FULL}px`, '0px']);
		await fill(h, 'dialog .body');
		await keyboard(h, 360, 20);
		expect(await vars(h)).toEqual(['360px', '20px']);
		await h.page.waitForTimeout(100);
		within((await h.page.locator('dialog').boundingBox())!, 20, 360);
		const footer = h.page.locator('dialog footer');
		await expect(footer).toBeVisible();
		within((await footer.boundingBox())!, 20, 360);
		// a field at the bottom of the scrolling body: focusing it scrolls it into view of the dialog body
		await h.page.locator('#f13').focus();
		await keyboard(h, 340, 20);
		await expect.poll(() => inBody(h)).toBe(true);
		expect(await h.page.locator('dialog .body').evaluate((e) => getComputedStyle(e).overscrollBehaviorY)).toBe('contain');
		await h.set('open', false);
		await expect.poll(() => vars(h)).toEqual(['', '']);
	});

	test('Dialog: a focus that settles by timeout (keyboard already up) also scrolls the field into view', async ({ h }) => {
		await h.mount('Dialog', { title: 'Edit', size: 'md', alert: false, footer: true }, { bind: ['open'], props: { open: true } });
		await fill(h, 'dialog .body');
		await keyboard(h, 360, 0);
		await h.page.locator('#f13').focus();
		await h.page.locator('#f0').focus(); // a second focus cancels the pending scroll of the first
		await h.page.locator('#f13').focus();
		await expect.poll(() => inBody(h)).toBe(true);
	});

	test('without visualViewport nothing is set, and a removed control is left alone', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).visualViewport; Object.defineProperty(window, 'visualViewport', { value: null, configurable: true }); });
		await h.mount('Dialog', { title: 'Edit', size: 'md', alert: false, footer: true }, { bind: ['open'], props: { open: true } });
		await fill(h, 'dialog .body');
		expect(await vars(h)).toEqual(['', '']);
		await h.page.locator('#f13').focus();
		await h.page.evaluate(() => document.getElementById('f13')!.remove());
		await h.page.waitForTimeout(450);
		await h.page.locator('#f12').focus();
		await expect.poll(async () => {
			const f = (await h.page.locator('#f12').boundingBox())!;
			const b = (await h.page.locator('dialog .body').boundingBox())!;
			return f.y + f.height <= b.y + b.height + 0.5;
		}).toBe(true);
	});

	test('Dialog: without a keyboard it fits the layout viewport (fallback)', async ({ h }) => {
		await h.mount('Dialog', { title: 'Edit', size: 'full', alert: false, footer: true }, { bind: ['open'], props: { open: true } });
		await fill(h, 'dialog .body');
		within((await h.page.locator('dialog').boundingBox())!, 0, FULL);
	});

	test('bottom Drawer: shrinks to the visual viewport, footer visible, focused field scrolls into view', async ({ h }) => {
		await h.mount('Drawer', { position: 'bottom', size: 'lg', footer: true }, { bind: ['open'], props: { open: true } });
		await expect(h.page.locator('dialog')).toBeVisible();
		await fill(h, 'dialog .body');
		await keyboard(h, 300, 0);
		await h.page.waitForTimeout(100);
		within((await h.page.locator('dialog').boundingBox())!, 0, 300);
		within((await h.page.locator('dialog footer').boundingBox())!, 0, 300);
		await h.page.locator('#f13').focus();
		await keyboard(h, 280, 0);
		await expect.poll(() => inBody(h)).toBe(true);
		await h.set('open', false);
		await expect.poll(() => vars(h)).toEqual(['', '']);
	});

	test('side Drawer on a narrow screen fills the visual viewport', async ({ h }) => {
		await h.mount('Drawer', { position: 'right', size: 'md', footer: true }, { bind: ['open'], props: { open: true } });
		await keyboard(h, 350, 10);
		await h.page.waitForTimeout(100);
		within((await h.page.locator('dialog').boundingBox())!, 10, 350);
	});

	test('FormDialog: submit stays reachable inside the visual viewport', async ({ h }) => {
		await h.mount('FormDialog', { mode: 'declarative', theme: 'light', density: 'default', description: true, required: true, hint: true, withCustom: true, size: 'md' });
		const dlg = h.stage.getByRole('dialog', { name: 'Create token' });
		await expect(dlg).toBeVisible();
		await keyboard(h, 320, 0);
		await h.page.waitForTimeout(100);
		within((await dlg.boundingBox())!, 0, 320);
		within((await dlg.getByRole('button', { name: 'Save' }).boundingBox())!, 0, 320);
	});

	test('overlays share the variables: they clear only when the last one releases', async ({ h }) => {
		await h.mount('Dialog', { title: 'Edit', size: 'md', alert: false, footer: false }, { bind: ['open'], props: { open: true } });
		await h.page.evaluate(async () => {
			const path = '/src/lib/viewport.ts';
			const m = await import(/* @vite-ignore */ path);
			(window as any).__rel = m.acquireViewport();
		});
		await h.set('open', false);
		expect((await vars(h))[0]).toBe(`${FULL}px`);
		await h.page.evaluate(() => { (window as any).__rel(); (window as any).__rel(); });
		expect(await vars(h)).toEqual(['', '']);
	});
});
