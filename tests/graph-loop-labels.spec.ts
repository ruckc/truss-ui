import { test, expect, type Harness } from './fixtures';

/** #175: a back-edge or self-loop label sits off the cards it hugs, and clear of other labels. */
type N = { id: string; label: string; x: number; y: number; width?: number; height?: number };
type E = { id: string; from: string; to: string; label?: string };
type Anchor = { x: number; y: number; side: string };
type Pt = { x: number; y: number };
type Rect = { id?: string; x: number; y: number; w: number; h: number };
type Box = { w: number; h: number };

const W = 180, H = 56;
const LABEL = 'until review passes · max 5';
const node = (id: string, x = 0, y = 0): N => ({ id, label: id, x, y });
const edge = (from: string, to: string, label?: string): E => ({ id: `${from}-${to}`, from, to, ...(label ? { label } : {}) });
const lay = (h: Harness, nodes: N[], edges: E[], direction: 'LR' | 'TB') => h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction });
const rectsOf = (l: N[]): Rect[] => l.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.width ?? W, h: n.height ?? H }));
const anchor = (h: Harness, n: N, dir: 'LR' | 'TB', kind: 0 | 1) =>
	h.page.evaluate(([nn, d, k]) => { const r = (window as any).__h.lib.routing; const ps = r.defaultPorts(nn, d); return r.portAnchor(nn, ps[k], ps); }, [n, dir, kind] as const) as Promise<Anchor>;
const size = (h: Harness, label: string) => h.lib<Box>('routing.labelSize', { label });
const hits = (m: Pt, s: Box, r: Rect) => Math.abs(m.x - (r.x + r.w / 2)) < (r.w + s.w) / 2 && Math.abs(m.y - (r.y + r.h / 2)) < (r.h + s.h) / 2;
const boxHit = (a: { m: Pt; s: Box }, b: { m: Pt; s: Box }) => Math.abs(a.m.x - b.m.x) < (a.s.w + b.s.w) / 2 && Math.abs(a.m.y - b.m.y) < (a.s.h + b.s.h) / 2;

/** Route `from -> to` (out port to in port) with every node an obstacle and the label sized; returns the label midpoint and size. */
async function routed(h: Harness, type: string, l: N[], from: string, to: string, dir: 'LR' | 'TB', label = LABEL) {
	const at = (id: string) => l.find((n) => n.id === id)!;
	const s = await size(h, label);
	const r = await h.lib<{ d: string; mid: Pt }>('routing.routeEdge', type, await anchor(h, at(from), dir, 1), await anchor(h, at(to), dir, 0), rectsOf(l), s);
	return { m: r.mid, s, d: r.d };
}

test.describe('back-edge and self-loop labels clear the cards (#175)', () => {
	for (const dir of ['LR', 'TB'] as const) {
		for (const type of ['step', 'smoothstep', 'avoid']) {
			test(`${dir} ${type}: a self-loop's long label covers no node and stays by its loop`, async ({ h }) => {
				const l = await lay(h, [node('a'), node('c'), node('end')], [edge('a', 'c'), edge('c', 'c', LABEL), edge('c', 'end')], dir);
				const { m, s } = await routed(h, type, l, 'c', 'c', dir);
				for (const r of rectsOf(l)) expect(hits(m, s, r), `label box over ${r.id}`).toBe(false);
				const c = l.find((n) => n.id === 'c')!;
				// near the card, not flung away: within a label's reach of it
				expect(Math.abs(m.x - (c.x + W / 2)) + Math.abs(m.y - (c.y + H / 2))).toBeLessThan(W + s.w + 60);
			});
		}
	}

	test('TB: the label sits beside the outer segment of the loop, right of the card', async ({ h }) => {
		const l = await lay(h, [node('c')], [edge('c', 'c', LABEL)], 'TB');
		const { m, s, d } = await routed(h, 'step', l, 'c', 'c', 'TB');
		const loopX = Math.max(...[...d.matchAll(/(-?[\d.]+),/g)].map((x) => +x[1]));
		expect(loopX).toBeGreaterThan(l[0].x + W);
		expect(m.x - s.w / 2).toBeGreaterThanOrEqual(loopX);
		expect(m.x - s.w / 2).toBeLessThan(loopX + 12);
	});

	test('a 2-node back-edge with a label clears both cards (LR and TB)', async ({ h }) => {
		for (const dir of ['LR', 'TB'] as const) {
			const l = await lay(h, [node('a'), node('b')], [edge('a', 'b'), edge('b', 'a', LABEL)], dir);
			for (const type of ['step', 'smoothstep']) {
				const { m, s } = await routed(h, type, l, 'b', 'a', dir);
				for (const r of rectsOf(l)) expect(hits(m, s, r), `${dir} ${type}: label over ${r.id}`).toBe(false);
			}
		}
	});

	test('without a label size the midpoint is unchanged (the label can sit on the loop)', async ({ h }) => {
		const l = await lay(h, [node('c')], [edge('c', 'c')], 'TB');
		const at = await anchor(h, l[0], 'TB', 1), to = await anchor(h, l[0], 'TB', 0);
		const plain = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', at, to, rectsOf(l));
		const small = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', at, to, rectsOf(l), { w: 4, h: 4 });
		expect(small.mid).toEqual(plain.mid);
		const big = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', at, to, rectsOf(l), await size(h, LABEL));
		expect(big.mid.x).toBeGreaterThan(plain.mid.x);
	});

	test('a horizontal run under a node is nudged to the side that is free; with both sides blocked the midpoint stays', async ({ h }) => {
		const a: Anchor = { x: 0, y: 100, side: 'right' }, b: Anchor = { x: 400, y: 100, side: 'left' };
		const s = { w: 100, h: 20 };
		const up = { x: 150, y: 85, w: 100, h: 10 }, down = { x: 150, y: 105, w: 100, h: 10 };
		// the 20-high label box at y 100 overlaps both; the line itself passes between them
		const free = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', a, b, [down], s);
		expect(free.mid).toEqual({ x: 200, y: 100 - 16 });
		const below = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', a, b, [up], s);
		expect(below.mid).toEqual({ x: 200, y: 100 + 16 });
		const stuck = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', a, b, [up, down], s);
		expect(stuck.mid).toEqual({ x: 200, y: 100 });
	});

	test('fan-out labels plus a self-loop label do not overlap each other or any node', async ({ h }) => {
		for (const dir of ['LR', 'TB'] as const) {
			const nodes = ['c', 'x', 'y', 'z'].map((id) => node(id));
			const edges = [edge('c', 'x', 'first branch'), edge('c', 'y', 'second branch'), edge('c', 'z', 'third branch'), edge('c', 'c', LABEL)];
			const l = await lay(h, nodes, edges, dir);
			const at = (id: string) => l.find((n) => n.id === id)!;
			const rects = rectsOf(l);
			const items: { id: string; m: Pt; s: Box }[] = [];
			for (const e of edges) {
				const s = await size(h, e.label!);
				const r = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', await anchor(h, at(e.from), dir, 1), await anchor(h, at(e.to), dir, 0), rects, s);
				items.push({ id: e.id, m: r.mid, s });
			}
			const sizes = new Map(items.map((i) => [i.id, i.s]));
			const spread = (await h.page.evaluate(([its, rs]) => {
				const r = (window as any).__h.lib.routing;
				return r.spreadLabels(its, (i: { s: { w: number; h: number } }) => i.s, rs);
			}, [items, rects] as const)) as typeof items;
			expect(spread.map((i) => i.id)).toEqual(edges.map((e) => e.id));
			for (const i of spread) for (const r of rects) expect(hits(i.m, sizes.get(i.id)!, r), `${dir}: ${i.id} over ${r.id}`).toBe(false);
			for (let i = 0; i < spread.length; i++) for (let j = i + 1; j < spread.length; j++) {
				expect(boxHit({ m: spread[i].m, s: sizes.get(spread[i].id)! }, { m: spread[j].m, s: sizes.get(spread[j].id)! }), `${dir}: ${spread[i].id} / ${spread[j].id}`).toBe(false);
			}
		}
	});

	test('spreadLabels never slides a label onto a node', async ({ h }) => {
		const node: Rect = { x: 80, y: 70, w: 100, h: 20 };
		const items = [{ m: { x: 100, y: 60 } }, { m: { x: 100, y: 60 } }];
		const out = await h.page.evaluate(([its, rs]) => (window as any).__h.lib.routing.spreadLabels(its, () => ({ w: 60, h: 20 }), rs), [items, [node]] as const) as { m: Pt }[];
		expect(out[0].m.y).toBe(60);
		expect(out[1].m.y).not.toBe(60);
		expect(hits(out[1].m, { w: 60, h: 20 }, node)).toBe(false);
	});

	test('mounted: a single-step loop c -> c keeps its label off the card (TB and LR)', async ({ h }) => {
		for (const direction of ['TB', 'LR']) {
			const nodes = [node('a'), node('c'), node('end')];
			const edges = [edge('a', 'c'), edge('c', 'c', 'until review passes · max 5'), edge('c', 'end')];
			await h.mount('Graph', {}, { width: 1400, props: { nodes, edges, direction, edgeType: 'smoothstep', height: 700, interactive: false } });
			await h.page.evaluate(() => (window as any).__h.call('layout', {}));
			await h.page.waitForTimeout(200);
			const labels = await h.stage.locator('.lbl-bg').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			const cards = await h.stage.locator('.node').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()));
			expect(labels).toHaveLength(1);
			for (const l of labels) for (const c of cards) {
				const hit = l.x < c.x + c.width && c.x < l.x + l.width && l.y < c.y + c.height && c.y < l.y + l.height;
				expect(hit, `${direction}: label overlaps a node`).toBe(false);
			}
		}
	});
});
