import { test, expect, type Harness } from './fixtures';
import { mountMap, MAP, READY } from './map-helpers';

/** truss-ol Map polish (#179): fit vs center/zoom, label declutter, tooltips, cluster styling, legend titles/formats, geometry type and idBy. */
const fc = (features: object[]) => ({ type: 'FeatureCollection', features });
const pt = (id: string | undefined, props: object, lon: number, lat: number) => ({ type: 'Feature', ...(id ? { id } : {}), properties: props, geometry: { type: 'Point', coordinates: [lon, lat] } });
const FNS = { ...READY, onselect: "(ev) => (s) => ev('select', s)" };
const api = <T>(h: Harness, js: string, arg?: unknown): Promise<T> => h.page.evaluate(([src, a]) => new Function('api', 'a', `return (${src})`)((window as any).__api, a), [js, arg] as const);
const view = (h: Harness) => api<{ center: number[]; zoom: number; extent: number[] }>(h, 'api.getView()');
const pixelOf = (h: Harness, lon: number, lat: number) =>
	h.page.evaluate(([lon, lat]) => {
		const m = (window as any).__api.map, px = m.getPixelFromCoordinate((window as any).__h.lib.mapUtil.project(lon, lat)), r = m.getTargetElement().getBoundingClientRect();
		return { x: r.left + px[0], y: r.top + px[1] };
	}, [lon, lat] as const);
const mountOpts = async (h: Harness, combo: Record<string, unknown>, props: Record<string, unknown>, fns: Record<string, string> = FNS, bind?: string[]) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', { ...MAP, ...combo }, { props: { height: 400, center: [10, 10], zoom: 5, ...props }, fns, bind });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(300);
};

test.describe('fit and the center/zoom defaults', () => {
	test('fitOnLoad is not undone by the center/zoom defaults, and later explicit changes still apply', async ({ h }) => {
		await mountOpts(h, { fitOnLoad: true }, { center: [0, 0], zoom: 2, geojson: fc([pt('a', {}, 100, 40), pt('b', {}, 104, 42)]) }, READY, ['center', 'zoom']);
		await h.settle(700); // longer than the 250 ms animation the old effect started
		const v = await view(h);
		expect(v.zoom).toBeGreaterThan(5);
		expect(v.center[0]).toBeCloseTo(102, 0);
		expect(v.center[1]).toBeCloseTo(41, 0);
		// the consumer sets the view explicitly: that is applied
		await h.set('zoom', 9);
		await expect.poll(async () => (await view(h)).zoom, { timeout: 3000 }).toBe(9);
		await h.set('center', [-30, 20]);
		await expect.poll(async () => (await view(h)).center[0], { timeout: 3000 }).toBeCloseTo(-30, 2);
	});
});

test.describe('labels', () => {
	const styles = (h: Harness, id: string) => api<{ main: string | null; label: string | null | 'none'; labelVisible: boolean; declutter: boolean }>(h, `(() => {
		const m = api.map, layers = m.getAllLayers();
		const geo = layers.find((l) => l.getZIndex() === 10), lab = layers.find((l) => l.getZIndex() === 25);
		const f = geo.getSource().getFeatureById(a);
		const one = (l) => { const s = l.getStyleFunction()(f, 1); const st = Array.isArray(s) ? s[0] : s; return st ? (st.getText()?.getText() ?? null) : 'none'; };
		return { main: one(geo), label: one(lab), labelVisible: lab.getVisible(), declutter: !!lab.getDeclutter?.() };
	})()`, id);

	test('without declutter labels stay on the data layer', async ({ h }) => {
		// labels come from the feature's own style keys: `title`
		await mountOpts(h, {}, { geojson: fc([pt('a', { title: 'Alpha' }, 10, 10)]) });
		const s = await styles(h, 'a');
		expect(s.main).toBe('Alpha');
		expect(s.labelVisible).toBe(false);
	});

	test('declutter moves labels to a decluttered layer; the dots stay; labelMinZoom hides labels below a zoom', async ({ h }) => {
		await mountOpts(h, {}, { geojson: fc([pt('a', { title: 'Alpha' }, 10, 10), pt('b', { title: 'Beta' }, 10.001, 10)]), declutter: true, zoom: 5 }, READY, undefined);
		const s = await styles(h, 'a');
		expect(s).toMatchObject({ main: null, label: 'Alpha', labelVisible: true, declutter: true });
		await mountOpts(h, {}, { geojson: fc([pt('a', { title: 'Alpha' }, 10, 10)]), declutter: true, labelMinZoom: 7, zoom: 5 });
		expect((await styles(h, 'a')).label).toBe('none');
		await api(h, 'api.setView({ zoom: 8 })');
		await h.settle(200);
		expect((await styles(h, 'a')).label).toBe('Alpha');
		// without declutter the minimum zoom applies to the data layer's own label
		await mountOpts(h, {}, { geojson: fc([pt('a', { title: 'Alpha' }, 10, 10)]), labelMinZoom: 7, zoom: 5 });
		expect((await styles(h, 'a')).main).toBeNull();
		await api(h, 'api.setView({ zoom: 8 })');
		await h.settle(200);
		expect((await styles(h, 'a')).main).toBe('Alpha');
	});

	test('the label layer takes no part in hit tests: clicking a labelled point selects it once', async ({ h }) => {
		await mountOpts(h, {}, { geojson: fc([pt('a', { title: 'Alpha' }, 10, 10)]), declutter: true });
		await h.settle(300);
		const p = await pixelOf(h, 10, 10);
		await h.page.mouse.click(p.x, p.y);
		await h.settle(450);
		expect((await h.events('select')).length).toBe(1);
	});
});

test.describe('hover tooltip', () => {
	test('shows the feature name over a point, is wired with aria-describedby, and goes away on leave and Escape', async ({ h }) => {
		await mountOpts(h, {}, { geojson: fc([pt('a', { name: 'Alpha' }, 10, 10)]), tooltip: true });
		const tip = h.stage.locator('[role="tooltip"]');
		const map = h.stage.locator('.trm .map');
		await expect(tip).toBeHidden();
		const p = await pixelOf(h, 10, 10);
		await h.page.mouse.move(p.x - 40, p.y - 40);
		await h.page.mouse.move(p.x, p.y, { steps: 4 });
		await expect(tip).toBeVisible();
		await expect(tip).toHaveText('Alpha');
		const id = await tip.getAttribute('id');
		await expect(map).toHaveAttribute('aria-describedby', id!);
		await h.page.mouse.move(p.x + 120, p.y + 80, { steps: 4 });
		await expect(tip).toBeHidden();
		await expect(map).not.toHaveAttribute('aria-describedby', /.*/);
		await h.page.mouse.move(p.x, p.y, { steps: 4 });
		await expect(tip).toBeVisible();
		await map.focus();
		await h.page.keyboard.press('Escape');
		await expect(tip).toBeHidden();
	});

	test('a formatter returns the text; no text means no tooltip; off by default', async ({ h }) => {
		await mountOpts(h, {}, { geojson: fc([pt('a', { name: 'Alpha', mag: 4.2 }, 10, 10), pt('b', { name: 'Skip' }, 10.5, 10)]), }, { ...FNS, tooltip: "(ev) => (f) => f.properties.mag === undefined ? undefined : f.properties.name + ' (' + f.geometryType + ') M' + f.properties.mag" });
		const tip = h.stage.locator('[role="tooltip"]');
		const a = await pixelOf(h, 10, 10), b = await pixelOf(h, 10.5, 10);
		await h.page.mouse.move(a.x - 30, a.y - 30);
		await h.page.mouse.move(a.x, a.y, { steps: 4 });
		await expect(tip).toHaveText('Alpha (Point) M4.2');
		await h.page.mouse.move(b.x, b.y, { steps: 6 });
		await expect(tip).toBeHidden();
		await mountOpts(h, {}, { geojson: fc([pt('a', { name: 'Alpha' }, 10, 10)]) });
		const p = await pixelOf(h, 10, 10);
		await h.page.mouse.move(p.x - 30, p.y - 30);
		await h.page.mouse.move(p.x, p.y, { steps: 4 });
		await h.settle(150);
		await expect(h.stage.locator('[role="tooltip"]')).toBeHidden();
	});
});

/** Three tight groups (100, 40 and 7 points) far apart, with the magnitude of point i as i. */
const groups = () => {
	const pts: { lon: number; lat: number; id: string; mag: number }[] = [];
	const around = (lon: number, lat: number, n: number, tag: string) => { for (let i = 0; i < n; i++) pts.push({ lon: lon + (i % 10) * 0.001, lat: lat + Math.floor(i / 10) * 0.001, mag: i, id: `${tag}${i}` }); };
	around(-100, 40, 100, 'a'); around(10, 50, 40, 'b'); around(100, -30, 7, 'c');
	return pts;
};
const clusterLooks = (h: Harness) =>
	api<{ n: number; r: number; fill: string; text: string }[]>(h, `(() => {
		const l = api.map.getAllLayers().find((l) => l.getZIndex() === 15);
		return l.getSource().getFeatures().filter((f) => f.get('_cluster')).map((f) => {
			const s = l.getStyleFunction()(f, 1), img = s.getImage();
			return { n: f.get('_cluster').count, r: img.getRadius(), fill: img.getFill().getColor(), text: s.getText().getFill().getColor() };
		}).sort((a, b) => b.n - a.n);
	})()`);

test.describe('cluster styling', () => {
	test('compileCluster: aggregates, domains from the data, scales and legends', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { compileCluster, clusterValue, clusterProps } = (window as any).__h.lib.mapUtil;
			const rows = [{ m: 1 }, { m: 5 }, { m: 9 }, { m: 'x' }];
			const st = (sum: number, min: number, max: number, n: number) => ({ sum, min, max, n });
			const c = { count: 4, stats: { m: st(30, 2, 20, 3) } };
			const mean = compileCluster({ size: { by: { agg: 'mean', prop: 'm' }, range: [0, 10] } }, rows);
			const none = compileCluster(undefined, rows);
			const cnt = compileCluster({ size: { by: 'count', range: [10, 30], format: (v: number) => `${v} pts`, title: 'Points' }, color: { by: { agg: 'max', prop: 'm' }, stops: ['#000000', '#ffffff'] } }, rows);
			return {
				values: [clusterValue('count', c), clusterValue({ agg: 'sum', prop: 'm' }, c), clusterValue({ agg: 'mean', prop: 'm' }, c), clusterValue({ agg: 'min', prop: 'm' }, c), clusterValue({ agg: 'max', prop: 'm' }, c), clusterValue({ agg: 'max', prop: 'zz' }, c)],
				props: [clusterProps({ size: { by: { agg: 'sum', prop: 'a' } }, color: { by: { agg: 'max', prop: 'a' } } }), clusterProps({ size: { by: 'count' } }), clusterProps(undefined)],
				meanSize: [mean.size({ count: 2, stats: { m: st(2, 1, 1, 2) } }), mean.size({ count: 2, stats: { m: st(18, 9, 9, 2) } })],
				meanTitle: mean.legend.clusterSize.title, meanDomain: mean.legend.clusterSize.domain,
				none: [none.size, none.color],
				cntLegend: cnt.legend.clusterSize.steps.map((s: any) => s.label), cntTitle: cnt.legend.clusterSize.title,
				colorLegend: [cnt.legend.clusterColor.title, cnt.legend.clusterColor.labels],
				lowColor: cnt.color({ count: 2, stats: { m: st(1, 1, 1, 1) } }), highColor: cnt.color({ count: 2, stats: { m: st(9, 9, 9, 1) } })
			};
		});
		expect(out.values).toEqual([4, 30, 10, 2, 20, NaN]);
		expect(out.props).toEqual([['a'], [], []]);
		expect(out.meanSize).toEqual([0, 10]);
		expect(out.meanTitle).toBe('Mean m');
		expect(out.meanDomain).toEqual([1, 9]);
		expect(out.none).toEqual([undefined, undefined]);
		expect(out.cntTitle).toBe('Points');
		expect(out.cntLegend[0]).toBe('2 pts');
		expect(out.colorLegend).toEqual(['Max m', ['1', '9']]);
		expect(out.lowColor).toBe('#000000');
		expect(out.highColor).toBe('#ffffff');
	});

	test('aggregate collects per-cell stats of requested properties', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { toStore, aggregate, numbersOf, project } = (window as any).__h.lib.mapUtil;
			const store = toStore([{ lon: 0, lat: 0, v: 1 }, { lon: 0.001, lat: 0, v: 5 }, { lon: 0.002, lat: 0, v: 'n/a' }, { lon: 50, lat: 0, v: 7 }]);
			const cells = aggregate(store, [-1e7, -1e7, 1e7, 1e7], 100000, undefined, { v: numbersOf(store, 'v') });
			return cells.map((c: any) => [c.count, c.stats.v]);
		});
		expect(out).toEqual([[3, { sum: 6, min: 1, max: 5, n: 2 }], [1, { sum: 7, min: 7, max: 7, n: 1 }]]);
	});

	test('native clusters size and colour by an aggregate; the legend shows its titles', async ({ h }) => {
		await mountMap(h, {
			points: groups(), pointsMode: 'cluster', center: [0, 20], zoom: 2, legend: true,
			clusterStyle: { size: { by: { agg: 'max', prop: 'mag' }, title: 'Peak magnitude' }, color: { by: { agg: 'mean', prop: 'mag' }, stops: ['#000000', '#ffffff'], title: 'Mean' } }
		});
		const looks = await clusterLooks(h);
		expect(looks.map((l) => l.n)).toEqual([100, 40, 7]);
		// max mag 99, 39, 6: larger peaks, larger circles
		expect(looks[0].r).toBe(32);
		expect(looks[0].r).toBeGreaterThan(looks[1].r);
		expect(looks[1].r).toBeGreaterThan(looks[2].r);
		// colour follows the mean: lighter for the higher one, with a label colour that reads on it
		expect(new Set(looks.map((l) => l.fill)).size).toBe(3);
		expect(looks[0].fill).toMatch(/^rgba\(1\d\d,/);
		expect(looks[2].text).toBe('#ffffff');
		await expect(h.stage.locator('.legend .lt')).toHaveText(['Peak magnitude', 'Mean']);
		await expect(h.stage.locator('.legend .lends span')).toHaveText(['0', '99']);
	});

	test('the grid pass (large sets) aggregates too', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.page.evaluate(([combo, fns]) => {
			const pts = [];
			for (let i = 0; i < 30_000; i++) pts.push({ lon: -50 + (i % 200) * 0.5, lat: -30 + Math.floor(i / 200) * 0.4, mag: i % 10 });
			return (window as any).__h.mount('Map', combo, { props: { height: 400, center: [0, 0], zoom: 2, points: pts, pointsMode: 'cluster', clusterStyle: { size: { by: { agg: 'max', prop: 'mag' } }, color: { by: { agg: 'sum', prop: 'mag' } } } }, fns });
		}, [MAP, READY] as const);
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(500);
		const out = await api<{ stats: boolean; maxOk: boolean; radii: number }>(h, `(() => {
			const l = api.map.getAllLayers().find((l) => l.getZIndex() === 15);
			const cl = l.getSource().getFeatures().filter((f) => f.get('_cluster'));
			return { stats: cl.every((f) => !!f.get('_cluster').stats.mag), maxOk: cl.every((f) => f.get('_cluster').stats.mag.max <= 9 && f.get('_cluster').stats.mag.min >= 0), radii: new Set(cl.map((f) => l.getStyleFunction()(f, 1).getImage().getRadius())).size };
		})()`);
		expect(out.stats).toBe(true);
		expect(out.maxOk).toBe(true);
		expect(out.radii).toBeGreaterThan(0);
	});

	test('heatmap shows a legend with its own title; clusters without clusterStyle keep the default look', async ({ h }) => {
		await mountMap(h, { points: groups(), pointsMode: 'heatmap', heatmap: { weightBy: 'mag', title: 'Intensity' }, legend: true });
		await expect(h.stage.locator('.legend .lt')).toHaveText(['Intensity']);
		await expect(h.stage.locator('.legend .lends span')).toHaveText(['Low', 'High']);
		await mountMap(h, { points: groups(), pointsMode: 'heatmap', legend: true });
		await expect(h.stage.locator('.legend .lt')).toHaveText(['Density']);
		await mountMap(h, { points: groups(), pointsMode: 'cluster', center: [0, 20], zoom: 2, legend: true });
		await expect(h.stage.locator('.legend')).toHaveCount(0);
		const looks = await clusterLooks(h);
		expect(looks.map((l) => l.r)).toEqual([...looks.map((l) => l.r)].sort((a, b) => b - a));
	});
});

test.describe('legend titles and formats', () => {
	test('a format function shapes the legend values', async ({ h }) => {
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.page.evaluate(([combo, fns]) => {
			const fmt = (v: number) => `M${v.toFixed(1)}`;
			return (window as any).__h.mount('Map', combo, {
				props: { height: 400, center: [0, 0], zoom: 3, legend: true, points: [{ lon: 0, lat: 0, mag: 2 }, { lon: 1, lat: 1, mag: 6 }], style: { size: { by: 'mag', title: 'Magnitude', format: fmt }, color: { by: 'mag', format: fmt } } }, fns
			});
		}, [MAP, READY] as const);
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		await expect(h.stage.locator('.legend .lt')).toHaveText(['Magnitude', 'mag']);
		await expect(h.stage.locator('.legend .ls')).toHaveText(['M2.0', 'M4.0', 'M6.0']);
		await expect(h.stage.locator('.legend .lends span')).toHaveText(['M2.0', 'M6.0']);
		await expect(h.stage.locator('.legend .lbar')).toHaveAttribute('aria-label', 'mag: M2.0 to M6.0');
	});
});

test.describe('geometry type and idBy', () => {
	test('onselect and featurePopup carry the geometry type', async ({ h }) => {
		const poly = { type: 'Feature', id: 'zone', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[9, 9], [11, 9], [11, 11], [9, 11], [9, 9]]] } };
		await mountOpts(h, {}, { geojson: fc([pt('dot', { name: 'Dot' }, 15, 10), poly]), selected: undefined }, FNS);
		let p = await pixelOf(h, 15, 10);
		await h.page.mouse.click(p.x, p.y);
		await h.settle(500);
		expect(((await h.events('select')).at(-1)!.args[0] as any)).toMatchObject({ type: 'feature', id: 'dot', geometryType: 'Point' });
		await h.settle(400);
		p = await pixelOf(h, 10, 10);
		await h.page.mouse.click(p.x, p.y);
		await h.settle(500);
		expect(((await h.events('select')).at(-1)!.args[0] as any)).toMatchObject({ id: 'zone', geometryType: 'Polygon' });
	});

	test('idBy names stable ids for points (property or function) and GeoJSON features', async ({ h }) => {
		const rows = [{ lon: 0, lat: 0, code: 'X1', name: 'x' }, { lon: 1, lat: 0, code: 'X2', name: 'y' }, { lon: 2, lat: 0, name: 'z' }];
		const ids = () => api<string[]>(h, `api.map.getAllLayers().find((l) => l.getZIndex() === 15).getSource().getFeatures().map((f) => f.getId()).sort()`);
		await mountMap(h, { points: rows, pointsMode: 'points' });
		expect(await ids()).toEqual(['pt:0', 'pt:1', 'pt:2']);
		await mountMap(h, { points: rows, pointsMode: 'points', idBy: 'code' });
		expect(await ids()).toEqual(['X1', 'X2', 'pt:2']);
		await h.page.evaluate(() => { delete (window as any).__api; });
		await h.mount('Map', MAP, { props: { height: 400, center: [0, 0], zoom: 3, points: rows, pointsMode: 'points', geojson: fc([pt(undefined, { name: 'g' }, 5, 5)]) }, fns: { ...READY, idBy: "(ev) => (p, i) => 'id-' + p.name + '-' + i" } });
		await h.page.waitForFunction(() => !!(window as any).__api);
		await h.settle(300);
		expect(await ids()).toEqual(['id-x-0', 'id-y-1', 'id-z-2']);
		expect(await api<string[]>(h, `api.map.getAllLayers().find((l) => l.getZIndex() === 10).getSource().getFeatures().map((f) => f.getId())`)).toEqual(['id-g-0']);
	});

	test('a selected point reports its idBy id and geometry type through the popup', async ({ h }) => {
		await mountOpts(h, { popup: true }, { points: [{ lon: 10, lat: 10, code: 'Q7', name: 'Quake' }], pointsMode: 'points', idBy: 'code', selected: 'Q7' });
		await expect(h.stage.getByTestId('feature-popup-body')).toHaveText('Q7');
	});
});

test.describe('style helper edge cases', () => {
	test('flat and empty domains, given domains, constants and missing aggregates', async ({ h }) => {
		const out = await h.page.evaluate(() => {
			const { compileStyle, compileCluster, clusterValue } = (window as any).__h.lib.mapUtil;
			const st = (v: number) => ({ sum: v, min: v, max: v, n: 1 });
			const flat = compileStyle({ color: { by: 'm', scale: 'sequential' } }, [{ m: 3 }, { m: 3 }]);
			const empty = compileStyle({ color: { by: 'm', scale: 'sequential' } }, []);
			const noProp = compileCluster({ size: { by: { agg: 'count' } } }, [{ m: 1 }, { m: 2 }, { m: 3 }]);
			const given = compileCluster({ size: { by: { agg: 'max', prop: 'm' }, domain: [0, 10] }, color: { by: { agg: 'max', prop: 'm' }, domain: [0, 10], stops: ['#000000'] } }, []);
			const textOnly = compileCluster({ size: { by: { agg: 'sum', prop: 'm' } }, color: { by: { agg: 'mean', prop: 'q' } } }, [{ m: 'a', q: 'b' }]);
			const sums = compileCluster({ size: { by: { agg: 'sum', prop: 'm' } } }, [{ m: 2 }, { m: 'x' }, { m: 5 }]);
			const flatSize = compileCluster({ size: { by: { agg: 'max', prop: 'm' } } }, [{ m: 4 }]);
			const constants = compileCluster({ size: 12, color: '#abcdef' }, []);
			const colorOnly = compileCluster({ color: { by: { agg: 'max', prop: 'm' }, domain: [0, 10] } }, []);
			return {
				flat: flat.color({ m: 3 }), empty: [empty.color({ m: 0 }), empty.color({ m: 1 })],
				noProp: noProp.legend.clusterSize.domain, noPropTitle: noProp.legend.clusterSize.title,
				given: [given.legend.clusterSize.domain, given.color({ count: 2, stats: { m: st(5) } })],
				textOnly: [textOnly.legend.clusterSize.domain, textOnly.legend.clusterColor.domain, textOnly.color({ count: 2 })],
				sums: sums.legend.clusterSize.domain,
				flatSteps: flatSize.legend.clusterSize.steps.length,
				constants: [constants.size({ count: 1 }), constants.color({ count: 1 }), constants.legend],
				colorOnly: [colorOnly.size, colorOnly.color({ count: 2 })],
				missing: [clusterValue({ agg: 'sum' }, { count: 2, stats: {} }), clusterValue({ agg: 'min', prop: 'm' }, { count: 2, stats: { m: { sum: 0, min: Infinity, max: -Infinity, n: 0 } } })]
			};
		});
		expect(out.flat).toBe('#64a1ee');
		expect(out.empty[0]).toBe('#eaf3fe');
		expect(out.empty[1]).toBe('#10427b');
		expect(out.noProp).toEqual([2, 3]);
		expect(out.noPropTitle).toBe('Count');
		expect(out.given[0]).toEqual([0, 10]);
		expect(out.textOnly[0]).toEqual([0, 0]);
		expect(out.sums).toEqual([2, 7]);
		expect(out.flatSteps).toBe(1);
		expect(out.constants).toEqual([12, '#abcdef', {}]);
		expect(out.colorOnly[0]).toBeUndefined();
		expect(out.missing).toEqual([NaN, NaN]);
	});
});
