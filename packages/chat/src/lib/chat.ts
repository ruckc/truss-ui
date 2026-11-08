/**
 * Turns a raw tool identifier into a readable name: drops an `mcp__server__` prefix and replaces underscores with spaces.
 * `mcp__github__create_issue` becomes `create issue`. Pass it as `ToolCall`'s `formatName`.
 */
export function formatToolName(name: string): string {
	return name.replace(/^mcp__.+?__/, '').replace(/_+/g, ' ').trim();
}

/** JSON text of `v`, or `String(v)` for what JSON cannot express (circular objects, functions, symbols, bigints). */
function stringify(v: unknown, indent?: number): string {
	try {
		return JSON.stringify(v, null, indent) ?? String(v);
	} catch {
		return String(v);
	}
}

/**
 * A single-line preview of a tool's input, for tooltips. Strings have their whitespace collapsed; JSON text and other values are compacted
 * (no indentation); anything longer than `max` characters is cut with an ellipsis, so the result is never longer than `max`.
 * `undefined` and `null` give an empty string.
 */
export function previewInput(input: unknown, max = 80): string {
	if (input === undefined || input === null) return '';
	let s: string;
	if (typeof input === 'string') {
		s = input;
		if (/^\s*[[{]/.test(s))
			try {
				s = JSON.stringify(JSON.parse(s));
			} catch {
				/* not JSON: keep the text */
			}
		s = s.replace(/\s+/g, ' ').trim();
	} else s = stringify(input);
	return s.length > max ? `${s.slice(0, Math.max(0, max - 1)).trimEnd()}…` : s;
}

/** The full text of a tool's input, output or error: strings as they are, everything else pretty-printed with two-space indentation. */
export function formatValue(v: unknown): string {
	if (v === undefined || v === null) return '';
	return typeof v === 'string' ? v : stringify(v, 2);
}
