/**
 * The docs site loads every theme stylesheet the package ships (src/lib/themes/*.css, fonts included) so the theme switcher and the
 * Themes page can preview each one. Each stylesheet is scoped to its own data-truss-theme value, so loading them all changes nothing
 * until one is selected. New themes appear here (and in the switcher) by adding their file.
 */
const sheets = import.meta.glob('../lib/themes/*.css', { eager: true });

/** Theme names, classic first. */
export const docThemes: string[] = Object.keys(sheets)
	.map((p) => p.match(/([a-z0-9-]+)\.css$/)?.[1] ?? '')
	.filter((n) => n && !n.endsWith('-fonts'))
	.sort((a, b) => (a === 'classic' ? -1 : b === 'classic' ? 1 : a.localeCompare(b)));

/** "tactile" → "Tactile" for the switcher. */
export const themeLabel = (n: string) => n.charAt(0).toUpperCase() + n.slice(1).replace(/-/g, ' ');
