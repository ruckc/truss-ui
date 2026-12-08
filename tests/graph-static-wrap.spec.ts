import { test, expect, coverageReport, type Harness } from './fixtures';
import type { Browser } from '@playwright/test';

/**
 * Graph: a static scroll-through mode for read-only graphs on touch screens (#164), wrapped card labels (#165) and a
 * minimap that stays out of the way on small screens (#169).
 */
type N = { id: string; x: number; y: number; label: string; [k: string]: unknown };
const BASE = `http://localhost:${process.env.PW_PORT ?? 5199}`;
const call = (h: Harness, method: string, ...args: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [method, args] as const);
const viewTransform = (h: Harness) => h.stage.locator('.viewport').evaluate((el) => (el as HTMLElement).style.transform);
const scaleOf = async (h: Harness) => Number((await viewTransform(h)).match(/scale\(([\d.]+)\)/)![1]);
/** Layout size of an element (unaffected by the graph's zoom, unlike its bounding box). */
const hOf = (h: Harness, sel: string) => h.stage.locator(sel).evaluate((el) => (el as HTMLElement).offsetHeight);
const rootBox = async (h: Harness) => (await h.stage.locator('.trg').boundingBox())!;

/** A tall, wide flowchart: a zig-zag of steps down the page. */
const flow = (n = 8): { nodes: N[]; edges: { id: string; from: string; to: string }[] } => ({
	nodes: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, label: `Step ${i}`, x: i % 2 ? 340 : 0, y: i * 130 })),
	edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i}`, from: `s${i}`, to: `s${i + 1}` }))
});
const PHONE = { width: 390, height: 844 };
const phoneOpts = (extra: Record<string, unknown> = {}) => ({ width: 340, props: { ...flow(), direction: 'TB', ...extra } });

test.describe('Graph interactive={false} (#164)', () => {
	test('touch-action stays with the browser, controls and minimap are gone, and the default is unchanged', async ({ h }) => {
		await h.mount('Graph', {}, { props: { interactive: false, minimap: true, minimapMinWidth: 0 } });
		const root = h.stage.locator('.trg');
		await expect(root).toHaveAttribute('data-static', 'true');
		expect(await root.evaluate((el) => getComputedStyle(el).touchAction)).toBe('auto');
		expect(await root.evaluate((el) => getComputedStyle(el).cursor)).toBe('default');
		await expect(h.stage.locator('.controls')).toHaveCount(0);
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
		await expect(root).toHaveAttribute('aria-label', /^Graph\. Arrow keys move between nodes, Enter collapses or expands\.$/);
		await h.mount('Graph', {}, { props: { minimap: true } });
		expect(await h.stage.locator('.trg').evaluate((el) => getComputedStyle(el).touchAction)).toBe('none');
		await expect(h.stage.locator('.controls')).toHaveCount(1);
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
	});

	test('wheel and drag do not pan or zoom, nodes do not move even when editable, and wheel events are left to the page', async ({ h }) => {
		await h.mount('Graph', {}, { props: { interactive: false, editable: true } });
		const t0 = await viewTransform(h);
		const wheel = () => h.stage.locator('.trg').evaluate((el) => {
			const e = new WheelEvent('wheel', { deltaY: -400, bubbles: true, cancelable: true });
			el.dispatchEvent(e);
			return e.defaultPrevented;
		});
		expect(await wheel()).toBe(false);
		const box = await rootBox(h);
		await h.page.mouse.move(box.x + 6, box.y + box.height - 6);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 120, box.y + box.height - 60, { steps: 4 });
		await h.page.mouse.up();
		const n = h.stage.locator('.node[data-id="b"]');
		const before = (await n.boundingBox())!;
		await h.page.mouse.move(before.x + 40, before.y + 10);
		await h.page.mouse.down();
		await h.page.mouse.move(before.x + 140, before.y + 80, { steps: 4 });
		await h.page.mouse.up();
		expect(await n.boundingBox()).toEqual(before);
		expect(await viewTransform(h)).toBe(t0);
		expect((await h.val('nodes')).find((x: N) => x.id === 'b')).toMatchObject({ x: 260, y: 0 });
		// the interactive default still captures the wheel
		await h.mount('Graph', {}, {});
		expect(await wheel()).toBe(true);
	});

	test('no drag-to-connect, no delete, no zoom or fit keys; the graph is read-only whatever `editable` says', async ({ h }) => {
		await h.mount('Graph', {}, { props: { interactive: false, editable: true, connectable: true } });
		await expect(h.stage.locator('.port[data-connectable="true"]')).toHaveCount(0);
		const t0 = await viewTransform(h);
		await h.stage.locator('.node[data-id="a"]').focus();
		for (const k of ['+', '-', '0', 'Delete']) await h.page.keyboard.press(k);
		expect(await viewTransform(h)).toBe(t0);
		expect(await h.stage.locator('.node').count()).toBe(4);
		await call(h, 'zoomTo', 'a', { scale: 2 }); // zoomTo is programmatic: still allowed
		await h.mount('Graph', {}, { props: { interactive: false } });
		await expect(h.stage.getByRole('button', { name: 'Auto layout' })).toHaveCount(0);
	});

	test('node clicks still work: a tap selects and reports; the background tap clears; keyboard focus and Enter work', async ({ h }) => {
		await h.mount('Graph', {}, { props: { interactive: false, collapsed: [] }, bind: ['collapsed'], fns: { onnodeclick: "(ev) => (n, e) => ev('click', n.id, e.type)" } });
		await h.stage.locator('.node[data-id="b"] .label').click();
		expect(await h.events('click')).toEqual([{ name: 'click', args: ['b', 'click'] }]);
		expect(await h.val('selected')).toEqual(['b']);
		const box = await rootBox(h);
		await h.page.mouse.click(box.x + 6, box.y + box.height - 6);
		expect(await h.val('selected')).toEqual([]);
		// arrows hop between nodes without panning; Enter reports and toggles collapse
		await h.stage.locator('.node[data-id="a"]').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.node[data-id="b"]')).toBeFocused();
		expect(await h.val('selected')).toEqual(['b']);
		await h.page.keyboard.press('Enter');
		expect((await h.events('click')).at(-1)!.args).toEqual(['b', 'keydown']);
		expect(await h.val('collapsed')).toEqual(['b']);
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toEqual([]);
	});

	test('fit="width" on a phone: scaled to the container width, height follows the content, nothing is clipped or scrolls inside', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Graph', {}, phoneOpts({ interactive: false, fit: 'width', height: 300 }));
		const box = await rootBox(h);
		const k = await scaleOf(h);
		expect(box.width).toBeLessThanOrEqual(340);
		// content is 180 + 340 = 520 wide, 7 * 130 + 56 = 966 tall
		expect(k).toBeCloseTo((box.width - 2 - 32) / 520, 2);
		expect(k).toBeLessThan(1);
		expect(box.height).toBeGreaterThan(300); // `height` is ignored in this mode
		expect(Math.abs(box.height - 2 - (966 * k + 32))).toBeLessThan(2);
		const inner = await h.stage.locator('.trg').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth }));
		expect(inner.sh).toBeLessThanOrEqual(inner.ch);
		expect(inner.sw).toBeLessThanOrEqual(inner.cw);
		for (let i = 0; i < 8; i++) {
			const b = (await h.stage.locator(`.node[data-id="s${i}"]`).boundingBox())!;
			expect(b.x).toBeGreaterThanOrEqual(box.x);
			expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width + 0.5);
			expect(b.y).toBeGreaterThanOrEqual(box.y);
			expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height + 0.5);
		}
		// resizing the container re-fits
		await h.stage.evaluate((el) => { el.style.width = '260px'; });
		await expect.poll(async () => (await rootBox(h)).height).toBeLessThan(box.height);
		expect(await scaleOf(h)).toBeLessThan(k);
		// `fit()` and the zoom keys keep the width fit
		await call(h, 'fit');
		expect(await scaleOf(h)).toBeLessThan(k);
	});

	test('fit="width" never enlarges past 100%, ignores `height`, and an empty graph keeps the given height', async ({ h }) => {
		await h.mount('Graph', {}, { width: 900, props: { fit: 'width', height: 700, nodes: [{ id: 'a', label: 'A', x: 50, y: 40 }, { id: 'b', label: 'B', x: 300, y: 40 }], edges: [] } });
		expect(await scaleOf(h)).toBe(1);
		const box = await rootBox(h);
		expect(box.height).toBeLessThan(200);
		await h.mount('Graph', {}, { props: { fit: 'width', height: 260, nodes: [], edges: [] } });
		expect((await rootBox(h)).height).toBe(260);
		// interactive + fit="width": still a width fit (and still pannable)
		await h.mount('Graph', {}, phoneOpts({ fit: 'width' }));
		expect(await scaleOf(h)).toBeLessThan(1);
	});

	test('a real touch swipe over a static graph scrolls the page; over an interactive one it does not', async ({ browser }) => {
		// two fresh touch pages, each loading the whole harness: more than the default budget on a slow runner
		test.setTimeout(120_000);
		const swipe = async (props: Record<string, unknown>) => {
			const { page, close } = await touchPage(browser);
			try {
				await page.evaluate(([p]) => (window as any).__h.mount('Graph', {}, { width: 340, props: p }), [{ ...flow(18), direction: 'TB', fit: 'width', ...props }] as const);
				await page.waitForSelector('.trg .node');
				const root = (await page.locator('.trg').boundingBox())!;
				expect(root.height).toBeGreaterThan(PHONE.height); // taller than the screen: the page must scroll through it
				expect(await page.evaluate(() => window.scrollY)).toBe(0);
				const cdp = await page.context().newCDPSession(page);
				const x = root.x + root.width / 2, y = 600;
				// a finger drag, as raw touch events (the browser decides from touch-action whether it scrolls the page)
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
				for (let i = 1; i <= 10; i++) {
					await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - i * 30 }] });
					await page.waitForTimeout(16);
				}
				await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
				await page.waitForTimeout(400);
				return await page.evaluate(() => window.scrollY);
			} finally { await close(); }
		};
		expect(await swipe({ interactive: false })).toBeGreaterThan(100);
		// the same graph, interactive, traps the touch: the page does not scroll
		expect(await swipe({ interactive: true })).toBe(0);
	});

	test('touch taps still reach onnodeclick', async ({ browser }) => {
		test.setTimeout(90_000); // a fresh touch page loads the whole harness
		const { page, close } = await touchPage(browser);
		try {
			await page.evaluate(([p]) => (window as any).__h.mount('Graph', {}, { width: 340, props: p, fns: { onnodeclick: "(ev) => (n) => ev('tap', n.id)" } }), [{ ...flow(3), direction: 'TB', fit: 'width', interactive: false }] as const);
			await page.locator('.node[data-id="s1"]').tap();
			expect((await page.evaluate(() => (window as any).__h.state())).events).toEqual([{ name: 'tap', args: ['s1'] }]);
		} finally { await close(); }
	});
});

/** A phone-sized context with a touchscreen. The harness page is shared per worker and mouse-only, so this opens its own. */
async function touchPage(browser: Browser) {
	const ctx = await browser.newContext({ baseURL: BASE, viewport: PHONE, hasTouch: true, isMobile: true });
	const page = await ctx.newPage();
	const coverage = process.env.COVERAGE === '1';
	if (coverage) await page.coverage.startJSCoverage({ resetOnNavigation: false });
	await page.goto(`${BASE}/__harness`);
	await page.locator('#stage[data-ready="true"]').waitFor();
	return {
		page,
		close: async () => {
			if (coverage) {
				const mcr = coverageReport(`graph-touch-${process.pid}-${Date.now()}`);
				await mcr.add(await page.coverage.stopJSCoverage());
				await mcr.generate();
			}
			await ctx.close();
		}
	};
}

test.describe('Graph card text wraps (#165)', () => {
	const NARROW = { id: 'a', label: 'Supply-chain review', subtitle: 'Verify every transitive dependency', x: 0, y: 0, width: 136 };
	const lines = (h: Harness, id: string, cls: string) => h.stage.locator(`.node[data-id="${id}"] .${cls}`).evaluate((el) => {
		const cs = getComputedStyle(el);
		return Math.round((el as HTMLElement).offsetHeight / parseFloat(cs.lineHeight));
	});

	test('long labels and subtitles wrap to two lines and are clipped with an ellipsis after the second', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: [NARROW, { id: 'b', label: 'Bump dependencies', x: 200, y: 0, width: 136 }, { id: 'c', label: 'Ship it quickly and safely every single time today', subtitle: 'ok', x: 400, y: 0, width: 136 }], edges: [] } });
		expect(await lines(h, 'a', 'label')).toBe(2);
		expect(await lines(h, 'a', 'subtitle')).toBe(2);
		expect(await lines(h, 'b', 'label')).toBe(2); // 'Bump dependencies' no longer reads 'Bump depe…'
		const text = await h.stage.locator('.node[data-id="b"] .label').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, clamp: getComputedStyle(el).getPropertyValue('-webkit-line-clamp') }));
		expect(text.clamp).toBe('2');
		expect(text.sh).toBeLessThanOrEqual(text.ch + 1); // all of it shows
		// a label that needs three lines is clipped to two
		expect(await lines(h, 'c', 'label')).toBe(2);
		const c = await h.stage.locator('.node[data-id="c"] .label').evaluate((el) => el.scrollHeight > el.clientHeight);
		expect(c).toBe(true);
	});

	test('the card grows to fit its text, the text never spills out, and edges meet the taller card', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: [NARROW, { id: 'b', label: 'Done', x: 300, y: 0, width: 136 }], edges: [{ id: 'e', from: 'a', to: 'b' }] } });
		const a = await hOf(h, '.node[data-id="a"]');
		expect(a).toBeGreaterThan(56);
		expect(await hOf(h, '.node[data-id="a"] .content')).toBeLessThanOrEqual(a - 2);
		expect(await hOf(h, '.node[data-id="b"]')).toBe(56);
		// the edge leaves the middle of the right side of the tall card
		const start = await h.stage.locator('.edge .line').evaluate((p) => { const pt = (p as SVGPathElement).getPointAtLength(0); return { x: pt.x, y: pt.y }; });
		const style = await h.stage.locator('.node[data-id="a"]').evaluate((el) => ({ top: parseFloat((el as HTMLElement).style.top), h: parseFloat((el as HTMLElement).style.height), left: parseFloat((el as HTMLElement).style.left), w: parseFloat((el as HTMLElement).style.width) }));
		expect(style.h).toBeGreaterThan(56);
		expect(start.y).toBeCloseTo(style.top + style.h / 2, 0);
		expect(start.x).toBeCloseTo(style.left + style.w, 0);
		// the minimap tile follows the same height
		await h.mount('Graph', {}, { props: { minimap: true, minimapMinWidth: 0, nodes: [NARROW], edges: [] } });
		const tile = await h.stage.locator('.mmn').evaluate((r) => ({ w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')) }));
		expect(tile.h / tile.w).toBeCloseTo(style.h / 136, 1);
	});

	test('labelLines={1} truncates on one line again and keeps the default height; 3 gives three lines', async ({ h }) => {
		await h.mount('Graph', {}, { props: { labelLines: 1, nodes: [NARROW], edges: [] } });
		expect(await lines(h, 'a', 'label')).toBe(1);
		expect(await lines(h, 'a', 'subtitle')).toBe(1);
		expect(await hOf(h, '.node[data-id="a"]')).toBe(56);
		await h.mount('Graph', {}, { props: { labelLines: 3, nodes: [{ id: 'a', label: 'One two three four five six seven eight nine ten eleven twelve', x: 0, y: 0, width: 136 }], edges: [] } });
		expect(await lines(h, 'a', 'label')).toBe(3);
		expect(await hOf(h, '.node[data-id="a"]')).toBeGreaterThan(56);
		await h.mount('Graph', {}, { props: { labelLines: 0, nodes: [NARROW], edges: [] } });
		expect(await lines(h, 'a', 'label')).toBe(1); // clamped to at least one
	});

	test('estimator corners: long unbroken words, words after text, empty labels, an explicit height, shapes and custom renderers', async ({ h }) => {
		const W = 136;
		const nodes: N[] = [
			{ id: 'solo', label: 'Supercalifragilisticexpialidocious', subtitle: 'x', x: 0, y: 0, width: W },
			{ id: 'after', label: 'ab Supercalifragilisticexpialidocious', subtitle: 'x', x: 200, y: 0, width: W },
			{ id: 'two', label: 'Supercalifragilisticexpialidocious Supercalifragilisticexpialidocious', subtitle: 'x', x: 400, y: 0, width: W },
			{ id: 'fit', label: 'abc defg', x: 600, y: 0, width: W },
			{ id: 'empty', label: '', x: 800, y: 0, width: W },
			{ id: 'fixed', label: 'Supply-chain review of everything', subtitle: 'long long long long long long', x: 1000, y: 0, width: W, height: 40 },
			{ id: 'circle', label: 'Supply-chain review of everything', x: 1200, y: 0, width: 96, height: 96, shape: 'circle' }
		];
		await h.mount('Graph', {}, { props: { nodes, edges: [] } });
		const hs = Object.fromEntries(await Promise.all(nodes.map(async (n) => [n.id, await hOf(h, `.node[data-id="${n.id}"]`)])));
		expect(hs.solo).toBeGreaterThan(56);
		expect(hs.after).toBeGreaterThan(56);
		expect(hs.two).toBeGreaterThan(56);
		expect(hs.fit).toBe(56);
		expect(hs.empty).toBe(56);
		expect(hs.fixed).toBe(40);
		expect(hs.circle).toBe(96);
		// a custom renderer owns its size: no wrapping estimate
		await h.mount('Graph', { node: true }, { props: { nodes: [{ id: 'x', label: 'Supply-chain review of everything', x: 0, y: 0, width: W }], edges: [] } });
		expect(await hOf(h, '.node[data-id="x"]')).toBe(56);
	});

	test('auto layout spaces cards by their wrapped height, and a relayout keeps the data free of estimated heights', async ({ h }) => {
		const labels = ['Supply-chain review of dependencies', 'Bump dependencies and rebuild everything', 'Publish the release notes today'];
		const nodes: N[] = [{ id: 'r', label: 'Root', x: 0, y: 0, width: 136 }, ...labels.map((label, i) => ({ id: `k${i}`, label, subtitle: 'A long subtitle that wraps twice', x: 0, y: 0, width: 136 }))];
		const edges = labels.map((_, i) => ({ id: `e${i}`, from: 'r', to: `k${i}` }));
		await h.mount('Graph', {}, { props: { nodes, edges } });
		await call(h, 'layout');
		await h.settle();
		const boxes = await Promise.all([0, 1, 2].map((i) => h.stage.locator(`.node[data-id="k${i}"]`).evaluate((el) => ({ y: (el as HTMLElement).offsetTop, height: (el as HTMLElement).offsetHeight }))));
		boxes.sort((p, q) => p.y - q.y);
		for (let i = 1; i < boxes.length; i++) expect(boxes[i].y - (boxes[i - 1].y + boxes[i - 1].height)).toBeGreaterThanOrEqual(20);
		expect(boxes[0].height).toBeGreaterThan(56);
		const saved = await h.val('nodes');
		expect(saved.some((n: N) => 'height' in n)).toBe(false);
		// force and radial layouts take the same sizes
		for (const layout of ['force', 'radial']) {
			await h.mount('Graph', {}, { props: { nodes, edges, layout } });
			const bs = await h.stage.locator('.node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()).map((r) => ({ x: r.x, y: r.y, w: r.width, h: r.height })));
			for (let i = 0; i < bs.length; i++)
				for (let j = i + 1; j < bs.length; j++) {
					const p = bs[i], q = bs[j];
					expect(p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h).toBe(false);
				}
		}
	});
});

test.describe('Graph minimap on small screens (#169)', () => {
	test('hidden below the width threshold so it cannot cover nodes; shown on wide graphs', async ({ h }) => {
		await h.page.setViewportSize(PHONE);
		await h.mount('Graph', {}, phoneOpts({ minimap: true, fit: undefined }));
		await expect(h.stage.locator('.trg .node')).toHaveCount(8);
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
		await h.mount('Graph', {}, { width: 900, props: { minimap: true } });
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
	});

	test('opt in on a phone with minimapMinWidth, and raise the threshold on a wide graph', async ({ h }) => {
		await h.mount('Graph', {}, phoneOpts({ minimap: true, minimapMinWidth: 0 }));
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
		await h.mount('Graph', {}, { width: 900, props: { minimap: true, minimapMinWidth: 1000 } });
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
	});

	test('follows the container: appears when the graph grows past the threshold and goes when it shrinks', async ({ h }) => {
		await h.mount('Graph', {}, { width: 700, props: { minimap: true } });
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
		await h.stage.evaluate((el) => { el.style.width = '360px'; });
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
		await h.stage.evaluate((el) => { el.style.width = '700px'; });
		await expect(h.stage.locator('.minimap')).toHaveCount(1);
	});
});
