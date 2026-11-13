import { test, expect, type Harness } from './fixtures';
import { mountMap, styleOf, MAP, READY } from './map-helpers';

/** Data-driven styling for the truss-ol Map: pure scale helpers, then the styles an actual map computes per feature. */

const quakes = (extra: Record<string, unknown> = {}) => ({
	type: 'FeatureCollection',
	features: [
		{ type: 'Feature', id: 'a', properties: { mag: 2, depth: -50, kind: 'warning', type: 'tremor', ...extra }, geometry: { type: 'Point', coordinates: [10, 10] } },
		{ type: 'Feature', id: 'b', properties: { mag: 4, depth: 0, type: 'quake' }, geometry: { type: 'Point', coordinates: [12, 10] } },
		{ type: 'Feature', id: 'c', properties: { mag: 6, depth: 50, type: 'blast' }, geometry: { type: 'Point', coordinates: [14, 10] } },
		{ type: 'Feature', id: 'z', properties: { mag: 6, depth: 50, type: 'quake' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]]] } }
	]
});

/** Palette token values as the page currently resolves them. */
const ramp = (h: Harness, prefix: 'seq' | 'div', n = 7) =>
	h.page.evaluate(([p, n]) => { const cs = getComputedStyle(document.documentElement); return Array.from({ length: n as number }, (_, i) => cs.getPropertyValue(`--trc-${p}-${i + 1}`).trim()); }, [prefix, n] as const);
const series = (h: Harness) => h.page.evaluate(() => { const cs = getComputedStyle(document.documentElement); return Array.from({ length: 8 }, (_, i) => cs.getPropertyValue(`--trc-s${i + 1}`).trim()); });

test.describe('style maths', () => {
	test('parseColor reads hex and rgb forms, and withAlpha builds rgba', async ({ h }) => {
		expect(await h.lib('mapUtil.parseColor', '#fff')).toEqual([255, 255, 255]);
		expect(await h.lib('mapUtil.parseColor', '#10427b')).toEqual([16, 66, 123]);
		expect(await h.lib('mapUtil.parseColor', 'rgb(1, 2, 3)')).toEqual([1, 2, 3]);
		expect(await h.lib('mapUtil.parseColor', 'rgba(1 2 3 / 0.5)')).toEqual([1, 2, 3]);
		expect(await h.lib('mapUtil.parseColor', 'red')).toBeUndefined();
		expect(await h.lib('mapUtil.withAlpha', '#ff0000', 0.5)).toBe('rgba(255,0,0,0.5)');
		expect(await h.lib('mapUtil.withAlpha', 'var(--x)', 0.5)).toBe('var(--x)');
	});

	test('rampColor interpolates evenly spaced stops and clamps', async ({ h }) => {
		const stops = ['#000000', '#ff0000', '#ffffff'];
		expect(await h.lib('mapUtil.rampColor', stops, 0)).toBe('#000000');
		expect(await h.lib('mapUtil.rampColor', stops, 0.25)).toBe('#800000');
		expect(await h.lib('mapUtil.rampColor', stops, 0.5)).toBe('#ff0000');
		expect(await h.lib('mapUtil.rampColor', stops, 1)).toBe('#ffffff');
		expect(await h.lib('mapUtil.rampColor', stops, 9)).toBe('#ffffff');
		expect(await h.lib('mapUtil.rampColor', stops, -3)).toBe('#000000');
		expect(await h.lib('mapUtil.rampColor', stops, NaN)).toBe('#000000');
		expect(await h.lib('mapUtil.rampColor', ['#102030'], 0.7)).toBe('#102030');
		expect(await h.lib('mapUtil.rampColor', ['nope', '#ffffff'], 0)).toBe('#888888');
		expect(await h.lib('mapUtil.cssGradient', ['#000', '#fff'])).toBe('linear-gradient(to right, #000, #fff)');
	});

	test('extentOf ignores non-numbers; scaleOf clamps, handles flat domains and sqrt', async ({ h }) => {
		expect(await h.lib('mapUtil.extentOf', [3, '7', null, undefined, 'x', '', NaN, -2, Infinity])).toEqual([-2, 7]);
		expect(await h.lib('mapUtil.extentOf', ['a', null])).toBeUndefined();
		const out = await h.page.evaluate(() => {
			const { scaleOf } = (window as any).__h.lib.mapUtil;
			const lin = scaleOf([0, 10], [2, 12]), sq = scaleOf([0, 100], [0, 10], 'sqrt'), flat = scaleOf([5, 5], [2, 8]);
			return { lo: lin(0), mid: lin(5), hi: lin(10), under: lin(-9), over: lin(99), nan: lin(NaN), sqrt: sq(25), flat: flat(5), flat2: flat(100) };
		});
		expect(out).toEqual({ lo: 2, mid: 7, hi: 12, under: 2, over: 12, nan: 2, sqrt: 5, flat: 5, flat2: 5 });
	});

	test('categoriesOf lists distinct values in order; formatNumber is legible', async ({ h }) => {
		expect(await h.lib('mapUtil.categoriesOf', [{ t: 'b' }, { t: 'a' }, { t: 'b' }, {}, { t: null }, { t: 3 }], 't')).toEqual(['b', 'a', '3']);
		expect(await h.lib('mapUtil.formatNumber', 4)).toBe('4');
		expect(await h.lib('mapUtil.formatNumber', 1234.5678)).toBe('1234.57');
		expect(await h.lib('mapUtil.formatNumber', 3.14159)).toBe('3.14');
		expect(await h.lib('mapUtil.formatNumber', 0.012345)).toBe('0.0123');
	});

	test('compileStyle: size scale, domain from data or given, sqrt, constants and functions', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { compileStyle } = (window as any).__h.lib.mapUtil;
			const rows = [{ m: 2 }, { m: 4 }, { m: 6 }];
			const a = compileStyle({ size: { by: 'm', range: [2, 18] } }, rows);
			const b = compileStyle({ size: { by: 'm', range: [0, 10], domain: [0, 4], scale: 'sqrt' } }, rows);
			const c = compileStyle({ size: 7, color: '#123456', opacity: 0.3 }, rows);
			const d = compileStyle({ size: (p: any) => p.m * 3, color: (p: any) => (p.m > 3 ? 'big' : 'small') }, rows);
			const e = compileStyle({ size: { by: 'none' } }, rows);
			const f = compileStyle({ size: { by: 'm' } }, [{ m: 5 }]);
			const g = compileStyle(undefined, rows);
			return {
				a: [2, 4, 6].map((m) => a.size({ m })), aLegend: a.legend.size,
				b: [0, 1, 4].map((m) => b.size({ m })),
				c: [c.size({}), c.color({}), c.opacity],
				d: [d.size({ m: 2 }), d.color({ m: 2 }), d.color({ m: 5 })],
				e: e.size({ none: 3 }), f: [f.size({ m: 5 }), f.legend.size.steps.length], g: [g.size, g.color, g.legend]
			};
		});
		expect(out.a).toEqual([2, 10, 18]);
		expect(out.aLegend).toMatchObject({ by: 'm', domain: [2, 6], range: [2, 18], steps: [{ value: 2, radius: 2 }, { value: 4, radius: 10 }, { value: 6, radius: 18 }] });
		expect(out.b).toEqual([0, 5, 10]);
		expect(out.c).toEqual([7, '#123456', 0.3]);
		expect(out.d).toEqual([6, 'small', 'big']);
		expect(out.e).toBe(14); // no data to measure: the domain falls back to 0..1 and 3 clamps to its top
		expect(out.f).toEqual([8.5, 1]);
		expect(out.g).toEqual([undefined, undefined, {}]);
	});

	test('compileStyle: sequential and diverging ramps follow the palette; categorical uses series colours then grey', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { compileStyle, DEFAULT_PALETTES } = (window as any).__h.lib.mapUtil;
			const rows = [{ v: 0, t: 'a' }, { v: 50, t: 'b' }, { v: 100, t: 'c' }];
			const seq = compileStyle({ color: { by: 'v' } }, rows);
			const div = compileStyle({ color: { by: 'v', scale: 'diverging', domain: [0, 100], midpoint: 20 } }, rows);
			const divFlat = compileStyle({ color: { by: 'v', scale: 'diverging', domain: [10, 10] } }, rows);
			const divTop = compileStyle({ color: { by: 'v', scale: 'diverging', domain: [0, 10], midpoint: 10 } }, rows);
			const divBottom = compileStyle({ color: { by: 'v', scale: 'diverging', domain: [0, 10], midpoint: 0 } }, rows);
			const own = compileStyle({ color: { by: 'v', stops: ['#000000', '#ffffff'] } }, rows);
			const tiny = compileStyle({ color: { by: 'v', stops: ['#ff0000'] } }, rows);
			const cat = compileStyle({ color: { by: 't' } }, rows);
			const catOwn = compileStyle({ color: { by: 't', categories: ['c', 'a'], stops: ['#111111', '#222222'] } }, rows);
			const nine = compileStyle({ color: { by: 't' } }, Array.from({ length: 10 }, (_, i) => ({ t: `k${i}` })));
			return {
				P: DEFAULT_PALETTES,
				seq: [0, 50, 100, 500, NaN].map((v) => seq.color({ v })), seqLegend: seq.legend.color,
				div: [0, 20, 60, 100, 'x'].map((v) => div.color({ v })), divLegend: div.legend.color.gradient,
				divFlat: divFlat.color({ v: 10 }), divTop: [divTop.color({ v: 10 }), divTop.color({ v: 5 })], divBottom: [divBottom.color({ v: 0 }), divBottom.color({ v: -4 })],
				own: own.color({ v: 50 }), tiny: tiny.color({ v: 50 }),
				cat: [cat.color({ t: 'a' }), cat.color({ t: 'c' }), cat.color({ t: 'zzz' })], catLegend: cat.legend.color,
				catOwn: [catOwn.color({ t: 'c' }), catOwn.color({ t: 'a' }), catOwn.color({ t: 'b' })],
				nine: nine.color({ t: 'k8' }), nineLast: nine.legend.color.categories.at(-1)
			};
		});
		const seq = out.P.sequential, div = out.P.diverging, cat = out.P.categorical;
		expect(out.seq).toEqual([seq[0], seq[3], seq[6], seq[6], seq[0]]);
		expect(out.seqLegend).toMatchObject({ by: 'v', scale: 'sequential', domain: [0, 100] });
		expect([out.div[0], out.div[1], out.div[3], out.div[4]]).toEqual([div[0], div[3], div[6], div[0]]);
		expect(out.div[2]).not.toBe(div[3]); // above the midpoint, moving towards the high pole
		expect(out.divLegend).toBe(`linear-gradient(to right, ${div.join(', ')})`);
		expect(out.divFlat).toBe(div[3]);
		expect(out.divTop).toEqual([div[3], out.divTop[1]]);
		expect(out.divBottom[0]).toBe(div[3]);
		expect(out.divBottom[1]).toBe(div[0]);
		expect(out.own).toBe('#808080');
		expect(out.tiny).toBe(seq[3]); // fewer than two stops: the palette applies
		expect(out.cat).toEqual([cat[0], cat[2], out.P.other]);
		expect(out.catLegend.categories).toEqual([{ label: 'a', color: cat[0] }, { label: 'b', color: cat[1] }, { label: 'c', color: cat[2] }]);
		expect(out.catOwn).toEqual(['#111111', '#222222', out.P.other]);
		expect(out.nine).toBe(out.P.other);
		expect(out.nineLast).toEqual({ label: 'k9', color: out.P.other });
	});

	test('propertyStyle reads a style object and simplestyle keys', async ({ h }) => {
		expect(await h.lib('mapUtil.propertyStyle', {})).toEqual({});
		expect(await h.lib('mapUtil.propertyStyle', { fill: '#f00', 'fill-opacity': 0.5, stroke: '#00f', 'stroke-width': 4, 'marker-size': 9, title: 'T', name: 'ignored' })).toEqual({ fill: '#f00', opacity: 0.5, stroke: '#00f', strokeWidth: 4, radius: 9, label: 'T' });
		expect(await h.lib('mapUtil.propertyStyle', { fill: '#f00', style: { fill: '#0f0', strokeWidth: 3 } })).toEqual({ fill: '#0f0', strokeWidth: 3 });
		expect(await h.lib('mapUtil.propertyStyle', { style: 'nope', stroke: null })).toEqual({});
	});
});

test.describe('Map data-driven style', () => {
	test('size and colour come from feature properties, from the chart ramp', async ({ h }) => {
		await mountMap(h, { geojson: quakes(), style: { size: { by: 'mag', range: [2, 18] }, color: { by: 'depth' } } });
		const seq = await ramp(h, 'seq');
		const [a, b, c] = [await styleOf(h, 'a'), await styleOf(h, 'b'), await styleOf(h, 'c')];
		expect([a!.radius, b!.radius, c!.radius]).toEqual([2, 10, 18]);
		expect([a!.fill, b!.fill, c!.fill]).toEqual([seq[0], seq[3], seq[6]]);
		// the polygon (depth 50) takes the colour but keeps its shape styling
		const z = await styleOf(h, 'z');
		expect(z!.radius).toBeUndefined();
		expect(z!.stroke).toBe(seq[6]);
		expect(z!.fill).toBe(`rgba(${parseInt(seq[6].slice(1, 3), 16)},${parseInt(seq[6].slice(3, 5), 16)},${parseInt(seq[6].slice(5, 7), 16)},0.14)`);
		expect(await h.audit()).toEqual([]);
	});

	test('without a style the kind tone applies; kind-less features take the primary colour', async ({ h }) => {
		await mountMap(h, { geojson: quakes() });
		const warn = await h.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--tr-warning').trim());
		expect((await styleOf(h, 'a'))!.fill).toBe(warn);
		expect((await styleOf(h, 'a'))!.radius).toBe(5);
	});

	test('diverging and categorical colour, explicit domain and sqrt size, opacity', async ({ h }) => {
		await mountMap(h, { geojson: quakes(), style: { size: { by: 'mag', range: [0, 10], domain: [0, 4], scale: 'sqrt' }, color: { by: 'depth', scale: 'diverging' }, opacity: 0.5 } });
		const div = await ramp(h, 'div');
		const [a, b, c] = [await styleOf(h, 'a'), await styleOf(h, 'b'), await styleOf(h, 'c')];
		expect([a!.fill, b!.fill, c!.fill].map((f) => f.replace(/,0\.5\)$/, ')'))).toEqual([div[0], div[3], div[6]].map((hx) => { const n = parseInt(hx.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255})`; }));
		expect(b!.radius).toBeCloseTo(10 * Math.sqrt(1), 5); // mag 4 is the top of the domain
		expect(a!.radius).toBeCloseTo(10 * Math.sqrt(0.5), 5);
		expect(c!.radius).toBe(10); // clamped
		await mountMap(h, { geojson: quakes(), style: { color: { by: 'type' } } });
		const s = await series(h);
		expect([(await styleOf(h, 'a'))!.fill, (await styleOf(h, 'b'))!.fill, (await styleOf(h, 'c'))!.fill]).toEqual([s[0], s[1], s[2]]);
	});

	test('functions of the feature properties', async ({ h }) => {
		// functions can't cross the test/page boundary: mount from inside the page
		await h.page.evaluate(([combo, geojson, fns]) => {
			delete (window as any).__api;
			return (window as any).__h.mount('Map', combo, { props: { height: 400, center: [12, 10], zoom: 5, geojson, style: { size: (p: any) => p.mag * 2, color: (p: any) => (p.mag > 3 ? '#ff0000' : '#0000ff') } }, fns });
		}, [MAP, quakes(), READY] as const);
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(250);
		expect(await styleOf(h, 'a')).toMatchObject({ radius: 4, fill: '#0000ff' });
		expect(await styleOf(h, 'c')).toMatchObject({ radius: 12, fill: '#ff0000' });
	});

	test('colours follow the theme: the dark ramp replaces the light one', async ({ h }) => {
		await mountMap(h, { geojson: quakes(), style: { color: { by: 'depth' } } });
		const light = await ramp(h, 'seq');
		expect((await styleOf(h, 'a'))!.fill).toBe(light[0]);
		await h.theme('dark');
		await h.settle(200);
		const dark = await ramp(h, 'seq');
		expect(dark[0]).not.toBe(light[0]);
		expect((await styleOf(h, 'a'))!.fill).toBe(dark[0]);
		expect((await styleOf(h, 'c'))!.fill).toBe(dark[6]);
		await h.theme('light');
		await h.settle(200);
		expect((await styleOf(h, 'a'))!.fill).toBe(light[0]);
	});

	test('changing the style prop restyles live', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [12, 10], zoom: 5, geojson: quakes(), style: { size: 4 } }, bind: ['style'], fns: READY });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(250);
		expect((await styleOf(h, 'c'))!.radius).toBe(4);
		await h.set('style', { size: { by: 'mag', range: [1, 3] } });
		await expect.poll(async () => (await styleOf(h, 'c'))!.radius).toBe(3);
	});

	test('a legend shows the size steps and the colour ramp, or the categories', async ({ h }) => {
		await mountMap(h, { geojson: quakes(), legend: true, style: { size: { by: 'mag', range: [2, 18] }, color: { by: 'depth' } } });
		const lg = h.stage.getByRole('group', { name: 'Legend' });
		await expect(lg).toBeVisible();
		await expect(lg.locator('.ls')).toHaveText(['2', '4', '6']);
		await expect(lg.locator('.lt')).toHaveText(['mag', 'depth']);
		await expect(lg.locator('.lends span')).toHaveText(['-50', '50']);
		await expect(lg.getByRole('img', { name: 'depth: -50 to 50' })).toBeVisible();
		expect(await lg.locator('.ls i').first().evaluate((i) => (i as HTMLElement).style.width)).toBe('4px');
		expect(await lg.locator('.lbar').evaluate((e) => (e as HTMLElement).style.background)).toContain('linear-gradient');
		expect(await h.audit()).toEqual([]);

		await mountMap(h, { geojson: quakes(), legend: true, style: { color: { by: 'type' } } });
		await expect(h.stage.locator('.legend .lcat li')).toHaveText(['tremor', 'quake', 'blast']);
		await expect(h.stage.locator('.legend .lsz')).toHaveCount(0);
		// off by default, and absent when there is nothing to explain
		await mountMap(h, { geojson: quakes(), style: { color: { by: 'type' } } });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
		await mountMap(h, { geojson: quakes(), legend: true, style: { size: 5 } });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
	});
});
