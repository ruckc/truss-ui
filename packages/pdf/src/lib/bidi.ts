// Bidi isolation for untrusted strings shown next to the document (annotation labels, quotes, file names). A string holding a
// right-to-left override (e.g. "invoice‮fdp.exe") must not reorder the text around it or disguise itself. In markup, wrap it in
// <bdi>; in plain strings (accessible names, tooltips, titles) use isolate(). Adapted from EvalBot.

const FSI = '⁨'; // FIRST STRONG ISOLATE
const PDI = '⁩'; // POP DIRECTIONAL ISOLATE

/** Wraps a string in FSI…PDI so its direction controls stay inside it. */
export function isolate(text: string | null | undefined): string {
	return `${FSI}${text ?? ''}${PDI}`;
}
