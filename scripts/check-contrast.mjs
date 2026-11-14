#!/usr/bin/env node
/**
 * Dev-time WCAG contrast check for the intent text tokens.
 *
 *   node scripts/check-contrast.mjs [consumer.css]
 *
 * Reads src/lib/styles/tokens.css and, optionally, a consumer stylesheet with
 * `--tr-*` overrides (`:root { ... }` for light, `:root[data-theme='dark']` or a
 * `prefers-color-scheme: dark` block for dark). For light and dark it computes the
 * ratio of --tr-primary-text, --tr-secondary-text and --tr-accent-text on every surface role
 * (--tr-surface and the --tr-surface-container* family), prints a table and exits
 * with status 1 when any pairing is below 4.5:1 (WCAG AA, normal text).
 *
 * The data-type colours (--tr-type-*) are checked against the same surfaces.
 *
 * It then builds the @ruckc/truss-code editor palette from the same tokens (light and dark) and checks every Monaco theme text colour (syntax,
 * default text, line numbers, diagnostics, hover and suggest text) against the editor, current-line, selection and diff backgrounds.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 4.5;
const TEXT = ['--tr-primary-text', '--tr-secondary-text', '--tr-accent-text'];
/** Syntax highlighting colours; they sit on code blocks, whose fill is --tr-surface-container (inline code uses -high). */
const SYNTAX = ['keyword', 'string', 'number', 'comment', 'function', 'type', 'variable', 'constant', 'operator', 'punctuation', 'tag', 'attr', 'regexp'].map((n) => `--tr-syntax-${n}`);
/** Data-type colours (TypeGlyph); they sit on any surface, header rows included. */
const TYPES = ['string', 'number', 'boolean', 'datetime', 'geo', 'json', 'ref', 'vector', 'sensitive'].map((n) => `--tr-type-${n}`);
const CODE_SURFACES = ['--tr-surface', '--tr-surface-container-low', '--tr-surface-container', '--tr-surface-container-high'];
const SURFACES = ['--tr-surface', '--tr-surface-container-low', '--tr-surface-container', '--tr-surface-container-high', '--tr-surface-container-highest'];

/** Flatten CSS into { mode: 'light'|'dark', decls: {--name: value} } blocks. */
function parse(css) {
	css = css.replace(/\/\*[\s\S]*?\*\//g, '');
	const out = [];
	const stack = []; // preludes of open blocks
	let buf = '';
	for (const ch of css) {
		if (ch === '{') { stack.push(buf.trim()); buf = ''; }
		else if (ch === '}') {
			const prelude = stack.pop();
			const decls = {};
			for (const m of buf.matchAll(/(--[\w-]+)\s*:\s*([^;]+);?/g)) decls[m[1]] = m[2].trim();
			if (Object.keys(decls).length) {
				const ctx = [...stack, prelude].join(' ');
				const dark = /data-theme=['"]?dark|prefers-color-scheme:\s*dark/.test(ctx);
				out.push({ mode: dark ? 'dark' : 'light', decls });
			}
			buf = '';
		} else buf += ch;
	}
	return out;
}

function collect(files) {
	const vars = { light: {}, dark: {} };
	for (const f of files) {
		for (const { mode, decls } of parse(readFileSync(f, 'utf8'))) {
			Object.assign(vars[mode], decls);
		}
	}
	return vars;
}

function resolveVar(vars, name, seen = new Set()) {
	let v = vars[name];
	if (v == null) throw new Error(`${name} is not defined`);
	if (seen.has(name)) throw new Error(`${name} is circular`);
	seen.add(name);
	const m = v.match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^)]+))?\)$/);
	if (m) return vars[m[1]] != null || !m[2] ? resolveVar(vars, m[1], seen) : m[2].trim();
	return v;
}

function rgb(value, name) {
	let h = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)?.[1];
	if (!h) throw new Error(`${name}: only hex colours can be checked, got "${value}"`);
	if (h.length === 3) h = [...h].map((c) => c + c).join('');
	return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const lum = ([r, g, b]) => {
	const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
export const ratio = (a, b) => {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
};

const files = [resolve(root, 'src/lib/styles/tokens.css')];
if (process.argv[2]) files.push(resolve(process.argv[2]));
const vars = collect(files);

let failures = 0;
const rows = [];
const pairs = [...TEXT.map((t) => [t, SURFACES]), ...SYNTAX.map((t) => [t, CODE_SURFACES]), ...TYPES.map((t) => [t, SURFACES])];
for (const mode of ['light', 'dark']) {
	for (const [t, surfaces] of pairs) {
		for (const s of surfaces) {
			try {
				// an unset text token falls back to the fill colour, exactly like the components (var(--tr-primary-text, var(--tr-primary)))
				const fg = (vars[mode][t] != null ? resolveVar(vars[mode], t) : resolveVar(vars[mode], t.replace(/-text$/, ''))), bg = resolveVar(vars[mode], s);
				const r = ratio(rgb(fg, t), rgb(bg, s));
				const ok = r >= MIN;
				if (!ok) failures++;
				rows.push([mode, t, fg, s, bg, r.toFixed(2) + ':1', ok ? 'pass' : 'FAIL']);
			} catch (e) {
				failures++;
				rows.push([mode, t, '?', s, '?', '-', 'ERROR ' + e.message]);
			}
		}
	}
}
const table = (head, rows) => {
	const all = [head, ...rows];
	const w = head.map((_, i) => Math.max(...all.map((r) => String(r[i]).length)));
	for (const [i, r] of all.entries()) {
		console.log(r.map((c, j) => String(c).padEnd(w[j])).join('  ').trimEnd());
		if (i === 0) console.log(w.map((n) => '-'.repeat(n)).join('  '));
	}
};
table(['mode', 'text token', 'colour', 'surface token', 'colour', 'ratio', 'AA 4.5:1'], rows);
console.log(failures ? `\n${failures} pairing(s) below ${MIN}:1. Set --tr-primary-text / --tr-secondary-text to a darker (light) or lighter (dark) value.` : `\nAll ${rows.length} pairings reach ${MIN}:1.`);

// ───── the editor palette (@ruckc/truss-code): the Monaco theme built from these tokens, in both modes
// The palette code is TypeScript with no imports, so Node loads it directly (type stripping, Node 22.18+); nothing is duplicated here.
const { buildPalette, monacoTheme, parseColor, over, contrast, TOKEN_VARS } = await import(pathToFileURL(resolve(root, 'packages/code/src/lib/theme.ts')).href);
const hex = (c) => '#' + c.slice(0, 3).map((n) => Math.round(n).toString(16).padStart(2, '0')).join('');
let editorFailures = 0;
const editorRows = [];
for (const mode of ['light', 'dark']) {
	// the tokens as the stylesheets define them; anything undefined or not a plain colour falls back to the built-in values, as in the editor
	const tokens = {};
	for (const name of TOKEN_VARS) {
		try { tokens[name] = resolveVar(vars[mode], name); } catch { /* undefined here: the built-in fallback applies */ }
	}
	const palette = buildPalette(tokens, mode);
	const colors = monacoTheme(palette).colors;
	const rules = monacoTheme(palette).rules;
	const bgOf = (key) => over(parseColor(colors[key]), editorBg);
	const editorBg = parseColor(colors['editor.background']);
	/** Backgrounds a text can sit on: [label, colour]. Translucent diff fills are painted over the editor background. */
	const editorSurfaces = [
		['editor.background', editorBg], ['editor.lineHighlightBackground', bgOf('editor.lineHighlightBackground')], ['editor.selectionBackground', bgOf('editor.selectionBackground')],
		['diffEditor.insertedLineBackground', bgOf('diffEditor.insertedLineBackground')], ['diffEditor.removedLineBackground', bgOf('diffEditor.removedLineBackground')],
		['diffEditor.insertedTextBackground', bgOf('diffEditor.insertedTextBackground')], ['diffEditor.removedTextBackground', bgOf('diffEditor.removedTextBackground')]
	];
	const hoverBg = bgOf('editorHoverWidget.background'), suggestBg = bgOf('editorSuggestWidget.background'), suggestSel = bgOf('editorSuggestWidget.selectedBackground');
	const texts = [
		...rules.filter((r) => r.foreground).map((r) => [r.token ? `syntax ${r.token}` : 'syntax (default text)', '#' + r.foreground, editorSurfaces]),
		['editor.foreground', colors['editor.foreground'], editorSurfaces],
		['editorLineNumber.foreground', colors['editorLineNumber.foreground'], editorSurfaces.slice(0, 2)],
		['editorLineNumber.activeForeground', colors['editorLineNumber.activeForeground'], editorSurfaces.slice(0, 2)],
		['editorError.foreground', colors['editorError.foreground'], editorSurfaces.slice(0, 2)],
		['editorWarning.foreground', colors['editorWarning.foreground'], editorSurfaces.slice(0, 2)],
		['editorInfo.foreground', colors['editorInfo.foreground'], editorSurfaces.slice(0, 2)],
		['editorHoverWidget.foreground', colors['editorHoverWidget.foreground'], [['editorHoverWidget.background', hoverBg]]],
		['editorSuggestWidget.foreground', colors['editorSuggestWidget.foreground'], [['editorSuggestWidget.background', suggestBg], ['editorSuggestWidget.selectedBackground', suggestSel]]],
		['editorSuggestWidget.highlightForeground', colors['editorSuggestWidget.highlightForeground'], [['editorSuggestWidget.background', suggestBg], ['editorSuggestWidget.selectedBackground', suggestSel]]]
	];
	for (const [name, fg, surfaces] of texts) {
		const c = parseColor(fg);
		for (const [label, bg] of surfaces) {
			const r = contrast(c, bg);
			const ok = r >= MIN;
			if (!ok) editorFailures++;
			editorRows.push([mode, name, hex(c), label, hex(bg), r.toFixed(2) + ':1', ok ? 'pass' : 'FAIL']);
		}
	}
}
console.log('\nEditor palette (@ruckc/truss-code Monaco theme)\n');
table(['mode', 'editor colour', 'colour', 'background', 'colour', 'ratio', 'AA 4.5:1'], editorRows);
console.log(editorFailures ? `\n${editorFailures} editor pairing(s) below ${MIN}:1. The editor nudges syntax colours itself; check the surface and text tokens it starts from.` : `\nAll ${editorRows.length} editor pairings reach ${MIN}:1.`);
process.exit(failures + editorFailures ? 1 : 0);
