#!/usr/bin/env node
/**
 * Selects the browser specs a change can affect (#365). Used by the `select` job of .github/workflows/ci.yml on branch pushes and
 * pull requests (main always runs everything). Dry-run it locally:
 *
 *   node scripts/impacted-tests.mjs --base origin/main          # what CI would run for this branch (diff from the merge-base)
 *   git diff --name-only main... | node scripts/impacted-tests.mjs --files -     # the same from a file list
 *   node scripts/impacted-tests.mjs --base origin/main --json   # machine-readable
 *   node scripts/impacted-tests.mjs --head origin/feat/x        # another branch, read from git instead of the working tree
 *   node scripts/impacted-tests.mjs --full 'reason'             # a full run (main)
 * `--github` also writes the job outputs ($GITHUB_OUTPUT) and the job summary ($GITHUB_STEP_SUMMARY).
 *
 * Playwright's `--only-changed` cannot do this: specs do not import components, they mount them by name through the harness
 * (`h.mount('Button')`), so its import graph never sees a component change. Instead:
 *  1. a change to a global file (styles, themes, the harness core, shared test code, config, the lockfile, CI) runs everything, and
 *     so does any file this script does not know (fail safe);
 *  2. the reverse import graph over src/ and packages/<name>/src/ (svelte, ts, css; relative, `#lib`, `$lib` and `@ruckc/truss-*`
 *     imports, dynamic imports, `import.meta.glob`, `new URL(…, import.meta.url)`) gives every file a change reaches. Named imports
 *     through a barrel (`import { Button } from '#lib'`, `K.Button` on `import * as K`) depend on the one re-exported file, not on
 *     the whole barrel, and a changed barrel counts the names whose re-export changed;
 *  3. a harness component (src/harness/components.ts `builders`) is impacted when a file its builder entry uses is. components.ts,
 *     specs.ts and french.ts are compared entry by entry with the base: a changed builder, option matrix or French label set impacts
 *     that component (and whatever uses a changed helper); a change anywhere else in them runs everything;
 *  4. a spec runs when it mounts an impacted component (a string literal or object key naming it), calls an impacted library module
 *     through `h.lib` / `__h.api`, visits a route built from an impacted file, imports one, or changed itself (or its snapshots);
 *  5. a spec that cannot be mapped always runs (when any source file changed): no dependency found, a dynamic `__h.lib[…]` with no
 *     module named, an unknown library key, or a directory read outside the source tree and its own fixtures;
 *  6. the matrix specs (they loop over every harness component: matrix, axe-matrix) run when any component is impacted,
 *     narrowed to the impacted ones by `MATRIX_ONLY` (the `only` list printed here).
 */
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Fewer specs than this run on one shard; more on `MAX_SHARDS`. */
export const ONE_SHARD_BELOW = 30;
export const MAX_SHARDS = 4;

/** Changes that run everything: [pattern, why]. Checked before IGNORE and the graph. */
export const FULL = [
	[/^\.github\//, 'CI workflows and actions'],
	[/(^|\/)package\.json$/, 'a package manifest'],
	[/^package-lock\.json$/, 'the lockfile'],
	[/^\.npmrc$/, 'npm configuration'],
	[/^mise\.toml$/, 'the toolchain versions'],
	[/^(playwright|vite)\.config\.[cm]?[jt]s$/, 'Playwright or Vite configuration'],
	[/(^|\/)svelte\.config\.js$/, 'Svelte configuration'],
	[/^tsconfig[^/]*\.json$/, 'TypeScript configuration (path aliases)'],
	[/^src\/lib\/(styles|themes|fonts)\//, 'global styles, theme tokens or fonts'],
	[/\.css$/, 'a stylesheet (global CSS)'],
	[/^src\/harness\/[^/]+\.ts$/, 'the harness core (builders, specs, combos, fixtures)'],
	[/^src\/routes\/__harness\//, 'the harness page'],
	[/^src\/routes\/\+layout/, 'the root layout'],
	[/^src\/(app\.html|app\.d\.ts|hooks[^/]*)$/, 'the app shell or server hooks'],
	[/^tests\/(?!types\/)(?!__screenshots__\/)(?![^/]+\.spec\.ts$)/, 'shared test code or fixtures (fixtures.ts, global-setup.ts, helpers, data)'],
	[/^scripts\/(impacted-tests|coverage-report|lazy-builders)\.mjs$/, 'the test selection, the coverage script or the Vite plugin for the docs playgrounds'],
	[/^static\//, 'a static asset']
];

/** Changes no browser spec can see. */
export const IGNORE = [
	/\.md$/i,
	/^docs\//,
	/^LICENSE$/,
	/^\.gitignore$/,
	/^\.releaserc\.json$/,
	/^tests-ssr\//,
	/^tests-jsdom(-async)?\//,
	/^vitest(\.[a-z]+)?\.config\.ts$/,
	// type-only fixtures, checked by svelte-check in the check job
	/^tests\/types\//,
	/^src\/lib\/fonts\/LICENSE/,
	/^scripts\//
];

/** Files that take part in the import graph. */
const GRAPH = /^(src\/(lib|harness|routes|docs)\/|packages\/[^/]+\/src\/)/;
const SPEC = /^tests\/[^/]+\.spec\.ts$/;
const SNAPSHOT = /^tests\/__screenshots__\/([^/]+\.spec\.ts)\//;
const SOURCE = /\.(ts|js|mjs|svelte|css|json)$/;
const SKIP_DIRS = new Set(['node_modules', 'dist', '.svelte-kit', 'build', '__screenshots__']);

export const COMPONENTS = 'src/harness/components.ts';
export const SPECS_TS = 'src/harness/specs.ts';
export const HARNESS_PAGE = 'src/routes/__harness/+page.svelte';
export const FRENCH = 'src/harness/french.ts';

/** @returns {['full', string] | ['harness'] | ['ignore'] | ['graph'] | ['spec', string] | ['unknown']} */
export function classify(f) {
	if (f in KEYED) return ['harness'];
	for (const [re, why] of FULL) if (re.test(f)) return ['full', why];
	if (SPEC.test(f)) return ['spec', f];
	const snap = SNAPSHOT.exec(f);
	if (snap) return ['spec', `tests/${snap[1]}`];
	if (IGNORE.some((re) => re.test(f))) return ['ignore'];
	// a graph directory's file the graph does not read (an svg, a binary asset): it may still be used, so it is not ignorable
	if (GRAPH.test(f)) return SOURCE.test(f) ? ['graph'] : ['unknown'];
	return ['unknown'];
}

// ───────────── the repository as files

/** The source files under src/, packages/ and tests/ of a checkout. */
export function diskRepo(root) {
	const files = [];
	const walk = (rel) => {
		for (const e of readdirSync(join(root, rel), { withFileTypes: true })) {
			const p = `${rel}/${e.name}`;
			if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p); }
			else if (SOURCE.test(e.name)) files.push(p);
		}
	};
	for (const top of ['src', 'packages', 'tests']) if (existsSync(join(root, top))) walk(top);
	return { files, read: (p) => { try { return readFileSync(join(root, p), 'utf8'); } catch { return undefined; } } };
}

/** The same files as committed at a git ref (a dry run for another branch: `--head origin/feat/x`). */
export function gitRepo(ref) {
	const files = [];
	const shas = [];
	for (const e of git('ls-tree', '-r', '-z', ref).split('\0')) {
		const m = /^\d+ blob ([0-9a-f]+)\t(.*)$/.exec(e);
		if (!m || !/^(src|packages|tests)\//.test(m[2]) || !SOURCE.test(m[2]) || m[2].split('/').some((s) => SKIP_DIRS.has(s))) continue;
		files.push(m[2]);
		shas.push(m[1]);
	}
	const out = execFileSync('git', ['cat-file', '--batch'], { input: shas.join('\n') + '\n', maxBuffer: 1 << 30 });
	const content = catFileBatch(out, files);
	return { files, read: (p) => content.get(p) };
}

/**
 * Splits `git cat-file --batch` output into the files' contents. A `<sha> missing` header (a blob a partial clone has not
 * fetched, a shallow history) throws: reading on past it would misalign every later file.
 */
export function catFileBatch(out, files) {
	const content = new Map();
	let at = 0;
	for (const f of files) {
		const nl = out.indexOf(10, at);
		const header = out.toString('latin1', at, nl < 0 ? out.length : nl);
		const m = /^[0-9a-f]+ blob (\d+)$/.exec(header);
		if (!m) throw new Error(`git cat-file --batch: no blob for ${f} ("${header}"); fetch the history (a blob:none or shallow clone) and retry`);
		const size = Number(m[1]);
		content.set(f, out.toString('utf8', nl + 1, nl + 1 + size));
		at = nl + 1 + size + 1;
	}
	return content;
}

/** An in-memory repository (unit tests): `{ 'src/lib/a.ts': 'source', … }`. */
export const memRepo = (map) => ({ files: Object.keys(map), read: (p) => map[p] });

// ───────────── parsing

const blank = (t) => t.replace(/[^\n]/g, ' ');
/** After one of these characters (or keywords) a `/` starts a regular expression, not a division. */
const REGEX_AFTER = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|in|of|delete|void|throw|new|yield|await|else|do))\s*$/;

/**
 * Blanks out comments with spaces, keeping every offset and newline. Strings, template literals and regular expressions are
 * skipped over, so a `/*` or `//` inside them (a glob such as '../lib/themes/*.css', a URL) is not taken for a comment. With
 * `templates`, the contents of template literals are blanked too (code samples in docs pages are not imports). `css`: only block
 * comments and strings. `strings`: the contents of quoted strings are blanked too. `open`: an array that gets a note for each
 * string, template literal or regular expression still open at the end of the text. A misread literal (a regex taken for a
 * division) swallows the code after it, imports included: a caller that cannot afford that treats the file as unresolved.
 */
export function blankComments(s, { templates = false, css = false, strings = false, open = [] } = {}) {
	const n = s.length;
	let out = '';
	let i = 0;
	const unclosed = (kind, at) => open.push(`${kind} opened at line ${s.slice(0, at).split('\n').length} is never closed`);
	/** The end of the template literal whose opening backtick is at `at` (its `${…}` expressions may hold strings and templates). */
	const templateEnd = (at) => {
		let j = at + 1;
		while (j < n && s[j] !== '`') {
			if (s[j] === '\\') { j += 2; continue; }
			if (s[j] === '$' && s[j + 1] === '{') {
				j += 2;
				for (let depth = 1; j < n && depth; ) {
					const c = s[j];
					if (c === '{') depth++;
					else if (c === '}') depth--;
					else if (c === '`') { j = templateEnd(j); continue; }
					else if (c === "'" || c === '"') { j = stringEnd(j); continue; }
					j++;
				}
				continue;
			}
			j++;
		}
		if (j >= n) unclosed('a template literal', at);
		return Math.min(j + 1, n);
	};
	const stringEnd = (at) => {
		let j = at + 1;
		while (j < n && s[j] !== s[at] && s[j] !== '\n') j += s[j] === '\\' ? 2 : 1;
		// a quoted string cannot span lines (in JS or CSS): one that reaches a newline or the end was misread
		if (j >= n || s[j] === '\n') unclosed('a string', at);
		return Math.min(j + 1, n);
	};
	while (i < n) {
		const c = s[i];
		const d = s[i + 1];
		if (c === '/' && d === '*') {
			const e = s.indexOf('*/', i + 2);
			const j = e < 0 ? n : e + 2;
			out += blank(s.slice(i, j));
			i = j;
		} else if (!css && c === '/' && d === '/') {
			const e = s.indexOf('\n', i);
			const j = e < 0 ? n : e;
			out += blank(s.slice(i, j));
			i = j;
		} else if (c === "'" || c === '"') {
			const j = stringEnd(i);
			const closed = j - i > 1 && s[j - 1] === c;
			out += strings ? c + blank(s.slice(i + 1, closed ? j - 1 : j)) + (closed ? c : '') : s.slice(i, j);
			i = j;
		} else if (!css && c === '`') {
			const j = templateEnd(i);
			out += templates ? '`' + blank(s.slice(i + 1, j - 1)) + (j - i > 1 ? '`' : '') : s.slice(i, j);
			i = j;
		} else if (!css && c === '/' && d !== '/' && d !== '*') {
			// after `(`, `=`, `return`…: a regex. After `)` or `]` (`if (s) /`/.test(s)`, `a[i] / 2`) it is one only when a method
			// or property is read straight off it (`/…/g.test(`); a misread either way is caught as a literal left open
			const after = REGEX_AFTER.test(out.slice(-12));
			const maybe = after || /[)\]]\s*$/.test(out.slice(-12));
			let j = i + 1;
			let cls = false;
			while (maybe && j < n && s[j] !== '\n' && (cls || s[j] !== '/')) {
				if (s[j] === '\\') j++;
				else if (s[j] === '[') cls = true;
				else if (s[j] === ']') cls = false;
				j++;
			}
			if (!maybe || s[j] !== '/') { out += c; i++; continue; } // not a regex after all
			j++;
			while (j < n && /[a-z]/i.test(s[j])) j++;
			if (!after && !/^\s*\.\s*[\w$]/.test(s.slice(j, j + 20))) { out += c; i++; continue; } // a division
			out += s.slice(i, j);
			i = j;
		} else {
			out += c;
			i++;
		}
	}
	return out;
}

function parseClause(c) {
	c = blankComments(c).trim();
	const out = { def: null, ns: null, names: [] };
	const brace = /\{([^}]*)\}/.exec(c);
	if (brace)
		for (let part of brace[1].split(',')) {
			part = part.trim();
			// `type X`: erased at runtime, no dependency
			if (!part || /^type\s/.test(part)) continue;
			const [imported, local] = part.split(/\s+as\s+/).map((s) => s.trim());
			out.names.push({ imported, local: local ?? imported });
		}
	let rest = c.replace(/\{[^}]*\}/, ' ');
	const ns = /\*\s*as\s+([\w$]+)/.exec(rest);
	if (ns) { out.ns = ns[1]; rest = rest.replace(ns[0], ' '); }
	const def = /^[\s,]*([\w$]+)/.exec(rest);
	if (def) out.def = def[1];
	return out;
}

/**
 * The code an import scan looks at: comments and template literal contents blanked (code samples such as a docs page's
 * `import … from './data.remote'` are not imports); of a .svelte file only its script and style blocks (markup holds no imports, and
 * its text may hold stray quotes and backticks).
 */
function codeOf(src, file, open) {
	if (file.endsWith('.css')) return blankComments(src, { css: true, open });
	if (!file.endsWith('.svelte')) return blankComments(src, { templates: true, open });
	// attribute values may hold `>` (`generics="T extends Record<string, any>"`)
	return [...src.matchAll(/<(script|style)\b(?:[^>"']|"[^"]*"|'[^']*')*>([\s\S]*?)<\/\1>/g)].map((m) => blankComments(m[2], { templates: m[1] === 'script', css: m[1] === 'style', open })).join('\n');
}

/** The imports, re-exports and other module references of one source file (regex scan over comment-free code, no AST). */
export function scan(src, file = '') {
	const open = []; // literals left open at the end: the scanner misread the file, its imports may be lost
	src = codeOf(src, file, open);
	const imports = []; // { spec, clause }   (clause null: side effect / dynamic)
	const reexports = []; // { spec, star: bool, names: [{ imported, exported }] }
	const refs = []; // { spec } (new URL, css @import)
	const globs = []; // patterns
	let m;
	const importRe = /^[ \t]*import\s+([^'";]*?)\s*from\s*['"]([^'"\n]+)['"]/gm;
	// `import type …` is erased at runtime (type errors are svelte-check's job, in the check job)
	while ((m = importRe.exec(src))) if (!/^type\s/.test(m[1])) imports.push({ spec: m[2], clause: parseClause(m[1]) });
	const sideRe = /^[ \t]*import\s*['"]([^'"\n]+)['"]/gm;
	while ((m = sideRe.exec(src))) imports.push({ spec: m[1], clause: null });
	// import('…'); an import() of anything but a plain string (a template, a variable) is one the selection cannot follow
	const dynamic = [];
	// found where string contents are blanked (an `import(` in a message or a code sample is not one), read from the code
	const bare = blankComments(src, { strings: true });
	const dynRe = /(?<![\w$.])import\s*\(/g;
	const litRe = /\s*(['"])([^'"\n]+)\1\s*[,)]/y;
	while ((m = dynRe.exec(bare))) {
		litRe.lastIndex = m.index + m[0].length;
		const lit = litRe.exec(src);
		if (lit) imports.push({ spec: lit[2], clause: null });
		else dynamic.push(src.slice(m.index, m.index + 40).replace(/\s+/g, ' '));
	}
	const reRe = /^[ \t]*export\s+(type\s+)?(\*(?:\s+as\s+[\w$]+)?|\{[^}]*\})\s*from\s*['"]([^'"\n]+)['"]/gm;
	const typeNames = new Set(); // names a module re-exports as types only: no runtime dependency
	while ((m = reRe.exec(src))) {
		for (const part of m[2].replace(/[{}]/g, '').split(',')) {
			const t = part.trim().replace(/^type\s+/, '');
			if (m[1] || /^\s*type\s/.test(part)) typeNames.add(t.split(/\s+as\s+/).pop().trim());
		}
		if (m[1]) continue; // `export type { … } from`: erased at runtime
		m = [m[0], m[2], m[3]];
		if (m[1].startsWith('*')) {
			const as = /as\s+([\w$]+)/.exec(m[1]);
			reexports.push({ spec: m[2], star: !as, names: as ? [{ imported: '*', exported: as[1] }] : [] });
		} else {
			const c = parseClause(m[1]);
			reexports.push({ spec: m[2], star: false, names: c.names.map((n) => ({ imported: n.imported, exported: n.local })) });
		}
	}
	const urlRe = /new URL\(\s*['"]([^'"\n]+)['"]\s*,\s*import\.meta\.url/g;
	while ((m = urlRe.exec(src))) refs.push({ spec: m[1], optional: true });
	const cssRe = /@import\s+(?:url\()?\s*['"]([^'"\n]+)['"]/g;
	while ((m = cssRe.exec(src))) refs.push({ spec: m[1] });
	const globRe = /import\.meta\.glob(?:<[^>]*>)?\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g;
	while ((m = globRe.exec(src))) for (const q of m[1].matchAll(/['"]([^'"]+)['"]/g)) globs.push(q[1]);
	for (const t of src.matchAll(/^[ \t]*export\s+(?:declare\s+)?(?:type|interface)\s+([\w$]+)/gm)) typeNames.add(t[1]);
	return { imports, reexports, refs, globs, typeNames, dynamic, open };
}

/** A Vite glob as a regular expression over repository paths: `*`, `?`, `**` (any depth) and `{a,b}` alternatives (nestable). */
export function globToRe(p) {
	let re = '';
	let depth = 0;
	for (let i = 0; i < p.length; i++) {
		const c = p[i];
		if (c === '*' && p[i + 1] === '*' && p[i + 2] === '/') { re += '(?:.*/)?'; i += 2; }
		else if (c === '*' && p[i + 1] === '*') { re += '.*'; i++; }
		else if (c === '*') re += '[^/]*';
		else if (c === '?') re += '[^/]';
		else if (c === '{') { re += '(?:'; depth++; }
		else if (c === '}' && depth) { re += ')'; depth--; }
		else if (c === ',' && depth) re += '|';
		else re += c.replace(/[.+^$()|[\]\\{}]/g, '\\$&');
	}
	// an unbalanced `{`: no pattern the selection understands, so no file (and a full run)
	return depth ? /(?!)/ : new RegExp('^' + re + '$');
}

// ───────────── resolution and the graph

export function analyse(repo) {
	const fileSet = new Set(repo.files);
	const pkgDirs = {};
	for (const f of repo.files) {
		const m = /^packages\/([^/]+)\/package\.json$/.exec(f);
		if (m) try { const n = JSON.parse(repo.read(f)).name; if (n) pkgDirs[n] = `packages/${m[1]}`; } catch { /* not a package */ }
	}
	// a checkout with packages but without their package.json in the list (unit tests): name them after the vite aliases
	for (const f of repo.files) {
		const m = /^packages\/([^/]+)\/src\/lib\//.exec(f);
		if (m && !Object.values(pkgDirs).includes(`packages/${m[1]}`)) pkgDirs[`@ruckc/truss-${m[1]}`] ??= `packages/${m[1]}`;
	}
	const tryFile = (p) => {
		p = posix.normalize(p);
		const c = [p, `${p}.ts`, `${p}.js`, `${p}.svelte`, `${p}/index.ts`, `${p}/index.js`];
		if (p.endsWith('.js')) c.push(`${p.slice(0, -3)}.ts`);
		return c.find((x) => fileSet.has(x)) ?? null;
	};
	const libRoot = (from) => /^packages\/[^/]+\/src\/lib(?=\/)/.exec(from)?.[0] ?? 'src/lib';
	/** @returns {{ local: boolean, file: string | null }} local: a specifier that must resolve to a file of this repository */
	function resolve(spec, from) {
		spec = spec.replace(/\?.*$/, '');
		let m;
		if (spec.startsWith('.')) return { local: true, file: tryFile(posix.join(posix.dirname(from), spec)) };
		if ((m = /^#lib(\/.*)?$/.exec(spec))) return { local: true, file: tryFile(`src/lib${m[1] ?? '/index.ts'}`) };
		if ((m = /^\$lib(\/.*)?$/.exec(spec))) return { local: true, file: tryFile(`${libRoot(from)}${m[1] ?? '/index.ts'}`) };
		if (spec === '@ruckc/truss-ui/styles.css') return { local: true, file: tryFile('src/lib/styles/index.css') };
		if ((m = /^@ruckc\/truss-ui\/(tokens|fonts|base)\.css$/.exec(spec))) return { local: true, file: tryFile(`src/lib/styles/${m[1]}.css`) };
		if ((m = /^(@ruckc\/truss-[\w-]+)(\/.*)?$/.exec(spec))) {
			const lib = m[1] === '@ruckc/truss-ui' ? 'src/lib' : pkgDirs[m[1]] && `${pkgDirs[m[1]]}/src/lib`;
			return { local: true, file: lib ? tryFile(`${lib}${m[2] ?? '/index.ts'}`) : null };
		}
		return { local: false, file: null };
	}

	/** file → { src, scan, bindings: Map(local → { file, imported }), reexports: Map(exported → { file, imported }), stars: [file], direct: Set(file) } */
	const mods = new Map();
	const unresolved = [];
	const modOf = (file) => {
		if (mods.has(file)) return mods.get(file);
		const src = repo.read(file);
		if (src == null || !/\.(ts|js|mjs|svelte|css)$/.test(file)) { mods.set(file, null); return null; }
		const s = scan(src, file);
		const info = { src, bindings: new Map(), reexports: new Map(), stars: [], direct: new Set(), typeNames: s.typeNames };
		mods.set(file, info);
		const res = (spec, optional) => {
			// `${…}`: a computed specifier; ./$types: SvelteKit's generated route types (type-only)
			if (spec.includes('${') || /(^|\/)\$types$/.test(spec)) return null;
			const r = resolve(spec, file);
			if (r.local && !r.file && !optional) unresolved.push(`${file}: ${spec}`);
			return r.file;
		};
		for (const { spec, clause } of s.imports) {
			const t = res(spec);
			if (!t) continue;
			if (!clause) { info.direct.add(t); continue; }
			if (clause.def) info.bindings.set(clause.def, { file: t, imported: 'default' });
			if (clause.ns) info.bindings.set(clause.ns, { file: t, imported: '*' });
			for (const n of clause.names) info.bindings.set(n.local, { file: t, imported: n.imported });
			if (!clause.def && !clause.ns && !clause.names.length) info.direct.add(t);
		}
		for (const r of s.reexports) {
			const t = res(r.spec);
			if (!t) continue;
			if (r.star) info.stars.push(t);
			for (const n of r.names) info.reexports.set(n.exported, { file: t, imported: n.imported });
		}
		for (const r of s.refs) { const t = res(r.spec, r.optional); if (t) info.direct.add(t); }
		for (const g of s.globs) {
			// an exclusion only narrows the other patterns; a dependency's files are not this repository's
			if (g.startsWith('!') || /(^|\/)node_modules\//.test(g)) continue;
			const base = g.startsWith('/') ? g.slice(1) : posix.join(posix.dirname(file), g);
			const re = globToRe(posix.normalize(base));
			const hits = repo.files.filter((f) => re.test(f));
			// a glob that matches nothing is one the selection does not understand (or a typo): run everything
			if (!hits.length) unresolved.push(`${file}: import.meta.glob('${g}') matches no file`);
			for (const f of hits) info.direct.add(f);
		}
		// a spec's import() runs in the browser page (page.evaluate), by URL: the spec's own selection handles it
		info.dynamic = s.dynamic;
		for (const o of s.open) unresolved.push(`${file}: ${o} (the scanner misread it; its imports may be lost)`);
		if (!SPEC.test(file)) for (const d of s.dynamic) unresolved.push(`${file}: ${d}… (a dynamic import of a computed specifier)`);
		return info;
	};

	/** The files a name exported by `file` comes from: through explicit re-exports, else the file itself. */
	function exportOf(file, name, seen = new Set()) {
		const info = modOf(file);
		const key = `${file}#${name}`;
		if (!info || seen.has(key)) return [file];
		seen.add(key);
		const r = info.reexports.get(name);
		if (!r) return info.typeNames.has(name) ? [] : [file];
		if (r.imported === 'default' || r.imported === '*') return [r.file];
		return exportOf(r.file, r.imported, seen);
	}

	/** What a binding brings in, given the text that uses it (for a namespace: only the members used, when all uses are `NS.member`). */
	function bindingTargets(local, b, text) {
		if (b.imported === '*') {
			const uses = [...text.matchAll(new RegExp(`(?<![\\w$.])${local.replace(/\$/g, '\\$')}(?![\\w$])(\\s*\\.\\s*([\\w$]+))?`, 'g'))];
			if (uses.some((u) => !u[2])) return [b.file];
			return [...new Set(uses.flatMap((u) => exportOf(b.file, u[2])))];
		}
		if (b.imported === 'default') return [b.file];
		return exportOf(b.file, b.imported);
	}

	/**
	 * A named import of a helper from a harness module (`import { places } from './components'`): what that helper uses, not the whole
	 * module (components.ts imports every component, so depending on it would impact everything). null for any other binding.
	 */
	const harnessDecls = new Map();
	function harnessHelper(b) {
		if (!/^src\/harness\/[^/]+\.ts$/.test(b.file) || b.imported === '*' || b.imported === 'default') return null;
		if (!harnessDecls.has(b.file)) harnessDecls.set(b.file, segment(repo.read(b.file) ?? '', '\0').decls);
		const decls = harnessDecls.get(b.file);
		if (!decls.has(b.imported)) return null;
		return [...textDeps({ modOf, bindingTargets }, b.file, decls.get(b.imported), decls)];
	}

	/** Forward edges of a file. */
	const edgeCache = new Map();
	function edges(file) {
		if (edgeCache.has(file)) return edgeCache.get(file);
		const info = modOf(file);
		const out = new Set();
		if (info) {
			for (const d of info.direct) out.add(d);
			// the import statements themselves would count as uses of a namespace: scan the text without them
			const body = info.src.replace(/^[ \t]*import\s+[^'";]*?\s*from\s*['"][^'"\n]+['"]/gm, '');
			for (const [local, b] of info.bindings) for (const t of harnessHelper(b) ?? bindingTargets(local, b, body)) out.add(t);
			for (const [, r] of info.reexports) for (const t of r.imported === 'default' || r.imported === '*' ? [r.file] : exportOf(r.file, r.imported)) out.add(t);
			for (const s of info.stars) out.add(s);
		}
		out.delete(file);
		edgeCache.set(file, out);
		return out;
	}

	const graphFiles = repo.files.filter((f) => GRAPH.test(f) || SPEC.test(f));
	const reverse = new Map();
	for (const f of graphFiles) for (const t of edges(f)) { if (!reverse.has(t)) reverse.set(t, new Set()); reverse.get(t).add(f); }

	return { repo, fileSet, resolve, modOf, exportOf, edges, reverse, bindingTargets, unresolved, graphFiles };
}

/** Every file a seed reaches through the reverse graph, with the seed that reached it first. */
export function impactedFiles(g, seeds) {
	const via = new Map();
	const queue = [];
	for (const s of seeds) if (!via.has(s)) { via.set(s, s); queue.push(s); }
	while (queue.length) {
		const f = queue.shift();
		for (const d of g.reverse.get(f) ?? []) if (!via.has(d)) { via.set(d, via.get(f)); queue.push(d); }
	}
	return via;
}

/** The names a barrel re-exports and where from, as strings to compare (for a changed barrel). */
function reexportMap(src) {
	const map = new Map();
	for (const r of scan(src).reexports) {
		if (r.star) map.set(`* ${r.spec}`, r.spec);
		for (const n of r.names) map.set(n.exported, `${r.spec}#${n.imported}`);
	}
	return map;
}

// ───────────── the harness: builders, library keys, routes

/**
 * Splits a harness module (components.ts, specs.ts, french.ts) into its import statements, top-level declarations, the entries of the
 * object `export const <objName> = {` (one tab of indentation per key) and everything else.
 */
export function segment(src, objName) {
	const imports = [];
	const decls = new Map();
	let entries = null;
	const rest = [];
	let mode = null;
	let cur = null;
	let buf = '';
	let bad = null;
	const objStart = new RegExp(`^export const ${objName}\\b.*\\{\\s*$`);
	for (const line of src.split('\n')) {
		if (mode === 'object') {
			if (/^\};?\s*$/.test(line)) { mode = null; rest.push(line); continue; }
			const m = /^\t(?:'([^']+)'|"([^"]+)"|([\w$]+))\s*:/.exec(line);
			if (m) { cur = m[1] ?? m[2] ?? m[3]; entries.set(cur, ''); }
			// anything else at the entries' indentation (a shorthand `Baz,`, a spread `...shared,`, a computed `[k]:`) or less is a
			// shape this split cannot attribute to one entry: the caller runs everything
			else if (!(line.trim() === '' || /^\t(?:[\t ]|\/\/|\/\*|\*|[}\])])/.test(line))) bad ??= line.trim();
			if (cur != null) entries.set(cur, entries.get(cur) + line + '\n');
			else rest.push(line);
			continue;
		}
		if (mode === 'import') {
			buf += line + '\n';
			if (/['"];?\s*$/.test(line)) { imports.push(buf); mode = null; }
			continue;
		}
		if (/^import\b/.test(line)) {
			buf = line + '\n';
			if (/['"];?\s*$/.test(line)) imports.push(buf);
			else mode = 'import';
			continue;
		}
		if (objStart.test(line)) { mode = 'object'; entries = new Map(); cur = null; rest.push(line); continue; }
		const d = /^(?:export\s+)?(?:const|let|var|function|async\s+function|class|type|interface)\s+([\w$]+)/.exec(line);
		if (d) { cur = d[1]; mode = 'decl'; decls.set(cur, (decls.get(cur) ?? '') + line + '\n'); continue; }
		if (mode === 'decl' && (line === '' || /^[\s})\]]/.test(line))) { decls.set(cur, decls.get(cur) + line + '\n'); continue; }
		mode = null;
		rest.push(line);
	}
	return { imports, decls, entries: bad == null ? entries : null, bad, rest: norm(rest.join('\n')) };
}

/** Text compared for a change: comments, whitespace and a trailing comma do not count. */
const norm = (s) => (s == null ? s : blankComments(s).replace(/\s+/g, ' ').replace(/,\s*$/, '').trim());
const refers = (text, id) => new RegExp(`(?<![\\w$])${id.replace(/\$/g, '\\$')}(?![\\w$])`).test(text);

/** local name → what it is bound to, for a module's runtime imports; side-effect imports as one string. */
function importSigs(statements) {
	const map = new Map();
	const side = [];
	for (const st of statements) {
		const s = scan(st);
		if (!s.imports.length && !/^import\s+type\s/.test(st)) side.push(norm(st));
		for (const { spec, clause } of s.imports) {
			if (!clause) { side.push(spec); continue; }
			if (clause.def) map.set(clause.def, `${spec}#default`);
			if (clause.ns) map.set(clause.ns, `${spec}#*`);
			for (const n of clause.names) map.set(n.local, `${spec}#${n.imported}`);
		}
	}
	return { map, side: side.sort().join('|') };
}

/**
 * What changed in a harness module between two versions, per entry of its object (a builder, a component's spec, a component's French
 * labels): an entry counts as changed when its own text changed or it uses an import or top-level declaration that changed.
 * @returns {Set<string> | null} the changed entry names, or null when something else changed (run everything)
 */
export function changedEntries(base, head, objName) {
	if (base == null || head == null) return null;
	const a = segment(base, objName);
	const b = segment(head, objName);
	if (!a.entries || !b.entries || a.rest !== b.rest) return null;
	const ia = importSigs(a.imports);
	const ib = importSigs(b.imports);
	if (ia.side !== ib.side) return null;
	const ids = new Set();
	for (const k of new Set([...ia.map.keys(), ...ib.map.keys()])) if (ia.map.get(k) !== ib.map.get(k)) ids.add(k);
	for (const k of new Set([...a.decls.keys(), ...b.decls.keys()])) if (norm(a.decls.get(k)) !== norm(b.decls.get(k))) ids.add(k);
	// a declaration that uses a changed one changed too
	for (let grew = true; grew; ) {
		grew = false;
		for (const [k, t] of b.decls) if (!ids.has(k) && [...ids].some((id) => refers(t, id))) { ids.add(k); grew = true; }
	}
	const keys = new Set();
	for (const k of new Set([...a.entries.keys(), ...b.entries.keys()])) {
		const t = b.entries.get(k);
		if (norm(a.entries.get(k)) !== norm(t) || (t != null && [...ids].some((id) => refers(t, id)))) keys.add(k);
	}
	keys.ids = ids;
	return keys;
}

/** The harness modules a change is narrowed for, entry by entry, instead of running everything. */
export const KEYED = { [COMPONENTS]: 'builders', [SPECS_TS]: 'specs', [FRENCH]: 'FR' };

/** The files a piece of a module's text uses: its imported bindings (namespace members resolved) and, recursively, its top-level helpers. */
function textDeps(g, file, text, decls, seen = new Set()) {
	const info = g.modOf(file);
	const out = new Set();
	const ids = new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? []);
	for (const id of ids) {
		const b = info.bindings.get(id);
		if (b) for (const t of g.bindingTargets(id, b, text)) out.add(t);
		else if (decls.has(id) && !seen.has(id)) { seen.add(id); for (const t of textDeps(g, file, decls.get(id), decls, seen)) out.add(t); }
	}
	return out;
}

/** The text of a builder entry plus every top-level helper it uses, recursively. */
function withHelpers(text, decls, seen = new Set()) {
	let out = text;
	for (const id of new Set(text.match(/[A-Za-z_$][\w$]*/g) ?? []))
		if (decls.has(id) && !seen.has(id)) { seen.add(id); out += withHelpers(decls.get(id), decls, seen); }
	return out;
}

/** builder name → { deps: files its entry in components.ts uses, text: its entry and helpers }. */
export function builderDeps(g) {
	const src = g.repo.read(COMPONENTS);
	if (src == null) return null;
	const { entries, decls } = segment(src, 'builders');
	if (!entries) return null;
	const out = new Map();
	for (const [name, text] of entries) out.set(name, { deps: textDeps(g, COMPONENTS, text, decls), text: withHelpers(text, decls) });
	return out;
}

/** The component names the matrix specs loop over (keys of `specs` in src/harness/specs.ts). */
export function specKeys(repo) {
	const src = repo.read(SPECS_TS);
	return new Set(src ? segment(src, 'specs').entries?.keys() ?? [] : []);
}

/** `__h.lib.<key>` and `__h.api.<key>` → files, from the harness page's `lib: { … }` / `api: { … }` and its imports. */
export function harnessKeys(g) {
	const info = g.modOf(HARNESS_PAGE);
	const out = new Map();
	if (!info) return out;
	for (const obj of ['lib', 'api']) {
		const m = new RegExp(`\\b${obj}:\\s*\\{([^}]*)\\}`).exec(info.src);
		for (const key of m?.[1].split(',').map((s) => s.trim()).filter(Boolean) ?? []) {
			const [k, v] = key.split(':').map((s) => s.trim());
			const b = info.bindings.get(v ?? k);
			out.set(k, b ? (b.imported === '*' ? [b.file] : g.exportOf(b.file, b.imported === 'default' ? 'default' : b.imported)) : [HARNESS_PAGE]);
		}
	}
	// modules attached later: `import('…').then((m) => { … __h.lib.<key> = m; })`
	for (const m of info.src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)\.then\(\(\s*(\w+)\s*\)\s*=>[^;]*?\.lib\.(\w+)\s*=\s*\2\b/g)) {
		const t = g.resolve(m[1], HARNESS_PAGE).file;
		if (t) out.set(m[3], [t]);
	}
	return out;
}

/** URL path → the route files that render it (the page and every layout above it). */
export function routeTable(repo) {
	const dirs = new Map();
	for (const f of repo.files) {
		const m = /^src\/routes\/(.*?)\/?(\+[^/]+)$/.exec(f);
		if (!m) continue;
		const dir = m[1];
		if (!dirs.has(dir)) dirs.set(dir, []);
		dirs.get(dir).push(f);
	}
	const routes = [];
	for (const [dir, files] of dirs) {
		if (!files.some((f) => /\/\+page\.[^/]+$/.test(f))) continue;
		const segs = dir.split('/').filter((s) => s && !/^\(.*\)$/.test(s));
		const chain = [];
		const parts = dir ? dir.split('/') : [];
		for (let i = 0; i <= parts.length; i++) {
			const d = parts.slice(0, i).join('/');
			for (const f of dirs.get(d) ?? []) if (i === parts.length || /\/\+layout\.[^/]+$/.test(f)) chain.push(f);
		}
		routes.push({ dir, segs, files: chain });
	}
	return routes;
}

export function matchRoute(routes, path) {
	const param = (s) => /^\[.*\]$/.test(s);
	const rest = (s) => /^\[\.\.\./.test(s);
	if (path.endsWith('*')) {
		// a path cut at `${` is a prefix: every route below it, the last piece possibly part of a segment
		const parts = path.slice(1, -1).split('/');
		const last = parts.pop();
		return routes.filter((r) => {
			for (let i = 0; i < parts.length; i++) {
				const s = r.segs[i];
				if (s === undefined) return false;
				if (rest(s)) return true;
				if (!param(s) && s !== parts[i]) return false;
			}
			const s = r.segs[parts.length];
			if (!last) return true;
			return s !== undefined && (param(s) || s.startsWith(last));
		});
	}
	const segs = path.split('/').filter(Boolean);
	return routes.filter((r) => {
		if (r.segs.some((s) => /^\[\.\.\./.test(s))) return true; // a rest route takes anything below its prefix
		return r.segs.length === segs.length && r.segs.every((s, i) => /^\[.*\]$/.test(s) || s === segs[i]);
	});
}

/** Paths the spec visits: string literals that look like a local URL (`/__ssr`, `${base}/__csp/`, `/docs/icon/`). */
function visitedPaths(src) {
	const out = new Set();
	for (const m of src.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
		let v = m[1] ?? m[2] ?? m[3];
		v = v.replace(/^(\$\{[^}]*\})+/, '').replace(/^https?:\/\/localhost(:[^/]*)?/, '');
		if (!v.startsWith('/') || v.startsWith('//')) continue;
		const cut = /^[^?#]*\$\{/.test(v); // `/docs/${slug}`: every route under `/docs/`
		v = v.split(/[?#]|\$\{/)[0];
		if (!/^\/[\w\-./[\]]*$/.test(v)) continue;
		if (cut) out.add(v + '*');
		else if (v.length > 1) out.add(v);
	}
	return out;
}

// ───────────── the selection

const analysed = new WeakMap();
const isMatrixSpec = (src) => /Object\.(keys|entries)\(\s*specs\s*\)|__h\.names\b|\.names\(\)/.test(src);

/**
 * @param {{ changed: string[] | null, repo?: object, readBase?: (file: string) => string | undefined, fullReason?: string }} o
 *   changed: changed files (repo-relative), or null when the diff could not be computed; readBase: a file's content at the base.
 */
export function select({ changed, repo, readBase = () => undefined, fullReason }) {
	repo ??= diskRepo(fileURLToPath(new URL('..', import.meta.url)));
	const allSpecs = repo.files.filter((f) => SPEC.test(f)).sort();
	const result = (o) => ({ full: false, reason: '', changed: changed ?? [], total: allSpecs.length, specs: [], only: null, components: [], ...o, shards: shardsFor(o) });
	const full = (reason) => result({ full: true, reason, specs: allSpecs.map((file) => ({ file, reasons: ['full run'] })) });
	if (fullReason) return full(fullReason);
	if (changed == null) return full('the changed files could not be computed');

	const fullHits = [];
	const unknown = [];
	const seeds = [];
	const changedSpecs = new Set();
	const harnessChanged = [];
	for (const f of changed) {
		const [kind, x] = classify(f);
		if (kind === 'full') fullHits.push(`${f} (${x})`);
		else if (kind === 'unknown') unknown.push(f);
		else if (kind === 'spec') changedSpecs.add(x);
		else if (kind === 'graph') seeds.push(f);
		else if (kind === 'harness') harnessChanged.push(f);
	}
	if (fullHits.length) return full(`global change: ${fullHits.slice(0, 5).join(', ')}${fullHits.length > 5 ? ` and ${fullHits.length - 5} more` : ''}`);
	if (unknown.length) return full(`files this script does not classify (fail safe): ${unknown.slice(0, 5).join(', ')}`);
	const sourceChanged = seeds.length;
	// only documentation, unit tests and the like: no browser spec can see it (not even the ones that always run)
	if (!sourceChanged && !harnessChanged.length && !changedSpecs.size) return result({ reason: 'no change a browser spec can see', only: [] });

	// the graph depends only on the tree: analyse a repository once (the unit tests select many changes against one tree)
	if (!analysed.has(repo)) analysed.set(repo, analyse(repo));
	const g = analysed.get(repo);
	if (g.unresolved.length) return full(`imports the selection cannot resolve (fail safe): ${g.unresolved.slice(0, 5).join(', ')}`);
	const builders = builderDeps(g);
	if (!builders || !builders.size) {
		const bad = segment(repo.read(COMPONENTS) ?? '', 'builders').bad;
		return full(bad ? `${COMPONENTS}: a builders line the selection cannot attribute to one component (${bad.slice(0, 60)})` : `no harness builders found in ${COMPONENTS}`);
	}
	const keys = harnessKeys(g);
	const routes = routeTable(repo);
	// the matrix specs' component list (MATRIX_ONLY) comes from specs.ts: a line in it the selection cannot attribute to one
	// component (`...more,`) leaves that list unknown, changed or not
	const specsBad = segment(repo.read(SPECS_TS) ?? '', 'specs').bad;
	if (specsBad) return full(`${SPECS_TS}: a specs line the selection cannot attribute to one component (${specsBad.slice(0, 60)})`);
	const matrixNames = specKeys(repo);

	// a changed barrel: the files behind the names whose re-export changed are changed too
	for (const f of [...seeds]) {
		const head = repo.read(f);
		const base = readBase(f);
		if (head == null && base == null) continue;
		const a = reexportMap(base ?? '');
		const b = reexportMap(head ?? '');
		if (!a.size && !b.size) continue;
		for (const name of new Set([...a.keys(), ...b.keys()])) {
			if (a.get(name) === b.get(name)) continue;
			for (const side of [base, head]) {
				if (side == null) continue;
				const r = scan(side).reexports.find((x) => x.names.some((n) => n.exported === name) || `* ${x.spec}` === name);
				const t = r && g.resolve(r.spec, f).file;
				if (t) { seeds.push(t); const n = r.names.find((x) => x.exported === name); if (n && n.imported !== 'default' && n.imported !== '*') seeds.push(...g.exportOf(t, n.imported)); }
			}
		}
	}

	// components.ts, specs.ts, french.ts: only the entries that changed (and what uses a changed helper or import); a file that imports a
	// changed helper from one of them (`import { places } from './components'`) is changed too
	const keyed = [];
	for (const f of harnessChanged) {
		const entries = changedEntries(readBase(f), repo.read(f), KEYED[f]);
		if (entries == null) return full(`${f} changed outside its per-component entries (or has no base version)`);
		keyed.push([f, entries]);
		for (const user of g.graphFiles) for (const [, b] of g.modOf(user)?.bindings ?? []) if (b.file === f && (b.imported === '*' || entries.ids.has(b.imported) || (b.imported === KEYED[f] && entries.size))) seeds.push(user);
	}

	const via = impactedFiles(g, seeds.filter((s) => g.fileSet.has(s)));
	/** builder name → why it is impacted */
	const impactedBuilders = new Map();
	for (const [name, { deps }] of builders) for (const d of deps) if (via.has(d)) { impactedBuilders.set(name, `impacted by ${via.get(d)}`); break; }

	const frKeys = new Set();
	for (const [f, entries] of keyed) {
		for (const k of entries) {
			if (f === COMPONENTS) impactedBuilders.set(k, 'its harness builder changed');
			else if (f === SPECS_TS) { if (!impactedBuilders.has(k)) impactedBuilders.set(k, 'its option matrix in specs.ts changed'); }
			else frKeys.add(k);
		}
	}
	/** The changed French labels a text uses (`FR[…]` when it indexes FR dynamically). */
	const frHit = (text) => (/\bFR\s*\[/.test(text) ? 'FR[…]' : [...frKeys].map((k) => `FR.${k}`).find((k) => new RegExp(`\\bFR\\s*\\.\\s*${k.slice(3)}(?![\\w$])`).test(text)));
	if (frKeys.size) for (const [name, { text }] of builders) { const k = frHit(text); if (k && !impactedBuilders.has(name)) impactedBuilders.set(name, `its French labels ${k} changed`); }

	let selected = [];
	let matrixChanged = false;
	const matrixSpecs = new Set();
	for (const file of allSpecs) {
		const src = repo.read(file) ?? '';
		const reasons = [];
		if (changedSpecs.has(file)) reasons.push('changed');
		// a spec that lists a directory: of the source tree (`'packages/markdown/src'`), it depends on every file in it; of its own fixtures
		// or snapshots (global, or the spec's own files), on nothing more; of anything else, it always runs
		const dirFiles = [];
		if (/readdirSync/.test(src)) {
			const dirs = [...src.matchAll(/'([\w\-./]+)'|"([\w\-./]+)"/g)].map((m) => (m[1] ?? m[2]).replace(/\/$/, '')).filter((d) => d.includes('/') && repo.files.some((f) => f.startsWith(`${d}/`)));
			for (const d of dirs) dirFiles.push(...repo.files.filter((f) => f.startsWith(`${d}/`)));
			const own = /['"`]\.?\/?(fixtures|__screenshots__)\b|['"]fixtures\//.test(src);
			if (!dirs.length && !own) reasons.push('always runs: reads a directory');
			const hit = dirFiles.find((f) => changed.includes(f));
			if (hit) reasons.push(`reads ${hit}, which changed`);
		}
		// components it mounts
		const names = new Set();
		for (const m of src.matchAll(/'([\w$]+)'|"([\w$]+)"|`([\w$]+)`|[{,(]\s*([\w$]+)\s*:/g)) { const n = m[1] ?? m[2] ?? m[3] ?? m[4]; if (builders.has(n)) names.add(n); }
		for (const n of names) if (impactedBuilders.has(n)) reasons.push(`mounts ${n} (${impactedBuilders.get(n)})`);
		if (frKeys.size && /harness\/french['"]/.test(src)) { const k = frHit(src); if (k) reasons.push(`uses the French labels ${k}, which changed`); }
		const matrix = isMatrixSpec(src);
		if (matrix) {
			matrixSpecs.add(file);
			if (changedSpecs.has(file)) matrixChanged = true;
			const hit = [...impactedBuilders.keys()].filter((n) => matrixNames.has(n));
			if (hit.length) reasons.push(`matrix spec: runs for the ${hit.length} impacted component${hit.length > 1 ? 's' : ''} (MATRIX_ONLY)`);
		}
		// library modules through h.lib / __h.api
		const libKeys = new Set();
		for (const m of src.matchAll(/\b(?:lib|api)\s*\.\s*([\w$]+)/g)) libKeys.add(m[1]);
		for (const m of src.matchAll(/'([\w$]+)(?:\.[\w$]*)?'|"([\w$]+)(?:\.[\w$]*)?"|`([\w$]+)(?:\.|`)/g)) { const k = m[1] ?? m[2] ?? m[3]; if (keys.has(k)) libKeys.add(k); }
		const unknownKeys = [...src.matchAll(/__h\.(?:lib|api)\.([\w$]+)/g)].map((m) => m[1]).filter((k) => !keys.has(k));
		if (unknownKeys.length) reasons.push(`always runs: unknown harness library key ${unknownKeys[0]}`);
		const known = [...libKeys].filter((k) => keys.has(k));
		const dynamicLib = /lib\s*\[\s*(?!['"])/.test(src) || /\.lib\s*(?:<[^>]*>)?\(\s*(?!['"`])/.test(src);
		if (dynamicLib && !known.length) reasons.push('always runs: dynamic h.lib access with no module named');
		for (const k of known) { const hit = keys.get(k).find((f) => via.has(f)); if (hit) reasons.push(`uses h.lib/api ${k} (impacted by ${via.get(hit)})`); }
		// routes it visits
		const paths = [...visitedPaths(src)].filter((p) => !/^\/__harness\/?$/.test(p));
		const routeFiles = new Set();
		for (const p of paths) for (const r of matchRoute(routes, p)) for (const f of r.files) routeFiles.add(f);
		for (const f of routeFiles) if (via.has(f)) { reasons.push(`visits a route built from ${f} (impacted by ${via.get(f)})`); break; }
		// what it imports or reads from the source tree
		const own = [...g.edges(file)].filter((f) => classify(f)[0] === 'graph');
		// modules the page imports by URL (`import(/* @vite-ignore */ '/src/lib/viewport.ts')` in page.evaluate)
		const urls = [...src.matchAll(/['"`]\/((?:src|packages)\/[\w\-./]+)['"`]/g)].map((m) => g.resolve(`./${m[1]}`, 'x').file).filter(Boolean);
		own.push(...urls);
		for (const f of own) if (via.has(f)) { reasons.push(`imports ${f} (impacted by ${via.get(f)})`); break; }
		// a module URL it builds (`/src/lib/${name}.ts`, '/src/lib/' + name) could be any module: like a computed import()
		const builtUrl = /`\/(?:src|packages)\/[^`]*\$\{|['"]\/(?:src|packages)\/[^'"\n]*['"]\s*\+/.test(src);
		if (builtUrl) reasons.push('always runs: builds a source module URL at run time');
		else if (g.modOf(file)?.dynamic?.length && !urls.length) reasons.push('always runs: a dynamic import() of a computed specifier with no source URL named');
		if (!names.size && !matrix && !known.length && !routeFiles.size && !own.length && !dirFiles.length && !reasons.length) reasons.push('always runs: no component, route or library module found');
		if (reasons.length) selected.push({ file, reasons });
	}

	let only = [...impactedBuilders.keys()].filter((n) => matrixNames.has(n)).sort();
	if (matrixChanged) only = null;
	// MATRIX_ONLY with no component filters out every test of a matrix spec, and Playwright fails on a file with none ("No tests
	// found"): a matrix spec selected for another reason (a library module it imports) has nothing to run
	if (only && !only.length) selected = selected.filter((s) => !matrixSpecs.has(s.file));
	const nSrc = sourceChanged + harnessChanged.length;
	const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
	return result({
		reason: nSrc || changedSpecs.size ? `${plural(nSrc, 'source file')} and ${plural(changedSpecs.size, 'spec')} changed` : 'no change a browser spec can see',
		specs: selected,
		only,
		components: [...impactedBuilders].map(([name, why]) => ({ name, why })).sort((a, b) => a.name.localeCompare(b.name))
	});
}

/**
 * The command-line filter for one spec. Playwright takes each argument as a regular expression searched in the absolute path:
 * `tests/card.spec.ts` would also run `tests/x-card.spec.ts` (and its `.` matches any character). Escaped and anchored, it names
 * one file.
 */
export const specPattern = (file) => `/${file.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`;

export function shardsFor(r) {
	const n = r.specs?.length ?? 0;
	if (!n) return [];
	const total = r.full || n >= ONE_SHARD_BELOW ? MAX_SHARDS : 1;
	return Array.from({ length: total }, (_, i) => i + 1);
}

// ───────────── reporting and the command line

export function summary(r) {
	const lines = [`## Browser test selection (#365)`, ''];
	if (r.full) lines.push(`**Full run** (${r.specs.length} specs, ${r.shards.length} shards): ${r.reason}`);
	else if (!r.specs.length) lines.push(`**No browser spec can be affected**: the browser tests are skipped (${r.reason}).`);
	else lines.push(`**${r.specs.length} of ${r.total} specs** on ${r.shards.length} shard${r.shards.length > 1 ? 's' : ''}: ${r.reason}.`);
	if (!r.full) {
		lines.push('', 'The per-file coverage gate (`--min-file 95`) runs only on full runs (main): coverage is reported without it here.');
		lines.push('', `Matrix specs (matrix, axe-matrix) narrowed by MATRIX_ONLY to: ${r.only == null ? 'every component (a matrix spec changed)' : r.only.length ? r.only.join(', ') : 'none'}`);
		if (r.components.length) lines.push('', `<details><summary>${r.components.length} impacted harness component${r.components.length === 1 ? '' : 's'}</summary>`, '', ...r.components.map((c) => `- ${c.name}: ${c.why}`), '', '</details>');
		if (r.specs.length) lines.push('', `<details><summary>Selected specs and why</summary>`, '', ...r.specs.map((s) => `- \`${s.file}\`: ${s.reasons.join('; ')}`), '', '</details>');
		if (r.changed.length) lines.push('', `<details><summary>${r.changed.length} changed file${r.changed.length === 1 ? '' : 's'}</summary>`, '', ...r.changed.map((f) => `- ${f}`), '', '</details>');
	}
	return lines.join('\n') + '\n';
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

function main(argv) {
	const arg = (n) => { const i = argv.indexOf(`--${n}`); return i > -1 ? argv[i + 1] : undefined; };
	let changed = null;
	let readBase;
	let base;
	const fullReason = arg('full');
	// another branch than the checkout, read from git (dry runs); the default reads the working tree
	const head = arg('head') ?? 'HEAD';
	if (!fullReason) {
		const files = arg('files');
		base = arg('base') ?? 'origin/main';
		try {
			const mb = git('merge-base', base, head).trim();
			changed = git('diff', '--name-only', '--no-renames', mb, head).split('\n').filter(Boolean);
			readBase = (f) => { try { return git('show', `${mb}:${f}`); } catch { return undefined; } };
		} catch (e) {
			if (!files) process.stderr.write(`impacted-tests: no diff against ${base}: ${String(e.stderr || e.message).trim()}\n`);
		}
		// an explicit list replaces the diff (the base, when there is one, still gives a changed barrel or harness file its old version)
		if (files) changed = readFileSync(files === '-' ? 0 : files, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
	}
	const r = select({ changed, readBase, fullReason, repo: head === 'HEAD' ? undefined : gitRepo(head) });
	if (argv.includes('--json')) process.stdout.write(JSON.stringify(r, null, 2) + '\n');
	else {
		process.stdout.write(`full: ${r.full}\nreason: ${r.reason}\nspecs (${r.specs.length}, ${r.shards.length} shard(s)):\n`);
		for (const s of r.specs) process.stdout.write(`  ${s.file}${r.full ? '' : `  <- ${s.reasons.join('; ')}`}\n`);
		process.stdout.write(`only: ${r.full ? '(full)' : r.only == null ? '(every component)' : r.only.join(',') || '(none)'}\n`);
	}
	if (argv.includes('--github')) {
		const out = process.env.GITHUB_OUTPUT;
		const lines = [
			`full=${r.full}`,
			`run=${r.specs.length > 0}`,
			// a full run passes no file list: Playwright runs everything exactly as before
			`specs=${r.full ? '' : r.specs.map((s) => specPattern(s.file)).join(' ')}`,
			`count=${r.specs.length}`,
			// with no spec the test job is skipped (run=false); its matrix still gets a value, an empty one fails the workflow
			`shards=${JSON.stringify(r.shards.length ? r.shards : [1])}`,
			`shard-total=${r.shards.length || 1}`,
			`only=${r.full || r.only == null ? '' : r.only.join(',') || '__none__'}`
		];
		if (out) appendFileSync(out, lines.join('\n') + '\n');
		else process.stdout.write(lines.join('\n') + '\n');
		if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary(r));
	}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
