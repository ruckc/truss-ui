import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, type Harness } from './fixtures';

/** The pure three-way merge of @ruckc/truss-code, driven through the harness (`h.lib`) so it is measured like everything else. */
const m = (h: Harness, fn: string, ...a: unknown[]) => h.lib(`codeMerge.${fn}`, ...a);
const kinds = (r: { regions: { kind: string }[] }) => r.regions.map((x) => x.kind);
const git = { ours: 'ours', base: 'base', theirs: 'theirs' };
const text = (h: Harness, base: string, ours: string, theirs: string) => m(h, 'mergeText', base, ours, theirs, git).then((r: any) => r.text as string);
const lines = (...a: string[]) => a.join('\n') + '\n';
const crlf = (s: string) => s.replace(/\n/g, '\r\n');

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'fixtures', 'merge');
const cases = readdirSync(root).sort();
const read = (c: string, f: string) => readFileSync(join(root, c, f), 'utf8');

test.describe('diff3 against git merge-file --diff3', () => {
	test('there are fixtures for every kind of case', () => {
		expect(cases.length).toBeGreaterThan(80);
		for (const n of ['conflict-start', 'conflict-end', 'adjacent-changes', 'delete-vs-edit', 'empty-all', 'crlf-conflict', 'no-eol-conflict-with-eol', 'entirely-conflicting']) expect(cases).toContain(n);
	});

	test('every fixture merges byte for byte like git (text and conflict count)', async ({ h }) => {
		const inputs = cases.map((c) => [c, read(c, 'base'), read(c, 'ours'), read(c, 'theirs')]);
		const got = await h.page.evaluate(
			([ins, labels]) => {
				const { mergeText } = (window as any).__h.lib.codeMerge;
				return (ins as string[][]).map(([c, b, o, t]) => { const r = mergeText(b, o, t, labels); return [c, r.text, r.conflicts]; });
			},
			[inputs, git] as const
		);
		const bad: string[] = [];
		for (const [c, t, n] of got as [string, string, number][]) {
			if (t !== read(c, 'expected')) bad.push(`${c}: text differs\n--- got\n${JSON.stringify(t)}\n--- git\n${JSON.stringify(read(c, 'expected'))}`);
			if (n !== Number(read(c, 'conflicts'))) bad.push(`${c}: ${n} conflicts, git says ${read(c, 'conflicts')}`);
		}
		expect(bad).toEqual([]);
	});
});

test.describe('regions', () => {
	test('one-sided changes apply, identical changes apply once, different ones conflict', async ({ h }) => {
		const base = lines('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h');
		const r = await m(h, 'diff3', base, lines('a', 'B', 'c', 'd', 'e', 'F', 'g', 'h1'), lines('a', 'b', 'c', 'D', 'e', 'F', 'g', 'H'));
		expect(kinds(r)).toEqual(['stable', 'ours', 'stable', 'theirs', 'stable', 'both', 'stable', 'conflict']);
		expect(r.conflicts).toBe(1);
		const x = r.regions[7];
		expect([x.base, x.ours, x.theirs].map((l: { text: string }[]) => l.map((q) => q.text))).toEqual([['h'], ['h1'], ['H']]);
	});

	test('a change on only one side is never a conflict, even a deletion or an insertion', async ({ h }) => {
		const base = lines('a', 'b', 'c');
		expect(await text(h, base, lines('a', 'c'), base)).toBe(lines('a', 'c'));
		expect(await text(h, base, base, lines('a', 'b', 'x', 'c'))).toBe(lines('a', 'b', 'x', 'c'));
		expect(await text(h, base, lines('z', 'a', 'b', 'c'), lines('a', 'b', 'c', 'y'))).toBe(lines('z', 'a', 'b', 'c', 'y'));
	});

	test('changes that touch are one conflict, with a line between they are two clean changes', async ({ h }) => {
		const base = lines('1', '2', '3', '4', '5');
		const touching = await m(h, 'diff3', base, lines('1', 'O', '3', '4', '5'), lines('1', '2', 'T', '4', '5'));
		expect(kinds(touching)).toEqual(['stable', 'conflict', 'stable']);
		expect(touching.regions[1].base.map((l: { text: string }) => l.text)).toEqual(['2', '3']);
		const apart = await m(h, 'diff3', base, lines('1', 'O', '3', '4', '5'), lines('1', '2', '3', 'T', '5'));
		expect(kinds(apart)).toEqual(['stable', 'ours', 'stable', 'theirs', 'stable']);
	});

	test('a chain of overlapping changes becomes a single conflict', async ({ h }) => {
		const base = lines('1', '2', '3', '4', '5', '6');
		const r = await m(h, 'diff3', base, lines('1', 'O', 'O', '4', '5', '6'), lines('1', '2', 'T', 'T', '5', '6'));
		expect(kinds(r)).toEqual(['stable', 'conflict', 'stable']);
		expect(r.conflicts).toBe(1);
		// their change is first in the chain, ours reaches into it from the other end
		const rev = await m(h, 'diff3', base, lines('1', '2', 'O', 'O', '5', '6'), lines('1', 'T', 'T', '4', '5', '6'));
		expect(kinds(rev)).toEqual(['stable', 'conflict', 'stable']);
	});

	test('conflicts at the very start and the very end have no stable region around them', async ({ h }) => {
		const base = lines('a', 'b', 'c');
		const r = await m(h, 'diff3', base, lines('A', 'b', 'C'), lines('1', 'b', '3'));
		expect(kinds(r)).toEqual(['conflict', 'stable', 'conflict']);
		expect(r.regions[0].at).toEqual({ base: 0, ours: 0, theirs: 0 });
		expect(r.regions[2].at).toEqual({ base: 2, ours: 2, theirs: 2 });
	});

	test('positions follow the length changes of earlier regions', async ({ h }) => {
		const base = lines('a', 'b', 'c', 'd');
		const r = await m(h, 'diff3', base, lines('a', 'x1', 'x2', 'x3', 'b', 'c', 'D'), lines('a', 'b', 'c', 'dd', 'd2'));
		const last = r.regions[r.regions.length - 1];
		expect(kinds(r).at(-1)).toBe('conflict');
		expect(last.at).toEqual({ base: 3, ours: 6, theirs: 3 });
		expect(r.regions[0]).toMatchObject({ kind: 'stable', at: { base: 0, ours: 0, theirs: 0 } });
	});

	test('empty files', async ({ h }) => {
		expect((await m(h, 'diff3', '', '', '')).regions).toEqual([]);
		expect(kinds(await m(h, 'diff3', '', 'x\n', 'y\n'))).toEqual(['conflict']);
		expect(kinds(await m(h, 'diff3', '', 'x\n', 'x\n'))).toEqual(['both']);
		expect(kinds(await m(h, 'diff3', 'x\n', '', 'x\n'))).toEqual(['ours']);
		expect(await text(h, 'x\n', '', 'x\n')).toBe('');
	});

	test('a line with a different ending is a different line', async ({ h }) => {
		expect(kinds(await m(h, 'diff3', 'a\nb\n', 'a\r\nb\n', 'a\nb\n'))).toEqual(['ours', 'stable']);
		expect(kinds(await m(h, 'diff3', 'a\nb', 'a\nb\n', 'a\nb'))).toEqual(['stable', 'ours']);
		expect(kinds(await m(h, 'diff3', 'a\nb', 'a\nb\n', 'a\nb\n'))).toEqual(['stable', 'both']);
	});
});

test.describe('resolutions and output', () => {
	const base = lines('a', 'b', 'c', 'd');
	const ours = lines('a', 'O1', 'O2', 'c', 'D1');
	const theirs = lines('a', 'T1', 'c', 'D2');

	test('every choice puts its lines into the result', async ({ h }) => {
		const merge = await m(h, 'diff3', base, ours, theirs);
		expect(merge.conflicts).toBe(2);
		const out = (res: unknown[]) => m(h, 'render', merge, res) as Promise<{ text: string; resolved: number }>;
		const each = async (c: unknown) => (await out([c, { choice: 'base' }])).text;
		expect(await each({ choice: 'ours' })).toBe(lines('a', 'O1', 'O2', 'c', 'd'));
		expect(await each({ choice: 'theirs' })).toBe(lines('a', 'T1', 'c', 'd'));
		expect(await each({ choice: 'ours-theirs' })).toBe(lines('a', 'O1', 'O2', 'T1', 'c', 'd'));
		expect(await each({ choice: 'theirs-ours' })).toBe(lines('a', 'T1', 'O1', 'O2', 'c', 'd'));
		expect(await each({ choice: 'base' })).toBe(lines('a', 'b', 'c', 'd'));
		expect(await each({ choice: 'custom', text: 'mine\nlines' })).toBe(lines('a', 'mine', 'lines', 'c', 'd'));
		expect(await each({ choice: 'custom' })).toBe(lines('a', 'c', 'd'));
		expect((await out([{ choice: 'ours' }, { choice: 'theirs' }])).resolved).toBe(2);
		expect((await out([undefined, { choice: 'theirs' }])).resolved).toBe(1);
		expect((await out([])).resolved).toBe(0);
	});

	test('unresolved conflicts stay as diff3 blocks between resolved text; labels are used', async ({ h }) => {
		const merge = await m(h, 'diff3', base, ours, theirs);
		const r = await m(h, 'render', merge, [undefined, { choice: 'theirs' }], { ours: 'HEAD', base: 'anc', theirs: 'feature' });
		expect(r.text).toBe(lines('a', '<<<<<<< HEAD', 'O1', 'O2', '||||||| anc', 'b', '=======', 'T1', '>>>>>>> feature', 'c', 'D2'));
		expect(r.parts.filter((p: { marker: boolean }) => p.marker).map((p: { text: string }) => p.text)).toEqual(['<<<<<<< HEAD\n', '||||||| anc\n', '=======\n', '>>>>>>> feature\n']);
		expect(r.parts.every((p: { region: unknown }) => typeof p.region === 'number')).toBe(true);
		// no labels: git's defaults
		expect((await m(h, 'render', merge)).text).toContain('<<<<<<< ours\n');
	});

	test('a missing final newline survives where it was the last line, and gets one where text follows', async ({ h }) => {
		const merge = await m(h, 'diff3', 'a\nb', 'a\nB', 'a\nbee');
		const res = (choice: string) => m(h, 'render', merge, [{ choice }]).then((r: { text: string }) => r.text);
		expect(await res('ours')).toBe('a\nB');
		expect(await res('theirs')).toBe('a\nbee');
		expect(await res('ours-theirs')).toBe('a\nB\nbee');
		expect(await res('base')).toBe('a\nb');
		expect(await res('custom')).toBe('a\n');
		expect((await m(h, 'render', merge, [])).text).toBe('a\n<<<<<<< ours\nB\n||||||| base\nb\n=======\nbee\n>>>>>>> theirs\n');
	});

	test('CRLF documents get CRLF markers and keep their endings; mixed ones use LF markers', async ({ h }) => {
		const r = await m(h, 'mergeText', crlf(lines('a', 'b')), crlf(lines('a', 'O')), crlf(lines('a', 'T')));
		expect(r.text).toBe('a\r\n<<<<<<< ours\r\nO\r\n||||||| base\r\nb\r\n=======\r\nT\r\n>>>>>>> theirs\r\n');
		const merge = await m(h, 'diff3', crlf(lines('a', 'b')), crlf(lines('a', 'O')), crlf(lines('a', 'T')));
		expect((await m(h, 'render', merge, [{ choice: 'ours-theirs' }])).text).toBe('a\r\nO\r\nT\r\n');
		// one CRLF line among LF ones: the markers around it stay LF (the crlf-*-only-markers fixtures check this against git)
		const mixed = await m(h, 'mergeText', lines('a', 'b', 'c'), lines('a', 'b', 'O') + 'x\r\n', lines('a', 'b', 'T'));
		expect(mixed.text).toBe('a\nb\n<<<<<<< ours\nO\nx\r\n||||||| base\nc\n=======\nT\n>>>>>>> theirs\n');
		// a CRLF line followed by an LF-only last line: the last line without an ending gets the ending of what follows it
		const noEol = await m(h, 'render', await m(h, 'diff3', 'a\r\nb', 'a\r\nB', 'a\r\nbee'), [{ choice: 'ours-theirs' }]);
		expect(noEol.text).toBe('a\r\nB\nbee');
	});

	test('markers decide CRLF from the line before the conflict, or from a lone final line', async ({ h }) => {
		expect((await m(h, 'mergeText', 'x', 'y', 'z')).text).toBe('<<<<<<< ours\ny\n||||||| base\nx\n=======\nz\n>>>>>>> theirs\n');
		const c = 'p\r\nq\r\nx';
		expect((await m(h, 'mergeText', c, 'p\r\nq\r\ny', 'p\r\nq\r\nz')).text).toBe('p\r\nq\r\n<<<<<<< ours\r\ny\r\n||||||| base\r\nx\r\n=======\r\nz\r\n>>>>>>> theirs\r\n');
		// an empty base cannot say CRLF, so git uses LF markers (the crlf-empty-base fixture checks it)
		expect((await m(h, 'mergeText', '', 'y\r\n', 'z\r\n')).text).toBe('<<<<<<< ours\ny\r\n||||||| base\n=======\nz\r\n>>>>>>> theirs\n');
	});

	test('a line without an ending that something follows takes the ending of what follows', async ({ h }) => {
		const merge = await m(h, 'diff3', 'a\nb', 'a\nB', 'a\nbee\r\n');
		expect((await m(h, 'render', merge, [{ choice: 'ours-theirs' }])).text).toBe('a\nB\r\nbee\r\n');
		expect((await m(h, 'render', merge, [{ choice: 'theirs-ours' }])).text).toBe('a\nbee\r\nB');
	});

	test('customResolution uses the line endings of the region and always ends a non-empty text', async ({ h }) => {
		const line = (cr: boolean) => ({ text: 'x', cr, noEol: false });
		const region = (ours: unknown[], base: unknown[], theirs: unknown[]) => ({ kind: 'conflict', ours, base, theirs, at: { base: 0, ours: 0, theirs: 0 } });
		const custom = (r: unknown, text: string) => m(h, 'customResolution', r, text);
		expect(await custom(region([line(false)], [], []), 'a\nb')).toEqual({ choice: 'custom', text: 'a\nb\n' });
		expect(await custom(region([line(true)], [], []), 'a\nb')).toEqual({ choice: 'custom', text: 'a\r\nb\r\n' });
		expect(await custom(region([], [line(true)], []), 'a\r\nb\n')).toEqual({ choice: 'custom', text: 'a\r\nb\r\n' });
		expect(await custom(region([], [], [line(true)]), 'a\rb\r\n')).toEqual({ choice: 'custom', text: 'a\r\nb\r\n' });
		expect(await custom(region([line(false)], [], []), '')).toEqual({ choice: 'custom', text: '' });
		expect(await m(h, 'linesText', [line(true), line(false)])).toBe('x\nx');
	});

	test('nothing to merge: no conflicts and the text comes back unchanged', async ({ h }) => {
		const t = lines('a', 'b');
		expect(await m(h, 'mergeText', t, t, t)).toMatchObject({ text: t, conflicts: 0, resolved: 0 });
	});

	test('random edits: regions tile every document and a conflict-free merge is the same whichever side wins', async ({ h }) => {
		const bad = await h.page.evaluate(() => {
			const { diff3, render } = (window as any).__h.lib.codeMerge;
			let s = 11;
			const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
			const out: string[] = [];
			for (let n = 0; n < 300; n++) {
				const base = Array.from({ length: 4 + Math.floor(rnd() * 8) }, (_, i) => `b${i}`);
				const edit = (tag: string) => base.flatMap((l, i) => { const r = rnd(); return r < 0.12 ? [] : r < 0.3 ? [`${l}${tag}`] : r < 0.4 ? [l, `${tag}${i}`] : [l]; });
				const o = edit('o'), t = edit('t');
				const j = (a: string[]) => a.map((x) => x + '\n').join('');
				const mg = diff3(j(base), j(o), j(t));
				const all = (choice: string) => render(mg, Array.from({ length: mg.conflicts }, () => ({ choice })));
				if (all('ours').resolved !== mg.conflicts) out.push('resolved count');
				for (const k of ['base', 'ours', 'theirs'] as const) {
					const joined = mg.regions.map((r: { [k: string]: { text: string }[] }) => r[k].map((l) => l.text + '\n').join('')).join('');
					if (joined !== j(k === 'base' ? base : k === 'ours' ? o : t)) out.push(`${k} not tiled`);
				}
				if (!mg.conflicts && all('ours').text !== all('theirs').text) out.push('clean merge depends on the choice');
			}
			return out;
		});
		expect(bad).toEqual([]);
	});
});
