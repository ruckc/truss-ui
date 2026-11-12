import { test, expect, type Harness } from './fixtures';

/** #172: the layered layout leaves room for edge labels between ranks. */
type N = { id: string; label: string; x: number; y: number; width?: number; height?: number };
type E = { id: string; from: string; to: string; label?: string };
const W = 180, H = 56;
const node = (id: string, x = 0, y = 0): N => ({ id, label: id, x, y });
const edge = (from: string, to: string, label?: string): E => ({ id: `${from}-${to}`, from, to, ...(label ? { label } : {}) });
const lay = (h: Harness, nodes: N[], edges: E[], opts: Record<string, unknown> = {}) => h.lib<N[]>('graphLayout.autoLayout', nodes, edges, opts);
const gapsLR = (l: N[], ids: string[]) => ids.slice(1).map((id, i) => l.find((n) => n.id === id)!.x - (l.find((n) => n.id === ids[i])!.x + W));
const gapsTB = (l: N[], ids: string[]) => ids.slice(1).map((id, i) => l.find((n) => n.id === id)!.y - (l.find((n) => n.id === ids[i])!.y + H));
const LABEL = "review.verdict != 'clean'";
const labelW = LABEL.length * 6.8 + 16;
const abc = () => ['a', 'b', 'c'].map((id) => node(id));

test.describe('layered layout fits edge labels in the rank gap (#172)', () => {
	test('labelSize: text estimate, snippet size, none without a label', async ({ h }) => {
		expect(await h.lib('routing.labelSize', { label: 'abcd' })).toEqual({ w: 4 * 6.8 + 16, h: 20 });
		expect(await h.lib('routing.labelSize', { label: 'abcd' }, true)).toEqual({ w: 180, h: 32 });
		expect(await h.lib('routing.labelSize', {}, true)).toEqual({ w: 180, h: 32 });
		expect(await h.lib('routing.labelSize', {})).toBeNull();
	});

	test('LR: a labelled edge widens only its own gap; unlabelled gaps stay at the default 90', async ({ h }) => {
		const nodes = ['a', 'b', 'c', 'd'].map((id) => node(id));
		const l = await lay(h, nodes, [edge('a', 'b'), edge('b', 'c', LABEL), edge('c', 'd')]);
		const [g1, g2, g3] = gapsLR(l, ['a', 'b', 'c', 'd']);
		expect(g1).toBe(90);
		expect(g3).toBe(90);
		expect(g2).toBeGreaterThanOrEqual(labelW + 24);
		expect(g2).toBeLessThan(labelW + 60);
	});

	test('the widest label of the edges crossing a gap decides it', async ({ h }) => {
		const l = await lay(h, abc(), [edge('a', 'b', 'x'), edge('a', 'c', LABEL)]);
		expect(gapsLR(l, ['a', 'b'])[0]).toBeGreaterThanOrEqual(labelW + 24);
	});

	test('a short label that fits the default gap changes nothing', async ({ h }) => {
		const l = await lay(h, [node('a'), node('b')], [edge('a', 'b', 'ok')]);
		expect(gapsLR(l, ['a', 'b'])).toEqual([90]);
	});

	test('explicit gapX is a minimum: bigger is kept, smaller is raised to fit the label', async ({ h }) => {
		const e = [edge('a', 'b', LABEL), edge('b', 'c')];
		const big = await lay(h, abc(), e, { gapX: 400 });
		expect(gapsLR(big, ['a', 'b', 'c'])).toEqual([400, 400]);
		const small = await lay(h, abc(), e, { gapX: 20 });
		const [g1, g2] = gapsLR(small, ['a', 'b', 'c']);
		expect(g1).toBeGreaterThanOrEqual(labelW + 24);
		expect(g2).toBe(20);
	});

	test('gapY still spaces nodes within a rank', async ({ h }) => {
		const l = await lay(h, abc(), [edge('a', 'b'), edge('a', 'c')], { gapY: 50 });
		expect(Math.abs(l[1].y - l[2].y)).toBe(H + 50);
	});

	test('TB: the gap grows by the label height, not its width', async ({ h }) => {
		const e = [edge('a', 'b', LABEL), edge('b', 'c')];
		expect(gapsTB(await lay(h, abc(), e, { direction: 'TB' }), ['a', 'b', 'c'])).toEqual([90, 90]);
		const tight = await lay(h, abc(), e, { direction: 'TB', gapX: 10 });
		expect(gapsTB(tight, ['a', 'b', 'c'])).toEqual([20 + 24, 10]);
	});

	test('an edgeLabel snippet reserves 180 x 32 on every edge', async ({ h }) => {
		const nodes = ['a', 'b'].map((id) => node(id));
		expect(gapsLR(await lay(h, nodes, [edge('a', 'b')], { edgeLabel: true }), ['a', 'b'])).toEqual([204]);
		expect(gapsTB(await lay(h, nodes, [edge('a', 'b')], { edgeLabel: true, direction: 'TB', gapX: 0 }), ['a', 'b'])).toEqual([56]);
	});

	test('a multi-rank edge widens the middle gap it spans; back-edges and unknown ends are ignored', async ({ h }) => {
		const nodes = ['a', 'b', 'c', 'd'].map((id) => node(id));
		const l = await lay(h, nodes, [edge('a', 'b'), edge('b', 'c'), edge('c', 'd'), edge('a', 'd', LABEL), edge('d', 'a', LABEL), edge('a', 'zz', LABEL)]);
		const [g1, g2, g3] = gapsLR(l, ['a', 'b', 'c', 'd']);
		expect([g1, g3]).toEqual([90, 90]);
		expect(g2).toBeGreaterThanOrEqual(labelW + 24);
	});

	test('mounted: layout({ gapX }) is honoured and edge labels sit clear of the nodes in LR and TB', async ({ h }) => {
		for (const direction of ['LR', 'TB']) {
			const edges = [edge('a', 'b', LABEL), edge('b', 'c', LABEL)];
			await h.mount('Graph', {}, { width: 1400, props: { nodes: abc(), edges, direction, height: 600 } });
			await h.page.evaluate(() => (window as any).__h.call('layout', { gapX: 20 }));
			await h.page.waitForTimeout(200);
			const labels = await h.stage.locator('.lbl-bg').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			const cards = await h.stage.locator('.node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			expect(labels).toHaveLength(2);
			for (const l of labels) for (const c of cards) {
				const hit = l.x < c.x + c.width && c.x < l.x + l.width && l.y < c.y + c.height && c.y < l.y + l.height;
				expect(hit, `${direction}: label overlaps a node`).toBe(false);
			}
		}
	});
});
