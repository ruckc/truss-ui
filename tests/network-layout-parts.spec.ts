import { test, expect } from './fixtures';

/**
 * #447: force and minimize-crossings lay out each connected part of the movable entities on its own and pack the free parts (single
 * entities too) side by side near where they were, instead of letting repulsion push unlinked parts thousands of units apart. Parts linked
 * to fixed entities stay by them; new unlinked entities among fixed ones go to free space near where they were dropped.
 */

const KINDS = ['force', 'minimize-crossings'] as const;

test.describe('force and minimize-crossings: connected parts are packed', () => {
	test('twelve entities, one short chain: a compact block no larger than about three circular layouts, every pair within packing distance', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const nodes = Array.from({ length: 12 }, (_, i) => ({ id: 'n' + String(i).padStart(2, '0'), x: (i % 4) * 120, y: Math.floor(i / 4) * 120, l: 0, t: 0, r: 60, b: 80, move: 1 }));
			const edges = [{ a: 0, b: 1 }, { a: 1, b: 2 }];
			const box = (res: any) => {
				const xs = nodes.flatMap((n, i) => [res.x[i] + n.l, res.x[i] + n.r]);
				const ys = nodes.flatMap((n, i) => [res.y[i] + n.t, res.y[i] + n.b]);
				return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
			};
			const far = (res: any) => Math.max(...nodes.flatMap((_, i) => nodes.map((_, j) => Math.hypot(res.x[i] - res.x[j], res.y[i] - res.y[j]))));
			const centre = (res: any) => [res.x.reduce((t: number, v: number) => t + v, 0) / 12, res.y.reduce((t: number, v: number) => t + v, 0) / 12];
			const out: Record<string, any> = { circular: box(computeLayout({ kind: 'circular', nodes, edges })) };
			for (const kind of kinds) {
				const res = computeLayout({ kind, nodes, edges });
				out[kind] = { box: box(res), far: far(res), centre: centre(res) };
			}
			// two unlinked entities alone
			const two = [{ id: 'a', x: 0, y: 0, l: -20, t: -15, r: 20, b: 15, move: 1 }, { id: 'b', x: 10, y: 10, l: -20, t: -15, r: 20, b: 15, move: 1 }];
			out.two = kinds.map((kind) => {
				const res = computeLayout({ kind, nodes: two, edges: [] });
				return Math.hypot(res.x[0] - res.x[1], res.y[0] - res.y[1]);
			});
			// and linked, less than a unit apart on different whole-unit spots (so not caught as stacked): apart, a link length
			out.close = kinds.map((kind) => {
				const res = computeLayout({ kind, nodes: [two[0], { ...two[1], x: 0.6, y: 0 }], edges: [{ a: 0, b: 1 }] });
				return Math.hypot(res.x[0] - res.x[1], res.y[0] - res.y[1]);
			});
			return out;
		}, KINDS);
		const [cw, ch] = r.circular;
		// packing distance: the side of a square holding every box with its spacing (48), twice over
		const reach = 2 * Math.sqrt(12 * (60 + 48) * (80 + 48));
		for (const kind of KINDS) {
			const [w, hgt] = r[kind].box;
			expect(w, `${kind} width`).toBeLessThanOrEqual(cw * 3);
			expect(hgt, `${kind} height`).toBeLessThanOrEqual(ch * 3);
			expect(r[kind].far, `${kind}: the farthest pair`).toBeLessThanOrEqual(reach);
			// centred where the entities were (their anchors averaged 180, 120 before), give or take the readability pass
			expect(Math.hypot(r[kind].centre[0] - 180, r[kind].centre[1] - 120), `${kind}: centre`).toBeLessThan(120);
		}
		for (const d of r.two) {
			expect(d).toBeGreaterThanOrEqual(30 + 48 - 1);
			expect(d).toBeLessThan(200);
		}
		for (const d of r.close) {
			expect(d).toBeGreaterThan(40);
			expect(d).toBeLessThan(400);
		}
	});

	test('linked parts keep their own link lengths beside loose entities, the block stays compact, and shuffled input gives the same result', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move: 1 });
			// a triangle and a chain of four, then the same with ten loose entities around them
			const linked = [node('t0', 0, 0), node('t1', 90, 0), node('t2', 45, 80), node('c0', 300, 0), node('c1', 390, 0), node('c2', 480, 0), node('c3', 570, 0)];
			const ledges = [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 0 }, { a: 3, b: 4 }, { a: 4, b: 5 }, { a: 5, b: 6 }];
			const loose = Array.from({ length: 10 }, (_, i) => node(`z${i}`, (i % 5) * 110, 200 + Math.floor(i / 5) * 110));
			const lengths = (res: any) => ledges.map((e) => Math.hypot(res.x[e.a] - res.x[e.b], res.y[e.a] - res.y[e.b]));
			const mean = (xs: number[]) => xs.reduce((t, v) => t + v, 0) / xs.length;
			const out: Record<string, any> = {};
			for (const kind of kinds) {
				const tri = computeLayout({ kind, nodes: linked.slice(0, 3), edges: ledges.slice(0, 3) });
				const chain = computeLayout({ kind, nodes: linked.slice(3), edges: ledges.slice(3).map((e) => ({ a: e.a - 3, b: e.b - 3 })) });
				const alone = [...lengths({ x: [...tri.x, ...chain.x], y: [...tri.y, ...chain.y] })];
				const nodes = [...linked, ...loose];
				const res = computeLayout({ kind, nodes, edges: ledges });
				const xs = nodes.map((_, i) => res.x[i]);
				const ys = nodes.map((_, i) => res.y[i]);
				// the same input shuffled: nodes reversed and rotated, links reversed
				const perm = nodes.map((_, i) => (i * 7 + 3) % nodes.length);
				const inv: number[] = [];
				perm.forEach((p, k) => (inv[p] = k));
				const sh = computeLayout({ kind, nodes: perm.map((p) => nodes[p]), edges: ledges.map((e) => ({ a: inv[e.a], b: inv[e.b] })).reverse() });
				out[kind] = {
					ratio: mean(lengths(res)) / mean(alone),
					span: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
					shuffled: Math.max(...nodes.map((_, i) => Math.max(Math.abs(res.x[i] - sh.x[inv[i]]), Math.abs(res.y[i] - sh.y[inv[i]])))),
					overlaps: readability(nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] })), ledges, 12).entityOverlaps
				};
			}
			return out;
		}, KINDS);
		for (const kind of KINDS) {
			const v = r[kind];
			expect(v.ratio, `${kind}: link lengths against a lone run`).toBeGreaterThan(0.8);
			expect(v.ratio, `${kind}: link lengths against a lone run`).toBeLessThan(1.25);
			// seventeen boxes of 60 by 60 with 48 between them fit in well under 900 units a side
			expect(v.span, `${kind}: span`).toBeLessThan(900);
			expect(v.shuffled, `${kind}: shuffled input`).toBe(0);
			expect(v.overlaps, `${kind}: overlaps`).toBe(0);
		}
	});

	test('among fixed entities: new unlinked ones go to free space near where they were dropped, parts linked to fixed ones stay by them', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move = 1) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move });
			const at = (nodes: any[], res: any) => nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] }));
			// a fixed chart: six by five, 200 apart, linked in a snake
			const fixed = Array.from({ length: 30 }, (_, i) => node(`f${String(i).padStart(2, '0')}`, (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			const out: Record<string, any> = {};
			for (const kind of kinds) {
				// five new entities dropped on one spot inside it, and one more alone
				const fresh = Array.from({ length: 5 }, (_, i) => node(`new${i}`, 500, 400));
				const n1 = [...fixed, ...fresh];
				const r1 = computeLayout({ kind, nodes: n1, edges: fedges });
				const one = computeLayout({ kind, nodes: [...fixed, node('solo', 500, 400)], edges: fedges });
				// a chain hung on f14 (at 400, 400), and two loose entities far off
				const chain = [node('c0', 420, 420), node('c1', 420, 420), node('c2', 420, 420), node('z0', 3000, 3000), node('z1', 3100, 3000)];
				const n2 = [...fixed, ...chain];
				const e2 = [...fedges, { a: 14, b: 30 }, { a: 30, b: 31 }, { a: 31, b: 32 }];
				const r2 = computeLayout({ kind, nodes: n2, edges: e2 });
				out[kind] = {
					fresh: fresh.map((_, k) => Math.hypot(r1.x[30 + k] - 500, r1.y[30 + k] - 400)),
					fixedKept: fixed.every((f, i) => r1.x[i] === f.x && r1.y[i] === f.y && r2.x[i] === f.x && r2.y[i] === f.y),
					overlaps: readability(at(n1, r1), fedges, 12).entityOverlaps,
					solo: [Math.hypot(one.x[30] - 500, one.y[30] - 400), readability(at([...fixed, node('solo', 0, 0)], one), fedges).entityOverlaps],
					chain: [30, 31, 32].map((k) => Math.hypot(r2.x[k] - 400, r2.y[k] - 400)),
					loose: [33, 34].map((k) => Math.hypot(r2.x[k] - 1672, r2.y[k] - 1668)),
					overlaps2: readability(at(n2, r2), e2).entityOverlaps
				};
			}
			return out;
		}, KINDS);
		for (const kind of KINDS) {
			const v = r[kind];
			expect(v.fixedKept, `${kind}: fixed entities stay put`).toBe(true);
			// the fixed chart spans 1,000 by 800: the nearest free space for the block is just outside it
			for (const d of v.fresh) expect(d, `${kind}: a new entity from where it was dropped`).toBeLessThan(900);
			expect(v.overlaps, `${kind}: overlaps (with clearance)`).toBe(0);
			expect(v.solo[0], `${kind}: a single new entity`).toBeLessThan(900);
			expect(v.solo[1]).toBe(0);
			for (const d of v.chain) expect(d, `${kind}: the chain by its anchor`).toBeLessThan(500);
			// the loose pair is packed near the centre of where the movable entities were (about 1,672, 1,668), not thousands of units off
			for (const d of v.loose) expect(d, `${kind}: a loose entity`).toBeLessThan(600);
			expect(v.overlaps2).toBe(0);
		}
	});
});

test.describe('force: a connected chart is laid out as before', () => {
	test('one connected part, with or without fixed entities, gives exactly the positions of the earlier whole-chart algorithm', async ({ h }) => {
		// positions from the force layout before parts (release 1.96.0), for eight entities and eight links, first all movable, then with
		// the first two fixed
		const nodes = [[261, 153], [333, 128], [273, 324], [32, 245], [138, 325], [299, 254], [379, 176], [314, 231]];
		const edges = [[0, 1], [1, 2], [2, 3], [0, 4], [0, 5], [5, 6], [2, 7], [7, 1]];
		const expected = [
			{
				x: [329.2793810581981, 136.89900736003304, -46.76711104825607, -192.27562854889024, 372.01833393617375, 506.01379638527817, 658.6436492533993, 34.70953411503157],
				y: [235.95910837799076, 189.95870638856726, 179.7989823719934, 188.80177320371075, 382.4919937266588, 196.9177822725496, 164.35569838425636, 97.76549411510845]
			},
			{
				x: [261, 333, 513.2274003762698, 635.8973438440652, 172.48113446818607, 82.25771658658974, -32.738761730008015, 480.78141533289715],
				y: [153, 128, 85.78458709039096, 26.44394454477111, 307.6547868519161, 65.47301399831375, -0.3890730899735484, 195.45029886583802]
			}
		];
		const got = await h.page.evaluate(([nodes, edges]) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			return [0, 2].map((fixed) =>
				computeLayout({
					kind: 'force',
					nodes: nodes.map(([x, y], i) => ({ id: `n${String(i).padStart(2, '0')}`, x, y, l: -30, t: -20, r: 30, b: 20, move: i < fixed ? 0 : 1 })),
					edges: edges.map(([a, b]) => ({ a, b }))
				})
			);
		}, [nodes, edges] as const);
		got.forEach((res: any, k: number) => {
			res.x.forEach((v: number, i: number) => expect(v, `case ${k}, x of n${i}`).toBeCloseTo(expected[k].x[i], 6));
			res.y.forEach((v: number, i: number) => expect(v, `case ${k}, y of n${i}`).toBeCloseTo(expected[k].y[i], 6));
		});
	});
});
