import { test, expect } from './fixtures';

// #416 follow-up: the #416 fix kept the end column at its content's width, so a search field or a truncating user name in `end` forced a
// horizontal scroll on a phone, and the brand clipped everything in it (the focus ring of a button, a badge). Now only the brand's name is clipped,
// and when the end does not fit beside the brand's mark it shrinks to the room that is left.

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5;

const mountAt = async (h: any, width: number, combo: Record<string, unknown>) => {
	await h.page.setViewportSize({ width, height: 600 });
	await h.mount('NavbarShrink', combo, { width });
	await h.settle(100);
};
const box = async (l: any) => (await l.boundingBox()) as Box;

/** No horizontal scroll, every part of the bar inside it, and nothing covering anything else. */
async function expectFits(h: any, parts: string[]) {
	expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
	const header = await box(h.stage.locator('header'));
	const boxes: Record<string, Box> = {};
	for (const id of ['mark', ...parts]) {
		const b = await box(h.stage.getByTestId(id));
		expect(b.x, id).toBeGreaterThanOrEqual(header.x - 0.5);
		expect(b.x + b.width, id).toBeLessThanOrEqual(header.x + header.width + 0.5);
		boxes[id] = b;
	}
	const ids = Object.keys(boxes);
	for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) expect(overlaps(boxes[ids[i]], boxes[ids[j]]), `${ids[i]} / ${ids[j]}`).toBe(false);
	// the mark never shrinks
	expect(boxes.mark.width).toBe(20);
	// nothing in the end region spills out of it
	expect(await h.stage.locator('header .e').evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 0.5)).toBe(true);
	return boxes;
}

test.describe('Navbar: end content that can shrink, at phone widths', () => {
	for (const width of [390, 320]) {
		test(`${width}px: a search field in end fits, and the brand name truncates`, async ({ h }) => {
			await mountAt(h, width, { end: 'search' });
			const b = await expectFits(h, ['end-search']);
			expect(b['end-search'].width).toBeGreaterThan(60);
			await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Ruck Tasks');
		});
		test(`${width}px: a plain text input in end fits`, async ({ h }) => {
			await mountAt(h, width, { end: 'input', center: true });
			await expectFits(h, ['center-search', 'end-input']);
		});
		test(`${width}px: a long user name in end truncates instead of running off the bar`, async ({ h }) => {
			await mountAt(h, width, { end: 'name' });
			await expectFits(h, ['end-user']);
			expect(await h.stage.getByTestId('end-user-name').evaluate((e: HTMLElement) => e.scrollWidth > e.clientWidth)).toBe(true);
		});
		test(`${width}px: with a centre search too, a search field and a long user name in end`, async ({ h }) => {
			await mountAt(h, width, { end: 'both', center: true });
			const b = await expectFits(h, ['center-search', 'end-search', 'end-user']);
			// the centre keeps its whole width; the brand keeps its mark and its name is still the link's name
			expect(b['center-search'].width).toBeGreaterThan(60);
			await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Ruck Tasks');
		});
	}

	test('with room the centre stays centred, the end is whole, and the brand is not truncated', async ({ h }) => {
		await mountAt(h, 1500, { end: 'both', center: true }); // the end's content is under half the bar
		const b = await expectFits(h, ['center-search', 'end-search', 'end-user']);
		const header = await box(h.stage.locator('header'));
		expect(Math.abs(b['center-search'].x + b['center-search'].width / 2 - (header.x + header.width / 2))).toBeLessThanOrEqual(1);
		expect(await h.stage.getByTestId('end-user-name').evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth)).toBe(true);
		expect(await h.stage.getByTestId('name').evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth)).toBe(true);
		await expect(h.stage.locator('header')).not.toHaveAttribute('data-tight');
	});

	test('the bar leaves the tight layout again once it is wide enough', async ({ h }) => {
		await mountAt(h, 320, { end: 'both', center: true });
		await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
		await h.page.setViewportSize({ width: 1100, height: 600 });
		await h.page.evaluate(() => ((document.querySelector('#stage') as HTMLElement).style.width = '1100px'));
		await expect(h.stage.locator('header')).not.toHaveAttribute('data-tight');
		await expect.poll(() => h.stage.getByTestId('name').evaluate((e: HTMLElement) => e.getBoundingClientRect().width)).toBeGreaterThan(40);
	});
});

test.describe('Navbar: only the brand name is clipped', () => {
	for (const width of [1000, 320])
		test(`${width}px: a button and a badge in a span.brand are not clipped, and the button's focus ring shows in full`, async ({ h }) => {
			await mountAt(h, width, { end: 'search', brandButton: true });
			const btn = h.stage.getByTestId('brand-button');
			await btn.focus();
			await h.page.keyboard.press('Shift+Tab');
			await h.page.keyboard.press('Tab');
			await expect(btn).toBeFocused();
			// a ring is drawn outside the button...
			expect(await btn.evaluate((e) => getComputedStyle(e).boxShadow)).not.toBe('none');
			// ...and nothing between it and the bar clips it, nor the badge
			for (const id of ['brand-button', 'brand-badge']) {
				const clipping = await h.stage.getByTestId(id).evaluate((el) => {
					const out: string[] = [];
					for (let p = el.parentElement; p && p.tagName !== 'HEADER'; p = p.parentElement) {
						const cs = getComputedStyle(p);
						if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible' || cs.clipPath !== 'none' || cs.contain.includes('paint')) out.push(`${p.className}: ${cs.overflowX}/${cs.overflowY}`);
					}
					return out;
				});
				expect(clipping, id).toEqual([]);
			}
			// the button and the badge keep their full size
			const [b, bd] = [await box(btn), await box(h.stage.getByTestId('brand-badge'))];
			expect(await btn.evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 0.5)).toBe(true);
			expect(bd.width).toBeGreaterThan(20);
			expect(overlaps(b, await box(h.stage.getByTestId('end-search')))).toBe(false);
			expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
		});
});

test.describe('Navbar: tight mode follows content changes', () => {
	const nameWidth = (h: any) => h.stage.getByTestId('name').evaluate((e: HTMLElement) => e.getBoundingClientRect().width);

	test('a long user name replaced by a small sign-in button (sign-out): the brand name comes back without a resize', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 600 });
		await h.mount('NavbarShrink', { end: 'name' }, { width: 390, bind: ['content'] });
		await h.settle(100);
		await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
		await h.set('content', 'signin');
		await expect(h.stage.getByTestId('end-signin')).toBeVisible();
		await expect(h.stage.locator('header')).not.toHaveAttribute('data-tight');
		await expect.poll(() => nameWidth(h)).toBeGreaterThan(40);
		await expectFits(h, ['end-signin']);
		// and back again: a long name makes it tight once more
		await h.set('content', 'name');
		await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
		await expectFits(h, ['end-user']);
	});

	test('a route dropping `center`: the brand name comes back without a resize', async ({ h }) => {
		await h.page.setViewportSize({ width: 390, height: 600 });
		await h.mount('NavbarShrink', { end: 'name', center: true }, { width: 390, bind: ['content', 'centered'] });
		await h.settle(100);
		await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
		await h.set('content', 'signin');
		// still tight with the centre search
		await expectFits(h, ['center-search', 'end-signin']);
		await h.set('centered', false);
		await expect(h.stage.getByTestId('center-search')).toHaveCount(0);
		await expect(h.stage.locator('header')).not.toHaveAttribute('data-tight');
		await expect.poll(() => nameWidth(h)).toBeGreaterThan(40);
		await expectFits(h, ['end-signin']);
	});
});

/** No horizontal scroll, and the brand box, the centre and the end do not overlap and stay in the bar. */
async function expectBrandClear(page: any, root: any, ids: string[]) {
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
	const header = await box(root.locator('header'));
	const brand = root.locator('header .brand');
	// a bare-text name is clipped by the brand, so nothing of it is painted outside the brand's box
	expect(await brand.evaluate((e: HTMLElement) => getComputedStyle(e).overflowX)).toBe('clip');
	const boxes: Record<string, Box> = { brand: await box(brand) };
	for (const id of ids) boxes[id] = await box(root.getByTestId(id));
	for (const [id, b] of Object.entries(boxes)) {
		expect(b.x, id).toBeGreaterThanOrEqual(header.x - 0.5);
		expect(b.x + b.width, id).toBeLessThanOrEqual(header.x + header.width + 0.5);
	}
	const keys = Object.keys(boxes);
	for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) expect(overlaps(boxes[keys[i]], boxes[keys[j]]), `${keys[i]} / ${keys[j]}`).toBe(false);
	return boxes;
}

test.describe('Navbar: a bare-text brand', () => {
	for (const width of [390, 320]) {
		test(`${width}px: a long bare-text name with a centre search and an icon button at the end is clipped, not run under the centre`, async ({ h }) => {
			await mountAt(h, width, { brandKind: 'bare', end: 'icon', center: true });
			const b = await expectBrandClear(h.page, h.stage, ['center-search', 'end-icon']);
			expect(b['center-search'].width).toBeGreaterThan(60);
			await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Konstantinopoulou Logistics Workspace');
		});
		test(`${width}px: tight, with a long name at the end, the bare-text name gives way instead of the end running over it`, async ({ h }) => {
			await mountAt(h, width, { brandKind: 'bare', end: 'name', center: true });
			await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
			await expectBrandClear(h.page, h.stage, ['center-search', 'end-user']);
			expect(await h.stage.locator('header .e').evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 0.5)).toBe(true);
			await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Konstantinopoulou Logistics Workspace');
		});

		for (const js of [false, true])
			test(`${width}px, server-rendered, ${js ? 'after hydration' : 'without JavaScript'}: the bare-text name does not overlap the centre or the end`, async ({ browser }) => {
				const ctx = await browser.newContext({ baseURL: `http://localhost:${process.env.PW_PORT ?? 5199}`, viewport: { width, height: 800 }, javaScriptEnabled: js });
				try {
					const page = await ctx.newPage();
					await page.goto('/__ssr-navbar-bare');
					if (js) { await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' }); await page.waitForTimeout(100); }
					await expectBrandClear(page, page.locator('body'), ['center-search', 'end-icon']);
				} finally { await ctx.close(); }
			});
	}
});

test.describe('Navbar: a logo wrapped in an element', () => {
	for (const width of [390, 320])
		test(`${width}px: tight, the wrapped logo keeps its size and stays visible while the name is hidden`, async ({ h }) => {
			await mountAt(h, width, { brandKind: 'wrapped', end: 'both', center: true });
			await expect(h.stage.locator('header')).toHaveAttribute('data-tight');
			await expectFits(h, ['center-search', 'end-search', 'end-user']);
			const logo = await box(h.stage.getByTestId('logo'));
			expect(logo.width).toBeGreaterThanOrEqual(20);
			await expect(h.stage.getByTestId('mark')).toBeVisible();
			await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Ruck Tasks');
		});
});
