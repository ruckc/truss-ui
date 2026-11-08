import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Harness } from './fixtures';

/** Pure logic added for moved blocks, selection, inline-word, rows and virtual windows; driven through the harness like diff-core.spec.ts. */
const d = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codeDiff.${fn}`, ...a);
const mv = (h: Harness, ...a: unknown[]) => h.lib('codeMoves.detectMoves', ...a);
const fx = (name: string, ext: string) => readFileSync(join(fileURLToPath(new URL('.', import.meta.url)), 'fixtures/diff', `${name}.${ext}`), 'utf8');
const nums = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `line ${from + i}`);
const join$ = (...parts: string[][]) => parts.flat().join('\n') + '\n';

test.describe('detectMoves', () => {
	test('a block removed in one place and added unchanged elsewhere is one move', async ({ h }) => {
		const lines = await d(h, 'diffLines', fx('moved-down', 'old'), fx('moved-down', 'new'));
		const moves = await mv(h, lines);
		expect(moves).toEqual([{ id: 0, count: 4, from: { start: 2, end: 6 }, to: { start: 20, end: 24 }, oldNo: 3, newNo: 17 }]);
		expect(lines[moves[0].from.start].text).toBe('line 3');
		expect(lines[moves[0].to.start].text).toBe('line 3');
	});

	test('an edited line ends the move: only the exact lines count', async ({ h }) => {
		const lines = await d(h, 'diffLines', fx('moved-edit', 'old'), fx('moved-edit', 'new'));
		const moves = await mv(h, lines);
		expect(moves.map((m: any) => [m.count, m.oldNo, m.newNo])).toEqual([[3, 16, 4]]);
	});

	test('blocks under minLines are not moves; minLines is configurable', async ({ h }) => {
		const lines = await d(h, 'diffLines', join$(nums(2, 100), nums(10)), join$(nums(10), nums(2, 100)));
		expect(await mv(h, lines)).toEqual([]); // two lines: below the default of 3
		expect((await mv(h, lines, { minLines: 2 })).map((m: any) => m.count)).toEqual([2]);
		expect((await mv(h, lines, { minLines: 0 })).length).toBe(1); // clamped to at least 1
	});

	test('ignoreWhitespace trims lines before comparing; ignoreCase folds case', async ({ h }) => {
		const o = join$(['  a one', '  a two', '  a three'], nums(10));
		const n = join$(nums(10), ['    a one', 'a two', '\ta three']);
		const lines = await d(h, 'diffLines', o, n);
		expect(await mv(h, lines)).toEqual([]);
		expect((await mv(h, lines, { ignoreWhitespace: true })).map((m: any) => m.count)).toEqual([3]);
		const cased = await d(h, 'diffLines', join$(['Alpha', 'Beta', 'Gamma'], nums(10)), join$(nums(10), ['alpha', 'beta', 'gamma']));
		expect(await mv(h, cased)).toEqual([]);
		expect((await mv(h, cased, { ignoreCase: true })).length).toBe(1);
	});

	test('blank-only blocks, edits in place and used lines never count', async ({ h }) => {
		const blanks = await d(h, 'diffLines', join$(['', '', ''], nums(10)), join$(nums(10), ['', '', '']));
		expect(await mv(h, blanks)).toEqual([]);
		// a replacement next to itself is an edit: removals and additions in one run of changes are not compared
		expect(await mv(h, await d(h, 'diffLines', 'a\nb\nc\n', 'a\nB\nC\n'))).toEqual([]);
		expect(await mv(h, [])).toEqual([]);
		// the same block removed once but present twice in the additions: it moves once, and the second copy stays an addition
		const twice = await d(h, 'diffLines', join$(['x1', 'x2', 'x3'], nums(10)), join$(nums(5), ['x1', 'x2', 'x3'], nums(5, 6), ['x1', 'x2', 'x3']));
		expect(await mv(h, twice)).toHaveLength(1);
		// a repeated first line is tried at every candidate and the longest match wins
		const rep = await d(h, 'diffLines', join$(nums(5), ['dup', 'p', 'q', 'r'], nums(5, 6)), join$(nums(5), nums(5, 6), ['dup', 'zz', 'dup', 'p', 'q', 'r']));
		const m = await mv(h, rep);
		expect(m.map((x: any) => x.count)).toEqual([4]);
		expect(rep[m[0].to.start + 1].text).toBe('p');
	});

	test('several moves are reported in order of where they were removed', async ({ h }) => {
		const o = join$(['a1', 'a2', 'a3'], nums(6), ['b1', 'b2', 'b3', 'b4'], nums(6, 7));
		const n = join$(nums(6), nums(6, 7), ['b1', 'b2', 'b3', 'b4'], ['a1', 'a2', 'a3']);
		const moves = await mv(h, await d(h, 'diffLines', o, n));
		expect(moves.map((x: any) => [x.id, x.count])).toEqual([[0, 3], [1, 4]]);
	});
});

test.describe('pairLines and inlineWords', () => {
	test('the i-th removal pairs with the i-th addition; skipped lines take no part', async ({ h }) => {
		const lines = await d(h, 'diffLines', 'a\nb\nc\nz\n', 'A\nB\nz\nq\n');
		// a b c removed, A B added (indexes 0-2 and 3-4), z unchanged, q added
		expect(lines.map((l: any) => l.type)).toEqual(['del', 'del', 'del', 'add', 'add', 'ctx', 'add']);
		expect(Object.values(await d(h, 'pairLines', lines))).toEqual([3, 4, -1, 0, 1, -1, -1]);
		const skip = await h.page.evaluate((ls) => [...(window as any).__h.lib.codeDiff.pairLines(ls, (i: number) => i === 0)], lines);
		expect(skip).toEqual([-1, 3, 4, 1, 2, -1, -1]);
	});

	test('inlineWords merges both lines into one run of kept, removed and added words', async ({ h }) => {
		expect(await d(h, 'inlineWords', 'the quick brown fox', 'the slow brown dog')).toEqual([
			{ kind: 'eq', text: 'the ' }, { kind: 'del', text: 'quick' }, { kind: 'add', text: 'slow' }, { kind: 'eq', text: ' brown ' }, { kind: 'del', text: 'fox' }, { kind: 'add', text: 'dog' }
		]);
		expect(await d(h, 'inlineWords', 'abcd', 'abXd', 'char')).toEqual([{ kind: 'eq', text: 'ab' }, { kind: 'del', text: 'c' }, { kind: 'add', text: 'X' }, { kind: 'eq', text: 'd' }]);
		expect(await d(h, 'inlineWords', 'Hello world', 'hello there', 'word', { ignoreCase: true })).toEqual([{ kind: 'eq', text: 'hello ' }, { kind: 'del', text: 'world' }, { kind: 'add', text: 'there' }]);
		// pure additions and removals; and lines with too little in common give null
		expect(await d(h, 'inlineWords', 'a b', 'a b c')).toEqual([{ kind: 'eq', text: 'a b' }, { kind: 'add', text: ' c' }]);
		expect(await d(h, 'inlineWords', 'a b c', 'a b')).toEqual([{ kind: 'eq', text: 'a b' }, { kind: 'del', text: ' c' }]);
		expect(await d(h, 'inlineWords', 'completely different', 'nothing alike here')).toBeNull();
	});
});

test.describe('hunk spans', () => {
	test('hunkSpans and hunkFromSpan agree with toHunks, with or without the counts before', async ({ h }) => {
		const lines = await d(h, 'diffLines', join$(nums(30)), join$(nums(30)).replace('line 5\n', 'five\n').replace('line 25\n', 'twenty five\nplus\n'));
		const spans = await d(h, 'hunkSpans', lines, 3);
		expect(spans).toEqual([[1, 9], [22, 31]]);
		const hunks = await d(h, 'toHunks', lines, 3);
		for (const [n, [from, to]] of spans.entries()) {
			const alone = await d(h, 'hunkFromSpan', lines, from, to);
			expect({ ...alone, lines: alone.lines.length }).toEqual({ ...hunks[n], lines: hunks[n].lines.length });
		}
		expect(hunks.map((x: any) => [x.oldStart, x.oldLines, x.newStart, x.newLines])).toEqual([[2, 7, 2, 7], [22, 7, 22, 8]]);
		expect(await d(h, 'toHunks', [])).toEqual([]);
	});
});

test.describe('line selection helpers', () => {
	test('sideIndex, firstAtLeast, selectedLines and locateLine work on each side', async ({ h }) => {
		const lines = await d(h, 'diffLines', 'a\nb\nc\nd\n', 'a\nB\nc\nd\ne\n'); // a(1,1) -b(2) +B(2) c(3,3) d(4,4) +e(5)
		const olds = await d(h, 'sideIndex', lines, 'old'), news = await d(h, 'sideIndex', lines, 'new');
		expect(olds).toEqual([0, 1, 3, 4]);
		expect(news).toEqual([0, 2, 3, 4, 5]);
		expect(await d(h, 'firstAtLeast', lines, olds, 'old', 3)).toBe(2);
		expect(await d(h, 'firstAtLeast', lines, olds, 'old', 99)).toBe(4);
		expect((await d(h, 'selectedLines', lines, news, { side: 'new', start: 2, end: 4 })).map((l: any) => l.text)).toEqual(['B', 'c', 'd']);
		expect((await d(h, 'selectedLines', lines, olds, { side: 'old', start: 2, end: 2 })).map((l: any) => l.text)).toEqual(['b']);
		expect(await d(h, 'selectedLines', lines, olds, { side: 'old', start: 90, end: 99 })).toEqual([]);
		expect(await d(h, 'locateLine', lines, olds, news, 5)).toEqual({ side: 'new', index: 5 });
		expect(await d(h, 'locateLine', lines, olds, news, 2, 'old')).toEqual({ side: 'old', index: 1 });
		expect(await d(h, 'locateLine', lines, olds, news, 5, 'old')).toBeNull();
		expect(await d(h, 'locateLine', lines, olds, news, 99)).toBeNull();
		// an unnamed side falls back to the old file for a line only it has
		const gone = await d(h, 'diffLines', 'a\nb\nc\n', 'a\nc\n');
		expect(await d(h, 'locateLine', gone, await d(h, 'sideIndex', gone, 'old'), await d(h, 'sideIndex', gone, 'new'), 3)).toEqual({ side: 'old', index: 2 });
	});

	test('parseLineRef reads a line with an optional side', async ({ h }) => {
		expect(await d(h, 'parseLineRef', '42')).toEqual({ line: 42 });
		expect(await d(h, 'parseLineRef', ' new 7 ')).toEqual({ line: 7, side: 'new' });
		expect(await d(h, 'parseLineRef', 'n:7')).toEqual({ line: 7, side: 'new' });
		expect(await d(h, 'parseLineRef', 'OLD 3')).toEqual({ line: 3, side: 'old' });
		expect(await d(h, 'parseLineRef', 'o3')).toEqual({ line: 3, side: 'old' });
		expect(await d(h, 'parseLineRef', 'x3')).toBeNull();
		expect(await d(h, 'parseLineRef', '')).toBeNull();
		expect(await d(h, 'parseLineRef', '3.5')).toBeNull();
	});
});

test.describe('rows', () => {
	const build = (h: Harness) => h.page.evaluate(() => {
		const { codeDiff: D, codeRows: R } = (window as any).__h.lib;
		const lines = D.diffLines('a\nb\nc\n', 'a\nB\nc\nd\n'); // a, -b, +B, c, +d
		const items = D.foldItems(lines, Infinity);
		const pairs = D.pairLines(lines);
		const out: Record<string, unknown> = {};
		for (const layout of ['unified', 'split', 'inline-word']) {
			const b = R.buildRows({ lines, items, layout, anchors: [1], pairs, mergeable: () => true, notes: (...idx: number[]) => (idx.includes(3) ? [{ line: 3 }] : []) });
			out[layout] = { keys: b.rows.map((r: any) => r.key), pos: [...b.pos] };
		}
		const apart = R.buildRows({ lines, items, layout: 'inline-word', anchors: [], pairs, mergeable: () => false, notes: () => [] });
		out.apart = apart.rows.map((r: any) => r.key);
		const folded = D.foldItems(D.diffLines(Array.from({ length: 30 }, (_, i) => i).join('\n') + '\n', Array.from({ length: 30 }, (_, i) => (i === 15 ? 'x' : i)).join('\n') + '\n'), 3);
		const f = R.buildRows({ lines: D.diffLines(Array.from({ length: 30 }, (_, i) => i).join('\n') + '\n', Array.from({ length: 30 }, (_, i) => (i === 15 ? 'x' : i)).join('\n') + '\n'), items: folded, layout: 'split', anchors: [], pairs: new Int32Array(40).fill(-1), mergeable: () => false, notes: () => [] });
		out.folded = { keys: f.rows.filter((r: any) => r.k === 'fold').map((r: any) => r.key), hidden: [...f.pos].filter((p) => p < 0).length };
		return out;
	});

	test('every layout lists hunk headers, lines and notes in order, and maps lines to rows', async ({ h }) => {
		const r: any = await build(h);
		expect(r.unified).toEqual({ keys: ['u0', 'h0', 'u1', 'u2', 'u3', 'nu3:0', 'u4'], pos: [0, 2, 3, 4, 6] });
		expect(r.split).toEqual({ keys: ['s0_0', 'h0', 's1_2', 's3_3', 'ns3_3:0', 'snull_4'], pos: [0, 2, 2, 3, 5] });
		expect(r['inline-word']).toEqual({ keys: ['u0', 'h0', 'w1', 'u3', 'nu3:0', 'u4'], pos: [0, 2, 2, 3, 5] });
		expect(r.apart).toEqual(['u0', 'u1', 'u2', 'u3', 'u4']);
		expect(r.folded.keys).toHaveLength(2);
		expect(r.folded.hidden).toBeGreaterThan(10);
	});

	test('rowLine says which line a row stands for on a side', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const { codeDiff: D, codeRows: R } = (window as any).__h.lib;
			const lines = D.diffLines('a\nb\n', 'a\nB\nc\n'); // a, -b, +B, +c
			const at = (row: any, side?: string) => R.rowLine(row, lines, side);
			return [
				at({ k: 'u', i: 0 }), at({ k: 'u', i: 1 }), at({ k: 'u', i: 1 }, 'new'), at({ k: 'u', i: 2 }, 'old'),
				at({ k: 's', l: 1, r: 2 }), at({ k: 's', l: 1, r: null }), at({ k: 's', l: 1, r: 2 }, 'old'), at({ k: 's', l: null, r: 3 }, 'old'),
				at({ k: 'w', i: 1, j: 2 }), at({ k: 'w', i: 1, j: 2 }, 'old'), at({ k: 'fold' })
			];
		});
		expect(r).toEqual([
			{ side: 'new', i: 0 }, { side: 'old', i: 1 }, null, null,
			{ side: 'new', i: 2 }, { side: 'old', i: 1 }, { side: 'old', i: 1 }, null,
			{ side: 'new', i: 2 }, { side: 'old', i: 1 }, null
		]);
	});
});

test.describe('virtual windows and the overview ruler', () => {
	test('offsets add up row heights; rowAt finds the row at a position; windowOf adds overscan', async ({ h }) => {
		const r = await h.page.evaluate(() => {
			const V = (window as any).__h.lib.codeVirtual;
			const offs = V.offsets(5, (i: number) => 10 * (i + 1)); // 10 20 30 40 50
			return {
				offs: [...offs],
				at: [-5, 0, 9, 10, 29, 30, 149, 150, 999].map((y) => V.rowAt(offs, y)),
				win: [V.windowOf(offs, 0, 15, 0), V.windowOf(offs, 60, 30, 1), V.windowOf(offs, 140, 500, 2), V.windowOf(V.offsets(0, () => 1), 0, 100, 5)],
				none: V.rowAt(V.offsets(0, () => 1), 10)
			};
		});
		expect(r.offs).toEqual([0, 10, 30, 60, 100, 150]);
		expect(r.at).toEqual([0, 0, 0, 1, 1, 2, 4, 4, 4]);
		expect(r.win).toEqual([[0, 2], [2, 5], [2, 5], [0, 0]]);
		expect(r.none).toBe(0);
	});

	test('rulerRuns joins neighbouring buckets per lane and clamps marks to the ruler', async ({ h }) => {
		const run = (marks: unknown[], buckets?: number) => h.lib('codeVirtual.rulerRuns', marks, buckets);
		expect(await run([], 10)).toEqual([]);
		expect(await run([{ at: 0, lane: 'add' }, { at: 0.1, lane: 'add' }, { at: 0.5, lane: 'del' }, { at: 0.95, lane: 'moved' }, { at: 1, lane: 'note' }, { at: -1, lane: 'note' }], 10)).toEqual([
			{ lane: 'del', from: 50, to: 60 }, { lane: 'add', from: 0, to: 20 }, { lane: 'moved', from: 90, to: 100 }, { lane: 'note', from: 0, to: 10 }, { lane: 'note', from: 90, to: 100 }
		]);
		expect((await run([{ at: 0.5, lane: 'add' }])).length).toBe(1); // 200 buckets by default
	});
});
