import { test, expect, type Harness } from './fixtures';

/** #166 TB routing, #167 cycle-aware layering, #168 edge label overlap: pure layout/routing plus the mounted Graph. */
type N = { id: string; label: string; x: number; y: number; width?: number; height?: number };
type E = { id: string; from: string; to: string; label?: string };
type Anchor = { x: number; y: number; side: string };
type Pt = { x: number; y: number };
type Rect = { id?: string; x: number; y: number; w: number; h: number };

const W = 180, H = 56;
const node = (id: string, extra: Partial<N> = {}): N => ({ id, label: id, x: 0, y: 0, ...extra });
const edge = (from: string, to: string, label?: string): E => ({ id: `${from}-${to}`, from, to, ...(label ? { label } : {}) });
const chain = (...ids: string[]) => ids.slice(1).map((id, i) => edge(ids[i], id));

/** Points of a `step` path (straight M/L only). */
const points = (d: string): Pt[] => [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
/** Segments that run through the inside of a rect (the border may be touched). */
const crossings = (pts: Pt[], rects: Rect[], ignore: string[] = []) => {
	const bad: string[] = [];
	for (let i = 1; i < pts.length; i++) {
		const x0 = Math.min(pts[i - 1].x, pts[i].x), x1 = Math.max(pts[i - 1].x, pts[i].x);
		const y0 = Math.min(pts[i - 1].y, pts[i].y), y1 = Math.max(pts[i - 1].y, pts[i].y);
		for (const r of rects) if (!ignore.includes(r.id!) && x1 > r.x + 1 && x0 < r.x + r.w - 1 && y1 > r.y + 1 && y0 < r.y + r.h - 1) bad.push(`${r.id}@${i}`);
	}
	return bad;
};

const portOf = (h: Harness, n: N, dir: 'LR' | 'TB', kind: 0 | 1) =>
	h.page.evaluate(([nn, d, k]) => { const r = (window as any).__h.lib.routing; const ps = r.defaultPorts(nn, d); return r.portAnchor(nn, ps[k], ps); }, [n, dir, kind] as const) as Promise<Anchor>;

/** Lay out, then route every edge as `step` with all nodes as obstacles; returns the node map, rects and routed points per edge. */
async function route(h: Harness, nodes: N[], edges: E[], dir: 'LR' | 'TB', opts: { gapX?: number; gapY?: number } = {}) {
	const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: dir, ...opts });
	const at = (id: string) => laid.find((n) => n.id === id)!;
	const rects: Rect[] = laid.map((n) => ({ id: n.id, x: n.x, y: n.y, w: n.width ?? W, h: n.height ?? H }));
	const paths: Record<string, { pts: Pt[]; d: string }> = {};
	for (const e of edges) {
		const d = (await h.lib<{ d: string }>('routing.routeEdge', 'step', await portOf(h, at(e.from), dir, 1), await portOf(h, at(e.to), dir, 0), rects)).d;
		paths[e.id] = { pts: points(d), d };
	}
	return { laid, at, rects, paths };
}

test.describe('Graph TB routing (#166)', () => {
	for (const gapX of [90, 40, 20]) {
		test(`a straight TB chain draws straight lines down (rank gap ${gapX})`, async ({ h }) => {
			const { paths, laid } = await route(h, ['a', 'b', 'c', 'd'].map((id) => node(id)), chain('a', 'b', 'c', 'd'), 'TB', { gapX });
			expect(new Set(laid.map((n) => n.x)).size).toBe(1);
			for (const p of Object.values(paths)) {
				expect(p.pts).toHaveLength(2); // no stubs, bends or loops
				expect(p.pts[0].x).toBe(p.pts[1].x);
				expect(p.pts[1].y).toBeGreaterThan(p.pts[0].y);
			}
		});
	}

	test('the stubs shrink to fit a short rank gap: a straight edge in a 10 unit gap', async ({ h }) => {
		const r = await h.lib<{ d: string }>('routing.routeEdge', 'smoothstep', { x: 50, y: 0, side: 'bottom' }, { x: 50, y: 10, side: 'top' });
		expect(r.d).toBe('M50,0 L50,10');
		const touching = await h.lib<{ d: string }>('routing.routeEdge', 'step', { x: 50, y: 0, side: 'bottom' }, { x: 80, y: 0, side: 'top' });
		expect(points(touching.d).every((p) => p.y === 0)).toBe(true); // no gap at all: no overshoot either
	});

	for (const gapX of [90, 40]) {
		test(`TB fan-out and fan-in go monotonically down with one jog (rank gap ${gapX})`, async ({ h }) => {
			const fan = await route(h, ['d', 'e', 'f', 'g'].map((id) => node(id)), [edge('d', 'e'), edge('d', 'f'), edge('d', 'g')], 'TB', { gapX });
			const join = await route(h, ['s', 't', 'u', 'v'].map((id) => node(id)), [edge('s', 'v'), edge('t', 'v'), edge('u', 'v')], 'TB', { gapX });
			for (const { paths } of [fan, join])
				for (const p of Object.values(paths)) {
					const ys = p.pts.map((q) => q.y);
					expect(ys, p.d).toEqual([...ys].sort((a, b) => a - b)); // never curls back up over a node
					expect(p.pts.length, p.d).toBeLessThanOrEqual(4); // down, across, down
				}
			// the middle child sits straight below its parent
			expect(fan.paths['d-f'].pts).toHaveLength(2);
			expect(join.paths['t-v'].pts).toHaveLength(2);
		});
	}

	test('no edge segment crosses a node, in LR and TB, with cycles and skip-level edges', async ({ h }) => {
		const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'i'];
		const nodes = ids.map((id) => node(id));
		const edges = [chain(...ids.slice(0, 5)), [edge('a', 'd'), edge('a', 'f'), edge('b', 'g'), edge('e', 'b'), edge('g', 'a'), edge('f', 'i'), edge('i', 'c'), edge('c', 'g')]].flat();
		for (const dir of ['LR', 'TB'] as const)
			for (const gapX of [90, 40]) {
				const { paths, rects } = await route(h, nodes, edges, dir, { gapX });
				for (const e of edges) expect(crossings(paths[e.id].pts, rects, [e.from, e.to]), `${dir}/${gapX} ${e.id}: ${paths[e.id].d}`).toEqual([]);
			}
	});

	test('step and smoothstep detour around an obstacle only when the plain route would cross it', async ({ h }) => {
		const a = { x: 0, y: 0, side: 'bottom' }, b = { x: 0, y: 300, side: 'top' };
		const wall = { id: 'w', x: -40, y: 100, w: 80, h: 60 };
		for (const type of ['step', 'smoothstep']) {
			const clear = await h.lib<{ d: string }>('routing.routeEdge', type, a, b, [{ id: 'far', x: 500, y: 100, w: 80, h: 60 }]);
			expect(points(clear.d).every((p) => p.x === 0)).toBe(true);
			const around = await h.lib<{ d: string }>('routing.routeEdge', type, a, b, [wall]);
			expect(points(around.d).some((p) => p.x !== 0)).toBe(true);
		}
		const stepped = await h.lib<{ d: string }>('routing.routeEdge', 'step', a, b, [wall]);
		expect(crossings(points(stepped.d), [wall])).toEqual([]);
		// a sealed-in target has no clear route: the plain one is kept
		const sealed = await h.lib<{ d: string }>('routing.routeEdge', 'step', a, b, [wall, { id: 's', x: -300, y: 276, w: 600, h: 48 }]);
		expect(sealed.d).toMatch(/^M0,0/);
	});

	test('a TB back edge loops round the side of an aligned column instead of along the node border', async ({ h }) => {
		const r = await h.lib<{ d: string }>('routing.routeEdge', 'step', { x: 0, y: 0, side: 'bottom' }, { x: 5, y: -100, side: 'top' });
		expect(Math.max(...points(r.d).map((p) => p.x))).toBe(119);
	});
});

test.describe('autoLayout cycles (#167)', () => {
	const rank = (laid: N[], dir: 'LR' | 'TB', id: string) => { const n = laid.find((m) => m.id === id)!; return dir === 'LR' ? n.x : n.y; };

	for (const dir of ['LR', 'TB'] as const) {
		test(`the issue's loop keeps the forward order a, check, decision, fix/push (${dir})`, async ({ h }) => {
			const nodes = ['a', 'check', 'dec', 'fix', 'push'].map((id) => node(id));
			const edges = [edge('a', 'check'), edge('check', 'dec'), edge('dec', 'fix'), edge('fix', 'check'), edge('dec', 'push')];
			const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: dir });
			const r = (id: string) => rank(laid, dir, id);
			expect(r('a')).toBeLessThan(r('check'));
			expect(r('check')).toBeLessThan(r('dec'));
			expect(r('dec')).toBeLessThan(r('fix'));
			expect(r('fix')).toBe(r('push'));
		});

		test(`cycles of length 2 and 3, and a self-loop, rank by the forward order (${dir})`, async ({ h }) => {
			const two = await h.lib<N[]>('graphLayout.autoLayout', ['p', 'q'].map((id) => node(id)), [edge('p', 'q'), edge('q', 'p')], { direction: dir });
			expect(rank(two, dir, 'p')).toBeLessThan(rank(two, dir, 'q'));
			// listed out of order: the walk starts at the first node, so the input order decides which edge is the back-edge
			const flipped = await h.lib<N[]>('graphLayout.autoLayout', ['q', 'p'].map((id) => node(id)), [edge('p', 'q'), edge('q', 'p')], { direction: dir });
			expect(rank(flipped, dir, 'q')).toBeLessThan(rank(flipped, dir, 'p'));
			const three = await h.lib<N[]>('graphLayout.autoLayout', ['x', 'y', 'z'].map((id) => node(id)), [edge('x', 'y'), edge('y', 'z'), edge('z', 'x')], { direction: dir });
			expect([rank(three, dir, 'x'), rank(three, dir, 'y'), rank(three, dir, 'z')]).toEqual([0, 1, 2].map((i) => rank(three, dir, 'x') + i * (rank(three, dir, 'y') - rank(three, dir, 'x'))));
			expect(rank(three, dir, 'x')).toBeLessThan(rank(three, dir, 'y'));
			expect(rank(three, dir, 'y')).toBeLessThan(rank(three, dir, 'z'));
			const loop = await h.lib<N[]>('graphLayout.autoLayout', ['s', 't'].map((id) => node(id)), [edge('s', 's'), edge('s', 't')], { direction: dir });
			expect(rank(loop, dir, 's')).toBeLessThan(rank(loop, dir, 't'));
		});
	}

	test('a cycle hanging off a source ranks after the source, and the back-edge adds no layer', async ({ h }) => {
		const nodes = ['m', 'a', 'b', 'c'].map((id) => node(id));
		const edges = [edge('m', 'a'), edge('a', 'b'), edge('b', 'c'), edge('c', 'a')];
		const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges);
		expect(['m', 'a', 'b', 'c'].map((id) => rank(laid, 'LR', id))).toEqual([0, 270, 540, 810]);
		// deterministic
		expect(await h.lib('graphLayout.autoLayout', nodes, edges)).toEqual(laid);
	});

	test('the back-edge of a TB loop is routed round the side without crossing a node', async ({ h }) => {
		const nodes = ['a', 'check', 'dec', 'fix', 'push'].map((id) => node(id));
		const edges = [edge('a', 'check'), edge('check', 'dec'), edge('dec', 'fix'), edge('fix', 'check'), edge('dec', 'push')];
		const { paths, rects } = await route(h, nodes, edges, 'TB');
		const back = paths['fix-check'];
		expect(back.pts.length).toBeGreaterThan(3); // out, up, back in: a loop
		expect(crossings(back.pts, rects, ['fix', 'check'])).toEqual([]);
		expect(paths['a-check'].pts).toHaveLength(2); // the entry edge is a straight line, not diverted to `push`
	});
});

test.describe('edge label overlap (#168)', () => {
	const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
	const anyOverlap = (bs: { x: number; y: number; w: number; h: number }[]) => bs.some((a, i) => bs.slice(i + 1).some((b) => overlap(a, b)));
	const small = { width: 90, height: 24 };

	for (const n of [3, 4, 6]) {
		test(`a fan-out of ${n} labelled edges: midpoints crowd, spreadLabels separates them and keeps them near their edge`, async ({ h }) => {
			const kids = Array.from({ length: n }, (_, i) => `k${i}`);
			const nodes = [node('src', small), ...kids.map((k) => node(k, small))];
			const edges = kids.map((k, i) => edge('src', k, `label ${i}`));
			const { at } = await route(h, nodes, edges, 'LR', { gapY: 2 });
			const items: { m: Pt; id: string; w: number }[] = [];
			for (const e of edges) {
				const r = await h.lib<{ mid: Pt }>('routing.routeEdge', 'step', await portOf(h, at('src'), 'LR', 1), await portOf(h, at(e.to), 'LR', 0), []);
				items.push({ m: r.mid, id: e.id, w: e.label!.length * 6.8 + 16 });
			}
			const box = (i: { m: Pt; w: number }) => ({ x: i.m.x, y: i.m.y, w: i.w, h: 20 });
			expect(anyOverlap(items.map(box)), 'the raw midpoints overlap').toBe(true);
			const out = await h.page.evaluate(([its]) => (window as any).__h.lib.routing.spreadLabels(its, (i: { w: number }) => ({ w: i.w, h: 20 })), [items] as const) as typeof items;
			expect(anyOverlap(out.map(box))).toBe(false);
			expect(out.map((o) => o.id)).toEqual(items.map((o) => o.id));
			out.forEach((o, i) => { expect(o.m.x).toBe(items[i].m.x); expect(Math.abs(o.m.y - items[i].m.y)).toBeLessThanOrEqual(n * 22); });
			// deterministic
			expect(await h.page.evaluate(([its]) => (window as any).__h.lib.routing.spreadLabels(its, (i: { w: number }) => ({ w: i.w, h: 20 })), [items] as const)).toEqual(out);
		});
	}

	test('spreadLabels leaves clear labels and unlabelled items alone, and gives up gracefully when no spot is free', async ({ h }) => {
		const call = (items: unknown[], sized: boolean[], hh = 20) => h.page.evaluate(([its, sz, hgt]) => (window as any).__h.lib.routing.spreadLabels(its, (i: { n: number }) => ((sz as boolean[])[i.n] ? { w: 60, h: hgt as number } : null)), [items, sized, hh] as const) as Promise<{ n: number; m: Pt }[]>;
		const far = [{ n: 0, m: { x: 0, y: 0 } }, { n: 1, m: { x: 500, y: 0 } }, { n: 2, m: { x: 0, y: 0 } }];
		expect(await call(far, [true, true, false])).toEqual(far); // unlabelled item 2 sits on item 0 but is not a label
		const stacked = Array.from({ length: 30 }, (_, n) => ({ n, m: { x: 0, y: 100 } }));
		const out = await call(stacked, stacked.map(() => true));
		expect(out).toHaveLength(30);
		expect(new Set(out.slice(0, 13).map((o) => o.m.y)).size).toBe(13); // the first 13 are all distinct spots
		expect(out.slice(13).every((o) => o.m.y === 100)).toBe(true); // out of room: back to the midpoint
	});

	test('mounted Graph: six labelled fan-out edges draw six separate label boxes', async ({ h }) => {
		const kids = Array.from({ length: 6 }, (_, i) => `k${i}`);
		const edges = kids.map((k, i) => edge('src', k, `branch ${i}`));
		const laid = await h.lib<N[]>('graphLayout.autoLayout', [node('src', small), ...kids.map((k) => node(k, small))], edges, { gapY: 2 });
		await h.mount('Graph', { edgeType: 'smoothstep' }, { props: { nodes: laid, edges } });
		const boxes = await h.stage.locator('.lbl-bg').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }));
		expect(boxes).toHaveLength(6);
		expect(anyOverlap(boxes)).toBe(false);
	});
});

test.describe('mounted Graph geometry (#166, #167)', () => {
	/** Edge paths of a mounted graph, in graph units. */
	const paths = (h: Harness) => h.stage.locator('.edge .line').evaluateAll((els) => els.map((e) => e.getAttribute('d')!));

	test('direction="TB" with smoothstep: straight-down edges are exactly vertical lines', async ({ h }) => {
		const nodes = ['a', 'b', 'c', 'd'].map((id) => node(id));
		const edges = chain('a', 'b', 'c', 'd');
		const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: 'TB', gapX: 40 });
		await h.mount('Graph', { direction: 'TB', edgeType: 'smoothstep' }, { props: { nodes: laid, edges } });
		const ds = await paths(h);
		expect(ds).toHaveLength(3);
		for (const d of ds) { const p = points(d); expect(p).toHaveLength(2); expect(p[0].x).toBe(p[1].x); }
	});

	test('direction="TB" with a decision fan-out: no edge curls up, and none crosses a node', async ({ h }) => {
		const nodes = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => node(id));
		const edges = [...chain('a', 'b', 'c', 'd'), edge('d', 'e'), edge('d', 'f')];
		const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: 'TB', gapX: 40 });
		await h.mount('Graph', { direction: 'TB', edgeType: 'step' }, { props: { nodes: laid, edges } });
		const rects = laid.map((n) => ({ id: n.id, x: n.x, y: n.y, w: W, h: H }));
		for (const [i, d] of (await paths(h)).entries()) {
			const p = points(d), ys = p.map((q) => q.y);
			expect(ys, d).toEqual([...ys].sort((a, b) => a - b));
			expect(crossings(p, rects, [edges[i].from, edges[i].to]), d).toEqual([]);
		}
	});

	test('a loop-back edge is routed around the nodes in the mounted Graph', async ({ h }) => {
		const nodes = ['a', 'check', 'dec', 'fix', 'push'].map((id) => node(id));
		const edges = [edge('a', 'check'), edge('check', 'dec'), edge('dec', 'fix'), edge('fix', 'check'), edge('dec', 'push')];
		const laid = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: 'TB' });
		await h.mount('Graph', { direction: 'TB', edgeType: 'step' }, { props: { nodes: laid, edges } });
		const rects = laid.map((n) => ({ id: n.id, x: n.x, y: n.y, w: W, h: H }));
		const ds = await paths(h);
		for (const [i, d] of ds.entries()) expect(crossings(points(d), rects, [edges[i].from, edges[i].to]), d).toEqual([]);
		expect(points(ds[3]).length).toBeGreaterThan(3);
	});
});
