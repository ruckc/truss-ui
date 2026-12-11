// The only module that names `temml`. It is reached from `Math.svelte`, which only the `@ruckc/truss-markdown/math` entry exports, so an app
// that never imports that entry never resolves, bundles or needs Temml (an optional peer dependency).
import temml from 'temml';
import { parseMathML, type MathTree } from './mathml.js';

/** The MathML tree of a TeX string, or why it could not be converted. */
export type TexResult = { tree: MathTree; error?: undefined } | { tree?: undefined; error: string };

/**
 * Converts TeX to a MathML tree with Temml. Never throws: a parse error (or anything else going wrong) comes back as `error`.
 * `trust` stays off, so `\href`, `\url`, `\includegraphics`, `\class`, `\id`, `\style` and `\data` are refused.
 */
export function texToMathML(tex: string, display = false): TexResult {
	try {
		return { tree: parseMathML(temml.renderToString(tex, { displayMode: display, throwOnError: true, trust: false })) };
	} catch (e) {
		return { error: String((e as Error).message).trim() };
	}
}
