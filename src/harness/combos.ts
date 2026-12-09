/**
 * Option-matrix helpers shared by the browser harness and the Node-side test files.
 * A spec lists each optional feature of a component with the values it can take; we then
 * enumerate combinations — the full cartesian product when small, otherwise pairwise
 * (every pair of values across any two options appears in at least one combination).
 */
export type Combo = Record<string, unknown>;
export type Options = Record<string, readonly unknown[]>;
export type Spec = {
	options: Options;
	/** Reject combinations that make no sense (e.g. a feature that needs another one). */
	where?: (c: Combo) => boolean;
	/** `full` = cartesian, `pairwise` = all-pairs, `auto` picks full when ≤ `limit` combinations. */
	mode?: 'full' | 'pairwise' | 'auto';
	limit?: number;
	/**
	 * Where the docs playground starts, for options whose generic pick does not suit this component. The playground otherwise opens
	 * on the first populated value, with switches on except the states that read better off (errors, disabled, loading...) and
	 * `labels`, which is the French test labels (#359). Here `labels: true` keeps a `labels` switch that shows visible text on.
	 */
	initial?: Combo;
};

export function size(options: Options) {
	return Object.values(options).reduce((n, v) => n * v.length, 1);
}

export function cartesian(options: Options, where?: (c: Combo) => boolean): Combo[] {
	const keys = Object.keys(options);
	let out: Combo[] = [{}];
	for (const k of keys) {
		const next: Combo[] = [];
		for (const c of out) for (const v of options[k]) next.push({ ...c, [k]: v });
		out = next;
	}
	return where ? out.filter(where) : out;
}

/** Deterministic PRNG so combination lists are stable between runs and between Node and the browser. */
function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Greedy all-pairs generation. Every reachable (option=value, option=value) pair is covered at least once. */
export function pairwise(options: Options, where?: (c: Combo) => boolean): Combo[] {
	const keys = Object.keys(options);
	if (keys.length < 2) return cartesian(options, where);
	const rand = rng(1234567);
	const pid = (i: number, a: number, j: number, b: number) => `${i}:${a}|${j}:${b}`;
	const uncovered = new Set<string>();
	for (let i = 0; i < keys.length; i++)
		for (let j = i + 1; j < keys.length; j++)
			for (let a = 0; a < options[keys[i]].length; a++)
				for (let b = 0; b < options[keys[j]].length; b++) uncovered.add(pid(i, a, j, b));

	const pick = (idx: number[]): Combo => Object.fromEntries(keys.map((k, i) => [k, options[k][idx[i]]]));
	const pairsOf = (idx: number[]) => {
		const out: string[] = [];
		for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) out.push(pid(i, idx[i], j, idx[j]));
		return out;
	};
	const result: Combo[] = [];
	const seen = new Set<string>();
	let stalls = 0;
	while (uncovered.size && stalls < 6) {
		// seed from a random uncovered pair, fill remaining options greedily with several random tries
		const target = [...uncovered][Math.floor(rand() * uncovered.size)];
		const [l, r] = target.split('|');
		const [i, a] = l.split(':').map(Number);
		const [j, b] = r.split(':').map(Number);
		let best: number[] | null = null, bestGain = -1;
		for (let t = 0; t < 40; t++) {
			const idx = keys.map((k) => Math.floor(rand() * options[k].length));
			idx[i] = a; idx[j] = b;
			if (where && !where(pick(idx))) continue;
			const gain = pairsOf(idx).filter((p) => uncovered.has(p)).length;
			if (gain > bestGain) { bestGain = gain; best = idx; }
		}
		if (!best) { uncovered.delete(target); stalls++; continue; } // pair is unreachable under `where`
		stalls = 0;
		const key = best.join(',');
		if (!seen.has(key)) { seen.add(key); result.push(pick(best)); }
		for (const p of pairsOf(best)) uncovered.delete(p);
	}
	return result;
}

export function combosOf(spec: Spec): Combo[] {
	const mode = spec.mode ?? 'auto';
	const full = mode === 'full' || (mode === 'auto' && size(spec.options) <= (spec.limit ?? 2500));
	return full ? cartesian(spec.options, spec.where) : pairwise(spec.options, spec.where);
}

/** Compact, stable label for test titles. */
export function labelOf(c: Combo): string {
	return Object.entries(c)
		.map(([k, v]) => `${k}=${typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v)}`)
		.join(' ');
}
