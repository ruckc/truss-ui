import { test, expect, type Harness } from './fixtures';

/** Graph: node callbacks, categorical colours, incremental (pinned) layout, and overlays lifted out of the canvas. */
type N = { id: string; x: number; y: number; label: string; width?: number; height?: number };
const node = (id: string, x = 0, y = 0, extra: Record<string, unknown> = {}): N => ({ id, label: id.toUpperCase(), x, y, ...extra });
const edge = (from: string, to: string) => ({ id: `${from}-${to}`, from, to });
const overlaps = (ns: N[]) => {
	let bad = 0;
	for (let i = 0; i < ns.length; i++)
		for (let j = i + 1; j < ns.length; j++) {
			const a = ns[i], b = ns[j];
			if (a.x < b.x + (b.width ?? 180) && b.x < a.x + (a.width ?? 180) && a.y < b.y + (b.height ?? 56) && b.y < a.y + (a.height ?? 56)) bad++;
		}
	return bad;
};
const at = (ns: N[], id: string) => ns.find((n) => n.id === id)!;
const centre = (n: N) => ({ x: n.x + (n.width ?? 180) / 2, y: n.y + (n.height ?? 56) / 2 });
const dist = (a: N, b: N) => Math.hypot(centre(a).x - centre(b).x, centre(a).y - centre(b).y);
const call = (h: Harness, method: string, ...args: unknown[]) => h.page.evaluate(([m, a]) => (window as any).__h.call(m, ...(a as unknown[])), [method, args] as const);

const FNS = {
	onnodeclick: "(ev) => (n, e) => ev('click', n.id, e.type)",
	onnodedblclick: "(ev) => (n) => ev('dbl', n.id)",
	onnodehover: "(ev) => (n) => ev('hover', n ? n.id : null)",
	onnodecontextmenu: "(ev) => (n, e) => ev('menu', n.id, e.type)"
};
const ids = async (h: Harness, name: string) => (await h.events(name)).map((e) => e.args[0]);

test.describe('Graph node callbacks', () => {
	test('click selects first, then reports; hover reports enter and leave; no callbacks no problem', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		await h.stage.locator('.node[data-id="n2"] .label').click();
		expect(await h.events('click')).toEqual([{ name: 'click', args: ['n2', 'click'] }]);
		expect(await h.val('selected')).toEqual(['n2']);
		await h.stage.locator('.node[data-id="n3"]').hover();
		expect(await ids(h, 'hover')).toContain('n3');
		const box = (await h.stage.locator('.trg').boundingBox())!;
		await h.page.mouse.move(box.x + 4, box.y + box.height - 4);
		expect((await ids(h, 'hover')).at(-1)).toBeNull();
		await h.mount('GraphExplorer', { layout: 'layered', editable: true });
		await h.stage.locator('.node[data-id="n2"] .label').click();
		await h.stage.locator('.node[data-id="n2"] .label').dblclick();
		await h.stage.locator('.node[data-id="n2"]').click({ button: 'right' });
		await h.page.keyboard.press('ContextMenu');
		expect(await h.val('selected')).toEqual(['n2']);
	});

	test('double-click fires two clicks then onnodedblclick; the graph itself adds no double-click action', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		await h.stage.locator('.node[data-id="n1"] .label').dblclick();
		expect((await h.events()).map((e) => e.name).filter((n) => n !== 'hover')).toEqual(['click', 'click', 'dbl']);
		expect(await h.val('collapsed')).toEqual([]);
	});

	test('a drag is not a click, and a plain click afterwards still is', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		const before = at(await h.val('nodes'), 'n2');
		const b = (await h.stage.locator('.node[data-id="n2"] .label').boundingBox())!;
		await h.page.mouse.move(b.x + 10, b.y + 5);
		await h.page.mouse.down();
		await h.page.mouse.move(b.x + 60, b.y + 45, { steps: 4 });
		await h.page.mouse.up();
		await h.page.waitForTimeout(30);
		const after = at(await h.val('nodes'), 'n2');
		expect(after.x !== before.x || after.y !== before.y).toBe(true);
		expect(await h.events('click')).toEqual([]);
		await h.stage.locator('.node[data-id="n2"] .label').click();
		expect(await h.events('click')).toHaveLength(1);
	});

	test('context menu: right-click and the keyboard report once; the native menu is suppressed', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		const prevented = await h.stage.locator('.node[data-id="n1"]').evaluate((el) => {
			const e = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
			el.dispatchEvent(e);
			return e.defaultPrevented;
		});
		expect(prevented).toBe(true);
		expect(await h.events('menu')).toEqual([{ name: 'menu', args: ['n1', 'contextmenu'] }]);
		await h.stage.locator('.node[data-id="n2"]').focus();
		await h.page.keyboard.press('ContextMenu');
		await h.page.keyboard.press('Shift+F10');
		expect((await h.events('menu')).map((e) => e.args)).toEqual([['n1', 'contextmenu'], ['n2', 'keydown'], ['n2', 'keydown']]);
		// browsers follow a keyboard menu press with a `contextmenu` event: not reported twice
		await h.stage.locator('.node[data-id="n2"]').evaluate((el) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
		expect(await h.events('menu')).toHaveLength(3);
		await h.page.waitForTimeout(350);
		await h.stage.locator('.node[data-id="n2"]').evaluate((el) => el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
		expect(await h.events('menu')).toHaveLength(4);
	});

	test('Enter on a focused node reports a click, then toggles collapse unless the handler prevents it', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		await h.stage.locator('.node[data-id="n1"]').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.events('click')).toEqual([{ name: 'click', args: ['n1', 'keydown'] }]);
		expect(await h.val('collapsed')).toEqual(['n1']);
		await h.stage.locator('.node[data-id="n1"]').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.val('collapsed')).toEqual([]);
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: { onnodeclick: "(ev) => (n, e) => { ev('click', n.id); e.preventDefault(); }" } });
		await h.stage.locator('.node[data-id="n1"]').focus();
		await h.page.keyboard.press('Enter');
		expect(await h.events('click')).toHaveLength(1);
		expect(await h.val('collapsed')).toEqual([]);
		// a leaf has nothing to collapse but still reports
		await h.stage.locator('.node[data-id="n11"]').focus();
		await h.page.keyboard.press('Enter');
		expect(await ids(h, 'click')).toEqual(['n1', 'n11']);
	});

	test('read-only traversal still works with the callbacks set', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: false }, { fns: FNS });
		await h.stage.locator('.node[data-id="n0"]').focus();
		await h.page.keyboard.press('ArrowRight');
		await expect(h.stage.locator('.node[data-selected="true"]')).toHaveCount(1);
		expect(await h.events('click')).toEqual([]);
	});

	test('ports, expander badges and controls inside custom nodes keep their own clicks', async ({ h }) => {
		await h.mount('Graph', { updater: true, ports: false, editable: true, connectable: true }, { fns: FNS });
		await h.stage.getByTestId('upd').dispatchEvent('click');
		await expect(h.stage.locator('.node[data-id="b"]')).toHaveAttribute('aria-label', 'Renamed');
		await h.stage.getByTestId('upd-input').dispatchEvent('contextmenu');
		await h.stage.getByTestId('upd-input').dispatchEvent('dblclick');
		expect((await h.events()).filter((e) => e.name !== 'hover')).toEqual([]);
		await h.stage.getByTestId('upd-state').dispatchEvent('click');
		expect(await ids(h, 'click')).toEqual(['b']);
		await h.mount('GraphExplorer', { layout: 'layered', editable: true }, { fns: FNS });
		await h.stage.locator('.node[data-id="n1"] .port').first().click({ force: true });
		await h.stage.locator('.node[data-id="n1"]').focus();
		await h.page.keyboard.press('Enter');
		await h.stage.locator('.expander').click();
		expect(await ids(h, 'click')).toEqual(['n1']);
		expect(await h.val('collapsed')).toEqual([]);
	});
});

const stripe = (h: Harness, id: string) => h.stage.locator(`.node[data-id="${id}"]`).evaluate((el) => getComputedStyle(el, '::before').backgroundColor);
const catNodes = [
	node('a', 0, 0, { category: 0 }), node('b', 220, 0, { category: 1 }), node('c', 440, 0, { category: 9 }),
	node('d', 0, 100, { category: -1 }), node('e', 220, 100, { color: '#ff0000', category: 2, kind: 'danger' }), node('f', 440, 100, { kind: 'success' }),
	node('g', 0, 200, { category: 2 }), node('h', 220, 200)
];

test.describe('Graph categorical colours', () => {
	test('category maps to the chart palette (wrapping), color wins, kind still works', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false } });
		await h.theme('light');
		expect(await stripe(h, 'a')).toBe('rgb(42, 120, 214)'); // --trc-s1
		expect(await stripe(h, 'b')).toBe('rgb(235, 104, 52)'); // --trc-s2
		expect(await stripe(h, 'c')).toBe('rgb(235, 104, 52)'); // 9 wraps to slot 2
		expect(await stripe(h, 'd')).toBe('rgb(227, 73, 72)'); // -1 wraps to slot 8
		expect(await stripe(h, 'e')).toBe('rgb(255, 0, 0)');
		expect(await stripe(h, 'f')).not.toBe(await stripe(h, 'h')); // kind success vs neutral
		await h.theme('dark');
		expect(await stripe(h, 'a')).toBe('rgb(57, 135, 229)');
	});

	test('the palette follows --trc-s1..8 when they are defined, and has built-in values when they are not', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false } });
		await h.theme('light');
		const own = await h.stage.locator('.trg').evaluate((el) => getComputedStyle(el).getPropertyValue('--trg-s3').trim());
		expect(own.length).toBeGreaterThan(0);
		await h.page.evaluate(() => document.documentElement.style.setProperty('--trc-s1', 'rgb(1, 2, 3)'));
		expect(await stripe(h, 'a')).toBe('rgb(1, 2, 3)');
		await h.page.evaluate(() => document.documentElement.style.removeProperty('--trc-s1'));
		expect(await stripe(h, 'a')).toBe('rgb(42, 120, 214)');
	});

	test('the legend lists categories in use with their names, and kinds only for uncoloured nodes', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false, legend: true, categories: ['Table', 'View'] } });
		const rows = await h.stage.locator('.legend .lg-item').allTextContents();
		expect(rows).toEqual(['Success', 'Neutral', 'Category 0', 'Table', 'View', 'Category 3', 'Category 10']);
		const dot = await h.stage.locator('.legend .lg-node').nth(3).evaluate((el) => getComputedStyle(el).backgroundColor);
		expect(dot).toBe('rgb(42, 120, 214)');
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false, legend: { nodes: { success: 'Done' }, categories: false } } });
		expect(await h.stage.locator('.legend .lg-item').allTextContents()).toEqual(['Done']);
		await h.mount('Graph', {}, { props: { nodes: catNodes, edges: [], fitOnMount: false, legend: { nodes: {} } } });
		expect((await h.stage.locator('.legend .lg-item').allTextContents()).length).toBe(5);
		await h.mount('Graph', {}, { props: { nodes: [node('x', 0, 0, { color: 'teal' })], edges: [], fitOnMount: false, legend: true } });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
	});

	test('shapes and the minimap use the colour too', async ({ h }) => {
		await h.mount('Graph', {}, { props: { nodes: [node('a', 0, 0, { category: 3, shape: 'circle', width: 96, height: 96 }), node('b', 200, 0, { color: 'rgb(9, 8, 7)' })], edges: [], fitOnMount: false, minimap: true } });
		expect(await h.stage.locator('.node[data-id="a"]').evaluate((el) => getComputedStyle(el).borderTopColor)).toBe('rgb(237, 161, 0)');
		expect(await h.stage.locator('.mmn').nth(1).evaluate((el) => getComputedStyle(el).fill)).toBe('rgb(9, 8, 7)');
	});
});

const chain = [node('a', 0, 0), node('b', 500, 40), node('c', 0, 0), node('d', 0, 0), node('e', 0, 0), node('f', 0, 0)];
const chainEdges = [edge('a', 'b'), edge('b', 'c'), edge('b', 'd'), edge('e', 'a'), edge('d', 'f'), edge('c', 'f')];

test.describe('Incremental layout (pure)', () => {
	test('layered: pinned nodes stay, new nodes land in the next or previous column, nothing overlaps', async ({ h }) => {
		const opts = { pin: ['a', 'b'] };
		const out = await h.lib<N[]>('graphLayout.autoLayout', chain, chainEdges, opts);
		expect(out.map((n) => n.id)).toEqual(chain.map((n) => n.id));
		expect(at(out, 'a')).toMatchObject({ x: 0, y: 0 });
		expect(at(out, 'b')).toMatchObject({ x: 500, y: 40 });
		expect(at(out, 'c').x).toBe(500 + 180 + 90); // after its predecessor
		expect(at(out, 'd').x).toBe(500 + 180 + 90);
		expect(at(out, 'e').x).toBe(0 - 90 - 180); // before its successor
		expect(at(out, 'f').x).toBe(at(out, 'c').x + 270); // chains of new nodes follow
		expect(overlaps(out)).toBe(0);
		expect(await h.lib('graphLayout.autoLayout', chain, chainEdges, opts)).toEqual(out);
	});
	test('layered: TB direction, lone nodes, unknown pins, all pinned', async ({ h }) => {
		const lone = [...chain, node('z')];
		const tb = await h.lib<N[]>('graphLayout.autoLayout', lone, chainEdges, { direction: 'TB', pin: ['a', 'b'] });
		expect(at(tb, 'c').y).toBe(40 + 56 + 90);
		expect(at(tb, 'e').y).toBe(0 - 90 - 56);
		expect(overlaps(tb)).toBe(0);
		const z = at(tb, 'z');
		expect(z.x).toBeGreaterThanOrEqual(500 + 180); // beyond everything pinned
		const full = await h.lib<N[]>('graphLayout.autoLayout', chain, chainEdges);
		expect(await h.lib('graphLayout.autoLayout', chain, chainEdges, { pin: ['nope'] })).toEqual(full);
		expect(await h.lib('graphLayout.autoLayout', chain, chainEdges, { pin: [] })).toEqual(full);
		expect(await h.lib('graphLayout.autoLayout', chain, chainEdges, { pin: chain.map((n) => n.id) })).toEqual(chain);
		// many children of one pinned node fan out in its column
		const kids = Array.from({ length: 9 }, (_, i) => node(`k${i}`));
		const fan = await h.lib<N[]>('graphLayout.autoLayout', [node('r', 0, 0), ...kids], kids.map((k) => edge('r', k.id)), { pin: ['r'] });
		expect(overlaps(fan)).toBe(0);
		expect(new Set(fan.filter((n) => n.id !== 'r').map((n) => n.x)).size).toBe(1);
	});

	const grown = (n: number) => {
		const base = Array.from({ length: 12 }, (_, i) => node(`n${i}`, (i % 4) * 300, Math.floor(i / 4) * 150));
		const fresh = Array.from({ length: n }, (_, i) => node(`new${i}`));
		const es = [...Array.from({ length: 11 }, (_, i) => edge(`n${Math.floor(i / 2)}`, `n${i + 1}`)), ...fresh.map((f, i) => edge(i < 2 ? 'n5' : `new${i - 2}`, f.id))];
		return { nodes: [...base, ...fresh], edges: es, pin: base.map((b) => b.id), base };
	};
	test('force: pinned nodes do not move, new nodes settle near their neighbours without overlap, deterministic', async ({ h }) => {
		const { nodes, edges, pin, base } = grown(5);
		const out = await h.lib<N[]>('graphLayout.forceLayout', nodes, edges, { pin, seed: 3 });
		for (const b of base) expect(at(out, b.id)).toMatchObject({ x: b.x, y: b.y });
		expect(dist(at(out, 'new0'), at(out, 'n5'))).toBeLessThan(700);
		expect(dist(at(out, 'new1'), at(out, 'n5'))).toBeLessThan(700);
		expect(out.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
		expect(overlaps(out.filter((n) => n.id.startsWith('new')))).toBe(0);
		for (const f of out.filter((n) => n.id.startsWith('new'))) expect(overlaps([f, ...base.map((b) => at(out, b.id))])).toBe(0);
		expect(await h.lib('graphLayout.forceLayout', nodes, edges, { pin, seed: 3 })).toEqual(out);
	});
	test('force: lone new nodes, pinned nodes that overlap, nothing new, no valid pin', async ({ h }) => {
		const { nodes, edges, pin, base } = grown(3);
		const withLone = [...nodes, node('solo'), node('solo2')];
		const out = await h.lib<N[]>('graphLayout.forceLayout', withLone, edges, { pin });
		expect(overlaps(out.filter((n) => !pin.includes(n.id)))).toBe(0);
		expect(out.every((n) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true);
		const stacked = [node('p', 10, 10), node('q', 20, 20), node('r')];
		const s = await h.lib<N[]>('graphLayout.forceLayout', stacked, [edge('p', 'r')], { pin: ['p', 'q'] });
		expect(at(s, 'p')).toMatchObject({ x: 10, y: 10 });
		expect(at(s, 'q')).toMatchObject({ x: 20, y: 20 });
		expect(overlaps([at(s, 'r'), at(s, 'p')])).toBe(0);
		expect(await h.lib('graphLayout.forceLayout', base, [], { pin: base.map((b) => b.id) })).toEqual(base);
		const full = await h.lib<N[]>('graphLayout.forceLayout', base, []);
		expect(await h.lib('graphLayout.forceLayout', base, [], { pin: ['zzz'] })).toEqual(full);
	});
	test('radial: pinned nodes stay, new nodes go outward from their neighbour and fan out', async ({ h }) => {
		const { nodes, edges, pin, base } = grown(6);
		const out = await h.lib<N[]>('graphLayout.radialLayout', nodes, edges, { pin });
		for (const b of base) expect(at(out, b.id)).toMatchObject({ x: b.x, y: b.y });
		expect(dist(at(out, 'new0'), at(out, 'n5'))).toBeLessThan(700);
		expect(overlaps(out)).toBe(overlaps(base));
		expect(await h.lib('graphLayout.radialLayout', nodes, edges, { pin })).toEqual(out);
		// a pinned lone node sits at the centre: its new neighbours fan around it
		const hub = [node('hub', 100, 100), ...Array.from({ length: 5 }, (_, i) => node(`s${i}`))];
		const fan = await h.lib<N[]>('graphLayout.radialLayout', hub, hub.slice(1).map((s) => edge('hub', s.id)), { pin: ['hub'] });
		expect(at(fan, 'hub')).toMatchObject({ x: 100, y: 100 });
		expect(overlaps(fan)).toBe(0);
		expect(new Set(fan.slice(1).map((n) => `${n.x},${n.y}`)).size).toBe(5);
		// pinned nodes that overlap squeeze new ones outward, and unrelated new nodes stack aside
		const crowd = [node('c0', 0, 0), node('c1', 0, 0), node('c2'), node('c3'), node('far')];
		const c = await h.lib<N[]>('graphLayout.radialLayout', crowd, [edge('c0', 'c2'), edge('c0', 'c3')], { pin: ['c0', 'c1'] });
		expect(overlaps(c.slice(2))).toBe(0);
		expect(await h.lib('graphLayout.radialLayout', base, [], { pin: base.map((b) => b.id) })).toEqual(base);
	});
});

test.describe('Incremental layout on <Graph>', () => {
	for (const layout of ['layered', 'force', 'radial'] as const) {
		test(`layout({ pin }) after adding nodes (${layout}): existing nodes and the viewport stay put`, async ({ h }) => {
			await h.mount('GraphExplorer', { layout, editable: true });
			const existing: N[] = await h.val('nodes');
			const anchorBox = (await h.stage.locator('.node[data-id="n3"]').boundingBox())!;
			await h.set('nodes', [...existing, node('x1'), node('x2')]);
			await h.set('edges', [...(await h.val('edges')), edge('n3', 'x1'), edge('x1', 'x2')]);
			await call(h, 'layout', { pin: existing.map((n) => n.id) });
			await h.settle();
			const out: N[] = await h.val('nodes');
			for (const n of existing) expect(at(out, n.id)).toMatchObject({ x: n.x, y: n.y });
			expect(dist(at(out, 'x1'), at(out, 'n3'))).toBeLessThan(800);
			expect(overlaps(out.filter((n) => n.id.startsWith('x')))).toBe(0);
			const now = (await h.stage.locator('.node[data-id="n3"]').boundingBox())!;
			expect([now.x, now.y]).toEqual([anchorBox.x, anchorBox.y]); // no fit
			await expect(h.stage.locator('.node[data-id="x2"]')).toHaveCount(1);
		});
	}
	test('layout() without pin still re-runs everything and fits; an empty pin list counts as none', async ({ h }) => {
		await h.mount('GraphExplorer', { layout: 'layered', editable: true });
		await call(h, 'layout');
		await call(h, 'layout', { pin: [] });
		await h.settle();
		expect(overlaps(await h.val('nodes'))).toBe(0);
	});
});

test.describe('Overlays inside nodes', () => {
	test('a HoverCard in a node opens beside its trigger at any zoom, outside the transformed canvas', async ({ h }) => {
		// zooming moves the trigger out from under the pointer: a long close delay keeps the card open while this
		// test checks where it sits (closing on pointer leave is covered by the HoverCard tests)
		await h.mount('GraphOverlay', { closeDelay: 60_000 });
		await call(h, 'zoomTo', 'a', { scale: 1.5 });
		await h.settle();
		const trig = h.stage.getByTestId('ov-trigger-a');
		await trig.hover();
		const pop = h.stage.locator('.trg-overlay .tr-popover');
		await expect(pop).toHaveCount(1);
		await expect(h.stage.getByTestId('ov-body')).toBeVisible();
		expect(await h.stage.locator('.viewport .tr-popover').count()).toBe(0);
		const near = async () => {
			const t = (await trig.boundingBox())!, p = (await pop.boundingBox())!;
			return { dx: Math.abs(p.x - t.x), dy: Math.abs(p.y - (t.y + t.height + 4)), w: p.width };
		};
		let n = await near();
		expect(n.dx).toBeLessThan(3);
		expect(n.dy).toBeLessThan(6);
		const w0 = n.w; // the card keeps its size whatever the canvas scale
		expect(w0).toBeGreaterThan(140);
		await call(h, 'zoomTo', 'a', { scale: 0.8 });
		await h.settle();
		n = await near();
		expect(n.dx).toBeLessThan(3);
		expect(n.dy).toBeLessThan(6);
		expect(Math.abs(n.w - w0)).toBeLessThan(1);
		// panning follows too
		await call(h, 'fit');
		await h.settle();
		n = await near();
		expect(n.dx).toBeLessThan(3);
	});

	test('interacting with the lifted card does not select, pan, zoom or hit shortcuts of the graph', async ({ h }) => {
		await h.mount('GraphOverlay');
		await call(h, 'zoomTo', 'a', { scale: 1 });
		await h.settle();
		await h.stage.getByTestId('ov-trigger-a').hover();
		await expect(h.stage.getByTestId('ov-body')).toBeVisible();
		const tf = () => h.stage.locator('.viewport').evaluate((el) => (el as HTMLElement).style.transform);
		const before = await tf();
		const p = (await h.stage.locator('.trg-overlay .tr-popover').boundingBox())!;
		await h.page.mouse.move(p.x + 20, p.y + 20);
		await h.page.mouse.wheel(0, -300);
		await h.page.mouse.down();
		await h.page.mouse.move(p.x + 60, p.y + 40, { steps: 3 });
		await h.page.mouse.up();
		await h.stage.getByTestId('ov-body').evaluate((el) => el.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true })));
		await h.settle();
		expect(await tf()).toBe(before);
		await h.stage.locator('.node[data-id="a"] a').click();
		await h.page.mouse.move(p.x + 20, p.y + 20);
		await h.page.mouse.down();
		await h.page.mouse.up();
		await expect(h.stage.locator('.node[data-id="a"]')).toHaveAttribute('data-selected', 'true');
	});

	// The card is lifted out of the HoverCard's wrapper (to .trg-overlay), so the wrapper's own pointer and focus events no longer
	// cover it. These two run with HoverCard's default closeDelay, the case a page gets. A card that closed would be gone well
	// within the 1 s each test waits before checking that it is still open.
	const lifted = (h: Harness) => h.stage.locator('.trg-overlay .tr-popover');
	const PAST_CLOSE_DELAY = 1000;

	test('a keyboard open moves focus into the lifted card, and the card stays open', async ({ h }) => {
		await h.mount('GraphOverlay');
		await call(h, 'zoomTo', 'a', { scale: 1 });
		await h.settle();
		await h.stage.getByTestId('ov-trigger-a').focus();
		await h.page.keyboard.press('Enter');
		await expect(lifted(h)).toHaveCount(1);
		await expect.poll(() => lifted(h).evaluate((el) => el.contains(document.activeElement))).toBe(true);
		await h.settle(PAST_CLOSE_DELAY);
		await expect(lifted(h)).toHaveCount(1);
		expect(await lifted(h).evaluate((el) => el.contains(document.activeElement))).toBe(true);
		// Escape still closes it and gives focus back to the trigger
		await h.page.keyboard.press('Escape');
		await expect(lifted(h)).toHaveCount(0);
		await expect(h.stage.getByTestId('ov-trigger-a')).toBeFocused();
	});

	test('the pointer can go from the trigger into the lifted card and back, and the card stays open', async ({ h }) => {
		await h.mount('GraphOverlay');
		await call(h, 'zoomTo', 'a', { scale: 1 });
		await h.settle();
		const trig = h.stage.getByTestId('ov-trigger-a');
		await trig.hover();
		await expect(lifted(h)).toHaveCount(1);
		const t = (await trig.boundingBox())!, p = (await lifted(h).boundingBox())!;
		// into the card, through the gap between the two
		await h.page.mouse.move(p.x + 30, p.y + 20, { steps: 8 });
		await h.settle(PAST_CLOSE_DELAY);
		await expect(lifted(h)).toHaveCount(1);
		// and back onto the trigger
		await h.page.mouse.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 });
		await h.settle(PAST_CLOSE_DELAY);
		await expect(lifted(h)).toHaveCount(1);
		// leaving both still closes it
		const box = (await h.stage.locator('.trg').boundingBox())!;
		await h.page.mouse.move(box.x + 4, box.y + box.height - 4);
		await expect(lifted(h)).toHaveCount(0);
	});

	test('closing removes the lifted card cleanly and it can reopen, also on another node', async ({ h }) => {
		await h.mount('GraphOverlay');
		await call(h, 'fit');
		await h.settle();
		await h.stage.getByTestId('ov-trigger-a').hover();
		await expect(h.stage.getByTestId('ov-body')).toBeVisible();
		await h.page.keyboard.press('Escape');
		await expect(h.stage.locator('.trg-overlay .tr-popover')).toHaveCount(0);
		await h.stage.getByTestId('ov-trigger-b').hover();
		await expect(h.stage.locator('.trg-overlay .tr-popover')).toHaveCount(1);
		const t = (await h.stage.getByTestId('ov-trigger-b').boundingBox())!, p = (await h.stage.locator('.trg-overlay .tr-popover').boundingBox())!;
		expect(Math.abs(p.x - t.x)).toBeLessThan(3);
		const box = (await h.stage.locator('.trg').boundingBox())!;
		await h.page.mouse.move(box.x + 4, box.y + box.height - 4);
		await expect(h.stage.locator('.trg-overlay .tr-popover')).toHaveCount(0);
	});
});
