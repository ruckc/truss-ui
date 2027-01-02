import { test, expect, type Harness } from './fixtures';
import { mountApp, client, changes } from './network-helpers';

/**
 * #447: the less travelled paths of @ruckc/truss-network: odd data (nullish items, missing numbers, bad time zones), emphasis given as a
 * Set, every entity kind at every level of detail with highlights, dimming and hidden items, the device pixel ratio changing, gestures that
 * end without moving, and the scene and editor helpers on their own.
 */

const app = (h: Harness) => h.stage.locator('[role="application"]');
const call = (h: Harness, m: string, ...a: unknown[]) => h.page.evaluate(([mm, aa]) => (window as any).__h.call(mm, ...(aa as unknown[])), [m, a] as const);
const key = (h: Harness, k: string, mods: KeyboardEventInit = {}) => app(h).evaluate((el, [kk, mm]) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: kk as string, bubbles: true, cancelable: true, ...(mm as object) })), [k, mods] as const);
const ink = (h: Harness) =>
	h.stage.locator('canvas').evaluate((el: HTMLCanvasElement) => {
		const d = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
		let n = 0;
		for (let i = 3; i < d.length; i += 40) if (d[i] > 0) n++;
		return n;
	});

/** A chart that reaches the rarer drawing branches. */
const odd = () => ({
	entities: [
		{ id: 'i1', kind: 'icon', icon: 'user', x: 0, y: 0, label: 'Framed', frame: { shape: 'circle' }, intent: 'primary' },
		{ id: 'i2', kind: 'icon', icon: 'blob', x: 120, y: 0 },
		{ id: 'i3', kind: 'icon', icon: 'not-an-icon', x: 240, y: 0, label: 'Unknown icon' },
		{ id: 'bx', kind: 'box', x: 0, y: 120, width: 140, height: 60, picture: 'data:image/png;base64,broken', icon: 'home' },
		{ id: 'bp', kind: 'box', x: 200, y: 120, width: 140, height: 60, picture: 'data:image/png;base64,broken', label: 'No icon' },
		{ id: 'ci', kind: 'circle', x: 400, y: 120, size: 60, label: 'Round', z: 3 },
		{ id: 'cz', kind: 'circle', x: 480, y: 120, size: 40, z: 3 },
		{ id: 'tx', kind: 'text', x: 0, y: 240, width: 160, label: 'Plain text, no fill and no border', fontSize: 10 },
		{ id: 'te', kind: 'text', x: 200, y: 240, width: 160, label: 'End', align: 'end' },
		{ id: 'tn', kind: 'text', x: 400, y: 240, width: 100 },
		{ id: 'ev', kind: 'event', x: 0, y: 320, start: Date.UTC(2026, 0, 1) },
		{ id: 'eb', kind: 'event', x: 220, y: 320, start: null, label: 'No start' },
		{ id: 'nx', kind: 'box', x: Number.NaN, y: 'x', width: 80, height: 40, label: 'Bad numbers' },
		{ id: 'tl', kind: 'themeline', x: 0, y: 460 },
		{ id: 'th', kind: 'themeline', x: 0, y: 520, label: 'Highlighted line' },
		{ id: 'tz', kind: 'themeline', x: 0, y: 580, label: 'Hidden line' },
		null,
		{ id: 7, kind: 'box', x: 0, y: 0 }
	],
	links: [
		{ id: 'hl', from: 'i1', to: 'i2', label: 'highlighted' },
		{ id: 'dl', from: 'i2', to: 'i3', label: 'dimmed', direction: 'both' },
		{ id: 'cv', from: 'bx', to: 'bp' },
		{ id: 'cv2', from: 'bx', to: 'bp', direction: 'forward' },
		{ id: 'hid', from: 'ci', to: 'cz' },
		{ id: 'tol', from: { id: 'tl', x: 50 }, to: 'tx' },
		undefined,
		{ id: 3, from: 'a', to: 'b' }
	]
});

test.describe('odd data and options', () => {
	test('nullish and malformed items, an unknown placeholder, emphasis as Sets, a bad time zone and a time-zone change', async ({ h }) => {
		const { entities, links } = odd();
		await h.mount('NetworkApp', {}, { props: { entities, links, icons: { blob: 'M2 2h20v20H2z' }, timeZone: 'Not/AZone', emphasis: { hidden: [] }, peers: [], labels: { selectedCount: '{count} of {total}' } }, bind: ['emphasis', 'peers', 'timeZone'] });
		await h.page.evaluate(() => (window as any).__h.set('emphasis', { hidden: new Set(['tz', 'hid', 'cz']), dimmed: new Set(['dl', 'i3']), highlighted: new Set(['hl', 'th', 'ci']) }));
		await h.settle(100);
		expect(await ink(h)).toBeGreaterThan(50);
		const list = await h.stage.locator('ul.sr-only').innerText();
		expect(list).toContain('Bad numbers');
		expect(list).not.toContain('Hidden line');
		await h.set('selection', ['ci', 'cz', 'tz', 'hl', 'cv']);
		await h.set('peers', [{ peer: 'p', name: 'Pat', color: '#1f5fbf', selection: ['cz', 'i1', 'gone'] }]);
		for (const z of [1, 0.5, 0.3, 0.2, 0.1]) {
			await call(h, 'zoomTo', z);
			await h.settle(30);
		}
		await call(h, 'fit', undefined, { animate: false });
		await h.set('timeZone', 'UTC');
		await call(h, 'focusItem', 'ci');
		await h.page.keyboard.press('Space');
		await expect(h.stage.locator('[aria-live="polite"]')).toHaveText(/ of \{total\}$/);
		// the inline editor for a text block aligned at the end, and for a box without a label
		await call(h, 'editLabel', 'te');
		await expect(h.stage.locator('textarea')).toHaveValue('End');
		await h.page.keyboard.press('Escape');
		await call(h, 'editLabel', 'bx');
		await expect(h.stage.getByRole('textbox', { name: 'Label' })).toHaveValue('');
		await h.page.keyboard.press('Escape');
		// handles for every kind: a circle, a text block, a theme line (none) and a curved link (none)
		for (const id of ['ci', 'tx', 'th', 'cv2', 'ev']) {
			await h.set('selection', [id]);
			await h.settle(20);
		}
	});

	test('an empty chart: arrows, keys and the overview have nothing to work on', async ({ h }) => {
		await h.mount('Network', { sample: 'small' }, { props: { entities: [], links: [] } });
		await app(h).focus();
		expect(await key(h, 'ArrowRight')).toBe(false);
		expect(await key(h, ' ')).toBe(false);
		expect(await key(h, 'Enter')).toBe(false);
		await call(h, 'zoomTo', 0.05);
		await call(h, 'fit');
		await h.settle(50);
		// the chart fits itself the first time it has something to show
		await h.set('entities', [{ id: 'far', kind: 'box', x: 5000, y: 5000, width: 100, height: 50, label: 'Far' }]);
		await h.settle(50);
		expect((await call(h, 'toChart', await call(h, 'toClient', { x: 5050, y: 5025 }))) as any).toMatchObject({ x: expect.closeTo(5050, 1) });
		const far = (await call(h, 'toClient', { x: 5050, y: 5025 })) as { x: number; y: number };
		const box = (await h.stage.locator('canvas').boundingBox())!;
		expect(far.x).toBeGreaterThan(box.x);
		expect(far.x).toBeLessThan(box.x + box.width);
	});

	test('a zero-width chart draws nothing and does not throw; the app can set the view', async ({ h }) => {
		await mountApp(h);
		await h.stage.evaluate((el) => ((el as HTMLElement).style.width = '0px'));
		await h.settle(100);
		await h.set('selection', ['a']);
		await h.stage.evaluate((el) => ((el as HTMLElement).style.width = ''));
		await h.set('viewport', { x: 100, y: 20, zoom: 2 });
		await h.settle(50);
		const p = (await call(h, 'toChart', await call(h, 'toClient', { x: 150, y: 40 }))) as { x: number; y: number };
		expect(p.x).toBeCloseTo(150);
		const c = (await call(h, 'toClient', { x: 100, y: 20 })) as { x: number; y: number };
		const box = (await h.stage.locator('canvas').boundingBox())!;
		expect(c.x).toBeCloseTo(box.x, 0);
	});

	test('a change of device pixel ratio redraws (the resolution media query fires)', async ({ h }) => {
		await h.page.evaluate(() => {
			const w = window as any;
			const orig = w.__origMatchMedia ?? window.matchMedia;
			w.__origMatchMedia = orig;
			w.__dprQueries = [];
			window.matchMedia = (q: string) => {
				const m = orig.call(window, q);
				if (q.startsWith('(resolution')) w.__dprQueries.push(m);
				return m;
			};
		});
		try {
			await mountApp(h);
			const [before, after] = await h.page.evaluate(() => {
				const w = window as any;
				const n = w.__dprQueries.length;
				w.__dprQueries.at(-1).dispatchEvent(new Event('change'));
				return [n, w.__dprQueries.length];
			});
			// it resizes and listens again, for the next change
			expect(before).toBeGreaterThan(0);
			expect(after).toBe(before + 1);
		} finally {
			await h.page.evaluate(() => { window.matchMedia = (window as any).__origMatchMedia; });
		}
	});
});

test.describe('gestures and keys at the edges', () => {
	test('a press that barely moves is a click; a released handle press without a move reports nothing; a lost capture with no gesture is ignored', async ({ h }) => {
		await mountApp(h, {}, { grid: { snap: true } });
		const a = await client(h, { x: 60, y: 30 });
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.page.mouse.move(a.x + 1, a.y);
		await h.page.mouse.up();
		expect(await h.val('selection')).toEqual(['a']);
		const se = await client(h, { x: 120, y: 60 });
		await h.page.mouse.move(se.x, se.y);
		await h.page.mouse.down();
		await h.page.mouse.move(se.x + 1, se.y);
		await h.page.mouse.up();
		await h.stage.locator('canvas').dispatchEvent('lostpointercapture', { pointerId: 1 });
		expect(await changes(h)).toEqual([]);
		// a background drag that pauses before release does not glide
		const bg = await client(h, { x: 600, y: 150 });
		await h.page.mouse.move(bg.x, bg.y);
		await h.page.mouse.down();
		await h.page.mouse.move(bg.x - 60, bg.y, { steps: 3 });
		await h.settle(150);
		await h.page.mouse.up();
		const x0 = ((await h.val('viewport')) as { x: number }).x;
		await h.settle(150);
		expect(((await h.val('viewport')) as { x: number }).x).toBe(x0);
	});

	test('dragging a locked item in a selection moves the others (grid without a size snaps to 16); a theme line drags unsnapped sideways', async ({ h }) => {
		await mountApp(h, {}, { grid: { snap: true } });
		await h.set('selection', ['d', 'a', 'line']);
		const d = await client(h, { x: 30, y: 230 });
		await h.page.mouse.move(d.x, d.y);
		await h.page.mouse.down();
		await h.page.mouse.move(d.x + 25, d.y + 9, { steps: 3 });
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'a', x: 32, y: 16 }, { op: 'move', id: 'line', y: 416 }]);
		await h.set('selection', ['line']);
		const l = await client(h, { x: 500, y: 416 });
		await h.page.mouse.move(l.x, l.y);
		await h.page.mouse.down();
		await h.page.mouse.move(l.x + 40, l.y + 10, { steps: 3 });
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'line', y: 432 }]);
		// a bend snaps to the grid too
		await h.set('selection', ['bc']);
		const m = await client(h, { x: 360, y: 130 });
		await h.page.mouse.move(m.x, m.y);
		await h.page.mouse.down();
		await h.page.mouse.move(m.x + 21, m.y + 3, { steps: 3 });
		await h.page.mouse.up();
		expect((await changes(h)).at(-1)!.ops[0].patch).toEqual({ bends: [{ x: 384, y: 128 }] });
	});

	test('an item removed while pressed (before it moves) ends the press; the inertia of a fling dies out', async ({ h }) => {
		await mountApp(h);
		const a = await client(h, { x: 360, y: 230 });
		await h.page.mouse.move(a.x, a.y);
		await h.page.mouse.down();
		await h.set('remote', [{ op: 'remove', id: 'bc', type: 'link' }, { op: 'remove', id: 'c', type: 'entity' }]);
		await h.settle(30);
		await h.page.mouse.move(a.x + 30, a.y);
		await h.page.mouse.up();
		expect(await changes(h)).toEqual([]);
		const bg = await client(h, { x: 600, y: 300 });
		await h.page.mouse.move(bg.x, bg.y);
		await h.page.mouse.down();
		for (let i = 1; i <= 4; i++) await h.page.mouse.move(bg.x - i * 30, bg.y);
		await h.page.mouse.up();
		await h.settle(1500);
		const x0 = ((await h.val('viewport')) as { x: number }).x;
		await h.settle(200);
		expect(((await h.val('viewport')) as { x: number }).x).toBe(x0);
	});

	test('keys: Shift+arrow onto a selected item, nudge by a default cell, Delete of an unlinked focused item, menu keys without focus, a key from inside', async ({ h }) => {
		await mountApp(h, {}, { links: [], readonly: false });
		await call(h, 'focusItem', 'a');
		await h.set('selection', ['a', 'b']);
		await h.page.keyboard.press('Shift+ArrowRight');
		expect(await h.val('selection')).toEqual(['a', 'b']);
		await h.page.keyboard.press('Control+Shift+ArrowDown');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'move', id: 'a', x: 0, y: 16 }, { op: 'move', id: 'b', x: 300, y: 16 }]);
		await h.page.keyboard.press('Delete');
		expect((await changes(h)).at(-1)!.ops).toEqual([{ op: 'remove', id: 'a', type: 'entity' }, { op: 'remove', id: 'b', type: 'entity' }]);
		expect(await app(h).getAttribute('aria-activedescendant')).toBeNull();
		await h.set('selection', []);
		await h.set('viewport', { x: 3000, y: 3000, zoom: 1 });
		await h.page.keyboard.press('Shift+F10');
		expect(((await h.events('contextmenu')).at(-1)!.args[0] as any).target).toEqual({ type: 'background' });
		await call(h, 'focusItem', 'line');
		await h.page.keyboard.press('ContextMenu');
		expect(((await h.events('contextmenu')).at(-1)!.args[0] as any).target).toMatchObject({ type: 'themeline', id: 'line' });
		// a key that starts inside the chart (the list) is not the chart's
		const used = await h.stage.locator('ul.sr-only li').first().evaluate((el) => !el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true })));
		expect(used).toBe(false);
		// read-only: nudge and Delete are not used
		await h.set('readonly', true);
		await h.set('selection', ['c']);
		expect(await key(h, 'ArrowRight', { ctrlKey: true })).toBe(false);
		expect(await key(h, 'Delete')).toBe(false);
	});

	test('a second finger, lifted first, ends the pinch; a pointercancel during a pinch too', async ({ h }) => {
		await mountApp(h);
		const ok = await h.stage.locator('canvas').evaluate((el) => {
			const b = el.getBoundingClientRect();
			const fire = (type: string, id: number, x: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: b.left + x, clientY: b.top + 300, button: 0, buttons: 1 }));
			fire('pointerdown', 21, 600);
			fire('pointerdown', 22, 700);
			fire('pointermove', 22, 760);
			fire('pointerup', 22, 760);
			fire('pointermove', 21, 590);
			fire('pointerup', 21, 590);
			fire('pointerdown', 23, 600);
			fire('pointerdown', 24, 700);
			fire('pointercancel', 24, 700);
			fire('pointerup', 23, 600);
			return true;
		});
		expect(ok).toBe(true);
		expect(await changes(h)).toEqual([]);
	});
});

test.describe('helpers', () => {
	test('ids without crypto.randomUUID; icons without a d or centre; an unknown icon; the scene with odd input', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const lib = (window as any).__h.lib;
			const proto = Object.getPrototypeOf(crypto);
			const desc = Object.getOwnPropertyDescriptor(proto, 'randomUUID')!;
			delete proto.randomUUID;
			let fallback: string;
			try {
				fallback = lib.networkEditor.newId('link');
			} finally {
				Object.defineProperty(proto, 'randomUUID', desc);
			}
			const parsed = lib.networkIcons.parseIconMarkup('<path/><circle r="2"/><ellipse rx="1" ry="2"/>');
			const cache = new lib.networkIcons.GlyphCache({ blob: 'M0 0h4v4z' });
			const blob = cache.get('blob');
			const none = cache.get('surely-not-an-icon');
			const measure = (t: string, size: number) => t.length * size * 0.5;
			const sc = new lib.networkScene.Scene(measure, () => 'date');
			const ents = [{ id: 'b', kind: 'box', x: 0, y: 0, z: 1 }, { id: 'a', kind: 'box', x: 10, y: 0, z: 1 }, { id: 'c', kind: 'box', x: 400, y: 0 }, { id: 'l', kind: 'themeline', x: 0, y: 300 }];
			const links = [{ id: 'ab', from: 'a', to: 'b' }, { id: 'ac', from: 'a', to: 'c', width: 30 }];
			const first = sc.sync(ents, links);
			const same = sc.sync(ents, links);
			const linksOnly = sc.sync(ents, [...links, { id: 'x', from: 'c', to: 'b' }]);
			const order = sc.order.map((e: { id: string }) => e.id);
			const skipA = (id: string) => id === 'a';
			return {
				fallback,
				parsed,
				blob: [blob.stroke === null, blob.fill instanceof Path2D],
				none: [none.stroke, none.fill],
				first: first.added.length,
				same,
				linksOnly,
				order,
				hitSkip: sc.hit({ x: 165, y: 20 }, 2, skipA),
				hitLinkSkip: sc.hit({ x: 250, y: 32 }, 4, (id: string) => id === 'a' || id === 'b'),
				hitLine: sc.hit({ x: 0, y: 300 }, 4, (id: string) => id === 'l'),
				extentLinks: sc.extent(['ac'], () => false),
				extentLine: sc.extent(['l'], () => false),
				extentNone: sc.extent(['nope'], () => false)
			};
		});
		expect(r.fallback).toMatch(/^link-[0-9a-z]+-\d+$/);
		expect(r.parsed.stroke).toContain('M-2 0');
		expect(r.parsed.stroke.startsWith('M-2')).toBe(true);
		expect(r.blob).toEqual([true, true]);
		expect(r.none).toEqual([null, null]);
		expect(r.first).toBe(6);
		expect(r.same).toEqual({ added: [], removed: [], changed: [] });
		expect(r.linksOnly).toEqual({ added: ['x'], removed: [], changed: [] });
		expect(r.order).toEqual(['l', 'c', 'a', 'b']);
		expect(r.hitSkip).toEqual({ type: 'background' });
		expect(r.hitLinkSkip).toEqual({ type: 'background' });
		expect(r.hitLine).toEqual({ type: 'background' });
		expect(r.extentLinks).toMatchObject({ x: expect.any(Number), width: expect.any(Number) });
		// a theme line counts by its y only (its stroke, less 20 for the label above it)
		expect(r.extentLine).toEqual({ x: 0, y: expect.closeTo(278.5, 1), width: 0, height: expect.any(Number) });
		expect(r.extentNone).toBeNull();
	});

	test('the items a gesture moves come from its overrides, in paint order; culling keeps the paint order as items come, go and move (#458)', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const lib = (window as any).__h.lib;
			const sc = new lib.networkScene.Scene((t: string, s: number) => t.length * s * 0.5, () => 'date');
			const box = (id: string, x: number, z?: number) => ({ id, kind: 'box', x, y: 0, width: 40, height: 20, z });
			const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
			const all = { x: -1000, y: -1000, width: 3000, height: 2000 };
			let ents = [box('a', 0), box('b', 100), box('c', 200)];
			const links = [{ id: 'ab', from: 'a', to: 'b' }, { id: 'bc', from: 'b', to: 'c' }, { id: 'ca', from: 'c', to: 'a' }, { id: 'aq', from: 'a', to: 'q' }];
			sc.sync(ents, links);
			const none = sc.liveItems();
			// an entity (its links come along, the dangling one has no geometry), a link, and an id the chart does not know
			sc.override('a', { x: 10 });
			sc.override('bc', { bends: [{ x: 150, y: 50 }] });
			sc.override('zz', { x: 1 });
			const live = sc.liveItems();
			sc.override('a', null);
			sc.override('bc', null);
			sc.override('zz', null);
			const first = ids(sc.visibleEntities(all));
			// a new entity drawn first (lower z), one drawn last, and one moved: the order the index hands back follows
			ents = [box('d', 300, -1), ...ents.map((e) => (e.id === 'b' ? { ...e, z: 5 } : e)), box('e', 400)];
			sc.sync(ents, [...links, { id: 'de', from: 'd', to: 'e' }]);
			const resorted = ids(sc.visibleEntities(all));
			const linkOrder = ids(sc.visibleLinks(all));
			// a document that only moves things keeps the order without sorting again
			ents = ents.map((e) => ({ ...e, x: e.x + 1 }));
			sc.sync(ents, [...links, { id: 'de', from: 'd', to: 'e' }]);
			const moved = ids(sc.visibleEntities({ x: 250, y: -10, width: 200, height: 50 }));
			return { none: [none.entities.length, none.links.length], live: [ids(live.entities), ids(live.links)], first, resorted, linkOrder, moved };
		});
		expect(r.none).toEqual([0, 0]);
		expect(r.live).toEqual([['a'], ['ab', 'bc', 'ca']]);
		expect(r.first).toEqual(['a', 'b', 'c']);
		expect(r.resorted).toEqual(['d', 'a', 'c', 'e', 'b']);
		expect(r.linkOrder).toEqual(['ab', 'bc', 'ca', 'de']);
		expect(r.moved).toEqual(['d', 'e']);
	});
});
