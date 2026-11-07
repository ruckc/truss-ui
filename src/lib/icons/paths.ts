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
	'external-link': '<path d="M6.5 3.5h-4v10h10v-4M9 2.5h4.5V7M13.5 2.5L7 9"/>',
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
	refresh: '<path d="M13 8a5 5 0 11-1.5-3.55M13 2.5v3h-3"/>',
	cog: '<circle cx="8" cy="8" r="2.25"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"/>'
} as const;

export type IconName = keyof typeof icons;
