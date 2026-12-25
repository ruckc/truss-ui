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
	'folder-plus': '<path d="M1.5 3.5h5l1.5 2h6.5v8h-13z"/><path d="M8 8v4M6 10h4"/>',
	'file-plus': '<path d="M3.5 1.5h6l3 3v10h-9z"/><path d="M9.5 1.5v3h3"/><path d="M8 8v4.5M5.75 10.25h4.5"/>',
	book: '<path d="M3 2.5h8.5A1.5 1.5 0 0113 4v9.5H4.5A1.5 1.5 0 013 12zM3 12a1.5 1.5 0 011.5-1.5H13"/>',
	cart: '<path d="M1.5 2.5h2l1.5 7.5h7l1.5-5H4.25"/><circle cx="6" cy="13" r="1"/><circle cx="11" cy="13" r="1"/>',
	'cart-plus': '<path d="M1.5 2.5h2l1.5 7.5h7l1.5-5H4.25"/><path d="M8.5 6v3M7 7.5h3"/><circle cx="6" cy="13" r="1"/><circle cx="11" cy="13" r="1"/>',
	'checkbox-multiple': '<path d="M5.5 5.5v-3h8v8h-3"/><rect x="2.5" y="5.5" width="8" height="8"/><path d="M4.5 9.5l1.75 1.75L8.5 8"/>',
	/* the same glyph under the name a multi-select toggle reaches for */
	select: '<path d="M5.5 5.5v-3h8v8h-3"/><rect x="2.5" y="5.5" width="8" height="8"/><path d="M4.5 9.5l1.75 1.75L8.5 8"/>',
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
	ban: '<circle cx="8" cy="8" r="6"/><path d="M3.75 12.25l8.5-8.5"/>',
	success: '<circle cx="8" cy="8" r="6"/><path d="M5 8.25l2 2 3.75-4"/>',
	'sort-asc': '<path d="M8 13V3M4 7l4-4 4 4"/>',
	'sort-desc': '<path d="M8 3v10M4 9l4 4 4-4"/>',
	filter: '<path d="M2 3h12L9.5 8.5V13l-3-1.5V8.5z"/>',
	more: dot(3.5) + dot(8) + dot(12.5),
	download: '<path d="M8 2v8M4.5 6.5L8 10l3.5-3.5M2.5 13.5h11"/>',
	'external-link': '<path d="M6.5 3.5H3v9.5h9.5V9.5M9 2.5h4.5V7M13.5 2.5L7 9"/>',
	'arrow-right': '<path d="M2.5 8h11M9 3.5L13.5 8 9 12.5"/>',
	lock: '<rect x="3" y="7" width="10" height="7"/><path d="M5 7V5a3 3 0 016 0v2"/>',
	'cloud-off': '<path d="M5 4.2A4.5 4.5 0 003.5 12.5H11M12.5 11.1A2.75 2.75 0 0011.9 5.4 4.5 4.5 0 008.5 3.5M2.5 2.5l11 11"/>',
	mail: '<rect x="2" y="3.5" width="12" height="9"/><path d="M2.5 4.25l5.5 5 5.5-5"/>',
	github: '<path fill="currentColor" stroke="none" d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/>',
	refresh: '<path d="M13 8a5 5 0 11-1.5-3.55M13 2.5v3h-3"/>',
	cog: '<path d="M6.61 3.46L6.76 1.62L9.24 1.62L9.39 3.46L10.23 3.81L11.63 2.61L13.39 4.37L12.19 5.77L12.54 6.61L14.38 6.76L14.38 9.24L12.54 9.39L12.19 10.23L13.39 11.63L11.63 13.39L10.23 12.19L9.39 12.54L9.24 14.38L6.76 14.38L6.61 12.54L5.77 12.19L4.37 13.39L2.61 11.63L3.81 10.23L3.46 9.39L1.62 9.24L1.62 6.76L3.46 6.61L3.81 5.77L2.61 4.37L4.37 2.61L5.77 3.81z"/><circle cx="8" cy="8" r="2"/>',
	sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.5V3M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M12.6 3.4l-1.1 1.1M4.5 11.5l-1.1 1.1"/>',
	moon: '<path d="M13.5 9.5A6 6 0 116.5 2.5a5 5 0 007 7z"/>',
	monitor: '<rect x="2" y="2.5" width="12" height="8.5"/><path d="M8 11v2.5M5 13.5h6"/>',
	chat: '<path d="M2.5 2.5h11v8h-5L5 13.5v-3H2.5z"/>',
	'sign-out': '<path d="M6.5 2.5h-4v11h4M6.5 8h7M10 4.5L13.5 8 10 11.5"/>',
	'sign-in': '<path d="M9.5 2.5h4v11h-4M9.5 8h-7M6 4.5L2.5 8 6 11.5"/>',
	'arrow-left': '<path d="M13.5 8h-11M7 3.5L2.5 8 7 12.5"/>',
	'arrow-up': '<path d="M8 13.5v-11M3.5 7L8 2.5 12.5 7"/>',
	'arrow-down': '<path d="M8 2.5v11M3.5 9L8 13.5 12.5 9"/>',
	'chevrons-up': '<path d="M3.5 8L8 3.5 12.5 8M3.5 12.5L8 8l4.5 4.5"/>',
	'chevrons-down': '<path d="M3.5 8L8 12.5 12.5 8M3.5 3.5L8 8l4.5-4.5"/>',
	eye: '<path d="M1.5 8Q8 1 14.5 8Q8 15 1.5 8z"/><circle cx="8" cy="8" r="2"/>',
	'eye-off': '<path d="M1.5 8Q8 1 14.5 8Q8 15 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 2.5l11 11"/>',
	help: '<circle cx="8" cy="8" r="6"/><path d="M6 6.5a2 2 0 114 0c0 1.5-2 1.5-2 3M8 11.5v.5"/>',
	bell: '<path d="M3.5 11.5h9M4.5 11.5V7a3.5 3.5 0 017 0v4.5M6.5 13.75h3"/>',
	undo: '<path d="M4 6.5h5.5a3.5 3.5 0 010 7H5M6.5 3.5L3.5 6.5l3 3"/>',
	redo: '<path d="M12 6.5H6.5a3.5 3.5 0 000 7H11M9.5 3.5l3 3-3 3"/>',
	history: '<path d="M3 8a5 5 0 101.5-3.55M3 2.5v3h3M8 5.5V8l2 1.5"/>',
	save: '<path d="M2.5 2.5h9l2 2v9h-11z"/><path d="M5 2.5v3.5h5V2.5M4.5 13.5v-4h7v4"/>',
	link: '<path d="M6.5 9.5l3-3M7 4.5l1-1a2.5 2.5 0 013.5 3.5l-1 1M9 11.5l-1 1a2.5 2.5 0 01-3.5-3.5l1-1"/>',
	share: '<circle cx="12" cy="3.75" r="1.75"/><circle cx="4" cy="8" r="1.75"/><circle cx="12" cy="12.25" r="1.75"/><path d="M5.6 7.1l4.8-2.5M5.6 8.9l4.8 2.5"/>',
	send: '<path d="M14 2L2 7l5 2 2 5z"/><path d="M7 9l7-7"/>',
	paperclip: '<path d="M12 7.5L7.5 12A2.5 2.5 0 014 8.5l5-5a1.75 1.75 0 012.5 2.5l-5 5a.75.75 0 01-1-1L10 6"/>',
	print: '<path d="M4.5 5.5v-3h7v3M4.5 11.5h-2v-6h11v6h-2"/><path d="M4.5 9.5h7v4h-7z"/>',
	play: '<path d="M4.5 2.5l8 5.5-8 5.5z"/>',
	pause: '<rect x="4" y="3" width="3" height="10"/><rect x="9" y="3" width="3" height="10"/>',
	'skip-back': '<path d="M12.5 3l-7 5 7 5z"/><path d="M3.5 3v10"/>',
	'skip-forward': '<path d="M3.5 3l7 5-7 5z"/><path d="M12.5 3v10"/>',
	'volume': '<path d="M2.5 6v4h2.5L8.5 13V3L5 6z"/><path d="M11 5.5a3.5 3.5 0 010 5M12.5 3.5a6 6 0 010 9"/>',
	'volume-off': '<path d="M2.5 6v4h2.5L8.5 13V3L5 6z"/><path d="M11 6l3.5 4M14.5 6L11 10"/>',
	captions: '<rect x="1.5" y="3.5" width="13" height="9"/><path d="M7 7.25a1.5 1.5 0 100 1.5M12 7.25a1.5 1.5 0 100 1.5"/>',
	'zoom-in': '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5l3.5 3.5M5 7h4M7 5v4"/>',
	'zoom-out': '<circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5l3.5 3.5M5 7h4"/>',
	crop: '<path d="M4.5 1.5v10h10M1.5 4.5h10v10"/>',
	stop: '<rect x="3.5" y="3.5" width="9" height="9"/>',
	star: '<path d="M8 2.2L9.59 6.42L14.09 6.62L10.57 9.43L11.76 13.78L8 11.3L4.24 13.78L5.43 9.43L1.91 6.62L6.41 6.42z"/>',
	bookmark: '<path d="M4 2.5h8v11L8 10.5 4 13.5z"/>',
	pin: '<path d="M6 2.5h4M7 2.5v4L4.5 9h7L9 6.5v-4M8 9v5"/>',
	tag: '<path d="M2.5 2.5H8l5.5 5.5-5.5 5.5L2.5 8z"/><circle cx="5.5" cy="5.5" r=".75"/>',
	archive: '<path d="M2 3.5h12v3H2zM3 6.5v7h10v-7M6.5 9h3"/>',
	inbox: '<path d="M2.5 9.5l2-6h7l2 6v4h-11zM2.5 9.5h3.5l.5 1.5h3l.5-1.5h3.5"/>',
	grid: '<rect x="2.5" y="2.5" width="4.5" height="4.5"/><rect x="9" y="2.5" width="4.5" height="4.5"/><rect x="2.5" y="9" width="4.5" height="4.5"/><rect x="9" y="9" width="4.5" height="4.5"/>',
	list: '<path d="M6.5 4H14M6.5 8H14M6.5 12H14"/><circle cx="3.25" cy="4" r="1" fill="currentColor" stroke="none"/><circle cx="3.25" cy="8" r="1" fill="currentColor" stroke="none"/><circle cx="3.25" cy="12" r="1" fill="currentColor" stroke="none"/>',
	columns: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6.25 2.5v11M9.75 2.5v11"/>',
	sidebar: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M6 2.5v11"/>',
	minimize: '<path d="M6 2.5V6H2.5M10 2.5V6h3.5M10 13.5V10h3.5M6 13.5V10H2.5"/>',
	grip: '<g fill="currentColor" stroke="none"><circle cx="6" cy="4" r="1.1"/><circle cx="10" cy="4" r="1.1"/><circle cx="6" cy="8" r="1.1"/><circle cx="10" cy="8" r="1.1"/><circle cx="6" cy="12" r="1.1"/><circle cx="10" cy="12" r="1.1"/></g>',
	users: '<circle cx="6" cy="5.5" r="2.25"/><path d="M1.5 13.5c0-2.5 1.75-4 4.5-4s4.5 1.5 4.5 4M10.5 3.5a2.25 2.25 0 010 4.25M12 9.75c1.5.5 2.5 1.75 2.5 3.75"/>',
	image: '<rect x="2" y="2.5" width="12" height="11"/><circle cx="5.5" cy="6" r="1"/><path d="M2.5 11l3.5-3.5 3 3 1.5-1.5 3 3"/>',
	globe: '<circle cx="8" cy="8" r="6"/><ellipse cx="8" cy="8" rx="2.5" ry="6"/><path d="M2 8h12"/>',
	'map-pin': '<path d="M8 13.5S3.5 9.5 3.5 6.25a4.5 4.5 0 019 0C12.5 9.5 8 13.5 8 13.5z"/><circle cx="8" cy="6.25" r="1.5"/>',
	phone: '<path d="M2.5 2.5h3.5l1.5 3.5-2 1.5c.75 1.75 2 3 3.5 3.5l1.5-2 3.5 1.5v3.5h-1.5C7 14 2.5 9 2.5 4z"/>',
	database: '<ellipse cx="8" cy="4" rx="5.5" ry="2"/><path d="M2.5 4v8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V4M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2"/>',
	table: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M2.5 6.5h11M2.5 10h11M7 6.5v7"/>',
	code: '<path d="M5.5 4l-4 4 4 4M10.5 4l4 4-4 4"/>',
	terminal: '<rect x="1.5" y="2.5" width="13" height="11"/><path d="M4.5 6l2.5 2-2.5 2M8.5 10.5h3"/>',
	chart: '<path d="M2.5 2.5v11h11M5.5 11V8M8.5 11V5M11.5 11V7"/>',
	key: '<circle cx="4.75" cy="11.25" r="2.5"/><path d="M6.5 9.5l7-7M11 5l2 2"/>',
	shield: '<path d="M8 2L13.5 4v4c0 3-2.5 5-5.5 6.5C5 13 2.5 11 2.5 8V4z"/>',
	zap: '<path d="M9 1.5L3.5 9h4L7 14.5 12.5 7h-4z"/>',
	sparkles: '<path d="M6.5 3.5Q7 8.5 11.5 9Q7 9.5 6.5 14.5Q6 9.5 1.5 9Q6 8.5 6.5 3.5z"/><path d="M12 1.5Q12.25 3.75 14.5 4Q12.25 4.25 12 6.5Q11.75 4.25 9.5 4Q11.75 3.75 12 1.5z"/>',
	'thumbs-up': '<path d="M5.5 7L8 2L9.5 2.5L10 4.5L9.5 7L13.5 7L14 7.5L13 13.5L12 14L5.5 14"/><rect x="2.5" y="7" width="3" height="7"/>',
	'thumbs-down': '<path d="M5.5 9L8 14L9.5 13.5L10 11.5L9.5 9L13.5 9L14 8.5L13 2.5L12 2L5.5 2"/><rect x="2.5" y="2" width="3" height="7"/>',
	layers: '<path d="M8 2.5l6 3.25-6 3.25-6-3.25zM2 8.5l6 3.25 6-3.25M2 11.25l6 3.25 6-3.25"/>',
	locate: '<circle cx="8" cy="8" r="4"/><path d="M8 1.5V4M8 12v2.5M1.5 8H4M12 8h2.5"/><circle cx="8" cy="8" r="1" fill="currentColor" stroke="none"/>',
	compass: '<circle cx="8" cy="8" r="6"/><path d="M10.5 5.5L9 9 5.5 10.5 7 7z"/>',
	install: '<rect x="3.5" y="1.5" width="9" height="13"/><path d="M8 4.5v5M5.75 7.5L8 9.75l2.25-2.25M6.5 12.25h3"/>',
	'cloud-download': '<path d="M4.5 11H4a3 3 0 01-.2-6A4.5 4.5 0 0112.6 6 2.5 2.5 0 0112 11h-.5M8 7.5v6M5.75 11.25L8 13.5l2.25-2.25"/>'
} as const;

export type IconName = keyof typeof icons;

/**
 * A custom icon: `path` is the inner SVG markup (same format as the values of {@link icons}), drawn on a
 * 16x16 grid unless `viewBox` says otherwise. The markup is injected with `{@html}`, so sanitising
 * anything that is not a trusted literal is the consumer's responsibility.
 */
export type IconDef = {
	path: string;
	viewBox?: string;
	/**
	 * Stroke width in viewBox units, scaled with the icon size (1.5 in a 16-unit viewBox is 1.5px at size 16 and 3px at
	 * size 32). The rendered width is never below 0.75px. Omit it for the default 1.5px-at-16 stroke (clamped 1.25-2.5px).
	 * The `strokeWidth` prop on `Icon` overrides it.
	 *
	 * `'match'` renders the same on-screen width as the built-in glyphs at that size (clamped 1.25-2.5px), whatever the
	 * viewBox. Recommended: 16-unit viewBoxes use the default or e.g. 1.5; 24-unit sets (Lucide, Feather) use `'match'`,
	 * or about 2.25 for a 16px look.
	 */
	strokeWidth?: number | 'match';
};

/**
 * A text glyph as an icon, such as an emoji or a letter: `{ text: '📜' }`. It is drawn in a box of the icon's size, centred, with the glyph sized
 * from that box so it lines up with the SVG icons around it. Like every icon it is decorative (`aria-hidden`) unless `Icon` gets a `title`; the
 * label next to it (a nav link's text, a menu item's label) stays the accessible name. Use it for icons chosen by users or stored as data, where a
 * snippet per item is awkward. Keep it to one or two characters: longer text is clipped to the box.
 * Since 1.85.0.
 */
export type IconText = { text: string };
