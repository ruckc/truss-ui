import { test, expect, type Harness } from './fixtures';
import { client, mountApp } from './network-helpers';

/**
 * #447 P2: exportSvg / exportPng / print on @ruckc/truss-network. The SVG is a standalone document built from the scene (every entity kind,
 * links with arrows, dashes, labels, bends and loops, rows, frames, pictures), escaped throughout; scopes, overlays, background and theme
 * are options. The PNG goes through the canvas renderer at a scale, capped to canvas limits. Print puts page SVGs in a print-only container
 * and removes it after `afterprint`. All three reject once the chart is unmounted.
 */

type Settled<T> = { ok: true; value: T } | { ok: false; error: string };
type Png = { type: string; bytes: number[]; width: number; height: number; corner: number[]; center: number[] };
const call = (h: Harness, name: string, ...args: unknown[]) => h.page.evaluate(([n, a]) => (window as any).__h.call(n, ...(a as unknown[])), [name, args] as const);
async function svgOf(h: Harness, options: Record<string, unknown> = {}): Promise<string> {
	const r = (await call(h, 'exportSvg', options)) as Settled<string>;
	if (!r.ok) throw new Error(r.error);
	return r.value;
}
async function pngOf(h: Harness, options: Record<string, unknown> = {}): Promise<Png> {
	const r = (await call(h, 'exportPng', options)) as Settled<Png>;
	if (!r.ok) throw new Error(r.error);
	return r.value;
}

/** What a test reads from an SVG document, parsed with DOMParser in the page. */
type Parsed = {
	error: boolean;
	root: string;
	ns: string | null;
	viewBox: number[];
	width: number;
	height: number;
	title: string;
	fontFamily: string;
	kinds: Record<string, string>;
	links: string[];
	arrows: string[];
	labels: Record<string, boolean>;
	texts: string[];
	scripts: number;
	images: string[];
	uses: number;
	ids: string[];
	background: string | null;
	opacity: Record<string, string | null>;
	paths: Record<string, string[]>;
	dashes: Record<string, string | null>;
	elements: number;
	attrs: string[];
};
const parse = (h: Harness, svg: string): Promise<Parsed> =>
	h.page.evaluate((src) => {
		const d = new DOMParser().parseFromString(src, 'image/svg+xml');
		const s = d.documentElement;
		const all = [...d.querySelectorAll('*')];
		const byId = (sel: string) => [...d.querySelectorAll(sel)];
		const bg = [...s.children].find((c) => c.localName === 'rect');
		return {
			error: !!d.querySelector('parsererror'),
			root: s.localName,
			ns: s.namespaceURI,
			viewBox: (s.getAttribute('viewBox') ?? '').split(' ').map(Number),
			width: Number(s.getAttribute('width')),
			height: Number(s.getAttribute('height')),
			title: d.querySelector('title')?.textContent ?? '',
			fontFamily: s.getAttribute('font-family') ?? '',
			kinds: Object.fromEntries(byId('[data-kind]').map((g) => [g.getAttribute('data-id'), g.getAttribute('data-kind')])),
			links: byId('g[data-id]:not([data-kind])').map((g) => g.getAttribute('data-id')!),
			arrows: byId('[data-arrow]').map((g) => g.getAttribute('data-arrow')!),
			labels: Object.fromEntries(byId('[data-label]').map((g) => [g.getAttribute('data-label'), g.getAttribute('data-gap') === 'true'])),
			texts: byId('text').map((t) => t.textContent ?? ''),
			scripts: byId('script').length + all.filter((e) => [...e.attributes].some((a) => /^on/i.test(a.name))).length,
			images: byId('image').map((i) => i.getAttribute('href') ?? ''),
			uses: byId('use').length,
			ids: byId('[id]').map((e) => e.id),
			background: bg?.getAttribute('fill') ?? null,
			opacity: Object.fromEntries(byId('[data-id]').map((g) => [g.getAttribute('data-id'), g.getAttribute('opacity')])),
			paths: Object.fromEntries(byId('g[data-id]').map((g) => [g.getAttribute('data-id'), [...g.querySelectorAll('path')].map((p) => p.getAttribute('d') ?? '')])),
			dashes: Object.fromEntries(byId('g[data-id]:not([data-kind])').map((g) => [g.getAttribute('data-id'), [...g.querySelectorAll('path')].at(-1)!.getAttribute('stroke-dasharray')])),
			elements: all.length,
			attrs: [...new Set(all.flatMap((e) => [...e.attributes].map((a) => a.value)))]
		};
	}, svg);

const luminance = (hex: string) => {
	const m = /^#(..)(..)(..)$/.exec(hex);
	if (!m) return NaN;
	const [r, g, b] = [1, 2, 3].map((i) => parseInt(m[i], 16));
	return 0.299 * r + 0.587 * g + 0.114 * b;
};

/** A chart that reaches the corners: tiny icons, frames, text bars, boxes without media, lines without labels, app icons and links of each direction. */
const EDGE = {
	entities: [
		{ id: 'tiny', kind: 'icon', icon: 'user', x: 0, y: 0, size: 8 },
		{ id: 'sq', kind: 'icon', icon: 'app-good', x: 100, y: 0, frame: { shape: 'square', fill: '#eeeeee', color: '#333333', width: 3 }, label: 'Square frame' },
		{ id: 'bad', kind: 'icon', icon: 'app-bad', x: 200, y: 0, label: 'Bad path' },
		{ id: 'unknown', kind: 'icon', icon: 'no-such-icon', x: 300, y: 0 },
		{ id: 'small', kind: 'text', x: 0, y: 150, width: 100, label: 'Tiny text\nsecond line', fontSize: 2, color: '#1f5fbf' },
		{ id: 'fillonly', kind: 'text', x: 150, y: 150, width: 100, label: 'Filled', fill: '#ffeecc' },
		{ id: 'borderonly', kind: 'text', x: 300, y: 150, width: 100, label: 'Bordered', border: '#333333' },
		{ id: 'empty', kind: 'text', x: 450, y: 150, width: 100 },
		{ id: 'plain', kind: 'box', x: 0, y: 250, width: 120, height: 50, attributes: [{ value: 'row' }], radius: -3 },
		{ id: 'iconbox', kind: 'box', x: 200, y: 250, width: 120, height: 50, icon: 'home' },
		{ id: 'ring', kind: 'circle', x: 400, y: 250, size: 50 },
		{ id: 'ev', kind: 'event', x: 0, y: 350, width: 150, height: 60, start: Date.UTC(2026, 0, 1), dateFormat: { dateStyle: 'short', timeZone: 'UTC' } },
		{ id: 'evi', kind: 'event', x: 200, y: 350, width: 150, height: 60, start: Date.UTC(2026, 0, 2), icon: 'calendar', color: 'url(javascript:alert(1))' },
		{ id: 'tl', kind: 'themeline', x: 0, y: 480, icon: 'user', style: 'dotted' },
		{ id: 'tl2', kind: 'themeline', x: 0, y: 540, label: 'Plain line' }
	],
	links: [
		{ id: 'back', from: 'plain', to: 'iconbox', direction: 'back' },
		{ id: 'none', from: 'iconbox', to: 'ring' },
		{ id: 'fwd', from: 'ev', to: 'evi', direction: 'forward', style: 'dotted', label: 'next' }
	]
};
/** A 1 × 1 PNG. */
const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ICONS = { 'app-good': 'M2 2h20v20H2z', 'app-bad': 'M0 0"/><script>alert(1)</script><path d="' };

test.describe('exportSvg', () => {
	test('a well-formed, standalone document: every kind, links with arrows, dashes, labels, bends, a loop, rows, frames and pictures', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		const svg = await svgOf(h);
		const p = await parse(h, svg);
		expect(p.error).toBe(false);
		expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<svg')).toBe(true);
		expect([p.root, p.ns]).toEqual(['svg', 'http://www.w3.org/2000/svg']);
		expect(p.viewBox).toHaveLength(4);
		expect([p.width, p.height]).toEqual([p.viewBox[2], p.viewBox[3]]);
		expect(p.title).toBe('Case chart');
		expect(p.fontFamily.length).toBeGreaterThan(3);
		// every entity, by kind
		expect(new Set(Object.values(p.kinds))).toEqual(new Set(['icon', 'box', 'circle', 'text', 'event', 'themeline']));
		expect(Object.keys(p.kinds)).toHaveLength(14);
		// every drawable link (the dangling one is not), arrowheads for the directed ones
		expect(p.links.sort()).toEqual(['k1', 'k10', 'k12', 'k2', 'k3', 'k4', 'k5', 'k6', 'k7', 'k8', 'k9']);
		expect(p.arrows.sort()).toEqual(['k1', 'k2', 'k3', 'k5', 'k7', 'k8']);
		expect(Object.keys(p.labels).sort()).toEqual(['k1', 'k10', 'k4', 'k5', 'k8']);
		expect(p.dashes.k1).toBeNull();
		expect(p.dashes.k2).toMatch(/^\d+(\.\d+)? \d+(\.\d+)?$/);
		expect(p.dashes.k3).toMatch(/^0\.1 /);
		expect(p.paths.k10.at(-1)).toContain('Q');
		expect(p.paths.k5.at(-1)!.match(/L/g)).toHaveLength(3);
		// the text: labels, rows, link labels, a theme line's label and an event's date line
		for (const t of ['Ada Brook', '+1 555 0100', 'Analyst', 'calls', 'self', 'Ada Brook timeline', 'Meeting at the docks', 'Pier 4']) expect(p.texts).toContain(t);
		expect(p.texts.some((t) => /2026/.test(t))).toBe(true);
		// icons inline as paths, pictures embedded as data URLs, frames drawn
		expect(p.paths.p1.length).toBeGreaterThanOrEqual(2);
		// three entities show one picture: it is embedded once and used three times
		expect(p.images.length).toBe(1);
		expect(p.uses).toBe(3);
		for (const src of p.images) expect(src).toMatch(/^data:image\/png;base64,/);
		// standalone: no script, no external reference, every colour resolved
		expect(p.scripts).toBe(0);
		expect(svg).not.toMatch(/https?:\/\/(?!www\.w3\.org\/(2000\/svg|1999\/xlink)")/);
		expect(svg).not.toMatch(/var\(|light-dark\(|url\((?!#)/);
	});

	test('labels, names, ids, icon paths and colours are data: escaped, never markup', async ({ h }) => {
		const evil = '</text><script>alert(1)</script> & "quotes" \'apos\' <b>';
		const peers = [{ peer: 'x', name: '<img src=x onerror=alert(1)>', color: '#b3261e', cursor: { x: 10, y: 10 }, selection: ['a"b'] }];
		await mountApp(h, {}, { peers, icons: ICONS });
		await h.set('entities', [
			{ id: 'a"b', kind: 'box', x: 0, y: 0, width: 900, height: 60, label: evil },
			{ id: 'c', kind: 'icon', icon: 'app-bad', x: 0, y: 200, label: `bell\u0007 lone \uD800 surrogate`, color: 'url(javascript:alert(1))' }
		]);
		await h.set('links', [{ id: 'l<1>', from: 'a"b', to: 'c', label: evil }]);
		const svg = await svgOf(h, { overlays: true });
		const p = await parse(h, svg);
		expect(p.error).toBe(false);
		expect(p.scripts).toBe(0);
		expect(svg).not.toContain('<script');
		expect(svg).not.toContain('<b>');
		expect(svg).not.toContain('javascript');
		expect(p.texts).toContain(evil);
		expect(p.texts.filter((t) => t === evil)).toHaveLength(2);
		expect(p.texts).toContain('<img src=x onerror=alert(1)>');
		expect(p.texts).toContain('bell lone  surrogate');
		expect(p.kinds['a"b']).toBe('box');
		expect(p.links).toEqual(['l<1>']);
		// the app icon whose path data is markup is left out: the icon entity has no glyph paths
		expect(p.paths.c).toEqual([]);
	});

	test('the corners of the renderer: tiny icons, square frames, text bars, plain boxes, app icons, lines without labels, one-way arrows', async ({ h }) => {
		await mountApp(h, {}, { icons: ICONS });
		await h.set('entities', EDGE.entities);
		await h.set('links', EDGE.links);
		const svg = await svgOf(h);
		const p = await parse(h, svg);
		expect(p.error).toBe(false);
		expect(Object.keys(p.kinds).length).toBe(EDGE.entities.length);
		expect(p.arrows.sort()).toEqual(['back', 'fwd']);
		expect(p.dashes.fwd).toMatch(/^0\.1 /);
		expect(p.texts).toContain('Plain line');
		expect(p.texts).not.toContain('Tiny text');
		expect(p.texts).toContain('row');
		expect(p.paths.unknown).toEqual([]);
		expect(p.paths.bad).toEqual([]);
		expect(p.paths.sq.length).toBe(2);
		expect(p.paths.empty).toEqual([]);
		expect(svg).not.toContain('javascript');
	});

	test('scope: the selection (with the links between its entities), and the viewport (what is on screen)', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		const all = await parse(h, await svgOf(h));
		await h.set('selection', ['p1', 'p2', 'b1', 'k4']);
		const sel = await parse(h, await svgOf(h, { scope: 'selection' }));
		expect(Object.keys(sel.kinds).sort()).toEqual(['b1', 'p1', 'p2']);
		expect(sel.links.sort()).toEqual(['k1', 'k2', 'k3', 'k6']);
		expect(sel.viewBox[2]).toBeLessThan(all.viewBox[2]);
		expect(sel.viewBox[3]).toBeLessThan(all.viewBox[3]);
		await h.set('selection', []);
		const none = await parse(h, await svgOf(h, { scope: 'selection' }));
		expect(none.error).toBe(false);
		expect(Object.keys(none.kinds)).toEqual([]);
		expect(none.viewBox).toEqual([-24, -24, 48, 48]);
		await h.set('viewport', { x: 0, y: 0, zoom: 2 });
		const size = await h.stage.locator('.trn').boundingBox();
		const vp = await parse(h, await svgOf(h, { scope: 'viewport' }));
		expect(vp.viewBox[0]).toBe(0);
		expect(vp.viewBox[1]).toBe(0);
		expect(vp.viewBox[2]).toBeCloseTo(size!.width / 2, 0);
		expect(vp.viewBox[3]).toBeCloseTo(size!.height / 2, 0);
		expect(vp.kinds.p1).toBe('icon');
		expect(vp.kinds.c2).toBeUndefined();
		expect(vp.kinds.e2).toBeUndefined();
		expect(vp.links).toContain('k6');
		expect(vp.links).not.toContain('k7');
	});

	test('overlays: selection outlines and presence only when asked', async ({ h }) => {
		const peers = [
			{ peer: 'u1', name: 'Grace', color: '#b3261e', cursor: { x: 200, y: 150 }, selection: ['p1', 'k5', 'missing'], dragging: ['p1'] },
			{ peer: 'u2', name: 'Linus', color: '#1e7a3c', cursor: null, selection: ['c1'] },
			{ peer: 'u3', name: 'Bad colour', color: 'url(javascript:alert(1))', cursor: { x: 400, y: 500 } },
			{ peer: 'u4', name: 'Lost', color: '#000000', cursor: { x: Number.NaN, y: 0 }, selection: ['missing'] }
		];
		await mountApp(h, { sample: 'kinds' }, { peers });
		await h.set('selection', ['p1', 'k1', 'l1', 'k6', 'c1']);
		const off = await parse(h, await svgOf(h));
		const on = await parse(h, await svgOf(h, { overlays: true }));
		for (const p of [off, on]) expect(p.error).toBe(false);
		expect(off.texts).not.toContain('Grace');
		expect(on.texts.filter((t) => t === 'Grace')).toHaveLength(2);
		expect(on.texts.filter((t) => t === 'Linus')).toHaveLength(1);
		expect(on.texts).toContain('Bad colour');
		expect(on.texts).not.toContain('Lost');
		expect(on.elements).toBeGreaterThan(off.elements + 10);
		expect(on.attrs).toContain('0.5');
		// the selection's outlines only cover what is in the picture
		await h.set('selection', ['p1']);
		const part = await parse(h, await svgOf(h, { overlays: true, scope: 'selection' }));
		expect(part.texts).not.toContain('Linus');
	});

	test('background: the theme surface by default, none when transparent', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		const theme = await parse(h, await svgOf(h));
		const clear = await parse(h, await svgOf(h, { background: 'transparent' }));
		expect(theme.background).toMatch(/^#[0-9a-f]{6}$/);
		expect(luminance(theme.background!)).toBeGreaterThan(200);
		expect(clear.background).toBeNull();
	});

	for (const named of [null, 'tactile'] as const)
		test(`theme: dark differs from light, and each matches the page in that theme (${named ?? 'classic'})`, async ({ h }) => {
			if (named) await h.trussTheme(named);
			await h.theme('light');
			await mountApp(h, { sample: 'kinds' });
			// every export numbers its ids afresh: compare without them
			const svg = async (o: Record<string, unknown> = {}) => (await svgOf(h, o)).replace(/\btrn-[^"#)\s]+/g, 'ID');
			const light = await svg({ theme: 'light' });
			const dark = await svg({ theme: 'dark' });
			const current = await svg();
			expect(dark).not.toBe(light);
			expect(current).toBe(light);
			const [pl, pd] = [await parse(h, light), await parse(h, dark)];
			expect(luminance(pd.background!)).toBeLessThan(luminance(pl.background!));
			await h.theme('dark');
			await h.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
			expect(await svg()).toBe(dark);
			expect(await svg({ theme: 'light' })).toBe(light);
			// the probe leaves nothing behind
			expect(await h.stage.locator('.trn > div[aria-hidden]').count()).toBe(0);
		});

	test('emphasis: hidden items are left out, dimmed ones translucent, highlighted ones haloed', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { emphasis: { hidden: ['p3'], dimmed: ['b1', 'k1', 'l2'], highlighted: ['c1', 'k5', 'l1'] } });
		const p = await parse(h, await svgOf(h));
		expect(p.kinds.p3).toBeUndefined();
		expect(p.links).not.toContain('k4');
		expect(p.opacity.b1).toBe('0.25');
		expect(p.opacity.k1).toBe('0.25');
		expect(p.opacity.l2).toBe('0.25');
		expect(p.opacity.c1).toBeNull();
		expect(p.paths.c1.length).toBeGreaterThan(2);
		expect(p.paths.k5).toHaveLength(2);
		expect(p.paths.l1[0]).toMatch(/^M-?\d+(\.\d+)? \d+(\.\d+)?H/);
	});

	test('read-only charts export, print and draw PNGs too', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { readonly: true });
		expect((await parse(h, await svgOf(h))).error).toBe(false);
		expect((await pngOf(h)).type).toBe('image/png');
	});

	test('pictures: raster data URLs as they are, other images redrawn as PNG, unreadable or unloaded ones as the icon', async ({ h }) => {
		const svgPic = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><rect width="4" height="4" fill="red"/></svg>')}`;
		await mountApp(h);
		await h.set('entities', [
			{ id: 'a', kind: 'icon', icon: 'user', x: 0, y: 0, picture: svgPic },
			{ id: 'b', kind: 'box', x: 100, y: 0, width: 120, height: 60, picture: '/no-such-picture.png' },
			{ id: 'c', kind: 'circle', x: 300, y: 0, size: 60, icon: 'user', picture: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }
		]);
		await h.set('links', []);
		// the SVG picture loads through the canvas first (it is drawn when ready)
		await expect.poll(async () => (await parse(h, await svgOf(h))).images.length, { timeout: 5000 }).toBe(2);
		const p = await parse(h, await svgOf(h));
		expect(p.images[0]).toMatch(/^data:image\/png;base64,/);
		expect(p.images[1]).toBe('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
		expect(p.paths.b).toHaveLength(1);
		// a picture that cannot be read back (another origin) is its icon
		await h.page.evaluate(() => {
			const proto = HTMLCanvasElement.prototype as any;
			proto.__toDataURL = proto.toDataURL;
			proto.toDataURL = () => {
				throw new DOMException('tainted', 'SecurityError');
			};
		});
		try {
			const q = await parse(h, await svgOf(h));
			expect(q.images).toEqual(['data:image/gif;base64,R0lGODlhAQABAAAAACw=']);
			expect(q.paths.a.length).toBeGreaterThan(0);
		} finally {
			await h.page.evaluate(() => {
				const proto = HTMLCanvasElement.prototype as any;
				proto.toDataURL = proto.__toDataURL;
			});
		}
	});
});

test.describe('exportPng', () => {
	const dims = (bytes: number[]) => {
		const be = (o: number) => ((bytes[o] << 24) | (bytes[o + 1] << 16) | (bytes[o + 2] << 8) | bytes[o + 3]) >>> 0;
		return [be(16), be(20)];
	};
	test('a real PNG at scale 2 (the default), of the SVG’s picture; transparent, themed and dark backgrounds', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		const p = await parse(h, await svgOf(h));
		const png = await pngOf(h, { scale: 2 });
		expect(png.type).toBe('image/png');
		expect(png.bytes.slice(0, 8)).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
		expect(String.fromCharCode(...png.bytes.slice(12, 16))).toBe('IHDR');
		expect(dims(png.bytes)).toEqual([p.viewBox[2] * 2, p.viewBox[3] * 2]);
		expect([png.width, png.height]).toEqual([p.viewBox[2] * 2, p.viewBox[3] * 2]);
		expect(png.corner[3]).toBe(255);
		// devicePixelRatio 1 here: the default is 2
		const def = await pngOf(h, { scale: Number.NaN });
		expect([def.width, def.height]).toEqual([png.width, png.height]);
		const one = await pngOf(h, { scale: 1 });
		expect([one.width, one.height]).toEqual([p.viewBox[2], p.viewBox[3]]);
		const clear = await pngOf(h, { background: 'transparent', overlays: true });
		expect(clear.corner[3]).toBe(0);
		const dark = await pngOf(h, { theme: 'dark' });
		expect(dark.corner.slice(0, 3).reduce((a, b) => a + b)).toBeLessThan(png.corner.slice(0, 3).reduce((a, b) => a + b));
		expect(await h.stage.locator('.trn > div[aria-hidden]').count()).toBe(0);
	});

	test('an oversized chart is drawn at a lower scale, with a warning, instead of failing', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60 },
			{ id: 'z', kind: 'box', x: 60000, y: 40000, width: 120, height: 60 }
		]);
		await h.set('links', []);
		const png = await pngOf(h, { scale: 2 });
		expect(png.type).toBe('image/png');
		expect(png.width).toBeLessThanOrEqual(16384);
		expect(png.height).toBeLessThanOrEqual(16384);
		// 16,777,216 pixels in all: the smallest area limit among current browsers
		expect(png.width * png.height).toBeLessThanOrEqual(16_777_216);
		expect(png.width * png.height).toBeGreaterThan(16_000_000);
		expect(h.warnings.join('\n')).toMatch(/exportPng: .* is over the canvas limits; drawn at scale 0\.\d+ instead/);
		h.warnings.length = 0;
		const cap = await h.lib('networkExport.pngScale', 100, 100, 3);
		expect(cap).toEqual({ scale: 3, capped: false });
		expect((await h.lib('networkExport.pngScale', 100000, 10, 2)).scale).toBeCloseTo(16384 / 100000);
		expect((await h.lib('networkExport.pngScale', 0, 0, 2)).capped).toBe(false);
	});

	test('a picture from another origin without CORS taints the canvas: the PNG is drawn again, on a fresh canvas, with its icon, and a warning', async ({ h }) => {
		// the page is on one origin; the picture comes from the other name of the same server (localhost / 127.0.0.1), with no CORS headers
		const origin = await h.page.evaluate(() => location.origin);
		const other = origin.includes('localhost') ? origin.replace('localhost', '127.0.0.1') : origin.replace('127.0.0.1', 'localhost');
		const url = [other, `taint-${Date.now()}.png`].join('/');
		await h.page.route(url, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from(PNG_1PX, 'base64') }));
		try {
			await mountApp(h);
			await h.set('entities', [
				{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60, label: 'Tainted', picture: url },
				{ id: 'b', kind: 'icon', icon: 'user', x: 300, y: 0 }
			]);
			await h.set('links', []);
			// once the picture has loaded (and is drawn on the live canvas), the export canvas is tainted by it
			await expect
				.poll(async () => {
					const r = (await call(h, 'exportPng')) as Settled<Png>;
					expect(r.ok, r.ok ? '' : r.error).toBe(true);
					return h.warnings.some((w) => w.includes('a picture cannot be exported'));
				}, { timeout: 10_000 })
				.toBe(true);
			h.warnings.length = 0;
			// the SVG draws it as its icon too
			const p = await parse(h, await svgOf(h));
			expect(p.images).toEqual([]);
		} finally {
			await h.page.unroute(url);
		}
	});

	test('a canvas that cannot encode is tried again at half the scale (three times, with warnings), then rejects', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		const full = await pngOf(h, { scale: 2 });
		// one failure: half the size, with a warning
		await h.page.evaluate(() => {
			const proto = HTMLCanvasElement.prototype as any;
			proto.__toBlob ??= proto.toBlob;
			let first = true;
			proto.toBlob = function (cb: (b: Blob | null) => void, ...a: unknown[]) {
				if (first) return ((first = false), cb(null));
				return proto.__toBlob.call(this, cb, ...a);
			};
		});
		try {
			const half = await pngOf(h, { scale: 2 });
			expect([half.width, half.height]).toEqual([full.width / 2, full.height / 2]);
		} finally {
			await h.page.evaluate(() => {
				const proto = HTMLCanvasElement.prototype as any;
				proto.toBlob = proto.__toBlob;
			});
		}
		expect(h.warnings).toEqual([expect.stringMatching(/exportPng: the browser could not encode the PNG; trying again at scale 1\.000/)]);
		h.warnings.length = 0;
		for (const mode of ['null', 'throw']) {
			await h.page.evaluate((m) => {
				const proto = HTMLCanvasElement.prototype as any;
				proto.__toBlob ??= proto.toBlob;
				proto.toBlob = m === 'null' ? (cb: (b: Blob | null) => void) => cb(null) : () => { throw new DOMException('tainted', 'SecurityError'); };
			}, mode);
			try {
				const r = (await call(h, 'exportPng')) as Settled<Png>;
				expect(r.ok).toBe(false);
				expect((r as { error: string }).error).toMatch(mode === 'null' ? /^EncodingError/ : /^SecurityError/);
				// three smaller tries before giving up
				expect(h.warnings).toHaveLength(mode === 'null' ? 3 : 0);
				h.warnings.length = 0;
			} finally {
				await h.page.evaluate(() => {
					const proto = HTMLCanvasElement.prototype as any;
					proto.toBlob = proto.__toBlob;
				});
			}
		}
	});
});

test.describe('print', () => {
	/** Stubs window.print: records the pages it would print (and their print styles), then fires afterprint, or throws. */
	const stubPrint = (h: Harness, mode: 'after' | 'throw' | 'hold' = 'after') =>
		h.page.evaluate((m) => {
			const w = window as any;
			w.__realPrint ??= w.print;
			w.__printed = [];
			w.print = () => {
				const box = document.querySelector('body > .trn-print');
				w.__printed.push({
					pages: [...(box?.querySelectorAll('.trn-print-page') ?? [])].map((p) => ({ cls: p.className, viewBox: p.querySelector('svg')!.getAttribute('viewBox'), width: p.querySelector('svg')!.getAttribute('width'), height: p.querySelector('svg')!.getAttribute('height') })),
					html: document.documentElement.classList.contains('trn-printing'),
					styled: box?.querySelectorAll('[style]').length ?? -1,
					ids: [...(box?.querySelectorAll('[id]') ?? [])].map((e) => e.id),
					refs: [...(box?.querySelectorAll('[clip-path]') ?? [])].map((e) => e.getAttribute('clip-path'))
				});
				if (m === 'throw') throw new Error('no printer');
				if (m === 'after') setTimeout(() => dispatchEvent(new Event('afterprint')), 10);
			};
		}, mode);
	const unstub = (h: Harness) => h.page.evaluate(() => { const w = window as any; if (w.__realPrint) w.print = w.__realPrint; });
	const printed = (h: Harness) => h.page.evaluate(() => (window as any).__printed);
	const leftovers = (h: Harness) => h.page.evaluate(() => [document.querySelectorAll('.trn-print').length, document.documentElement.classList.contains('trn-printing')]);

	test('builds one SVG per page in a print-only container (no inline style), removed after afterprint', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' }, { peers: [{ peer: 'u', name: 'Grace', color: '#b3261e', selection: ['k5'] }] });
		await stubPrint(h);
		try {
			const r = (await call(h, 'print', { overlays: true })) as Settled<void>;
			expect(r.ok).toBe(true);
			const [one] = await printed(h);
			expect(one.html).toBe(true);
			expect(one.styled).toBe(0);
			expect(one.pages.length).toBeGreaterThanOrEqual(1);
			expect(one.pages[0].cls).toMatch(/^trn-print-page trn-a4-(portrait|landscape)$/);
			expect(one.pages[0].width).toMatch(/mm$/);
			// every page its own ids, and references to them
			expect(new Set(one.ids).size).toBe(one.ids.length);
			for (const ref of one.refs) expect(one.ids).toContain(/url\(#(.+)\)/.exec(ref)![1]);
			expect(await leftovers(h)).toEqual([0, false]);
		} finally {
			await unstub(h);
		}
	});

	test('a large chart is cut into pages; page size and orientation are honoured; the print style shows only the pages', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60, label: 'Far left' },
			{ id: 'z', kind: 'box', x: 2400, y: 300, width: 120, height: 60, label: 'Far right' }
		]);
		await h.set('links', [{ id: 'az', from: 'a', to: 'z', label: 'far' }]);
		await stubPrint(h, 'hold');
		try {
			const pending = h.page.evaluate(() => (window as any).__h.call('print', { pageSize: 'a3', orientation: 'portrait' }));
			await expect.poll(async () => (await printed(h)).length).toBe(1);
			const [one] = await printed(h);
			expect(one.pages.length).toBeGreaterThan(1);
			for (const p of one.pages) expect(p.cls).toBe('trn-print-page trn-a3-portrait');
			// under print media, only the pages show
			await h.page.emulateMedia({ media: 'print' });
			try {
				const shown = await h.page.evaluate(() => [getComputedStyle(document.querySelector('.trn-print')!).display, [...document.body.children].filter((c) => !c.classList.contains('trn-print')).map((c) => getComputedStyle(c).display)]);
				expect(shown[0]).toBe('block');
				expect(new Set(shown[1])).toEqual(new Set(['none']));
			} finally {
				// the print media query turning false settles a print whose afterprint never comes
				await h.page.emulateMedia({ media: null });
			}
			expect(((await pending) as Settled<void>).ok).toBe(true);
			expect(await leftovers(h)).toEqual([0, false]);
			// the automatic orientation: fewest pages (this wide chart prints landscape)
			await stubPrint(h);
			expect(((await call(h, 'print', { pageSize: 'letter' })) as Settled<void>).ok).toBe(true);
			expect((await printed(h))[0].pages[0].cls).toBe('trn-print-page trn-letter-landscape');
		} finally {
			await unstub(h);
		}
	});

	test('a failing print dialog rejects and cleans up; a second print ends the first; unmounting ends a print', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		await stubPrint(h, 'throw');
		try {
			const r = (await call(h, 'print')) as Settled<void>;
			expect(r).toEqual({ ok: false, error: 'Error: no printer' });
			expect(await leftovers(h)).toEqual([0, false]);
			await stubPrint(h, 'hold');
			const first = h.page.evaluate(() => (window as any).__h.call('print'));
			await expect.poll(async () => (await printed(h)).length).toBe(1);
			const second = h.page.evaluate(() => (window as any).__h.call('print', { orientation: 'landscape' }));
			expect(((await first) as Settled<void>).ok).toBe(true);
			await expect.poll(async () => (await printed(h)).length).toBe(2);
			expect(await h.page.evaluate(() => document.querySelectorAll('.trn-print').length)).toBe(1);
			await h.reset();
			expect(((await second) as Settled<void>).ok).toBe(true);
			expect(await leftovers(h)).toEqual([0, false]);
		} finally {
			await unstub(h);
		}
	});

	test('printPlan: fewest pages, ties by shape, an unknown size as a4', async ({ h }) => {
		const plan = (r: object, ...a: unknown[]) => h.lib('networkExport.printPlan', r, ...a);
		const small = { x: 0, y: 0, width: 300, height: 100 };
		expect((await plan(small)).orientation).toBe('landscape');
		expect((await plan({ ...small, width: 100, height: 300 })).orientation).toBe('portrait');
		const tall = await plan({ x: 0, y: 0, width: 700, height: 3000 });
		expect(tall.orientation).toBe('portrait');
		expect(tall.pages).toHaveLength(tall.cols * tall.rows);
		const wide = await plan({ x: 0, y: 0, width: 3000, height: 700 });
		expect(wide.orientation).toBe('landscape');
		const odd = await plan(small, 'tabloid', 'portrait');
		expect([odd.pageSize, odd.orientation, odd.pages.length]).toEqual(['a4', 'portrait', 1]);
		expect(odd.paper).toEqual({ width: 189, height: 276 });
	});
});

test.describe('the export helpers', () => {
	test('schemeTokens reads :root rules (dark or light), through layers and @supports, skipping @media and unreadable sheets', async ({ h }) => {
		await mountApp(h);
		const got = await h.page.evaluate(() => {
			const { schemeTokens } = (window as any).__h.lib.networkExport;
			const sheet = new CSSStyleSheet();
			sheet.replaceSync(`:root { --a: 1; color: red } :root[data-theme='dark'] { --a: 2 } @media (min-width: 1px) { :root[data-theme='dark'] { --b: 3 } } @layer x { :root[data-theme="dark"] { --c: 4 } } @supports (color: red) { :root { --d: 5 } } .other { --e: 6 }`);
			const locked = { get cssRules(): CSSRuleList { throw new DOMException('cross-origin', 'SecurityError'); } };
			const map = (m: Map<string, string>) => Object.fromEntries(m);
			return { dark: map(schemeTokens('dark', [sheet, locked])), light: map(schemeTokens('light', [sheet])), page: schemeTokens('dark').size > 10 };
		});
		expect(got.dark).toEqual({ '--a': '2', '--c': '4' });
		expect(got.light).toEqual({ '--a': '1', '--d': '5' });
		expect(got.page).toBe(true);
	});

	test('roundRect scales radii that do not fit; esc drops what XML cannot hold', async ({ h }) => {
		expect(await h.lib('networkExportSvg.roundRect', 0, 0, 10, 10, [10, 10, 0, 0])).toBe('M5 0H5A5 5 0 0 1 10 5V10A0 0 0 0 1 10 10H0A0 0 0 0 1 0 10V5A5 5 0 0 1 5 0Z');
		expect(await h.lib('networkExportSvg.esc', 'a\u0000b<&>"\'\uDC00\uD83D\uDE00')).toBe('ab&lt;&amp;&gt;&quot;&#39;\uD83D\uDE00');
	});
});

test.describe('after unmount', () => {
	test('exportSvg, exportPng and print reject with an InvalidStateError', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		await call(h, 'keep');
		await h.reset();
		const got = await h.page.evaluate(async () => {
			const net = (window as any).__net;
			const name = (p: Promise<unknown>) => p.then(() => 'resolved', (e: Error) => `${e.name}: ${e.message}`);
			const out = [await name(net.exportSvg()), await name(net.exportPng()), await name(net.print())];
			delete (window as any).__net;
			return out;
		});
		expect(got).toEqual([
			'InvalidStateError: truss-network: exportSvg needs a mounted chart',
			'InvalidStateError: truss-network: exportPng needs a mounted chart',
			'InvalidStateError: truss-network: print needs a mounted chart'
		]);
	});
});

test.describe('export review fixes', () => {
	const GIF = 'data:image/gif;base64,R0lGODlhAQABAAAAACw=';

	test('one picture shared by 300 entities is embedded once, in <defs>, and used 300 times (href and xlink:href); every export has its own ids', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', Array.from({ length: 300 }, (_, i) => ({ id: `p${i}`, kind: 'icon', icon: 'user', x: (i % 20) * 80, y: Math.floor(i / 20) * 80, picture: GIF })));
		await h.set('links', []);
		const svg = await svgOf(h);
		const p = await parse(h, svg);
		expect(p.error).toBe(false);
		expect(p.images).toEqual([GIF]);
		expect(p.uses).toBe(300);
		// one <image>, its URL in href and xlink:href
		expect(svg.split('<image').length - 1).toBe(1);
		expect(svg.split(GIF).length - 1).toBe(2);
		const refs = await h.page.evaluate((src) => {
			const d = new DOMParser().parseFromString(src, 'image/svg+xml');
			const XL = 'http://www.w3.org/1999/xlink';
			const use = d.querySelector('use')!;
			const image = d.querySelector('defs image')!;
			return { href: use.getAttribute('href'), xlink: use.getAttributeNS(XL, 'href'), image: image.getAttributeNS(XL, 'href') === image.getAttribute('href') };
		}, svg);
		expect(refs.href).toMatch(/^#trn-/);
		expect(refs.xlink).toBe(refs.href);
		expect(refs.image).toBe(true);
		// a second export numbers its ids afresh: both can sit in one page
		const q = await parse(h, await svgOf(h));
		expect(p.ids.length).toBeGreaterThan(0);
		expect(q.ids.filter((id) => p.ids.includes(id))).toEqual([]);
	});

	test('past the picture budget, the rest are drawn as their icons, with a warning', async ({ h }) => {
		await mountApp(h);
		// two 6 MB raster pictures (a 1-pixel PNG with bytes after its end, which decoders ignore): the second is over the 8 MB budget
		await h.page.evaluate((png) => {
			const head = atob(png);
			const big = (n: number) => `data:image/png;base64,${btoa(head + String.fromCharCode(n).repeat(4_500_000))}`;
			(window as any).__h.set('entities', [
				{ id: 'a', kind: 'icon', icon: 'user', x: 0, y: 0, picture: big(1) },
				{ id: 'b', kind: 'icon', icon: 'user', x: 100, y: 0, picture: big(2) }
			]);
			(window as any).__h.set('links', []);
		}, PNG_1PX);
		const p = await parse(h, await svgOf(h));
		expect(p.images).toHaveLength(1);
		expect(p.paths.b.length).toBeGreaterThan(0);
		expect(h.warnings).toEqual([expect.stringMatching(/exportSvg: the pictures are over 8 MB; the rest are drawn as their icons/)]);
		h.warnings.length = 0;
		// the budget itself
		const over = await h.page.evaluate(() => {
			const { pictureSource } = (window as any).__h.lib.networkExport;
			const src = pictureSource(() => null, 30);
			const a = src.get('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
			const b = src.get('data:image/gif;base64,R0lGODlhAQABAAAAACw=');
			const c = src.get('data:image/gif;base64,R0lGODlhAQABAIAAACw=');
			return [a === b, c, src.over];
		});
		expect(over).toEqual([true, null, true]);
	});

	test('viewport: a link crossing the view with both ends off screen is kept', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [
			{ id: 'w', kind: 'box', x: -2000, y: 100, width: 120, height: 40 },
			{ id: 'e', kind: 'box', x: 3000, y: 100, width: 120, height: 40 },
			{ id: 'far', kind: 'box', x: -2000, y: 2000, width: 120, height: 40 }
		]);
		await h.set('links', [{ id: 'across', from: 'w', to: 'e', label: 'across' }, { id: 'away', from: 'w', to: 'far' }]);
		await h.set('viewport', { x: 0, y: 0, zoom: 1 });
		const p = await parse(h, await svgOf(h, { scope: 'viewport' }));
		expect(Object.keys(p.kinds)).toEqual([]);
		expect(p.links).toEqual(['across']);
		expect((await pngOf(h, { scope: 'viewport', scale: 1 })).type).toBe('image/png');
	});

	test('a box radius that is not a finite number draws the default corner (SVG and canvas), a negative one square', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [
			{ id: 'nan', kind: 'box', x: 0, y: 0, width: 120, height: 40, radius: Number.NaN },
			{ id: 'str', kind: 'box', x: 200, y: 0, width: 120, height: 40, radius: '8' },
			{ id: 'neg', kind: 'box', x: 400, y: 0, width: 120, height: 40, radius: -5 }
		]);
		await h.set('links', []);
		const svg = await svgOf(h);
		expect(svg).not.toContain('NaN');
		const p = await parse(h, svg);
		expect(p.paths.nan[0]).toContain('A4 4');
		expect(p.paths.str[0]).toContain('A4 4');
		expect(p.paths.neg[0]).toContain('A0 0');
		expect((await pngOf(h, { scale: 1 })).type).toBe('image/png');
	});

	test('an export during a drag uses the document positions, not the half-moved ones', async ({ h }) => {
		await mountApp(h, { apply: 'none' });
		await h.set('entities', [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 40 },
			{ id: 'b', kind: 'box', x: 300, y: 0, width: 120, height: 40 }
		]);
		await h.set('links', [{ id: 'ab', from: 'a', to: 'b' }]);
		const before = await parse(h, await svgOf(h));
		const a = await client(h, { x: 360, y: 20 });
		const b = await client(h, { x: 360, y: 320 });
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		for (let i = 1; i <= 4; i++) await h.page.mouse.move(a.x, a.y + ((b.y - a.y) * i) / 4);
		try {
			const during = await parse(h, await svgOf(h));
			expect(during.viewBox).toEqual(before.viewBox);
			expect(during.paths.ab).toEqual(before.paths.ab);
			expect((await pngOf(h, { scale: 1 })).height).toBe(before.viewBox[3]);
		} finally {
			await h.page.mouse.up();
		}
		await h.settle(700);
	});
});

test.describe('print review fixes', () => {
	/** Stubs window.print, recording the entity ids on every page, then fires afterprint. */
	const stub = (h: Harness) =>
		h.page.evaluate(() => {
			const w = window as any;
			w.__realPrint ??= w.print;
			w.__printed = [];
			w.print = () => {
				w.__printed.push([...document.querySelectorAll('body > .trn-print .trn-print-page')].map((p) => [...p.querySelectorAll('[data-kind]')].map((e) => e.getAttribute('data-id'))));
				setTimeout(() => dispatchEvent(new Event('afterprint')), 10);
			};
		});
	const unstub = (h: Harness) => h.page.evaluate(() => { const w = window as any; if (w.__realPrint) w.print = w.__realPrint; });
	const printed = (h: Harness): Promise<string[][][]> => h.page.evaluate(() => (window as any).__printed);

	test('each page holds only what shows on it; past 100 pages the chart shrinks to fit, with a warning; fit page and fit across', async ({ h }) => {
		await mountApp(h);
		await h.set('entities', [
			{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60, label: 'Left' },
			{ id: 'z', kind: 'box', x: 2400, y: 0, width: 120, height: 60, label: 'Right' }
		]);
		await h.set('links', []);
		await stub(h);
		try {
			expect(((await call(h, 'print', { orientation: 'portrait' })) as Settled<void>).ok).toBe(true);
			const [pages] = await printed(h);
			expect(pages.length).toBeGreaterThan(2);
			expect(pages[0]).toEqual(['a']);
			expect(pages.at(-1)).toEqual(['z']);
			for (const p of pages.slice(1, -1)) expect(p).toEqual([]);
			// fit: one page, or at most two pages across
			await stub(h);
			expect(((await call(h, 'print', { fit: 'page' })) as Settled<void>).ok).toBe(true);
			expect(await printed(h)).toEqual([[['a', 'z']]]);
			await stub(h);
			expect(((await call(h, 'print', { fit: 2, orientation: 'portrait' })) as Settled<void>).ok).toBe(true);
			expect((await printed(h))[0]).toHaveLength(2);
			// a huge chart: 100 pages at most
			await h.set('entities', [
				{ id: 'a', kind: 'box', x: 0, y: 0, width: 120, height: 60 },
				{ id: 'z', kind: 'box', x: 60000, y: 40000, width: 120, height: 60 }
			]);
			await stub(h);
			expect(((await call(h, 'print')) as Settled<void>).ok).toBe(true);
			const [huge] = await printed(h);
			expect(huge.length).toBeLessThanOrEqual(100);
			expect(huge.length).toBeGreaterThan(50);
			expect(h.warnings).toEqual([expect.stringMatching(/print: the chart would take more than 100 pages; it prints at \d+% on \d+\./)]);
			h.warnings.length = 0;
		} finally {
			await unstub(h);
		}
		const plan = (...a: unknown[]) => h.lib('networkExport.printPlan', { x: 0, y: 0, width: 5000, height: 300 }, ...a);
		const across = await plan('a4', 'landscape', 3);
		expect(across.cols).toBe(3);
		expect(across.rows).toBe(1);
		expect(across.scale).toBeLessThan(1);
		expect((await plan('a4', 'landscape', 1000)).scale).toBe(1);
		expect((await plan('a4', 'landscape', 'page')).pages).toHaveLength(1);
		expect((await plan('a4', 'landscape', 0)).scale).toBe(1);
	});

	/** Runs printPages against a stand-in window: what the dialog does (`mode`), then what comes after it returns (`then`). */
	const job = (h: Harness, mode: 'hold' | 'early', then: string[]) =>
		h.page.evaluate(
			async ([m, steps]) => {
				const { printPages, printPlan } = (window as any).__h.lib.networkExport;
				const et = new EventTarget();
				const mql = Object.assign(new EventTarget(), { matches: false });
				const seen: string[] = [];
				const has = () => [document.querySelectorAll('.trn-print').length, document.documentElement.classList.contains('trn-printing')].join(':');
				const win = {
					document,
					addEventListener: et.addEventListener.bind(et),
					removeEventListener: et.removeEventListener.bind(et),
					matchMedia: () => mql,
					print: () => {
						if (m === 'early') et.dispatchEvent(new Event('afterprint'));
						// an early afterprint (Safari) must not take the pages away before they print
						seen.push(`print ${has()}`);
					}
				};
				const tick = () => new Promise((r) => setTimeout(r, 0));
				const page = '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>';
				const j = printPages([page], printPlan({ x: 0, y: 0, width: 100, height: 100 }), win);
				let state = 'pending';
				j.done.then(() => (state = 'done'));
				for (const s of steps) {
					await tick();
					seen.push(`${state} ${has()}`);
					if (s === 'media-on' || s === 'media-off') {
						const e = Object.assign(new Event('change'), { matches: s === 'media-on' });
						mql.dispatchEvent(e);
					} else if (s === 'second') {
						const k = printPages([page], printPlan({ x: 0, y: 0, width: 100, height: 100 }), win);
						(window as any).__second = k;
					} else if (s === 'end-second') (window as any).__second.cancel();
					else if (s !== 'wait') et.dispatchEvent(new Event(s));
				}
				await tick();
				seen.push(`${state} ${has()}`);
				return seen;
			},
			[mode, then] as const
		);

	test('printPages settles when afterprint never comes: focus, a pointer move or a key after print() returns, or the print media query turning false', async ({ h }) => {
		await mountApp(h);
		for (const e of ['focus', 'pointermove', 'keydown'])
			expect(await job(h, 'hold', ['wait', e]), e).toEqual(['print 1:true', 'pending 1:true', 'pending 1:true', 'done 0:false']);
		expect(await job(h, 'hold', ['media-on', 'media-off'])).toEqual(['print 1:true', 'pending 1:true', 'pending 1:true', 'done 0:false']);
		expect(await job(h, 'hold', ['afterprint'])).toEqual(['print 1:true', 'pending 1:true', 'done 0:false']);
	});

	test('printPages: an afterprint fired during print() (Safari) settles only once it returns, with the pages still there while it prints', async ({ h }) => {
		await mountApp(h);
		expect(await job(h, 'early', [])).toEqual(['print 1:true', 'done 0:false']);
	});

	test('printPages: a new print settles the pending one first (its pages never print with the new one); the html class is counted', async ({ h }) => {
		await mountApp(h);
		// the second job’s own print sees one container; the first is done; the class stays until the second ends
		expect(await job(h, 'hold', ['second', 'wait', 'end-second'])).toEqual(['print 1:true', 'pending 1:true', 'print 1:true', 'done 1:true', 'done 1:true', 'done 0:false']);
	});
});

test.describe('print: the fallback page margin', () => {
	/** Unnamed @page rules with a margin: in the adopted style sheets, and in the document's own (the component's among them). */
	const rules = (h: Harness) =>
		h.page.evaluate(() => {
			const count = (sheets: Iterable<CSSStyleSheet>) => {
				let n = 0;
				for (const s of sheets) {
					let list: CSSRuleList;
					try {
						list = s.cssRules;
					} catch {
						continue;
					}
					for (const r of list) if (r instanceof CSSPageRule && r.selectorText === '' && r.style.getPropertyValue('margin')) n++;
				}
				return n;
			};
			return { adopted: count(document.adoptedStyleSheets), sheets: count(document.styleSheets) };
		});
	/** Stubs window.print: records the rules while the dialog is open; `throw` fails, `hold` never reports it closed. */
	const stub = (h: Harness, mode: 'hold' | 'throw') =>
		h.page.evaluate((m) => {
			const w = window as any;
			w.__realPrint ??= w.print;
			w.__during = [];
			w.print = () => {
				w.__during.push(document.adoptedStyleSheets.some((s) => [...s.cssRules].some((r) => r instanceof CSSPageRule && r.selectorText === '' && r.style.getPropertyValue('margin') === '10mm')));
				if (m === 'throw') throw new Error('no printer');
			};
		}, mode);
	const unstub = (h: Harness) => h.page.evaluate(() => { const w = window as any; if (w.__realPrint) w.print = w.__realPrint; });
	const during = (h: Harness): Promise<boolean[]> => h.page.evaluate(() => (window as any).__during);

	test('is adopted only while a chart print is pending, and removed on every way a print ends', async ({ h }) => {
		await mountApp(h, { sample: 'kinds' });
		expect(await rules(h)).toEqual({ adopted: 0, sheets: 0 });
		try {
			// settled by a fallback (a pointer move after print() returned)
			await stub(h, 'hold');
			const a = h.page.evaluate(() => (window as any).__h.call('print'));
			await expect.poll(async () => (await during(h)).length).toBe(1);
			expect(await rules(h)).toEqual({ adopted: 1, sheets: 0 });
			await h.page.evaluate(() => dispatchEvent(new PointerEvent('pointermove')));
			expect(((await a) as { ok: boolean }).ok).toBe(true);
			expect(await during(h)).toEqual([true]);
			expect(await rules(h)).toEqual({ adopted: 0, sheets: 0 });
			// a second print replacing a pending one: still one rule, gone after
			await stub(h, 'hold');
			const b = h.page.evaluate(() => (window as any).__h.call('print'));
			await expect.poll(async () => (await during(h)).length).toBe(1);
			const c = h.page.evaluate(() => (window as any).__h.call('print'));
			await b;
			await expect.poll(async () => (await during(h)).length).toBe(2);
			expect(await rules(h)).toEqual({ adopted: 1, sheets: 0 });
			// unmounting ends it
			await h.reset();
			await c;
			expect(await rules(h)).toEqual({ adopted: 0, sheets: 0 });
			// a dialog that cannot open
			await mountApp(h, { sample: 'kinds' });
			await stub(h, 'throw');
			expect(((await call(h, 'print')) as { ok: boolean }).ok).toBe(false);
			expect(await during(h)).toEqual([true]);
			expect(await rules(h)).toEqual({ adopted: 0, sheets: 0 });
		} finally {
			await unstub(h);
		}
	});

	test('is left out where constructed style sheets are not available (never a global rule instead)', async ({ h }) => {
		await mountApp(h);
		const got = await h.page.evaluate(async () => {
			const { printPages, printPlan } = (window as any).__h.lib.networkExport;
			// a document without a window (no CSSStyleSheet to construct)
			const doc = document.implementation.createHTMLDocument('print');
			const et = new EventTarget();
			const mql = Object.assign(new EventTarget(), { matches: false });
			let seen = '';
			const win = {
				document: doc,
				addEventListener: et.addEventListener.bind(et),
				removeEventListener: et.removeEventListener.bind(et),
				matchMedia: () => mql,
				print: () => (seen = `${doc.querySelectorAll('.trn-print').length} ${doc.adoptedStyleSheets.length} ${doc.querySelectorAll('style').length} ${document.adoptedStyleSheets.length}`)
			};
			const j = printPages(['<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>'], printPlan({ x: 0, y: 0, width: 100, height: 100 }), win);
			et.dispatchEvent(new Event('afterprint'));
			await j.done;
			return seen;
		});
		expect(got).toBe('1 0 0 0');
	});
});
