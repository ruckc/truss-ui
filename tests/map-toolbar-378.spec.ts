import { test, expect, type Harness } from './fixtures';
import { MAP, READY } from './map-helpers';

/** #378: what an app puts in the Map's `toolbar` snippet never changes the size of the built-in buttons. */

const NAMES = ['Zoom in', 'Zoom out', 'Fit to data', 'Show my location', 'Basemap'];
const mount = async (h: Harness, dir: 'ltr' | 'rtl') => {
	await h.page.evaluate((d) => { document.documentElement.dir = d; }, dir);
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, toolbar: true }, { props: { height: 400, controls: { locate: true }, basemaps: [{ id: 'a', none: true }, { id: 'b', none: true }] }, fns: READY });
	await h.page.waitForFunction(() => !!(window as any).__api);
};
const boxes = (h: Harness) => h.stage.locator('.controls button').evaluateAll((bs) => bs.map((b) => { const r = b.getBoundingClientRect(); return { name: b.getAttribute('aria-label'), x: r.x, right: r.right, w: r.width, hh: r.height }; }));
/** Give the snippet's button a text label, as an app's `<Button icon="search">Search this area</Button>` has. */
const widen = (h: Harness) => h.stage.getByRole('button', { name: 'Extra' }).evaluate((b: HTMLElement) => { b.textContent = 'Search this area'; b.style.whiteSpace = 'nowrap'; });

test.afterEach(async ({ h }) => { await h.page.evaluate(() => document.documentElement.removeAttribute('dir')); });

test('#378 a toolbar snippet that renders nothing takes no room', async ({ h }) => {
	await mount(h, 'ltr');
	const own = h.stage.locator('.controls .own');
	await expect(own).toBeVisible();
	const gap = await h.stage.locator('.controls').evaluate((c) => {
		const o = c.querySelector('.own')!;
		o.replaceChildren(document.createComment(''), document.createTextNode('')); // what an `{#if}` that is false leaves behind
		const last = [...c.children].filter((e) => e !== o && e.getClientRects().length).at(-1)!;
		return c.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
	});
	expect(gap).toBeLessThanOrEqual(4); // the toolbar's own padding and border
});

for (const dir of ['ltr', 'rtl'] as const) {
	test(`#378 a wide toolbar item leaves the built-in buttons as they were (${dir})`, async ({ h }) => {
		await mount(h, dir);
		const before = (await boxes(h)).slice(0, -1);
		expect(before.map((b) => b.name)).toEqual(NAMES);
		for (const b of before) expect(Math.abs(b.w - b.hh), b.name!).toBeLessThanOrEqual(1); // square
		await widen(h);
		const all = await boxes(h), after = all.slice(0, -1), own = all.at(-1)!;
		expect(own.w).toBeGreaterThan(60);
		after.forEach((b, i) => { expect(b.w, b.name!).toBeCloseTo(before[i].w, 1); expect(b.hh, b.name!).toBeCloseTo(before[i].hh, 1); });
		// lined up with the start edge of the app's button
		for (const b of after) expect(dir === 'rtl' ? b.right : b.x, b.name!).toBeCloseTo(dir === 'rtl' ? own.right : own.x, 0);
	});
}
