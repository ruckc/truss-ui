import { test, expect } from './fixtures';
import { wanted } from './helpers';

type P = { x: number; y: number };

if (wanted('Tour'))
	test.describe('Tour geometry (pure helpers)', () => {
		const R = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
		const card = R(400, 300, 300, 200);

		test('unionRect, overlaps, ringRadius and parseRadius', async ({ h }) => {
			expect(await h.lib('tourGeometry.unionRect', [])).toBeNull();
			expect(await h.lib('tourGeometry.unionRect', [R(10, 20, 30, 40), R(100, 5, 10, 10)])).toEqual(R(10, 5, 100, 55));
			expect(await h.lib('tourGeometry.overlaps', R(0, 0, 10, 10), R(5, 5, 10, 10))).toBe(true);
			expect(await h.lib('tourGeometry.overlaps', R(0, 0, 10, 10), R(10, 0, 10, 10))).toBe(false);
			expect(await h.lib('tourGeometry.overlaps', R(0, 0, 10, 10), R(0, 20, 10, 10))).toBe(false);
			expect(await h.lib('tourGeometry.ringRadius', 16, 6)).toBe(22);
			expect(await h.lib('tourGeometry.ringRadius', -4, -2)).toBe(0);
			expect(await h.lib('tourGeometry.parseRadius', '16px', 100, 50)).toBe(16);
			expect(await h.lib('tourGeometry.parseRadius', '50%', 100, 40)).toBe(20);
			expect(await h.lib('tourGeometry.parseRadius', '12px 4px', 100, 50)).toBe(12);
			expect(await h.lib('tourGeometry.parseRadius', '4px 12px', 100, 50)).toBe(12);
			expect(await h.lib('tourGeometry.parseRadius', '999px', 100, 40)).toBe(20);
			expect(await h.lib('tourGeometry.parseRadius', '', 100, 40)).toBe(0);
			expect(await h.lib('tourGeometry.parseRadius', 'auto', 100, 40)).toBe(0);
		});

		test('leaveSide picks the nearest edge; facingSide the side of the target facing a point', async ({ h }) => {
			const side = (t: object) => h.lib('tourGeometry.leaveSide', card, t);
			expect(await side(R(100, 350, 50, 30))).toBe('left');
			expect(await side(R(900, 350, 50, 30))).toBe('right');
			expect(await side(R(500, 50, 50, 30))).toBe('top');
			expect(await side(R(500, 700, 50, 30))).toBe('bottom');
			// diagonal: the smaller gap wins
			expect(await side(R(300, 150, 60, 30))).toBe('left');
			expect(await side(R(350, 275, 20, 20))).toBe('top');
			// overlapping the card: left or right of its centre
			expect(await side(R(420, 320, 40, 40))).toBe('left');
			expect(await side(R(640, 320, 40, 40))).toBe('right');
			const t = R(100, 100, 100, 50);
			expect(await h.lib('tourGeometry.facingSide', t, { x: 0, y: 125 })).toBe('left');
			expect(await h.lib('tourGeometry.facingSide', t, { x: 400, y: 125 })).toBe('right');
			expect(await h.lib('tourGeometry.facingSide', t, { x: 150, y: 0 })).toBe('top');
			expect(await h.lib('tourGeometry.facingSide', t, { x: 150, y: 400 })).toBe('bottom');
			// degenerate sizes do not divide by zero
			expect(await h.lib('tourGeometry.facingSide', R(10, 10, 0, 0), { x: 50, y: 10 })).toBe('right');
		});

		test('link leaves the card and enters the target perpendicular to their edges, on every side', async ({ h }) => {
			const cases: [P, string, ReturnType<typeof R>, string, P, P][] = [
				// from, leaving side, target, entering side, direction of the first control point, direction of the last
				[{ x: 400, y: 380 }, 'left', R(100, 350, 60, 60), 'right', { x: -1, y: 0 }, { x: 1, y: 0 }],
				[{ x: 700, y: 380 }, 'right', R(900, 350, 60, 60), 'left', { x: 1, y: 0 }, { x: -1, y: 0 }],
				[{ x: 550, y: 300 }, 'top', R(500, 50, 100, 40), 'bottom', { x: 0, y: -1 }, { x: 0, y: 1 }],
				[{ x: 550, y: 500 }, 'bottom', R(500, 700, 100, 40), 'top', { x: 0, y: 1 }, { x: 0, y: -1 }]
			];
			for (const [from, side, t, enter, d1, d2] of cases) {
				const l = await h.lib('tourGeometry.link', from, side, t);
				expect(l.side).toBe(side);
				expect(l.enter).toBe(enter);
				expect(l.d).toMatch(/^M[\d. -]+C[\d. -]+$/);
				const [p0, c1, c2, p3] = l.pts as P[];
				expect(p0).toEqual(from);
				expect(Math.sign(c1.x - p0.x)).toBe(d1.x);
				expect(Math.sign(c1.y - p0.y)).toBe(d1.y);
				expect(Math.sign(c2.x - p3.x)).toBe(d2.x);
				expect(Math.sign(c2.y - p3.y)).toBe(d2.y);
				// the end point lies on the facing edge of the target
				const onEdge = enter === 'left' ? p3.x === t.x : enter === 'right' ? p3.x === t.x + t.w : enter === 'top' ? p3.y === t.y : p3.y === t.y + t.h;
				expect(onEdge).toBe(true);
			}
			// a very short link still reaches out at least 24px
			const near = await h.lib('tourGeometry.link', { x: 400, y: 380 }, 'left', R(380, 350, 10, 60));
			expect(Math.abs(near.pts[1].x - 400)).toBeGreaterThanOrEqual(24);
		});

		test('straight runs to the nearest point of the target', async ({ h }) => {
			const l = await h.lib('tourGeometry.straight', { x: 450, y: 300 }, 'top', R(400, 100, 100, 50));
			expect([l.x1, l.y1, l.x2, l.y2]).toEqual([450, 300, 450, 150]);
			expect(l.d).toBe('M450 300L450 150');
			const m = await h.lib('tourGeometry.straight', { x: 700, y: 380 }, 'right', R(900, 350, 60, 60));
			expect([m.x2, m.y2]).toEqual([900, 380]);
		});

		test('orderEntries sorts left / right entries top to bottom and leaves the others where they are', async ({ h }) => {
			const e = (id: number, r: object | null) => ({ id, rect: r });
			const order = await h.lib('tourGeometry.orderEntries', card, [
				e(0, R(100, 450, 40, 20)), // left, low
				e(1, null), // no target: stays
				e(2, R(500, 50, 40, 20)), // above: stays
				e(3, R(100, 320, 40, 20)), // left, high
				e(4, R(900, 400, 40, 20)), // right
				e(5, R(900, 310, 40, 20)) // right, higher
			]);
			expect(order).toEqual([5, 1, 2, 3, 4, 0]);
			expect(await h.lib('tourGeometry.orderEntries', card, [])).toEqual([]);
		});

		test('planLinks: row-level starts on left / right edges, spread starts on top / bottom edges', async ({ h }) => {
			const e = (id: number, rect: object, row: P) => ({ id, rect, row });
			const plan = await h.lib('tourGeometry.planLinks', card, [
				e(0, R(100, 350, 40, 20), { x: 420, y: 340 }),
				e(1, R(900, 350, 40, 20), { x: 420, y: 5000 }), // row below the card: kept inside it
				e(2, R(600, 50, 40, 20), { x: 420, y: 360 }),
				e(3, R(420, 40, 40, 20), { x: 420, y: 400 }),
				e(4, R(500, 700, 40, 20), { x: 420, y: 440 })
			]);
			expect(plan[0]).toEqual({ id: 0, side: 'left', from: { x: 400, y: 340 } });
			expect(plan[1]).toEqual({ id: 1, side: 'right', from: { x: 700, y: 500 } });
			// two targets above: ranked by x, so id 3 starts left of id 2
			expect(plan[3]).toEqual({ id: 3, side: 'top', from: { x: 500, y: 300 } });
			expect(plan[2]).toEqual({ id: 2, side: 'top', from: { x: 600, y: 300 } });
			expect(plan[4]).toEqual({ id: 4, side: 'bottom', from: { x: 550, y: 500 } });
		});

		test('sample, segmentsIntersect and polylinesCross find crossing curves', async ({ h }) => {
			const l = await h.lib('tourGeometry.link', { x: 400, y: 380 }, 'left', R(100, 350, 60, 60));
			const pts = (await h.lib('tourGeometry.sample', l, 10)) as P[];
			expect(pts).toHaveLength(11);
			expect(pts[0]).toEqual({ x: 400, y: 380 });
			expect(pts[10].x).toBeCloseTo(l.x2, 5);
			expect(((await h.lib('tourGeometry.sample', l)) as P[]).length).toBe(33);
			const seg = (a: P, b: P, c: P, d: P) => h.lib('tourGeometry.segmentsIntersect', a, b, c, d);
			expect(await seg({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(true);
			expect(await seg({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 5 }, { x: 10, y: 5 })).toBe(false);
			expect(await seg({ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(false);
			// two links whose rows and targets are swapped cross; the same two in target order do not
			const a = await h.lib('tourGeometry.link', { x: 400, y: 340 }, 'left', R(100, 450, 60, 40)); // upper row, lower target
			const b = await h.lib('tourGeometry.link', { x: 400, y: 420 }, 'left', R(100, 320, 60, 40)); // lower row, upper target
			const c = await h.lib('tourGeometry.link', { x: 400, y: 340 }, 'left', R(100, 320, 60, 40));
			const d = await h.lib('tourGeometry.link', { x: 400, y: 420 }, 'left', R(100, 450, 60, 40));
			const sa = (await h.lib('tourGeometry.sample', a)) as P[], sb = (await h.lib('tourGeometry.sample', b)) as P[];
			const sc = (await h.lib('tourGeometry.sample', c)) as P[], sd = (await h.lib('tourGeometry.sample', d)) as P[];
			expect(await h.lib('tourGeometry.polylinesCross', sa, sb)).toBe(true);
			expect(await h.lib('tourGeometry.polylinesCross', sc, sd)).toBe(false);
		});
	});
