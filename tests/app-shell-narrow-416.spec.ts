import { test, expect } from './fixtures';

// #416: at phone widths, a search button in AppShell's `center` overlapped the brand. The brand name now truncates (an ellipsis) and the end
// region keeps its content's width, so nothing in the bar overlaps; above that the centre stays centred.

type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5;

async function geometry(h: any) {
	const header = h.stage.locator('header').first();
	const nameEl = header.locator('a.brand .name');
	const box = async (l: any) => (await l.boundingBox()) as Box;
	return {
		header: await box(header),
		brand: await box(header.locator('a.brand')),
		mark: await box(header.getByTestId('mark')),
		center: await box(header.getByTestId('center-search')),
		connect: await box(header.getByTestId('connect-link')),
		account: await box(header.getByTestId('account-menu')),
		truncated: await nameEl.evaluate((e: HTMLElement) => e.scrollWidth > e.clientWidth + 0.5),
		ellipsis: await nameEl.evaluate((e: HTMLElement) => getComputedStyle(e).textOverflow)
	};
}

const mountAt = async (h: any, width: number, props: Record<string, unknown> = {}) => {
	await h.page.setViewportSize({ width, height: 700 });
	await h.mount('AppShell', {}, { width, props: { center: 'search', avatar: true, ...props } });
};

function expectNoOverlap(g: Awaited<ReturnType<typeof geometry>>) {
	// every part of the bar is inside it, and none covers another
	for (const k of ['brand', 'center', 'connect', 'account'] as const) {
		expect(g[k].x, k).toBeGreaterThanOrEqual(g.header.x - 0.5);
		expect(g[k].x + g[k].width, k).toBeLessThanOrEqual(g.header.x + g.header.width + 0.5);
	}
	expect(overlaps(g.brand, g.center), 'brand / center').toBe(false);
	expect(overlaps(g.center, g.connect), 'center / actions').toBe(false);
	expect(overlaps(g.center, g.account), 'center / account').toBe(false);
	expect(overlaps(g.brand, g.connect), 'brand / actions').toBe(false);
	// the mark never shrinks
	expect(g.mark.width).toBe(20);
}

test.describe('AppShell at phone widths (#416)', () => {
	for (const theme of ['light', 'dark'] as const)
		for (const width of [390, 320])
			test(`${width}px, ${theme}: a search button in center does not overlap the brand, which truncates`, async ({ h }) => {
				await h.theme(theme);
				await mountAt(h, width);
				const g = await geometry(h);
				expectNoOverlap(g);
				expect(g.truncated).toBe(true);
				expect(g.ellipsis).toBe('ellipsis');
				// the full name is still the link's accessible name
				await expect(h.stage.locator('header a.brand')).toHaveAccessibleName('Ruck Tasks');
				// the search button keeps its full size
				expect(g.center.width).toBeGreaterThan(60);
				expect(await h.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
			});

	for (const width of [390, 320])
		test(`${width}px, right to left: no overlap, the brand at the right`, async ({ h }) => {
			await h.page.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
			await mountAt(h, width);
			const g = await geometry(h);
			expectNoOverlap(g);
			expect(g.brand.x).toBeGreaterThan(g.center.x);
			expect(g.truncated).toBe(true);
		});

	test('with the navigation toggle and a start slot the bar still fits at 320px', async ({ h }) => {
		await mountAt(h, 320, { navToggle: true, sidebar: true });
		const g = await geometry(h);
		expectNoOverlap(g);
		const toggle = (await h.stage.getByTestId('nav-toggle').boundingBox()) as Box;
		expect(overlaps(toggle, g.brand)).toBe(false);
		expect(toggle.width).toBeGreaterThan(30);
	});

	test('signed out at 320px: the end keeps the whole sign-in button and the brand gives way', async ({ h }) => {
		await mountAt(h, 320, { signedIn: false, install: true });
		const header = h.stage.locator('header').first();
		const box = async (l: any) => (await l.boundingBox()) as Box;
		const [hd, brand, center, signIn, end] = await Promise.all([box(header), box(header.locator('a.brand')), box(header.getByTestId('center-search')), box(header.getByTestId('sign-in')), box(header.locator('.e'))]);
		expect(overlaps(brand, center)).toBe(false);
		expect(overlaps(center, signIn)).toBe(false);
		expect(signIn.x + signIn.width).toBeLessThanOrEqual(hd.x + hd.width + 0.5);
		// nothing in the end region overflows it
		expect(await header.locator('.e').evaluate((e: HTMLElement) => e.scrollWidth <= e.clientWidth + 0.5)).toBe(true);
		expect(end.x).toBeGreaterThanOrEqual(center.x + center.width - 0.5);
	});

	test('with room the brand is whole and the centre stays centred', async ({ h }) => {
		await mountAt(h, 1000);
		const g = await geometry(h);
		expectNoOverlap(g);
		expect(g.truncated).toBe(false);
		const mid = g.center.x + g.center.width / 2;
		expect(Math.abs(mid - (g.header.x + g.header.width / 2))).toBeLessThanOrEqual(1);
	});
});
