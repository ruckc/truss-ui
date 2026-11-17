export type DiffToken = { type: 'eq' | 'ins' | 'del'; text: string };

/** Words and the whitespace between them, each its own token, so the pieces rejoin to the exact input. */
const split = (s: string) => s.split(/(\s+)/).filter((t) => t !== '');

/**
 * A word-level diff of two strings (the longest common subsequence of their words and spaces).
 * Returns tokens in reading order: `eq` is in both, `del` only in `old`, `ins` only in `next`.
 * Neighbouring tokens of one type are merged, and a replaced run lists its `del` before its `ins`.
 * Joining the `eq` and `del` tokens gives `old`; joining the `eq` and `ins` tokens gives `next`.
 */
export function diffWords(old: string, next: string): DiffToken[] {
	const a = split(old ?? ''), b = split(next ?? '');
	// lcs[i][j]: length of the common subsequence of a[i..] and b[j..]
	const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
	for (let i = a.length - 1; i >= 0; i--)
		for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);

	const out: DiffToken[] = [];
	let dels = '', inss = '';
	const flush = () => {
		if (dels) out.push({ type: 'del', text: dels });
		if (inss) out.push({ type: 'ins', text: inss });
		dels = inss = '';
	};
	const eq = (text: string) => {
		flush();
		const last = out[out.length - 1];
		if (last?.type === 'eq') last.text += text;
		else out.push({ type: 'eq', text });
	};
	let i = 0, j = 0;
	while (i < a.length || j < b.length) {
		if (i < a.length && j < b.length && a[i] === b[j]) eq(a[i++]), j++;
		else if (j < b.length && (i === a.length || lcs[i][j + 1] >= lcs[i + 1][j])) inss += b[j++];
		else dels += a[i++];
	}
	flush();
	return out;
}
