#!/usr/bin/env node
/**
 * Builds the documentation data from the source, so the API reference can never drift from the code:
 *   src/docs/api.json     every component: package, category, summary, props (type, default, bindable, snippet, docs)
 *   src/docs/tokens.json  every design token with its light and dark value
 *
 * Props come from each component's `let { ... }: { ... } = $props()` declaration.
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { meta, files, categoryOrder, UI } from './docs-meta.mjs';
import { propDocs } from './prop-docs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'src/docs');
mkdirSync(out, { recursive: true });

// ───────────── scanning helpers
const OPEN = '([{<', CLOSE = ')]}>';

/** Index of the bracket matching the one at `i` (skips strings and comments). */
/** The index of the closing quote of the string starting at `k`; a template literal's `${…}` may hold nested strings and templates. */
function skipString(s, k) {
	const q = s[k];
	for (k++; k < s.length; k++) {
		if (s[k] === '\\') { k++; continue; }
		if (s[k] === q) return k;
		if (q === '`' && s[k] === '$' && s[k + 1] === '{') {
			let depth = 0;
			for (k++; k < s.length; k++) {
				const c = s[k];
				if (c === "'" || c === '"' || c === '`') k = skipString(s, k);
				else if (c === '{') depth++;
				else if (c === '}' && --depth === 0) break;
			}
		}
	}
	return k;
}

function matchBracket(s, i) {
	let depth = 0;
	for (let k = i; k < s.length; k++) {
		const c = s[k];
		if (c === '/' && s[k + 1] === '*') { k = s.indexOf('*/', k + 2) + 1; continue; }
		if (c === '/' && s[k + 1] === '/') { k = s.indexOf('\n', k); if (k < 0) return -1; continue; }
		if (c === "'" || c === '"' || c === '`') { k = skipString(s, k); continue; }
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
		if (c === "'" || c === '"' || c === '`') { k = skipString(s, k); continue; }
		if (c === '>' && s[k - 1] === '=') continue;
		if (OPEN.includes(c)) depth++;
		else if (CLOSE.includes(c)) depth--;
		else if (c === sep && depth === 0) { parts.push(s.slice(last, k)); last = k + 1; }
	}
	parts.push(s.slice(last));
	return parts.map((p) => p.trim()).filter(Boolean);
}

const clean = (t) => t.replace(/\s+/g, ' ').trim();
/** The top-level members of a union type (`'a' | Array<'b' | 'c'>` is two), ignoring bars inside brackets, parentheses, braces and quotes. */
function unionMembers(t) {
	const out = [];
	let depth = 0, quote = '', cur = '';
	for (let i = 0; i < t.length; i++) {
		const ch = t[i];
		if (quote) { if (ch === quote && t[i - 1] !== '\\') quote = ''; }
		else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
		else if ('<([{'.includes(ch)) depth++;
		else if ('>)]}'.includes(ch) && !(ch === '>' && t[i - 1] === '=')) depth--;
		else if (ch === '|' && depth === 0) { out.push(cur.trim()); cur = ''; continue; }
		cur += ch;
	}
	out.push(cur.trim());
	return out.filter(Boolean);
}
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
			// by top-level union member, so a union declared in both branches ('a' | 'b') is not repeated
			const have = unionMembers(seen.type);
			for (const u of unionMembers(t)) if (!have.includes(u)) { have.push(u); seen.type = `${seen.type} | ${u}`; }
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
function parseLabels(src, path) {
	const dir = dirname(path);
	const siblings = () => readdirSync(dir).filter((f) => /\.(svelte|ts)$/.test(f)).map((f) => readFileSync(join(dir, f), 'utf8'));
	// where a type or const is declared: this file first, then the files next to it (a shared base type, a context module)
	const find = (re) => { for (const text of [src, ...siblings()]) { const m = re.exec(text); if (m) return { text, m }; } return undefined; };
	// an object literal's entries (`key: value`), following `...NAME` spreads to that const's own entries
	const entriesOf = (text, open, out = new Map()) => {
		for (const entry of splitTop(stripComments(text.slice(open + 1, matchBracket(text, open))), ',')) {
			const spread = /^\.\.\.(\w+)$/.exec(entry.trim());
			if (spread) { const d = find(new RegExp(`(?:export )?const ${spread[1]}\\s*(?::\\s*\\w+)?\\s*=\\s*\\{`)); if (d) entriesOf(d.text, d.text.indexOf('{', d.m.index + d.m[0].length - 1), out); continue; }
			const m = /^([\w'-]+)\s*:\s*([\s\S]+)$/.exec(entry);
			if (m) out.set(m[1].replace(/'/g, ''), clean(m[2]));
		}
		return out;
	};
	// a labels type's keys, its `Base & { … }` bases first
	const keysOf = (name, seen = new Set()) => {
		if (seen.has(name)) return [];
		seen.add(name);
		const d = find(new RegExp(`export type ${name}\\s*=\\s*((?:\\w+\\s*&\\s*)*)\\{`));
		if (!d) return [];
		const out = [];
		for (const base of d.m[1].split('&').map((b) => b.trim()).filter(Boolean)) out.push(...keysOf(base, seen));
		const open = d.text.indexOf('{', d.m.index + d.m[0].length - 1);
		for (const chunk of splitTop(d.text.slice(open + 1, matchBracket(d.text, open)), ';')) {
			const m = /^(['"]?)([\w-]+)\1(\?)?\s*:\s*([\s\S]+)$/.exec(stripComments(chunk));
			if (m) out.push({ key: m[2], type: clean(m[4]), doc: docOf(chunk) });
		}
		return out;
	};
	// the type: declared here (`export type XLabels`), or only named by the `labels` prop and declared next door (Markdown's context.ts)
	const type = /labels\?\s*:\s*Partial<(\w+Labels)>/.exec(src)?.[1] ?? /export type (\w+Labels)\s*=\s*(?:\w+\s*&\s*)*\{/.exec(src)?.[1];
	if (!type) return undefined;
	const component = /useLabels\(\s*'(\w+)'/.exec(src)?.[1] ?? basename(path).replace(/\.svelte$/, '');
	const dm = find(new RegExp(`(?:export )?const \\w*DEFAULTS\\s*:\\s*${type}\\s*=\\s*\\{`));
	const defaults = dm ? entriesOf(dm.text, dm.text.indexOf('{', dm.m.index + dm.m[0].length - 1)) : new Map();
	// a key marked `@deprecated` gets a flag (the docs show a badge) and keeps the rest of its comment, without the issue reference
	const deprecation = (doc) => {
		const m = /^@deprecated\b\s*(?:unused since #\d+:?\s*)?/i.exec(doc);
		return m ? { deprecated: true, doc: doc.slice(m[0].length).replace(/^./, (c) => c.toUpperCase()) } : { doc };
	};
	const keys = keysOf(type).map((k) => ({ key: k.key, type: k.type, default: defaults.get(k.key), ...deprecation(k.doc) }));
	return keys.length ? { type, component, keys } : undefined;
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
	const labels = parseLabels(text, path);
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
const group = (n) => (/-(on-)?(primary|secondary|accent|success|warning|danger)/.test(n) ? 'Intent colours' : /surface|outline|scrim|placeholder|on-surface/.test(n) ? 'Surfaces & ink' : /elevation|shadow|focus/.test(n) ? 'Elevation & focus' : /radius/.test(n) ? 'Shape' : /control|icon|gap|row-h/.test(n) ? 'Sizing' : /-space-|gutter|container-max|navbar-h|chrome-clearance/.test(n) ? 'Spacing & layout' : /font|text|leading|display/.test(n) ? 'Typography' : /ease|dur/.test(n) ? 'Motion' : 'Other');
const tokens = Object.entries(light).map(([name, value]) => ({ name, light: value, dark: dark[name], group: group(name) }));
writeFileSync(join(out, 'tokens.json'), JSON.stringify(tokens, null, '\t') + '\n');

const nLabelled = ordered.filter((c) => c.labels).length;
const nProps = ordered.reduce((n, c) => n + c.props.length, 0);
console.log(`docs: ${ordered.length} components, ${nProps} props, ${nLabelled} with labels, ${tokens.length} tokens`);
