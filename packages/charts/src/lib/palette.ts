/**
 * The palettes of charts.css, [light, dark], used where a token is not set (#388). They sit in the `var()` that reads the token, not in a
 * stylesheet: a declared fallback would either lose to the reset a `data-truss-theme` element makes (`--trc-s1: initial`) or win over a
 * value an app sets in a cascade layer of its own. `light-dark()` follows the `color-scheme` tokens.css sets.
 * tests-ssr/code-bundle.test.mjs keeps them equal to charts.css.
 */
export const PALETTE: Record<'s' | 'seq' | 'div', [string, string][]> = {
	s: [['#2a78d6', '#3987e5'], ['#eb6834', '#d95926'], ['#1baf7a', '#199e70'], ['#eda100', '#c98500'], ['#e87ba4', '#d55181'], ['#008300', '#008300'], ['#6250d6', '#9085e9'], ['#e34948', '#e66767']],
	seq: [['#eaf3fe', '#0e294a'], ['#c5ddfc', '#113d70'], ['#97c1f7', '#1b589e'], ['#64a1ee', '#3077cd'], ['#3a81d7', '#589aed'], ['#1d60ad', '#8fbefa'], ['#10427b', '#c5ddfc']],
	div: [['#11458c', '#86bafe'], ['#3c79d1', '#4c8edf'], ['#94b9f1', '#285994'], ['#f0eeeb', '#2a2926'], ['#ebaf86', '#944e21'], ['#d26c28', '#dc7b40'], ['#993e02', '#f9a870']]
};
