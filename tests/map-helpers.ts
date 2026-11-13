import type { Harness } from './fixtures';

/** Shared setup for the truss-ol Map specs (tests/map-*.spec.ts). */
export const MAP = { basemap: 'none', markers: false, geojson: false, popup: false, toolbar: false, selected: null, fitOnLoad: false };
export const READY = { onready: "(ev) => (api) => { window.__api = api; }" };

export const mountMap = async (h: Harness, props: Record<string, unknown>) => {
	await h.page.evaluate(() => { delete (window as any).__api; });
	await h.mount('Map', MAP, { props: { height: 400, center: [12, 10], zoom: 5, ...props }, fns: READY });
	await h.page.waitForFunction(() => !!(window as any).__api);
	await h.settle(250);
};

/** The OpenLayers style a feature gets right now: radius, fill colour, stroke colour. */
export const styleOf = (h: Harness, id: string) =>
	h.page.evaluate((id) => {
		const api = (window as any).__api;
		for (const l of api.map.getAllLayers()) {
			const src = l.getSource?.();
			const f = src?.getFeatureById?.(id) ?? src?.getSource?.()?.getFeatureById?.(id);
			if (!f) continue;
			const st = l.getStyleFunction()(f, 1);
			const s = Array.isArray(st) ? st[0] : st;
			const img = s.getImage();
			return { radius: img?.getRadius?.(), fill: s.getFill()?.getColor() ?? img?.getFill()?.getColor(), stroke: s.getStroke()?.getColor() ?? img?.getStroke()?.getColor() };
		}
		return null;
	}, id);

