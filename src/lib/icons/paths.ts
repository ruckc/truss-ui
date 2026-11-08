/**
 * Geometric 16×16 glyphs: 1.5px stroke, square caps, mitered joins (Blueprint-style, data-oriented).
 * Rendered at 16 or 20px from the same viewBox so strokes stay crisp.
 */
const dot = (cx: number) => `<circle cx="${cx}" cy="8" r="1" fill="currentColor" stroke="none"/>`;

export const icons = {
	'chevron-down': '<path d="M3.5 6l4.5 4.5L12.5 6"/>',
	'chevron-up': '<path d="M3.5 10L8 5.5l4.5 4.5"/>',
	'chevron-left': '<path d="M10 3.5L5.5 8l4.5 4.5"/>',
	'chevron-right': '<path d="M6 3.5L10.5 8 6 12.5"/>',
	'caret-down': '<path d="M4 6h8L8 10.5z" fill="currentColor"/>',
	'chevrons-left': '<path d="M8 3.5L3.5 8 8 12.5M12.5 3.5L8 8l4.5 4.5"/>',
	'chevrons-right': '<path d="M8 3.5L12.5 8 8 12.5M3.5 3.5L8 8l-4.5 4.5"/>',
	calendar: '<rect x="2.5" y="3.5" width="11" height="10"/><path d="M2.5 6.5h11M5.5 2v3M10.5 2v3"/>',
	clock: '<circle cx="8" cy="8" r="6"/><path d="M8 4.5V8l2.5 1.5"/>',
	expand: '<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>',
	edit: '<path d="M10.5 2.5l3 3-8 8H2.5v-3z"/>',
	upload: '<path d="M8 11V3M4.5 6.5L8 3l3.5 3.5M2.5 13.5h11"/>',
	file: '<path d="M3.5 1.5h6l3 3v10h-9z"/><path d="M9.5 1.5v3h3"/>',
	folder: '<path d="M1.5 3.5h5l1.5 2h6.5v8h-13z"/>',
	menu: '<path d="M2 4h12M2 8h12M2 12h12"/>',
	home: '<path d="M2 8l6-5.5L14 8M3.5 7v6.5h9V7"/>',
	user: '<circle cx="8" cy="5.5" r="2.75"/><path d="M2.5 14c0-3 2.5-4.5 5.5-4.5s5.5 1.5 5.5 4.5"/>',
	trash: '<path d="M2.5 4h11M6 4V2h4v2M4 4l.75 9.5h6.5L12 4"/>',
	copy: '<rect x="5.5" y="5.5" width="8" height="8"/><path d="M10.5 5.5v-3h-8v8h3"/>',
	dropper: '<path d="M10 2.5l3.5 3.5-2 2-3.5-3.5zM8 4.5l-5.5 5.5v3.5H6l5.5-5.5"/>',
	search: '<circle cx="7" cy="7" r="4.25"/><path d="M10.2 10.2L14 14"/>',
	cross: '<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>',
	tick: '<path d="M3 8.5l3.5 3.5L13 4.5"/>',
	plus: '<path d="M8 3v10M3 8h10"/>',
	minus: '<path d="M3 8h10"/>',
	info: '<circle cx="8" cy="8" r="6"/><path d="M8 7.25v4.25M8 4.75v.5"/>',
	warning: '<path d="M8 2l6.5 11.5h-13z"/><path d="M8 6.5v3.25M8 11.75v.25"/>',
	error: '<circle cx="8" cy="8" r="6"/><path d="M5.75 5.75l4.5 4.5M10.25 5.75l-4.5 4.5"/>',
	success: '<circle cx="8" cy="8" r="6"/><path d="M5 8.25l2 2 3.75-4"/>',
	'sort-asc': '<path d="M8 13V3M4 7l4-4 4 4"/>',
	'sort-desc': '<path d="M8 3v10M4 9l4 4 4-4"/>',
	filter: '<path d="M2 3h12L9.5 8.5V13l-3-1.5V8.5z"/>',
	more: dot(3.5) + dot(8) + dot(12.5),
	download: '<path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11"/>',
	'external-link': '<path d="M6.5 3.5H3v9.5h9.5V9.5M9 2.5h4.5V7M13.5 2.5L7 9"/>',
	'arrow-right': '<path d="M2.5 8h11M9 3.5L13.5 8 9 12.5"/>',
	lock: '<rect x="3" y="7" width="10" height="7"/><path d="M5 7V5a3 3 0 016 0v2"/>',
	'cloud-off': '<path d="M5 4.2A4.5 4.5 0 003.5 12.5H11M13.3 11.1A3 3 0 0012.4 5.2 4.5 4.5 0 008.5 3.5M2.5 2.5l11 11"/>',
	mail: '<rect x="2" y="3.5" width="12" height="9"/><path d="M2.5 4.25l5.5 5 5.5-5"/>',
	github: '<path fill="currentColor" stroke="none" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>',
	refresh: '<path d="M13 8a5 5 0 11-1.5-3.55M13 2.5v3h-3"/>',
	cog: '<path d="M6.61 3.46L6.76 1.62L9.24 1.62L9.39 3.46L10.23 3.81L11.63 2.61L13.39 4.37L12.19 5.77L12.54 6.61L14.38 6.76L14.38 9.24L12.54 9.39L12.19 10.23L13.39 11.63L11.63 13.39L10.23 12.19L9.39 12.54L9.24 14.38L6.76 14.38L6.61 12.54L5.77 12.19L4.37 13.39L2.61 11.63L3.81 10.23L3.46 9.39L1.62 9.24L1.62 6.76L3.46 6.61L3.81 5.77L2.61 4.37L4.37 2.61L5.77 3.81z"/><circle cx="8" cy="8" r="2"/>',
	sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>',
	moon: '<path d="M13.5 9.5A6 6 0 116.5 2.5a5 5 0 007 7z"/>',
	monitor: '<rect x="2" y="2.5" width="12" height="8.5"/><path d="M8 11v2.5M5 13.5h6"/>',
	chat: '<path d="M2.5 2.5h11v8h-5L5 13.5v-3H2.5z"/>',
	'sign-out': '<path d="M6.5 2.5h-4v11h4M6.5 8h7M10 4.5L13.5 8 10 11.5"/>',
	'sign-in': '<path d="M9.5 2.5h4v11h-4M9.5 8h-7M6 4.5L2.5 8 6 11.5"/>'
} as const;

export type IconName = keyof typeof icons;

/**
 * A custom icon: `path` is the inner SVG markup (same format as the values of {@link icons}), drawn on a
 * 16x16 grid unless `viewBox` says otherwise. The markup is injected with `{@html}`, so sanitising
 * anything that is not a trusted literal is the consumer's responsibility.
 */
export type IconDef = { path: string; viewBox?: string };
