// The math entry (`@ruckc/truss-markdown/math`): `Math`, which converts TeX to MathML with Temml. Temml is an optional peer dependency that
// only this entry reaches, so the main entry (`Markdown`) stays free of it: pass `Math` to `<Markdown math={…}>` to render `$…$` and `$$…$$`.
// Import it under another name (`import { Math as TeX }`) so it does not hide the global `Math` in your script.
import type { ComponentProps } from 'svelte';
import type MathComponent from './Math.svelte';

export { default as Math } from './Math.svelte';
/** The props of `Math`. */
export type MathProps = ComponentProps<typeof MathComponent>;
export type { MathLabels } from './context.js';
export { texToMathML, type TexResult } from './tex.js';
export type { MathTree } from './mathml.js';
