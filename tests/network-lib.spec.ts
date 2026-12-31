import { test, expect } from './fixtures';

/**
 * #447: the pure parts of @ruckc/truss-network, run inside the page against the real modules (packages/network/src/lib/*.ts): applyOps (the
 * reference semantics of the op stream), the spatial index, entity and link geometry, icon parsing, keyboard navigation maths and colours.
 */

test.describe('applyOps', () => {
	test('add, remove, move, set and replace, in order, with new arrays and unchanged items keeping identity', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { applyOps } = (window as any).__h.lib.networkOps;
			const a = { id: 'a', kind: 'box', x: 0, y: 0, width: 10, height: 10, label: 'A', color: 'red' };
			const b = { id: 'b', kind: 'icon', icon: 'user', x: 5, y: 5 };
			const l = { id: 'l', from: 'a', to: 'b', label: 'x' };
			const doc = { entities: [a, b], links: [l] };
			const none = applyOps(doc, []);
			const moved = applyOps(doc, [{ op: 'move', id: 'a', x: 3, y: 4 }]);
			const yOnly = applyOps(doc, [{ op: 'move', id: 'b', y: 9 }]);
			const same = applyOps(doc, [{ op: 'move', id: 'a', x: 0, y: 0 }]);
			const set = applyOps(doc, [{ op: 'set', id: 'a', type: 'entity', patch: { label: 'A2', color: null, width: undefined, id: 'zz', kind: 'icon', intent: null } }]);
			const setLink = applyOps(doc, [{ op: 'set', id: 'l', type: 'link', patch: { label: null, direction: 'forward' } }]);
			const added = applyOps(doc, [{ op: 'add', type: 'entity', item: { id: 'c', kind: 'text', x: 1, y: 1, width: 50 } }, { op: 'add', type: 'link', item: { id: 'm', from: 'a', to: 'c' } }]);
			const readd = applyOps(doc, [{ op: 'add', type: 'entity', item: { ...a, label: 'again' } }]);
			const removed = applyOps(doc, [{ op: 'remove', id: 'l', type: 'link' }, { op: 'remove', id: 'b', type: 'entity' }, { op: 'remove', id: 'nope', type: 'entity' }]);
			const replaced = applyOps(doc, [{ op: 'replace', id: 'b', item: { id: 'other', kind: 'themeline', x: 0, y: 40, label: 'B' } }]);
			const missing = applyOps(doc, [{ op: 'move', id: 'zz', y: 1 }, { op: 'set', id: 'zz', type: 'entity', patch: { label: 'q' } }, { op: 'set', id: 'zz', type: 'link', patch: { label: 'q' } }, { op: 'replace', id: 'zz', item: b }]);
			// ops apply in order: a set after a remove of the same id does nothing; a move after an add moves the new item
			const ordered = applyOps(doc, [{ op: 'remove', id: 'a', type: 'entity' }, { op: 'set', id: 'a', type: 'entity', patch: { label: 'late' } }, { op: 'add', type: 'entity', item: { id: 'd', kind: 'circle', x: 0, y: 0, size: 10 } }, { op: 'move', id: 'd', x: 7, y: 8 }]);
			return {
				freshArrays: none.entities !== doc.entities && none.links !== doc.links,
				noneKeeps: none.entities[0] === a && none.links[0] === l,
				moved: [moved.entities[0], moved.entities[0] === a, moved.entities[1] === b],
				yOnly: yOnly.entities[1],
				sameKeeps: same.entities[0] === a,
				set: set.entities[0],
				setLink: setLink.links[0],
				added: [added.entities.map((e: any) => e.id), added.links.map((e: any) => e.id)],
				readd: [readd.entities.length, readd.entities[0].label],
				removed: [removed.entities.map((e: any) => e.id), removed.links.length],
				replaced: [replaced.entities[1], replaced.entities[0] === a],
				missingKeeps: missing.entities.every((e: any, i: number) => e === doc.entities[i]) && missing.links[0] === l,
				ordered: ordered.entities,
				untouched: doc.entities[0] === a && a.x === 0 && !('z' in a)
			};
		});
		expect(r.freshArrays).toBe(true);
		expect(r.noneKeeps).toBe(true);
		expect(r.moved).toEqual([{ id: 'a', kind: 'box', x: 3, y: 4, width: 10, height: 10, label: 'A', color: 'red' }, false, true]);
		expect(r.yOnly).toEqual({ id: 'b', kind: 'icon', icon: 'user', x: 5, y: 9 });
		expect(r.sameKeeps).toBe(true);
		// null deletes, undefined is ignored, id and kind never change, deleting an absent field is no change
		expect(r.set).toEqual({ id: 'a', kind: 'box', x: 0, y: 0, width: 10, height: 10, label: 'A2' });
		expect(r.setLink).toEqual({ id: 'l', from: 'a', to: 'b', direction: 'forward' });
		expect(r.added).toEqual([['a', 'b', 'c'], ['l', 'm']]);
		expect(r.readd).toEqual([2, 'again']);
		expect(r.removed).toEqual([['a'], 0]);
		expect(r.replaced).toEqual([{ id: 'b', kind: 'themeline', x: 0, y: 40, label: 'B' }, true]);
		expect(r.missingKeeps).toBe(true);
		expect(r.ordered).toEqual([{ id: 'b', kind: 'icon', icon: 'user', x: 5, y: 5 }, { id: 'd', kind: 'circle', x: 7, y: 8, size: 10 }]);
		expect(r.untouched).toBe(true);
	});

	test('patchItem keeps identity when nothing changes, and opId names the item of any op', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { patchItem, opId } = (window as any).__h.lib.networkOps;
			const e = { id: 'a', kind: 'box', x: 1, label: 'A' };
			return {
				same: patchItem(e, { x: 1, label: 'A', missing: null }) === e,
				changed: patchItem(e, { x: 2 }),
				ids: [opId({ op: 'add', type: 'entity', item: { id: 'n' } }), opId({ op: 'remove', id: 'r', type: 'link' }), opId({ op: 'move', id: 'm', y: 0 })]
			};
		});
		expect(r.same).toBe(true);
		expect(r.changed).toEqual({ id: 'a', kind: 'box', x: 2, label: 'A' });
		expect(r.ids).toEqual(['n', 'r', 'm']);
	});

	test('replaying the batches of a gesture (begin, updates, end) gives the same document as applying only the end', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { applyOps } = (window as any).__h.lib.networkOps;
			const doc = { entities: [{ id: 'a', kind: 'box', x: 0, y: 0, width: 10, height: 10 }], links: [] };
			const updates = [1, 2, 3].map((i) => [{ op: 'move', id: 'a', x: i * 10, y: i }]);
			const all = updates.reduce((d: any, ops: any) => applyOps(d, ops), doc);
			const end = applyOps(doc, updates[2]);
			return JSON.stringify(all) === JSON.stringify(end);
		});
		expect(r).toBe(true);
	});
});

test.describe('spatial index', () => {
	test('finds items by rectangle across levels, follows moves and deletes, and walks occupied cells for huge queries', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { SpatialIndex, intersects, contains } = (window as any).__h.lib.networkSpatial;
			const ix = new SpatialIndex();
			ix.set('small', { x: 10, y: 10, width: 20, height: 20 });
			ix.set('neg', { x: -600, y: -900, width: 30, height: 30 });
			ix.set('long', { x: 0, y: 0, width: 5000, height: 10 });
			ix.set('huge', { x: -1e7, y: 0, width: 2e7, height: 10 });
			const q = (x: number, y: number, w: number, hh: number) => [...ix.query({ x, y, width: w, height: hh })].sort();
			const out: Record<string, unknown> = {
				size: ix.size,
				near: q(0, 0, 50, 50),
				far: q(4000, 0, 10, 10),
				neg: q(-620, -920, 50, 50),
				none: q(100000, 100000, 10, 10),
				all: q(-1e6, -1e6, 2e6, 2e6),
				rect: ix.rect('small'),
				missing: ix.rect('x') === undefined
			};
			ix.set('small', { x: 2000, y: 2000, width: 10, height: 10 });
			out.moved = [q(0, 0, 50, 50), q(1990, 1990, 30, 30)];
			ix.delete('long');
			ix.delete('long');
			out.deleted = [ix.size, q(4000, 0, 10, 10)];
			ix.clear();
			out.cleared = [ix.size, q(-1e6, -1e6, 2e6, 2e6)];
			out.math = [intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 10, y: 10, width: 1, height: 1 }), intersects({ x: 0, y: 0, width: 10, height: 10 }, { x: 11, y: 0, width: 1, height: 1 }), contains({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 10 }), contains({ x: 0, y: 0, width: 10, height: 10 }, { x: 5, y: 11 })];
			return out;
		});
		expect(r.size).toBe(4);
		expect(r.near).toEqual(['huge', 'long', 'small']);
		expect(r.far).toEqual(['huge', 'long']);
		expect(r.neg).toEqual(['neg']);
		expect(r.none).toEqual([]);
		expect(r.all).toEqual(['huge', 'long', 'neg', 'small']);
		expect(r.rect).toEqual({ x: 10, y: 10, width: 20, height: 20 });
		expect(r.missing).toBe(true);
		expect(r.moved).toEqual([['huge', 'long'], ['small']]);
		expect(r.deleted).toEqual([3, ['huge']]);
		expect(r.cleared).toEqual([0, []]);
		expect(r.math).toEqual([true, false, true, false]);
	});

	test('queries 10,000 items quickly', async ({ h }) => {
		const ms = await h.page.evaluate(() => {
			const { SpatialIndex } = (window as any).__h.lib.networkSpatial;
			const ix = new SpatialIndex();
			for (let i = 0; i < 10000; i++) ix.set(`i${i}`, { x: (i % 100) * 200, y: Math.floor(i / 100) * 200, width: 100, height: 60 });
			const t = performance.now();
			let n = 0;
			for (let k = 0; k < 200; k++) n += ix.query({ x: k * 50, y: k * 50, width: 1100, height: 800 }).size;
			return { ms: (performance.now() - t) / 200, n };
		});
		expect(ms.n).toBeGreaterThan(0);
		expect(ms.ms).toBeLessThan(5);
	});
});

test.describe('geometry', () => {
	// a fixed-width "font": 6 units a character at size 12 (bold 7), scaled with the size
	const M = `(t, s, b) => t.length * (b ? 7 : 6) * s / 12`;

	test('wrap breaks at words, then characters, and ends an overflow with an ellipsis; fit shortens one line', async ({ h }) => {
		const r = await h.page.evaluate((m) => {
			const { wrap, fit } = (window as any).__h.lib.networkGeometry;
			const measure = new Function(`return ${m}`)();
			return [
				wrap('one two three four', 60, 12, measure, 3),
				wrap('one two three four five six', 60, 12, measure, 2),
				wrap('supercalifragilistic', 60, 12, measure, 2),
				wrap('a\nb', 60, 12, measure, 3),
				wrap('', 60, 12, measure, 2),
				wrap('bold words here', 60, 12, measure, 3, true),
				fit('short', 60, 12, measure),
				fit('a much longer line', 60, 12, measure),
				fit('ab', 1, 12, measure)
			];
		}, M);
		expect(r).toEqual([['one two', 'three four'], ['one two', 'three fou…'], ['supercali…'], ['a', 'b'], [''], ['bold', 'words', 'here'], 'short', 'a much lo…', 'a…']);
	});

	test('every entity kind lays out its shape, label, rows, media and date', async ({ h }) => {
		const r = await h.page.evaluate((m) => {
			const { entityGeom, positive, finite } = (window as any).__h.lib.networkGeometry;
			const measure = new Function(`return ${m}`)();
			const fmt = () => 'Mar 14';
			const g = (e: any) => entityGeom(e, { x: e.x, y: e.y }, measure, fmt);
			const icon = g({ id: 'i', kind: 'icon', icon: 'user', x: 0, y: 0, label: 'Ada', attributes: [{ symbol: 'phone', value: '555' }, { value: 'x' }] });
			const iconSq = g({ id: 'i', kind: 'icon', icon: 'user', x: 0, y: 0, size: 32, frame: { shape: 'square' } });
			const iconCircle = g({ id: 'i', kind: 'icon', icon: 'user', x: 0, y: 0, frame: { shape: 'circle' } });
			const circle = g({ id: 'c', kind: 'circle', x: 10, y: 10, size: 50, label: 'Hub' });
			const circleDefault = g({ id: 'c', kind: 'circle', x: 0, y: 0, size: -1 });
			const box = g({ id: 'b', kind: 'box', x: 0, y: 0, width: 200, height: 60, label: 'Box', icon: 'home', attributes: [{ value: 'r1' }, { value: 'r2' }, { value: 'r3' }] });
			const boxBare = g({ id: 'b', kind: 'box', x: 0, y: 0, width: Number.NaN, height: 0, label: 'A label that is long enough to wrap twice and more' });
			const event = g({ id: 'e', kind: 'event', x: 0, y: 0, width: 200, height: 80, start: 0, label: 'Ev', icon: 'calendar' });
			const eventBare = g({ id: 'e', kind: 'event', x: 0, y: 0, width: 200, height: 80, start: 0 });
			const text = g({ id: 't', kind: 'text', x: 0, y: 0, width: 100, label: 'one two three four', fontSize: 12 });
			const textFill = g({ id: 't', kind: 'text', x: 0, y: 0, width: 100, label: 'x', fill: 'red', align: 'center' });
			const textEnd = g({ id: 't', kind: 'text', x: 0, y: 0, width: 100, border: 'red', align: 'end' });
			const line = g({ id: 'l', kind: 'themeline', x: 0, y: 100, label: 'Line' });
			const lineBare = g({ id: 'l', kind: 'themeline', x: 0, y: 100, width: 6 });
			return {
				icon: [icon.shape, icon.round, icon.media, icon.label.lines, icon.label.align, icon.attrs.map((a: any) => [a.y, a.width]), icon.bounds.height],
				iconSq: [iconSq.shape.width, iconSq.round, iconSq.media.round, iconSq.label],
				iconCircle: iconCircle.media.round,
				circle: [circle.center, circle.round, circle.media, circle.label.y],
				circleDefault: circleDefault.shape.width,
				box: [box.media, box.label.x, box.label.lines, box.attrs.map((a: any) => a.row.value)],
				boxBare: [boxBare.shape, boxBare.media, boxBare.label.lines.length],
				event: [event.media, event.date.lines, event.label.y],
				eventBare: [eventBare.media, eventBare.label],
				text: [text.shape.height, text.label.lines, text.label.x],
				textFill: [textFill.label.x, textFill.shape.height],
				textEnd: [textEnd.label.x, textEnd.label.lines],
				line: [line.line, line.center, line.label.y, line.shape.height],
				lineBare: [lineBare.line, lineBare.label],
				helpers: [positive(3, 1), positive(-3, 1), positive('3', 1), finite(Infinity, 2), finite(4)]
			};
		}, M);
		expect(r.icon).toEqual([{ x: 0, y: 0, width: 48, height: 48 }, true, { x: 0, y: 0, size: 48, round: false }, ['Ada'], 'center', [[67, 32.5], [82, 5.5]], 97]);
		expect(r.iconSq).toEqual([32, false, false, null]);
		expect(r.iconCircle).toBe(true);
		expect(r.circle).toEqual([{ x: 35, y: 35 }, true, { x: 20, y: 20, size: 30, round: true }, 64]);
		expect(r.circleDefault).toBe(64);
		expect(r.box[0]).toEqual({ x: 8, y: 8, size: 40, round: false });
		expect(r.box[1]).toBe(56);
		expect(r.box[2]).toEqual(['Box']);
		expect(r.box[3]).toEqual(['r1', 'r2']);
		expect(r.boxBare).toEqual([{ x: 0, y: 0, width: 160, height: 64 }, null, 2]);
		expect(r.event).toEqual([{ x: 176, y: 8, size: 16, round: false }, ['Mar 14'], 23]);
		expect(r.eventBare).toEqual([null, null]);
		expect(r.text[1]).toEqual(['one two three', 'four']);
		expect(r.text[0]).toBeCloseTo(2 * 12 * 1.3);
		expect(r.text[2]).toBe(0);
		expect(r.textFill).toEqual([50, 14 * 1.3 + 12]);
		expect(r.textEnd).toEqual([94, ['']]);
		expect(r.line).toEqual([{ y: 100, width: 3 }, { x: 0, y: 100 }, 83, 3]);
		expect(r.lineBare).toEqual([{ y: 100, width: 6 }, null]);
		expect(r.helpers).toEqual([3, 1, 1, 2, 4]);
	});

	test('links: straight, clipped to round and square outlines, fanned lanes, bends, theme-line ends and loops', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { linkGeom, clip, linkHit, segDist, fanOffsets, endId, endX } = (window as any).__h.lib.networkGeometry;
			const box = (x: number, y: number) => ({ center: { x: x + 25, y: y + 25 }, shape: { x, y, width: 50, height: 50 }, round: false, line: null });
			const ball = (x: number, y: number) => ({ center: { x: x + 25, y: y + 25 }, shape: { x, y, width: 50, height: 50 }, round: true, line: null });
			const line = (y: number, x?: number) => ({ center: { x: 0, y }, shape: { x: -1e9, y, width: 2e9, height: 3 }, round: false, line: { y, x } });
			const round = (p: any) => ({ x: Math.round(p.x), y: Math.round(p.y) });
			const straight = linkGeom({ id: 'l', from: 'a', to: 'b' }, box(0, 0), box(200, 0), 0, false);
			const rounded = linkGeom({ id: 'l', from: 'a', to: 'b' }, ball(0, 0), ball(200, 0), 0, false);
			const fanned = linkGeom({ id: 'l', from: 'a', to: 'b' }, box(0, 0), box(200, 0), 22, false);
			const bent = linkGeom({ id: 'l', from: 'a', to: 'b', bends: [{ x: 125, y: 200 }, { x: 'bad', y: 0 }] }, box(0, 0), box(200, 0), 0, false);
			const toLine = linkGeom({ id: 'l', from: 'a', to: { id: 'L' } }, box(0, 0), line(300), 0, false);
			const toLineAt = linkGeom({ id: 'l', from: 'a', to: { id: 'L', x: 400 } }, box(0, 0), line(300, 400), 0, false);
			const fromLine = linkGeom({ id: 'l', from: { id: 'L', x: 25 }, to: 'a' }, line(300, 25), box(0, 0), 0, false);
			const lineToLine = linkGeom({ id: 'l', from: { id: 'L' }, to: { id: 'M' } }, line(300), line(500), 0, false);
			const loop = linkGeom({ id: 'l', from: 'a', to: 'a' }, box(0, 0), box(0, 0), 22, true);
			const overlap = clip(box(0, 0), { x: 25, y: 25 });
			const inside = clip(box(0, 0), { x: 30, y: 30 });
			const fan = fanOffsets([
				{ id: 'x2', from: 'a', to: 'b' }, { id: 'x1', from: 'a', to: 'b' }, { id: 'x3', from: 'b', to: 'a' },
				{ id: 'solo', from: 'c', to: 'd' }, { id: 'bent', from: 'a', to: 'b', bends: [{ x: 0, y: 0 }] },
				{ id: 'fixed', from: 'e', to: 'f', lane: 2 }, { id: 'loopA', from: 'g', to: 'g' }, { id: 'loopB', from: 'g', to: 'g' }
			]);
			return {
				straight: [round(straight.a), round(straight.b), straight.ctrl, straight.path.length, round(straight.mid), straight.angB, straight.angA, straight.bbox.width],
				rounded: [round(rounded.a), round(rounded.b)],
				fanned: [round(fanned.ctrl), fanned.path.length, round(fanned.mid)],
				bent: [bent.bends.length, round(bent.a), round(bent.b), bent.path.length, round(bent.mid)],
				toLine: [round(toLine.b), round(toLine.a)],
				toLineAt: round(toLineAt.b),
				fromLine: [round(fromLine.a), round(fromLine.b)],
				lineToLine: [round(lineToLine.a), round(lineToLine.b)],
				loop: [round(loop.a), round(loop.b), round(loop.ctrl)],
				clip: [overlap, inside],
				hit: [linkHit(straight, { x: 100, y: 30 }), linkHit(bent, { x: 125, y: 190 }), linkHit(fanned, { x: 100, y: 0 }).segment],
				seg: [segDist({ x: 0, y: 5 }, { x: 0, y: 0 }, { x: 0, y: 0 }), segDist({ x: 5, y: 5 }, { x: 0, y: 0 }, { x: 10, y: 0 })],
				fan: Object.fromEntries(fan),
				ends: [endId('a'), endId({ id: 'b', x: 3 }), endX('a'), endX({ id: 'b', x: 3 })]
			};
		});
		expect(r.straight).toEqual([{ x: 53, y: 25 }, { x: 197, y: 25 }, null, 2, { x: 125, y: 25 }, 0, Math.PI, 144]);
		expect(r.rounded).toEqual([{ x: 53, y: 25 }, { x: 197, y: 25 }]);
		expect(r.fanned[0]).toEqual({ x: 125, y: -19 });
		expect(r.fanned[1]).toBe(13);
		expect(r.fanned[2]).toEqual({ x: 125, y: -3 });
		expect(r.bent).toEqual([1, { x: 41, y: 53 }, { x: 209, y: 53 }, 3, { x: 125, y: 200 }]);
		expect(r.toLine).toEqual([{ x: 25, y: 300 }, { x: 25, y: 53 }]);
		expect(r.toLineAt).toEqual({ x: 400, y: 300 });
		expect(r.fromLine).toEqual([{ x: 25, y: 300 }, { x: 25, y: 53 }]);
		expect(r.lineToLine).toEqual([{ x: 0, y: 300 }, { x: 0, y: 500 }]);
		expect(r.loop).toEqual([{ x: 10, y: -3 }, { x: 40, y: -3 }, { x: 25, y: -130 }]);
		expect(r.clip).toEqual([{ x: 25, y: 25 }, { x: 25, y: 25 }]);
		expect(r.hit[0]).toEqual({ dist: 5, segment: 0 });
		expect(r.hit[1].segment).toBe(0);
		expect(r.hit[2]).toBe(0);
		expect(r.seg).toEqual([5, 5]);
		// a fan of three: lanes -1, 0, 1 in id order, the reversed link mirrored; a single link and a bent one are straight; lane is kept; loops stack
		expect(r.fan).toEqual({ x1: -22, x2: 0, x3: -22, solo: 0, fixed: 44, loopA: 0, loopB: 22 });
		expect(r.ends).toEqual(['a', 'b', undefined, 3]);
	});
});

test.describe('icons, navigation and colours', () => {
	test('icon markup becomes stroke and fill path data; app icons and registered view boxes', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { parseIconMarkup, glyphData } = (window as any).__h.lib.networkIcons;
			return {
				shapes: parseIconMarkup('<path d="M1 1h2"/><rect x="1" y="2" width="3" height="4"/><circle cx="8" cy="8" r="2"/><ellipse cx="8" cy="8" rx="2" ry="3"/><line x1="0"/>'),
				filled: parseIconMarkup('<path d="M0 0" fill="currentColor"/><g fill="currentColor" stroke="none"><circle cx="1" cy="1" r="1"/></g><path d="M5 5" fill="none"/><g><path d="M9 9"/></g><g/>'),
				own: glyphData('mine', { mine: ['M0 0h24', 'M0 24h24'] }),
				ownOne: glyphData('mine', { mine: 'M1 1' }).fill,
				builtin: glyphData('user', undefined),
				unknown: glyphData('no-such-icon', {})
			};
		});
		expect(r.shapes.stroke).toBe('M1 1h2M1 2h3v4h-3ZM6 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0ZM6 8a2 3 0 1 0 4 0a2 3 0 1 0 -4 0Z');
		expect(r.shapes.fill).toBe('');
		expect(r.filled).toEqual({ stroke: 'M0 0M5 5M9 9', fill: 'M0 0M0 1a1 1 0 1 0 2 0a1 1 0 1 0 -2 0Z' });
		expect(r.own).toEqual({ stroke: '', fill: 'M0 0h24M0 24h24', box: 24, strokeWidth: 0 });
		expect(r.ownOne).toBe('M1 1');
		expect(r.builtin.box).toBe(16);
		expect(r.builtin.strokeWidth).toBe(1.5);
		expect(r.builtin.stroke.length).toBeGreaterThan(10);
		expect(r.unknown).toEqual({ stroke: '', fill: '', box: 16, strokeWidth: 1.5 });
	});

	test('icons registered with truss-ui keep their own view box and stroke width', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { glyphData } = (window as any).__h.lib.networkIcons;
			const reg = (window as any).__h.lib.iconRegistry;
			reg.registerIcons({ 'net-test': { path: '<path d="M0 0h24"/>', viewBox: '0 0 24 24', strokeWidth: 2 }, 'net-bad': { path: '<path d="M0 0"/>', viewBox: 'nonsense' }, 'net-match': { path: '<path d="M0 0"/>', viewBox: '0 0 32 32', strokeWidth: 'match' } });
			const out = [glyphData('net-test', undefined), glyphData('net-bad', undefined), glyphData('net-match', undefined)].map((g: any) => [g.box, g.strokeWidth]);
			reg.unregisterIcons('net-test', 'net-bad', 'net-match');
			return out;
		});
		expect(r).toEqual([[24, 2], [16, 1.5], [32, 3]]);
	});

	test('spatial navigation, zoom about a point, fitting and revealing', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const n = (window as any).__h.lib.networkNav;
			const c = [{ id: 'right', at: { x: 100, y: 0 } }, { id: 'farRight', at: { x: 300, y: 0 } }, { id: 'diag', at: { x: 60, y: 80 } }, { id: 'up', at: { x: 0, y: -100 } }];
			return {
				nav: ['left', 'right', 'up', 'down'].map((d) => n.nearestInDirection({ x: 0, y: 0 }, d, c)),
				clamp: [n.clampZoom(100), n.clampZoom(0.001), n.clampZoom(NaN), n.clampZoom(-1), n.clampZoom(2)],
				zoom: n.zoomAround({ x: 0, y: 0, zoom: 1 }, 2, { x: 100, y: 100 }),
				fit: n.fitView({ x: 0, y: 0, width: 1000, height: 500 }, 600, 400, 50),
				fitTiny: n.fitView({ x: 10, y: 10, width: 0, height: 0 }, 600, 400, 50),
				reveal: [
					n.revealView({ x: 0, y: 0, zoom: 1 }, { x: 50, y: 50, width: 10, height: 10 }, 400, 300, 20),
					n.revealView({ x: 0, y: 0, zoom: 1 }, { x: 500, y: 400, width: 10, height: 10 }, 400, 300, 20),
					n.revealView({ x: 0, y: 0, zoom: 1 }, { x: -100, y: -50, width: 10, height: 10 }, 400, 300, 20),
					n.revealView({ x: 0, y: 0, zoom: 1 }, { x: 0, y: 0, width: 1000, height: 10 }, 400, 300, 20)
				],
				snap: [n.snap(7, 16), n.snap(9, 16), n.snap(-9, 16)]
			};
		});
		expect(r.nav).toEqual([null, 'right', 'up', 'diag']);
		expect(r.clamp).toEqual([8, 0.02, 1, 1, 2]);
		expect(r.zoom).toEqual({ x: 50, y: 50, zoom: 2 });
		expect(r.fit).toEqual({ x: -100, y: -150, zoom: 0.5 });
		expect(r.fitTiny.zoom).toBe(1.5);
		expect(r.reveal).toEqual([{ x: 0, y: 0, zoom: 1 }, { x: 130, y: 130, zoom: 1 }, { x: -120, y: -70, zoom: 1 }, { x: -20, y: -20, zoom: 1 }]);
		expect(r.snap.map((v: number) => v + 0)).toEqual([0, 16, -16]);
	});

	test('colours: intents, alpha, contrasting text, safe and resolved data colours, the palette and its fallbacks', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const t = (window as any).__h.lib.networkTheme;
			const { onColor, viewRect } = (window as any).__h.lib.networkRender;
			const stage = document.getElementById('stage')!;
			const p = t.readPalette(stage);
			const bare = document.createElement('div');
			bare.setAttribute('data-truss-theme', 'none');
			const cache = new t.ColorCache(stage);
			const res = {
				intents: ['neutral', 'primary', 'success', 'warning', 'danger', undefined, 'bogus'].map((i) => t.intentColor(p, i)),
				primaryIs: p.primary === t.intentColor(p, 'primary'),
				font: typeof p.font,
				alpha: [t.alpha('#ff0000', 0.5), t.alpha('rgba(1, 2, 3, 0.5)', 0.5), t.alpha('red', 0.5)],
				on: [onColor('#ffffff'), onColor('#000000'), onColor('rgba(250, 250, 250, 1)'), onColor('oklch(1 0 0)')],
				colors: [cache.get('#123456'), cache.get('#123456'), cache.get('url(javascript:x)'), cache.get(42), cache.get('var(--tr-primary)') === p.primary, cache.get('var(--no-such-token)')],
				view: viewRect({ x: 10, y: 20, zoom: 2 }, 400, 300)
			};
			cache.clear();
			return res;
		});
		expect(r.intents.slice(5)).toEqual([undefined, undefined]);
		expect(r.intents.slice(0, 5).every((c: string) => /^#|^rgba/.test(c))).toBe(true);
		expect(r.primaryIs).toBe(true);
		expect(r.font).toBe('string');
		expect(r.alpha).toEqual(['rgba(255, 0, 0, 0.5)', 'rgba(1, 2, 3, 0.25)', 'red']);
		expect(r.on).toEqual(['#111111', '#ffffff', '#111111', '#ffffff']);
		expect(r.colors.slice(0, 5)).toEqual(['#123456', '#123456', undefined, undefined, true]);
		// an undefined token resolves to transparent, like it would in CSS
		expect(r.colors[5]).toBe('rgba(0, 0, 0, 0)');
		expect(r.view).toEqual({ x: 10, y: 20, width: 200, height: 150 });
	});

	test('the palette falls back to light values where no truss tokens are defined', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const t = (window as any).__h.lib.networkTheme;
			// a detached element computes no custom properties
			const el = document.createElement('div');
			return t.readPalette(el);
		});
		expect(r.primary).toBe('#1f5fbf');
		expect(r.surface).toBe('#ffffff');
	});
});
