// Writes tests/fixtures/merge/<case>/{base,ours,theirs,expected,conflicts} using real git:
//   expected = git merge-file -p --diff3 -L ours -L base -L theirs ours base theirs
// Run `node scripts/gen-merge-fixtures.mjs` after changing the cases; the output is committed so the tests do not need git.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';

const L = (...a) => a.join('\n') + '\n';
const nums = (n, f = (i) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i + 1));
const b = nums(8);
const base8 = L(...b);
/** `base8` with lines replaced (`{ 4: 'text' }`) or deleted (`{ 4: null }`). */
const edit = (changes) => L(...b.map((l, i) => (i + 1 in changes ? changes[i + 1] : l)).filter((l) => l !== null));
const crlf = (s) => s.replace(/\n/g, '\r\n');

const cases = {
	'stable-only': [base8, base8, base8],
	'ours-only': [base8, edit({ 3: 'three (ours)' }), base8],
	'theirs-only': [base8, base8, edit({ 6: 'six (theirs)' })],
	'both-sides-apart': [base8, edit({ 2: 'two (ours)' }), edit({ 7: 'seven (theirs)' })],
	'identical-change': [base8, edit({ 4: 'four (same)' }), edit({ 4: 'four (same)' })],
	'identical-delete': [base8, edit({ 4: null }), edit({ 4: null })],
	'conflict-middle': [base8, edit({ 4: 'four (ours)' }), edit({ 4: 'four (theirs)' })],
	'conflict-start': [base8, edit({ 1: 'one (ours)' }), edit({ 1: 'one (theirs)' })],
	'conflict-end': [base8, edit({ 8: 'eight (ours)' }), edit({ 8: 'eight (theirs)' })],
	'conflict-start-and-end': [base8, edit({ 1: 'one (ours)', 8: 'eight (ours)' }), edit({ 1: 'one (theirs)', 8: 'eight (theirs)' })],
	'two-conflicts': [base8, edit({ 2: 'two (ours)', 6: 'six (ours)' }), edit({ 2: 'two (theirs)', 6: 'six (theirs)' })],
	'conflict-and-clean': [base8, edit({ 2: 'two (ours)', 5: 'five (ours)' }), edit({ 2: 'two (theirs)', 7: 'seven (theirs)' })],
	'adjacent-changes': [base8, edit({ 3: 'three (ours)' }), edit({ 4: 'four (theirs)' })],
	'adjacent-multi-line': [base8, edit({ 2: 'two (ours)', 3: 'three (ours)' }), edit({ 4: 'four (theirs)', 5: 'five (theirs)' })],
	'one-line-gap': [base8, edit({ 3: 'three (ours)' }), edit({ 5: 'five (theirs)' })],
	'delete-vs-edit': [base8, edit({ 4: null }), edit({ 4: 'four (theirs)' })],
	'edit-vs-delete': [base8, edit({ 4: 'four (ours)' }), edit({ 4: null })],
	'delete-vs-delete-different': [base8, edit({ 3: null, 4: null }), edit({ 4: null, 5: null })],
	'delete-block-vs-edit-inside': [base8, edit({ 3: null, 4: null, 5: null }), edit({ 4: 'four (theirs)' })],
	'insert-same-spot-different': [base8, edit({ 4: 'line 4\nadded by ours' }), edit({ 4: 'line 4\nadded by theirs' })],
	'insert-same-spot-same': [base8, edit({ 4: 'line 4\nadded' }), edit({ 4: 'line 4\nadded' })],
	'insert-at-start-different': [base8, 'ours first\n' + base8, 'theirs first\n' + base8],
	'insert-at-end-different': [base8, base8 + 'ours last\n', base8 + 'theirs last\n'],
	'insert-vs-edit-next-line': [base8, edit({ 3: 'line 3\ninserted by ours' }), edit({ 4: 'four (theirs)' })],
	'one-side-rewrites-all': [base8, L(...nums(8, (i) => `new ${i}`)), edit({ 4: 'four (theirs)' })],
	'entirely-conflicting': [base8, L(...nums(8, (i) => `ours ${i}`)), L(...nums(8, (i) => `theirs ${i}`))],
	'entirely-conflicting-different-lengths': [base8, L('o1', 'o2'), L('t1', 't2', 't3', 't4', 't5')],
	'empty-all': ['', '', ''],
	'empty-base-both-add-different': ['', L('ours'), L('theirs')],
	'empty-base-both-add-same': ['', L('same'), L('same')],
	'empty-base-ours-adds': ['', L('ours', 'more'), ''],
	'empty-ours-deleted-all': [base8, '', edit({ 4: 'four (theirs)' })],
	'empty-both-deleted-all': [base8, '', ''],
	'empty-theirs-deleted-all': [base8, base8, ''],
	'crlf-clean': [crlf(base8), crlf(edit({ 2: 'two (ours)' })), crlf(edit({ 6: 'six (theirs)' }))],
	'crlf-conflict': [crlf(base8), crlf(edit({ 4: 'four (ours)' })), crlf(edit({ 4: 'four (theirs)' }))],
	'crlf-vs-lf-line': [base8, base8.replace('line 4\n', 'line 4\r\n'), edit({ 6: 'six (theirs)' })],
	'crlf-vs-lf-conflict': [base8, base8.replace('line 4\n', 'line 4\r\n'), edit({ 4: 'four (theirs)' })],
	'crlf-no-eol-conflict': ['p\r\nq\r\nx', 'p\r\nq\r\ny', 'p\r\nq\r\nz'],
	'crlf-no-eol-lone-line': ['x', 'y', 'z'].map((s) => s),
	'crlf-empty-base': ['', 'y\r\n', 'z\r\n'],
	'crlf-empty-ours': ['x\r\n', '', 'z\r\n'],
	'crlf-ours-only-markers': [base8, crlf(edit({ 4: 'four (ours)' })), edit({ 4: 'four (theirs)' })],
	'crlf-theirs-only-markers': [base8, edit({ 4: 'four (ours)' }), crlf(edit({ 4: 'four (theirs)' }))],
	'crlf-base-only-markers': [crlf(base8), edit({ 4: 'four (ours)' }), edit({ 4: 'four (theirs)' })],
	'crlf-conflict-at-start': [crlf(base8), crlf(edit({ 1: 'one (ours)' })), crlf(edit({ 1: 'one (theirs)' }))],
	'no-eol-all-same': ['a\nb', 'a\nb', 'a\nb'],
	'no-eol-ours-edit-last': ['a\nb', 'a\nB', 'a\nb'],
	'no-eol-both-edit-last-differently': ['a\nb', 'a\nB', 'a\nbee'],
	'no-eol-both-edit-last-same': ['a\nb', 'a\nB', 'a\nB'],
	'no-eol-added-by-theirs': ['a\nb\n', 'a\nb\n', 'a\nb'],
	'no-eol-conflict-with-eol': ['a\nb', 'a\nb\n', 'a\nb\nc'],
	'no-eol-conflict-middle-and-end': [L('a', 'b', 'c') + 'd', L('a', 'B', 'c') + 'D', L('a', 'bee', 'c') + 'dee'],
	'no-eol-append-line': ['a\nb', 'a\nb\nc', 'a\nb'],
	'single-line-no-eol': ['x', 'y', 'z'],
	'single-line-conflict': [L('x'), L('y'), L('z')],
	'blank-lines': [L('a', '', '', 'b', ''), L('a', '', 'o', '', 'b', ''), L('a', '', '', 'b', 't', '')],
	'unicode': [L('héllo', 'wörld', '日本語'), L('héllo', 'wörld (o)', '日本語'), L('héllo', 'wörld (t)', '日本語')],
	'markers-in-text': [L('a', '<<<<<<< x', 'b'), L('a', '<<<<<<< x', 'B'), L('a', '<<<<<<< x', 'bee')]
};

// pseudo-random cases on files whose lines are all different, so every diff has a single answer and git's and ours cannot disagree
let seed = 20260101;
const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
const mutate = (lines, tag) => {
	const out = [];
	let k = 0;
	for (const l of lines) {
		const r = rnd();
		if (r >= 0.1) out.push(r < 0.25 ? `${l} ${tag}${k++}` : l);
		if (rnd() < 0.1) out.push(`${tag} added ${k++}`);
	}
	return out;
};
for (let n = 0; n < 40; n++) {
	const lines = nums(6 + Math.floor(rnd() * 14), (i) => `row ${i} ${Math.floor(rnd() * 1e6)}`);
	const o = mutate(lines, 'o'), t = mutate(lines, 't');
	const fin = (a, bare) => (a.length ? L(...a).slice(0, bare ? -1 : undefined) : '');
	cases[`random-${String(n).padStart(2, '0')}`] = [fin(lines), fin(o, rnd() < 0.15), fin(t, rnd() < 0.15)];
}

const root = join(import.meta.dirname, '..', 'tests', 'fixtures', 'merge');
rmSync(root, { recursive: true, force: true });
const tmp = mkdtempSync(join(tmpdir(), 'merge-'));
let conflicting = 0;
for (const [name, [base, ours, theirs]] of Object.entries(cases)) {
	const dir = join(root, name);
	mkdirSync(dir, { recursive: true });
	for (const [f, s] of Object.entries({ base, ours, theirs })) {
		writeFileSync(join(dir, f), s);
		writeFileSync(join(tmp, f), s);
	}
	const r = spawnSync('git', ['merge-file', '-p', '--diff3', '-L', 'ours', '-L', 'base', '-L', 'theirs', join(tmp, 'ours'), join(tmp, 'base'), join(tmp, 'theirs')]);
	if (r.status === null || r.status > 127) throw new Error(`git merge-file failed for ${name}: ${r.stderr}`);
	writeFileSync(join(dir, 'expected'), r.stdout);
	writeFileSync(join(dir, 'conflicts'), String(r.status));
	if (r.status) conflicting++;
}
rmSync(tmp, { recursive: true, force: true });
console.log(`${Object.keys(cases).length} cases, ${conflicting} with conflicts, written to ${root}`);
