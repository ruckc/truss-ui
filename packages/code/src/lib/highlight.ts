import type { MonacoApi } from './monaco.js';
import { scopeRole, type Role, type Palette } from './theme.js';

/** A run of text with one syntax role (`undefined` is plain text). */
export interface Seg { text: string; role?: Role }

/** Splits one line at its token offsets and merges neighbours that share a role. */
export function segmentLine(line: string, tokens: { offset: number; type: string }[] = []): Seg[] {
	const out: Seg[] = [];
	const push = (text: string, role?: Role) => {
		if (!text) return;
		const last = out[out.length - 1];
		if (last && last.role === role) last.text += text;
		else out.push({ text, role });
	};
	if (!tokens.length) { push(line); return out; }
	if (tokens[0].offset > 0) push(line.slice(0, tokens[0].offset));
	tokens.forEach((t, i) => push(line.slice(t.offset, tokens[i + 1]?.offset ?? line.length), scopeRole(t.type)));
	return out;
}

/** The line is split on any line ending, exactly like Monaco's models do. */
export const splitLines = (text: string): string[] => text.split(/\r\n|\r|\n/);

type Tokens = { type: string }[][];
const typed = (t: Tokens) => t.some((l) => l.some((x) => x.type));
const prepared = new Map<string, Promise<void>>();

/**
 * Waits until Monaco can tokenize `language`. Monarch languages are ready once `colorize` resolves; JSON and HTML only get their tokenizer
 * after a model of that language exists, so one is made and the tokenizer awaited (at most about 1.6 s, once per language).
 */
function prepare(monaco: MonacoApi, language: string, sample: string): Promise<void> {
	let p = prepared.get(language);
	if (!p) {
		p = (async () => {
			await monaco.editor.colorize('', language, {});
			if (typed(monaco.editor.tokenize(sample, language))) return;
			const probe = monaco.editor.createModel('', language);
			try {
				for (let i = 0; i < 40 && !typed(monaco.editor.tokenize(sample, language)); i++) await new Promise((r) => setTimeout(r, 40));
			} finally {
				probe.dispose();
			}
		})();
		prepared.set(language, p);
	}
	return p;
}

/** Tokenizes `text` with Monaco's tokenizers (loading the language on demand). Unknown languages and blank text come back as plain text. */
export async function highlight(monaco: MonacoApi, text: string, language: string): Promise<Seg[][]> {
	const lines = splitLines(text);
	if (language === 'plaintext' || !/\S/.test(text) || !monaco.languages.getLanguages().some((l) => l.id === language)) return lines.map((l) => segmentLine(l, []));
	await prepare(monaco, language, text);
	const tokens = monaco.editor.tokenize(text, language);
	return lines.map((l, i) => segmentLine(l, tokens[i]));
}

/** A run with a syntax role and, for diffs, whether an intra-line change covers it. */
export interface Piece extends Seg { changed?: boolean }

/** Lays intra-line change marks over syntax segments of the same line text, splitting runs where the two disagree. */
export function overlay(base: Seg[], marks?: { text: string; changed: boolean }[]): Piece[] {
	if (!marks) return base;
	const out: Piece[] = [];
	let bi = 0, off = 0;
	for (const m of marks) {
		for (let left = m.text.length; left > 0; ) {
			const b = base[bi];
			if (!b) return out; // base shorter than the marks: nothing more to colour
			const take = Math.min(left, b.text.length - off);
			out.push({ text: b.text.slice(off, off + take), role: b.role, changed: m.changed || undefined });
			off += take;
			left -= take;
			if (off === b.text.length) { bi++; off = 0; }
		}
	}
	return out;
}

/** CSS custom properties that colour `.seg-<role>` text from a palette. Set them on the element that holds the code. */
export const paletteVars = (p: Palette): string =>
	Object.entries(p.roles).map(([r, c]) => `--code-${r}:${c}`).join(';') + `;--code-bg:${p.bg};--code-fg:${p.fg};--code-added:${p.added};--code-removed:${p.removed};--code-added-strong:${p.addedStrong};--code-removed-strong:${p.removedStrong}`;
