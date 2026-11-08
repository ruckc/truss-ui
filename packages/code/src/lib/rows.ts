import { splitRows, type DiffLine, type Item } from './diff.js';
import type { DiffAnnotation } from './types.js';

export type Fold = Extract<Item, { type: 'fold' }>;
export type Layout = 'unified' | 'split' | 'inline-word';

/** One table row of the diff. `key` is stable across re-renders and identifies the row for height measurements. */
export type Row =
	| { k: 'hunk'; key: string; n: number }
	| { k: 'fold'; key: string; f: Fold }
	| { k: 'u'; key: string; i: number }
	| { k: 's'; key: string; l: number | null; r: number | null }
	/** An inline-word row: removed line `i` and the added line `j` that replaces it, merged into one. */
	| { k: 'w'; key: string; i: number; j: number }
	| { k: 'note'; key: string; a: DiffAnnotation };

export interface RowInput {
	lines: DiffLine[];
	items: Item[];
	layout: Layout;
	/** Line index each hunk starts at: a hunk header row goes before the row that shows it. */
	anchors: number[];
	/** From `pairLines`: the line each changed line is compared with, or -1. */
	pairs: Int32Array;
	/** Whether the removed line `i` and its partner read well as one inline-word row. */
	mergeable: (i: number) => boolean;
	/** Annotations that belong under the row showing these lines. */
	notes: (...idx: (number | null)[]) => DiffAnnotation[];
}

/** Every row of the diff in display order (hunk headers, folds, lines, annotations), and for each line index the row that shows it (-1 while folded away). */
export function buildRows(inp: RowInput): { rows: Row[]; pos: Int32Array } {
	const { lines, layout } = inp;
	const rows: Row[] = [];
	const pos = new Int32Array(lines.length).fill(-1);
	const anchor = new Map(inp.anchors.map((a, n) => [a, n]));
	const emit = (row: Row, ...idx: (number | null)[]) => {
		for (const i of idx) {
			const n = i === null ? undefined : anchor.get(i);
			if (n !== undefined) { rows.push({ k: 'hunk', key: `h${n}`, n }); anchor.delete(i!); }
		}
		for (const i of idx) if (i !== null) pos[i] = rows.length;
		rows.push(row);
		inp.notes(...idx).forEach((a, m) => rows.push({ k: 'note', key: `n${row.key}:${m}`, a }));
	};
	let run: number[] = [];
	const flush = () => {
		if (layout === 'split') {
			for (const r of splitRows(lines, run)) emit({ k: 's', key: `s${r.left}_${r.right}`, l: r.left, r: r.right }, r.left, r.right);
		} else {
			for (let p = 0; p < run.length; ) {
				const i = run[p];
				if (lines[i].type === 'ctx') { emit({ k: 'u', key: `u${i}`, i }, i); p++; continue; }
				const dels: number[] = [], adds: number[] = [];
				while (p < run.length && lines[run[p]].type === 'del') dels.push(run[p++]);
				while (p < run.length && lines[run[p]].type === 'add') adds.push(run[p++]);
				const merged = new Set<number>();
				for (const d of dels) {
					const j = inp.pairs[d];
					if (j >= 0 && inp.mergeable(d)) { emit({ k: 'w', key: `w${d}`, i: d, j }, d, j); merged.add(j); } else emit({ k: 'u', key: `u${d}`, i: d }, d);
				}
				for (const a of adds) if (!merged.has(a)) emit({ k: 'u', key: `u${a}`, i: a }, a);
			}
		}
		run = [];
	};
	for (const it of inp.items) {
		if (it.type === 'fold') {
			flush();
			rows.push({ k: 'fold', key: `f${it.key}`, f: it });
		} else if (layout === 'unified') emit({ k: 'u', key: `u${it.index}`, i: it.index }, it.index);
		else run.push(it.index);
	}
	flush();
	return { rows, pos };
}

/** The line a row stands for on a side: the row's own line, or null when that side has none. `old` rows of the split layout are on the left. */
export function rowLine(row: Row, lines: DiffLine[], side?: 'old' | 'new'): { side: 'old' | 'new'; i: number } | null {
	if (row.k === 'u') {
		const l = lines[row.i];
		const s = side ?? (l.newNo !== undefined ? 'new' : 'old');
		return (s === 'new' ? l.newNo : l.oldNo) === undefined ? null : { side: s, i: row.i };
	}
	if (row.k === 's') {
		const want = side ?? (row.r !== null ? 'new' : 'old');
		const i = want === 'new' ? row.r : row.l;
		return i === null ? null : { side: want, i };
	}
	if (row.k === 'w') {
		const s = side ?? 'new';
		return { side: s, i: s === 'new' ? row.j : row.i };
	}
	return null;
}
