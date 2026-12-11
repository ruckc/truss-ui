// The math entry (`@ruckc/truss-markdown/math`): `TeX` (also exported as `Math`), which converts TeX to MathML with Temml. Temml is an
// optional peer dependency that only this entry reaches, so the main entry (`Markdown`) stays free of it: pass `TeX` to
// `<Markdown math={…}>` to render `$…$` and `$$…$$`. Prefer `TeX`: a `Math` import hides the global `Math` in your script.
import type { ComponentProps } from 'svelte';
import type MathComponent from './Math.svelte';

export { default as Math, default as TeX } from './Math.svelte';
/** The props of `TeX` (`Math`). */
export type MathProps = ComponentProps<typeof MathComponent>;
export type { MathLabels } from './context.js';
export { texToMathML, type TexResult } from './tex.js';
export type { MathTree } from './mathml.js';
