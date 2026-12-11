import { test, expect, type Harness } from './fixtures';
import { FR } from '../src/harness/french';
import { sample, title, wanted } from './helpers';

/** Explorer mode for the graph add-on: force/radial layouts, viewer API, shapes, legend, traversal, large graphs. */
type N = { id: string; x: number; y: number; label: string; width?: number; height?: number };

/**
 * Wall-clock budgets are measured on whatever runner the shard got. CI's shared runners (with V8 coverage on) run this spec 1.5-2.5x
 * slower than an idle one: the 1000-node mount took 5.6-7.1 s on main's runs and 8.8-11.5 s on a busy runner, against 8 s. The
 * budget catches a runaway layout or render (tens of seconds), not a slow machine, so it doubles under CI or coverage (as in #370).
 */
const SLOW = process.env.CI || process.env.COVERAGE === '1' ? 2 : 1;

const tree = (n: number) => ({
	nodes: Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `Node ${i}`, x: 0, y: 0 })),
	edges: Array.from({ length: n - 1 }, (_, i) => ({ id: `e${i + 1}`, from: `n${Math.floor(i / 2)}`, to: `n${i + 1}` }))
});

const overlaps = (ns: N[]) => {
	let bad = 0;
	for (let i = 0; i < ns.length; i++)
		for (let j = i + 1; j < ns.length; j++) {
			const a = ns[i], b = ns[j];
			if (a.x < b.x + (b.width ?? 180) && b.x < a.x + (a.width ?? 180) && a.y < b.y + (b.height ?? 56) && b.y < a.y + (a.height ?? 56)) bad++;
		}
	return bad;
};

const call = (h: Harness, method: string, ...args: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [method, args] as const);
/** Distance from a node's centre to the graph's centre, in screen pixels. */
const offCentre = (h: Harness, id: string) =>
	h.stage.evaluate((el, i) => {
		const r = el.querySelector('.trg')!.getBoundingClientRect(), n = el.querySelector(`.node[data-id="${i}"]`)!.getBoundingClientRect();
		return Math.hypot(n.x + n.width / 2 - (r.x + r.width / 2), n.y + n.height / 2 - (r.y + r.height / 2));
	}, id);
const dimmed = (h: Harness) => h.stage.locator('.node[data-dim="true"]').count();

test.describe('Graph layouts (pure)', () => {
	test('forceLayout: deterministic per seed, finite, non-overlapping', async ({ h }) => {
		const { nodes, edges } = tree(40);
		const a = await h.lib<N[]>('graphLayout.forceLayout', nodes, edges, { seed: 7 });
		const b = await h.lib<N[]>('graphLayout.forceLayout', nodes, edges, { seed: 7 });
		const c = await h.lib<N[]>('graphLayout.forceLayout', nodes, edges, { seed: 8 });
		expect(a).toEqual(b);
		expect(a).not.toEqual(c);
		expect(a.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y) && n.x >= 0 && n.y >= 0)).toBe(true);
		expect(overlaps(a)).toBe(0);
		expect(a.map((n) => n.id)).toEqual(nodes.map((n) => n.id));
	});
	test('forceLayout: edge cases (empty, single, duplicate positions, loops, dangling edges)', async ({ h }) => {
		expect(await h.lib('graphLayout.forceLayout', [], [])).toEqual([]);
		const one = await h.lib<N[]>('graphLayout.forceLayout', [{ id: 'a', x: 5, y: 5, label: 'A' }], []);
		expect(one).toHaveLength(1);
		const { nodes } = tree(6);
		const out = await h.lib<N[]>('graphLayout.forceLayout', nodes, [{ id: 'l', from: 'n0', to: 'n0' }, { id: 'd', from: 'n0', to: 'zzz' }]);
		expect(out.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
		expect(overlaps(out)).toBe(0);
	});
	test('radialLayout: root in the middle, rings by distance, disconnected parts placed', async ({ h }) => {
		const { nodes, edges } = tree(15);
		const out = await h.lib<N[]>('graphLayout.radialLayout', [...nodes, { id: 'lone', label: 'Lone', x: 0, y: 0 }], edges, { root: 'n0' });
		const centre = (id: string) => { const n = out.find((x) => x.id === id)!; return { x: n.x + 90, y: n.y + 28 }; };
		const r0 = centre('n0');
		const dist = (id: string) => Math.hypot(centre(id).x - r0.x, centre(id).y - r0.y);
		expect(out.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
		expect(dist('n1')).toBeCloseTo(dist('n2'), 0); // same ring
		expect(dist('n3')).toBeGreaterThan(dist('n1'));
		expect(Math.abs(dist('lone') - dist('n1'))).toBeLessThan(3); // unreachable parts hang off the root
		expect(overlaps(out)).toBe(0);
		// default root = first node without an incoming edge
		const def = await h.lib<N[]>('graphLayout.radialLayout', nodes, edges);
		expect(def).toEqual(await h.lib('graphLayout.radialLayout', nodes, edges, { root: 'n0' }));
	});
});

if (wanted('GraphExplorer'))
	test.describe('GraphExplorer matrix', () => {
		for (const [i, c] of sample('GraphExplorer').entries())
			test(title(i, c), async ({ h }) => {
				await h.mount('GraphExplorer', c);
				const G = h.stage;
				await expect(G.locator('.node')).toHaveCount(12);
				await expect(G.locator('.legend')).toHaveCount(c.legend ? 1 : 0);
				await expect(G.locator('.node[data-shape="circle"]')).toHaveCount(c.shapes ? 4 : 0);
				await expect(G.locator('.node[data-shape="diamond"]')).toHaveCount(c.shapes ? 4 : 0);
				const label = (await G.locator('.trg').getAttribute('aria-label')) ?? '';
				expect((c.labels ? /Éditeur/ : /editor/i).test(label)).toBe(!!c.editable);
				expect(await G.evaluate((el) => el.innerHTML.match(/NaN|undefined/g)?.length ?? 0)).toBe(0);
				if (c.layout !== 'layered') expect(overlaps(await h.val('nodes'))).toBe(0);
				expect(await h.audit()).toEqual([]);
			});
	});

test.describe('Graph explorer', () => {
	test('layout prop runs force and radial on mount; layered keeps positions', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true });
		const before = await h.val('nodes');
		expect(before[1].x).toBe(220);
		await h.mount('GraphExplorer', { layout: 'force', editable: true });
		const f = await h.val('nodes');
		expect(f.some((n: N, i: number) => n.x !== before[i].x || n.y !== before[i].y)).toBe(true);
		await h.mount('GraphExplorer', { layout: 'radial', editable: true });
		const r = await h.val('nodes');
		expect(overlaps(r)).toBe(0);
		await h.stage.getByRole('button', { name: 'Auto layout' }).click(); // re-runs the chosen algorithm
		expect(overlaps(await h.val('nodes'))).toBe(0);
	});

	test('zoomTo centres a node and sets the scale; center() and fit() keep everything reachable', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'radial' });
		expect(await call(h, 'zoomTo', 'n7', { scale: 1.5 })).toBe(true);
		await h.settle();
		expect(await offCentre(h, 'n7')).toBeLessThan(2);
		const w = await h.stage.locator('.node[data-id="n7"]').evaluate((el) => el.getBoundingClientRect().width);
		expect(w).toBeCloseTo(180 * 1.5, 0);
		expect(await call(h, 'zoomTo', 'nope')).toBe(false);
		await call(h, 'fit');
		await call(h, 'center');
		await h.settle();
		const box = await h.stage.locator('.trg').boundingBox();
		for (const n of await h.stage.locator('.node').all()) {
			const b = (await n.boundingBox())!;
			expect(b.x).toBeGreaterThanOrEqual(box!.x - 1);
			expect(b.x + b.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
		}
	});

	test('highlight dims everything but the up/down neighbourhood; clearHighlight restores', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered' });
		await call(h, 'highlight', 'n3', 'down'); // n3 -> n7, n8
		await h.settle();
		expect(await dimmed(h)).toBe(9);
		await expect(h.stage.locator('.node[data-id="n7"]')).not.toHaveAttribute('data-dim', 'true');
		await expect(h.stage.locator('.node[data-id="n2"]')).toHaveAttribute('data-dim', 'true');
		expect(await h.stage.locator('.edge[data-dim="false"]').count()).toBe(2);
		await call(h, 'highlight', 'n7', 'up'); // n3, n1, n0 (and the n4 -> n1 cycle)
		await h.settle();
		await expect(h.stage.locator('.node[data-id="n0"]')).not.toHaveAttribute('data-dim', 'true');
		await expect(h.stage.locator('.node[data-id="n8"]')).toHaveAttribute('data-dim', 'true');
		await call(h, 'clearHighlight');
		await h.settle();
		expect(await dimmed(h)).toBe(0);
	});

	test('collapse hides descendants and their edges; expand (API, badge, Enter key) brings them back', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered' });
		const edges0 = await h.stage.locator('.edge').count();
		await call(h, 'collapse', 'n1');
		await h.settle();
		await expect(h.stage.locator('.node')).toHaveCount(6);
		expect(await h.stage.locator('.edge').count()).toBeLessThan(edges0);
		expect(await h.val('collapsed')).toEqual(['n1']);
		await expect(h.stage.locator('.node[data-id="n1"]')).toHaveAttribute('data-collapsed', 'true');
		expect(await call(h, 'zoomTo', 'n7')).toBe(false); // hidden
		await h.stage.getByRole('button', { name: /^Expand Node 1/ }).click();
		await expect(h.stage.locator('.node')).toHaveCount(12);
		await h.stage.locator('.node[data-id="n1"]').focus();
		await h.page.keyboard.press('Enter');
		await expect(h.stage.locator('.node')).toHaveCount(6);
		await call(h, 'expand', 'n1');
		await expect(h.stage.locator('.node')).toHaveCount(12);
		await call(h, 'collapse', 'n8'); // leaf: nothing hidden, still valid
		await expect(h.stage.locator('.node')).toHaveCount(12);
	});

	test('legend lists kinds and its edge entries filter edges by kind', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', legend: true });
		const L = h.stage.locator('.legend');
		await expect(L.locator('.lg-node')).toHaveCount(5);
		const total = await h.stage.locator('.edge').count();
		const danger = await h.stage.locator('.edge[data-kind="danger"]').count();
		expect(danger).toBeGreaterThan(0);
		await L.getByRole('button', { name: 'Danger' }).click();
		await expect(h.stage.locator('.edge[data-kind="danger"]')).toHaveCount(0);
		await expect(h.stage.locator('.edge')).toHaveCount(total - danger);
		expect(await h.val('hiddenEdgeKinds')).toEqual(['danger']);
		await expect(L.getByRole('button', { name: 'Danger' })).toHaveAttribute('aria-pressed', 'false');
		await L.getByRole('button', { name: 'Danger' }).click();
		await expect(h.stage.locator('.edge')).toHaveCount(total);
	});

	test('read-only graph: arrows traverse neighbours without moving them; editable graph still moves', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: false });
		const G = h.stage;
		await expect(G.getByRole('button', { name: 'Auto layout' })).toHaveCount(0);
		expect(await G.locator('.trg').getAttribute('aria-label')).not.toMatch(/editor/i);
		const before = JSON.stringify(await h.val('nodes'));
		await G.locator('.node[data-id="n0"]').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(G.locator('.node[data-id="n1"]')).toBeFocused();
		expect(await h.val('selected')).toEqual(['n1']);
		await h.page.keyboard.press('ArrowRight');
		await expect(G.locator('.node[data-id="n2"]')).toBeFocused();
		await h.page.keyboard.press('ArrowLeft');
		await expect(G.locator('.node[data-id="n1"]')).toBeFocused();
		await h.page.keyboard.press('ArrowUp'); // nothing above: stays put
		await expect(G.locator('.node[data-id="n1"]')).toBeFocused();
		expect(JSON.stringify(await h.val('nodes'))).toBe(before);
		// no mutation affordances: Delete does nothing, dragging does not move
		await h.page.keyboard.press('Delete');
		await expect(G.locator('.node')).toHaveCount(12);
		const box = (await G.locator('.node[data-id="n1"]').boundingBox())!;
		await h.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
		await h.page.mouse.down();
		await h.page.mouse.move(box.x + 120, box.y + 90, { steps: 5 });
		await h.page.mouse.up();
		expect(JSON.stringify(await h.val('nodes'))).toBe(before);

		await h.mount('GraphExplorer', { layout: 'layered', editable: true });
		const x0 = (await h.val('nodes'))[1].x;
		await G.locator('.node[data-id="n1"]').click();
		await h.page.keyboard.press('ArrowRight');
		expect((await h.val('nodes'))[1].x).toBe(x0 + 8);
	});

	test('traversal pans a far node into view', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: false });
		await call(h, 'zoomTo', 'n0', { scale: 1.5 });
		const n = h.stage.locator('.node[data-id="n0"]');
		await n.focus();
		for (let i = 0; i < 4; i++) await h.page.keyboard.press('ArrowRight');
		const box = (await h.stage.locator('.trg').boundingBox())!;
		const b = (await h.stage.locator('.node[data-id="n4"]').boundingBox())!;
		expect(b.x + b.width).toBeLessThanOrEqual(box.x + box.width);
		expect(b.x).toBeGreaterThanOrEqual(box.x);
		await expect(h.stage.locator('.node[data-id="n4"]')).toBeFocused();
	});
});

test.describe('Graph large', () => {
	for (const n of [500, 1000])
		test(`${n} nodes: mounts within budget, culls the DOM, pans and zooms smoothly`, async ({ h }) => {
			test.setTimeout(60_000);
			const t0 = Date.now();
			await h.mount('GraphExplorer', { n, layout: 'force', editable: false, edgeType: 'avoid' });
			const mountMs = Date.now() - t0;
			expect(mountMs, `mount took ${mountMs}ms`).toBeLessThan(8000 * SLOW);
			await expect(h.stage.locator('.node').first()).toBeVisible();

			// zoomed in on one node: only the neighbourhood is in the DOM, edges are culled with it
			await call(h, 'zoomTo', `n${n / 2}`, { scale: 1 });
			await h.settle(150);
			const dom = await h.stage.locator('.node').count();
			expect(dom).toBeGreaterThan(0);
			expect(dom).toBeLessThan(n * 0.4);
			expect(await h.stage.locator('.edge').count()).toBeLessThan(n);
			expect(await offCentre(h, `n${n / 2}`)).toBeLessThan(2);
			// "avoid" falls back to the cheap router on big graphs
			expect(await h.stage.locator('.edge .line').first().getAttribute('d')).toMatch(/Q|L/);

			// 40 wheel steps (zoom around the pointer) and 40 pan steps stay inside a frame budget
			const ms = await h.page.evaluate(async () => {
				const el = document.querySelector('#stage .trg')!, r = el.getBoundingClientRect();
				const t = performance.now();
				for (let i = 0; i < 40; i++) {
					el.dispatchEvent(new WheelEvent('wheel', { deltaY: i % 2 ? 90 : -90, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true }));
					await new Promise((res) => requestAnimationFrame(res));
				}
				return performance.now() - t;
			});
			expect(ms, `40 zoom frames took ${ms}ms`).toBeLessThan(40 * 120);

			// fully zoomed out: cheap tiles, still every node present
			await call(h, 'fit');
			await h.settle(150);
			await expect(h.stage.locator('.node')).toHaveCount(n);
			expect(await h.stage.locator('.node .port').count()).toBe(0);
			expect(h.errors).toEqual([]);
		});

	test('arrow traversal works on a large graph (target is outside the DOM window until reached)', async ({ h }) => {
		await h.mount('GraphExplorer', { n: 300, layout: 'layered', editable: false });
		await call(h, 'zoomTo', 'n0', { scale: 1 });
		await h.settle(100);
		await h.stage.locator('.node[data-id="n0"]').focus();
		for (let i = 0; i < 8; i++) await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.node[data-id="n8"]')).toBeFocused();
	});
});
