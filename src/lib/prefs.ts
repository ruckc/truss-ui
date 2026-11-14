/**
 * Persisted theme and density. `Shell persistPrefs` uses these; they are exported for apps that manage the
 * attributes themselves. Every storage access is guarded, so private modes, blocked storage and the server are fine.
 */

export type ThemePref = 'system' | 'light' | 'dark';
export type DensityPref = 'compact' | 'default' | 'comfortable';
export type Prefs = { theme?: ThemePref; density?: DensityPref };

/** The localStorage key used when none is given. */
export const PREFS_KEY = 'truss:prefs';

const THEMES: readonly string[] = ['system', 'light', 'dark'];
const DENSITIES: readonly string[] = ['compact', 'default', 'comfortable'];

/** Reads the saved preferences. Unknown or malformed values are dropped; returns `{}` on the server or without storage. */
export function readPrefs(key: string = PREFS_KEY): Prefs {
	try {
		const raw: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
		if (!raw || typeof raw !== 'object') return {};
		const { theme, density } = raw as Record<string, unknown>;
		const out: Prefs = {};
		if (typeof theme === 'string' && THEMES.includes(theme)) out.theme = theme as ThemePref;
		if (typeof density === 'string' && DENSITIES.includes(density)) out.density = density as DensityPref;
		return out;
	} catch {
		return {};
	}
}

/** Merges `prefs` into what is saved. Returns whether it was written (false when storage is unavailable). */
export function writePrefs(prefs: Prefs, key: string = PREFS_KEY): boolean {
	try {
		localStorage.setItem(key, JSON.stringify({ ...readPrefs(key), ...prefs }));
		return true;
	} catch {
		return false;
	}
}

/** Applies preferences to `<html>`: `data-theme` (removed for `'system'`) and `data-density`. Does nothing on the server. */
export function applyPrefs(prefs: Prefs): void {
	if (typeof document === 'undefined') return;
	const root = document.documentElement;
	if (prefs.theme === 'system') delete root.dataset.theme;
	else if (prefs.theme) root.dataset.theme = prefs.theme;
	if (prefs.density) root.dataset.density = prefs.density;
}

/** Reads the saved preferences and applies them to `<html>`; returns them. The same job the init script does before first paint. */
export function restorePrefs(key: string = PREFS_KEY): Prefs {
	const prefs = readPrefs(key);
	applyPrefs(prefs);
	return prefs;
}

/**
 * Source of a tiny synchronous script that applies the saved theme and density before first paint (no flash).
 * It is a plain string for your server to place in `<head>`, so the library never injects markup: with SvelteKit,
 * substitute it in `transformPageChunk` of a `handle` hook (see the Utilities docs), or paste the output into `app.html`.
 */
export function prefsInitScript(key: string = PREFS_KEY): string {
	return `(function(){try{var p=JSON.parse(localStorage.getItem(${JSON.stringify(key)})||'null')||{},r=document.documentElement;if(p.theme==='light'||p.theme==='dark')r.dataset.theme=p.theme;if(p.density==='compact'||p.density==='default'||p.density==='comfortable')r.dataset.density=p.density}catch(e){}})()`;
}
