import { test, expect, type Harness } from './fixtures';
import { mountApp } from './network-helpers';

/**
 * #447 (analystcraft): on a short link the label's gap swallowed the whole visible line, so only the text showed. A label now leaves a gap
 * only where the drawn line keeps at least MIN_STUB (12 units) on both sides of it; on a shorter link it sits beside the line (above a
 * horizontal one), and the whole line shows. Layouts leave a labelled link room for its label and the stubs.
 */

const call = (h: Harness, name: string, ...args: unknown[]) => h.page.evaluate(([n, a]) => (window as any).__h.call(n, ...(a as unknown[])), [name, args] as const);
const box = (id: string, x: number, y: number, label = id) => ({ id, kind: 'box', x, y, width: 120, height: 40, label });

/** The colour of the live canvas at a chart point (the harness view is x -50, y -50, zoom 1). */
const pixel = (h: Harness, x: number, y: number) =>
	h.page.evaluate(([cx, cy]) => {
		const c = document.querySelector('#stage .trn canvas') as HTMLCanvasElement;
		const k = c.width / c.getBoundingClientRect().width;
		return [...c.getContext('2d')!.getImageData(Math.round((cx + 50) * k), Math.round((cy + 50) * k), 1, 1).data];
	}, [x, y] as const);
const frame = (h: Harness) => h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const same = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) <= 8);

/** The label groups of an SVG export: link id → whether its line leaves a gap, and the label box's centre. */
async function labels(h: Harness) {
	const r = (await call(h, 'exportSvg')) as { ok: boolean; value: string };
	expect(r.ok).toBe(true);
	return h.page.evaluate((svg) => {
		const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
		return Object.fromEntries([...d.querySelectorAll('[data-label]')].map((g) => [g.getAttribute('data-label'), g.getAttribute('data-gap') === 'true']));
	}, r.value);
}

test.describe('link labels on short links', () => {
	test('the repro: a short labelled link shows its whole line, the label beside it (above a horizontal link)', async ({ h }) => {
		await mountApp(h);
		// siblings 165 units apart (centre to centre): about 39 units of line between the outlines, less than "Employer" and two stubs
		// (and an unlabelled link below, for the colour of a line)
		await h.set('entities', [box('a', 0, 0, 'Ada'), box('b', 165, 0, 'Brook'), box('c', 0, 300, 'Cy')]);
		await h.set('links', [{ id: 'e', from: 'a', to: 'b', label: 'Employer' }, { id: 'ref', from: 'a', to: 'c' }]);
		await frame(h);
		const line = await pixel(h, 60, 150);
		// the line at y 20, on both sides of the middle: drawn, not covered by the label's box
		for (const x of [128, 136, 149, 157]) expect(same(await pixel(h, x, 20), line), `line pixel at x ${x}`).toBe(true);
		expect(await labels(h)).toEqual({ e: false, ref: undefined });
	});

	test('a label beside a short line clears the entities at both ends (drawn over neither), and clicking it selects the link', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [box('a', 0, 0, 'Ada'), box('b', 165, 0, 'Brook')]);
		await h.set('links', [{ id: 'e', from: 'a', to: 'b', label: 'Employer' }]);
		await frame(h);
		const r = (await call(h, 'exportSvg')) as { ok: boolean; value: string };
		// the label’s box, from its rounded rectangle (M x+4 y …) and its centred text
		const lb = await h.page.evaluate((svg) => {
			const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
			const g = d.querySelector('[data-label="e"]')!;
			const [mx, my] = g.querySelector('path')!.getAttribute('d')!.slice(1).split(/[ A-Z]/).map(Number);
			const cx = Number(g.querySelector('text')!.getAttribute('x'));
			const x = mx - 4;
			return { x, y: my, width: 2 * (cx - x), height: 16 };
		}, r.value);
		const clear = (o: { x: number; y: number; width: number; height: number }) => lb.x >= o.x + o.width || lb.x + lb.width <= o.x || lb.y >= o.y + o.height || lb.y + lb.height <= o.y;
		expect(clear({ x: 0, y: 0, width: 120, height: 40 }), JSON.stringify(lb)).toBe(true);
		expect(clear({ x: 165, y: 0, width: 120, height: 40 }), JSON.stringify(lb)).toBe(true);
		// on the canvas: the label box’s fill shows at its corner, where an entity was drawn over it before
		const fill = await pixel(h, lb.x + 2, lb.y + lb.height / 2);
		const inside = await pixel(h, 8, 36);
		expect(same(fill, inside), 'the label is not under an entity').toBe(false);
		// the label is part of the link for the pointer
		const c = (await h.page.evaluate((q) => (window as any).__h.call('toClient', q), { x: lb.x + lb.width / 2, y: lb.y + lb.height / 2 })) as { x: number; y: number };
		await h.page.mouse.click(c.x, c.y);
		expect(await h.val('selection')).toEqual(['e']);
	});

	test('a long link still leaves a gap under its label, centred on the line', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [box('a', 0, 0), box('b', 400, 0)]);
		// spaces around the text widen the box past it: the gap shows clear of the glyphs
		await h.set('links', [{ id: 'e', from: 'a', to: 'b', label: '      Employer      ' }]);
		await frame(h);
		const line = await pixel(h, 140, 20);
		expect(line[3], 'the stub near the source is drawn').toBeGreaterThan(100);
		expect(same(await pixel(h, 390, 20), line), 'the stub near the target').toBe(true);
		// inside the label's box, left of its text: the line's gap
		expect(same(await pixel(h, 226, 20), line), 'the line is gapped under the label box').toBe(false);
		expect(same(await pixel(h, 226, 20), await pixel(h, 226, 14)), 'the box fill, not the line').toBe(true);
		expect(await labels(h)).toEqual({ e: true });
	});

	test('vertical, self-loop and bent links keep their labels readable; the label edit opens over the placed label', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [box('a', 0, 0), box('b', 0, 60), box('c', 400, 0), box('d', 400, 300)]);
		await h.set('links', [
			{ id: 'v', from: 'a', to: 'b', label: 'Vertical label' },
			{ id: 'loop', from: 'c', to: 'c', label: 'self' },
			{ id: 'bent', from: 'c', to: 'd', bends: [{ x: 600, y: 20 }, { x: 600, y: 320 }], label: 'bent' }
		]);
		await frame(h);
		const got = await labels(h);
		expect(got).toMatchObject({ v: false, loop: true, bent: true });
		// a vertical short link: the label goes to the right of the line, which stays drawn at x 60
		const fill = await pixel(h, 66, 50);
		expect(fill[3], 'the label box starts just right of the line').toBe(255);
		expect(same(await pixel(h, 60, 50), fill)).toBe(false);
		await call(h, 'editLabel', 'v');
		const input = h.stage.locator('input.edit');
		await expect(input).toBeVisible();
		const r = await input.boundingBox();
		const mid = (await call(h, 'toClient', { x: 60, y: 50 })) as { x: number; y: number };
		expect(r!.x + r!.width / 2).toBeGreaterThan(mid.x + 20);
		await h.page.keyboard.press('Escape');
	});
});

test.describe('layouts leave room for link labels', () => {
	const doc = () => ({
		entities: [box('root', 0, 0, 'Root'), box('s1', 0, 0, 'One'), box('s2', 0, 0, 'Two'), box('s3', 0, 0, 'Three')].map((e, i) => ({ ...e, x: i * 10, y: i * 7 })),
		links: [
			{ id: 'r1', from: 'root', to: 's1' },
			{ id: 'r2', from: 'root', to: 's2' },
			{ id: 'r3', from: 'root', to: 's3' },
			{ id: 'emp', from: 's1', to: 's2', label: 'Employer' },
			{ id: 'long', from: 's2', to: 's3', label: 'A much longer relationship label' },
			{ id: 'down', from: 'root', to: 's3', label: 'Director of operations', lane: 1 }
		]
	});
	for (const kind of ['hierarchical', 'force', 'circular', 'grouped', 'minimize-crossings'] as const)
		test(`${kind}: every labelled link keeps its label and a stub of line on both sides`, async ({ h }) => {
			await mountApp(h, {}, {}, 700);
			const d = doc();
			await h.set('entities', d.entities);
			await h.set('links', d.links);
			const res = (await call(h, 'layout', kind, { animate: false, spacing: 24, roots: ['root'] })) as { result: string };
			expect(res.result).toBe('ok');
			await frame(h);
			const got = await labels(h);
			expect(got, 'a label over a gap means at least label + 2 × 12 units of line').toEqual({ emp: true, long: true, down: true });
		});

	test('the request carries each labelled link’s room: label box plus two stubs', async ({ h }) => {
		await mountApp(h);
		const gaps = await h.page.evaluate(() => {
			const { Scene } = (window as any).__h.lib.networkScene;
			const { layoutRequest } = (window as any).__h.lib.networkLayoutClient;
			const ctx = document.createElement('canvas').getContext('2d')!;
			const measure = (t: string, size: number) => ((ctx.font = `${size}px sans-serif`), ctx.measureText(t).width);
			const scene = new Scene(measure, () => '');
			scene.sync([{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 40 }, { id: 'b', kind: 'box', x: 165, y: 0, width: 120, height: 40 }], [{ id: 'e', from: 'a', to: 'b', label: 'Employer' }, { id: 'f', from: 'b', to: 'a' }]);
			const req = layoutRequest(scene, 'force', {}, { selection: [], hidden: () => false, timeAxis: false });
			return { e: req.edges.find((x: any) => x.id === 'e').gap, f: req.edges.find((x: any) => x.id === 'f').gap, w: measure('Employer', 11) };
		});
		expect(gaps.f).toBeUndefined();
		expect(gaps.e).toBe(Math.ceil(gaps.w + 8 + 24));
	});

	test('computeLayout: short labelled links are stretched along themselves, by their movable ends; fixed pairs stay', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move: number) => ({ id, x, y, l: -60, t: -20, r: 60, b: 20, move });
			// circular leaves vertical-only nodes (move 2) alone, so only the stretch moves them: a pair that both move, one against a fixed node
			// (linked from either end), a fixed pair, and a vertical-only pair on one spot (it can only move sideways, which it may not)
			const req = {
				kind: 'circular',
				nodes: [node('a', 0, 0, 2), node('b', 0, 50, 2), node('f1', 500, 0, 0), node('f2', 630, 0, 0), node('m', 1000, 0, 0), node('n', 1000, 45, 2), node('o', 1500, 45, 2), node('p', 1500, 0, 0), node('s1', 2000, 0, 2), node('s2', 2000, 0, 2)],
				edges: [
					{ id: 'ab', a: 0, b: 1, gap: 100 },
					{ id: 'ff', a: 2, b: 3, gap: 100 },
					{ id: 'mn', a: 4, b: 5, gap: 100 },
					{ id: 'op', a: 6, b: 7, gap: 100 },
					{ id: 'ss', a: 8, b: 9, gap: 30 }
				]
			};
			const res = computeLayout(req);
			const gapY = (i: number, j: number) => Math.abs(res.y[j] - res.y[i]) - 40 - 6;
			return { ab: gapY(0, 1), ff: [res.x[2], res.x[3], res.y[2], res.y[3]], mn: gapY(4, 5), m: res.y[4], op: gapY(6, 7), ss: [res.x[8], res.x[9]] };
		});
		expect(r.ab).toBeGreaterThanOrEqual(99);
		expect(r.ff).toEqual([500, 630, 0, 0]);
		expect(r.mn).toBeGreaterThanOrEqual(99);
		expect(r.m).toBe(0);
		expect(r.op).toBeGreaterThanOrEqual(99);
		expect(r.ss).toEqual([2000, 2000]);
	});

	test('hierarchical: children stay in one row, and labelled links get their room plus the line ends’ clearance (review repro)', async ({ h }) => {
		await mountApp(h);
		const r = await h.page.evaluate(() => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const node = (id: string) => ({ id, x: 0, y: 0, l: -60, t: -20, r: 60, b: 20, move: 1 });
			// root r, children a b c (120 × 40); r–b and a–b labelled with a 150-unit room, spacing 24
			const req = {
				kind: 'hierarchical',
				roots: ['r'],
				spacing: 24,
				nodes: [node('r'), node('a'), node('b'), node('c')],
				edges: [
					{ id: 'ra', a: 0, b: 1 },
					{ id: 'rb', a: 0, b: 2, gap: 150 },
					{ id: 'rc', a: 0, b: 3 },
					{ id: 'ab', a: 1, b: 2, gap: 150 }
				]
			};
			const res = computeLayout(req);
			return { y: res.y, x: res.x };
		});
		// one row: the same y for every child
		expect(r.y[2]).toBeCloseTo(r.y[1], 6);
		expect(r.y[3]).toBeCloseTo(r.y[1], 6);
		// between the rows, and between a and b in their row: 150 + 2 × CLEAR (3) of line the outlines keep, at least
		expect(Math.abs(r.y[1] - r.y[0]) - 40).toBeGreaterThanOrEqual(156);
		expect(Math.abs(r.x[2] - r.x[1]) - 120).toBeGreaterThanOrEqual(156);
	});

	test('hierarchical: two labelled links between the same neighbours take the longer label’s room', async ({ h }) => {
		await mountApp(h, {}, {}, 700);
		await h.set('entities', [box('r', 0, 0, 'Root'), box('a', 10, 10, 'A'), box('b', 20, 20, 'B')]);
		await h.set('links', [
			{ id: 'ra', from: 'r', to: 'a' },
			{ id: 'rb', from: 'r', to: 'b' },
			{ id: 'ab1', from: 'a', to: 'b', label: 'Short', lane: 0 },
			{ id: 'ab2', from: 'a', to: 'b', label: 'A considerably longer label', bends: [] }
		]);
		expect(((await call(h, 'layout', 'hierarchical', { animate: false, roots: ['r'], spacing: 10 })) as { result: string }).result).toBe('ok');
		await frame(h);
		expect(await labels(h)).toMatchObject({ ab1: true, ab2: true });
	});
});
