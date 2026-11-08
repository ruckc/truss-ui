#!/usr/bin/env node
/**
 * Dev-time WCAG contrast check for the intent text tokens.
 *
 *   node scripts/check-contrast.mjs [consumer.css]
 *
 * Reads src/lib/styles/tokens.css and, optionally, a consumer stylesheet with
 * `--tr-*` overrides (`:root { ... }` for light, `:root[data-theme='dark']` or a
 * `prefers-color-scheme: dark` block for dark). For light and dark it computes the
 * ratio of --tr-primary-text and --tr-secondary-text on every surface role
 * (--tr-surface and the --tr-surface-container* family), prints a table and exits
 * with status 1 when any pairing is below 4.5:1 (WCAG AA, normal text).
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIN = 4.5;
const TEXT = ['--tr-primary-text', '--tr-secondary-text'];
/** Syntax highlighting colours; they sit on code blocks, whose fill is --tr-surface-container (inline code uses -high). */
const SYNTAX = ['keyword', 'string', 'number', 'comment', 'function', 'type', 'variable', 'constant', 'operator', 'punctuation', 'tag', 'attr', 'regexp'].map((n) => `--tr-syntax-${n}`);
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
const pairs = [...TEXT.map((t) => [t, SURFACES]), ...SYNTAX.map((t) => [t, CODE_SURFACES])];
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
const head = ['mode', 'text token', 'colour', 'surface token', 'colour', 'ratio', 'AA 4.5:1'];
const all = [head, ...rows];
const w = head.map((_, i) => Math.max(...all.map((r) => String(r[i]).length)));
for (const [i, r] of all.entries()) {
	console.log(r.map((c, j) => String(c).padEnd(w[j])).join('  ').trimEnd());
	if (i === 0) console.log(w.map((n) => '-'.repeat(n)).join('  '));
}
console.log(failures ? `\n${failures} pairing(s) below ${MIN}:1. Set --tr-primary-text / --tr-secondary-text to a darker (light) or lighter (dark) value.` : `\nAll ${rows.length} pairings reach ${MIN}:1.`);
process.exit(failures ? 1 : 0);
