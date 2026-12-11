// The only module that names `temml`. It is reached from `Math.svelte`, which only the `@ruckc/truss-markdown/math` entry exports, so an app
// that never imports that entry never resolves, bundles or needs Temml (an optional peer dependency).
import temml from 'temml';
import { parseMathML, type MathTree } from './mathml.js';

/** The MathML tree of a TeX string, or why it could not be converted. */
export type TexResult = { tree: MathTree; error?: undefined } | { tree?: undefined; error: string };

/** Temml's options. Lengths stop at 30em (360pt), as `parseMathML` bounds them too, and macro expansion stops well before it could stall. */
const OPTIONS = { throwOnError: true, trust: false, maxSize: [30, 360], maxExpand: 500 } as const;

/**
 * Converts TeX to a MathML tree with Temml. Never throws: a parse error (or anything else going wrong) comes back as `error`, the first
 * line of Temml's message without the combining underline (U+0332) it puts under the offending source.
 * `trust` stays off, so `\href`, `\url`, `\includegraphics`, `\class`, `\id`, `\style` and `\data` are refused.
 */
export function texToMathML(tex: string, display = false): TexResult {
	try {
		return { tree: parseMathML(temml.renderToString(tex, { ...OPTIONS, maxSize: [...OPTIONS.maxSize], displayMode: display })) };
	} catch (e) {
		return { error: String((e as Error).message).split('\n')[0].replace(/\u0332/g, '').trim().replace(/:$/, '') };
	}
}
