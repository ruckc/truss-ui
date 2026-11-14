/**
 * Named icon registry: register icons once and a plain string resolves anywhere an `IconSource` is accepted
 * (`icon="dataset"`), so names coming from an API need no wrapping. Registered names win over built-in glyphs of the same name.
 * Registering is reactive: icons already on screen update when a name is (re)registered.
 */
import { icons, type IconDef } from './paths.js';

const defs = new Map<string, IconDef>();
const aliases = new Map<string, string>();
let version = $state(0);

/** Registers icons by name. A later registration of the same name replaces the earlier one. */
export function registerIcons(map: Record<string, IconDef>): void {
	for (const [name, def] of Object.entries(map)) defs.set(name, def);
	version++;
}

/** Registers alternative names: `{ table: 'dataset' }` makes `icon="table"` resolve like `icon="dataset"` (a registered or built-in name). Aliases chain. */
export function registerIconAliases(map: Record<string, string>): void {
	for (const [alias, target] of Object.entries(map)) aliases.set(alias, target);
	version++;
}

/** Removes registered icons and aliases by name (built-in glyphs are untouched). */
export function unregisterIcons(...names: string[]): void {
	for (const n of names) { defs.delete(n); aliases.delete(n); }
	version++;
}

/**
 * Resolves a name to a definition: registered icons (following aliases) first, then the built-in glyphs.
 * An unknown name gives an empty definition, so the icon keeps its box but draws nothing.
 */
export function resolveIcon(name: string): IconDef {
	void version;
	const seen = new Set<string>();
	let n: string | undefined = name;
	while (n !== undefined && !seen.has(n)) {
		const d = defs.get(n);
		if (d) return d;
		const builtin = (icons as Record<string, string | undefined>)[n];
		if (builtin !== undefined) return { path: builtin };
		seen.add(n);
		n = aliases.get(n);
	}
	return { path: '' };
}
