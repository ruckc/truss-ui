import { test, expect } from './fixtures';

/**
 * Pure-function checks for the helpers behind the pickers, colour tools and graph router.
 * They run inside the page against the real modules (src/lib/*.ts, packages/graph/src/lib/routing.ts).
 */
test.describe('date helpers', () => {
	test('toISO / parseISO round-trip and validation', async ({ h }) => {
		expect(await h.lib('date.parseDateInput', '2026-03-15')).toBe('2026-03-15');
		for (const bad of ['2026-02-30', '2026-13-01', '2026-3-1x', '', 'tomorrow', '0000-00-00', '15/03/2026x']) expect(await h.lib('date.parseDateInput', bad), bad).toBeNull();
		expect(await h.lib('date.parseISO', '2026-02-30')).toBeNull();
		expect(await h.lib('date.parseISO', '2024-02-29')).not.toBeNull(); // leap day
		expect(await h.lib('date.parseISO', '2025-02-29')).toBeNull();
	});
	test('parseDateInput accepts ISO, slashes, dots and US order', async ({ h }) => {
		for (const [input, out] of [['2026-03-05', '2026-03-05'], ['2026/3/5', '2026-03-05'], ['2026.03.05', '2026-03-05'], ['3/5/2026', '2026-03-05'], ['12/31/2026', '2026-12-31'], [' 2026-03-05 ', '2026-03-05']] as const)
			expect(await h.lib('date.parseDateInput', input), input).toBe(out);
	});
	test('addMonths clamps to the end of shorter months', async ({ h }) => {
		const iso = (r: string) => r.slice(0, 10);
		expect(await h.page.evaluate(() => { const { addMonths, toISO } = (window as any).__h.lib.date; return [toISO(addMonths(new Date(2026, 0, 31), 1)), toISO(addMonths(new Date(2024, 0, 31), 1)), toISO(addMonths(new Date(2026, 2, 31), -1)), toISO(addMonths(new Date(2026, 11, 15), 2)), toISO(addMonths(new Date(2026, 0, 15), -13))]; })).toEqual(['2026-02-28', '2024-02-29', '2026-02-28', '2027-02-15', '2024-12-15']);
		void iso;
	});
	test('monthGrid is six whole weeks starting on the chosen weekday', async ({ h }) => {
		for (const ws of [0, 1, 6]) {
			const grid: string[][] = await h.lib('date.monthGrid', 2026, 2, ws);
			expect(grid.length).toBe(6);
			for (const w of grid) expect(w.length).toBe(7);
			const flat = grid.flat();
			expect(new Set(flat).size).toBe(42);
			expect(flat).toContain('2026-03-01');
			expect(flat).toContain('2026-03-31');
			expect(await h.page.evaluate((d) => new Date(d + 'T00:00:00').getDay(), grid[0][0])).toBe(ws);
			expect([...flat].sort()).toEqual(flat); // chronological
		}
	});
});

test.describe('time helpers', () => {
	const cases: [string, string | null][] = [['14:30', '14:30'], ['1430', '14:30'], ['930', '09:30'], ['9', '09:00'], ['2:30 pm', '14:30'], ['2:30pm', '14:30'], ['12am', '00:00'], ['12 am', '00:00'], ['12pm', '12:00'], ['12:15 AM', '00:15'], ['11:59 p.m.', '23:59'], ['0:00', '00:00'], ['23:59', '23:59'], ['24:00', null], ['12:60', null], ['13pm', null], ['0pm', null], ['', null], ['abc', null], ['1:2', null]];
	for (const [input, out] of cases) test(`parseTime(${JSON.stringify(input)}) → ${out}`, async ({ h }) => expect(await h.lib('time.parseTime', input)).toBe(out));
	test('formatTime', async ({ h }) => {
		for (const [v, h12, out] of [['00:00', true, '12:00 AM'], ['12:00', true, '12:00 PM'], ['13:05', true, '1:05 PM'], ['09:07', true, '9:07 AM'], ['23:59', true, '11:59 PM'], ['13:05', false, '13:05']] as const)
			expect(await h.lib('time.formatTime', v, h12), `${v} ${h12}`).toBe(out);
	});
});

test.describe('duration helpers', () => {
	const U = ['d', 'h', 'm'];
	const cases: [string, number | null][] = [['1h 30m', 5400], ['1h30m', 5400], ['2d 3h', 183600], ['90m', 5400], ['1.5h', 5400], ['1:30', 5400], ['1:30:15', 5415], ['PT1H30M', 5400], ['P1DT2H', 93600], ['PT45S', 45], ['0m', 0], ['30', 1800], ['1h, 30m', 5400], ['', null], ['banana', null], ['1x', null], ['h', null], ['1h banana', null]];
	for (const [input, out] of cases) test(`parseDuration(${JSON.stringify(input)}) → ${out}`, async ({ h }) => expect(await h.lib('duration.parseDuration', input, U)).toBe(out));
	test('a bare number uses the smallest enabled unit', async ({ h }) => {
		expect(await h.lib('duration.parseDuration', '90', ['d', 'h', 'm'])).toBe(5400);
		expect(await h.lib('duration.parseDuration', '90', ['m', 's'])).toBe(90);
		expect(await h.lib('duration.parseDuration', '2', ['d', 'h'])).toBe(7200);
	});
	test('formatDuration', async ({ h }) => {
		for (const [s, u, out] of [[5400, ['d', 'h', 'm'], '1h 30m'], [90000, ['d', 'h', 'm'], '1d 1h'], [5400, ['m', 's'], '90m'], [0, ['d', 'h', 'm'], '0m'], [59, ['h', 'm'], '0m'], [3661, ['h', 'm', 's'], '1h 1m 1s']] as const)
			expect(await h.lib('duration.formatDuration', s, u), `${s}`).toBe(out);
	});
	test('parse → format → parse is stable', async ({ h }) => {
		for (const s of [60, 3600, 5400, 86400, 90061]) expect(await h.lib('duration.parseDuration', await h.lib('duration.formatDuration', s, ['d', 'h', 'm', 's']), ['d', 'h', 'm', 's'])).toBe(s);
	});
});

test.describe('colour helpers', () => {
	test('parseHex accepts 3/4/6/8 digit forms with or without #', async ({ h }) => {
		expect(await h.lib('color.parseHex', '#1f5fbf')).toEqual({ r: 31, g: 95, b: 191, a: 1 });
		expect(await h.lib('color.parseHex', '1f5fbf')).toEqual({ r: 31, g: 95, b: 191, a: 1 });
		expect(await h.lib('color.parseHex', '#0f0')).toEqual({ r: 0, g: 255, b: 0, a: 1 });
		expect((await h.lib('color.parseHex', '#ff000080')).a).toBeCloseTo(128 / 255, 3);
		expect((await h.lib('color.parseHex', '#f008')).a).toBeCloseTo(136 / 255, 3);
		for (const bad of ['', '#12', '#12345', 'zzzzzz', '#1234567']) expect(await h.lib('color.parseHex', bad), bad).toBeNull();
	});
	test('hex ↔ rgb ↔ hsv round trips', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { parseHex, rgbToHsv, hsvToRgb, toHex } = (window as any).__h.lib.color;
			return ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#1f5fbf', '#e87ba4', '#7a7f8e'].map((hx) => toHex(hsvToRgb(rgbToHsv(parseHex(hx)))) === hx);
		});
		expect(out.every(Boolean)).toBe(true);
	});
	test('toHex only writes alpha when it is below 1', async ({ h }) => {
		expect(await h.lib('color.toHex', { r: 255, g: 0, b: 0 }, 1)).toBe('#ff0000');
		expect(await h.lib('color.toHex', { r: 255, g: 0, b: 0 })).toBe('#ff0000');
		expect(await h.lib('color.toHex', { r: 255, g: 0, b: 0 }, 0.5)).toBe('#ff000080');
	});
	test('WCAG contrast ratio', async ({ h }) => {
		expect(await h.lib('color.contrast', { r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 1);
		expect(await h.lib('color.contrast', { r: 255, g: 255, b: 255 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
	});
});

test.describe('graph routing', () => {
	const A = { x: 0, y: 0, side: 'right' }, B = { x: 300, y: 100, side: 'left' };
	test('every router returns a path and a mid point on it', async ({ h }) => {
		for (const t of ['bezier', 'straight', 'step', 'smoothstep', 'avoid']) {
			const r = await h.lib('routing.routeEdge', t, A, B, []);
			expect(r.d, t).toMatch(/^M/);
			expect(r.d, t).not.toMatch(/NaN|Infinity/);
			expect(r.mid.x).toBeGreaterThan(0); expect(r.mid.x).toBeLessThan(300);
		}
	});
	test('router shapes: bezier curves, straight lines, step is orthogonal, smoothstep rounds', async ({ h }) => {
		const d = async (t: string) => (await h.lib('routing.routeEdge', t, A, B, [])).d as string;
		expect(await d('bezier')).toMatch(/C/);
		expect(await d('straight')).toBe('M0,0 L300,100');
		const step = await d('step');
		expect(step).not.toMatch(/[CQ]/);
		const pts = [...step.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]);
		for (let k = 1; k < pts.length; k++) expect(pts[k][0] === pts[k - 1][0] || pts[k][1] === pts[k - 1][1], `segment ${k}`).toBe(true);
		expect(await d('smoothstep')).toMatch(/Q/);
	});
	test('step handles every combination of sides without diagonals', async ({ h }) => {
		const sides = ['left', 'right', 'top', 'bottom'];
		for (const sa of sides) for (const sb of sides) for (const to of [{ x: 300, y: 100 }, { x: -200, y: 50 }, { x: 10, y: -150 }]) {
			const r = await h.lib('routing.routeEdge', 'step', { x: 0, y: 0, side: sa }, { ...to, side: sb }, []);
			const pts = [...r.d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m: RegExpMatchArray) => [+m[1], +m[2]]);
			expect(r.d).not.toMatch(/NaN/);
			for (let k = 1; k < pts.length; k++) expect(Math.abs(pts[k][0] - pts[k - 1][0]) < 0.01 || Math.abs(pts[k][1] - pts[k - 1][1]) < 0.01, `${sa}→${sb} ${JSON.stringify(to)}`).toBe(true);
		}
	});
	test('avoid routes around an obstacle that blocks the straight path', async ({ h }) => {
		const wall = { x: 120, y: -200, w: 60, h: 600 };
		const blocked = await h.lib('routing.routeEdge', 'step', { x: 0, y: 0, side: 'right' }, { x: 300, y: 0, side: 'left' }, []);
		const r = await h.lib('routing.routeEdge', 'avoid', { x: 0, y: 0, side: 'right' }, { x: 300, y: 0, side: 'left' }, [wall]);
		expect(blocked.d).toMatch(/L/);
		const pts = [...r.d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m: RegExpMatchArray) => [+m[1], +m[2]]);
		// no sampled point on the route lies inside the wall
		const inside = await h.page.evaluate(({ d, wall }) => {
			const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', d);
			const len = p.getTotalLength(); let bad = 0;
			for (let s = 0; s < len; s += 2) { const q = p.getPointAtLength(s); if (q.x > wall.x && q.x < wall.x + wall.w && q.y > wall.y && q.y < wall.y + wall.h) bad++; }
			return bad;
		}, { d: r.d, wall });
		expect(inside).toBe(0);
		expect(pts.length).toBeGreaterThan(3);
	});
	test('avoid falls back to a plain orthogonal route when it is boxed in', async ({ h }) => {
		const box = [{ x: -50, y: -60, w: 40, h: 120 }, { x: 260, y: -60, w: 40, h: 120 }, { x: -50, y: -60, w: 350, h: 20 }, { x: -50, y: 40, w: 350, h: 20 }];
		const r = await h.lib('routing.routeEdge', 'avoid', { x: 0, y: 0, side: 'right' }, { x: 240, y: 0, side: 'left' }, box);
		expect(r.d).toMatch(/^M/);
		expect(r.d).not.toMatch(/NaN/);
	});
	test('portAnchor spreads several ports evenly along a side', async ({ h }) => {
		const node = { id: 'n', x: 10, y: 20, width: 100, height: 60, label: 'n' };
		const ports = [{ id: 'a', side: 'right', kind: 'out' }, { id: 'b', side: 'right', kind: 'out' }, { id: 'c', side: 'right', kind: 'out' }, { id: 'i', side: 'left', kind: 'in' }];
		const ys: number[] = [];
		for (const p of ports.slice(0, 3)) ys.push((await h.lib('routing.portAnchor', node, p, ports)).y);
		expect(ys).toEqual([35, 50, 65]);
		const left = await h.lib('routing.portAnchor', node, ports[3], ports);
		expect(left).toEqual({ x: 10, y: 50, side: 'left' });
	});
});

test.describe('auto layout', () => {
	test('layers follow edge direction and never overlap', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { autoLayout } = (window as any).__h.lib.graphLayout;
			const nodes = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, label: id, x: 0, y: 0 }));
			const edges = [['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd'], ['d', 'e']].map(([from, to]) => ({ id: from + to, from, to }));
			return { lr: autoLayout(nodes, edges), tb: autoLayout(nodes, edges, { direction: 'TB' }), cyc: autoLayout(nodes, [...edges, { id: 'ea', from: 'e', to: 'a' }]) };
		});
		const x = (arr: any[], id: string) => arr.find((n) => n.id === id).x, y = (arr: any[], id: string) => arr.find((n) => n.id === id).y;
		expect(x(out.lr, 'a')).toBeLessThan(x(out.lr, 'b'));
		expect(x(out.lr, 'b')).toBeLessThan(x(out.lr, 'd'));
		expect(x(out.lr, 'd')).toBeLessThan(x(out.lr, 'e'));
		expect(y(out.tb, 'a')).toBeLessThan(y(out.tb, 'd'));
		expect(Math.abs(y(out.lr, 'b') - y(out.lr, 'c'))).toBeGreaterThanOrEqual(56); // same layer, stacked
		expect(out.cyc.every((n: any) => Number.isFinite(n.x) && Number.isFinite(n.y))).toBe(true); // cycles don't hang or NaN
	});
});
