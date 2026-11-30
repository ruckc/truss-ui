import { test, expect } from './fixtures';

/** #314: with a `handle`, a control inside the handle keeps its press (no drag, the click lands); the rest of the handle still drags. */
test.describe('GridLayout handle with a control inside (#314)', () => {
	const mount = (h: any) => h.mount('GridLayout', { cols: 12, editable: true, handle: true, handleButton: true, breakpoints: false, withStatic: false });

	test('a press on a button in the handle clicks it and starts no drag', async ({ h }) => {
		await mount(h);
		let clicks = 0;
		await h.page.exposeFunction('__menu314', () => clicks++).catch(() => {});
		const btn = h.stage.getByTestId('menu-a');
		await btn.evaluate((b) => b.addEventListener('click', () => (window as any).__menu314()));
		const box = (await btn.boundingBox())!;
		await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + box.width / 2, box.y + 200, { steps: 6 });
		await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 6 });
		await h.page.mouse.up();
		await expect.poll(() => clicks).toBe(1);
		expect(await h.events('change')).toHaveLength(0);
	});

	test('the rest of the handle still drags the tile', async ({ h }) => {
		await mount(h);
		const hd = h.stage.getByTestId('hd-a');
		const box = (await hd.boundingBox())!;
		await h.page.mouse.move(box.x + 6, box.y + box.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 6, box.y + 300, { steps: 10 });
		await h.page.mouse.up();
		await expect.poll(async () => (await h.events('change')).length).toBeGreaterThan(0);
	});
});
