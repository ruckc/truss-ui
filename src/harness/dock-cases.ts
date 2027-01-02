// #456: unit cases for the /dock layout model (src/lib/dock.ts). tests-ssr/dock.test.mjs runs each one in Node (no DOM, no Svelte);
// tests/dock-workspace-456.spec.ts runs them all again in the browser through `run`, so the browser coverage counts the module too.
import * as Dock from '../lib/dock';
import type { DockLayout, DockNode } from '../lib/dock';

type D = typeof Dock;
const json = (v: unknown) => JSON.stringify(v);
function eq(actual: unknown, expected: unknown, what = 'value') {
	if (json(actual) !== json(expected)) throw new Error(`${what}: expected ${json(expected)}, got ${json(actual)}`);
}
function ok(cond: unknown, what: string) {
	if (!cond) throw new Error(what);
}
const g = (id: string, tabs: string[], active?: string): DockNode => ({ type: 'group', id, tabs, ...(active !== undefined ? { active } : {}) });
const s = (id: string, dir: 'row' | 'column', sizes: number[], children: DockNode[]): DockNode => ({ type: 'split', id, dir, sizes, children });
const L = (root: DockNode, extra: Partial<DockLayout> = {}): DockLayout => ({ version: 1, root, ...extra });
/** g1 [a b] | g2 [c], row, 50/50, a focused. */
const two = () => L(s('s1', 'row', [50, 50], [g('g1', ['a', 'b'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
const frozen = <T>(v: T): T => {
	const f = (x: unknown) => { if (x && typeof x === 'object') { Object.values(x).forEach(f); Object.freeze(x); } };
	f(v);
	return v;
};

/** A small seeded PRNG (mulberry32), so the random layouts are the same on every run. */
function rng(seed: number) {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}
/** A random, often broken layout: ids and tabs from small pools (so duplicates are common), bad sizes, single children, empty groups. */
function randomLayout(r: () => number): DockLayout {
	const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
	const SIZES = [1, 2, 50, 0, -1, NaN, Infinity, 1e308, 1e-300, 7];
	const node = (depth: number): DockNode => {
		const id = pick(['x', 'y', 'g1', 'g2', 's1', 's2', '', 'z']);
		if (depth > 3 || r() < 0.4) return { type: 'group', id, tabs: Array.from({ length: Math.floor(r() * 4) }, () => pick(['a', 'b', 'c', 'd', 'e'])), ...(r() < 0.5 ? { active: pick(['a', 'b', 'zz']) } : {}) };
		const children = Array.from({ length: 1 + Math.floor(r() * 3) }, () => node(depth + 1));
		const sizes = Array.from({ length: Math.floor(r() * (children.length + 2)) }, () => pick(SIZES));
		return { type: 'split', id, dir: pick(['row', 'column'] as const), sizes, children };
	};
	return { version: 1, root: node(0), ...(r() < 0.5 ? { active: pick(['a', 'b', 'c', 'zz']) } : {}), ...(r() < 0.3 ? { maximized: pick(['x', 'g1', 's1', 'zz']) } : {}) };
}
/** A chain of single-child splits `depth` deep around one group. */
function deep(depth: number): unknown {
	let n: unknown = { type: 'group', id: 'leaf', tabs: ['a'] };
	for (let i = 0; i < depth; i++) n = { type: 'split', id: `s${i}`, dir: 'row', sizes: [1, 1], children: [n, { type: 'group', id: `k${i}`, tabs: [`t${i}`] }] };
	return { version: 1, root: n };
}

export const CASES: [name: string, run: (D: D) => void][] = [
	['createLayout: one group with the tabs, the first active', (D) => {
		eq(D.createLayout(['a', 'b']), { version: 1, root: { type: 'group', id: 'g1', tabs: ['a', 'b'], active: 'a' }, active: 'a' });
		eq(D.createLayout(), { version: 1, root: { type: 'group', id: 'g1', tabs: [] } });
		eq(D.createLayout(['x', 'x'], 'main').root, { type: 'group', id: 'main', tabs: ['x'], active: 'x' });
	}],
	['groups, tabsOf, findGroup, findNode and visibleTabs read the tree in layout order', (D) => {
		const l = L(s('s1', 'row', [50, 50], [g('g1', ['a', 'b'], 'b'), s('s2', 'column', [50, 50], [g('g2', ['c']), g('g3', ['d'], 'd')])]), { active: 'b' });
		eq(D.groups(l).map((x) => x.id), ['g1', 'g2', 'g3']);
		eq(D.tabsOf(l), ['a', 'b', 'c', 'd']);
		eq(D.findGroup(l, 'c')?.id, 'g2');
		eq(D.findGroup(l, 'zz'), undefined);
		eq(D.findNode(l, 's2')?.type, 'split');
		eq(D.findNode(l, 'nope'), undefined);
		eq(D.visibleTabs(l), ['b', 'c', 'd']);
		eq(D.visibleTabs({ ...l, maximized: 'g3' }), ['d']);
		eq(D.visibleTabs({ ...l, maximized: 'gone' }), ['b', 'c', 'd']);
		eq(D.visibleTabs(L(g('g1', []))), []);
	}],
	['neighbourGroup wraps around and needs another group', (D) => {
		const l = L(s('s1', 'row', [1, 1, 1], [g('g1', ['a']), g('g2', ['b']), g('g3', ['c'])]));
		eq(D.neighbourGroup(l, 'g1', 1), 'g2');
		eq(D.neighbourGroup(l, 'g3', 1), 'g1');
		eq(D.neighbourGroup(l, 'g1', -1), 'g3');
		eq(D.neighbourGroup(l, 'zz', 1), undefined);
		eq(D.neighbourGroup(L(g('g1', ['a'])), 'g1', 1), undefined);
	}],
	['openTab: joins the focused group at the end and focuses it', (D) => {
		const l = D.openTab(two(), 'x');
		eq(D.findGroup(l, 'x')?.id, 'g1');
		eq(D.findGroup(l, 'x')?.tabs, ['a', 'b', 'x']);
		eq(l.active, 'x');
		// nothing focused: the first group
		eq(D.findGroup(D.openTab({ ...two(), active: undefined }, 'x'), 'x')?.id, 'g1');
		// an empty workspace
		eq(D.openTab(D.createLayout(), 'x'), D.createLayout(['x']));
		// an open tab is focused instead
		const f = D.openTab(two(), 'c');
		eq(f.active, 'c');
		eq(D.tabsOf(f), ['a', 'b', 'c']);
	}],
	['openTab with a target: a group, an index, a side; an open tab moves there', (D) => {
		eq(D.findGroup(D.openTab(two(), 'x', { group: 'g2' }), 'x')?.tabs, ['c', 'x']);
		eq(D.findGroup(D.openTab(two(), 'x', { group: 'g2', index: 0 }), 'x')?.tabs, ['x', 'c']);
		const sp = D.openTab(two(), 'x', { group: 'g2', side: 'bottom' });
		eq(sp.root, s('s1', 'row', [50, 50], [g('g1', ['a', 'b'], 'a'), s('s2', 'column', [50, 50], [g('g2', ['c'], 'c'), g('g3', ['x'], 'x')])]));
		eq(sp.active, 'x');
		// a side of an empty root group: the tab simply goes into it
		eq(D.openTab(D.createLayout(), 'x', { group: 'g1', side: 'left' }), D.createLayout(['x']));
		// the target is a split, or unknown: the focused group
		eq(D.findGroup(D.openTab(two(), 'x', { group: 's1' }), 'x')?.id, 'g1');
		// opening into another group ends a maximize
		eq(D.openTab({ ...two(), maximized: 'g1' }, 'x', { group: 'g2' }).maximized, undefined);
		eq(D.openTab({ ...two(), maximized: 'g1' }, 'x').maximized, 'g1');
		// already open, with a target: moved
		eq(D.findGroup(D.openTab(two(), 'a', { group: 'g2' }), 'a')?.id, 'g2');
	}],
	['closeTab: the neighbour takes over, an emptied group collapses, focus stays near', (D) => {
		const a = D.closeTab(two(), 'a');
		eq(a.root, s('s1', 'row', [50, 50], [g('g1', ['b'], 'b'), g('g2', ['c'], 'c')]));
		eq(a.active, 'b');
		// the last tab of its group closes: the group and the split go, focus moves to another group
		const c = D.closeTab({ ...two(), active: 'c' }, 'c');
		eq(c.root, g('g1', ['a', 'b'], 'a'));
		eq(c.active, 'a');
		// a tab that is not focused: focus stays
		eq(D.closeTab(two(), 'c').active, 'a');
		// the previous tab takes over when the last in the strip closes
		eq(D.findGroup(D.closeTab(L(g('g1', ['a', 'b'], 'b'), { active: 'b' }), 'b'), 'a')?.active, 'a');
		// the very last tab: an empty root group stays
		eq(D.closeTab(D.createLayout(['a']), 'a'), D.createLayout());
		// unknown: unchanged, the same object
		const l = two();
		ok(D.closeTab(l, 'zz') === l, 'an unknown tab returns the input');
	}],
	['closeTab with keep: a tab it rejects never takes over, in the group or as the focus', (D) => {
		const keep = (id: string) => id !== 'ghost';
		// the neighbour after is hidden: the one before takes over
		const h = L(s('s1', 'row', [50, 50], [g('g1', ['b', 'a', 'ghost'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
		const a = D.closeTab(h, 'a', { keep });
		eq(D.findGroup(a, 'b')?.active, 'b');
		eq(a.active, 'b');
		// without keep the hidden one would have been picked
		eq(D.closeTab(h, 'a').active, 'ghost');
		// only hidden tabs left in the group: focus moves to a group with a kept tab
		const only = L(s('s1', 'row', [50, 50], [g('g1', ['a', 'ghost'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
		const o = D.closeTab(only, 'a', { keep });
		eq(o.active, 'c');
		eq(D.findGroup(o, 'ghost')?.active, 'ghost', 'the group still shows something');
		// nothing kept anywhere: any tab
		eq(D.closeTab(only, 'a', { keep: () => false }).active, 'ghost');
		// a group whose current tab is hidden re-picks when a tab leaves it
		const cur = L(g('g1', ['ghost', 'a', 'b'], 'ghost'), { active: 'b' });
		eq(D.findGroup(D.closeTab(cur, 'b', { keep }), 'a')?.active, 'a');
	}],
	['closeTabs: several in one change; unknown ids are skipped; focus ends on a kept tab', (D) => {
		const l = L(g('g1', ['a', 'b', 'c', 'd'], 'b'), { active: 'b' });
		const c = D.closeTabs(l, ['a', 'c', 'zz', 'd']);
		eq(c, L(g('g1', ['b'], 'b'), { active: 'b' }));
		ok(D.closeTabs(l, ['zz']) === l, 'none known: the input');
		ok(D.closeTabs(l, []) === l, 'nothing to close');
		const h = L(s('s1', 'row', [50, 50], [g('g1', ['ghost', 'a', 'b'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
		const x = D.closeTabs(h, ['a', 'b'], { keep: (id) => id !== 'ghost' });
		eq(x.active, 'c');
		eq(D.closeTabs(L(g('g1', ['a', 'b'], 'a'), { active: 'a' }), ['a', 'b']), D.createLayout());
	}],
	['moveTab: reorder in its group, stack into another, index clamped', (D) => {
		eq(D.findGroup(D.moveTab(two(), 'a', { group: 'g1', index: 1 }), 'a')?.tabs, ['b', 'a']);
		eq(D.findGroup(D.moveTab(two(), 'b', { group: 'g1', index: 0 }), 'a')?.tabs, ['b', 'a']);
		const m = D.moveTab(two(), 'a', { group: 'g2', index: 0 });
		eq(m.root, s('s1', 'row', [50, 50], [g('g1', ['b'], 'b'), g('g2', ['a', 'c'], 'a')]));
		eq(m.active, 'a');
		eq(D.findGroup(D.moveTab(two(), 'a', { group: 'g2', index: 99 }), 'a')?.tabs, ['c', 'a']);
		eq(D.findGroup(D.moveTab(two(), 'a', { group: 'g2', index: -3 }), 'a')?.tabs, ['a', 'c']);
		eq(D.findGroup(D.moveTab(two(), 'a', { group: 'g2' }), 'a')?.tabs, ['c', 'a']);
		// the last tab of a group leaves: the group collapses
		eq(D.moveTab(two(), 'c', { group: 'g1' }).root, g('g1', ['a', 'b', 'c'], 'c'));
		// into another group ends a maximize; within the maximized group keeps it
		eq(D.moveTab({ ...two(), maximized: 'g1' }, 'a', { group: 'g2' }).maximized, undefined);
		eq(D.moveTab({ ...two(), maximized: 'g1' }, 'a', { group: 'g1', index: 1 }).maximized, 'g1');
		// with a side it is a split
		eq(D.moveTab(two(), 'a', { group: 'g2', side: 'right' }), D.splitWith(two(), 'a', 'g2', 'right'));
		// unknown tab, unknown group, a split as the group: unchanged
		const l = two();
		ok(D.moveTab(l, 'zz', { group: 'g1' }) === l, 'unknown tab');
		ok(D.moveTab(l, 'a', { group: 'zz' }) === l, 'unknown group');
		ok(D.moveTab(l, 'a', { group: 's1' }) === l, 'a split is no group');
	}],
	['moveTab and splitWith with keep: the group left behind shows a kept tab', (D) => {
		const keep = (id: string) => id !== 'ghost';
		const h = L(s('s1', 'row', [50, 50], [g('g1', ['b', 'a', 'ghost'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
		eq(D.findGroup(D.moveTab(h, 'a', { group: 'g2' }, { keep }), 'b')?.active, 'b');
		eq(D.findGroup(D.moveTab(h, 'a', { group: 'g2' }), 'b')?.active, 'ghost');
		eq(D.findGroup(D.splitWith(h, 'a', 'g2', 'right', { keep }), 'b')?.active, 'b');
		eq(D.findGroup(D.moveTab(h, 'a', { group: 'g2', side: 'top' }, { keep }), 'b')?.active, 'b');
	}],
	['splitWith: beside the group in a split that runs the same way, sharing its size', (D) => {
		const r = D.splitWith(two(), 'b', 'g1', 'right');
		eq(r.root, s('s1', 'row', [25, 25, 50], [g('g1', ['a'], 'a'), g('g3', ['b'], 'b'), g('g2', ['c'], 'c')]));
		eq(r.active, 'b');
		const l = D.splitWith(two(), 'b', 'g2', 'left');
		eq(l.root, s('s1', 'row', [50, 25, 25], [g('g1', ['a'], 'a'), g('g3', ['b'], 'b'), g('g2', ['c'], 'c')]));
	}],
	['splitWith: across the split, a new split takes the group\'s place', (D) => {
		const t = D.splitWith(two(), 'b', 'g1', 'top');
		eq(t.root, s('s1', 'row', [50, 50], [s('s2', 'column', [50, 50], [g('g3', ['b'], 'b'), g('g1', ['a'], 'a')]), g('g2', ['c'], 'c')]));
		// a root group
		const one = D.splitWith(D.createLayout(['a', 'b']), 'b', 'g1', 'bottom');
		eq(one.root, s('s1', 'column', [50, 50], [g('g1', ['a'], 'a'), g('g2', ['b'], 'b')]));
		const left = D.splitWith(D.createLayout(['a', 'b']), 'b', 'g1', 'left');
		eq(left.root, s('s1', 'row', [50, 50], [g('g2', ['b'], 'b'), g('g1', ['a'], 'a')]));
	}],
	['splitWith: a tab from another group, the source collapsing, ends a maximize; refusals return the input', (D) => {
		const x = D.splitWith({ ...two(), maximized: 'g1' }, 'c', 'g1', 'bottom');
		eq(x.root, s('s2', 'column', [50, 50], [g('g1', ['a', 'b'], 'a'), g('g3', ['c'], 'c')]));
		eq(x.maximized, undefined);
		const l = two();
		ok(D.splitWith(l, 'c', 'g2', 'left') === l, 'a group cannot be split with its only tab');
		ok(D.splitWith(l, 'zz', 'g1', 'left') === l, 'unknown tab');
		ok(D.splitWith(l, 'a', 'zz', 'left') === l, 'unknown group');
		ok(D.splitWith(l, 'a', 's1', 'left') === l, 'a split');
		ok(D.splitWith(l, 'a', 'g2', 'middle' as never) === l, 'unknown side');
	}],
	['focusTab: the group shows it and it is focused; a hidden tab ends the maximize', (D) => {
		const f = D.focusTab(two(), 'b');
		eq(D.findGroup(f, 'b')?.active, 'b');
		eq(f.active, 'b');
		eq(D.focusTab({ ...two(), maximized: 'g1' }, 'c').maximized, undefined);
		eq(D.focusTab({ ...two(), maximized: 'g1' }, 'b').maximized, 'g1');
		// keepMaximized: a tab of another group is focused and the maximize stays (a collapsed workspace)
		const k = D.focusTab({ ...two(), maximized: 'g1' }, 'c', { keepMaximized: true });
		eq([k.active, k.maximized], ['c', 'g1']);
		const l = two();
		ok(D.focusTab(l, 'zz') === l, 'unknown tab');
	}],
	['maximize and restore', (D) => {
		eq(D.maximize(two(), 'g2').maximized, 'g2');
		eq(D.maximize(two(), 'c').maximized, 'g2');
		eq(D.maximize(two()).maximized, 'g1');
		const l = two();
		ok(D.maximize(l, 'zz') === l, 'unknown target');
		ok(D.maximize(l, 's1') === l, 'a split');
		ok(D.maximize(l, { group: 's1' }) === l, 'a split as a group');
		ok(D.maximize(l, { tab: 'zz' }) === l, 'an unknown tab');
		const nf = { ...l, active: undefined };
		ok(D.maximize(nf) === nf, 'no focus and no target');
		eq(D.maximize(L(g('g1', []))), L(g('g1', [])));
		// a single group: nothing to hide, the same object
		const one = D.createLayout(['a', 'b']);
		ok(D.maximize(one, 'g1') === one, 'a single group');
		ok(D.maximize(one, { tab: 'b' }) === one, 'a single group, by tab');
		// { tab } focuses the tab too; { group } does not
		const t = D.maximize(two(), { tab: 'c' });
		eq([t.maximized, t.active, D.findGroup(t, 'c')?.active], ['g2', 'c', 'c']);
		const gr = D.maximize(two(), { group: 'g2' });
		eq([gr.maximized, gr.active], ['g2', 'a']);
		// a bare string is a tab first: a tab named like a group wins
		const clash = L(s('s1', 'row', [50, 50], [g('g1', ['a', 'g2'], 'a'), g('g2', ['c'], 'c')]), { active: 'a' });
		eq(D.maximize(clash, 'g2').maximized, 'g1');
		eq(D.maximize(clash, { group: 'g2' }).maximized, 'g2');
		const r = D.restore(D.maximize(two(), 'g2'));
		eq(r, two());
		ok(!('maximized' in r), 'no maximized key is left');
	}],
	['resize: all children, or only some with the others keeping their share', (D) => {
		eq((D.resize(two(), 's1', [1, 3]).root as Dock.DockSplit).sizes, [25, 75]);
		const three = L(s('s1', 'row', [40, 30, 30], [g('g1', ['a']), g('g2', ['b']), g('g3', ['c'])]));
		eq((D.resize(three, 's1', [50, 50], ['g1', 'g3']).root as Dock.DockSplit).sizes, [35, 30, 35]);
		const l = two();
		ok(D.resize(l, 'g1', [1, 1]) === l, 'a group');
		ok(D.resize(l, 's1', [1]) === l, 'wrong length');
		ok(D.resize(l, 's1', [1, -1]) === l, 'negative');
		ok(D.resize(l, 's1', [1, 1], ['g1', 'zz']) === l, 'unknown child');
		// all zero, or an overflowing sum: unchanged
		ok(D.resize(l, 's1', [0, 0]) === l, 'all zero');
		ok(D.resize(l, 's1', [1e308, 1e308]) === l, 'the sum overflows');
		ok(D.resize(l, 's1', [Infinity, 1]) === l, 'not finite');
	}],
	['resize: a child id inside a child (the view skipped a split that lost all but one child) stands for that child', (D) => {
		// A(row)[g1, B(column)[g2: ghost only, g3]]: the view has A[g1, g3]
		const l = L(s('A', 'row', [50, 50], [g('g1', ['a']), s('B', 'column', [50, 50], [g('g2', ['ghost']), g('g3', ['c'])])]));
		const v = D.prune(l, (id) => id !== 'ghost');
		eq((v.root as Dock.DockSplit).children.map((c) => c.id), ['g1', 'g3']);
		const r = D.resize(l, 'A', [30, 70], ['g1', 'g3']);
		eq((r.root as Dock.DockSplit).sizes, [30, 70]);
		eq(((r.root as Dock.DockSplit).children[1] as Dock.DockSplit).sizes, [50, 50], 'the inner split keeps its sizes');
	}],
	['prune: unknown tabs leave, their groups collapse, nesting is kept so ids match', (D) => {
		const l = L(s('s1', 'row', [60, 20, 40], [g('g1', ['a', 'ghost'], 'ghost'), g('g9', ['phantom']), s('s2', 'row', [50, 50], [g('g2', ['c']), g('g3', ['d'])])]), { active: 'ghost', maximized: 'g9' });
		const v = D.prune(l, (id) => !['ghost', 'phantom'].includes(id));
		eq(v.root, s('s1', 'row', [60, 40], [g('g1', ['a'], 'a'), s('s2', 'row', [50, 50], [g('g2', ['c'], 'c'), g('g3', ['d'], 'd')])]));
		eq(v.active, 'a');
		eq(v.maximized, undefined);
		eq(D.tabsOf(l), ['a', 'ghost', 'phantom', 'c', 'd'], 'the input keeps them');
	}],
	['normalize: empty groups and splits collapse, single children give way, same-way splits merge', (D) => {
		const l = L(s('s1', 'row', [20, 30, 50], [g('g1', []), s('s2', 'column', [1], [g('g2', ['a'])]), s('s3', 'row', [1, 3], [g('g3', ['b']), s('s4', 'column', [1, 1], [g('g4', []), g('g5', [])])])]));
		const n = D.normalize(l);
		// g1 empty (gone), s2 gives way to g2, s3 merges into s1 (it runs the same way) and s4 is empty
		eq(n.root, s('s1', 'row', [37.5, 62.5], [g('g2', ['a'], 'a'), g('g3', ['b'], 'b')]));
		eq(n.active, 'a');
		const merged = D.normalize(L(s('s1', 'row', [50, 50], [g('g1', ['a']), s('s2', 'row', [1, 1], [g('g2', ['b']), g('g3', ['c'])])])));
		eq(merged.root, s('s1', 'row', [50, 25, 25], [g('g1', ['a'], 'a'), g('g2', ['b'], 'b'), g('g3', ['c'], 'c')]));
		const kept = D.normalize(L(s('s1', 'row', [50, 50], [g('g1', ['a']), s('s2', 'row', [1, 1], [g('g2', ['b']), g('g3', ['c'])])])), { flatten: false });
		eq((kept.root as Dock.DockSplit).children[1].id, 's2');
	}],
	['normalize: bad sizes become the average and all add up to 100', (D) => {
		const n = D.normalize(L(s('s1', 'row', [2, NaN, -1, 0, 6], [g('g1', ['a']), g('g2', ['b']), g('g3', ['c']), g('g4', ['d']), g('g5', ['e'])])));
		eq((n.root as Dock.DockSplit).sizes, [10, 20, 20, 20, 30]);
		const none = D.normalize(L(s('s1', 'column', [0, 0], [g('g1', ['a']), g('g2', ['b'])])));
		eq((none.root as Dock.DockSplit).sizes, [50, 50]);
		const short = D.normalize(L(s('s1', 'column', [3], [g('g1', ['a']), g('g2', ['b'])])));
		eq((short.root as Dock.DockSplit).sizes, [50, 50]);
		// huge weights do not overflow to Infinity (and then NaN or 0)
		const huge = D.normalize(L(s('s1', 'row', [1e308, 1e308], [g('g1', ['a']), g('g2', ['b'])])));
		eq((huge.root as Dock.DockSplit).sizes, [50, 50]);
		const mixed = D.normalize(L(s('s1', 'row', [1e308, 3e308 / 2, Infinity], [g('g1', ['a']), g('g2', ['b']), g('g3', ['c'])])));
		eq(D.validate(mixed), []);
		// missing sizes, and values that are not numbers
		const none2 = D.normalize(L({ type: 'split', id: 's1', dir: 'row', children: [g('g1', ['a']), g('g2', ['b'])] } as never));
		eq((none2.root as Dock.DockSplit).sizes, [50, 50]);
		const strs = D.normalize(L(s('s1', 'row', ['1' as never, 3], [g('g1', ['a']), g('g2', ['b'])])));
		eq((strs.root as Dock.DockSplit).sizes, [50, 50]);
	}],
	['normalize: duplicate tabs keep their first place; duplicate or missing node ids are renamed', (D) => {
		const n = D.normalize(L(s('x', 'row', [1, 1, 1], [g('x', ['a', 'b', 'a'], 'zz'), g('', ['b', 'c']), g('g1', ['a'])])));
		// children claim their ids first: the group keeps "x" and the split is renamed; the nameless group takes the id the dropped duplicate left
		eq(n.root, s('s1', 'row', [50, 50], [g('x', ['a', 'b'], 'a'), g('g1', ['c'], 'c')]));
		// active and maximized that point nowhere
		const f = D.normalize(L(s('s1', 'row', [1, 1], [g('g1', ['a'], 'a'), g('g2', ['b'], 'b')]), { active: 'zz', maximized: 'zz' }));
		eq(f.active, 'a');
		eq(f.maximized, undefined);
		// the focused tab becomes its group's current tab; maximized on a real group stays
		const m = D.normalize(L(s('s1', 'row', [1, 1], [g('g1', ['a', 'b'], 'a'), g('g2', ['c'])]), { active: 'b', maximized: 'g2' }));
		eq(D.findGroup(m, 'b')?.active, 'b');
		eq(m.maximized, 'g2');
		// maximized with a single group is pointless
		eq(D.normalize(L(g('g1', ['a']), { maximized: 'g1' })).maximized, undefined);
		// an empty layout keeps its root group id; non-string tabs are dropped
		eq(D.normalize(L(g('main', [1 as never, 'a']))).root, g('main', ['a'], 'a'));
		eq(D.normalize(L(s('s1', 'row', [1], [g('g7', [])]))).root, g('g1', []));
		eq(D.normalize(L(g('', []))).root, g('g1', []));
		// a merged split that had a duplicate id must not free the id the first holder still has
		const dup = D.normalize(L(s('x', 'row', [1, 1, 1], [g('x', ['a']), s('x', 'row', [1, 1], [g('y', ['b']), g('z', ['c'])]), g('x', ['d'])])));
		eq(D.validate(dup), []);
		eq(D.groups(dup).map((x) => x.id).filter((id) => id === 'x').length, 1);
	}],
	['normalize: whatever it is given (hundreds of random broken layouts), the result validates and keeps every tab once', (D) => {
		const r = rng(456);
		for (let i = 0; i < 600; i++) {
			const l = randomLayout(r);
			const n = D.normalize(l);
			const problems = D.validate(n);
			if (problems.length) throw new Error(`layout ${i} ${json(l)}: ${problems.join('; ')}`);
			const tabs = new Set(D.tabsOf({ ...l, root: D.normalize(l).root }));
			eq(D.tabsOf(n).length, tabs.size, `layout ${i}: each tab once`);
			eq(D.validate(D.normalize(l, { flatten: false })).filter((p) => !p.includes('single child')), [], `layout ${i} unflattened`);
		}
	}],
	['every operation leaves its input untouched (a frozen layout)', (D) => {
		const l = frozen(two());
		const before = json(l);
		D.openTab(l, 'x'); D.closeTab(l, 'a'); D.moveTab(l, 'a', { group: 'g2' }); D.splitWith(l, 'a', 'g2', 'top'); D.focusTab(l, 'b');
		D.maximize(l, 'g1'); D.restore(l); D.resize(l, 's1', [1, 2]); D.prune(l, () => false); D.normalize(l); D.validate(l); D.migrate(l);
		eq(json(l), before, 'input');
	}],
	['validate: a valid layout has no problems', (D) => {
		eq(D.validate(two()), []);
		eq(D.validate(D.createLayout()), []);
		eq(D.validate({ ...two(), maximized: 'g2' }), []);
	}],
	['validate: the shape, with paths', (D) => {
		eq(D.validate(null), ['layout: expected an object']);
		eq(D.validate([]), ['layout: expected an object']);
		eq(D.validate({ version: 2, root: g('g1', []), active: 3, maximized: false }), ['version: expected 1, got 2', 'active: expected a string', 'maximized: expected a string']);
		eq(D.validate({ version: 1, root: 'x' }), ['root: expected a group or a split']);
		eq(D.validate({ version: 1, root: { type: 'group', id: '', tabs: [1], active: 2 } }), ['root.id: expected a non-empty string', 'root.tabs: expected an array of strings', 'root.active: expected a string']);
		eq(D.validate({ version: 1, root: { type: 'split', id: 's1', dir: 'diagonal', sizes: [1], children: [] } }), ['root.dir: expected "row" or "column"', 'root.children: expected a non-empty array']);
		eq(D.validate({ version: 1, root: { type: 'split', id: 's1', dir: 'row', sizes: 'x', children: [{ type: 'box', id: 'b' }] } }), ['root.sizes: expected an array', 'root.children[0].type: expected "group" or "split"']);
		// missing or short sizes are no shape error (migrate fills them in) but validate still reports them
		eq(D.validate({ version: 1, root: { type: 'split', id: 's1', dir: 'row', children: [g('g1', ['a']), g('g2', ['b'])] } }), ['split "s1": expected 2 sizes']);
		eq(D.validate({ version: 1, root: s('s1', 'row', [1], [g('g1', ['a']), g('g2', ['b'])]) }), ['split "s1": expected 2 sizes']);
		eq(D.validate({ version: 1, root: s('s1', 'row', ['1' as never, 1], [g('g1', ['a']), g('g2', ['b'])]) }), ['split "s1": sizes must be positive numbers']);
	}],
	['validate: too deep, or the same node twice (a cycle), is reported without recursing for ever', (D) => {
		eq(D.validate(deep(D.MAX_DEPTH - 1)), []);
		// the innermost split's two children are one level too deep
		const d = D.validate(deep(D.MAX_DEPTH));
		eq(d.length, 2);
		ok(d.every((m) => m.endsWith(`: nested more than ${D.MAX_DEPTH} deep`)), d[0]);
		eq(D.validate(deep(3000)).length, 2);
		const cyc: Record<string, unknown> = { type: 'split', id: 's1', dir: 'row', sizes: [1, 1], children: [] };
		(cyc.children as unknown[]).push(g('g1', ['a']), cyc);
		eq(D.validate({ version: 1, root: cyc }), ['root.children[1]: the same node appears twice']);
		const shared = g('g1', ['a']);
		eq(D.validate({ version: 1, root: s('s1', 'row', [1, 1], [shared, shared]) }), ['root.children[1]: the same node appears twice']);
	}],
	['validate: the meaning', (D) => {
		const bad = L(s('s1', 'row', [50, 0], [g('s1', ['a', 'a'], 'zz'), s('s2', 'column', [1], [g('g2', [])])]), { active: 'nope', maximized: 's2' });
		eq(D.validate(bad), [
			'split "s1": sizes must be positive numbers',
			'duplicate node id "s1"',
			'tab "a" is open twice',
			'group "s1": active "zz" is not one of its tabs',
			'split "s2" has a single child',
			'group "g2" is empty',
			'active "nope" is not an open tab',
			'maximized "s2" is not a group'
		]);
		// whatever normalize returns is valid
		eq(D.validate(D.normalize(bad)), []);
	}],
	['migrate: version 1 is normalised, the hook converts anything else, the rest is an empty layout', (D) => {
		eq(D.migrate(two()), D.normalize(two()));
		eq(D.migrate({ version: 1, root: g('g1', ['a', 'a']) }), D.createLayout(['a']));
		const hook = (v: unknown) => ({ version: 1, root: { type: 'group', id: 'g1', tabs: (v as { open: string[] }).open } });
		eq(D.migrate({ open: ['x', 'y'] }, hook), D.createLayout(['x', 'y']));
		// the hook is not asked about a version 1 layout
		eq(D.migrate(two(), () => { throw new Error('called'); }), D.normalize(two()));
		eq(D.migrate('garbage'), D.createLayout());
		eq(D.migrate({ version: 0 }, (v) => v), D.createLayout());
		eq(D.migrate(undefined), D.createLayout());
	}],
	['migrate: deep, cyclic or throwing input gives an empty layout; missing or short sizes are filled in', (D) => {
		eq(D.migrate(deep(3000)), D.createLayout());
		const cyc: Record<string, unknown> = { type: 'split', id: 's1', dir: 'row', sizes: [1, 1], children: [] };
		(cyc.children as unknown[]).push(g('g1', ['a']), cyc);
		eq(D.migrate({ version: 1, root: cyc }), D.createLayout());
		eq(D.migrate({ old: true }, () => { throw new Error('bad'); }), D.createLayout());
		eq(D.migrate({ old: true }, () => ({ version: 1, root: cyc })), D.createLayout());
		eq(D.migrate({ old: true }, () => deep(500)), D.createLayout());
		// within the limit it is read
		eq(D.validate(D.migrate(deep(D.MAX_DEPTH - 1))), []);
		const m = D.migrate({ version: 1, root: { type: 'split', id: 's1', dir: 'row', children: [g('g1', ['a']), g('g2', ['b'])] } });
		eq((m.root as Dock.DockSplit).sizes, [50, 50]);
		const sh = D.migrate({ version: 1, root: s('s1', 'row', [30], [g('g1', ['a']), g('g2', ['b']), g('g3', ['c'])]) });
		eq((sh.root as Dock.DockSplit).sizes.map(Math.round), [33, 33, 33]);
	}],
	['a layout survives JSON: save, reload and keep working', (D) => {
		let l = D.createLayout(['a', 'b', 'c']);
		l = D.splitWith(l, 'c', 'g1', 'right');
		l = D.splitWith(l, 'b', 'g2', 'bottom');
		l = D.moveTab(l, 'a', { group: 'g3', index: 0 });
		const back = D.migrate(JSON.parse(JSON.stringify(l)));
		eq(back, l);
		eq(D.validate(back), []);
		eq(D.tabsOf(back).sort(), ['a', 'b', 'c']);
	}]
];

/** Runs every case; returns the failures as `name: message` (empty when all pass). */
export function run(): string[] {
	const out: string[] = [];
	for (const [name, f] of CASES) {
		try { f(Dock); } catch (e) { out.push(`${name}: ${e instanceof Error ? e.message : String(e)}`); }
	}
	return out;
}
