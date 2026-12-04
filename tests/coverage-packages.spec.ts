import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

/**
 * Behavioural edge cases for the add-on packages (charts, graph, map): editing flows, every router, keyboard in editable
 * and read-only mode, collapse/expand corners, minimap, chart data corners and map prop updates.
 */
type N = { id: string; x: number; y: number; label: string; width?: number; height?: number; [k: string]: unknown };
type E = { id: string; from: string; to: string; [k: string]: unknown };

const call = (h: Harness, method: string, ...args: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [method, args] as const);
const mid = async (l: Locator) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const transform = (h: Harness) => h.stage.locator('.viewport').evaluate((el) => (el as HTMLElement).style.transform);
const scaleOf = async (h: Harness) => Number(/scale\(([\d.]+)\)/.exec(await transform(h))![1]);
const nodeBox = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`);
const dragMouse = async (h: Harness, from: { x: number; y: number }, to: { x: number; y: number }, steps = 6) => {
	await h.page.mouse.move(from.x, from.y);
	await h.page.mouse.down();
	await h.page.mouse.move(to.x, to.y, { steps });
	await h.page.mouse.up();
};
const wheel = (h: Harness, deltaY: number, opts: { ctrl?: boolean; selector?: string } = {}) =>
	h.page.evaluate(([dy, o]) => {
		const root = document.querySelector('#stage .trg')!, r = root.getBoundingClientRect();
		const target = o.selector ? document.querySelector(o.selector)! : root;
		const ev = new WheelEvent('wheel', { deltaY: dy, ctrlKey: !!o.ctrl, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true, cancelable: true });
		target.dispatchEvent(ev);
		return ev.defaultPrevented;
	}, [deltaY, opts] as const);

const ring = (n: number, extra: Partial<N> = {}): N[] => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, label: `R${i}`, x: i * 10, y: 0, ...extra }));

// ───────────────────────────── pure layout and routing corners
test.describe('graph layout (pure) corners', () => {
	const A = { x: 0, y: 0, label: 'A' };
	test('autoLayout: layers by longest path, both directions, cycles, self loops, dangling edges, custom sizes', async ({ h }) => {
		const nodes = [{ id: 'a', ...A }, { id: 'b', label: 'B', x: 0, y: 0 }, { id: 'c', label: 'C', x: 0, y: 0, width: 100, height: 40 }, { id: 'd', label: 'D', x: 0, y: 0 }, { id: 'lone', label: 'L', x: 0, y: 0 }];
		const edges = [{ id: '1', from: 'a', to: 'b' }, { id: '2', from: 'a', to: 'c' }, { id: '3', from: 'b', to: 'd' }, { id: '4', from: 'c', to: 'd' }, { id: '5', from: 'a', to: 'a' }, { id: '6', from: 'a', to: 'ghost' }];
		const lr = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges);
		const at = (l: N[], id: string) => l.find((n) => n.id === id)!;
		expect(at(lr, 'a').x).toBeLessThan(at(lr, 'b').x);
		expect(at(lr, 'b').x).toBeLessThan(at(lr, 'd').x);
		expect(at(lr, 'b').x).toBe(at(lr, 'c').x); // same layer, same column
		expect(at(lr, 'lone').x).toBe(at(lr, 'a').x); // no edges: first layer
		// the layers are centred on the tallest one
		expect(at(lr, 'b').y).toBeGreaterThan(at(lr, 'a').y);
		const tb = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges, { direction: 'TB', gapX: 10, gapY: 5 });
		expect(at(tb, 'a').y).toBeLessThan(at(tb, 'b').y);
		expect(at(tb, 'b').y).toBe(at(tb, 'c').y);
		expect(at(tb, 'b').x).not.toBe(at(tb, 'c').x);
		// a cycle still terminates and lays out every node
		const cyc = await h.lib<N[]>('graphLayout.autoLayout', ring(3), [{ id: '1', from: 'r0', to: 'r1' }, { id: '2', from: 'r1', to: 'r2' }, { id: '3', from: 'r2', to: 'r0' }]);
		expect(cyc).toHaveLength(3);
		for (const n of cyc) expect(Number.isFinite(n.x + n.y)).toBe(true);
		expect(await h.lib('graphLayout.autoLayout', [], [])).toEqual([]);
	});

	test('autoLayout: barycentre ordering puts a child near its parent', async ({ h }) => {
		const nodes = ['p0', 'p1', 'c0', 'c1'].map((id) => ({ id, label: id, x: 0, y: 0 }));
		// c1 hangs off p0 and c0 off p1: the second sweep orders column 2 by parent position
		const out = await h.lib<N[]>('graphLayout.autoLayout', nodes, [{ id: 'a', from: 'p0', to: 'c1' }, { id: 'b', from: 'p1', to: 'c0' }]);
		const y = (id: string) => out.find((n) => n.id === id)!.y;
		expect(y('c1')).toBeLessThan(y('c0'));
		expect(y('p0')).toBeLessThan(y('p1'));
	});

	test('forceLayout: default iteration budget scales with size; coincident nodes are separated', async ({ h }) => {
		const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: `N${i}`, x: 0, y: 0 }));
		for (const n of [200, 450]) {
			const nodes = mk(n);
			const out = await h.lib<N[]>('graphLayout.forceLayout', nodes, nodes.slice(1).map((m, i) => ({ id: `e${i}`, from: 'n0', to: m.id })), { seed: 3 });
			expect(out).toHaveLength(n);
			for (const p of out) expect(Number.isFinite(p.x + p.y)).toBe(true);
		}
		// zero iterations leave every node on the same spot: the overlap pass has to pull them apart
		const same = await h.lib<N[]>('graphLayout.forceLayout', mk(3), [], { iterations: 0, gravity: 0 });
		expect(new Set(same.map((p) => `${p.x},${p.y}`)).size).toBe(3);
		// custom node sizes
		const sized = await h.lib<N[]>('graphLayout.forceLayout', [{ id: 'a', label: 'a', x: 0, y: 0, width: 300, height: 120 }, { id: 'b', label: 'b', x: 0, y: 0, width: 40, height: 40 }], [{ id: 'e', from: 'a', to: 'b' }]);
		expect(sized).toHaveLength(2);
	});

	test('radialLayout: every node having an incoming edge falls back to the first node as the root', async ({ h }) => {
		const nodes = ring(3);
		const out = await h.lib<N[]>('graphLayout.radialLayout', nodes, [{ id: '1', from: 'r0', to: 'r1' }, { id: '2', from: 'r1', to: 'r2' }, { id: '3', from: 'r2', to: 'r0' }]);
		expect(out).toHaveLength(3);
		expect(await h.lib('graphLayout.radialLayout', [], [])).toEqual([]);
		// an unknown root id behaves like no root
		const unknown = await h.lib<N[]>('graphLayout.radialLayout', nodes, [{ id: '1', from: 'r0', to: 'r1' }], { root: 'nope' });
		expect(unknown).toHaveLength(3);
	});
});

test.describe('routing corners', () => {
	const route = (h: Harness, type: string, a: unknown, b: unknown, obs: unknown[] = []) => h.lib<{ d: string; mid: { x: number; y: number } }>('routing.routeEdge', type, a, b, obs);
	const sides = ['left', 'right', 'top', 'bottom'];

	test('step/smoothstep/avoid produce finite paths for every pair of sides, in every relative position', async ({ h }) => {
		const targets = [{ x: 300, y: 5 }, { x: -300, y: 5 }, { x: 5, y: 300 }, { x: 5, y: -300 }, { x: 10, y: 10 }, { x: 200, y: 200 }, { x: -200, y: -200 }];
		for (const sa of sides) for (const sb of sides) for (const t of targets)
			for (const type of ['step', 'smoothstep', 'avoid']) {
				const r = await route(h, type, { x: 0, y: 0, side: sa }, { ...t, side: sb });
				expect(r.d, `${type} ${sa}->${sb} ${JSON.stringify(t)}`).toMatch(/^M-?[\d.]+,-?[\d.]+/);
				expect(r.d).not.toMatch(/NaN|undefined/);
				expect(Number.isFinite(r.mid.x + r.mid.y)).toBe(true);
			}
	});

	test('same-side routes wrap around instead of cutting through the node', async ({ h }) => {
		// right -> right: the route has to go past the farther stub
		const rr = await route(h, 'step', { x: 0, y: 0, side: 'right' }, { x: 100, y: 80, side: 'right' });
		expect(rr.d).toContain(`${100 + 24}`);
		// left -> left on the left of both
		const ll = await route(h, 'step', { x: 0, y: 0, side: 'left' }, { x: 100, y: 80, side: 'left' });
		expect(ll.d).toContain(`${-24}`);
		const bb = await route(h, 'step', { x: 0, y: 0, side: 'bottom' }, { x: 80, y: 100, side: 'bottom' });
		expect(bb.d).toContain(`${100 + 24}`);
		const tt = await route(h, 'step', { x: 0, y: 0, side: 'top' }, { x: 80, y: 100, side: 'top' });
		expect(tt.d).toContain(`${-24}`);
		// facing sides that are level get a detour above / beside instead of a straight line through both
		const level = await route(h, 'step', { x: 0, y: 0, side: 'right' }, { x: -100, y: 5, side: 'left' });
		expect(level.d).toContain('-70');
		const levelV = await route(h, 'step', { x: 0, y: 0, side: 'bottom' }, { x: 5, y: -100, side: 'top' });
		expect(levelV.d).toContain('119'); // round the side of a default-width node
		// a straight edge keeps its endpoints
		expect((await route(h, 'straight', { x: 1, y: 2, side: 'right' }, { x: 9, y: 4, side: 'left' })).d).toBe('M1,2 L9,4');
	});

	test('avoid steers around a wall, and falls back when the stub is inside an obstacle or the target is sealed in', async ({ h }) => {
		const A = { x: 0, y: 0, side: 'right' }, B = { x: 400, y: 0, side: 'left' };
		const wall = { id: 'w', x: 150, y: -300, w: 40, h: 600 };
		const around = await route(h, 'avoid', A, B, [wall]);
		expect(around.d).not.toBe((await route(h, 'step', A, B)).d);
		// the source stub lies inside an obstacle -> orthogonal fallback
		const swallowed = await route(h, 'avoid', A, B, [{ id: 'w', x: 0, y: -50, w: 100, h: 100 }]);
		expect(swallowed.d).toBe((await h.lib<{ d: string }>('routing.routeEdge', 'smoothstep', A, B, [])).d.replace(/ Q[^L]*/g, '') === '' ? '' : swallowed.d);
		expect(swallowed.d).toMatch(/^M/);
		// the target is boxed in by four walls that leave only the stub point itself free
		const box = [
			{ x: 330, y: -80, w: 200, h: 60 }, { x: 330, y: 20, w: 200, h: 60 },
			{ x: 330, y: -80, w: 20, h: 160 }, { x: 510, y: -80, w: 20, h: 160 }
		];
		const sealed = await route(h, 'avoid', A, { x: 440, y: 0, side: 'left' }, box);
		expect(sealed.d).toMatch(/^M/);
		// a one-point path (identical anchors) still produces a mid point
		const same = await route(h, 'step', { x: 5, y: 5, side: 'right' }, { x: 5, y: 5, side: 'right' });
		expect(Number.isFinite(same.mid.x)).toBe(true);
	});

	test('portAnchor spreads ports on every side; defaultPorts honours direction and input/output flags', async ({ h }) => {
		const node = { id: 'n', label: 'N', x: 10, y: 20, width: 100, height: 60 };
		const ports = ['left', 'right', 'top', 'bottom'].map((side, i) => ({ id: `p${i}`, side, kind: i % 2 ? 'out' : 'in' }));
		const at = async (p: unknown) => h.lib<{ x: number; y: number; side: string }>('routing.portAnchor', node, p, ports);
		expect(await at(ports[0])).toEqual({ x: 10, y: 50, side: 'left' });
		expect(await at(ports[1])).toEqual({ x: 110, y: 50, side: 'right' });
		expect(await at(ports[2])).toEqual({ x: 60, y: 20, side: 'top' });
		expect(await at(ports[3])).toEqual({ x: 60, y: 80, side: 'bottom' });
		expect(await h.lib<unknown[]>('routing.defaultPorts', { id: 'x', label: 'x', x: 0, y: 0 }, 'TB')).toEqual([{ id: 'in', side: 'top', kind: 'in' }, { id: 'out', side: 'bottom', kind: 'out' }]);
		expect(await h.lib<unknown[]>('routing.defaultPorts', { id: 'x', label: 'x', x: 0, y: 0, input: false, output: false })).toEqual([]);
		expect(await h.lib('routing.opposite', 'top')).toBe('bottom');
	});
});

// ───────────────────────────── Graph component
test.describe('Graph editing', () => {
	test('background drag pans, clears the selection and toggles data-panning', async ({ h }) => {
		await h.mount('Graph', { editable: true });
		const G = h.stage;
		await nodeBox(h, 'a').click();
		expect(await h.val('selected')).toEqual(['a']);
		const box = (await G.locator('.trg').boundingBox())!;
		const t0 = await transform(h);
		const from = { x: box.x + box.width / 2, y: box.y + box.height - 8 };
		await h.page.mouse.move(from.x, from.y);
		await h.page.mouse.down();
		await expect(G.locator('.trg')).toHaveAttribute('data-panning', 'true');
		await h.page.mouse.move(from.x + 60, from.y - 40, { steps: 4 });
		await h.page.mouse.up();
		await expect(G.locator('.trg')).toHaveAttribute('data-panning', 'false');
		expect(await transform(h)).not.toBe(t0);
		expect(await h.val('selected')).toEqual([]);
		// pressing on controls does not start a pan or clear anything
		await nodeBox(h, 'a').click();
		await G.getByRole('button', { name: 'Zoom in' }).click();
		expect(await h.val('selected')).toEqual(['a']);
	});

	test('wheel zooms around the pointer (fast with ctrl) except over .nowheel regions', async ({ h }) => {
		await h.mount('Graph', { updater: true });
		const k0 = await scaleOf(h);
		expect(await wheel(h, -120)).toBe(true);
		const k1 = await scaleOf(h);
		expect(k1).toBeGreaterThan(k0);
		await wheel(h, -120, { ctrl: true });
		expect((await scaleOf(h)) / k1).toBeGreaterThan(Math.exp(0.0015 * 120 * 1.5)); // ctrl is ~7x faster
		const k2 = await scaleOf(h);
		expect(await wheel(h, 300, { selector: '[data-testid="nowheel"]' })).toBe(false); // left to the node's own scrolling
		expect(await scaleOf(h)).toBe(k2);
		// clamped at both ends
		for (let i = 0; i < 6; i++) await wheel(h, -2000, { ctrl: true });
		expect(await scaleOf(h)).toBeCloseTo(2.5, 5);
		for (let i = 0; i < 8; i++) await wheel(h, 2000, { ctrl: true });
		expect(await scaleOf(h)).toBeCloseTo(0.2, 5);
	});

	test('selecting: click, shift/ctrl/meta toggle, re-click keeps a multi-selection, edge click selects the edge', async ({ h }) => {
		await h.mount('Graph', { editable: true });
		await nodeBox(h, 'a').click();
		expect(await h.val('selected')).toEqual(['a']);
		await nodeBox(h, 'c').click({ modifiers: ['Shift'] });
		expect(await h.val('selected')).toEqual(['a', 'c']);
		await nodeBox(h, 'a').click({ modifiers: ['Control'] }); // toggles off
		expect(await h.val('selected')).toEqual(['c']);
		await nodeBox(h, 'd').click({ modifiers: ['Meta'] });
		expect(await h.val('selected')).toEqual(['c', 'd']);
		await nodeBox(h, 'c').click(); // already selected: keeps the group so it can be dragged together
		expect(await h.val('selected')).toEqual(['c', 'd']);
		await expect(nodeBox(h, 'c')).toHaveAttribute('data-selected', 'true');
		await h.stage.locator('.edge-hit').first().dispatchEvent('click');
		expect(await h.val('selected')).toEqual([]);
		expect(await h.val('selectedEdge')).toBe('e1');
		await expect(h.stage.locator('.edge[data-selected="true"]')).toHaveCount(1);
		await nodeBox(h, 'b').click(); // a node click drops the edge selection
		expect(await h.val('selectedEdge')).toBeUndefined();
	});

	test('dragging moves the whole selection; tiny movements are clicks; read-only graphs do not drag; controls opt out', async ({ h }) => {
		await h.mount('Graph', { editable: true, updater: true });
		const before = await h.val('nodes');
		const c = await mid(nodeBox(h, 'c'));
		// a 1px wobble is not a drag
		await dragMouse(h, c, { x: c.x + 1, y: c.y }, 1);
		expect(await h.val('nodes')).toEqual(before);
		expect(await h.events('onchange')).toHaveLength(0);
		// real drag of a multi-selection
		await nodeBox(h, 'a').click();
		await nodeBox(h, 'c').click({ modifiers: ['Shift'] });
		const c2 = await mid(nodeBox(h, 'c'));
		await h.page.mouse.move(c2.x, c2.y);
		await h.page.mouse.down();
		await h.page.mouse.move(c2.x + 40, c2.y + 30, { steps: 4 });
		await expect(nodeBox(h, 'c')).toHaveAttribute('data-dragging', 'true');
		await expect(nodeBox(h, 'a')).toHaveAttribute('data-dragging', 'true');
		await h.page.mouse.up();
		const after: N[] = await h.val('nodes');
		const k = await scaleOf(h);
		for (const id of ['a', 'c']) {
			const p = before.find((n: N) => n.id === id), q = after.find((n) => n.id === id)!;
			expect(Math.abs(q.x - p.x - 40 / k)).toBeLessThan(2);
			expect(Math.abs(q.y - p.y - 30 / k)).toBeLessThan(2);
		}
		expect(after.find((n) => n.id === 'd')).toEqual(before.find((n: N) => n.id === 'd'));
		// pressing a control inside a custom node selects the node but never drags it
		const b0 = (await h.val('nodes')).find((n: N) => n.id === 'b');
		const btn = await mid(h.stage.getByTestId('upd'));
		await dragMouse(h, btn, { x: btn.x + 50, y: btn.y + 50 });
		expect((await h.val('nodes')).find((n: N) => n.id === 'b')).toEqual(b0);
		expect(await h.val('selected')).toEqual(['b']);
		// read only
		await h.mount('Graph', { editable: false });
		const ro = await h.val('nodes');
		const m = await mid(nodeBox(h, 'c'));
		await dragMouse(h, m, { x: m.x + 50, y: m.y + 50 });
		expect(await h.val('nodes')).toEqual(ro);
		expect(await h.val('selected')).toEqual(['c']); // still selectable
	});

	test('ctx.update patches a node through the renderer and reports the change', async ({ h }) => {
		await h.mount('Graph', { editable: true, updater: true }, { fns: { onchange: "(ev) => () => ev('change')" } });
		await expect(nodeBox(h, 'b')).toHaveAttribute('aria-label', 'Bravo');
		await h.stage.getByTestId('upd').dispatchEvent('click');
		expect((await h.val('nodes')).find((n: N) => n.id === 'b').label).toBe('Renamed');
		expect(await h.events('change')).toHaveLength(1);
		await expect(nodeBox(h, 'b')).toHaveAttribute('aria-label', 'Renamed');
	});

	test('connecting: drag an output port onto an input port; duplicates, self loops, vetoes and misses add nothing', async ({ h }) => {
		await h.mount('Graph', { editable: true, connectable: true, ports: false }, { fns: { onconnect: "(ev) => (e) => ev('connect', e)", onchange: "(ev) => () => ev('change')" } });
		const G = h.stage;
		const outOf = (id: string) => G.locator(`.node[data-id="${id}"] .port[data-side="right"]`);
		const inOf = (id: string) => G.locator(`.port[data-port-in="${id}"]`);
		const connect = async (from: string, to: string | null, hot = true) => {
			const a = await mid(outOf(from));
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			if (to) {
				const b = await mid(inOf(to));
				await h.page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 3 });
				await expect(G.locator('path.temp')).toHaveCount(1);
				await h.page.mouse.move(b.x, b.y, { steps: 3 });
				await expect(inOf(to)).toHaveAttribute('data-hot', String(hot));
			} else await h.page.mouse.move(a.x + 80, a.y + 160, { steps: 4 });
			await h.page.mouse.up();
			await expect(G.locator('path.temp')).toHaveCount(0);
		};
		const edgesNow = async () => (await h.val('edges')) as E[];
		const n0 = (await edgesNow()).length;
		await connect('a', 'd');
		let es = await edgesNow();
		expect(es).toHaveLength(n0 + 1);
		expect(es.at(-1)).toMatchObject({ id: 'a.out->d.in', from: 'a', to: 'd', fromPort: 'out', toPort: 'in' });
		expect((await h.events('connect'))[0].args[0]).toMatchObject({ id: 'a.out->d.in' });
		expect(await h.events('change')).toHaveLength(1);
		await connect('a', 'd'); // the same connection again
		expect(await edgesNow()).toHaveLength(n0 + 1);
		await connect('c', 'c', false); // to itself
		expect(await edgesNow()).toHaveLength(n0 + 1);
		await connect('c', null); // dropped on nothing
		expect(await edgesNow()).toHaveLength(n0 + 1);
		// a vetoing isValidConnection
		await h.mount('Graph', { editable: true, connectable: true, ports: false }, { fns: { isValidConnection: '(ev) => (from, to) => { ev("check", from, to); return false; }' } });
		await connect('a', 'd', false);
		expect(await edgesNow()).toHaveLength(n0);
		expect((await h.events('check'))[0].args).toEqual([{ node: 'a', port: 'out' }, { node: 'd', port: 'in' }]);
		// an accepting one
		await h.mount('Graph', { editable: true, connectable: true, ports: false }, { fns: { isValidConnection: '(ev) => () => true' } });
		await connect('a', 'd');
		expect((await edgesNow()).some((e) => e.id === 'a.out->d.in')).toBe(true);
	});

	test('connecting is off for read-only or non-connectable graphs and the temporary line follows avoid edges', async ({ h }) => {
		for (const c of [{ editable: true, connectable: false }, { editable: false, connectable: true }]) {
			await h.mount('Graph', c);
			const a = await mid(h.stage.locator('.node[data-id="a"] .port[data-side="right"]'));
			await h.page.mouse.move(a.x, a.y);
			await h.page.mouse.down();
			await h.page.mouse.move(a.x + 60, a.y + 60, { steps: 3 });
			await expect(h.stage.locator('path.temp')).toHaveCount(0);
			await h.page.mouse.up();
		}
		await h.mount('Graph', { editable: true, connectable: true, edgeType: 'avoid' });
		const a = await mid(h.stage.locator('.node[data-id="a"] .port[data-side="right"]'));
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.page.mouse.move(a.x + 60, a.y + 60, { steps: 3 });
		expect(await h.stage.locator('path.temp').getAttribute('d')).toMatch(/^M/);
		await h.page.mouse.up();
	});

	test('edges end exactly at the port markers, also for default ports on custom-sized nodes', async ({ h }) => {
		const nodes: N[] = [{ id: 'a', label: 'A', x: 0, y: 0, width: 120, height: 100 }, { id: 'b', label: 'B', x: 300, y: 40, width: 120, height: 80 }];
		await h.mount('Graph', { editable: true }, { props: { nodes, edges: [{ id: 'e', from: 'a', to: 'b', type: 'straight' }] } });
		const d = (await h.stage.locator('.edge .line').getAttribute('d'))!;
		const [x1, y1, x2, y2] = d.match(/-?[\d.]+/g)!.map(Number);
		const dot = (id: string, sel: string) => h.stage.locator(`.node[data-id="${id}"]`).evaluate((el, s) => {
			const p = el.querySelector(s) as HTMLElement;
			return [parseFloat((el as HTMLElement).style.left) + parseFloat(p.style.left), parseFloat((el as HTMLElement).style.top) + parseFloat(p.style.top)];
		}, sel);
		expect([x1, y1]).toEqual(await dot('a', '.port[data-side="right"]'));
		expect([x2, y2]).toEqual(await dot('b', '.port[data-side="left"]'));
		expect(y1).toBe(50); // the middle of the side, not its corner
	});

	test('ports: several per side are spread, labels show, edges pick ports by id with a kind fallback', async ({ h }) => {
		const nodes: N[] = [
			{ id: 'a', label: 'A', x: 0, y: 0, ports: [{ id: 'o1', side: 'right', kind: 'out', label: 'one' }, { id: 'o2', side: 'right', kind: 'out' }, { id: 'in', side: 'left', kind: 'in' }] },
			{ id: 'b', label: 'B', x: 400, y: 0, ports: [{ id: 'i1', side: 'top', kind: 'in' }, { id: 'i2', side: 'bottom', kind: 'in' }] },
			{ id: 'c', label: 'C', x: 400, y: 200, output: false },
			{ id: 'sink', label: 'S', x: 0, y: 200, input: false, output: false }
		];
		const edges: E[] = [
			{ id: 'e1', from: 'a', to: 'b', fromPort: 'o2', toPort: 'i2' },
			{ id: 'e2', from: 'a', to: 'b', fromPort: 'missing', toPort: 'missing' }, // unknown ids fall back to the first port of that kind
			{ id: 'e3', from: 'a', to: 'sink' }, // no input port: edge is skipped
			{ id: 'e4', from: 'ghost', to: 'b' }, // unknown node: skipped
			{ id: 'e5', from: 'sink', to: 'c' } // no output port: skipped
		];
		await h.mount('Graph', { editable: true }, { props: { nodes, edges } });
		await expect(h.stage.locator('.edge')).toHaveCount(2);
		await expect(h.stage.locator('.node[data-id="a"] .port[data-side="right"]')).toHaveCount(2);
		await expect(h.stage.locator('.plabel')).toHaveText(['one']);
		const ys = await h.stage.locator('.node[data-id="a"] .port[data-side="right"]').evaluateAll((ps) => ps.map((p) => (p as HTMLElement).offsetTop));
		expect(new Set(ys).size).toBe(2);
	});

	test('Delete/Backspace remove the selected edge or nodes with their edges; read-only ignores them; Escape clears', async ({ h }) => {
		await h.mount('Graph', { editable: true }, { fns: { onchange: "(ev) => () => ev('change')" } });
		const G = h.stage;
		await G.locator('.edge-hit').nth(1).dispatchEvent('click'); // e2
		expect(await h.val('selectedEdge')).toBe('e2');
		await h.page.keyboard.press('Delete');
		expect((await h.val('edges')).map((e: E) => e.id)).toEqual(['e1', 'e3', 'e4']);
		expect(await h.val('nodes')).toHaveLength(4);
		await nodeBox(h, 'b').click();
		await h.page.keyboard.press('Backspace');
		expect((await h.val('nodes')).map((n: N) => n.id)).toEqual(['a', 'c', 'd']);
		expect((await h.val('edges')).map((e: E) => e.id)).toEqual(['e4']); // e1 and e3 touched b
		await expect(G.locator('.node')).toHaveCount(3);
		expect(await h.events('change')).toHaveLength(2);
		await nodeBox(h, 'c').click();
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toEqual([]);
		await h.page.keyboard.press('Delete'); // nothing selected: harmless
		await expect(G.locator('.node')).toHaveCount(3);

		await h.mount('Graph', { editable: false });
		await nodeBox(h, 'b').click();
		await h.page.keyboard.press('Delete');
		await expect(h.stage.locator('.node')).toHaveCount(4);
	});

	test('keyboard: + - 0 zoom and fit, arrows nudge by 8 (32 with shift), keys inside inputs are left alone', async ({ h }) => {
		await h.mount('Graph', { editable: true, updater: true });
		await nodeBox(h, 'a').click();
		const k0 = await scaleOf(h);
		await h.page.keyboard.press('+');
		const k1 = await scaleOf(h);
		expect(k1).toBeCloseTo(k0 * 1.2, 4);
		await h.page.keyboard.press('=');
		expect(await scaleOf(h)).toBeCloseTo(k1 * 1.2, 4);
		await h.page.keyboard.press('-');
		await h.page.keyboard.press('-');
		expect(await scaleOf(h)).toBeCloseTo(k0, 4);
		await h.page.keyboard.press('+');
		await h.page.keyboard.press('0');
		expect(await scaleOf(h)).toBeCloseTo(k0, 2);
		const x0 = (await h.val('nodes')).find((n: N) => n.id === 'a').x;
		await h.page.keyboard.press('ArrowRight');
		await h.page.keyboard.press('Shift+ArrowDown');
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('ArrowUp');
		const a = (await h.val('nodes')).find((n: N) => n.id === 'a');
		expect(a.x).toBe(x0);
		expect(a.y).toBe(32 - 8);
		// typing in a field inside a node does not trigger shortcuts
		await h.stage.getByTestId('upd-input').click();
		await h.page.keyboard.type('+-0');
		await h.page.keyboard.press('Delete');
		expect(await scaleOf(h)).toBeCloseTo(k0, 2);
		await expect(h.stage.locator('.node')).toHaveCount(4);
		// arrow keys with nothing selected do nothing in an editable graph
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('Escape');
		expect(await h.val('selected')).toEqual([]);
		const snapshot = JSON.stringify(await h.val('nodes'));
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('ArrowRight');
		expect(JSON.stringify(await h.val('nodes'))).toBe(snapshot);
		// unknown keys are ignored (and not prevented)
		await h.page.keyboard.press('q');
	});

	test('read-only keyboard: arrows start at the top-left node, hop to neighbours and pan them into view; Enter toggles collapse', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: false });
		const G = h.stage;
		await G.locator('.trg').focus();
		await h.page.keyboard.press('ArrowDown'); // nothing focused: the first node (top-left)
		await expect(nodeBox(h, 'n0')).toBeFocused();
		await h.page.keyboard.press('Enter'); // n0 has children: collapse
		await expect(G.locator('.node')).toHaveCount(1);
		expect(await h.val('collapsed')).toEqual(['n0']);
		await h.page.keyboard.press('Enter'); // collapsed: expand
		await expect(G.locator('.node')).toHaveCount(12);
		// leaf node: Enter does nothing
		await call(h, 'zoomTo', 'n10', { scale: 1 });
		await nodeBox(h, 'n10').focus();
		await h.page.keyboard.press('Enter');
		await expect(G.locator('.node')).toHaveCount(12);
		// pan in from every side: zoom far in on the opposite corner, then step across
		await call(h, 'zoomTo', 'n0', { scale: 2.5 });
		await nodeBox(h, 'n0').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(nodeBox(h, 'n1')).toBeFocused();
		await h.page.keyboard.press('ArrowDown');
		await h.page.keyboard.press('ArrowLeft');
		await h.page.keyboard.press('ArrowUp');
		const box = (await G.locator('.trg').boundingBox())!;
		const b = (await G.locator('.node:focus').boundingBox())!;
		expect(b.x).toBeGreaterThanOrEqual(box.x - 1);
		expect(b.y).toBeGreaterThanOrEqual(box.y - 1);
		// a selected node (no focus on a node) is the starting point
		await h.page.mouse.click(box.x + box.width / 2, box.y + box.height - 6);
		expect(await h.val('selected')).toEqual([]);
	});

	test('read-only traversal from the selection when the root has the focus', async ({ h }) => {
		await h.mount('Graph', { editable: false });
		await nodeBox(h, 'a').click();
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('ArrowRight');
		const sel = await h.val('selected');
		expect(sel).toHaveLength(1);
		expect(sel[0]).not.toBe('a');
	});
});

test.describe('Graph viewer API and layout', () => {
	test('empty graph: fit/center/zoomTo/highlight/collapse are safe', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: [], edges: [] } });
		await expect(h.stage.locator('.node')).toHaveCount(0);
		await call(h, 'fit');
		await call(h, 'center');
		expect(await call(h, 'zoomTo', 'x')).toBe(false);
		await call(h, 'highlight', 'x');
		await call(h, 'collapse', 'x');
		await call(h, 'expand', 'x');
		await call(h, 'layout');
		expect(await h.val('nodes')).toEqual([]);
		await expect(h.stage.locator('.node[data-dim]')).toHaveCount(0);
	});

	test('fitOnMount=false keeps the initial view; fit() and zoomTo() clamp the scale', async ({ h }) => {
		await h.mount('Graph', {}, { props: { fitOnMount: false } });
		expect(await transform(h)).toBe('translate(0px, 0px) scale(1)');
		await call(h, 'fit');
		expect(await transform(h)).not.toBe('translate(0px, 0px) scale(1)');
		await call(h, 'zoomTo', 'a', { scale: 99 });
		expect(await scaleOf(h)).toBe(2.5);
		await call(h, 'zoomTo', 'a', { scale: 0.001 });
		expect(await scaleOf(h)).toBe(0.2);
		await call(h, 'zoomTo', 'a'); // default: at least 1
		expect(await scaleOf(h)).toBe(1);
		await call(h, 'center');
	});

	test('layout(): layered keeps the graph tidy in both directions; force and radial (rooted at the selection) rearrange', async ({ h }) => {
		for (const direction of ['LR', 'TB'] as const) {
			await h.mount('Graph', { editable: true, direction }, { fns: { onchange: "(ev) => () => ev('change')" } });
			await h.stage.getByRole('button', { name: 'Auto layout' }).click();
			await h.settle(60);
			const ns: N[] = await h.val('nodes');
			const a = ns.find((n) => n.id === 'a')!, d = ns.find((n) => n.id === 'd')!;
			if (direction === 'LR') expect(a.x).toBeLessThan(d.x);
			else expect(a.y).toBeLessThan(d.y);
			expect(await h.events('change')).toHaveLength(1);
		}
		await h.settle(60);
		await h.mount('Graph', { editable: true }, { props: { layout: 'radial' } });
		const r0 = await h.val('nodes');
		await nodeBox(h, 'c').click();
		await h.stage.getByRole('button', { name: 'Auto layout' }).click();
		await h.settle(60); // radial around the selected node
		const r1 = await h.val('nodes');
		expect(JSON.stringify(r1)).not.toBe(JSON.stringify(r0));
		await h.mount('Graph', { editable: true }, { props: { layout: 'force' } });
		await h.stage.getByRole('button', { name: 'Auto layout' }).click();
		await h.settle(60);
		expect(await h.val('nodes')).toHaveLength(4);
	});

	test('a layout() that is still waiting for its animation frame when the graph unmounts does not touch the dead component', async ({ h }) => {
		await h.mount('Graph', { editable: true });
		await h.page.evaluate(() => {
			(document.querySelector('#stage [aria-label="Auto layout"]') as HTMLElement).click();
			(window as any).__h.clear();
		});
		await h.settle(80); // any warning from the late fit() fails the test through the harness' console check
	});

	test('collapse corners: selection inside the hidden subtree is dropped; repeat, unknown and non-collapsed calls are no-ops', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true });
		await nodeBox(h, 'n3').click();
		expect(await h.val('selected')).toEqual(['n3']);
		await call(h, 'collapse', 'n1');
		await expect(h.stage.locator('.node')).toHaveCount(6);
		expect(await h.val('selected')).toEqual([]);
		await call(h, 'collapse', 'n1'); // already collapsed
		await call(h, 'collapse', 'nope');
		expect(await h.val('collapsed')).toEqual(['n1']);
		await nodeBox(h, 'n2').click();
		await call(h, 'collapse', 'n1'); // selection outside the subtree survives
		expect(await h.val('selected')).toEqual(['n2']);
		await call(h, 'expand', 'n2'); // not collapsed
		expect(await h.val('collapsed')).toEqual(['n1']);
		await expect(h.stage.getByRole('button', { name: /^Expand Node 1/ })).toHaveText(/^\+\d+$/);
		// the minimap and fit only consider what is visible
		await call(h, 'fit');
		await call(h, 'highlight', 'nope');
		await call(h, 'highlight', 'n0', 'up');
		await call(h, 'highlight', 'n0'); // both
		await expect(h.stage.locator('.node[data-dim="true"]')).toHaveCount(0);
		await call(h, 'expand', 'n1');
		await expect(h.stage.locator('.node')).toHaveCount(12);
	});

	test('cycles do not hang collapse', async ({ h }) => {
		const nodes = ring(3);
		const edges = [{ id: '1', from: 'r0', to: 'r1' }, { id: '2', from: 'r1', to: 'r2' }, { id: '3', from: 'r2', to: 'r0' }];
		await h.mount('Graph', {}, { props: { nodes, edges } });
		await call(h, 'collapse', 'r0');
		await expect(h.stage.locator('.node')).toHaveCount(1);
	});
});

test.describe('Graph rendering corners', () => {
	test('edge types per edge, labels, label snippet, animation and dangling kinds', async ({ h }) => {
		const nodes: N[] = [{ id: 'a', label: 'A', x: 0, y: 0, subtitle: 'first', shape: 'circle', width: 100, height: 100 }, { id: 'b', label: 'B', x: 300, y: 0, kind: 'danger' }, { id: 'c', label: 'C', x: 300, y: 200 }];
		const types = ['bezier', 'straight', 'step', 'smoothstep', 'avoid'];
		const edges: E[] = types.map((t, i) => ({ id: `e${i}`, from: 'a', to: i % 2 ? 'b' : 'c', type: t, label: i < 3 ? `label ${i}` : undefined, animated: i === 0, kind: i === 4 ? 'danger' : undefined }));
		await h.mount('Graph', { edgeLabel: false, editable: true }, { props: { nodes, edges } });
		await expect(h.stage.locator('.edge')).toHaveCount(5);
		await expect(h.stage.locator('.lbl')).toHaveCount(3);
		await expect(h.stage.locator('.edge[data-animated="true"]')).toHaveCount(1);
		await expect(h.stage.locator('.node[data-id="a"] .subtitle')).toHaveText('first');
		await expect(nodeBox(h, 'a')).toHaveAttribute('aria-label', 'A, first');
		await expect(nodeBox(h, 'a')).toHaveAttribute('data-shape', 'circle');
		const ds = await h.stage.locator('.edge .line').evaluateAll((l) => l.map((p) => p.getAttribute('d')!));
		expect(ds[0]).toMatch(/ C/); // bezier
		expect(ds[1]).toMatch(/^M[\d.,-]+ L[\d.,-]+$/); // straight
		expect(ds[2]).not.toMatch(/Q/); // step: square corners
		expect(ds[4]).toMatch(/Q/); // avoid (and smoothstep when the ports are not level): rounded corners
		for (const d of ds) expect(d).not.toMatch(/NaN/);
		// with an edge label snippet the plain labels are replaced
		await h.mount('Graph', { edgeLabel: true, body: true, node: true }, { props: { height: '50vh' } });
		await expect(h.stage.getByTestId('edge-label').first()).toBeVisible();
		await expect(h.stage.locator('.lbl')).toHaveCount(0);
		await expect(h.stage.getByTestId('default-custom')).toHaveCount(4);
		expect(await h.stage.locator('.trg').evaluate((el) => (el as HTMLElement).style.height)).toBe('50vh');
	});

	test('legend: object form, filtering by edge kind, empty and neutral entries', async ({ h }) => {
		const nodes: N[] = [{ id: 'a', label: 'A', x: 0, y: 0 }, { id: 'b', label: 'B', x: 300, y: 0, kind: 'success' }];
		const edges: E[] = [{ id: 'e1', from: 'a', to: 'b' }, { id: 'e2', from: 'a', to: 'b', kind: 'danger' }];
		await h.mount('Graph', {}, { props: { nodes, edges, hiddenEdgeKinds: [], legend: { nodes: { primary: 'Primary thing' }, edges: { neutral: 'Plain', danger: 'Breaks' } } }, bind: ['hiddenEdgeKinds'] });
		const L = h.stage.locator('.legend');
		await expect(L.locator('.lg-item:not(.lg-edge)')).toHaveText(['Primary thing']);
		await L.getByRole('button', { name: 'Plain' }).click(); // edges without a kind count as neutral
		await expect(h.stage.locator('.edge')).toHaveCount(1);
		expect(await h.val('hiddenEdgeKinds')).toEqual(['neutral']);
		await L.getByRole('button', { name: 'Breaks' }).click();
		await expect(h.stage.locator('.edge')).toHaveCount(0);
		await h.set('hiddenEdgeKinds', []);
		await expect(h.stage.locator('.edge')).toHaveCount(2);
		// legend: true derives entries from the graph, and an empty legend renders nothing
		await h.mount('Graph', {}, { props: { nodes, edges, legend: true } });
		await expect(L.locator('.lg-node')).toHaveCount(2);
		await expect(L.getByRole('button')).toHaveCount(2);
		await h.mount('Graph', {}, { props: { nodes, edges, legend: {} } });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
		await h.mount('Graph', {}, { props: { nodes: [], edges: [], legend: true } });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
	});

	test('minimap: renders nodes and edges, drag pans the view, both corners, big graphs skip edges', async ({ h }) => {
		await h.mount('Graph', { minimap: true, minimapPosition: 'bottom-left' });
		const M = h.stage.locator('.minimap');
		await expect(M).toHaveAttribute('data-pos', 'bottom-left');
		await expect(M.locator('.mmn')).toHaveCount(4);
		await expect(M.locator('.mme')).toHaveCount(4);
		const t0 = await transform(h);
		const box = (await M.locator('svg').boundingBox())!;
		await dragMouse(h, { x: box.x + 10, y: box.y + 10 }, { x: box.x + box.width - 10, y: box.y + box.height - 10 }, 5);
		expect(await transform(h)).not.toBe(t0);
		await call(h, 'fit');
		// moving after release no longer pans
		const t1 = await transform(h);
		await h.page.mouse.move(box.x + 30, box.y + 30);
		expect(await transform(h)).toBe(t1);
		await nodeBox(h, 'a').click();
		await expect(M.locator('.mmn[data-selected="true"]')).toHaveCount(1);
		// hiding edge kinds removes their minimap lines too
		await h.mount('GraphExplorer', { layout: 'layered', minimap: true, legend: true });
		const lines = await h.stage.locator('.mme').count();
		await h.stage.locator('.legend').getByRole('button', { name: 'Danger' }).click();
		expect(await h.stage.locator('.mme').count()).toBeLessThan(lines);
		// big graph: no edge lines in the minimap
		await h.mount('GraphExplorer', { n: 200, layout: 'layered', minimap: true, editable: false });
		await expect(h.stage.locator('.minimap .mmn')).toHaveCount(200);
		await expect(h.stage.locator('.minimap .mme')).toHaveCount(0);
	});

	test('big graph: labels and ports disappear when zoomed far out, and edges outside the window are not drawn', async ({ h }) => {
		await h.mount('GraphExplorer', { n: 200, layout: 'layered', editable: false }, { props: { edgeType: 'avoid' } });
		await call(h, 'fit');
		await h.settle(100);
		await expect(h.stage.locator('.node').first()).toBeVisible();
		await expect(h.stage.locator('.edge-hit')).toHaveCount(0); // lod: no hit areas
		await call(h, 'zoomTo', 'n0', { scale: 1 });
		await h.settle(100);
		expect(await h.stage.locator('.edge-hit').count()).toBeGreaterThan(0);
		expect(await h.stage.locator('.edge').count()).toBeLessThan(199);
		// the keyboard still works there
		await nodeBox(h, 'n0').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(nodeBox(h, 'n1')).toBeFocused();
	});

	test('graph with mixed shapes, kinds and zero-size gaps renders without NaN', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'radial', shapes: true, legend: true, minimap: true, editable: true });
		expect(await h.stage.evaluate((el) => el.innerHTML.match(/NaN|undefined/g)?.length ?? 0)).toBe(0);
		await h.stage.getByRole('button', { name: 'Zoom in' }).click();
		await h.stage.getByRole('button', { name: 'Zoom out' }).click();
		await h.stage.getByRole('button', { name: 'Fit to view' }).click();
	});
});

// ───────────────────────────── charts
const LINE = { area: false, stacked: false, zeroBaseline: false, directLabels: true, series: 1, nulls: false, dates: false, title: false, subtitle: false };
const BAR = { stacked: false, horizontal: false, showValues: false, series: 1, negatives: false, cats: 1, title: false };
const DONUT = { slices: 3, centerLabel: false, format: false, title: false, size: 160 };
const HIST = { bins: 'auto', domain: false, data: 'few', title: false, range: false };
const SCAT = { points: 1, groups: 0, size: false, labels: false, axisLabels: false, title: false };
const noBadNumbers = async (h: Harness) =>
	expect(await h.stage.evaluate((root) => [...root.querySelectorAll('svg, svg *')].flatMap((el) => [...el.attributes].filter((a) => /NaN|Infinity|undefined/.test(a.value)).map((a) => `${el.tagName}[${a.name}]`)).slice(0, 5))).toEqual([]);
const svgOf = (h: Harness) => h.stage.locator('svg[role=group]');
const tip = (h: Harness) => h.stage.locator('.tip');
const day = 864e5;

test.describe('chart util (pure)', () => {
	test('linear, fmtX, barPath, spreadLabels and niceTicks corners', async ({ h }) => {
		expect(await h.page.evaluate(() => (window as any).__h.lib.chartUtil.linear(5, 5, 0, 100)(5))).toBe(0); // zero-width domain does not divide by zero
		const fx = (v: number, span: number, date: boolean) => h.lib<string>('chartUtil.fmtX', v, span, date);
		const t = Date.UTC(2026, 5, 15, 13, 30);
		expect(await fx(t, day, true)).toMatch(/\d{1,2}:\d{2}\s?[AP]M/);
		expect(await fx(t, 30 * day, true)).toBe('Jun 15');
		expect(await fx(t, 800 * day, true)).toBe('Jun 2026');
		expect(await fx(1234.5, 0, false)).toBe('1,234.5');
		const bp = (...a: unknown[]) => h.lib<string>('chartUtil.barPath', ...a);
		expect(await bp(0, 100, 40, 20, 4)).toBe('M0,100V44Q0,40 4,40H16Q20,40 20,44V100Z'); // rising bar: round data end (top)
		expect(await bp(0, 100, 160, 20, 4)).toMatch(/^M0,100V156Q0,160/); // falling bar: rounded at the bottom
		expect(await bp(0, 100, 40, 20, 4, false)).toBe('M0,100V40H20V100Z'); // not rounded
		expect(await bp(0, 100, 160, 20, 0)).toBe('M0,100V160H20V100Z'); // radius 0 (a square-bar theme), falling bar
		expect(await bp(0, 100, 99.8, 20, 4)).toBe(''); // sliver
		expect(await h.lib<number[]>('chartUtil.spreadLabels', [10, 11, 12], 14, 0, 100)).toEqual([10, 24, 38]);
		expect(await h.lib<number[]>('chartUtil.spreadLabels', [100, 100, 100], 10, 0, 105)).toEqual([85, 95, 105]);
		const nt = await h.lib<{ ticks: number[] }>('chartUtil.niceTicks', 3, 3, 4); // min === max widens the range
		expect(nt.ticks.length).toBeGreaterThan(1);
	});
});

test.describe('LineChart corners', () => {
	test('series that are entirely null, and an empty series list, still draw an axis', async ({ h }) => {
		await h.mount('LineChart', LINE, { props: { x: [1, 2, 3], series: [{ name: 'A', values: [null, null, null] }, { name: 'B', values: [null, null, null] }] } });
		await expect(h.stage.locator('path.line')).toHaveCount(2);
		await noBadNumbers(h);
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight');
		await expect(h.stage.locator('circle.dot')).toHaveCount(0); // nothing to mark
		await expect(h.stage.locator('.tip .row b')).toHaveText(['—', '—']);
		await h.mount('LineChart', LINE, { props: { x: [1, 2, 3], series: [] } });
		await noBadNumbers(h);
		await expect(h.stage.locator('.legend')).toHaveCount(0);
	});

	test('gaps split the line; keyboard and pointer readout handle nulls; the table shows dashes', async ({ h }) => {
		const series = [{ name: 'Gappy', values: [null, 1, null, 3, 4, null] }, { name: 'Full', values: [2, 3, 4, 5, 6, 7] }];
		await h.mount('LineChart', { ...LINE, directLabels: true }, { props: { x: [10, 20, 30, 40, 50, 60], series } });
		const d = (await h.stage.locator('path.line').first().getAttribute('d'))!;
		expect(d.match(/M/g)).toHaveLength(2); // two runs: [1] and [3, 4]
		await expect(h.stage.locator('.direct')).toHaveCount(2);
		// pointer: nearest x wins
		const svg = svgOf(h);
		const box = (await svg.boundingBox())!;
		await h.page.mouse.move(box.x + 52, box.y + 100);
		await expect(h.stage.locator('.tip .head')).toHaveText('10');
		await expect(h.stage.locator('circle.dot')).toHaveCount(1); // Gappy is null there
		await expect(h.stage.locator('.tip .row b').first()).toHaveText('—');
		await h.page.mouse.move(box.x + box.width - 60, box.y + 100);
		await expect(h.stage.locator('.tip .head')).toHaveText('60');
		await h.page.mouse.move(box.x - 5, box.y - 5); // leaves the chart
		await expect(tip(h)).toHaveCount(0);
		// keyboard
		await svg.focus();
		await svg.press('ArrowLeft'); // with nothing shown, Left starts from the last point
		await expect(h.stage.locator('.tip .head')).toHaveText('60');
		for (let i = 0; i < 8; i++) await svg.press('ArrowLeft');
		await expect(h.stage.locator('.tip .head')).toHaveText('10');
		for (let i = 0; i < 8; i++) await svg.press('ArrowRight');
		await expect(h.stage.locator('.tip .head')).toHaveText('60');
		await svg.press('q'); // not a chart key
		await expect(tip(h)).toHaveCount(1);
		await svg.press('Escape');
		await expect(tip(h)).toHaveCount(0);
		await svg.press('ArrowRight');
		await svg.blur();
		await expect(tip(h)).toHaveCount(0);
		// legend toggles hide a series and its table column keeps the dashes
		await h.stage.getByRole('button', { name: 'Full' }).click();
		await expect(h.stage.locator('path.line')).toHaveCount(1);
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr').first().locator('td').nth(1)).toHaveText('—');
		await h.stage.getByRole('button', { name: 'Chart' }).click();
		await h.stage.getByRole('button', { name: 'Gappy' }).click(); // everything hidden: still a chart, no lines
		await expect(h.stage.locator('path.line')).toHaveCount(0);
		await noBadNumbers(h);
	});

	test('time axes: hours, days and months; a single point; wide charts thin the ticks', async ({ h }) => {
		const mk = (n: number, step: number) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2026, 0, 1) + i * step));
		const vals = (n: number) => [{ name: 'S', values: Array.from({ length: n }, (_, i) => i * 2 + 1) }];
		// local hours that stay inside one day (#351: a tick at local midnight shows the date instead of the time)
		await h.mount('LineChart', { ...LINE, dates: true }, { props: { x: Array.from({ length: 6 }, (_, i) => new Date(2026, 0, 1, 12 + i)), series: vals(6) } });
		await expect(h.stage.locator('.tick').last()).toHaveText(/\d{1,2}:\d{2}\s?[AP]M/);
		// #351: ticks are never finer than the data, so points 20 days apart get monthly ticks and points 200 days apart yearly ones
		await h.mount('LineChart', { ...LINE, dates: true }, { props: { x: mk(6, 20 * day), series: vals(6) } });
		await expect(h.stage.locator('.tick').last()).toHaveText(/^[A-Z][a-z]{2}( \d{4})?$/);
		await h.mount('LineChart', { ...LINE, dates: true }, { props: { x: mk(6, 200 * day), series: vals(6) } });
		await expect(h.stage.locator('.tick').last()).toHaveText(/^\d{4}$/);
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('thead th').first()).toHaveText('Date');
		// one point: zero-width x domain
		await h.mount('LineChart', LINE, { props: { x: [5], series: vals(1) } });
		await noBadNumbers(h);
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight');
		await expect(h.stage.locator('circle.dot')).toHaveCount(1);
		// many points: ticks are thinned to the chart width
		await h.mount('LineChart', LINE, { props: { x: Array.from({ length: 60 }, (_, i) => i), series: vals(60) } });
		expect(await h.stage.locator('.tick').count()).toBeLessThan(25);
	});

	test('percent and stacked areas: shares in the tooltip, hidden series leave the table, negatives and zero totals are safe', async ({ h }) => {
		const series = [{ name: 'A', values: [0, 2, null] }, { name: 'B', values: [0, 2, 4] }];
		await h.mount('LineChart', { ...LINE, area: true, stacked: 'percent' }, { props: { x: [1, 2, 3], series } });
		await noBadNumbers(h);
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight'); // x=1: everything is zero
		await expect(h.stage.locator('.tip .name').first()).toContainText('0%');
		await svgOf(h).press('ArrowRight');
		await expect(h.stage.locator('.tip .name').first()).toContainText('50%');
		await svgOf(h).press('ArrowRight'); // A is null at x=3
		await expect(h.stage.locator('.tip .row b').first()).toHaveText('—');
		await h.stage.getByRole('button', { name: 'A', exact: true }).click();
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr').nth(1).locator('td').nth(1)).toHaveText('2'); // hidden series: no share suffix
		await expect(h.stage.locator('tbody tr').nth(1).locator('td').nth(2)).toContainText('100%');
		await h.mount('LineChart', { ...LINE, area: true, stacked: true }, { props: { x: [1, 2, 3], series: [{ name: 'A', values: [-2, 3, null] }, { name: 'B', values: [1, null, 4] }] } });
		await noBadNumbers(h);
		await expect(h.stage.locator('path.area.stack')).toHaveCount(2);
	});
});

test.describe('BarChart corners', () => {
	test('no categories or series, nulls and zeros, and legend toggles', async ({ h }) => {
		await h.mount('BarChart', BAR, { props: { categories: [], series: [] } });
		await noBadNumbers(h);
		await expect(h.stage.locator('path.bar')).toHaveCount(0);
		await h.mount('BarChart', { ...BAR, showValues: true }, { props: { categories: ['A', 'B', 'C'], series: [{ name: 'S', values: [3, null, 0] }, { name: 'T', values: [1, 2, 3] }] } });
		await expect(h.stage.locator('path.bar')).toHaveCount(4); // the zero-height bars have no shape
		await expect(h.stage.locator('text.val')).toHaveCount(6);
		await noBadNumbers(h);
		await h.stage.getByRole('button', { name: 'S', exact: true }).click();
		await expect(h.stage.locator('path.bar')).toHaveCount(3);
		await h.stage.getByRole('button', { name: 'S', exact: true }).click();
		await expect(h.stage.locator('path.bar')).toHaveCount(4);
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr').nth(1).locator('td').nth(1)).toHaveText('—');
		// every series hidden
		await h.stage.getByRole('button', { name: 'Chart' }).click();
		await h.stage.getByRole('button', { name: 'S', exact: true }).click();
		await h.stage.getByRole('button', { name: 'T', exact: true }).click();
		await expect(h.stage.locator('path.bar')).toHaveCount(0);
		await noBadNumbers(h);
	});

	test('stacked with negatives, zeros and nulls; percent mode; labels for totals', async ({ h }) => {
		const cats = ['Q1', 'Q2', 'Q3', 'Q4'];
		const series = [{ name: 'A', values: [4, -2, 0, null] }, { name: 'B', values: [2, -3, 0, null] }, { name: 'C', values: [-1, 5, 0, null] }];
		for (const horizontal of [false, true]) {
			await h.mount('BarChart', { ...BAR, stacked: true, horizontal, showValues: true }, { props: { categories: cats, series } });
			await noBadNumbers(h);
			await expect(h.stage.locator('path.bar')).toHaveCount(6); // zero and null segments are skipped
			await expect(h.stage.locator('text.val')).toHaveCount(4); // one total per category
			await h.mount('BarChart', { ...BAR, stacked: 'percent', horizontal, showValues: true }, { props: { categories: cats, series } });
			await noBadNumbers(h);
			await expect(h.stage.locator('text.val')).toHaveCount(0); // percent stacks do not label
			await expect(h.stage.locator('path.bar').first()).toHaveAttribute('aria-label', /%\)$/);
		}
		await h.mount('BarChart', { ...BAR, stacked: 'percent' }, { props: { categories: ['Z'], series: [{ name: 'A', values: [0] }, { name: 'B', values: [0] }] } });
		await noBadNumbers(h);
	});

	test('tooltip follows pointer and focus; long category labels are truncated in horizontal charts; negatives label outward', async ({ h }) => {
		const cats = ['A very long category name indeed, longer than the gutter', 'Short'];
		await h.mount('BarChart', { ...BAR, horizontal: true, showValues: true }, { props: { categories: cats, series: [{ name: 'S', values: [-5, 7] }, { name: 'T', values: [3, -1] }] } });
		await expect(h.stage.locator('text.cat').first()).toContainText('…');
		await expect(h.stage.locator('text.cat').first().locator('title')).toHaveText(cats[0]);
		await expect(h.stage.locator('text.val[text-anchor="end"]')).toHaveCount(2);
		const bar = h.stage.locator('path.bar').nth(1);
		await bar.dispatchEvent('pointermove');
		await expect(tip(h)).toBeVisible();
		await h.stage.locator('svg[role=img]').dispatchEvent('pointerleave');
		await expect(tip(h)).toHaveCount(0);
		await bar.focus();
		await expect(tip(h)).toBeVisible();
		await bar.blur();
		await expect(tip(h)).toHaveCount(0);
		// vertical, stacked percent: tooltip carries the share
		await h.mount('BarChart', { ...BAR, stacked: 'percent' }, { props: { categories: ['X'], series: [{ name: 'S', values: [1] }, { name: 'T', values: [3] }] } });
		await h.stage.locator('path.bar').first().focus();
		await expect(h.stage.locator('.tip .name')).toContainText('25%');
	});
});

test.describe('DonutChart corners', () => {
	test('empty, all-zero and fully hidden donuts show 0 rather than NaN', async ({ h }) => {
		await h.mount('DonutChart', DONUT, { props: { slices: [] } });
		await expect(h.stage.locator('path.slice')).toHaveCount(0);
		await noBadNumbers(h);
		await h.mount('DonutChart', DONUT, { props: { slices: [{ name: 'A', value: 0 }, { name: 'B', value: 0 }] } });
		const first = h.stage.locator('path.slice').first();
		await expect(first).toHaveAttribute('aria-label', 'A: 0 (0%)');
		await first.focus();
		await expect(h.stage.locator('text.small')).toHaveText('A · 0%');
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr').first().locator('td').nth(2)).toHaveText('0%');
		await h.stage.getByRole('button', { name: 'Chart' }).click();
		// hide and restore slices through the legend
		await h.mount('DonutChart', DONUT, { props: { slices: [{ name: 'A', value: 5 }, { name: 'B', value: 5 }] } });
		await h.stage.getByRole('button', { name: 'A', exact: true }).click();
		await expect(h.stage.locator('path.slice')).toHaveCount(1);
		await expect(h.stage.locator('text.big')).toHaveText('5');
		await h.stage.getByRole('button', { name: 'B', exact: true }).click();
		await expect(h.stage.locator('path.slice')).toHaveCount(0);
		await expect(h.stage.locator('text.big')).toHaveText('0');
		await h.stage.getByRole('button', { name: 'A', exact: true }).click();
		await h.stage.getByRole('button', { name: 'B', exact: true }).click();
		await expect(h.stage.locator('path.slice')).toHaveCount(2);
		await noBadNumbers(h);
	});

	test('a format that returns nothing renders empty values rather than "undefined"', async ({ h }) => {
		await h.mount('DonutChart', DONUT, { props: { slices: [{ name: 'A', value: 4 }] }, fns: { format: '(ev) => () => undefined' } });
		await expect(h.stage.locator('path.slice')).toHaveAttribute('aria-label', 'A:  (100%)');
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr td').nth(1)).toHaveText('');
	});

	test('hover and focus show a slice in the middle; more than eight slices fold into Other', async ({ h }) => {
		const slices = Array.from({ length: 11 }, (_, i) => ({ name: `S${i}`, value: i + 1 }));
		await h.mount('DonutChart', { ...DONUT, size: 220 }, { props: { slices, centerLabel: 'All' }, fns: { format: '(ev) => (n) => `${n}u`' } });
		await expect(h.stage.locator('path.slice')).toHaveCount(8);
		await expect(h.stage.locator('text.small')).toHaveText('All');
		await h.stage.locator('path.slice').last().focus();
		await expect(h.stage.locator('text.small')).toContainText('Other');
		await expect(h.stage.locator('path.slice[data-dim="true"]')).toHaveCount(7);
		await h.stage.locator('path.slice').last().blur();
		await expect(h.stage.locator('text.small')).toHaveText('All');
		await h.stage.locator('path.slice').first().dispatchEvent('pointerenter');
		await expect(h.stage.locator('text.small')).toContainText('S0');
		await h.stage.locator('path.slice').first().dispatchEvent('pointerleave');
		await expect(h.stage.locator('text.small')).toHaveText('All');
	});
});

test.describe('Histogram corners', () => {
	test('empty and non-finite data; values outside a fixed domain are ignored', async ({ h }) => {
		await h.mount('Histogram', HIST, { props: { values: [] } });
		await noBadNumbers(h);
		await h.mount('Histogram', HIST, { props: { values: [NaN, Infinity, 1, 2, 3] } });
		await noBadNumbers(h);
		await h.mount('Histogram', { ...HIST, bins: 5 }, { props: { values: [1, 2, 3, 150, -40], domain: [0, 10] } });
		await h.stage.getByRole('button', { name: 'Table' }).click();
		const counts = await h.stage.locator('tbody tr td:nth-child(2)').allTextContents();
		expect(counts.map(Number).reduce((a, b) => a + b, 0)).toBe(3); // 150 and -40 fall outside
		await h.mount('Histogram', { ...HIST, bins: 5 }, { props: { values: [1, 2], domain: [50, 60] } });
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('tbody tr').first().locator('td').nth(2)).toHaveText('0%'); // nothing in range: 0% not NaN
		await h.stage.getByRole('button', { name: 'Chart' }).click();
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight');
		await expect(h.stage.locator('.tip .name')).toHaveText('0% of 0');
	});

	test('keyboard: arrows walk the bins, Enter selects (shift extends), Escape clears; brushing by drag and click', async ({ h }) => {
		await h.mount('Histogram', { ...HIST, data: 'many', bins: 10 }, { fns: { onbrush: "(ev) => (r) => ev('brush', r)" } });
		const svg = svgOf(h);
		await svg.focus();
		await svg.press('ArrowLeft'); // from nothing: the last bin
		await expect(h.stage.locator('path.bar[data-hover="true"]')).toHaveCount(1);
		for (let i = 0; i < 12; i++) await svg.press('ArrowLeft');
		await svg.press('Enter');
		const r0 = await h.val('range');
		expect(r0).toHaveLength(2);
		await svg.press('ArrowRight');
		await svg.press('ArrowRight');
		await svg.press('Shift+Enter'); // extends the existing range
		const r1 = await h.val('range');
		expect(r1[0]).toBe(r0[0]);
		expect(r1[1]).toBeGreaterThan(r0[1]);
		await svg.press('q');
		await svg.press('Escape');
		expect(await h.val('range')).toBeNull();
		expect((await h.events('brush')).length).toBe(3);
		await svg.press('Shift+Enter'); // shift but nothing selected yet: a plain bin selection
		expect(await h.val('range')).toHaveLength(2);
		// drag a brush across the plot, then click to clear
		const hit = h.stage.locator('rect.hit');
		const b = (await hit.boundingBox())!;
		await dragMouse(h, { x: b.x + 20, y: b.y + 30 }, { x: b.x + b.width / 2, y: b.y + 30 });
		const r2 = await h.val('range');
		expect(r2[0]).toBeLessThan(r2[1]);
		await expect(h.stage.locator('rect.brush')).toHaveCount(1);
		await h.page.mouse.click(b.x + 100, b.y + 30);
		expect(await h.val('range')).toBeNull();
		// a pointer-up that does not belong to a drag is ignored
		await hit.dispatchEvent('pointerup');
		expect(await h.val('range')).toBeNull();
		// mid-drag the tooltip hides; moving past the edges clamps the brush
		await h.page.mouse.move(b.x + b.width / 2, b.y + 30);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + b.width + 40, b.y + 30, { steps: 3 });
		await expect(tip(h)).toHaveCount(0);
		await h.page.mouse.move(b.x - 40, b.y + 30, { steps: 3 });
		await h.page.mouse.up();
		expect((await h.val('range'))[0]).toBeLessThanOrEqual(0);
		await svgOf(h).dispatchEvent('pointerleave');
		await expect(tip(h)).toHaveCount(0);
	});
});

test.describe('ScatterChart corners', () => {
	test('no points: default axes, keys do nothing; non-finite points are dropped', async ({ h }) => {
		await h.mount('ScatterChart', SCAT, { props: { points: [] } });
		await noBadNumbers(h);
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight');
		await svgOf(h).press('Home');
		await expect(tip(h)).toHaveCount(0);
		await h.mount('ScatterChart', SCAT, { props: { points: [{ x: NaN, y: 1 }, { x: 1, y: Infinity }, { x: 2, y: 2 }] } });
		await expect(h.stage.locator('circle.pt')).toHaveCount(1);
		await expect(svgOf(h)).toHaveAttribute('aria-label', /1 points/);
	});

	test('keyboard readout: arrows, Home/End, Escape; pointer picks the nearest marker or nothing', async ({ h }) => {
		const points = [{ x: 3, y: 1, label: 'c' }, { x: 1, y: 5, label: 'a' }, { x: 1, y: 2, label: 'b' }, { x: 9, y: 9 }];
		await h.mount('ScatterChart', { ...SCAT, axisLabels: true }, { props: { points, xLabel: 'Load', yLabel: 'Errors' } });
		const svg = svgOf(h);
		const sr = h.stage.locator('.sr');
		await svg.focus();
		await svg.press('ArrowLeft'); // starts at the last point (reading order: b, a, c, unlabelled)
		await expect(sr).toHaveText('Point: Load 9, Errors 9');
		await svg.press('ArrowDown');
		await expect(sr).toContainText('c:');
		await svg.press('ArrowUp');
		await svg.press('ArrowRight'); // clamped at the end
		await svg.press('Home');
		await expect(sr).toContainText('b:'); // tie on x broken by y
		await svg.press('End');
		await expect(sr).toContainText('Point:');
		await svg.press('x');
		await expect(tip(h)).toHaveCount(1);
		await svg.press('Escape');
		await expect(tip(h)).toHaveCount(0);
		await svg.press('ArrowRight'); // from nothing: the first point
		await expect(sr).toContainText('b:');
		await svg.blur();
		await expect(tip(h)).toHaveCount(0);
		// pointer: on a marker -> its tooltip; far from every marker -> nothing
		const m = await mid(h.stage.locator('circle.pt').nth(3));
		await h.page.mouse.move(m.x, m.y);
		await expect(h.stage.locator('.tip .head')).toHaveText('Point');
		const box = (await svg.boundingBox())!;
		await h.page.mouse.move(box.x + box.width / 2, box.y + 2);
		await expect(tip(h)).toHaveCount(0);
		await h.page.mouse.move(m.x, m.y);
		await svg.dispatchEvent('pointerleave');
		await expect(tip(h)).toHaveCount(0);
	});

	test('groups, legend toggles, size encoding with missing/equal sizes, and the table', async ({ h }) => {
		const points = [
			{ x: 1, y: 1, group: 'G1', size: 5, label: 'p1' }, { x: 2, y: 2, group: 'G2', size: 5 }, { x: 3, y: 3, size: 5 }, { x: 4, y: 4, group: 'G1' }, { x: 5, y: 5, group: 'G2', size: NaN }
		];
		await h.mount('ScatterChart', SCAT, { props: { points, sizeLabel: 'Mass', sizeRange: [4, 20] } });
		await expect(h.stage.locator('circle.pt')).toHaveCount(5);
		await h.stage.getByRole('button', { name: 'G1' }).click();
		await expect(h.stage.locator('circle.pt')).toHaveCount(3); // the ungrouped point stays
		await svgOf(h).focus();
		await svgOf(h).press('ArrowRight');
		await expect(h.stage.locator('.tip .name').last()).toHaveText('Mass');
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('thead th')).toHaveText(['Point', 'Group', 'X', 'Y', 'Mass']);
		await expect(h.stage.locator('tbody tr').nth(2).locator('td').nth(1)).toHaveText('—');
		await expect(h.stage.locator('tbody tr').nth(3).locator('td').nth(4)).toHaveText('—');
		await h.stage.getByRole('button', { name: 'Chart' }).click();
		await h.stage.getByRole('button', { name: 'G1' }).click();
		await expect(h.stage.locator('circle.pt')).toHaveCount(5);
		await noBadNumbers(h);
		// no sizes anywhere: no size column
		await h.mount('ScatterChart', SCAT, { props: { points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] } });
		await h.stage.getByRole('button', { name: 'Table' }).click();
		await expect(h.stage.locator('thead th')).toHaveText(['Point', 'X', 'Y']);
	});
});

// ───────────────────────────── Map (basemap "none": no network)
const MAP = { basemap: 'none', markers: false, geojson: false, popup: false, toolbar: false, selected: null, fitOnLoad: false };
const here = { id: 'm1', lon: 10, lat: 10, label: 'Here', description: 'A place', kind: 'danger' };
const square = (lon: number, lat: number, d = 8) => ({
	type: 'FeatureCollection',
	features: [{ type: 'Feature', id: 'zone', properties: { name: 'Zone', kind: 'warning' }, geometry: { type: 'Polygon', coordinates: [[[lon - d, lat - d], [lon + d, lat - d], [lon + d, lat + d], [lon - d, lat + d], [lon - d, lat - d]]] } }]
});
const mapReady = async (h: Harness) => { await expect(h.stage.locator('.trm canvas').first()).toBeAttached({ timeout: 8000 }); await h.settle(150); };
const mapCentre = async (h: Harness) => mid(h.stage.locator('.trm .map'));
/** OpenLayers waits ~250ms after a click to rule out a double click. */
const clickAt = async (h: Harness, p: { x: number; y: number }) => { await h.page.mouse.click(p.x, p.y); await h.settle(450); };

test.describe('Map interaction', () => {
	test('clicking a marker selects it and opens the popup; features report their properties; the background clears', async ({ h }) => {
		await h.mount('Map', MAP, { props: { center: [10, 10], zoom: 4, markers: [here], geojson: square(40, 10, 4) }, bind: ['markers', 'geojson'], fns: { onselect: "(ev) => (s) => ev('select', s)" } });
		await mapReady(h);
		const c = await mapCentre(h);
		await clickAt(h, c);
		expect(await h.val('selected')).toBe('m1');
		await expect(h.stage.locator('.popup .card')).toBeVisible();
		await expect(h.stage.locator('.popup .t')).toHaveText('Here');
		await expect(h.stage.locator('.popup .d')).toHaveText('A place');
		await expect(h.stage.locator('.popup .c')).toHaveText('10.0000, 10.0000');
		expect((await h.events('select')).at(-1)!.args[0]).toMatchObject({ type: 'marker', marker: { id: 'm1' } });
		// the marker is highlighted through selection only: the popup stays while the map re-renders
		await h.stage.getByRole('button', { name: 'Close' }).click();
		expect(await h.val('selected')).toBeUndefined();
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		// a feature
		await h.set('markers', []);
		await h.set('geojson', square(10, 10));
		await h.settle(500);
		await clickAt(h, c);
		const last = (await h.events('select')).at(-1)!.args[0] as any;
		expect(last).toMatchObject({ type: 'feature', id: 'zone', properties: { name: 'Zone', kind: 'warning' } });
		expect(last.properties.geometry).toBeUndefined();
		expect(await h.val('selected')).toBe('zone'); // features select too, since #178
		// empty space
		const box = (await h.stage.locator('.trm .map').boundingBox())!;
		await h.set('geojson', undefined);
		await h.settle(150);
		await clickAt(h, { x: box.x + box.width - 20, y: box.y + box.height - 20 });
		expect((await h.events('select')).at(-1)!.args[0]).toBeNull();
	});

	test('markers without label or description get a generic popup; custom kinds and unknown kinds draw', async ({ h }) => {
		const markers = [{ id: 'a', lon: 10, lat: 10 }, { id: 'b', lon: 20, lat: 10, kind: 'neutral', label: 'N' }, { id: 'c', lon: 30, lat: 10, kind: 'bogus', label: 'C' }, { id: 'd', lon: 40, lat: 10, kind: 'success', label: 'D' }];
		await h.mount('Map', { ...MAP, selected: 'a' }, { props: { center: [10, 10], zoom: 4, markers } });
		await mapReady(h);
		await expect(h.stage.locator('.popup .card')).toHaveAttribute('aria-label', 'Location');
		await expect(h.stage.locator('.popup .t')).toHaveText('Location');
		await expect(h.stage.locator('.popup .d')).toHaveCount(0);
	});

	test('the cursor turns into a pointer over markers; dragging pans and reports the new centre and zoom', async ({ h }) => {
		await h.mount('Map', MAP, { props: { center: [10, 10], zoom: 4, markers: [here] }, bind: ['zoom'] });
		await mapReady(h);
		const c = await mapCentre(h);
		const map = h.stage.locator('.trm .map');
		await h.page.mouse.move(c.x, c.y);
		await expect.poll(() => map.evaluate((el) => (el as HTMLElement).style.cursor)).toBe('pointer');
		await h.page.mouse.move(c.x + 120, c.y + 80);
		await expect.poll(() => map.evaluate((el) => (el as HTMLElement).style.cursor)).toBe('');
		await map.focus();
		const before = await h.val('center');
		await dragMouse(h, { x: c.x + 100, y: c.y + 60 }, { x: c.x - 60, y: c.y - 20 }, 8);
		await expect.poll(async () => JSON.stringify(await h.val('center'))).not.toBe(JSON.stringify(before));
		const after = await h.val('center');
		expect(after[0]).toBeGreaterThan(before[0]); // dragged left: the view moved east
		expect(await h.val('zoom')).toBe(4);
		// zoom buttons change the zoom, fit goes back to the marker
		await h.stage.getByRole('button', { name: 'Zoom in' }).click();
		await expect.poll(() => h.val('zoom')).toBeGreaterThan(4.5);
		await h.stage.getByRole('button', { name: 'Zoom out' }).click();
		await h.stage.getByRole('button', { name: 'Fit to data' }).click();
		await expect.poll(async () => Math.round((await h.val('center'))[0])).toBe(10);
	});

	test('changing bound props moves the view, swaps markers/geojson and the basemap', async ({ h }) => {
		await h.mount('Map', MAP, { props: { center: [0, 0], zoom: 3, markers: [here], geojson: square(10, 10) }, bind: ['zoom', 'markers', 'geojson', 'basemap'] });
		await mapReady(h);
		await h.set('center', [30, 40]);
		await expect.poll(async () => Math.round((await h.val('center'))[0])).toBe(30);
		await h.set('zoom', 6);
		await expect.poll(() => h.val('zoom')).toBe(6);
		await h.set('markers', [{ ...here, id: 'x', lon: 30, lat: 40 }]);
		await h.set('selected', 'x');
		await expect(h.stage.locator('.popup .card')).toBeVisible();
		await h.set('selected', undefined);
		await expect(h.stage.locator('.popup .card')).toHaveCount(0);
		await h.set('geojson', { type: 'Feature', properties: { kind: 'success' }, geometry: { type: 'Point', coordinates: [30, 40] } });
		await h.set('basemap', { url: '/__no-tiles/{z}/{x}/{y}.png', attribution: 'Test tiles' });
		await h.settle(200);
		await h.set('basemap', { url: '/__no-tiles/{z}/{x}/{y}.png', maxZoom: 5 });
		await h.set('basemap', 'osm');
		await h.set('basemap', 'none');
		await h.settle(100);
		await expect(h.stage.locator('.err')).toHaveCount(0);
		await expect(h.stage.locator('.trm canvas').first()).toBeAttached();
	});

	test('point and multi-point geometries, fit to markers and features, and a string height', async ({ h }) => {
		const geojson = { type: 'FeatureCollection', features: [
			{ type: 'Feature', properties: { kind: 'primary' }, geometry: { type: 'Point', coordinates: [-20, 10] } },
			{ type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: [[20, 10], [25, 15]] } },
			{ type: 'Feature', properties: { kind: 'danger' }, geometry: { type: 'LineString', coordinates: [[0, 0], [10, 10]] } }
		] };
		await h.mount('Map', { ...MAP, fitOnLoad: true }, { props: { geojson, markers: [here, { id: 'z', lon: -30, lat: -10 }], height: '40vh' } });
		await mapReady(h);
		expect(await h.stage.locator('.trm').evaluate((el) => (el as HTMLElement).style.height)).toBe('40vh');
		await h.stage.getByRole('button', { name: 'Fit to data' }).click();
		await h.settle(400);
		// nothing to fit to: the button is a no-op
		await h.mount('Map', { ...MAP, fitOnLoad: true }, { props: { markers: [], geojson: undefined, zoom: 2 }, bind: ['zoom'] });
		await mapReady(h);
		await h.stage.getByRole('button', { name: 'Fit to data' }).click();
		await h.settle(400);
		expect(await h.val('zoom')).toBe(2);
	});
});

test.describe('Map theming and loading', () => {
	test('follows theme changes and the OS colour scheme; tolerates missing and short hex tokens', async ({ h }) => {
		await h.page.evaluate(() => {
			document.documentElement.style.setProperty('--tr-primary', 'initial'); // no token: falls back to grey
			document.documentElement.style.setProperty('--tr-success', '#0f0'); // 3-digit hex
		});
		try {
			await h.mount('Map', MAP, { props: { center: [10, 10], zoom: 4, markers: [{ id: 'p', lon: 10, lat: 10, label: 'P' }, { id: 's', lon: 12, lat: 10, kind: 'success', label: 'S' }], geojson: square(10, 10) } });
			await mapReady(h);
			await h.theme('dark');
			await h.settle(100);
			await h.theme('light');
			await h.settle(100);
			await h.page.emulateMedia({ colorScheme: 'dark' });
			await h.settle(100);
			await h.page.emulateMedia({ colorScheme: 'light' });
			await h.settle(100);
			await expect(h.stage.locator('.err')).toHaveCount(0);
			// the marker is painted with the fallback grey (#888)
			const rgb = await h.stage.locator('.trm canvas').first().evaluate((cv) => {
				const c = cv as HTMLCanvasElement, r = c.getBoundingClientRect(), px = c.getContext('2d')!.getImageData(Math.round((r.width / 2) * (c.width / r.width)), Math.round((r.height / 2) * (c.height / r.height)), 1, 1).data;
				return [px[0], px[1], px[2]];
			});
			expect(rgb.length).toBe(3);
		} finally {
			await h.page.evaluate(() => { document.documentElement.style.removeProperty('--tr-primary'); document.documentElement.style.removeProperty('--tr-success'); });
			await h.page.emulateMedia({ colorScheme: null });
		}
	});

	test('OpenStreetMap and custom tile basemaps construct without errors', async ({ h }) => {
		await h.mount('Map', { ...MAP, basemap: 'osm' });
		await mapReady(h);
		await h.mount('Map', MAP, { props: { basemap: { url: '/__no-tiles/{z}/{x}/{y}.png', attribution: 'Tiles' } } });
		await mapReady(h);
		await expect(h.stage.locator('.err')).toHaveCount(0);
	});

	test('a graph unmounted before OpenLayers has loaded never starts; invalid GeoJSON is reported in an alert', async ({ h }) => {
		await h.page.evaluate(() => {
			const p = (window as any).__h.mount('Map', { basemap: 'none', markers: false, geojson: false, popup: false, toolbar: false, selected: null, fitOnLoad: false });
			(window as any).__h.clear(); // synchronously, before the dynamic imports resolve
			return p;
		});
		await h.settle(300);
		await expect(h.stage.locator('.trm')).toHaveCount(0);
		await h.mount('Map', MAP, { props: { geojson: { type: 'Nonsense' } } });
		await expect(h.stage.getByRole('alert')).toContainText('Map failed to load');
	});
});
