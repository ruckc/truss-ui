import { test, expect, type Harness } from './fixtures';
import { MAP } from './map-helpers';

/** #313: the mouse wheel zooms without a click first (`wheelZoom`: 'always' | 'focus' | 'modifier'); dragging pans without focus. */
const mountWith = async (h: Harness, props: Record<string, unknown> = {}) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, {
		props: { height: 400, center: [0, 0], zoom: 5, basemap: 'none', fitOnLoad: false, ...props },
		fns: { onready: '(ev) => (api) => { window.__api = api; }' }
	});
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};
const view = (h: Harness) => h.page.evaluate(() => (window as any).__api.getView() as { center: number[]; zoom: number });
const mapEl = (h: Harness) => h.stage.locator('.trm .map');
const hoverMiddle = async (h: Harness) => {
	const b = (await mapEl(h).boundingBox())!;
	await h.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
	return b;
};
/** OL animates the wheel zoom: wait until the zoom stops changing. */
const settled = async (h: Harness) => {
	let last = (await view(h)).zoom;
	for (let i = 0; i < 20; i++) {
		await h.page.waitForTimeout(250);
		const z = (await view(h)).zoom;
		if (z === last) return z;
		last = z;
	}
	return last;
};
const focused = (h: Harness) => h.page.evaluate(() => document.activeElement?.classList.contains('map') ?? false);

test.describe('#313 wheelZoom', () => {
	test("'always' (the default): hover and wheel zoom, with no click and no focus", async ({ h }) => {
		await mountWith(h);
		await hoverMiddle(h);
		await h.page.mouse.wheel(0, -300);
		expect(await settled(h)).toBeGreaterThan(5);
		expect(await focused(h)).toBe(false);
		expect(h.errors).toEqual([]);
	});

	test("'focus': no zoom until the map is focused", async ({ h }) => {
		await mountWith(h, { wheelZoom: 'focus' });
		await hoverMiddle(h);
		await h.page.mouse.wheel(0, -300);
		expect(await settled(h)).toBe(5);
		await mapEl(h).focus();
		await h.page.mouse.wheel(0, -300);
		expect(await settled(h)).toBeGreaterThan(5);
	});

	test("'modifier': a plain wheel shows the hint and does not zoom or get prevented; Control + wheel zooms", async ({ h }) => {
		await mountWith(h, { wheelZoom: 'modifier' });
		await hoverMiddle(h);
		await h.page.evaluate(() => {
			(window as any).__prevented = [];
			// a listener on the page's root runs after OpenLayers', so it sees whether the wheel was handled
			document.addEventListener('wheel', (e) => (window as any).__prevented.push(e.defaultPrevented), { passive: true });
		});
		await h.page.mouse.wheel(0, -300);
		const hint = h.stage.locator('.whint');
		await expect(hint).toContainText(/Use (Ctrl|⌘) \+ scroll to zoom/);
		await expect(hint).toHaveCSS('pointer-events', 'none');
		expect(await settled(h)).toBe(5);
		expect(await h.page.evaluate(() => (window as any).__prevented)).toEqual([false]);
		await expect(hint.locator('span')).toBeEmpty({ timeout: 4000 });
		const mod = process.platform === 'darwin' ? 'Meta' : 'Control';
		await h.page.keyboard.down(mod);
		await h.page.mouse.wheel(0, -300);
		await h.page.keyboard.up(mod);
		expect(await settled(h)).toBeGreaterThan(5);
		expect(h.errors).toEqual([]);
	});

	for (const wheelZoom of ['always', 'focus', 'modifier'])
		test(`'${wheelZoom}': dragging pans without focus`, async ({ h }) => {
			await mountWith(h, { wheelZoom });
			const b = await hoverMiddle(h);
			const before = await view(h);
			await h.page.mouse.down();
			await h.page.mouse.move(b.x + b.width / 2 + 120, b.y + b.height / 2, { steps: 8 });
			await h.page.mouse.up();
			await h.settle(300);
			expect((await view(h)).center[0]).toBeLessThan(before.center[0]);
		});
});
