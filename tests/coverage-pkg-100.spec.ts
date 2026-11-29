import { test, expect, type Harness } from './fixtures';
import type { Locator } from '@playwright/test';

/**
 * The last behaviours of the add-on packages (charts, graph, map) that the other specs left untested: layout and routing
 * corners reached through odd input, defaults of the bindable props, keyboard traversal across the viewport, a connection
 * preview whose source disappears, theme tokens written as short hex, and a non-Error load failure.
 */
type N = { id: string; x: number; y: number; label: string; [k: string]: unknown };
type E = { id: string; from: string; to: string; [k: string]: unknown };

const call = (h: Harness, method: string, ...args: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [method, args] as const);
const mid = async (l: Locator) => { const b = (await l.boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const nodeBox = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`);
const node = (id: string, x: number, y: number): N => ({ id, label: id.toUpperCase(), x, y });

// ───────────────────────────── pure layout and routing
test.describe('layout and routing corners', () => {
	test('autoLayout: a node whose predecessors sit in a later layer (cycle) is ordered last, and the holes a cycle leaves are skipped', async ({ h }) => {
		// z -> d is an ordinary edge; the a <-> b cycle gives `a` layer 1 and `b` layer 2 while z/d use layers 0/1
		const nodes = ['z', 'd', 'b', 'a'].map((id) => node(id, 0, 0));
		const edges = [{ id: '1', from: 'z', to: 'd' }, { id: '2', from: 'a', to: 'b' }, { id: '3', from: 'b', to: 'a' }];
		const out = await h.lib<N[]>('graphLayout.autoLayout', nodes, edges);
		const at = (id: string) => out.find((n) => n.id === id)!;
		expect(at('d').x).toBe(at('a').x); // same layer
		expect(at('d').y).toBeLessThan(at('a').y); // `d` has an ordered parent, `a`'s only parent is not placed yet: it goes last
		for (const n of out) expect(Number.isFinite(n.x + n.y)).toBe(true);
		// layer 0 is empty here (a hole in the column list): the other layers still line up left to right
		const pair = await h.lib<N[]>('graphLayout.autoLayout', ['b', 'a'].map((id) => node(id, 0, 0)), [{ id: '1', from: 'a', to: 'b' }, { id: '2', from: 'b', to: 'a' }]);
		expect(pair).toHaveLength(2);
		expect(pair.find((n) => n.id === 'b')!.x).toBeLessThan(pair.find((n) => n.id === 'a')!.x); // the walk starts at the first node, `b`: a -> b is the back-edge
	});

	test('forceLayout: a lone node with no gravity stays put; a tiny spacing still separates coincident starts', async ({ h }) => {
		const one = await h.lib<N[]>('graphLayout.forceLayout', [node('a', 5, 5)], [], { gravity: 0 });
		expect(one).toEqual([expect.objectContaining({ x: 0, y: 0 })]); // nothing pushes it: the bounding box is the node itself
		const mk = (n: number) => Array.from({ length: n }, (_, i) => node(`n${i}`, 0, 0));
		const out = await h.lib<N[]>('graphLayout.forceLayout', mk(4), [{ id: 'e', from: 'n0', to: 'n1' }], { spacing: 0.001, iterations: 5 });
		expect(out).toHaveLength(4);
		for (const p of out) expect(Number.isFinite(p.x + p.y)).toBe(true);
		expect(new Set(out.map((p) => `${p.x},${p.y}`)).size).toBe(4);
	});

	test('radialLayout: a self loop is not an incoming edge, so the node still qualifies as the root', async ({ h }) => {
		const nodes = ['r0', 'r1', 'r2'].map((id) => node(id, 0, 0));
		const plain = await h.lib<N[]>('graphLayout.radialLayout', nodes, [{ id: 'a', from: 'r0', to: 'r1' }, { id: 'b', from: 'r0', to: 'r2' }]);
		const looped = await h.lib<N[]>('graphLayout.radialLayout', nodes, [{ id: 'loop', from: 'r0', to: 'r0' }, { id: 'a', from: 'r0', to: 'r1' }, { id: 'b', from: 'r0', to: 'r2' }]);
		expect(looped).toEqual(plain);
	});

	test('non-finite coordinates put the midpoint at the last point, and avoid falls back to the orthogonal route', async ({ h }) => {
		const route = (type: string, a: unknown, b: unknown) => h.lib<{ d: string; mid: { x: number; y: number } }>('routing.routeEdge', type, a, b, [{ x: 100, y: 100, w: 50, h: 50 }]);
		const b = { x: 500, y: 50, side: 'left' };
		const step = await route('step', { x: NaN, y: 0, side: 'right' }, b);
		expect(step.mid).toMatchObject({ x: 500, y: 50 }); // no distance can be walked: the last point
		// each coordinate of either anchor that is not a number makes the grid search give up
		for (const a of [{ x: NaN, y: 0, side: 'right' }, { x: 0, y: NaN, side: 'right' }]) {
			const r = await route('avoid', a, b);
			expect(r.d).toMatch(/^M/);
			expect(r.mid).toMatchObject({ x: 500, y: 50 });
		}
		for (const to of [{ x: NaN, y: 50, side: 'left' }, { x: 500, y: NaN, side: 'left' }]) {
			const r = await route('avoid', { x: 0, y: 0, side: 'right' }, to);
			expect(r.d).toMatch(/^M/);
		}
	});
});

// ───────────────────────────── charts
test.describe('chart corners', () => {
	test('a scatter point that vanishes while it is active (its group is hidden by the legend) leaves no tooltip', async ({ h }) => {
		const points = [{ x: 1, y: 1, group: 'A' }, { x: 2, y: 2, group: 'A' }, { x: 3, y: 3, group: 'A' }, { x: 9, y: 9, group: 'B' }];
		await h.mount('ScatterChart', { points: 1, groups: 0, size: false, labels: false, axisLabels: false, title: false }, { props: { points } });
		const svg = h.stage.locator('svg[role=group]');
		await svg.focus();
		await svg.press('End');
		await expect(h.stage.locator('.tip')).toHaveCount(1);
		// a click event leaves the focus (and so the active index, 3) where it is while the visible list shrinks to one point
		await h.stage.getByRole('button', { name: 'B', exact: true }).dispatchEvent('click');
		await expect(h.stage.locator('circle.pt')).toHaveCount(3);
		await expect(h.stage.locator('.tip')).toHaveCount(0);
		await expect(h.stage.locator('circle.focus')).toHaveCount(0);
		await expect(h.stage.locator('.sr')).toHaveText('');
	});

	test('a Sparkline whose label is null announces just the values', async ({ h }) => {
		await h.mount('Sparkline', { values: 'trend' }, { props: { label: null } });
		await expect(h.stage.locator('svg')).toHaveAttribute('aria-label', ': 1, 3, 2, 5, 8');
	});
});

// ───────────────────────────── Graph
test.describe('Graph defaults and keyboard', () => {
	test('without nodes, edges and selection props the graph starts empty and is fully usable', async ({ h }) => {
		await h.mount('Graph', {}, { omit: ['nodes', 'edges', 'selected'] });
		await expect(h.stage.locator('.trg')).toBeVisible();
		await expect(h.stage.locator('.node')).toHaveCount(0);
		await expect(h.stage.locator('path.line')).toHaveCount(0);
		await h.stage.locator('.trg').focus();
		await h.page.keyboard.press('Delete');
		await h.page.keyboard.press('0');
		await h.stage.getByRole('button', { name: 'Auto layout' }).click();
		expect(await call(h, 'zoomTo', 'nope')).toBe(false);
	});

	test('connecting a pair that already has an edge without explicit ports adds nothing', async ({ h }) => {
		await h.mount('Graph', { editable: true, connectable: true, ports: false }, { fns: { onconnect: "(ev) => (e) => ev('connect', e)" } });
		const before = ((await h.val('edges')) as E[]).length;
		expect(((await h.val('edges')) as E[]).find((e) => e.id === 'e1')).toMatchObject({ from: 'a', to: 'b' }); // e1 names no ports
		const a = await mid(h.stage.locator('.node[data-id="a"] .port[data-side="right"]'));
		const b = await mid(h.stage.locator('.port[data-port-in="b"]'));
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x, b.y, { steps: 5 });
		await expect(h.stage.locator('.port[data-port-in="b"]')).toHaveAttribute('data-hot', 'true');
		await h.page.mouse.up();
		await expect(h.stage.locator('path.temp')).toHaveCount(0);
		expect(((await h.val('edges')) as E[]).length).toBe(before);
		expect(await h.events('connect')).toHaveLength(0);
	});

	test('deleting the source node while a connection is being dragged removes the preview line', async ({ h }) => {
		await h.mount('Graph', { editable: true, connectable: true, ports: false });
		await nodeBox(h, 'c').click(); // selected and focused, so Delete reaches the graph
		const p = await mid(h.stage.locator('.node[data-id="c"] .port[data-side="right"]'));
		await h.page.mouse.move(p.x, p.y);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x + 60, p.y + 60, { steps: 4 });
		await expect(h.stage.locator('path.temp')).toHaveCount(1);
		await h.page.keyboard.press('Delete');
		await expect(nodeBox(h, 'c')).toHaveCount(0);
		await expect(h.stage.locator('path.temp')).toHaveCount(0);
		await h.page.mouse.move(p.x + 80, p.y + 80, { steps: 2 });
		await h.page.mouse.up();
		expect(((await h.val('nodes')) as N[]).map((n) => n.id)).not.toContain('c');
	});

	test('a pointer event that lands in the same tick the minimap is switched off is ignored', async ({ h }) => {
		await h.mount('Graph', { minimap: true }, { bind: ['minimap'] });
		await expect(h.stage.locator('.minimap svg')).toHaveCount(1);
		const before = await h.stage.locator('.viewport').evaluate((el) => (el as HTMLElement).style.transform);
		// the prop changes and the event is dispatched before Svelte has flushed the removal of the old minimap
		await h.page.evaluate(() => {
			const svg = document.querySelector('.minimap svg')!;
			(window as any).__h.set('minimap', false);
			svg.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 1, clientX: 5, clientY: 5, bubbles: true }));
		});
		await expect(h.stage.locator('.minimap')).toHaveCount(0);
		expect(await h.stage.locator('.viewport').evaluate((el) => (el as HTMLElement).style.transform)).toBe(before); // the stray event panned nothing
	});

	test('read-only arrows skip a node sitting exactly on the current one', async ({ h }) => {
		const nodes = [node('a', 0, 0), node('twin', 0, 0), node('far', 400, 0)];
		await h.mount('Graph', { editable: false }, { props: { nodes, edges: [], fitOnMount: false } });
		await nodeBox(h, 'far').click();
		await h.page.keyboard.press('ArrowLeft'); // one of the two stacked nodes
		const first = (await h.val('selected'))[0];
		expect(['a', 'twin']).toContain(first);
		await h.page.keyboard.press('ArrowUp'); // the twin is on the very same spot (no direction) and `far` is level: nothing to hop to
		expect(await h.val('selected')).toEqual([first]);
		await h.page.keyboard.press('ArrowRight');
		expect(await h.val('selected')).toEqual(['far']);
	});

	test('read-only arrows scroll a node that is below or above the view into it', async ({ h }) => {
		const nodes = [node('top', 20, 20), node('low', 20, 900), node('high', 20, -900)];
		await h.mount('Graph', { editable: false }, { props: { nodes, edges: [], fitOnMount: false } });
		const root = h.stage.locator('.trg');
		const inside = async (id: string) => {
			const r = (await root.boundingBox())!, b = (await nodeBox(h, id).boundingBox())!;
			return b.y >= r.y && b.y + b.height <= r.y + r.height;
		};
		await nodeBox(h, 'top').click();
		expect(await inside('low')).toBe(false);
		await h.page.keyboard.press('ArrowDown');
		await expect(nodeBox(h, 'low')).toBeFocused();
		expect(await inside('low')).toBe(true); // panned up into view
		await h.page.keyboard.press('ArrowUp');
		await expect(nodeBox(h, 'top')).toBeFocused();
		expect(await inside('top')).toBe(true);
		await h.page.keyboard.press('ArrowUp');
		await expect(nodeBox(h, 'high')).toBeFocused();
		expect(await inside('high')).toBe(true); // panned down into view
	});
});

// ───────────────────────────── Map
test.describe('Map defaults, theme tokens and failures', () => {
	const MAP = { basemap: 'none', markers: false, geojson: false, popup: false, toolbar: false, selected: null, fitOnLoad: false };
	const ready = async (h: Harness) => { await expect(h.stage.locator('.trm canvas').first()).toBeAttached({ timeout: 8000 }); await h.settle(200); };

	test('without centre and markers props the map starts at the default view with no markers', async ({ h }) => {
		await h.mount('Map', MAP, { omit: ['center', 'markers'] });
		await ready(h);
		await expect(h.stage.locator('.err')).toHaveCount(0);
		await expect(h.stage.locator('.popup:visible')).toHaveCount(0); // the selection popup and the app popup (#303): neither shows
		await h.stage.getByRole('button', { name: 'Zoom in' }).click();
		await h.settle(400);
		await expect(h.stage.locator('.err')).toHaveCount(0);
	});

	test('short hex theme tokens tint the translucent polygon fill', async ({ h }) => {
		await h.page.evaluate(() => document.documentElement.style.setProperty('--tr-warning', '#0f0')); // 3-digit hex
		try {
			const square = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { kind: 'warning' }, geometry: { type: 'Polygon', coordinates: [[[-20, -20], [20, -20], [20, 20], [-20, 20], [-20, -20]]] } }] };
			await h.mount('Map', MAP, { props: { center: [0, 0], zoom: 3, geojson: square } });
			await ready(h);
			// fill is rgba(0,255,0,0.14): translucent pure green
			const green = await h.stage.locator('.trm canvas').evaluateAll((cvs) => {
				let n = 0;
				for (const cv of cvs as HTMLCanvasElement[]) {
					const g = cv.getContext('2d');
					if (!g || !cv.width) continue;
					const d = g.getImageData(0, 0, cv.width, cv.height).data;
					for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 20 && d[i + 3] < 60 && d[i + 1] > 200 && d[i] < 40 && d[i + 2] < 40) n++;
				}
				return n;
			});
			expect(green).toBeGreaterThan(100);
		} finally {
			await h.page.evaluate(() => document.documentElement.style.removeProperty('--tr-warning'));
		}
	});

	test('a failure that is not an Error is reported by its text', async ({ h }) => {
		await h.page.evaluate((combo) => {
			const bad = { id: 'x', lat: 1, get lon(): number { throw 'plain failure'; } };
			return (window as any).__h.mount('Map', combo, { props: { markers: [bad] } });
		}, MAP);
		await expect(h.stage.getByRole('alert')).toHaveText('Map failed to load: plain failure');
	});
});
