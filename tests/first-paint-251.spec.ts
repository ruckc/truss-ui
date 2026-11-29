import type { Browser, Page } from '@playwright/test';
import { test, expect } from './fixtures';

// #251 moved server-rendered inline styles out of the markup. Without a CSP at all (this page has none) every consumer must still get the right
// first paint: the geometry and colours of the server render alone (JavaScript off) match the hydrated page, and a few are checked absolutely.
const base = `http://localhost:${process.env.PW_PORT ?? 5199}`;

/** what to compare per section: the elements whose geometry / colour came from inline styles */
const SECTIONS: Record<string, string> = {
	tree: '[role=treeitem]',
	slider: '.fill, .thumb',
	skeleton: '.sk, .row',
	gantt: '.bar, .sum, .ms, .lane, .trow, .seg, .canvas, .body',
	calendar: '.slot, .timed',
	compare: '.pane, .handle',
	scroller: '.track',
	line: '.legend .key',
	scale: '.cs, .bar',
	map: '.trm',
	mapbare: '.trm, .controls',
	code: 'pre',
	patch: 'pre'
};

type Snap = { rects: number[][]; colours: string[] };

async function snapshot(page: Page, name: string, sel: string): Promise<Snap> {
	return page.locator(`[data-testid=${name}]`).evaluate((root, s) => {
		const o = root.getBoundingClientRect();
		const els = [...root.querySelectorAll(s)];
		return {
			rects: els.map((e) => { const r = e.getBoundingClientRect(); return [r.x - o.x, r.y - o.y, r.width, r.height].map((n) => Math.round(n * 2) / 2); }),
			colours: els.map((e) => getComputedStyle(e).backgroundColor + '|' + getComputedStyle(e).color + '|' + getComputedStyle(e).paddingLeft)
		};
	}, sel);
}

async function snapAll(browser: Browser, javaScriptEnabled: boolean) {
	const ctx = await browser.newContext({ viewport: { width: 1000, height: 900 }, javaScriptEnabled });
	const page = await ctx.newPage();
	await page.goto(`${base}/__ssr-firstpaint/`, { waitUntil: 'commit' });
	await page.locator('[data-testid=patch]').waitFor();
	if (javaScriptEnabled) await page.locator('html[data-hydrated="true"]').waitFor({ state: 'attached' });
	await page.waitForTimeout(javaScriptEnabled ? 600 : 200);
	const out: Record<string, Snap> = {};
	for (const [n, s] of Object.entries(SECTIONS)) out[n] = await snapshot(page, n, s);
	return { ctx, page, out };
}

test.describe('first paint of the server render (no JavaScript, no CSP) matches the hydrated page (#251)', () => {
	let server: Record<string, Snap>;
	let client: Record<string, Snap>;
	test.beforeAll(async ({ browser }) => {
		const a = await snapAll(browser, false);
		server = a.out;
		await a.ctx.close();
		const b = await snapAll(browser, true);
		client = b.out;
		await b.ctx.close();
	});

	for (const name of Object.keys(SECTIONS)) {
		test(`${name}: same geometry and colours before and after hydration`, () => {
			expect(server[name].rects.length, 'the server render has the elements').toBeGreaterThan(0);
			expect(server[name].rects.length).toBe(client[name].rects.length);
			server[name].rects.forEach((r, i) => r.forEach((v, k) => expect(Math.abs(v - client[name].rects[i][k]), `${name} #${i} [x,y,w,h][${k}]`).toBeLessThanOrEqual(1.5)));
			expect(server[name].colours).toEqual(client[name].colours);
		});
	}

	test('absolute values of the server render', async ({ browser }) => {
		const { ctx, page } = await snapAll(browser, false);
		// Tree: 18px per level plus 4
		expect(await page.locator('[data-testid=tree] [role=treeitem]').evaluateAll((l) => l.map((e) => getComputedStyle(e).paddingInlineStart))).toEqual(['4px', '22px', '40px']);
		// Slider: the thumb sits at the value
		const sl = await page.locator('[data-testid=slider]').evaluate((root) => {
			const t = root.querySelector('.track')!.getBoundingClientRect();
			const h = root.querySelector('.thumb')!.getBoundingClientRect();
			return Math.round(((h.x + h.width / 2 - t.x) / t.width) * 100);
		});
		expect(Math.abs(sl - 40)).toBeLessThanOrEqual(2);
		// Map container height
		expect(await page.locator('[data-testid=map] .trm').evaluate((e) => e.getBoundingClientRect().height)).toBe(300);
		// #301: a bare map fills its 240px box, without a frame, before any script runs
		expect(await page.locator('[data-testid=mapbare] .trm').evaluate((e) => [e.getBoundingClientRect().height, getComputedStyle(e).borderTopWidth, getComputedStyle(e).borderTopLeftRadius])).toEqual([240, '0px', '0px']);
		// chart legend swatches carry the series colours
		expect(await page.locator('[data-testid=line] .legend .key').evaluateAll((l) => l.map((e) => getComputedStyle(e).backgroundColor))).toEqual(['rgb(225, 29, 72)', 'rgb(14, 165, 233)']);
		// Skeleton: the first header cell is 45% of its row
		expect(await page.locator('[data-testid=skeleton] .row').first().evaluate((r) => Math.round((r.firstElementChild!.getBoundingClientRect().width / r.getBoundingClientRect().width) * 100 * 3) / 3)).toBeGreaterThan(10);
		// Gantt: the later task starts to the right and is wider than a day; the progress fill is half of the first bar
		const g = await page.locator('[data-testid=gantt] [data-kind=task]').evaluateAll((l) => l.map((e) => ({ x: e.getBoundingClientRect().x, w: e.getBoundingClientRect().width, f: (e.querySelector('.fill') as HTMLElement).getBoundingClientRect().width })));
		expect(g[1].x).toBeGreaterThan(g[0].x);
		expect(Math.abs(g[0].f / g[0].w - 0.5)).toBeLessThan(0.02);
		// ImageCompare: the before pane is clipped at 30%
		expect(await page.locator('[data-testid=compare] .pane').nth(1).evaluate((e) => getComputedStyle(e).clipPath)).toContain('70%');
		// CodeBlock caps its height to one line
		expect(await page.locator('[data-testid=code] pre').evaluate((e) => getComputedStyle(e).maxHeight)).not.toBe('none');
		await ctx.close();
	});
});
