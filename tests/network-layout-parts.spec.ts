import { test, expect } from './fixtures';
import { changes, mountApp } from './network-helpers';

/**
 * #447: force and minimize-crossings split the movable entities into connected parts. Parts linked to fixed entities stay by them; a few
 * free parts (single entities too) each stay where they were, or go to the nearest free spot from there; many run together with repulsion
 * cut off at a distance and a little gravity. Unlinked parts are no longer pushed thousands of units apart, and re-running a layout on its
 * own result moves nothing.
 */

const KINDS = ['force', 'minimize-crossings'] as const;

test.describe('force and minimize-crossings: free parts stay close', () => {
	test('twelve entities, one short chain: no larger than about three circular layouts, every pair close', async ({ h }) => {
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
		// close: within twice the side of a square holding every box with its spacing (48)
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
			// apart by at least the spacing (48) that free parts keep from each other
			expect(d).toBeGreaterThanOrEqual(30 + 48 - 1);
			expect(d).toBeLessThan(200);
		}
		for (const d of r.close) {
			expect(d).toBeGreaterThan(40);
			expect(d).toBeLessThan(400);
		}
	});

	test('linked parts keep their own link lengths beside loose entities, the chart stays compact, and shuffled input gives the same result', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move: 1 });
			// a triangle and a chain of four, then the same with ten loose entities around them (each part squashed, its entities overlapping,
			// so it is laid out again rather than kept as it was)
			const linked = [node('t0', 0, 0), node('t1', 30, 0), node('t2', 15, 25), node('c0', 300, 0), node('c1', 330, 0), node('c2', 360, 0), node('c3', 390, 0)];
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
			// seventeen boxes of 60 by 60, laid out where they were, fit in well under 900 units a side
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
				const chain = [node('c0', 420, 420), node('c1', 420, 420), node('c2', 420, 420), node('z0', 3000, 3000), node('z1', 3200, 3000)];
				const n2 = [...fixed, ...chain];
				const e2 = [...fedges, { a: 14, b: 30 }, { a: 30, b: 31 }, { a: 31, b: 32 }];
				const r2 = computeLayout({ kind, nodes: n2, edges: e2 });
				out[kind] = {
					fresh: fresh.map((_, k) => Math.hypot(r1.x[30 + k] - 500, r1.y[30 + k] - 400)),
					fixedKept: fixed.every((f, i) => r1.x[i] === f.x && r1.y[i] === f.y && r2.x[i] === f.x && r2.y[i] === f.y),
					overlaps: readability(at(n1, r1), fedges, 12).entityOverlaps,
					solo: [Math.hypot(one.x[30] - 500, one.y[30] - 400), readability(at([...fixed, node('solo', 0, 0)], one), fedges).entityOverlaps],
					chain: [30, 31, 32].map((k) => Math.hypot(r2.x[k] - 400, r2.y[k] - 400)),
					loose: [33, 34].map((k) => Math.hypot(r2.x[k] - chain[k - 30].x, r2.y[k] - chain[k - 30].y)),
					overlaps2: readability(at(n2, r2), e2).entityOverlaps
				};
			}
			return out;
		}, KINDS);
		for (const kind of KINDS) {
			const v = r[kind];
			expect(v.fixedKept, `${kind}: fixed entities stay put`).toBe(true);
			// free space is near: each lands within two entities and their spacing, 2 * (60 + 48), of where it was dropped
			for (const d of v.fresh) expect(d, `${kind}: a new entity from where it was dropped`).toBeLessThan(216);
			expect(v.overlaps, `${kind}: overlaps (with clearance)`).toBe(0);
			expect(v.solo[0], `${kind}: a single new entity`).toBeLessThan(216);
			expect(v.solo[1]).toBe(0);
			for (const d of v.chain) expect(d, `${kind}: the chain by its anchor`).toBeLessThan(500);
			// the loose pair, in clear space far off, stays where it was
			for (const d of v.loose) expect(d, `${kind}: a loose entity`).toBeLessThan(1);
			expect(v.overlaps2).toBe(0);
		}
	});

	test('two new entities dropped on either side of a fixed chart stay on their own sides instead of clumping', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move = 1) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move });
			const fixed = Array.from({ length: 30 }, (_, i) => node(`f${String(i).padStart(2, '0')}`, (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			return kinds.map((kind) => {
				const res = computeLayout({ kind, nodes: [...fixed, node('west', -300, 400), node('east', 1300, 400)], edges: fedges });
				return [res.x[30], res.y[30], res.x[31], res.y[31]];
			});
		}, KINDS);
		for (const [wx, wy, ex, ey] of r) {
			expect(Math.hypot(wx + 300, wy - 400), 'west').toBeLessThan(1);
			expect(Math.hypot(ex - 1300, ey - 400), 'east').toBeLessThan(1);
		}
	});

	test('re-running on its own result moves nothing: a lone entity, symmetric singletons, the reported chart, new entities among fixed ones', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move = 1, l = -30, t = -20, rr = 30, b = 40) => ({ id, x, y, l, t, r: rr, b, move });
			const fixed = Array.from({ length: 30 }, (_, i) => node(`f${String(i).padStart(2, '0')}`, (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			const cases: Record<string, [any[], any[]]> = {
				lone: [[...fixed, node('solo', -200, -200)], fedges],
				symmetric: [Array.from({ length: 10 }, (_, i) => node(`n${i}`, (i % 3) * 120, Math.floor(i / 3) * 120, 1, -30, -40, 30, 40)), []],
				reported: [Array.from({ length: 12 }, (_, i) => node('n' + String(i).padStart(2, '0'), (i % 4) * 120, Math.floor(i / 4) * 120, 1, 0, 0, 60, 80)), [{ a: 0, b: 1 }, { a: 1, b: 2 }]],
				among: [[...fixed, ...Array.from({ length: 5 }, (_, i) => node(`new${i}`, 500, 400))], fedges],
				many: [Array.from({ length: 30 }, (_, i) => node('s' + String(i).padStart(2, '0'), (i % 6) * 40, Math.floor(i / 6) * 40)), []]
			};
			// random trees of twenty and forty beside a far single entity (a part that large needs many damped steps to settle)
			let seed = 0;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			for (const size of [20, 40]) {
				seed = size;
				const nodes: any[] = [];
				const edges: any[] = [];
				for (let k = 0; k < size; k++) {
					nodes.push(node('t' + String(k).padStart(2, '0'), rand() * 1000, rand() * 1000));
					if (k) edges.push({ a: Math.floor(rand() * k), b: k });
				}
				nodes.push(node('zz', 20000, 20000));
				cases['tree' + size] = [nodes, edges];
			}
			const out: Record<string, number[]> = {};
			for (const [name, [nodes, edges]] of Object.entries(cases))
				out[name] = kinds.map((kind) => {
					const a = computeLayout({ kind, nodes, edges });
					const b = computeLayout({ kind, nodes: nodes.map((n, i) => ({ ...n, x: a.x[i], y: a.y[i] })), edges });
					return Math.max(...nodes.map((_, i) => Math.hypot(b.x[i] - a.x[i], b.y[i] - a.y[i])));
				});
			return out;
		}, KINDS);
		for (const [name, moves] of Object.entries(r)) moves.forEach((d, k) => expect(d, `${name}, ${KINDS[k]}`).toBeLessThanOrEqual(1));
	});

	test('ten trees of thirty: no larger than the whole-chart layout made them (within a fifth)', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			let seed = 5;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			const nodes: any[] = [];
			const edges: any[] = [];
			for (let c = 0; c < 10; c++) {
				const base = nodes.length;
				for (let k = 0; k < 30; k++) {
					nodes.push({ id: `c${String(c).padStart(3, '0')}_${String(k).padStart(2, '0')}`, x: rand() * 3000, y: rand() * 3000, l: -30, t: -20, r: 30, b: 20, move: 1 });
					if (k) edges.push({ a: base + Math.floor(rand() * k), b: nodes.length - 1 });
				}
			}
			return kinds.map((kind) => {
				const res = computeLayout({ kind, nodes, edges });
				return [Math.max(...res.x) - Math.min(...res.x), Math.max(...res.y) - Math.min(...res.y)];
			});
		}, KINDS);
		// the force layout before parts (release 1.96.0) spanned 2,511 by 2,763 here
		for (const [w, hgt] of r) {
			expect(w).toBeLessThanOrEqual(2511 * 1.2);
			expect(hgt).toBeLessThanOrEqual(2763 * 1.2);
		}
	});

	test('twenty new entities dropped on one spot among fixed ones: close by, clear of everything, and a re-run moves nothing', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move = 1) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move });
			const fixed = Array.from({ length: 30 }, (_, i) => node(`f${String(i).padStart(2, '0')}`, (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			const nodes = [...fixed, ...Array.from({ length: 20 }, (_, i) => node(`new${String(i).padStart(2, '0')}`, 500, 400))];
			return kinds.map((kind) => {
				const a = computeLayout({ kind, nodes, edges: fedges });
				const at = nodes.map((n, i) => ({ ...n, x: a.x[i], y: a.y[i] }));
				const b = computeLayout({ kind, nodes: at, edges: fedges });
				return {
					far: Math.max(...nodes.slice(30).map((_, k) => Math.hypot(a.x[30 + k] - 500, a.y[30 + k] - 400))),
					overlaps: readability(at, fedges, 12).entityOverlaps,
					fixedKept: fixed.every((f, i) => a.x[i] === f.x && a.y[i] === f.y),
					rerun: Math.max(...nodes.map((_, i) => Math.hypot(b.x[i] - a.x[i], b.y[i] - a.y[i])))
				};
			});
		}, KINDS);
		for (const v of r) {
			// the whole-chart layout sent them up to about 7,300 units off
			expect(v.far).toBeLessThan(1000);
			expect(v.overlaps).toBe(0);
			expect(v.fixedKept).toBe(true);
			expect(v.rerun).toBeLessThanOrEqual(1);
		}
	});

	test('seventeen or thirty free parts stay by where they were, as sixteen do, with or without fixed entities', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			let seed = 0;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			const node = (id: string, x: number, y: number, move = 1) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move });
			const fixed = Array.from({ length: 30 }, (_, i) => node('f' + String(i).padStart(2, '0'), (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			const mean = (kind: string, nodes: any[], edges: any[], off: number) => {
				const res = computeLayout({ kind, nodes, edges });
				const d = nodes.slice(off).map((n, k) => Math.hypot(res.x[off + k] - n.x, res.y[off + k] - n.y));
				return d.reduce((t, v) => t + v, 0) / d.length;
			};
			const out: Record<string, number> = {};
			for (const kind of kinds)
				for (const n of [16, 17, 30]) {
					seed = 9;
					const single = Array.from({ length: n }, (_, i) => node('s' + String(i).padStart(3, '0'), -600 + rand() * 2400, -600 + rand() * 2000));
					out[kind + ' ' + n + ' single, fixed'] = mean(kind, [...fixed, ...single], fedges, 30);
					out[kind + ' ' + n + ' single'] = mean(kind, single, [], 0);
					seed = 4;
					const pairs: any[] = [];
					const links: any[] = [];
					for (let c = 0; c < n; c++) {
						const [x, y] = [rand() * 4000, rand() * 4000];
						pairs.push(node('p' + String(c).padStart(2, '0') + 'a', x, y), node('p' + String(c).padStart(2, '0') + 'b', x + 100, y));
						links.push({ a: 2 * c, b: 2 * c + 1 });
					}
					out[kind + ' ' + n + ' pairs'] = mean(kind, pairs, links, 0);
					const away = fixed.map((f) => ({ ...f, x: f.x + 6000 }));
					out[kind + ' ' + n + ' pairs, fixed'] = mean(kind, [...away, ...pairs], [...fedges, ...links.map((e) => ({ a: e.a + 30, b: e.b + 30 }))], 30);
				}
			return out;
		}, KINDS);
		// before, seventeen parts or more ran together and spread out: single entities moved 250 to 460 units on average, pairs about 800
		for (const [name, d] of Object.entries(r)) expect(d, name).toBeLessThan(name.includes('pairs') ? 60 : 30);
	});

	test('twenty linked pairs stretched six hundred units apart come back to about the ideal link length', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 40, move: 1 });
			const nodes: any[] = [];
			const edges: any[] = [];
			for (let k = 0; k < 20; k++) {
				nodes.push(node('a' + String(k).padStart(2, '0'), 0, 100 * k), node('b' + String(k).padStart(2, '0'), 600, 100 * k));
				edges.push({ a: 2 * k, b: 2 * k + 1 });
			}
			return kinds.map((kind) => {
				const res = computeLayout({ kind, nodes, edges });
				return edges.map((e) => Math.hypot(res.x[e.a] - res.x[e.b], res.y[e.a] - res.y[e.b]));
			});
		}, KINDS);
		// the ideal length here is 108 (twice the radius plus the spacing): before, readable but stretched links were kept at 600
		for (const lengths of r)
			for (const d of lengths) {
				expect(d).toBeGreaterThan(54);
				expect(d).toBeLessThanOrEqual(216);
			}
	});

	test('many entities and pairs among a few fixed ones: no more overlaps than the whole-chart layout left', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			let seed = 7;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			const node = (id: string, move: number) => ({ id, x: rand() * 3600, y: rand() * 3600, l: -30, t: -20, r: 30, b: 20, move });
			const nodes: any[] = [];
			const edges: any[] = [];
			for (let i = 0; i < 20; i++) nodes.push(node('f' + String(i).padStart(4, '0'), 0));
			for (let i = 0; i < 400; i++) nodes.push(node('s' + String(i).padStart(4, '0'), 1));
			while (nodes.length < 1000) {
				nodes.push(node('p' + String(nodes.length).padStart(5, '0'), 1), node('p' + String(nodes.length + 1).padStart(5, '0'), 1));
				edges.push({ a: nodes.length - 2, b: nodes.length - 1 });
			}
			const res = computeLayout({ kind: 'force', nodes, edges });
			return readability(nodes.map((p, i) => ({ ...p, x: res.x[i], y: res.y[i] })), edges, 0).entityOverlaps;
		});
		// the force layout before parts (release 1.96.0) left none here
		expect(r).toBe(0);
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

test.describe('force and minimize-crossings: parts linked only to theme lines, and re-running on a connected chart (#447, 1.96.1)', () => {
	test('parts linked only to theme lines, with no fixed entity, stay about as wide as they started and each stays by its line', async ({ h }) => {
		// 1.96.1 ran such parts together as held parts, with nothing to pull them back but the lines (which pull only vertically): about
		// 6,700 units wide here (one chart came out 8,474 wide instead of about 900)
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 20, move: 1 });
			const line = (id: string, y: number) => ({ id, x: 0, y, l: 0, t: 0, r: 0, b: 0, move: 2, line: true });
			const out: any[] = [];
			// a few parts (placed one by one) and many (run together), by two or three lines 400 apart
			for (const [count, columns] of [[8, 4], [24, 6]])
				for (const lines of [2, 3]) {
					const nodes: any[] = [];
					const edges: any[] = [];
					const parts: { base: number; size: number; y: number }[] = [];
					for (let k = 0; k < lines; k++) nodes.push(line(`line${k}`, k * 400));
					// parts of three or four entities in a chain, squashed on one spot 80 below their line, the first linked to the line
					for (let p = 0; p < count; p++) {
						const ln = p % lines;
						const size = 3 + (p % 2);
						const base = nodes.length;
						for (let k = 0; k < size; k++) nodes.push(node(`p${String(p).padStart(2, '0')}e${k}`, (p % columns) * 300 + k * 4, ln * 400 + 80 + k * 3));
						for (let k = 1; k < size; k++) edges.push({ a: base + k - 1, b: base + k });
						edges.push({ a: base, b: ln });
						parts.push({ base, size, y: ln * 400 });
					}
					const solid = nodes.map((n, i) => (n.line ? -1 : i)).filter((i) => i >= 0);
					const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
					const circular = computeLayout({ kind: 'circular', nodes, edges });
					for (const kind of kinds) {
						const res = computeLayout({ kind, nodes, edges });
						const again = computeLayout({ kind, nodes: nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] })), edges });
						out.push({
							name: `${count} parts, ${lines} lines, ${kind}`,
							many: count > 16,
							start: spread(solid.map((i) => nodes[i].x)),
							circular: spread(solid.map((i) => circular.x[i])),
							width: spread(solid.map((i) => res.x[i])),
							// how far each part's linked entity, and the part's centre, are from its line
							linked: parts.map(({ base, y }) => Math.abs(res.y[base] - y)),
							centre: parts.map(({ base, size, y }) => Math.abs(Array.from({ length: size }, (_, k) => res.y[base + k]).reduce((t, v) => t + v, 0) / size - y)),
							// and a second run on the result
							moved: Math.max(...solid.map((i) => Math.hypot(again.x[i] - res.x[i], again.y[i] - res.y[i])))
						});
					}
				}
			return out;
		}, KINDS);
		// the ideal link length: twice the typical radius (30, for 60 by 40 boxes) plus the spacing (48)
		const K = 2 * 30 + 48;
		for (const c of r) {
			expect(c.width, `${c.name}: width against where the parts started`).toBeLessThanOrEqual(2 * c.start);
			expect(c.width, `${c.name}: width against circular`).toBeLessThanOrEqual(1.5 * c.circular);
			for (const d of c.linked) expect(d, `${c.name}: the linked entity from its line`).toBeLessThanOrEqual(c.many ? 1.5 * K : K);
			for (const d of c.centre) expect(d, `${c.name}: a part's centre from its line`).toBeLessThanOrEqual(c.many ? 3 * K : 2 * K);
			expect(c.moved, `${c.name}: the second run`).toBeLessThanOrEqual(1);
		}
	});

	test('re-running on its own result moves nothing: connected random charts of 30, 80 and 200, theme lines with timed events, a part held by a fixed chart', async ({ h }) => {
		// 1.96.1 laid a connected chart out again from scratch: up to about 1,700 units of movement on the second run
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			let seed = 0;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			const node = (id: string, x: number, y: number, move = 1) => ({ id, x, y, l: -30, t: -20, r: 30, b: 20, move });
			const cases: Record<string, { nodes: any[]; edges: any[] }> = {};
			// a random tree over n entities scattered over a square, with a quarter as many links again
			for (const n of [30, 80, 200]) {
				seed = n;
				const nodes: any[] = [];
				const edges: any[] = [];
				for (let k = 0; k < n; k++) {
					nodes.push(node('c' + String(k).padStart(3, '0'), rand() * Math.sqrt(n) * 100, rand() * Math.sqrt(n) * 100));
					if (k) edges.push({ a: Math.floor(rand() * k), b: k });
				}
				for (let k = 0; k < n / 4; k++) {
					const [a, b] = [Math.floor(rand() * n), Math.floor(rand() * n)];
					if (a !== b) edges.push({ a, b });
				}
				cases[`connected ${n}`] = { nodes, edges };
			}
			// on a time axis: three theme lines, twelve events on them at their times (vertical moves only), ten entities linked to events
			seed = 3;
			const nodes: any[] = [];
			const edges: any[] = [];
			for (let k = 0; k < 3; k++) nodes.push({ id: `line${k}`, x: 0, y: k * 250, l: 0, t: 0, r: 0, b: 0, move: 2, line: true });
			for (let k = 0; k < 12; k++) {
				nodes.push(node('e' + String(k).padStart(2, '0'), 100 + k * 90, rand() * 600, 2));
				edges.push({ a: nodes.length - 1, b: k % 3, bx: 100 + k * 90 });
			}
			for (let k = 0; k < 10; k++) {
				nodes.push(node('u' + String(k).padStart(2, '0'), rand() * 1200, rand() * 700));
				edges.push({ a: nodes.length - 1, b: 3 + Math.floor(rand() * 12) });
				if (k % 3 === 0) edges.push({ a: nodes.length - 1, b: 3 + Math.floor(rand() * 12) });
			}
			cases['timed events'] = { nodes, edges };
			// a part of twenty linked to one entity of a fixed chart of thirty (held)
			seed = 1;
			const fixed: any[] = Array.from({ length: 30 }, (_, i) => node(`f${String(i).padStart(2, '0')}`, (i % 6) * 200, Math.floor(i / 6) * 200, 0));
			const fedges: any[] = fixed.slice(1).map((_, i) => ({ a: i, b: i + 1 }));
			for (let k = 0; k < 20; k++) {
				fixed.push(node('h' + String(k).padStart(2, '0'), 1300 + rand() * 600, rand() * 600));
				fedges.push({ a: 30 + k, b: k ? 30 + Math.floor(rand() * k) : 5 });
			}
			cases['held by a fixed chart'] = { nodes: fixed, edges: fedges };
			const out: Record<string, { moved: number; first: number; xs: number }> = {};
			for (const [name, { nodes, edges }] of Object.entries(cases))
				for (const kind of kinds) {
					const a = computeLayout({ kind, nodes, edges });
					const b = computeLayout({ kind, nodes: nodes.map((n, i) => ({ ...n, x: a.x[i], y: a.y[i] })), edges });
					out[`${name}, ${kind}`] = {
						moved: Math.max(...nodes.map((_, i) => Math.hypot(b.x[i] - a.x[i], b.y[i] - a.y[i]))),
						// the first run still lays the chart out, and timed events keep their x
						first: Math.max(...nodes.map((n, i) => Math.hypot(a.x[i] - n.x, a.y[i] - n.y))),
						xs: Math.max(...nodes.map((n, i) => (n.move === 2 ? Math.abs(a.x[i] - n.x) + Math.abs(b.x[i] - n.x) : 0)))
					};
				}
			return out;
		}, KINDS);
		for (const [name, v] of Object.entries(r)) {
			expect(v.moved, `${name}: the second run`).toBeLessThanOrEqual(1);
			expect(v.first, `${name}: the first run`).toBeGreaterThan(50);
			expect(v.xs, `${name}: timed x`).toBe(0);
		}
	});
});

test.describe('force and minimize-crossings: only their own result is kept (#447 review)', () => {
	test('a chart laid out by circular or grouped is laid out again, with no more crossings than 1.96.1 left', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 20, move: 1 });
			const at = (nodes: any[], res: any) => nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] }));
			const out: { name: string; moved: number; crossings: number }[] = [];
			for (const n of [25, 50]) {
				// a random tree with a quarter as many links again
				let seed = n * 3 + 1;
				const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
				const nodes: any[] = [];
				const edges: any[] = [];
				for (let k = 0; k < n; k++) {
					nodes.push(node('c' + String(k).padStart(4, '0'), rand() * Math.sqrt(n) * 100, rand() * Math.sqrt(n) * 100));
					if (k) edges.push({ a: Math.floor(rand() * k), b: k });
				}
				for (let k = 0; k < n / 4; k++) {
					const [a, b] = [Math.floor(rand() * n), Math.floor(rand() * n)];
					if (a !== b) edges.push({ a, b });
				}
				for (const start of ['circular', 'grouped']) {
					const first = computeLayout({ kind: start, nodes, edges });
					for (const kind of kinds) {
						const res = computeLayout({ kind, nodes: at(nodes, first), edges });
						out.push({
							name: `${n}, ${start} then ${kind}`,
							moved: Math.max(...nodes.map((_, i) => Math.hypot(res.x[i] - first.x[i], res.y[i] - first.y[i]))),
							crossings: readability(at(nodes, res), edges).crossings
						});
					}
				}
			}
			return out;
		}, KINDS);
		// what 1.96.1 left (force, then minimize-crossings)
		const most: Record<string, number> = {
			'25, circular then force': 0,
			'25, circular then minimize-crossings': 0,
			'25, grouped then force': 0,
			'25, grouped then minimize-crossings': 0,
			'50, circular then force': 9,
			'50, circular then minimize-crossings': 9,
			'50, grouped then force': 15,
			'50, grouped then minimize-crossings': 13
		};
		expect(r).toHaveLength(8);
		for (const c of r) {
			expect(c.moved, `${c.name}: moved`).toBeGreaterThan(300);
			expect(c.crossings, `${c.name}: crossings`).toBeLessThanOrEqual(most[c.name]);
		}
	});

	test('an entity added to a laid-out chart: nothing overlaps and no link runs behind an entity afterwards', async ({ h }) => {
		const r = await h.page.evaluate((kinds) => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number) => ({ id, x, y, l: -30, t: -20, r: 30, b: 20, move: 1 });
			const at = (nodes: any[], res: any) => nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] }));
			const n = 80;
			let seed = n + 11;
			const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff), seed / 0x7fffffff);
			const nodes: any[] = [];
			const edges: any[] = [];
			for (let k = 0; k < n; k++) {
				nodes.push(node('c' + String(k).padStart(4, '0'), rand() * Math.sqrt(n) * 100, rand() * Math.sqrt(n) * 100));
				if (k) edges.push({ a: Math.floor(rand() * k), b: k });
			}
			for (let k = 0; k < n / 4; k++) {
				const [a, b] = [Math.floor(rand() * n), Math.floor(rand() * n)];
				if (a !== b) edges.push({ a, b });
			}
			const out: { name: string; before: number; overlaps: number; behind: number }[] = [];
			for (const kind of kinds)
				for (const [dx, dy] of [[20, 10], [0, 70]]) {
					const laid = at(nodes, computeLayout({ kind, nodes, edges }));
					// a new entity by c0005 (overlapping it, or 70 units below), linked to it
					const more = [...laid, node('zz-new', laid[5].x + dx, laid[5].y + dy)];
					const links = [...edges, { a: 5, b: n }];
					const res = computeLayout({ kind, nodes: more, edges: links });
					const before = readability(more, links, 12);
					const after = readability(at(more, res), links, 12);
					out.push({ name: `${kind}, new entity at ${dx}, ${dy}`, before: before.entityOverlaps + before.linkOverlaps, overlaps: after.entityOverlaps, behind: after.linkOverlaps });
				}
			return out;
		}, KINDS);
		for (const c of r) {
			expect(c.before, `${c.name}: a problem to fix`).toBeGreaterThan(0);
			expect(c.overlaps, `${c.name}: overlaps`).toBe(0);
			expect(c.behind, `${c.name}: links behind entities`).toBe(0);
		}
	});

	test('layout() in the chart: a second run of the same kind reports nothing; another kind, then force, lays it out again', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		const run = (kind: string) => h.page.evaluate((k) => (window as any).__h.call('layout', k, { animate: false }), kind);
		const batches = async () => (await changes(h)).filter((c) => c.origin === 'layout').length;
		await run('force');
		expect(await batches()).toBe(1);
		// the document holds the result in whole units: still the layout's own result
		await run('force');
		expect(await batches(), 'a second force run').toBe(1);
		await run('circular');
		await run('force');
		expect(await batches(), 'circular, then force').toBe(3);
	});
});
