import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Harness } from './fixtures';

/** The pure diff and patch code of @ruckc/truss-code, driven through the harness (`h.lib`) so it is measured like everything else. */
const d = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codeDiff.${fn}`, ...a);
const p = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codePatch.${fn}`, ...a);
const text = (lines: { type: string; text: string }[]) => lines.map((l) => `${l.type[0]}${l.text}`);

test.describe('documents and options', () => {
	test('splitDocument handles every line ending and a missing final newline', async ({ h }) => {
		expect(await d(h, 'splitDocument', '')).toEqual([]);
		expect(await d(h, 'splitDocument', 'a\nb\n')).toEqual([{ text: 'a', cr: false, noEol: false }, { text: 'b', cr: false, noEol: false }]);
		expect(await d(h, 'splitDocument', 'a\r\nb')).toEqual([{ text: 'a', cr: true, noEol: false }, { text: 'b', cr: false, noEol: true }]);
		expect(await d(h, 'splitDocument', 'a\rb\r')).toEqual([{ text: 'a', cr: false, noEol: false }, { text: 'b', cr: false, noEol: false }]);
		expect(await d(h, 'splitDocument', '\n')).toEqual([{ text: '', cr: false, noEol: false }]);
	});

	test('diffLines numbers lines on both sides and marks changes', async ({ h }) => {
		const r = await d(h, 'diffLines', 'a\nb\nc\n', 'a\nB\nc\nd\n');
		expect(text(r)).toEqual(['ca', 'db', 'aB', 'cc', 'ad']);
		expect(r.map((l: any) => [l.oldNo, l.newNo])).toEqual([[1, 1], [2, undefined], [undefined, 2], [3, 3], [undefined, 4]]);
		expect(await d(h, 'diffLines', 'same\n', 'same\n')).toHaveLength(1);
		expect(await d(h, 'diffLines', '', '')).toEqual([]);
	});

	test('ignoreWhitespace and ignoreCase treat lines as equal; the new side is shown', async ({ h }) => {
		expect(text(await d(h, 'diffLines', 'a  b\nx\n', 'a b\nx\n', { ignoreWhitespace: true }))).toEqual(['ca b', 'cx']);
		const strict = await d(h, 'diffLines', 'a  b\n', 'a b\n');
		expect(strict.map((l: any) => l.type)).toEqual(['del', 'add']);
		expect((await d(h, 'diffLines', 'a  b\n', 'a b\n', { ignoreWhitespace: true })).map((l: any) => l.type)).toEqual(['ctx']);
		expect((await d(h, 'diffLines', 'Hello\n', 'hello\n')).map((l: any) => l.type)).toEqual(['del', 'add']);
		expect((await d(h, 'diffLines', 'Hello\n', 'hello\n', { ignoreCase: true })).map((l: any) => l.type)).toEqual(['ctx']);
		// whitespace mode also ignores CRLF versus LF and a missing final newline
		expect((await d(h, 'diffLines', 'a\nb\n', 'a\r\nb', { ignoreWhitespace: true })).map((l: any) => l.type)).toEqual(['ctx', 'ctx']);
		expect((await d(h, 'diffLines', 'a\nb\n', 'a\r\nb')).map((l: any) => l.type)).toEqual(['del', 'del', 'add', 'add']);
	});
});

test.describe('Myers', () => {
	test('is minimal and reconstructs both sides (random sequences)', async ({ h }) => {
		const bad = await h.page.evaluate(() => {
			const { diffSeq } = (window as any).__h.lib.codeDiff;
			let s = 7;
			const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
			const lcs = (a: string[], b: string[]) => {
				const t = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
				for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) t[i][j] = a[i - 1] === b[j - 1] ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
				return t[a.length][b.length];
			};
			const out: string[] = [];
			for (let n = 0; n < 300; n++) {
				const a = Array.from({ length: Math.floor(rnd() * 14) }, () => 'abcd'[Math.floor(rnd() * 4)]);
				const b = Array.from({ length: Math.floor(rnd() * 14) }, () => 'abcd'[Math.floor(rnd() * 4)]);
				const ops = diffSeq(a, b);
				const ra: string[] = [], rb: string[] = [];
				for (const o of ops) { if (o.type !== 'add') ra.push(a[o.a]); if (o.type !== 'del') rb.push(b[o.b]); if (o.type === 'eq' && a[o.a] !== b[o.b]) out.push('eq mismatch'); }
				if (ra.join() !== a.join() || rb.join() !== b.join()) out.push(`reconstruct ${a.join('')} ${b.join('')}`);
				if (ops.filter((o: any) => o.type === 'eq').length !== lcs(a, b)) out.push(`not minimal ${a.join('')} ${b.join('')}`);
			}
			return out;
		});
		expect(bad).toEqual([]);
	});

	test('add and del ops carry the position on the other side', async ({ h }) => {
		const ops = await d(h, 'diffSeq', ['a', 'b', 'c'], ['a', 'x', 'y', 'c']);
		expect(ops).toEqual([{ type: 'eq', a: 0, b: 0 }, { type: 'del', a: 1, b: 1 }, { type: 'add', a: 2, b: 1 }, { type: 'add', a: 2, b: 2 }, { type: 'eq', a: 2, b: 3 }]);
		expect(await d(h, 'diffSeq', [], ['a'])).toEqual([{ type: 'add', a: 0, b: 0 }]);
		expect(await d(h, 'diffSeq', ['a'], [])).toEqual([{ type: 'del', a: 0, b: 0 }]);
		expect(await d(h, 'diffSeq', [], [])).toEqual([]);
	});

	test('past maxCost the middle becomes one replaced block', async ({ h }) => {
		const ops = await d(h, 'diffSeq', ['s', 'a', 'b', 'c', 'd', 'e'], ['s', 'e', 'd', 'c', 'b', 'a'], 2);
		expect(ops.map((o: any) => o.type).join(',')).toBe('eq,del,del,del,del,del,add,add,add,add,add');
		const exact = await d(h, 'diffSeq', ['s', 'a', 'b'], ['s', 'b', 'a']);
		expect(exact.filter((o: any) => o.type === 'eq')).toHaveLength(2);
	});

	test('a 10 000 line file with three edits diffs instantly', async ({ h }) => {
		const ms = await h.page.evaluate(() => {
			const { diffLines } = (window as any).__h.lib.codeDiff;
			const a = Array.from({ length: 10000 }, (_, i) => `line ${i}`);
			const b = [...a];
			b[10] = 'changed'; b.splice(5000, 1); b.splice(9000, 0, 'new');
			const t = performance.now();
			const r = diffLines(a.join('\n') + '\n', b.join('\n') + '\n');
			return [performance.now() - t, r.filter((l: any) => l.type !== 'ctx').length];
		});
		expect(ms[1]).toBe(4);
		if (process.env.COVERAGE !== '1') expect(ms[0]).toBeLessThan(500); // wall-clock budget: see diff-virtual.spec.ts
	});
});

test.describe('intra-line', () => {
	test('word mode marks the changed words, unicode included', async ({ h }) => {
		const r = await d(h, 'intraline', 'const total = price * 2;', 'const total = cost * 3;');
		expect(r.old).toEqual([{ text: 'const total = ', changed: false }, { text: 'price', changed: true }, { text: ' * ', changed: false }, { text: '2', changed: true }, { text: ';', changed: false }]);
		expect(r.new.filter((s: any) => s.changed).map((s: any) => s.text)).toEqual(['cost', '3']);
		const u = await d(h, 'intraline', 'café 日本語 ok', 'café 日本 ok');
		expect(u.old.map((s: any) => s.text).join('')).toBe('café 日本語 ok');
	});

	test('char mode splits by code point, never inside a surrogate pair', async ({ h }) => {
		const r = await d(h, 'intraline', 'a😀b', 'a😁b', 'char');
		expect(r.old.map((s: any) => [s.text, s.changed])).toEqual([['a', false], ['😀', true], ['b', false]]);
		expect(await d(h, 'charTokens', 'x😀')).toEqual(['x', '😀']);
		expect(await d(h, 'wordTokens', 'ab_1 + c')).toEqual(['ab_1', ' ', '+', ' ', 'c']);
		expect(await d(h, 'wordTokens', '')).toEqual([]);
	});

	test('lines with little in common get no intra-line marks; ignoreCase applies', async ({ h }) => {
		expect(await d(h, 'intraline', 'completely', 'different text here')).toBeNull();
		const r = await d(h, 'intraline', 'Hello World', 'hello there', 'word', { ignoreCase: true });
		expect(r.old.filter((s: any) => s.changed).map((s: any) => s.text)).toEqual(['World']);
	});

	test('annotateIntraline pairs the i-th removal with the i-th addition', async ({ h }) => {
		const lines = await d(h, 'annotateIntraline', await d(h, 'diffLines', 'x one two\nkeep\ny three four\n', 'x one 2\nkeep\ny 3 four\nextra line\n'));
		const segs = lines.filter((l: any) => l.segs).map((l: any) => `${l.type}:${l.segs.filter((s: any) => s.changed).map((s: any) => s.text).join('|')}`);
		expect(segs).toEqual(['del:two', 'add:2', 'del:three', 'add:3']);
		expect(lines.find((l: any) => l.text === 'extra line').segs).toBeUndefined();
		// a block with only removals, and char mode
		const only = await d(h, 'annotateIntraline', await d(h, 'diffLines', 'a\nb\n', 'a\n'), 'char');
		expect(only.every((l: any) => !l.segs)).toBe(true);
	});
});

test.describe('small helpers', () => {
	test('mergeSegs joins runs with the same flag and drops empty ones', async ({ h }) => {
		expect(await d(h, 'mergeSegs', [{ text: 'a', changed: false }, { text: '', changed: true }, { text: 'b', changed: false }, { text: 'c', changed: true }])).toEqual([{ text: 'ab', changed: false }, { text: 'c', changed: true }]);
	});
	test('formatHunks skips gap lines', async ({ h }) => {
		const hunks = await d(h, 'toHunks', [{ type: 'gap', text: '', count: 3 }, { type: 'add', newNo: 1, text: 'x' }]);
		expect(await d(h, 'formatHunks', hunks)).toBe('@@ -1 +1,2 @@\n+x\n');
	});
});

test.describe('hunks', () => {
	test('changes within 2 x context lines share a hunk; one more line apart splits them', async ({ h }) => {
		const lines = (n: number, ch: number[]) => Array.from({ length: n }, (_, i) => (ch.includes(i + 1) ? `X${i + 1}` : `l${i + 1}`)).join('\n') + '\n';
		const base = lines(30, []);
		expect(await d(h, 'toHunks', await d(h, 'diffLines', base, lines(30, [10, 17])))).toHaveLength(1); // 6 lines between
		expect(await d(h, 'toHunks', await d(h, 'diffLines', base, lines(30, [10, 18])))).toHaveLength(2); // 7 lines between
		expect(await d(h, 'toHunks', await d(h, 'diffLines', base, lines(30, [10, 18])), 0)).toHaveLength(2);
		expect(await d(h, 'toHunks', [])).toEqual([]);
		expect(await d(h, 'toHunks', await d(h, 'diffLines', 'a\n', 'a\n'))).toEqual([]);
	});

	test('headers print like git, including single-line and empty ranges', async ({ h }) => {
		expect(await d(h, 'hunkHeader', { oldStart: 1, oldLines: 1, newStart: 1, newLines: 1 })).toBe('@@ -1 +1 @@');
		expect(await d(h, 'hunkHeader', { oldStart: 0, oldLines: 0, newStart: 1, newLines: 3, section: 'fn()' })).toBe('@@ -0,0 +1,3 @@ fn()');
		expect(await d(h, 'unifiedPatch', 'a\n', 'a\n')).toBe('');
		expect(await d(h, 'unifiedPatch', 'a\n', 'b\n', 'old.txt', 'new.txt')).toBe('--- old.txt\n+++ new.txt\n@@ -1 +1 @@\n-a\n+b\n');
		expect(await d(h, 'unifiedPatch', 'a\n', 'b\n', undefined, undefined, 3, { ignoreCase: false })).toContain('@@ -1 +1 @@');
	});

	test('stats and change starts', async ({ h }) => {
		const lines = await d(h, 'diffLines', 'a\nb\nc\nd\n', 'a\nB\nc\nd\ne\n');
		expect(await d(h, 'diffStats', lines)).toEqual({ additions: 2, deletions: 1 });
		expect(await d(h, 'changeStarts', lines)).toEqual([1, 5]);
		expect(await d(h, 'describeChange', lines, [1, 5], 0)).toBe('Change 1 of 2: 1 line removed, 1 line added');
		expect(await d(h, 'describeChange', lines, [1, 5], 1)).toBe('Change 2 of 2: 1 line added');
		expect(await d(h, 'describeChange', [{ type: 'del', text: 'x' }, { type: 'del', text: 'y' }], [0], 0)).toBe('Change 1 of 1: 2 lines removed');
	});
});

test.describe('collapsed regions', () => {
	const big = (n: number, ch: number[]) => Array.from({ length: n }, (_, i) => (ch.includes(i + 1) ? `X${i + 1}` : `l${i + 1}`)).join('\n') + '\n';

	test('long unchanged runs fold with context kept around changes; short ones stay', async ({ h }) => {
		const lines = await d(h, 'diffLines', big(40, []), big(40, [20]));
		const items = await d(h, 'foldItems', lines, 3);
		const folds = items.filter((i: any) => i.type === 'fold');
		// the first fold ends 3 lines before the change (line index 19), the second starts 3 lines after it
		expect(folds.map((f: any) => [f.from, f.to, f.count, f.key, f.fixed])).toEqual([[0, 16, 16, 0, false], [24, 41, 17, 24, false]]);
		const near = await d(h, 'diffLines', big(11, []), big(11, [6]));
		expect((await d(h, 'foldItems', near, 3)).some((i: any) => i.type === 'fold')).toBe(false); // runs too short to fold
		expect((await d(h, 'foldItems', lines, Infinity)).some((i: any) => i.type === 'fold')).toBe(false); // context Infinity (null from JSON)
		expect((await d(h, 'foldItems', await d(h, 'diffLines', 'same\n', 'same\n'), 3))).toEqual([{ type: 'row', index: 0 }]);
	});

	test('expanding reveals rows from the top, the bottom or all', async ({ h }) => {
		const lines = await d(h, 'diffLines', big(60, []), big(60, [30]));
		const fold = (await d(h, 'foldItems', lines, 3)).find((i: any) => i.type === 'fold');
		expect(fold).toMatchObject({ from: 0, to: 26, count: 26 });
		let ex = await d(h, 'expandFold', {}, fold, 'top', 10);
		let items = await d(h, 'foldItems', lines, 3, ex);
		expect(items.find((i: any) => i.type === 'fold')).toMatchObject({ from: 10, count: 16, key: 0 });
		ex = await d(h, 'expandFold', ex, fold, 'bottom', 10);
		items = await d(h, 'foldItems', lines, 3, ex);
		expect(items.find((i: any) => i.type === 'fold')).toMatchObject({ from: 10, to: 16, count: 6 });
		ex = await d(h, 'expandFold', ex, fold, 'all');
		expect((await d(h, 'foldItems', lines, 3, ex)).filter((i: any) => i.type === 'fold' && i.key === 0)).toHaveLength(0);
		expect(await d(h, 'expandFold', ex, fold, 'top')).toEqual(ex); // already all
		const small = await d(h, 'expandFold', {}, { key: 5, count: 4 }, 'bottom'); // never past the fold's size
		expect(small).toEqual({ 5: { top: 0, bottom: 4 } });
		const topped = await d(h, 'foldItems', lines, 3, { 0: { top: 100, bottom: 100 } });
		expect(topped.some((i: any) => i.type === 'fold' && i.key === 0)).toBe(false);
	});

	test('a patch gap is a fixed fold', async ({ h }) => {
		const items = await d(h, 'foldItems', [{ type: 'gap', text: '', count: 12 }, { type: 'add', text: 'x', newNo: 13 }], 3);
		expect(items).toEqual([{ type: 'fold', key: 0, from: 0, to: 1, count: 12, fixed: true }, { type: 'row', index: 1 }]);
		expect((await d(h, 'foldItems', [{ type: 'gap', text: '' }], 3))[0].count).toBe(0);
	});
});

test.describe('split rows', () => {
	test('removals sit beside additions and fillers keep both sides aligned', async ({ h }) => {
		const lines = await d(h, 'diffLines', 'a\nb\nc\nd\n', 'a\nB1\nB2\nB3\nd\n');
		const rows = await d(h, 'splitRows', lines, lines.map((_: unknown, i: number) => i));
		const txt = rows.map((r: any) => `${r.left == null ? '' : lines[r.left].text}|${r.right == null ? '' : lines[r.right].text}`);
		expect(txt).toEqual(['a|a', 'b|B1', 'c|B2', '|B3', 'd|d']);
		const adds = await d(h, 'diffLines', 'a\n', 'a\nb\n');
		expect((await d(h, 'splitRows', adds, [0, 1])).map((r: any) => [r.left, r.right])).toEqual([[0, 0], [null, 1]]);
		const dels = await d(h, 'diffLines', 'a\nb\n', 'a\n');
		expect((await d(h, 'splitRows', dels, [1])).map((r: any) => [r.left, r.right])).toEqual([[1, null]]);
	});
});

test.describe('patch parsing', () => {
	test('unquotePath decodes git quoting', async ({ h }) => {
		expect(await p(h, 'unquotePath', 'plain.txt')).toBe('plain.txt');
		expect(await p(h, 'unquotePath', '"caf\\303\\251.txt"')).toBe('café.txt');
		expect(await p(h, 'unquotePath', '"tab\\there \\"q\\" back\\\\slash"')).toBe('tab\there "q" back\\slash');
		expect(await p(h, 'unquotePath', '"\\346\\227\\245\\346\\234\\254"')).toBe('日本');
		expect(await p(h, 'unquotePath', '"')).toBe('"');
	});

	test('plain unified diffs: several files, timestamps, /dev/null and counts that default to 1', async ({ h }) => {
		const patch = [
			'--- old/a.txt\t2024-01-01 10:00:00', '+++ new/a.txt\t2024-01-02 10:00:00', '@@ -1 +1 @@', '-x', '+y',
			'--- /dev/null', '+++ b/c.txt', '@@ -0,0 +1,2 @@', '+one', '+two',
			'--- a/d.txt', '+++ /dev/null', '@@ -1,2 +0,0 @@', '-one', '-two', ''
		].join('\n');
		const files = await p(h, 'parsePatch', patch);
		expect(files.map((f: any) => [f.status, f.oldPath, f.newPath, f.additions, f.deletions])).toEqual([
			['modified', 'old/a.txt', 'new/a.txt', 1, 1], ['added', undefined, 'c.txt', 2, 0], ['deleted', 'd.txt', undefined, 0, 2]
		]);
		expect(await p(h, 'filePath', files[2])).toBe('d.txt');
		expect(await p(h, 'filePath', {})).toBe('');
	});

	test('git extras: modes, similarity, binary, copy, and text before the first file', async ({ h }) => {
		const patch = [
			'From 1234 Mon Sep 17 00:00:00 2001', 'Subject: [PATCH] thing', '',
			'diff --git a/run.sh b/run.sh', 'old mode 100644', 'new mode 100755',
			'diff --git a/img.png b/img.png', 'index 1..2 100644', 'Binary files a/img.png and b/img.png differ',
			'diff --git a/x.bin b/x.bin', 'new file mode 100644', 'index 0000000..1111111', 'GIT binary patch', 'literal 3', 'abc', '',
			'diff --git a/a.txt b/b.txt', 'similarity index 100%', 'copy from a.txt', 'copy to b.txt', ''
		].join('\n');
		const files = await p(h, 'parsePatch', patch);
		expect(files.map((f: any) => [f.status, f.oldPath, f.newPath, f.binary, f.oldMode, f.newMode, f.similarity])).toEqual([
			['modified', 'run.sh', 'run.sh', false, '100644', '100755', undefined],
			['modified', 'img.png', 'img.png', true, undefined, undefined, undefined],
			['added', undefined, 'x.bin', true, undefined, '100644', undefined],
			['copied', 'a.txt', 'b.txt', false, undefined, undefined, 100]
		]);
		expect(await p(h, 'parsePatch', '')).toEqual([]);
		expect(await p(h, 'parsePatch', 'just some text\nnot a patch\n')).toEqual([]);
	});

	test('hunk content that looks like headers does not end the hunk; "\\ No newline" mid-hunk belongs to the line above', async ({ h }) => {
		const patch = [
			'diff --git a/f b/f', '--- a/f', '+++ b/f', '@@ -1,2 +1,2 @@', ' keep', '--- a/fake', '+++ b/fake', '',
			'diff --git a/g b/g', '--- a/g', '+++ b/g', '@@ -1 +1 @@', '-b', '\\ No newline at end of file', '+b', ''
		].join('\n');
		const files = await p(h, 'parsePatch', patch);
		expect(files).toHaveLength(2);
		expect(files[0].hunks[0].lines.map((l: any) => `${l.type}:${l.text}`)).toEqual(['ctx:keep', 'del:-- a/fake', 'add:++ b/fake']);
		expect(files[1].hunks[0].lines.map((l: any) => [l.type, l.text, !!l.noEol])).toEqual([['del', 'b', true], ['add', 'b', false]]);
		// a "\ No newline" with no line above it is ignored
		const odd = await p(h, 'parsePatch', '--- a\n+++ b\n@@ -1 +1 @@\n\\ No newline at end of file\n-x\n+y\n');
		expect(odd[0].hunks[0].lines.map((l: any) => l.type)).toEqual(['del', 'add']);
	});

	test('blank context lines (editors strip the leading space) and a trailing CR are kept', async ({ h }) => {
		const files = await p(h, 'parsePatch', '--- a\n+++ b\n@@ -1,3 +1,3 @@\n a\n\n-c\r\n+d\r\n');
		expect(files[0].hunks[0].lines.map((l: any) => [l.type, l.text, !!l.cr])).toEqual([['ctx', 'a', false], ['ctx', '', false], ['del', 'c', true], ['add', 'd', true]]);
	});

	test('patchLines puts a gap line where the patch skips lines', async ({ h }) => {
		const files = await p(h, 'parsePatch', '--- a\n+++ b\n@@ -5,2 +5,2 @@\n x\n-y\n+z\n@@ -20 +20 @@\n-q\n+r\n@@ -40,0 +41 @@\n+n\n');
		const lines = await p(h, 'patchLines', files[0]);
		expect(lines.map((l: any) => (l.type === 'gap' ? `gap${l.count}` : l.type))).toEqual(['gap4', 'ctx', 'del', 'add', 'gap13', 'del', 'add', 'gap20', 'add']);
		const top = await p(h, 'parsePatch', '--- a\n+++ b\n@@ -0,0 +1 @@\n+n\n');
		expect((await p(h, 'patchLines', top[0])).map((l: any) => l.type)).toEqual(['add']);
	});

	test('a patch without a final newline, and a broken quoted header', async ({ h }) => {
		const files = await p(h, 'parsePatch', '--- a\n+++ b\n@@ -1 +1 @@\n-x\n+y');
		expect(files[0].hunks[0].lines.map((l: any) => l.type)).toEqual(['del', 'add']);
		const broken = await p(h, 'parsePatch', 'diff --git "x');
		expect(broken).toHaveLength(1);
		expect(broken[0].newPath).toBe('');
	});

	test('git header paths: equal paths with spaces, differing paths, quoted names', async ({ h }) => {
		const files = await p(h, 'parsePatch', [
			'diff --git a/my file.txt b/my file.txt', 'diff --git a/x b/y z', 'diff --git "a/caf\\303\\251" "b/caf\\303\\251"', 'diff --git x', ''
		].join('\n'));
		expect(files.map((f: any) => [f.oldPath, f.newPath])).toEqual([['my file.txt', 'my file.txt'], ['x', 'y z'], ['café', 'café'], ['x', undefined]]);
	});
});

test.describe('git fixture corpus', () => {
	const dir = join(fileURLToPath(new URL('.', import.meta.url)), 'fixtures/diff');
	const names = [...new Set(readdirSync(dir).map((f) => f.replace(/\.[a-z]+$/, '')))].sort();
	const expected: Record<string, { status: string; oldPath?: string; newPath?: string }> = {
		modify: { status: 'modified', oldPath: 'f.txt', newPath: 'f.txt' }, 'insert-delete': { status: 'modified', oldPath: 'f.txt', newPath: 'f.txt' },
		add: { status: 'added', newPath: 'f.txt' }, delete: { status: 'deleted', oldPath: 'f.txt' },
		rename: { status: 'renamed', oldPath: 'f.txt', newPath: 'renamed.txt' }, 'rename-pure': { status: 'renamed', oldPath: 'f.txt', newPath: 'moved.txt' },
		'unicode-name': { status: 'modified', oldPath: 'café 日本.txt', newPath: 'café 日本.txt' },
		'space-name': { status: 'modified', oldPath: 'my file.txt', newPath: 'my file.txt' }
	};

	for (const name of names) {
		const read = (ext: string) => readFileSync(join(dir, `${name}.${ext}`), 'utf8');
		test(name, async ({ h }) => {
			const [oldT, newT, patch] = [read('old'), read('new'), read('patch')];
			const files = await p(h, 'parsePatch', patch);
			expect(files).toHaveLength(1);
			expect(files[0]).toMatchObject(expected[name] ?? { status: 'modified', oldPath: 'f.txt', newPath: 'f.txt' });
			const body = patch.slice(patch.indexOf('\n@@') + 1);
			if (!files[0].hunks.length) return; // a pure rename has no body

			// parsing then printing gives git's own hunks back, byte for byte
			expect(await d(h, 'formatHunks', files[0].hunks)).toBe(body);

			// generating our own hunks from the two texts matches git (the section text after @@ is git's function-context guess, which we do not compute)
			const ours = await d(h, 'formatHunks', await d(h, 'toHunks', await d(h, 'diffLines', oldT, newT)));
			const strip = (s: string) => s.replace(/^(@@ [^@]+ @@).*$/gm, '$1');
			expect(strip(ours)).toBe(strip(body));

			// the rendered rows rebuild both files exactly
			const rows = await d(h, 'diffLines', oldT, newT);
			const rebuild = (keep: string) => rows.filter((l: any) => l.type === 'ctx' || l.type === keep).map((l: any) => l.text + (l.cr ? '\r' : '') + (l.noEol ? '' : '\n')).join('');
			expect(rebuild('del')).toBe(oldT);
			expect(rebuild('add')).toBe(newT);
		});
	}
});

test.describe('file entries and the changed-files tree', () => {
	const f = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codeFiles.${fn}`, ...a);

	test('entryFromInput counts changes and picks a default status', async ({ h }) => {
		expect(await f(h, 'entryFromInput', { path: 'a.ts', old: 'a\nb\n', new: 'a\nB\nc\n' })).toEqual({ path: 'a.ts', status: 'modified', binary: false, additions: 2, deletions: 1, old: 'a\nb\n', new: 'a\nB\nc\n' });
		expect(await f(h, 'entryFromInput', { path: 'n.ts', oldPath: 'o.ts', old: 'x\n', new: 'x\n' })).toMatchObject({ status: 'renamed', oldPath: 'o.ts', additions: 0, deletions: 0 });
		expect(await f(h, 'entryFromInput', { path: 'same.ts', oldPath: 'same.ts' })).toMatchObject({ status: 'modified', old: '', new: '' });
		expect(await f(h, 'entryFromInput', { path: 'g.ts', status: 'added', new: 'x\ny\n' })).toMatchObject({ status: 'added', additions: 2 });
		expect(await f(h, 'entryFromInput', { path: 'i.ts', old: 'a  b\n', new: 'a b\n' }, { ignoreWhitespace: true })).toMatchObject({ additions: 0, deletions: 0 });
		expect(await f(h, 'entryFromInput', { path: 'b.bin', binary: true, old: 'x', new: 'y' })).toMatchObject({ binary: true, additions: 0, deletions: 0 });
	});

	test('entryFromInput reads a patch for the file', async ({ h }) => {
		const e = await f(h, 'entryFromInput', { path: 'p.txt', patch: '--- a/p.txt\n+++ b/p.txt\n@@ -1 +1,2 @@\n-x\n+y\n+z\n' });
		expect(e).toMatchObject({ additions: 2, deletions: 1, binary: false });
		expect(e.file.hunks).toHaveLength(1);
		expect(await f(h, 'entryFromInput', { path: 'e.txt', patch: '' })).toMatchObject({ additions: 0, deletions: 0, binary: false });
		expect(await f(h, 'entryFromInput', { path: 'b.png', patch: 'diff --git a/b.png b/b.png\nBinary files a/b.png and b/b.png differ\n' })).toMatchObject({ binary: true });
	});

	test('entriesFromPatch maps git statuses; a copy counts as added and a rename keeps its old path', async ({ h }) => {
		const patch = [
			'diff --git a/a b/b', 'similarity index 90%', 'rename from a', 'rename to b', '--- a/a', '+++ b/b', '@@ -1 +1 @@', '-x', '+y',
			'diff --git a/c b/d', 'similarity index 100%', 'copy from c', 'copy to d',
			'diff --git a/n b/n', 'new file mode 100644', '--- /dev/null', '+++ b/n', '@@ -0,0 +1 @@', '+q',
			'diff --git a/m b/m', 'deleted file mode 100644', '--- a/m', '+++ /dev/null', '@@ -1 +0,0 @@', '-q', ''
		].join('\n');
		const e = await f(h, 'entriesFromPatch', patch);
		expect(e.map((x: any) => [x.path, x.oldPath, x.status, x.additions, x.deletions])).toEqual([['b', 'a', 'renamed', 1, 1], ['d', 'c', 'added', 0, 0], ['n', undefined, 'added', 1, 0], ['m', undefined, 'deleted', 0, 1]]);
		expect(await f(h, 'entriesFromPatch', '')).toEqual([]);
	});

	test('totals, status letters', async ({ h }) => {
		expect(await f(h, 'totals', [{ additions: 2, deletions: 1 }, { additions: 3, deletions: 0 }])).toEqual({ files: 2, additions: 5, deletions: 1 });
		expect(await f(h, 'totals', [])).toEqual({ files: 0, additions: 0, deletions: 0 });
		const letters = [];
		for (const s of ['added', 'modified', 'deleted', 'renamed']) letters.push(await f(h, 'statusLetter', s));
		expect(letters).toEqual(['A', 'M', 'D', 'R']);
	});

	test('buildTree nests folders, puts folders first, sorts by name and labels files with their status', async ({ h }) => {
		const e = (path: string, status = 'modified') => ({ path, status, additions: 1, deletions: 0 });
		const tree = await f(h, 'buildTree', [e('z.txt'), e('src/b.ts', 'added'), e('src/lib/deep/x.ts'), e('src/a.ts', 'deleted'), e('README.md'), e('src/lib/y.ts')]);
		const shape = (nodes: any[]): unknown[] => nodes.map((n) => (n.children ? { [n.label]: shape(n.children) } : n.label));
		expect(shape(tree)).toEqual([{ src: [{ lib: [{ deep: ['x.ts'] }, 'y.ts'] }, 'a.ts', 'b.ts'] }, 'README.md', 'z.txt']);
		const src = tree[0];
		expect(src).toMatchObject({ id: 'dir:src', icon: 'folder' });
		const a = src.children.find((n: any) => n.label === 'a.ts');
		expect(a).toMatchObject({ id: 'src/a.ts', icon: 'file', badge: 'D', description: 'deleted, 1 added, 0 removed' });
		expect(await f(h, 'folderIds', tree)).toEqual(['dir:src', 'dir:src/lib', 'dir:src/lib/deep']);
		expect(await f(h, 'buildTree', [])).toEqual([]);
		expect(await f(h, 'folderIds', [])).toEqual([]);
	});
});
