/** @internal How many decimals a number is written with, also when that is with an exponent (`1e-7` has 7). At most 100, what `toFixed` takes. */
export function decimalsOf(n: number): number {
	const [digits, exponent = '0'] = String(n).split('e');
	return Math.min(100, Math.max(0, (digits.split('.')[1]?.length ?? 0) - Number(exponent)));
}
