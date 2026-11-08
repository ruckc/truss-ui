import type { DiffLine, DiffOptions } from './diff.js';

/** A block of lines removed in one place and added, unchanged, in another. `start`..`end` are indexes into the line list (end exclusive). */
export interface Move {
	id: number;
	/** How many lines moved. */
	count: number;
	from: { start: number; end: number };
	to: { start: number; end: number };
	/** The old line number the block started at, and the new one it moved to. */
	oldNo: number;
	newNo: number;
}

export interface MoveOptions extends Pick<DiffOptions, 'ignoreWhitespace' | 'ignoreCase'> {
	/** Smallest block that counts as moved. Default 3. */
	minLines?: number;
}

/** Candidate destinations tried for each removed line: bounds the work when one line (say `}`) occurs thousands of times. */
const CANDIDATES = 32;

/**
 * Finds blocks of at least `minLines` lines that were removed in one place and added, unchanged, somewhere else. Lines match exactly,
 * or after trimming white space with `ignoreWhitespace` (and ignoring case with `ignoreCase`). Blocks made only of blank lines never
 * count, and a removal never matches an addition inside the same run of changes (that is an edit, not a move). Each line is used once.
 */
export function detectMoves(lines: DiffLine[], opts: MoveOptions = {}): Move[] {
	const min = Math.max(1, opts.minLines ?? 3);
	const key = (i: number) => {
		let t = lines[i].text;
		if (opts.ignoreCase) t = t.toLowerCase();
		return opts.ignoreWhitespace ? t.trim() : t;
	};
	const region = new Int32Array(lines.length); // which run of consecutive changes a line belongs to
	let r = -1;
	const adds = new Map<string, number[]>();
	for (let i = 0; i < lines.length; i++) {
		const t = lines[i].type;
		if (t !== 'add' && t !== 'del') continue;
		if (i === 0 || (lines[i - 1].type !== 'add' && lines[i - 1].type !== 'del')) r++;
		region[i] = r;
		if (t === 'add') {
			const k = key(i);
			const list = adds.get(k);
			if (list) list.push(i); else adds.set(k, [i]);
		}
	}
	const used = new Uint8Array(lines.length);
	const moves: Move[] = [];
	for (let d = 0; d < lines.length; d++) {
		if (lines[d].type !== 'del' || used[d]) continue;
		let best = 0, at = -1;
		for (const a of (adds.get(key(d)) ?? []).slice(0, CANDIDATES)) {
			if (used[a] || region[a] === region[d]) continue;
			let n = 0;
			while (d + n < lines.length && a + n < lines.length && lines[d + n].type === 'del' && lines[a + n].type === 'add' && !used[d + n] && !used[a + n] && key(d + n) === key(a + n)) n++;
			if (n > best) { best = n; at = a; }
		}
		let blank = true;
		for (let n = 0; n < best && blank; n++) blank = key(d + n) === '';
		if (best < min || blank) continue;
		for (let n = 0; n < best; n++) used[d + n] = used[at + n] = 1;
		moves.push({ id: moves.length, count: best, from: { start: d, end: d + best }, to: { start: at, end: at + best }, oldNo: lines[d].oldNo!, newNo: lines[at].newNo! });
		d += best - 1;
	}
	return moves;
}
