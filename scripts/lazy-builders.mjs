/**
 * Vite plugin (#362): src/harness/components.ts cut up per component, so a docs page loads the builder of the component it shows and not
 * every one (Monaco, OpenLayers, PDF.js and 60 harness components included). components.ts stays one hand-written file: nothing moves.
 *
 *   src/harness/components.ts?lazy           `builders`: component name → () => Promise<Builder>
 *   src/harness/components.ts?builder=Button `builder`: that entry of `builders`, with only the imports and helpers it uses
 *
 * The pieces come from `segment`, the split the test selection already relies on (scripts/impacted-tests.mjs). The harness page and the
 * tests keep importing the whole module.
 */
import { readFileSync } from 'node:fs';
import { blankComments, segment } from './impacted-tests.mjs';

const ID = /[\\/]src[\\/]harness[\\/]components\.ts\?(?:(lazy)|builder=([\w$]+))$/;
const idents = (text) => new Set(blankComments(text, { strings: true }).match(/[A-Za-z_$][\w$]*/g) ?? []);

/** The module for `?lazy`. */
export function lazyModule(src) {
	const names = [...parts(src).entries.keys()];
	return `export const builders = {\n${names.map((n) => `\t${JSON.stringify(n)}: () => import(${JSON.stringify(`./components.ts?builder=${n}`)}).then((m) => m.builder)`).join(',\n')}\n};\n`;
}

/** The module for `?builder=<name>`: the entry, the top-level declarations it reaches and the import statements those use. */
export function builderModule(src, name) {
	const { imports, decls, entries, rest } = parts(src);
	if (!entries.has(name)) throw new Error(`src/harness/components.ts has no builder for ${name}`);
	// statements between the declarations (a `registerProvider` call) belong to every piece
	const setup = rest.replace(/export const builders\b[^{]*\{\s*\};?/, '').trim();
	const used = new Set();
	const queue = [entries.get(name), setup];
	for (let text; (text = queue.pop()) !== undefined; )
		for (const id of idents(text)) {
			if (used.has(id)) continue;
			used.add(id);
			if (decls.has(id)) queue.push(decls.get(id));
		}
	return [
		...imports.filter((s) => !/\bfrom\b/.test(s) || [...idents(s)].some((id) => used.has(id) && !KEYWORDS.has(id))),
		...[...decls].filter(([id]) => used.has(id)).map(([, text]) => text),
		setup,
		`export const builder = ({\n${entries.get(name).trimEnd()}\n})[${JSON.stringify(name)}];`
	].join('\n');
}
const KEYWORDS = new Set(['import', 'from', 'as', 'type', 'default']);

function parts(src) {
	const s = segment(src, 'builders');
	if (!s.entries) throw new Error(`src/harness/components.ts: cannot split the builders object at "${s.bad ?? 'export const builders'}" (one entry per line, \`\\tName: …\`)`);
	return s;
}

/** @returns {import('vite').Plugin} */
export function lazyBuilders() {
	return {
		name: 'truss-lazy-builders',
		enforce: 'pre',
		load(id) {
			const m = ID.exec(id);
			if (!m) return null;
			const src = readFileSync(id.replace(/\?.*$/, ''), 'utf8');
			return m[1] ? lazyModule(src) : builderModule(src, m[2]);
		}
	};
}
