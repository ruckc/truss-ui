#!/usr/bin/env node
/**
 * Builds the documentation data from the source, so the API reference can never drift from the code:
 *   src/docs/api.json     every component: package, category, summary, props (type, default, bindable, snippet, docs)
 *   src/docs/tokens.json  every design token with its light and dark value
 *
 * Props come from each component's `let { ... }: { ... } = $props()` declaration.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { meta, files, categoryOrder, UI } from './docs-meta.mjs';
import { propDocs } from './prop-docs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src/docs');
mkdirSync(out, { recursive: true });

// ───────────── scanning helpers
const OPEN = '([{<', CLOSE = ')]}>';

/** Index of the bracket matching the one at `i` (skips strings and comments). */
function matchBracket(s, i) {
	let depth = 0;
	for (let k = i; k < s.length; k++) {
		const c = s[k];
		if (c === '/' && s[k + 1] === '*') { k = s.indexOf('*/', k + 2) + 1; continue; }
		if (c === '/' && s[k + 1] === '/') { k = s.indexOf('\n', k); if (k < 0) return -1; continue; }
		if (c === "'" || c === '"' || c === '`') { k++; while (k < s.length && s[k] !== c) { if (s[k] === '\\') k++; k++; } continue; }
		if (c === '>' && s[k - 1] === '=') continue; // arrow
		if (OPEN.includes(c)) depth++;
		else if (CLOSE.includes(c)) { depth--; if (depth === 0) return k; }
	}
	return -1;
}

/** Split on a separator at bracket depth 0, keeping comments attached to the following member. */
function splitTop(s, sep) {
	const parts = [];
	let depth = 0, last = 0;
	for (let k = 0; k < s.length; k++) {
		const c = s[k];
		if (c === '/' && s[k + 1] === '*') { k = s.indexOf('*/', k + 2) + 1; continue; }
		if (c === '/' && s[k + 1] === '/') { k = s.indexOf('\n', k); if (k < 0) break; continue; }
		if (c === "'" || c === '"' || c === '`') { k++; while (k < s.length && s[k] !== c) { if (s[k] === '\\') k++; k++; } continue; }
		if (c === '>' && s[k - 1] === '=') continue;
		if (OPEN.includes(c)) depth++;
		else if (CLOSE.includes(c)) depth--;
		else if (c === sep && depth === 0) { parts.push(s.slice(last, k)); last = k + 1; }
	}
	parts.push(s.slice(last));
	return parts.map((p) => p.trim()).filter(Boolean);
}

const clean = (t) => t.replace(/\s+/g, ' ').trim();
const docOf = (chunk) => {
	const out = [];
	for (const m of chunk.matchAll(/\/\*\*([\s\S]*?)\*\//g)) out.push(m[1].replace(/^\s*\*\s?/gm, '').trim());
	return out.join(' ').replace(/\s+/g, ' ').trim();
};
const stripComments = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').trim();

function parseComponent(name, src) {
	// the instance script (a `<script module>` that exports types can come first)
	const script = [...src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((t) => t.includes('$props()')) ?? '';
	const propsAt = script.indexOf('$props()');
	if (propsAt < 0) return { props: [], extends: [], description: '' };

	// locate `let { ... }` whose closing brace is followed by `:` or `= $props`
	let start = -1, end = -1;
	for (let i = script.indexOf('let {'); i >= 0 && i < propsAt; i = script.indexOf('let {', i + 1)) {
		const open = script.indexOf('{', i);
		const close = matchBracket(script, open);
		if (close > 0 && close < propsAt && /^\s*(:|=\s*\$props)/.test(script.slice(close + 1, close + 20))) { start = open; end = close; }
	}
	if (start < 0) return { props: [], extends: [], description: '' };

	const destructure = script.slice(start + 1, end);
	let annotation = script.slice(end + 1, propsAt).replace(/^\s*:/, '').replace(/=\s*$/, '').trim();
	// Expand local type aliases (`type Props = AsLink | AsButton`, `type AsLink = Common & {…}`, …) so union props are found too
	const aliasOf = (n) => {
		const m = new RegExp(`(?:^|[\\s;])type\\s+${n}\\s*=`).exec(script);
		return m ? splitTop(script.slice(m.index + m[0].length), ';')[0] : undefined;
	};
	const expand = (t, depth = 0) =>
		depth > 5 ? t : t.replace(/\b[A-Z]\w*\b(?![<\w])/g, (n) => { const a = aliasOf(n); return a === undefined ? n : `(${expand(a, depth + 1)})`; });
	annotation = expand(annotation);

	// defaults + bindable
	const defaults = new Map();
	for (const entry of splitTop(stripComments(destructure), ',')) {
		if (entry.startsWith('...')) continue;
		const m = /^([\w'-]+)(?:\s*:\s*(\w+))?(?:\s*=\s*([\s\S]+))?$/.exec(entry);
		if (!m) continue;
		let def = m[3]?.trim();
		let bindable = false;
		if (def?.startsWith('$bindable')) { bindable = true; const inner = def.slice('$bindable('.length, -1).trim(); def = inner || undefined; }
		defaults.set(m[1], { def, bindable });
	}

	// types: every top-level object literal in the annotation (props are often `Omit<…> & { … }`)
	const members = [];
	for (let k = 0; k < annotation.length; k++) {
		if (annotation[k] === '{') {
			const close = matchBracket(annotation, k);
			if (close < 0) break;
			members.push(...splitTop(annotation.slice(k + 1, close), ';'));
			k = close;
		} else if (annotation[k] === '<') { const close = matchBracket(annotation, k); if (close > 0) k = close; }
	}
	const ext = [...annotation.matchAll(/HTML(\w+)Attributes/g)].map((m) => `HTML${m[1]}Attributes`);

	const props = [];
	for (const chunk of members) {
		const doc = docOf(chunk);
		const body = stripComments(chunk);
		const m = /^(['"]?)([\w-]+)\1(\?)?\s*:\s*([\s\S]+)$/.exec(body);
		if (!m) continue;
		const [, , pname, opt, type] = m;
		const d = defaults.get(pname) ?? defaults.get(`'${pname}'`);
		const t = clean(type);
		// a prop declared in several union branches: merge the types; it's required only if every branch requires it
		const seen = props.find((p) => p.name === pname);
		if (seen) {
			if (!seen.type.split(' | ').includes(t)) seen.type = `${seen.type} | ${t}`;
			if (opt) seen.required = false;
			if (!seen.doc && doc) seen.doc = doc;
			continue;
		}
		props.push({
			name: pname,
			type: t,
			required: !opt && !d?.def && !d?.bindable,
			default: d?.def ? clean(d.def) : undefined,
			bindable: !!d?.bindable,
			snippet: /^Snippet\b/.test(t) || /\bSnippet</.test(t),
			callback: /^on[a-z]/.test(pname) && /=>/.test(t),
			doc: doc || propDocs[pname] || ''
		});
	}

	// description: a JSDoc block directly above the props declaration, else the first block in the script
	const before = script.slice(0, start);
	const docs = [...before.matchAll(/\/\*\*([\s\S]*?)\*\//g)];
	const description = docs.length ? docs[docs.length - 1][1].replace(/^\s*\*\s?/gm, '').replace(/\s+/g, ' ').trim() : '';
	return { props, extends: [...new Set(ext)], description };
}

/**
 * The translatable strings of a component (#274): the keys of its `export type XLabels = { … }` with their type and JSDoc, the English
 * default of each from `const DEFAULTS: XLabels = { … }`, and the name `useLabels('X', …)` registers it under (what `configureLabels` and
 * `setLabels` take as the key). Components appear in the Localisation page's table as soon as they declare one.
 */
function parseLabels(src) {
	const t = /export type (\w+Labels)\s*=\s*\{/.exec(src);
	const use = /useLabels\(\s*'(\w+)'/.exec(src);
	if (!t || !use) return undefined;
	const open = src.indexOf('{', t.index + t[0].length - 1);
	const close = matchBracket(src, open);
	const dm = /const DEFAULTS\s*:\s*\w+\s*=\s*\{/.exec(src);
	const defaults = new Map();
	if (dm) {
		const dopen = src.indexOf('{', dm.index + dm[0].length - 1);
		for (const entry of splitTop(stripComments(src.slice(dopen + 1, matchBracket(src, dopen))), ',')) {
			const m = /^([\w'-]+)\s*:\s*([\s\S]+)$/.exec(entry);
			if (m) defaults.set(m[1].replace(/'/g, ''), clean(m[2]));
		}
	}
	const keys = [];
	for (const chunk of splitTop(src.slice(open + 1, close), ';')) {
		const m = /^(['"]?)([\w-]+)\1(\?)?\s*:\s*([\s\S]+)$/.exec(stripComments(chunk));
		if (m) keys.push({ key: m[2], type: clean(m[4]), default: defaults.get(m[2]), doc: docOf(chunk) });
	}
	return { type: t[1], component: use[1], keys };
}

// ───────────── components
const api = {};
const dir = join(root, 'src/lib/components');
const sources = {};
for (const f of readdirSync(dir)) if (f.endsWith('.svelte')) sources[f.replace('.svelte', '')] = join(dir, f);
for (const [name, rel] of Object.entries(files)) sources[name] = join(root, rel);

for (const [name, path] of Object.entries(sources)) {
	if (!meta[name]) continue; // internal helpers (OptionList, TimeList, ChartFrame, …) are not part of the public API
	if (!existsSync(path)) continue;
	const [category, summary, pkg] = meta[name];
	const text = readFileSync(path, 'utf8');
	const parsed = parseComponent(name, text);
	const labels = parseLabels(text);
	api[name] = { name, package: pkg ?? UI, category, summary, notes: parsed.description, extends: parsed.extends, props: parsed.props, ...(labels ? { labels } : {}), source: path.replace(root + '/', '') };
}
for (const name of Object.keys(meta)) if (!api[name]) console.warn(`! no source found for ${name}`);

const ordered = Object.values(api).sort((a, b) => categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) || a.name.localeCompare(b.name));
writeFileSync(join(out, 'api.json'), JSON.stringify(ordered, null, '\t') + '\n');

// ───────────── tokens
const css = readFileSync(join(root, 'src/lib/styles/tokens.css'), 'utf8');
const decls = (block) => Object.fromEntries([...block.matchAll(/(--tr-[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const lightBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const darkBlock = /:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const light = decls(lightBlock), dark = decls(darkBlock);
const group = (n) => (/-(on-)?(primary|secondary|accent|success|warning|danger)/.test(n) ? 'Intent colours' : /surface|outline|scrim|placeholder|on-surface/.test(n) ? 'Surfaces & ink' : /elevation|shadow|focus/.test(n) ? 'Elevation & focus' : /radius/.test(n) ? 'Shape' : /control|icon|gap|row-h/.test(n) ? 'Sizing' : /-space-|gutter|container-max|navbar-h/.test(n) ? 'Spacing & layout' : /font|text|leading|display/.test(n) ? 'Typography' : /ease|dur/.test(n) ? 'Motion' : 'Other');
const tokens = Object.entries(light).map(([name, value]) => ({ name, light: value, dark: dark[name], group: group(name) }));
writeFileSync(join(out, 'tokens.json'), JSON.stringify(tokens, null, '\t') + '\n');

const nLabelled = ordered.filter((c) => c.labels).length;
const nProps = ordered.reduce((n, c) => n + c.props.length, 0);
console.log(`docs: ${ordered.length} components, ${nProps} props, ${nLabelled} with labels, ${tokens.length} tokens`);
