// Log text for LogView (#298): lines, ANSI escape sequences and error / warning levels. Pure functions, no DOM.

/** The text style an ANSI SGR sequence sets: one of the 16 basic colours (0-7 normal, 8-15 bright) for the text and the background, and the attributes. */
export type AnsiStyle = { fg?: number; bg?: number; bold?: boolean; dim?: boolean; italic?: boolean; underline?: boolean };
/** A run of text in one style. */
export type LogSegment = AnsiStyle & { text: string };
/** One line of a log: its plain text (escape sequences removed) and its styled runs. */
export type LogLine = { text: string; segments: LogSegment[] };
/** How a line is highlighted. */
export type LogLevel = 'error' | 'warning';

// CSI (`ESC [ params final`, SGR is the one ending in `m`), OSC (`ESC ] … BEL` or `ESC ] … ESC \`, window titles and hyperlinks) and the
// two-character escapes. A lone ESC is dropped too.
const ESCAPE = /\u001b(?:\[([0-?]*)[ -/]*([@-~])|\][^\u0007\u001b]*(?:\u0007|\u001b\\)?|[ -/]*[0-~]?)/g;

/** `text` without its ANSI escape sequences (colours, cursor moves, titles). */
export const stripAnsi = (text: string): string => text.replace(ESCAPE, '');

/** The style after the SGR parameters `params` (`"1;31"`) are applied to `style`. 256-colour codes keep their first 16 colours; true colour is ignored. */
export function applySgr(params: string, style: AnsiStyle): AnsiStyle {
	const p = params.split(/[;:]/).map(Number); // an empty parameter is 0, a reset
	let s: AnsiStyle = { ...style };
	for (let i = 0; i < p.length; i++) {
		const n = p[i];
		if (n === 0) s = {};
		else if (n === 1) s.bold = true;
		else if (n === 2) s.dim = true;
		else if (n === 3) s.italic = true;
		else if (n === 4) s.underline = true;
		else if (n === 22) s.bold = s.dim = undefined;
		else if (n === 23) s.italic = undefined;
		else if (n === 24) s.underline = undefined;
		else if (n >= 30 && n <= 37) s.fg = n - 30;
		else if (n >= 90 && n <= 97) s.fg = n - 82;
		else if (n === 39) s.fg = undefined;
		else if (n >= 40 && n <= 47) s.bg = n - 40;
		else if (n >= 100 && n <= 107) s.bg = n - 92;
		else if (n === 49) s.bg = undefined;
		else if (n === 38 || n === 48) {
			const key = n === 38 ? 'fg' : 'bg';
			const c = p[i + 2];
			if (p[i + 1] === 5 && c < 16) s[key] = c;
			i += p[i + 1] === 5 ? 2 : 4; // 5;n or 2;r;g;b
		}
	}
	return s;
}

/**
 * Splits `text` into lines (`\n` or `\r\n`). With `ansi` the SGR colours become styled runs, and a style carries on to the next lines
 * until it is reset, as in a terminal; without it every escape sequence is removed. A carriage return inside a line (a progress bar
 * redrawing itself) keeps only what was written last.
 */
export function parseLog(text: string, ansi = true): LogLine[] {
	let style: AnsiStyle = {};
	return text.replace(/\r?\n$/, '').split(/\r?\n/).map((raw) => {
		let segments: LogSegment[] = [];
		for (const part of raw.split('\r')) {
			const runs: LogSegment[] = [];
			let at = 0;
			const push = (to: number) => { if (to > at) runs.push({ ...(ansi ? style : {}), text: part.slice(at, to) }); };
			for (const m of part.matchAll(ESCAPE)) {
				push(m.index);
				at = m.index + m[0].length;
				if (m[2] === 'm') style = applySgr(m[1], style);
			}
			push(part.length);
			if (runs.length || !segments.length) segments = runs;
		}
		return { text: segments.map((s) => s.text).join(''), segments };
	});
}

/** Whether a segment carries any style (otherwise it renders as bare text). */
export const isStyled = (s: LogSegment) => Object.entries(s).some(([k, v]) => k !== 'text' && v !== undefined);

/** The level of a line: `error` when `error` matches its text, else `warning` when `warning` does. `false` turns a level off. */
export function lineLevel(text: string, error: RegExp | false, warning: RegExp | false): LogLevel | undefined {
	const hit = (re: RegExp | false) => !!re && ((re.lastIndex = 0), re.test(text)); // a /g or /y pattern keeps state between calls
	return hit(error) ? 'error' : hit(warning) ? 'warning' : undefined;
}
