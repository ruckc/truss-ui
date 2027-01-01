import { test, expect, type Harness } from './fixtures';
import { changes, doc, ent, mountApp } from './network-helpers';

/**
 * #447 P2: `layout(kind, options)` on @ruckc/truss-network. It runs in a worker, moves only `ids` (default the selection, else everything),
 * treats everything else and locked items as fixed obstacles, reports one `once` batch (origin and action `layout`) of absolute moves at the
 * start of its animation, keeps the time-axis rule, and ends every kind with a readability post-pass: no link may run behind an entity it
 * does not belong to. Also Ctrl/⌘+A (select all) and a selected link's label gap.
 */

type Metric = { linkOverlaps: number; crossings: number; entityOverlaps: number; pairs: [string, string][] };
type Run = { result: string; ms: number };
const call = (h: Harness, name: string, ...args: unknown[]) => h.page.evaluate(([n, a]) => (window as any).__h.call(n, ...(a as unknown[])), [name, args] as const);
const layout = (h: Harness, kind: string, options: Record<string, unknown> = {}) => call(h, 'layout', kind, options) as Promise<Run>;
const metrics = (h: Harness, clearance = 0) => call(h, 'metrics', clearance) as Promise<Metric>;
const layoutChanges = async (h: Harness) => (await changes(h)).filter((c) => c.origin === 'layout');
const app = (h: Harness) => h.stage.locator('[role="application"]');

const KINDS = ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings'] as const;
const PATH = ['p0', 'p1', 'p2', 'p3', 'p4'];
const PATH_LINKS = ['pa', 'pp0', 'pp1', 'pp2', 'pp3', 'pz'];
/** The find-path fixture's groups: the path, and the background by row. */
const groups = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, id.startsWith('p') ? 'path' : `row${Math.floor(Number(id.slice(1)) / 5)}`]));

test.describe('layout(): every kind and the op batch', () => {
	for (const kind of KINDS)
		test(`${kind}: one once batch of absolute, whole-unit moves for what moved, which the app applies`, async ({ h }) => {
			await mountApp(h, { sample: 'findPath' });
			const before = await doc(h);
			const res = await layout(h, kind, { animate: false, roots: ['g0'], direction: 'right', spacing: 40, groups: groups(before.entities.map((e) => e.id)) });
			expect(res.result).toBe('ok');
			const got = await layoutChanges(h);
			expect(got).toHaveLength(1);
			const [c] = got;
			expect(c).toMatchObject({ phase: 'once', origin: 'layout', action: 'layout' });
			expect(c.gesture).toBeUndefined();
			expect(c.ops.length).toBeGreaterThan(0);
			for (const op of c.ops) {
				expect(Object.keys(op).sort()).toEqual(['id', 'op', 'x', 'y']);
				expect(op.op).toBe('move');
				expect(Number.isInteger(op.x) && Number.isInteger(op.y)).toBe(true);
				const was = before.entities.find((e) => e.id === op.id);
				expect(op.x !== was.x || op.y !== was.y, `${op.id} actually moved`).toBe(true);
			}
			const after = await doc(h);
			for (const op of c.ops) expect(after.entities.find((e) => e.id === op.id)).toMatchObject({ x: op.x, y: op.y });
			expect((await metrics(h)).entityOverlaps, 'no entities overlap').toBe(0);
		});

	test('themeline-order: theme lines only, y only, in the slots they had, with fewer links crossing lines', async ({ h }) => {
		await mountApp(h, { sample: 'themelines' });
		const before = await doc(h);
		expect((await layout(h, 'themeline-order', { animate: false })).result).toBe('ok');
		const [c] = await layoutChanges(h);
		expect(c).toMatchObject({ phase: 'once', origin: 'layout', action: 'layout' });
		for (const op of c.ops) {
			expect(op.id).toMatch(/^t[A-D]$/);
			expect(op).not.toHaveProperty('x');
		}
		const after = await doc(h);
		const ys = (d: typeof before) => d.entities.filter((e) => e.kind === 'themeline').map((e) => e.y).sort((a, b) => a - b);
		expect(ys(after)).toEqual(ys(before));
		// a link between two lines should no longer cross the line between them: each pair it joins ends up adjacent
		const y = (id: string) => after.entities.find((e) => e.id === id).y;
		const between = (a: string, b: string) => after.entities.filter((e) => e.kind === 'themeline' && e.y > Math.min(y(a), y(b)) && e.y < Math.max(y(a), y(b))).length;
		expect(between('tA', 'tC') + between('tB', 'tD')).toBe(0);
		// events never move in themeline-order
		expect(after.entities.find((e) => e.id === 'ev1')).toEqual(before.entities.find((e) => e.id === 'ev1'));
	});

	test('nothing to move: no batch at all; read-only: resolves, computes nothing and reports nothing', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' }, { readonly: false });
		expect((await layout(h, 'force', { ids: ['nope'] })).result).toBe('ok');
		expect((await layout(h, 'themeline-order')).result).toBe('ok');
		expect(await layoutChanges(h)).toHaveLength(0);
		await h.set('readonly', true);
		expect((await layout(h, 'force', { animate: false })).result).toBe('ok');
		expect(await layoutChanges(h)).toHaveLength(0);
	});

	test('the default ids: the selected entities if any (links in the selection ignored), else every visible entity', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' }, { emphasis: { hidden: ['g14'] } });
		await h.set('selection', ['p2', 'pp1']);
		await layout(h, 'force', { animate: false });
		expect((await layoutChanges(h))[0].ops.map((o: any) => o.id)).toEqual(['p2']);
		await h.set('selection', []);
		await layout(h, 'circular', { animate: false });
		const ids = (await layoutChanges(h))[1].ops.map((o: any) => o.id);
		expect(ids.length).toBeGreaterThan(10);
		expect(ids).not.toContain('g14');
	});
});

test.describe('layout(): fixed obstacles', () => {
	test('only ids move; locked items and everything else stay put; moved entities keep clear of the fixed ones', async ({ h }) => {
		const { entities, links } = await h.page.evaluate(() => (window as any).__h.lib.networkFixtures.findPath());
		const locked = entities.map((e: any) => (e.id === 'p2' ? { ...e, locked: true } : e));
		await mountApp(h, {}, { entities: locked, links });
		const before = await doc(h);
		await layout(h, 'force', { ids: PATH, animate: false });
		const moved = (await layoutChanges(h))[0].ops.map((o: any) => o.id);
		expect(moved.every((id: string) => PATH.includes(id))).toBe(true);
		expect(moved).not.toContain('p2');
		const after = await doc(h);
		for (const e of before.entities) if (!moved.includes(e.id)) expect(after.entities.find((x) => x.id === e.id)).toEqual(e);
		// the locked p2 still sits on g7, where the fixture dropped it: the only overlap left
		expect((await metrics(h)).entityOverlaps).toBeLessThanOrEqual(1);
	});

	test('on a time axis a timed item moves vertically only (its moves carry no x), in every kind', async ({ h }) => {
		const entities = [
			{ id: 'e1', kind: 'event', x: 0, y: 0, width: 120, height: 48, start: Date.UTC(2026, 0, 1), label: 'One' },
			{ id: 'e2', kind: 'event', x: 10, y: 10, width: 120, height: 48, start: Date.UTC(2026, 0, 2), label: 'Two' },
			{ id: 'b1', kind: 'box', x: 20, y: 20, width: 120, height: 48, label: 'Box' },
			{ id: 'tl', kind: 'themeline', x: 0, y: 300, label: 'Line' }
		];
		const links = [{ id: 'l1', from: 'e1', to: 'b1' }, { id: 'l2', from: 'e2', to: 'b1' }, { id: 'l3', from: { id: 'tl', x: 60 }, to: 'e1' }];
		await mountApp(h, {}, { entities, links, timeAxis: { mode: 'ordered' } });
		for (const kind of KINDS) await layout(h, kind, { animate: false });
		const all = (await layoutChanges(h)).flatMap((c) => c.ops);
		expect(all.length).toBeGreaterThan(0);
		for (const op of all) {
			if (op.id.startsWith('e')) expect(op, `${op.id} keeps its time`).not.toHaveProperty('x');
			// theme lines move in themeline-order only
			expect(op.id).not.toBe('tl');
		}
		expect(all.some((op) => op.id === 'b1' && 'x' in op)).toBe(true);
		const after = await doc(h);
		expect(after.entities.find((e) => e.id === 'e1').x).toBe(0);
		expect(after.entities.find((e) => e.id === 'e2').x).toBe(10);
	});
});

test.describe('layout(): readability', () => {
	test('the metric: A, B, C in a row with a link A–C counts a link behind B; moving B off the line clears it', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { readability } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, line = false) => ({ id, x, y, l: -20, t: -20, r: 20, b: 20, move: 1, line });
			const row = [node('A', 0, 0), node('B', 100, 0), node('C', 200, 0)];
			const edges = [{ id: 'ac', a: 0, b: 2 }];
			const crossed = [node('A', 0, 0), node('B', 100, 100), node('C', 200, 0), node('D', 100, -100)];
			return {
				row: readability(row, edges),
				off: readability([row[0], { ...row[1], y: 60 }, row[2]], edges),
				near: readability([row[0], { ...row[1], y: 30 }, row[2]], edges, 12),
				cross: readability(crossed, [{ a: 0, b: 2 }, { a: 1, b: 3 }]),
				overlap: readability([node('A', 0, 0), node('B', 10, 10)], []),
				shared: readability(crossed, [{ a: 0, b: 1 }, { a: 0, b: 3 }]),
				line: readability([node('T', 0, 50, true), node('A', 0, 0), node('B', 0, 100)], [{ a: 1, b: 2 }, { a: 0, b: 1, ax: 0 }])
			};
		});
		expect(r.row).toMatchObject({ linkOverlaps: 1, crossings: 0, entityOverlaps: 0, pairs: [['ac', 'B']] });
		expect(r.off.linkOverlaps).toBe(0);
		// within the clearance counts too
		expect(r.near.linkOverlaps).toBe(1);
		expect(r.cross.crossings).toBe(1);
		expect(r.overlap.entityOverlaps).toBe(1);
		expect(r.shared.crossings).toBe(0);
		// a theme line is never an obstacle
		expect(r.line.linkOverlaps).toBe(0);
	});

	for (const kind of ['force', 'hierarchical', 'circular', 'grouped', 'minimize-crossings'] as const)
		test(`find path (${kind}): the path is laid out around the fixed chart; no path link behind another entity, no other link behind a path entity`, async ({ h }) => {
			await mountApp(h, { sample: 'findPath' });
			const involved = (m: Metric) => m.pairs.filter(([link, ent]) => PATH_LINKS.includes(link) || PATH.includes(ent));
			const before = await metrics(h, 4);
			expect(involved(before).length, 'the fixture starts unreadable').toBeGreaterThan(5);
			const res = await layout(h, kind, { ids: PATH, animate: false, roots: ['p0'], groups: groups(PATH) });
			expect(res.result).toBe('ok');
			const after = await metrics(h, 4);
			console.log(`find path ${kind}: path-involved link overlaps ${involved(before).length} -> ${involved(after).length}, all ${before.linkOverlaps} -> ${after.linkOverlaps}, crossings ${before.crossings} -> ${after.crossings}, ${res.ms.toFixed(0)} ms`);
			expect(involved(after), 'no link runs behind an entity it does not belong to').toEqual([]);
			expect(after.entityOverlaps).toBe(0);
			// small selections are quick (the first run includes starting the worker)
			const again = await layout(h, kind, { ids: PATH, animate: false, roots: ['p0'], groups: groups(PATH) });
			// a generous bound here (shared runners, coverage); network-perf.spec.ts holds the strict one
			expect(again.ms, 'a five-entity layout').toBeLessThan(2000);
		});

	test('the post-pass: a link running behind an entity is cleared (computeLayout, with and without the pass)', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout, readability } = (window as any).__h.lib.networkLayout;
			// a fixed row A – C with a link, and a movable B right on it
			const node = (id: string, x: number, y: number, move: number) => ({ id, x, y, l: -20, t: -20, r: 20, b: 20, move });
			const nodes = [node('A', 0, 0, 0), node('B', 150, 0, 1), node('C', 300, 0, 0)];
			const edges = [{ id: 'ac', a: 0, b: 2 }];
			const before = readability(nodes, edges, 4);
			const res = computeLayout({ kind: 'circular', nodes, edges });
			return { before: before.linkOverlaps, after: readability(nodes.map((n: any, i: number) => ({ ...n, x: res.x[i], y: res.y[i] })), edges, 4).linkOverlaps, fixed: [res.x[0], res.y[0], res.x[2], res.y[2]] };
		});
		expect(r.before).toBe(1);
		expect(r.after).toBe(0);
		expect(r.fixed).toEqual([0, 0, 300, 0]);
	});
});

test.describe('layout(): determinism, cancelling, animation', () => {
	test('the same input gives the same result, every kind', async ({ h }) => {
		await mountApp(h, { sample: 'findPath', apply: 'none' });
		for (const kind of [...KINDS, 'themeline-order']) {
			await layout(h, kind, { animate: false, roots: ['g0'] });
			await layout(h, kind, { animate: false, roots: ['g0'] });
		}
		const got = await layoutChanges(h);
		expect(got.length).toBe(KINDS.length * 2);
		for (let i = 0; i < got.length; i += 2) expect(got[i + 1].ops).toEqual(got[i].ops);
	});

	test('cancelled at once, mid-run, or by a newer layout: rejects with an AbortError and reports nothing; the next run works', async ({ h }) => {
		const { entities, links } = await h.page.evaluate(() => (window as any).__h.lib.networkFixtures.large(2500, 5000));
		await mountApp(h, {}, { entities, links });
		expect((await layout(h, 'force', { abortAfter: 0 })).result).toBe('AbortError');
		const mid = await layout(h, 'force', { abortAfter: 40, animate: false });
		expect(mid.result).toBe('AbortError');
		expect(mid.ms, 'a cancel ends the run promptly').toBeLessThan(5000);
		// a newer layout cancels the running one
		await call(h, 'startLayout', 'force', { animate: false });
		const next = await layout(h, 'circular', { ids: ['n0', 'n1', 'n2'], animate: false });
		expect(next.result).toBe('ok');
		expect(await h.page.evaluate(() => (window as any).__h.call('pendingResult'))).toBe('AbortError');
		const got = await layoutChanges(h);
		expect(got).toHaveLength(1);
		expect(got[0].ops.every((o: any) => ['n0', 'n1', 'n2'].includes(o.id))).toBe(true);
	});

	test('animated: the change is reported once, with the final positions, before the animation ends; the chart shows the way there', async ({ h }) => {
		await mountApp(h, { sample: 'findPath', apply: 'none' });
		const r = await h.page.evaluate(async (path) => {
			const w = window as any;
			const raf = () => new Promise((res) => requestAnimationFrame(() => res(null)));
			const reported = () => w.__h.state().events.filter((e: any) => e.name === 'change' && e.args[0].origin === 'layout').length;
			w.__h.call('startLayout', 'force', { ids: path });
			while (!reported()) await raf();
			const settled = await Promise.race([w.__h.call('pendingResult').then(() => true), new Promise((res) => setTimeout(() => res(false), 0))]);
			const canvas = document.querySelector('#stage canvas') as HTMLCanvasElement;
			const a = canvas.toDataURL();
			await raf();
			await raf();
			const b = canvas.toDataURL();
			return { settled, moving: a !== b, result: await w.__h.call('pendingResult'), reported: reported() };
		}, PATH);
		// reported, still animating: the promise has not resolved, and what is drawn moves from frame to frame
		expect(r).toEqual({ settled: false, moving: true, result: 'ok', reported: 1 });
	});

	test('with reduced motion, or animate: false, the result shows at once; a key press ends an animation', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		await h.page.emulateMedia({ reducedMotion: 'reduce' });
		try {
			const r = await layout(h, 'force', { ids: PATH });
			expect(r.result).toBe('ok');
		} finally {
			await h.page.emulateMedia({ reducedMotion: null });
		}
		await call(h, 'startLayout', 'circular', { ids: PATH });
		await expect.poll(async () => (await layoutChanges(h)).length).toBe(2);
		await app(h).focus();
		await h.page.keyboard.press('Shift');
		expect(await h.page.evaluate(() => (window as any).__h.call('pendingResult'))).toBe('ok');
		// an abort after the result was reported changes nothing reported; it only ends the animation
		const r = await layout(h, 'grouped', { ids: PATH, abortAfter: 30 });
		expect(['ok', 'AbortError']).toContain(r.result);
	});
});

test.describe('layout(): the worker', () => {
	test('runs in a module worker served by the dev server (a same-origin script, no blob:)', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		// count the workers started (the chart starts its own on first use)
		await h.page.evaluate(() => {
			const w = window as any;
			const Real = w.Worker;
			w.__workers = [];
			w.Worker = class extends Real {
				constructor(url: string | URL, opts?: WorkerOptions) {
					super(url, opts);
					w.__workers.push({ url: String(url), type: opts?.type });
				}
			};
			w.__realWorker = Real;
		});
		try {
			expect((await layout(h, 'force', { animate: false })).result).toBe('ok');
			const started = await h.page.evaluate(() => (window as any).__workers.map((x: any) => ({ ...x, url: new URL(x.url, location.href) })).map((x: any) => ({ same: x.url.origin === location.origin, path: x.url.pathname, type: x.type })));
			expect(started).toEqual([{ same: true, path: '/packages/network/src/lib/layout-worker.js', type: 'module' }]);
		} finally {
			await h.page.evaluate(() => ((window as any).Worker = (window as any).__realWorker));
		}
	});

	test('the runner: a worker that cannot start, or fails to load, runs inline once warned; errors reject; aborts win', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const { LayoutRunner } = (window as any).__h.lib.networkLayoutClient;
			const warn = console.warn;
			const warned: string[] = [];
			console.warn = (...a: unknown[]) => warned.push(String(a[0]));
			try {
				const node = (id: string, x: number) => ({ id, x, y: 0, l: -10, t: -10, r: 10, b: 10, move: 1 });
				const req = { kind: 'circular', nodes: [node('a', 0), node('b', 0), node('c', 0)], edges: [{ a: 0, b: 1 }] };
				const failing = new LayoutRunner(() => Promise.reject(new Error('no workers here')));
				const inline = await failing.run(req);
				// a fake worker that fails to load
				class Broken extends EventTarget {
					postMessage() { setTimeout(() => this.dispatchEvent(new Event('error', { cancelable: true })), 0); }
					terminate() {}
				}
				const broken = new LayoutRunner(async () => new Broken());
				const viaError = await broken.run(req);
				const bad = await new LayoutRunner(async () => { throw new Error('x'); }).run({ ...req, nodes: null }).then(() => 'resolved', (e: Error) => e.message.length > 0);
				// a fake worker that answers another id first, then an error
				class Chatty extends EventTarget {
					postMessage(m: { id: number }) {
						setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { id: m.id + 100 } })), 0);
						setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: { id: m.id, error: 'boom' } })), 5);
					}
					terminate() {}
				}
				const chatty = await new LayoutRunner(async () => new Chatty()).run(req).then(() => 'resolved', (e: Error) => e.message);
				const pre = new AbortController();
				pre.abort();
				const early = await new LayoutRunner().run(req, pre.signal).then(() => 'resolved', (e: Error) => e.name);
				// aborted while the worker starts
				const ctl = new AbortController();
				const slow = new LayoutRunner(() => new Promise((res) => setTimeout(() => res(new Broken()), 20)));
				const p = slow.run(req, ctl.signal).then(() => 'resolved', (e: Error) => e.name);
				ctl.abort();
				const starting = await p;
				// aborted before the inline run
				const ctl2 = new AbortController();
				const q = failing.run(req, ctl2.signal).then(() => 'resolved', (e: Error) => e.name);
				ctl2.abort();
				return { inline: inline.x.length, viaError: viaError.x.length, bad, chatty, early, starting, inlineAbort: await q, warned, local: [failing.local, broken.local] };
			} finally {
				console.warn = warn;
			}
		});
		expect(r).toMatchObject({ inline: 3, viaError: 3, bad: true, chatty: 'boom', early: 'AbortError', starting: 'AbortError', inlineAbort: 'AbortError', local: [true, true] });
		expect(r.warned.every((w) => w.includes('layout worker could not start'))).toBe(true);
		expect(r.warned).toHaveLength(3);
	});

	test('computeLayout: every direction, given roots, one node, no movable nodes, fixed obstacles for the structured kinds, and handle()', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout, handle, readability, segRect, segSeg } = (window as any).__h.lib.networkLayout;
			const node = (id: string, x: number, y: number, move = 1, extra = {}) => ({ id, x, y, l: -20, t: -15, r: 20, b: 25, move, ...extra });
			const tree = [node('r', 0, 0), node('a', 0, 0), node('b', 0, 0), node('c', 0, 0), node('d', 0, 0)];
			const tedges = [{ a: 0, b: 1 }, { a: 0, b: 2 }, { a: 1, b: 3 }, { a: 2, b: 4 }, { a: 3, b: 4 }];
			const out: Record<string, unknown> = {};
			for (const direction of ['down', 'up', 'right', 'left']) {
				const res = computeLayout({ kind: 'hierarchical', nodes: tree, edges: tedges, roots: ['r'], direction, spacing: 30 });
				out[direction] = [Math.sign(res.x[3] - res.x[0]), Math.sign(res.y[3] - res.y[0])];
			}
			// no roots given: a cycle (nothing without incoming links) still gets layers
			const cyc = computeLayout({ kind: 'hierarchical', nodes: tree.slice(0, 3), edges: [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 2, b: 0 }] });
			out.cycle = new Set(cyc.y.map((v: number) => Math.round(v))).size > 1;
			out.single = ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings'].map((kind) => computeLayout({ kind, nodes: [node('x', 5, 5)], edges: [] }).x[0]);
			out.none = ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings', 'themeline-order'].map((kind) => computeLayout({ kind, nodes: [node('x', 5, 5, 0)], edges: [] }).x[0]);
			out.empty = computeLayout({ kind: 'force', nodes: [], edges: [] }).x.length;
			// structured kinds next to fixed entities: the block is placed where it overlaps least
			const wall = Array.from({ length: 9 }, (_, i) => node(`w${i}`, (i % 3) * 60, Math.floor(i / 3) * 60, 0));
			const block = [node('m1', 60, 60), node('m2', 60, 60), node('m3', 60, 60), node('m4', 60, 60)];
			const bedges = [{ a: 9, b: 10 }, { a: 10, b: 11 }, { a: 11, b: 12 }, { a: 0, b: 1 }, { a: 1, b: 2 }];
			out.placed = ['circular', 'hierarchical', 'grouped'].map((kind) => {
				const nodes = [...wall, ...block.map((b, i) => ({ ...b, group: i < 2 ? 'g1' : 'g2' }))];
				const res = computeLayout({ kind, nodes, edges: bedges, clearance: 4 });
				return readability(nodes.map((n: any, i: number) => ({ ...n, x: res.x[i], y: res.y[i] })), bedges).entityOverlaps;
			});
			// grouped: a big group spills over to a second ring, groups sit next to the one they share links with
			const many = Array.from({ length: 30 }, (_, i) => node(`n${i}`, 0, 0, 1, { group: i < 24 ? 'big' : 'small' }));
			const medges = many.slice(1).map((_, i) => ({ a: 0, b: i + 1 }));
			const g = computeLayout({ kind: 'grouped', nodes: many, edges: medges });
			out.rings = new Set(g.x.slice(1, 24).map((x: number, i: number) => Math.round(Math.hypot(x - g.x[0], g.y[i + 1] - g.y[0]) / 10))).size > 1;
			// a vertical-only node in force and tidy, theme lines ignored outside themeline-order, self-loops and bad edges dropped
			const mixed = [node('v', 0, 0, 2), node('f', 0, 0), node('t', 0, 0, 1, { line: true, l: 0, t: 0, r: 0, b: 0 })];
			const mres = computeLayout({ kind: 'force', nodes: mixed, edges: [{ a: 0, b: 1 }, { a: 1, b: 1 }, { a: 0, b: 9 }, { a: 2, b: 0 }, { a: 2, b: 2 }] });
			out.vertical = [mres.x[0], mres.y[2]];
			// two theme lines on one height are spread; a link between two lines ends where it says
			const lines = [node('L1', 0, 0, 2, { line: true }), node('L2', 0, 0, 2, { line: true }), node('L3', 0, 50, 2, { line: true }), node('E', 100, 200, 0)];
			const lres = computeLayout({ kind: 'themeline-order', nodes: lines, edges: [{ a: 0, b: 1, ax: 10, bx: 20 }, { a: 1, b: 3 }, { a: 2, b: 0, bx: 5 }, { a: 0, b: 2 }] });
			out.lines = new Set(lres.y.slice(0, 3)).size;
			out.handled = [handle({ id: 7, req: { kind: 'force', nodes: [], edges: [] } }).id, handle({ id: 8, req: null }).error !== undefined, handle({ id: 9, req: { kind: 'force', edges: [], get nodes() { throw 'plain'; } } }).error];
			out.geometry = [segRect(0, 0, 10, 0, 2, -1, 4, 1), segRect(0, 5, 10, 5, 2, -1, 4, 1), segRect(0, 0, 0, 10, -1, 2, 1, 4), segRect(5, 0, 5, 10, -1, 2, 1, 4), segRect(0, 0, 10, 10, 20, 20, 30, 30), segRect(10, 10, 0, 0, 2, 2, 3, 3), segRect(0, 0, 10, 1, 4, 3, 6, 5), segSeg(0, 0, 10, 10, 0, 10, 10, 0), segSeg(0, 0, 10, 0, 0, 0, 0, 10), segSeg(0, 0, 10, 0, 20, 0, 30, 0)];
			return out;
		});
		expect((r.down as number[])[1]).toBe(1);
		expect((r.up as number[])[1]).toBe(-1);
		expect((r.right as number[])[0]).toBe(1);
		expect((r.left as number[])[0]).toBe(-1);
		expect(r.cycle).toBe(true);
		expect((r.single as number[]).every((x) => Number.isFinite(x))).toBe(true);
		expect(r.none).toEqual([5, 5, 5, 5, 5, 5]);
		expect(r.empty).toBe(0);
		expect(r.placed).toEqual([0, 0, 0]);
		expect(r.rings).toBe(true);
		expect(r.vertical).toEqual([0, 0]);
		expect(r.lines).toBe(3);
		expect(r.handled).toEqual([7, true, 'plain']);
		expect(r.geometry).toEqual([true, false, true, false, false, true, false, true, false, false]);
	});

	test('computeLayout in the page: the grid force, a focused region, crossing searches, theme line swaps, a huge entity and stacked nodes', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout, focus, readability } = (window as any).__h.lib.networkLayout;
			let seed = 7;
			const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
			const node = (id: string, x: number, y: number, move = 1, extra = {}) => ({ id, x, y, l: -20, t: -15, r: 20, b: 15, move, ...extra });
			const at = (nodes: any[], res: any) => nodes.map((n, i) => ({ ...n, x: res.x[i], y: res.y[i] }));
			const out: Record<string, unknown> = {};
			// more than 200 movable nodes: the cut-off grid force; all on one spot at first
			const many = Array.from({ length: 240 }, (_, i) => node(`m${i}`, 0, 0));
			const medges = many.slice(1).map((_, i) => ({ a: Math.floor(rand() * (i + 1)), b: i + 1 }));
			const f = computeLayout({ kind: 'force', nodes: many, edges: medges });
			out.grid = readability(at(many, f), medges).entityOverlaps;
			// a few movable nodes in a large chart: only the region around them is laid out, the rest is left as it was
			const big = Array.from({ length: 500 }, (_, i) => node(`b${i}`, (i % 25) * 400, Math.floor(i / 25) * 400, 0));
			[0, 1, 2].forEach((i) => (big[i] = { ...big[i], move: 1, x: 10, y: 10 }));
			big.push(node('line', 0, 3000, 0, { line: true, l: 0, t: 0, r: 0, b: 0 }));
			const bedges = [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 3, b: 499 }, { a: 30, b: 470 }, { a: 0, b: 40 }];
			out.focused = focus({ kind: 'force', nodes: big, edges: bedges })?.index.length;
			const fr = computeLayout({ kind: 'force', nodes: big, edges: bedges });
			out.untouched = fr.x[499] === big[499].x && fr.y[499] === big[499].y;
			out.spread = readability(at(big, fr), bedges).entityOverlaps;
			// a spread selection needs most of the chart: no region
			const spread = big.map((n, i) => (i % 9 === 0 ? { ...n, move: 1 } : n));
			out.whole = focus({ kind: 'force', nodes: spread.slice(0, 450).map((n, i) => (i % 60 === 0 ? { ...n, move: 1 } : { ...n, move: 0 })), edges: [] }) === null;
			// crossing searches: minimize-crossings and the circle's swaps on tangled graphs
			const tangled = Array.from({ length: 24 }, (_, i) => node(`t${i}`, rand() * 300, rand() * 300));
			const tedges = Array.from({ length: 40 }, () => ({ a: Math.floor(rand() * 24), b: Math.floor(rand() * 24) })).filter((e) => e.a !== e.b);
			const before = readability(tangled, tedges).crossings;
			out.mc = [before, readability(at(tangled, computeLayout({ kind: 'minimize-crossings', nodes: tangled, edges: tedges })), tedges).crossings];
			out.circle = readability(at(tangled, computeLayout({ kind: 'circular', nodes: tangled, edges: tedges })), tedges).entityOverlaps;
			// theme lines in the worst order, linked to events: the order changes, the heights stay
			const lines = Array.from({ length: 6 }, (_, i) => node(`L${i}`, 0, i * 60, 2, { line: true, l: 0, t: 0, r: 0, b: 0 }));
			const evs = Array.from({ length: 6 }, (_, i) => node(`E${i}`, 100 + i * 50, (5 - i) * 60, 0));
			const ledges = lines.flatMap((_, i) => [{ a: i, b: 6 + i }, { a: i, b: 6 + ((i + 3) % 6), ax: 20 }]);
			const lr = computeLayout({ kind: 'themeline-order', nodes: [...lines, ...evs], edges: ledges });
			out.heights = [...lr.y.slice(0, 6)].sort((a: number, b: number) => a - b);
			out.reordered = lr.y[0] !== 0;
			// a huge fixed entity (indexed as large) and vertical-only nodes stacked on one spot
			const stacked = [node('huge', 0, 0, 0, { l: -3000, t: -3000, r: 3000, b: 3000 }), ...Array.from({ length: 4 }, (_, i) => node(`v${i}`, 5000, 0, 2)), node('x', 5000, 0)];
			const sr = computeLayout({ kind: 'force', nodes: stacked, edges: [{ a: 1, b: 5 }] });
			out.vertical = sr.x.slice(1, 5).every((x: number) => x === 5000);
			out.stacked = readability(at(stacked.slice(1), { x: sr.x.slice(1), y: sr.y.slice(1) }), []).entityOverlaps;
			// found by search: the circle's neighbour swaps find fewer crossings; the current line order beats the barycentre one; vertical-only rings
			const make = (list: [string, number, number, number][], extra = (_id: string) => ({})) => list.map(([id, x, y, move]) => node(id, x, y, move, extra(id)));
			const circ = make([['c0', 55, 240, 1], ['c1', 38, 238, 1], ['c2', 291, 127, 1], ['c3', 33, 34, 1], ['c4', 124, 135, 1], ['c5', 202, 144, 1]]);
			const cedges = [[1, 2], [4, 0], [0, 2], [3, 4], [2, 3], [5, 4], [5, 2], [2, 3], [5, 4]].map(([a, b]) => ({ a, b }));
			out.circ = readability(at(circ, computeLayout({ kind: 'circular', nodes: circ, edges: cedges })), cedges).entityOverlaps;
			const keep = make(
				[['L0', 0, 0, 2], ['L1', 0, 60, 2], ['L2', 0, 120, 2], ['L3', 0, 180, 2], ['L4', 0, 240, 2], ['E0', 50, 198, 0], ['E1', 90, 21, 0], ['E2', 130, 224, 0], ['E3', 170, 134, 0], ['E4', 210, 180, 0], ['E5', 250, 27, 0]],
				(id) => (id[0] === 'L' ? { line: true, l: 0, t: 0, r: 0, b: 0 } : {})
			);
			const kedges = [[1, 5], [2, 7], [0, 9], [1, 6], [1, 9], [4, 7], [2, 8]].map(([a, b]) => ({ a, b }));
			out.keep = computeLayout({ kind: 'themeline-order', nodes: keep, edges: kedges }).y.slice(0, 5).sort((a: number, b: number) => a - b);
			const yo = make([['f', 0, 0, 0], ['v0', 0, 13, 2], ['v1', 9, 1, 2], ['v2', 26, 12, 2], ['g', 100, 0, 0]]);
			const yr = computeLayout({ kind: 'force', nodes: yo, edges: [{ a: 0, b: 4 }, { a: 1, b: 2 }] });
			out.yonly = [yr.x.slice(1, 4), readability(at(yo, yr), []).entityOverlaps];
			// more than 1,000 movable entities: fewer sweeps and passes
			const lots = Array.from({ length: 1001 }, (_, i) => node(`n${i}`, (i % 40) * 30, Math.floor(i / 40) * 30));
			const ledges2 = lots.slice(1).map((_, i) => ({ a: Math.floor(i / 2), b: i + 1 }));
			out.lots = computeLayout({ kind: 'minimize-crossings', nodes: lots, edges: ledges2 }).x.every((x: number) => Number.isFinite(x));
			return out;
		});
		expect(r.grid).toBe(0);
		expect(r.focused as number).toBeGreaterThan(3);
		expect(r.focused as number).toBeLessThan(350);
		expect(r.untouched).toBe(true);
		expect(r.spread).toBe(0);
		expect(r.whole).toBe(true);
		expect((r.mc as number[])[1]).toBeLessThan((r.mc as number[])[0]);
		expect(r.circle).toBe(0);
		expect(r.heights).toEqual([0, 60, 120, 180, 240, 300]);
		expect(r.reordered).toBe(true);
		expect(r.vertical).toBe(true);
		expect(r.stacked).toBe(0);
		expect(r.circ).toBe(0);
		expect(r.keep).toEqual([0, 60, 120, 180, 240]);
		expect((r.yonly as [number[], number])[0]).toEqual([0, 9, 26]);
		expect((r.yonly as [number[], number])[1]).toBe(0);
		expect(r.lots).toBe(true);
	});
});

test.describe('select all (Ctrl/⌘+A)', () => {
	test('selects every visible entity and link, reports it through onselect, announces it, and keeps the page text unselected', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' }, { emphasis: { hidden: ['g14', 'gh0'] } });
		await app(h).focus();
		const prevented = await app(h).evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true, cancelable: true })));
		expect(prevented).toBe(true);
		const sel: string[] = await h.val('selection');
		const all = await doc(h);
		expect(sel).not.toContain('g14');
		expect(sel).not.toContain('gh0');
		// a link to a hidden entity is not selected either
		expect(sel).not.toContain('gv9');
		expect(sel).toContain('p0');
		expect(sel).toContain('pz');
		expect(sel.length).toBe(all.entities.length - 1 + all.links.length - 3);
		const ev = await h.events('select');
		expect(ev.at(-1)!.args[0]).toEqual(sel);
		await expect(h.stage.locator('[aria-live="polite"]')).toHaveText(`${sel.length} selected`);
		// ⌘ too; with Alt, or a plain A, nothing happens
		await h.set('selection', []);
		await app(h).evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: 'A', metaKey: true, shiftKey: true, bubbles: true, cancelable: true })));
		expect((await h.val('selection')).length).toBe(sel.length);
		await h.set('selection', []);
		const plain = await app(h).evaluate((el) => [!el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true })), !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, altKey: true, bubbles: true, cancelable: true }))]);
		expect(plain).toEqual([false, false]);
		expect(await h.val('selection')).toEqual([]);
		// with a real key press the document's text stays unselected
		await app(h).focus();
		await h.page.keyboard.press('ControlOrMeta+a');
		expect(await h.page.evaluate(() => String(getSelection()))).toBe('');
		expect((await h.val('selection')).length).toBe(sel.length);
	});
});

test.describe('a selected link keeps its label gap', () => {
	test('no line pixels inside the label box, selected or not', async ({ h }) => {
		const entities = [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 80, height: 40, label: 'A' },
			{ id: 'b', kind: 'box', x: 400, y: 0, width: 80, height: 40, label: 'B' }
		];
		const links = [{ id: 'ab', from: 'a', to: 'b', label: 'labelled link', width: 3 }];
		await mountApp(h, {}, { entities, links, viewport: { x: -40, y: -100, zoom: 1 } });
		/** The pixels inside the label's box (less the middle, where a single selected link shows its bend handle). */
		const labelPixels = () =>
			h.page.evaluate(() => {
				const canvas = document.querySelector('#stage canvas') as HTMLCanvasElement;
				const dpr = canvas.width / canvas.getBoundingClientRect().width;
				const mid = (window as any).__h.call('toClient', { x: 240, y: 20 });
				const r = canvas.getBoundingClientRect();
				const [w, hh] = [Math.round(60 * dpr), Math.round(12 * dpr)];
				const d = canvas.getContext('2d')!.getImageData(Math.round((mid.x - r.left) * dpr - w / 2), Math.round((mid.y - r.top) * dpr - hh / 2), w, hh).data;
				const out: number[] = [];
				for (let i = 0; i < d.length; i += 4) {
					const [x, y] = [(i / 4) % w, Math.floor(i / 4 / w)];
					out.push(Math.hypot(x - w / 2, y - hh / 2) < 8 * dpr ? -1 : d[i] + d[i + 1] * 256 + d[i + 2] * 65536);
				}
				return out;
			});
		const differing = (a: number[], b: number[]) => a.filter((v, i) => v !== b[i]).length;
		await h.settle(100);
		const plain = await labelPixels();
		// the band through the middle of the box is not all background: the label's text is there
		expect(new Set(plain).size).toBeGreaterThan(3);
		await h.set('selection', ['ab']);
		await h.settle(100);
		const selected = await labelPixels();
		await h.set('selection', ['ab', 'a']);
		await h.settle(100);
		const multi = await labelPixels();
		// and the line outside the box is drawn (selected: thicker, in the selection colour), so the check would see a line if it crossed
		expect(differing(plain, selected), 'selected: nothing drawn in the label box').toBe(0);
		expect(differing(plain, multi), 'selected with another item: nothing drawn in the label box').toBe(0);
	});
});

/* ───────────── review of #447 P2: concurrent edits, the runner, themeline-order, odd input ───────────── */

type Pt = { x: number; y: number };
/** Holds the layout worker's answers until `release` (installed before the chart starts its worker). */
const holdWorker = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		const Real = w.__realWorker ?? w.Worker;
		w.__realWorker = Real;
		w.__held = [];
		w.__hold = true;
		w.Worker = class extends Real {
			wrapped = new Map<unknown, unknown>();
			addEventListener(type: string, fn: (e: Event) => void, o?: unknown) {
				if (type !== 'message') return super.addEventListener(type, fn, o);
				const g = (e: Event) => (w.__hold ? w.__held.push(() => fn(e)) : fn(e));
				this.wrapped.set(fn, g);
				super.addEventListener(type, g, o);
			}
			removeEventListener(type: string, fn: unknown, o?: unknown) {
				super.removeEventListener(type, this.wrapped.get(fn) ?? fn, o);
			}
		};
	});
const held = (h: Harness) => h.page.evaluate(() => ((window as any).__held ?? []).length as number);
const release = (h: Harness) =>
	h.page.evaluate(() => {
		const w = window as any;
		w.__hold = false;
		for (const f of w.__held.splice(0)) f();
	});
const unhold = (h: Harness) => h.page.evaluate(() => ((window as any).Worker = (window as any).__realWorker ?? (window as any).Worker));
/** A pointer drag on the canvas, in chart coordinates; `release: false` leaves it running. */
const drag = async (h: Harness, from: Pt, by: Pt, release = true) => {
	const a = await h.page.evaluate((p) => (window as any).__h.call('toClient', p), from);
	const b = await h.page.evaluate((p) => (window as any).__h.call('toClient', p), { x: from.x + by.x, y: from.y + by.y });
	await h.page.evaluate(
		([a, b, rel]) => {
			const c = document.querySelector('#stage canvas')!;
			const fire = (type: string, p: Pt) => c.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, isPrimary: true, pointerType: 'mouse', button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: p.x, clientY: p.y }));
			fire('pointerdown', a);
			for (let i = 1; i <= 4; i++) fire('pointermove', { x: a.x + ((b.x - a.x) * i) / 4, y: a.y + ((b.y - a.y) * i) / 4 });
			if (rel) fire('pointerup', b);
		},
		[a, b, release] as const
	);
};
const endDrag = (h: Harness) => h.page.evaluate(() => document.querySelector('#stage canvas')!.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 9, isPrimary: true, pointerType: 'mouse', button: 0, buttons: 0 })));

test.describe('layout(): edits while it runs', () => {
	test('during the compute: a peer lock, a peer move, a removal, a finished drag and a running drag all win over the result', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		await holdWorker(h);
		try {
			const ids = [...PATH, 'g6', 'g7', 'g8'];
			await call(h, 'startLayout', 'force', { ids, animate: false });
			await expect.poll(() => held(h)).toBe(1);
			await h.set('remote', [
				{ op: 'set', id: 'p1', type: 'entity', patch: { locked: true } },
				{ op: 'move', id: 'p2', x: 500, y: -250 },
				{ op: 'remove', id: 'p0', type: 'entity' }
			]);
			const p3 = await ent(h, 'p3');
			await drag(h, { x: p3.x + 10, y: p3.y + 10 }, { x: 30, y: 30 });
			const p3after = await ent(h, 'p3');
			expect(p3after.x).not.toBe(p3.x);
			const p4 = await ent(h, 'p4');
			await drag(h, { x: p4.x + 10, y: p4.y + 10 }, { x: 0, y: 60 }, false);
			await release(h);
			expect(await h.page.evaluate(() => (window as any).__h.call('pendingResult'))).toBe('ok');
			const got = await layoutChanges(h);
			for (const c of got) for (const op of c.ops) expect(PATH, `${op.id} was changed while the layout ran`).not.toContain(op.id);
			await endDrag(h);
			expect(await ent(h, 'p1')).toMatchObject({ locked: true });
			expect(await ent(h, 'p2')).toMatchObject({ x: 500, y: -250 });
			expect(await ent(h, 'p3')).toMatchObject({ x: p3after.x, y: p3after.y });
			const p4after = await ent(h, 'p4');
			expect(p4after.y).toBeGreaterThan(p4.y + 30);
		} finally {
			await unhold(h);
		}
	});

	test('a move is the absolute target from where the entity was when the layout started; nothing for what did not move (fractional theme lines)', async ({ h }) => {
		const entities = [
			{ id: 'a', kind: 'box', x: 0.25, y: 0.5, width: 120, height: 48, label: 'A' },
			{ id: 'b', kind: 'box', x: 10.5, y: 10.25, width: 120, height: 48, label: 'B' },
			{ id: 't1', kind: 'themeline', x: 0, y: 300.5, label: 'One' },
			{ id: 't2', kind: 'themeline', x: 0, y: 400.25, label: 'Two' }
		];
		await mountApp(h, {}, { entities, links: [{ id: 'ab', from: 'a', to: 'b' }] });
		for (const kind of ['force', 'circular', 'hierarchical']) await layout(h, kind, { animate: false });
		const ops = (await layoutChanges(h)).flatMap((c) => c.ops);
		expect(ops.length).toBeGreaterThan(0);
		for (const op of ops) {
			expect(['a', 'b'], 'theme lines do not move outside themeline-order').toContain(op.id);
			expect(Number.isInteger(op.x) && Number.isInteger(op.y)).toBe(true);
		}
	});

	test('during the animation: a peer move stops that entity animating and shows the peer value at once, also after the animation', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		// the peer moves p1 right after the result is reported; a press at the peer position then finds p1 (it is drawn there)
		const r = await h.page.evaluate(async (path) => {
			const w = window as any;
			const raf = () => new Promise((res) => requestAnimationFrame(() => res(null)));
			const reported = () => w.__h.state().events.filter((e: any) => e.name === 'change' && e.args[0].origin === 'layout').length;
			w.__h.call('startLayout', 'force', { ids: path });
			while (!reported()) await raf();
			w.__h.set('remote', [{ op: 'move', id: 'p1', x: 500, y: -250 }]);
			await raf();
			await raf();
			const stillAnimating = await Promise.race([w.__h.call('pendingResult').then(() => false), new Promise((res) => setTimeout(() => res(true), 0))]);
			return { stillAnimating, result: await w.__h.call('pendingResult') };
		}, PATH);
		expect(r.result).toBe('ok');
		expect(r.stillAnimating).toBe(true);
		await h.set('selection', []);
		await drag(h, { x: 510, y: -240 }, { x: 40, y: 0 });
		const last = (await changes(h)).filter((c) => c.origin === 'pointer' && c.phase === 'end').at(-1);
		expect(last?.ops.map((o: any) => o.id)).toEqual(['p1']);
		const p1 = await ent(h, 'p1');
		expect(p1.x).toBeCloseTo(540, 0);
		expect(p1.y).toBeCloseTo(-250, 0);
	});

	test('during the animation: a drag takes its entities from where they are drawn, and the animation no longer moves them', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		await call(h, 'startLayout', 'force', { ids: PATH });
		await expect.poll(async () => (await layoutChanges(h)).length).toBe(1);
		const [c] = await layoutChanges(h);
		const op = c.ops.find((o: any) => o.id === 'p2') ?? c.ops[0];
		await h.set('selection', []);
		await drag(h, { x: op.x + 10, y: op.y + 10 }, { x: 30, y: 20 }, false);
		const frames = await h.page.evaluate(async () => {
			for (let i = 0; i < 30; i++) await new Promise((res) => requestAnimationFrame(() => res(null)));
			return (window as any).__h.call('pendingResult');
		});
		expect(frames).toBe('ok');
		await endDrag(h);
		const end = (await changes(h)).filter((x) => x.origin === 'pointer' && x.phase === 'end').at(-1);
		expect(end?.ops.map((o: any) => o.id)).toEqual([op.id]);
		const now = await ent(h, op.id);
		expect(now.x).toBeCloseTo(op.x + 30, 0);
		expect(now.y).toBeCloseTo(op.y + 20, 0);
	});

	test('Ctrl+A in the inline label editor selects the label text, not the chart', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		await call(h, 'editLabel', 'p1');
		const box = h.stage.getByRole('textbox', { name: 'Label' });
		await expect(box).toBeFocused();
		await h.page.keyboard.press('ControlOrMeta+a');
		const sel = await box.evaluate((el: HTMLInputElement) => [el.selectionStart, el.selectionEnd, el.value.length]);
		expect(sel).toEqual([0, sel[2], sel[2]]);
		expect(sel[2]).toBeGreaterThan(0);
		expect(await h.val('selection')).not.toContain('g0');
	});
});

test.describe('layout(): the runner while the worker loads', () => {
	test('torn down while the first worker loads: the worker is terminated when it arrives; two runs share one load', async ({ h }) => {
		const r = await h.page.evaluate(async () => {
			const { LayoutRunner } = (window as any).__h.lib.networkLayoutClient;
			const node = (id: string, x: number) => ({ id, x, y: 0, l: -10, t: -10, r: 10, b: 10, move: 1 });
			const req = { kind: 'circular', nodes: [node('a', 0), node('b', 0)], edges: [{ a: 0, b: 1 }] };
			const { handle } = (window as any).__h.lib.networkLayout;
			let made = 0;
			let terminated = 0;
			class Fake extends EventTarget {
				postMessage(m: any) {
					setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: handle(m) })), 0);
				}
				terminate() {
					terminated++;
				}
			}
			const slow = () => new Promise((res) => setTimeout(() => (made++, res(new Fake())), 30));
			// (a) destroyed while loading
			const a = new LayoutRunner(slow);
			const pa = a.run(req).then(() => 'resolved', (e: Error) => e.name);
			a.destroy();
			const ra = await pa;
			await new Promise((res) => setTimeout(res, 60));
			const afterA = { made, terminated, again: await a.run(req).then(() => 'resolved', (e: Error) => e.name) };
			// (b) two runs before the load resolves: one worker, both answered
			made = terminated = 0;
			const b = new LayoutRunner(slow);
			const both = await Promise.all([b.run(req), b.run(req)]);
			const afterB = { made, terminated, answered: both.map((x: any) => x.x.length) };
			// (c) a run cancelled while loading: the load is dropped; a run waiting on it loads again
			made = terminated = 0;
			const c = new LayoutRunner(slow);
			const ctl = new AbortController();
			const p1 = c.run(req, ctl.signal).then(() => 'resolved', (e: Error) => e.name);
			const p2 = c.run(req).then((x: any) => x.x.length);
			ctl.abort();
			c.stop();
			const afterC = { first: await p1, second: await p2, made, terminated };
			b.destroy();
			c.destroy();
			return { ra, afterA, afterB, afterC };
		});
		expect(r.ra).toBe('AbortError');
		expect(r.afterA).toEqual({ made: 1, terminated: 1, again: 'AbortError' });
		expect(r.afterB).toEqual({ made: 1, terminated: 0, answered: [2, 2] });
		expect(r.afterC).toEqual({ first: 'AbortError', second: 2, made: 2, terminated: 1 });
	});

	test('unmounted while the first worker loads: no worker is left running', async ({ h }) => {
		await mountApp(h, { sample: 'findPath' });
		await h.page.evaluate(() => {
			const w = window as any;
			const Real = w.__realWorker ?? w.Worker;
			w.__realWorker = Real;
			w.__alive = 0;
			w.Worker = class extends Real {
				constructor(url: string | URL, opts?: WorkerOptions) {
					super(url, opts);
					w.__alive++;
				}
				terminate() {
					w.__alive--;
					super.terminate();
				}
			};
		});
		try {
			await call(h, 'startLayout', 'force', { animate: false });
			await h.reset();
			await h.page.waitForTimeout(1500);
			expect(await h.page.evaluate(() => (window as any).__alive)).toBe(0);
		} finally {
			await unhold(h);
		}
	});
});

test.describe('computeLayout: order, odd input, themeline-order', () => {
	test('the same nodes and links in any order give the same positions, every kind', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			let seed = 11;
			const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
			const node = (id: string, x: number, y: number, extra = {}) => ({ id, x, y, l: -20, t: -15, r: 20, b: 15, move: 1, ...extra });
			const nodes = [
				...Array.from({ length: 40 }, (_, i) => node(`n${i}`, rand() * 500, rand() * 500, { group: `g${i % 3}` })),
				...Array.from({ length: 4 }, (_, i) => node(`L${i}`, 0, i * 80, { line: true, move: 2, l: 0, t: 0, r: 0, b: 0 }))
			];
			const edges = Array.from({ length: 70 }, (_, k) => ({ id: `e${k}`, a: Math.floor(rand() * 44), b: Math.floor(rand() * 44) }));
			const out: Record<string, number> = {};
			for (const kind of ['force', 'circular', 'hierarchical', 'grouped', 'minimize-crossings', 'themeline-order']) {
				const a = computeLayout({ kind, nodes, edges });
				const perm = nodes.map((_, i) => i).sort(() => rand() - 0.5);
				const inv: number[] = [];
				perm.forEach((p, k) => (inv[p] = k));
				const b = computeLayout({ kind, nodes: perm.map((p) => nodes[p]), edges: edges.map((e) => ({ ...e, a: inv[e.a], b: inv[e.b] })).reverse() });
				out[kind] = Math.max(...nodes.map((_, i) => Math.max(Math.abs(a.x[i] - b.x[inv[i]]), Math.abs(a.y[i] - b.y[inv[i]]))));
			}
			return out;
		});
		for (const [kind, d] of Object.entries(r)) expect(d, kind).toBe(0);
	});

	test('coordinates that are huge or not finite: left where they are, out of the layout, with a warning; nothing throws', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout, handle } = (window as any).__h.lib.networkLayout;
			const warn = console.warn;
			const warned: string[] = [];
			console.warn = (m: string) => warned.push(m);
			try {
				const node = (id: string, x: number, y: number, extra = {}) => ({ id, x, y, l: -20, t: -15, r: 20, b: 15, move: 1, ...extra });
				const nodes = [node('h', 1e300, 0), node('a', 0, 0), node('b', 0, 0), node('n', NaN, 5), node('w', 0, 0, { r: Infinity })];
				const edges = [{ a: 0, b: 1 }, { a: 1, b: 2 }, { a: 3, b: 2 }];
				const out: Record<string, unknown> = {};
				for (const kind of ['force', 'minimize-crossings', 'circular', 'hierarchical', 'grouped']) {
					const res = handle({ id: 1, req: { kind, nodes, edges } });
					out[kind] = res.error ?? [res.res.x[0], Number.isNaN(res.res.x[3]), res.res.x[4], Number.isFinite(res.res.x[1]) && Number.isFinite(res.res.y[2])];
				}
				out.direct = computeLayout({ kind: 'force', nodes: [node('h', -1e300, 1e300)], edges: [] }).x[0];
				return { out, warned: warned.length, text: warned[0] };
			} finally {
				console.warn = warn;
			}
		});
		for (const kind of ['force', 'minimize-crossings', 'circular', 'hierarchical', 'grouped']) expect(r.out[kind], kind).toEqual([1e300, true, 0, true]);
		expect(r.out.direct).toBe(-1e300);
		expect(r.warned).toBe(6);
		expect(r.text).toContain('[truss-network]');
	});

	test('themeline-order: lines on distinct heights keep exactly those heights; only lines sharing a height are spread', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { computeLayout } = (window as any).__h.lib.networkLayout;
			const line = (id: string, y: number) => ({ id, x: 0, y, l: 0, t: 0, r: 0, b: 0, move: 2, line: true });
			return {
				apart: computeLayout({ kind: 'themeline-order', nodes: [line('a', 0), line('b', 10), line('c', 200)], edges: [] }).y,
				shared: computeLayout({ kind: 'themeline-order', nodes: [line('a', 0), line('b', 0), line('c', 200)], edges: [] }).y,
				linked: computeLayout({ kind: 'themeline-order', nodes: [line('a', 0), line('b', 10), line('c', 200)], edges: [{ a: 0, b: 2 }] }).y
			};
		});
		expect(r.apart).toEqual([0, 10, 200]);
		expect(r.shared).toEqual([0, 24, 200]);
		// a–c crossed b: now adjacent, in the same three heights
		expect([...r.linked].sort((a: number, b: number) => a - b)).toEqual([0, 10, 200]);
		const [lo, hi] = [Math.min(r.linked[0], r.linked[2]), Math.max(r.linked[0], r.linked[2])];
		expect(r.linked[1] > lo && r.linked[1] < hi, 'b no longer between a and c').toBe(false);
	});
});
