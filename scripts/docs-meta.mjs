/**
 * Hand-written catalogue for the documentation site: which package each component lives in, its category,
 * and a one-line summary. The props tables themselves are extracted from the source by extract-api.mjs.
 */
export const UI = '@ruckc/truss-ui';
export const CHART = '@ruckc/truss-chart';
export const GRAPH = '@ruckc/truss-graph';
export const OL = '@ruckc/truss-ol';
export const CODE = '@ruckc/truss-code';
export const MARKDOWN = '@ruckc/truss-markdown';
export const MATH = '@ruckc/truss-markdown/math';
export const MARKDOWN_EDITOR = '@ruckc/truss-markdown/editor';
export const CHAT = '@ruckc/truss-chat';
export const PDF = '@ruckc/truss-pdf';
export const NETWORK = '@ruckc/truss-network';

/** [category, summary, package?, file?] */
export const meta = {
	// Actions
	Button: ['Actions', 'Filled, tonal, outlined, minimal and fab (a round, elevated, icon-only floating action button) buttons with intents, sizes, icons and a loading state. Renders a link when given an href.'],
	ProviderButton: ['Actions', "A branded sign-in button (Google) that follows the provider's branding guidelines: light, dark, neutral and auto themes, rectangular or pill, icon-only, and a link or a button."],
	ButtonGroup: ['Actions', 'Joins buttons into one segmented bar, horizontal or vertical.'],
	SegmentedControl: ['Actions', 'A compact single-choice switch (radiogroup) with arrow-key navigation.'],
	Toolbar: ['Actions', 'An ARIA toolbar: one tab stop with arrow-key roving focus across buttons, selects and segmented controls, plus separators. Wraps by default; overflow scroll keeps one scrolling row, and overflow menu moves what does not fit into a more menu.'],
	ToolbarSeparator: ['Actions', 'A separator between groups of controls in a Toolbar.'],
	SplitButton: ['Actions', 'A primary action with a dropdown of related actions, Blueprint-style.'],
	MenuButton: ['Actions', 'A button that opens a menu (with nested submenus) and returns focus when it closes. Extra attributes such as data-testid go to the trigger button.'],
	Menu: ['Actions', 'A keyboard-navigable menu with icons, shortcuts, checkable items, dividers, headings and nested submenus.'],
	CopyButton: ['Actions', 'Copies text (or a value read at click time) with copyText, then says Copied and announces it for a moment. Text or icon-only; a failed copy toasts the text so it can be copied by hand.'],
	ContextMenu: ['Actions', 'A menu opened by right-click, long-press or Shift+F10 on any content.'],

	// Text & numbers
	Input: ['Text & numbers', 'A 32px text field with label, hint, error, icon and trailing slots.'],
	Textarea: ['Text & numbers', 'A multi-line field that can auto-grow with its content.'],
	NumberInput: ['Text & numbers', 'A numeric field with steppers, min/max clamping and arrow-key stepping.'],
	PhoneInput: ['Text & numbers', 'A phone field that groups digits as you type ((555) 123-4567, or +CC for international) with the caret kept in place, and holds an E.164 value. Takes a form() spread and posts the E.164 value through a hidden input.'],
	CurrencyInput: ['Text & numbers', 'An amount field formatted with Intl for a locale and currency: live digit grouping with the locale separators while typing (caret-safe), the full currency format on blur, decimals limited to the currency, min/max clamping. The value is a plain number.'],
	CardInput: ['Text & numbers', 'A card number field: digits grouped by the detected brand (Visa, Mastercard, American Express, ...), brand shown and bindable, Luhn check after blur. The number lives only in the bound value: never logged, stored or persisted.'],
	EditableText: ['Text & numbers', 'Inline click-to-edit text, single or multi-line.'],
	FormGroup: ['Text & numbers', 'Label, helper text, error and required marker around any control; stacked or inline.'],
	InputGroup: ['Text & numbers', 'Joins inputs, selects, pickers and buttons into one seamless control with shared borders and corners.'],
	SearchField: ['Text & numbers', 'A search input with a magnifier, a clear button, Enter and optional debounced onsearch, and Escape to clear (a parent dialog keeps its Escape while there is text). Optional role=search landmark.'],
	PasswordInput: ['Text & numbers', 'A password field with a show/hide toggle button, an optional strength meter and a polite Caps Lock warning while it has focus.'],
	InputAddon: ['Text & numbers', 'Static text or an icon attached to an input inside an InputGroup (e.g. https://, $, .com).'],

	// Choice
	Select: ['Choice', 'A dropdown with a filterable listbox. No native <select>.'],
	Combobox: ['Choice', 'Autocomplete input: local or async (debounced, abortable) suggestions, optional free text. bind:text, oninput and onkeydown expose the typed text.'],
	MultiSelect: ['Choice', 'Tags with autocomplete, async options and on-the-fly creation.'],
	TagInput: ['Choice', 'Free-form tags: Enter, comma or paste; validation, duplicate control, one-click suggestion chips and per-tag notes and warnings.'],
	Checkbox: ['Choice', 'A checkbox with indeterminate state and an optional hint. Extra attributes go to the native input, which overlays the visible box so test tools can check() it directly.'],
	CheckboxGroup: ['Choice', 'A labelled group of checkboxes in a fieldset with a legend, description and error. Bind an array of values; options take descriptions. Extra attributes go to the fieldset; an option\'s attrs go to its checkbox input.'],
	RadioGroup: ['Choice', 'A group of radio buttons, vertical or horizontal. Extra attributes go to the fieldset; an option\'s attrs go to its native radio input, which overlays the visible dot.'],
	Switch: ['Choice', 'An on/off toggle (role=switch). Extra attributes go to the native input, which overlays the visible track so test tools can check() it directly.'],
	PinInput: ['Choice', 'A one-time-code / PIN field of split boxes: typing advances, Backspace steps back, arrows move, a paste or an SMS autofill (autocomplete="one-time-code") spreads over the boxes; numeric, alphanumeric or any characters, optional masking, oncomplete, and a plain string value.'],
	Rating: ['Choice', 'A star rating as a slider (arrow keys, Home/End, Page Up/Down) with optional half steps, pointer preview, clearing, a readonly role="img" mode that draws fractional averages, and a hidden input for native forms.'],
	Slider: ['Choice', 'Single-value or dual-thumb range slider with steps, tick marks and keyboard control.'],
	ColorPicker: ['Choice', 'Saturation/brightness square, hue and opacity rails, hex entry, swatches and an eyedropper.'],

	// Date & time
	EventCalendar: ['Date & time', 'A schedule of events in a month grid, a week with a time axis (overlapping events side by side) or an agenda list, with timed and all-day events, locale-aware labels, and drag (or Alt+Arrow) to move and drag the bottom edge to resize. Bindable events, date and view; onchange reports each edit. Not the Calendar date picker.'],
	Calendar: ['Date & time', 'A month grid for a single date or a range, with bounds, disabled dates and full keyboard navigation.'],
	DatePicker: ['Date & time', 'A text field with a calendar popover. Accepts typed ISO and US dates.'],
	DateRangePicker: ['Date & time', 'Start and end dates in one control, with presets and a range calendar.'],
	TimePicker: ['Date & time', 'Typed time entry (2:30 pm, 1430) plus hour/minute columns; 24h or 12h.'],
	DateTimePicker: ['Date & time', 'A date and a time bound to one YYYY-MM-DDTHH:MM value.'],
	DateTimeRangePicker: ['Date & time', 'A date-time range chosen in a single popover: presets, range calendar, two time lists and Apply/Cancel.'],
	TimeRangePicker: ['Date & time', 'Start and end times, with overnight-range handling.'],
	RRuleInput: ['Date & time', 'A schedule picker for recurring jobs that writes RFC 5545 recurrence rules (never cron): every N minutes or hours, daily, weekdays, weekly, monthly (a day or the nth weekday) or yearly in chosen months, in a chosen time zone, with a readable summary and a preview of the next runs. The Svelte-free helpers (parseRRule, formatRRule, describeRRule, occurrences, nextOccurrences, RRuleError) are exported from @ruckc/truss-ui/rrule only, for the server.'],
	HistoricalDateInput: ['Date & time', 'Fuzzy historical dates typed as free text (12 March 1850, 4/12/1921, c. 1850, 1850?, spring 1921, 1850s, 19th century, 1850 to 1855, 1850-55, before 1900, by 1900) and stored as EDTF (ISO 8601-2: 1850~, 1921-21, 185X, 1850/1855, ../1899, ../1900), with a live readable preview, a list of the accepted forms and an inline error for text it cannot read. The Svelte-free helpers (parseHistoricalDate, parseEDTF, formatEDTF, historicalRangeLabel, formatHistoricalRange, formatDateRange, edtfRange, isEDTF, EdtfError) are exported from @ruckc/truss-ui/edtf only, for sorting and validating on the server.'],
	DurationInput: ['Date & time', 'Durations as text (1h 30m, 1:30, PT1H30M) or a stepper popover with presets.'],

	// Files
	FileUpload: ['Files', 'Drag-and-drop zone with validation, per-file progress, cancel and retry.'],

	// Layout
	Card: ['Layout', 'A composable surface: media, header, body, footer and actions; can be a link (with valid inner actions) or a button.'],
	ShowMore: ['Layout', 'Clamps text to a number of lines with a Show more / Show less toggle that appears only when the text is actually cut off.'],
	Panel: ['Layout', 'A card with a titled header, actions, and optional collapsing. Formerly Section, which remains as a deprecated alias.'],
	Page: ['Layout', 'An app page for Shell\'s main: a PageHeader (icon tile, title, context line, meta badges, actions, toolbar row, an inset for its padding) over one body that scrolls as a padded column or, with fill, is left to its children (a split pane, an editor). Narrow headers wrap the actions under the title and scroll the toolbar sideways.'],
	PageHeader: ['Layout', 'The header of an app page, usable on its own: an icon tile, a real heading, a subtitle, inline meta, right-aligned actions and a toolbar row; compact puts title, toolbar and actions on one truncating row. Reflows by container width.'],
	IconTile: ['Layout', 'A 36px (or 28px) tonal rounded square holding an icon: the lead of a page header or a side panel title.'],
	FloatingPanel: ['Layout', 'A translucent panel floated over a full-bleed canvas at a corner: stacks with measured offsets, can fade while the pointer is in the centre (kept on hover, drag and focus), and tucks away with a touch toggle.'],
	Accordion: ['Layout', 'Stacked collapsible panels, single or multiple open.'],
	Divider: ['Layout', 'A horizontal or vertical rule, optionally labelled.'],
	Container: ['Layout', 'A centred, width-capped wrapper with token gutters that hold down to 320px.'],
	Stack: ['Layout', 'Children in a vertical flex column with a token gap.'],
	Cluster: ['Layout', 'Wrapping horizontal flex for tags, buttons and inline groups.'],
	Grid: ['Layout', 'Auto-fill columns from a minimum width; reflows without media queries.'],
	Scroller: ['Layout', 'A horizontal strip of screenshots, media or cards that scrolls sideways with optional snapping, edge fades and previous/next buttons; a named, keyboard-focusable region only while it overflows.'],
	Masonry: ['Layout', 'Items of different heights packed into columns with no gaps beneath short ones. CSS multi-columns until the script runs (and without JavaScript), then a measured grid that puts each item in the shortest column in source order and reflows on resize or when an item changes height; browsers with grid-template-rows: masonry pack it natively.'],
	Stat: ['Typography', 'A marketing-style statistic: a large display-font value over a short label, bare so it fits in a Card or Grid. (StatTile in the chart package is the dashboard version.)'],
	Prose: ['Typography', 'A token-styled wrapper for HTML that already exists (a CMS field, a prerendered page): headings, paragraphs, lists, links, code, quotes, images and horizontally scrolling tables. For Markdown text, use Markdown from @ruckc/truss-markdown, which needs no {@html}.'],
	Band: ['Layout', 'A full-width page section on a tonal background (surface, container or primary) that wraps a Container.'],
	Hero: ['Layout', 'A page-level hero: eyebrow, display-font title, lede, actions and media, left-aligned or centred.'],
	GridLayout: ['Layout', 'A drag-and-resize tile grid for dashboards: snapping, vertical compaction, responsive columns and a full keyboard move/resize model with live-region announcements.'],
	Dashboard: ['Layout', 'An editable dashboard on GridLayout in two variants: a fine unit grid (widgets snap to 8 or 16px) and coarse preset slots with a few allowed shapes. Edit mode, an add-widget menu over a widget registry, remove, a bindable JSON layout with optional persistence, keyboard move and resize, and a single-column phone layout.'],
	Widget: ['Layout', 'A dashboard panel: a labelled region with a title, icon, subtitle and drag handle, built-in collapse, settings, help, fullscreen and remove actions (an overflow menu when narrow), custom actions, and loading, error and empty body states.'],
	DockWorkspace: ['Layout', 'A docking workspace, as in a desktop IDE: nested splits whose leaves are tab groups. Tabs move by drag (reorder, stack onto a group, or split off an edge), by keyboard and from a ⋯ menu per tab; tab content is rendered once and never remounts when it moves. The layout is plain JSON the app owns (bind it, or value plus onchange), with unknown tab ids kept but not shown; the Svelte-free layout model and operations (openTab, closeTab, closeTabs, moveTab, splitWith, focusTab, maximize, restore, normalize, validate, migrate) are exported from @ruckc/truss-ui/dock, for the server. Below collapseBelow (its own width) it collapses to one page with an All tabs menu, leaving the layout as it is.'],
	SplitPane: ['Layout', 'Two resizable panes by drag or keyboard; nests without double borders. On phones the panes can stack or show one pane at a time (narrow), by CSS alone.'],
	AppShell: ['Layout', 'The signed-in app frame on Shell and Navbar: a brand (mark and name) home link, an account menu (avatar trigger, name and email header, your entries, Install app, Sign out as a real POST), a sign-in link that returns to the current page, an actions slot before the avatar, a navigation menu in the bar or a tab-style row under it, and Toaster plus DialogHost rendered once. Passes Shell\'s sidebar, aside, footer, bottomNav, theme, density and persistPrefs through.'],
	Shell: ['Layout', 'The application frame: header, collapsible sidebar, resizable aside and status bar, responsive down to a drawer.'],
	NavLink: ['Navigation', 'A link for navigation bars: aria-current="page" and an active style when current; a plain anchor, so client routers handle it. The inline variant drops the padding for compact link groups such as a footer; the tab variant looks like a tab, for an app\'s main sections.'],
	NavList: ['Navigation', 'A labelled nav landmark wrapping a list of links, horizontal or vertical; the inline variant is for footers, the tab variant for a row of main sections that scrolls sideways and can collapse to icons.'],
	Footer: ['Layout', 'A page footer (contentinfo landmark) with start, centre and end regions (or brand, meta and links) that stack on narrow widths; optionally aligned to the Container width.'],
	SkipLink: ['Layout', 'A link, hidden until focused, that jumps keyboard users past repeated chrome to the main content (the target needs tabindex="-1").'],
	BottomNav: ['Navigation', 'A fixed bottom tab bar for phones: icon and label destinations in a nav landmark with aria-current, 44px targets and safe-area padding. Shown below a breakpoint by CSS alone (no layout shift on the server render) and publishes its height as --tr-bottomnav-h so content and Shell are not hidden behind it.'],
	Navbar: ['Layout', 'A top bar with a brand (optionally a home link), start, centre and end regions and a collapsible menu; optionally aligned to the Container width; menuHiddenBelow drops the menu and its button on phones when a BottomNav takes over. Extra attributes go to the header; startAttrs, centerAttrs and endAttrs go to the regions.'],
	Sidebar: ['Layout', 'Vertical navigation with headings, groups, badges, per-item shortcut tooltips, custom icons and attrs, and an icon-only collapsed mode. The collapse button can be hidden (collapsible), and it is hidden automatically in the narrow-layout drawer of a Shell. Extra attributes go to the nav element.'],

	// Navigation
	Tabs: ['Navigation', 'Line, pill or document tabs with arrow-key activation, icon-only and responsive collapse, a priority-plus more menu and lazy panels (or headless: controls and tabId wire your own panel). The document variant adds closable, dirty and link tabs, drag and keyboard reordering (Ctrl+Shift+Arrow), overflow scrolling with an all-tabs menu, and a context menu.'],
	Pagination: ['Navigation', 'Page navigation: numbered buttons with ellipses, previous and next, an item summary and a page-size select. A compact form is what DataTable uses for its pager.'],
	Breadcrumbs: ['Navigation', 'A trail that collapses its middle into a menu when long.'],
	Stepper: ['Navigation', 'A multi-step progress indicator, horizontal or vertical.'],
	Wizard: ['Navigation', 'A multi-step form on the page built on the FormDialog field model: fields split over steps with a Stepper, per-step validation on Next (required, sync/async validate, visible/disabled), Back, a final submit that re-checks every step, an async onsubmit with inline errors, and a result type inferred from the fields.'],
	TableOfContents: ['Navigation', 'An "On this page" list of links to headings (given, or collected from the page) with scroll-spy: an IntersectionObserver marks the heading being read with aria-current="location", works inside a scrolling container such as the Shell main area, and scrolls smoothly (instantly with reduced motion).'],
	Tree: ['Navigation', 'A keyboard-complete tree with tri-state checkboxes, lazy children, multi-select, virtualization, drag-and-drop moves and node menus.'],
	TreeSelect: ['Choice', 'A dropdown that picks from a hierarchy (a cascader): single or multiple choice, leaf-only mode, path labels, lazy children. The trigger is a combobox with aria-haspopup=tree and the list is a Tree in a Popover. Takes a form() spread and a hidden input per value.'],
	TransferList: ['Choice', 'A dual list box: move items between Available and Selected with buttons, double-click or the keyboard (arrows, Space, Shift+arrows, Enter), with a filter on each list. Posts one hidden input per selected value.'],

	// Overlays
	Dialog: ['Overlays', 'A modal dialog on the native <dialog> element with header/body/footer divisions.'],
	DialogHost: ['Overlays', 'Premade replacements for the browser\'s alert(), confirm() and prompt(), plus multi-field forms: mount once, then await dialogs.alert/confirm/prompt/form() anywhere.'],
	FormDialog: ['Overlays', 'A modal multi-field form declared by a fields array (text, textarea, number, select, combobox, multiselect, checkbox, switch, date, datetime, duration, tags, custom) with required, sync/async validation, visible/disabled, an async onsubmit that keeps the dialog busy, inline errors and a result type inferred from the fields. dialogs.form() is its promise-based form.'],
	SchemaFieldset: ['Text & numbers', 'The fields of a JSON Schema inline in your own form or page, without a dialog: bind the nested value, show server errors by path, and validate before you save. The same controls as SchemaForm, with nested objects as sections.'],
	JsonControl: ['Text & numbers', 'Edits a JSON value as text: a monospace textarea, or a code editor you inject, that parses as you type. The bound value is the parsed JSON and is never invalid.'],
	SchemaForm: ['Overlays', 'A modal form generated from a JSON Schema: strings, numbers, booleans, enums, arrays and nested objects become fields (sections, tags, rows, selects), anything else a JSON editor you can plug a code editor into. Edits a plain nested object and validates it against the schema on submit.'],
	ConfirmPopover: ['Overlays', 'A small inline yes/no anchored to a trigger: a dialog named by its question, Cancel and Confirm, focus on the safe button, Escape and focus-out dismiss. An async onconfirm keeps it busy.'],
	Alert: ['Overlays', 'A confirmation dialog (role=alertdialog) with intent and Cancel/Confirm.'],
	Drawer: ['Overlays', 'A modal panel sliding from the left, right or bottom.'],
	BottomSheet: ['Overlays', 'A non-modal sheet over the page with snap points (peek, half, full): drag the handle (velocity snapping), tap it to cycle, or use the arrow keys; Escape lowers one snap. Aware of the safe area and the on-screen keyboard, renders at its snap without JavaScript, and publishes its visible height and inset (bind:height, bind:inset) so the content behind can add padding.'],
	ResponsivePanel: ['Overlays', 'One panel, one copy of its content: a side panel next to your content on wide screens and a non-modal, draggable bottom sheet with snap points on narrow ones (the BottomSheet handle: drag with velocity snapping, tap to cycle, arrow keys, Escape lowers one snap). The switch is a media query, so the server render is already right for the device and nothing moves after hydration; the content behind stays interactive.'],
	Popover: ['Overlays', 'The anchored surface behind every dropdown: flips, closes on outside press and Escape, optionally viewport-fixed.'],
	FloatingTip: ['Overlays', 'A controlled tooltip that follows the pointer inside a container: for canvas and SVG marks, map features and any hover target you cannot wrap in a Tooltip. It flips at the container edges and never takes pointer events.'],
	Tooltip: ['Overlays', 'A hover and focus hint (never opened by a tap on a touch screen) that flips to stay on screen; can show a shortcut as keys or rich, non-interactive content.'],
	Kbd: ['Overlays', 'Renders a key combination (mod+shift+p) as one kbd per key, with Cmd on Apple platforms and Ctrl elsewhere.'],
	CommandPalette: ['Overlays', 'A modal fuzzy finder over registered commands and async providers, with groups, recents and full keyboard support.'],
	CommandPaletteTrigger: ['Overlays', 'A search-field-looking button that opens a CommandPalette (bind:open) and shows its shortcut; collapses to an icon-only button on narrow screens.'],
	ShortcutSheet: ['Overlays', 'A dialog listing every registered shortcut, opened with ?.'],
	Tour: ['Overlays', 'A guided tour: a dimmed backdrop with spotlight cut-outs and an anchored step popover, or an overview card with numbered callouts and connector lines to each target. Focus is kept in the tour; missing targets are skipped.'],
	HoverCard: ['Overlays', 'A preview card on hover intent, focus plus Enter or long-press: a non-modal dialog with optional async loading and a skeleton.'],

	// Data display
	DataTable: ['Data display', 'Sortable, resizable, filterable grid with selection, tree rows, pagination or virtual scrolling with infinite loading, typed columns, row actions, copy and export.'],
	GanttChart: ['Data display', 'A project plan: a task table (name, start, end, duration; summary tasks collapse and roll up) beside a day, week, month or quarter timeline with progress bars, milestones, dependency arrows, a today marker and shaded weekends. Drag to move, resize or set progress (or Alt+arrows), snapped to the zoom unit; virtualized, with a resizable split and synced scroll.'],
	Timeline: ['Data display', 'A vertical sequence of timestamped events; the time column is configurable or auto-sized.'],
	Table: ['Data display', 'A static semantic table styled with tokens: caption, header columns with alignment, dense, striped, hover and border options, an optional sticky header, and horizontal scrolling on small screens. Rows are free-form; use DataTable for sorting, virtualization or a grid keyboard model.'],
	KanbanBoard: ['Data display', 'A board of columns of draggable cards on the shared drag-and-drop module: drop between columns or reorder, Ctrl+X / Ctrl+V and Alt+Arrow as the keyboard alternative, announced moves, card and column snippets, WIP limits (advisory or strict), collapsible columns and horizontal scrolling on narrow screens. Bindable columns; onmove reports each move.'],
	ReorderList: ['Data display', 'A list of pickable rows (aria-current) that reorder with Alt+Up/Down, move buttons or a drag handle, announced in a live region. Controlled: apply onreorder(from, to) to your array. reorderable={false} makes a plain selectable list with description/meta text and per-row trailing actions (a conversation list).'],
	LogView: ['Data display', 'A compact viewer for log and command output (CI jobs): monospace lines without a header, optional line numbers, error and warning lines tinted with a gutter marker and an announced prefix, ANSI colours on theme tokens (or stripped), wrap or horizontal scroll, a tail with Show more / Show all, a copy button and windowing past 1000 lines.'],
	VirtualList: ['Data display', 'A windowed list: only the rows in view are in the DOM, for fixed or measured variable row heights, with overscan, aria-setsize/aria-posinset on every row, focus kept on a row scrolled out of the window, a pinned row for aria-activedescendant, and scrollToIndex(index, { align, focus }). List, Select, Combobox and MultiSelect use it past 100 options.'],
	InfiniteScroll: ['Data display', 'Loads the next page when an IntersectionObserver sentinel nears the end of a list or scroller, restarting after each load so short pages keep filling. A Load more button (a link with href) is rendered by the server and stays as the fallback and as Try again after an error; a live region announces loading, loaded, error and end.'],
	ItemList: ['Data display', 'A list of rows that are links (or buttons, or static) with inline badges and tags, a meta line and trailing actions. The link is a stretched-link, so actions stay outside it and nothing interactive is nested; optional border, dense rows and an empty text.'],
	RelativeTime: ['Data display', 'A <time> showing "3 days ago" from Intl.RelativeTimeFormat, with the absolute localised time as its title. Hydration-safe: pass now, or the server and first client render show a stable UTC time until mounted; optional live refresh sized to the unit.'],
	TextDiff: ['Data display', 'A lightweight word-level diff of two strings (or precomputed tokens) as ins and del elements, underlined and struck through so colour is never the only cue, with no editor dependency. diffWords is the exported pure helper.'],
	Tag: ['Data display', 'A removable or clickable chip, by intent or any #rrggbb colour (tonal or outlined, with text kept at 4.5:1 in light and dark).'],
	ToggleChip: ['Choice', 'A pill button with a pressed state (aria-pressed), for filters and toggles; the pressed colour is an intent or any #rrggbb colour.'],
	ChipGroup: ['Choice', 'A wrapping group of toggle chips: single or multi-select, with an optional empty state and a group or per-option #rrggbb colour.'],
	Badge: ['Data display', 'A small status pill with an intent colour, or a status word (failed, passed, running...) that picks the intent and is the label.'],
	TypeGlyph: ['Data display', 'A data-type glyph in its type colour (string, number, boolean, datetime, geo, json, ref, vector, sensitive), alone or with its name; kindOfType and kindOfValue map raw type names and values. DataTable columns take dataType.'],
	Avatar: ['Data display', 'An image or initials with a stable colour and optional status dot; referrerpolicy and crossorigin go to the image, and a failed picture is retried when its src, referrerpolicy or crossorigin changes.'],
	AvatarGroup: ['Data display', 'Overlapping avatars with a +N overflow.'],
	DescriptionList: ['Data display', 'Semantic dl/dt/dd key-value pairs from an items array or DescriptionTerm/DescriptionDetail children; stacked, inline or grid, with optional dividers.'],
	DescriptionTerm: ['Data display', 'A term (dt) inside a DescriptionList.'],
	DescriptionDetail: ['Data display', 'A description (dd) inside a DescriptionList.'],
	Image: ['Data display', 'A fixed-ratio image frame with no layout shift and a placeholder shown until load and on error.'],
	AspectRatio: ['Layout', 'Holds children to a fixed aspect ratio (number or "16/9").'],
	ImageCompare: ['Data display', 'A before/after image comparison: a draggable, keyboard-operable divider (horizontal or vertical), a transparency checkerboard, and split, side-by-side, before and after modes with an optional built-in switcher.'],
	Lightbox: ['Data display', 'A full-screen picture viewer on a native modal dialog: arrow keys, swipe and buttons to move between pictures, wheel, pinch, double-click and +/- to zoom, drag or arrow keys to pan, captions announced as they change, Escape or swipe down to close, and focus returned to what opened it.'],
	Gallery: ['Data display', 'A responsive grid of thumbnail buttons that opens a Lightbox at the picture you pick, with optional captions; closing the viewer returns focus to the thumbnail.'],
	Carousel: ['Data display', 'A one-slide-at-a-time carousel following the WAI-ARIA carousel pattern: slides in a scroll-snap strip (native swipe), previous/next buttons, dots, an optional autoplay that pauses on hover, focus or a hidden tab and never runs under reduced motion, and a live region that switches off while it rotates.'],
	ImageCropper: ['Data display', 'A client-side image cropper: drag the box or its handles, pick an aspect ratio, nudge and resize from the keyboard, black out regions with redaction rectangles burned into the pixels, and receive the cropped canvas and Blob through a callback. Nothing leaves the page.'],
	MediaPlayer: ['Data display', 'A styled audio or video player with accessible custom controls (play, seek, time, mute and volume, captions, fullscreen) that falls back to the native controls on the server, before it mounts, or when asked.'],
	PlaybackControls: ['Data display', 'A transport for an animation or timeline that is not a media element: play and pause, previous and next, a scrub slider and a speed menu in a named group (each control its own tab stop, since the arrows move the playback). Discrete steps (a count or labelled steps, with ticks or labels on the slider) or a continuous 0..1 value over a duration; bindable playing, value and speed; its own animation-frame clock (autoplay never under reduced motion, loop) or your own ticking; Space/K, arrows and Home/End anywhere in the controls (aria-keyshortcuts), with polite announcements; mirrored for RTL.'],
	Heading: ['Typography', 'A semantic h1-h6 whose visual size from the type scale is independent of its level.'],
	Text: ['Typography', 'Body text with a size, tone and element of your choice; mono for ids and hashes, numeric for tabular figures.'],
	Markdown: ['Typography', 'Renders Markdown safely without {@html} or a sanitiser: the text is parsed to a typed AST and drawn with Svelte elements, so HTML in it shows as text. GitHub-flavoured tables, task lists, strikethrough and autolinks, highlighted code blocks, http/https/mailto links only (links within the site with allowRelative), snippet overrides for code blocks and links, and opt-in TeX math ($…$, $$…$$) with the math prop.', MARKDOWN],
	MarkdownEditor: ['Text & numbers', 'A lightweight Markdown editor for content authoring: a Textarea with a toolbar (bold, italic, heading, link, code, list, quote; every button toggles, works on several lines and has a shortcut) and a live preview in tabs or side by side, rendered with the same options as your page. Native undo, forms (name, required, disabled, readonly, error) and input methods work as in a plain text field. In its own entry, @ruckc/truss-markdown/editor. For code, use CodeEditor from @ruckc/truss-code.', MARKDOWN_EDITOR],
	Math: ['Typography', 'Renders a TeX formula as native MathML, inline or as display math: converted by Temml (an optional peer dependency, only in the @ruckc/truss-markdown/math entry) on the server and in the browser, drawn with Svelte elements and no style attributes (CSP-safe), read by screen readers with an optional label, kept left-to-right on RTL pages, and shown as its source in an error state when it does not parse. Import it as TeX (also exported as Math, which would hide the global Math).', MATH],
	List: ['Typography', 'A bulleted, numbered or marker-styled prose list (ul/ol) with token-based spacing and marker colour; check, dash or none markers keep list semantics.'],
	ListItem: ['Typography', 'An item (li) inside a List; plain li elements work too.'],
	Eyebrow: ['Typography', 'A small uppercase label above a heading, in the display font.'],
	Overline: ['Typography', 'An Eyebrow in the muted tone.'],
	Link: ['Typography', 'An anchor that opens external URLs in a new tab with an icon and a screen-reader announcement.'],

	// Feedback
	Toaster: ['Feedback', 'Renders the toast queue. Mount once; call toasts.success()/warning()/danger() anywhere. Extra attributes go to the region element.'],
	Callout: ['Feedback', 'An inline banner with intent, title, actions and dismiss.'],
	Spinner: ['Feedback', 'Indeterminate or determinate circular progress.'],
	ProgressBar: ['Feedback', 'A linear progress bar, determinate or indeterminate.'],
	Skeleton: ['Feedback', 'Shimmering placeholders for text, blocks and avatars, plus table, tree, card and page-header layout presets.'],
	DesktopOnly: ['Feedback', 'A gate for complex editors on phones and small touch tablets: while the screen is unsupported (device.compactEditing by default) it never mounts its children, so heavy bundles are not loaded, and shows a larger-screen message with Copy link and Share (where the browser has it) and an optional read-only summary.'],
	EmptyState: ['Feedback', 'A friendly “nothing here” with icon and actions.'],

	// Chat
	ChatThread: ['Chat', 'A scrolling conversation log that fills its container, sticks to the newest message while content streams in, offers "Jump to latest" once the reader scrolls up, and announces each finished reply once to screen readers.', CHAT],
	ChatMessage: ['Chat', 'One chat message: a user bubble or full-width assistant prose, assistant text as Markdown (user text plain) without injecting HTML, with a streaming state, typing indicator and a slot for tool calls.', CHAT],
	ToolCall: ['Chat', 'A compact row for a tool call with a status icon and text label (pending, awaiting confirmation, in progress, completed, failed), an ellipsised result summary and optional expandable details.', CHAT],
	ToolCalls: ['Chat', 'A labelled group of ToolCall chips that wraps onto new lines, so many calls fit a narrow sidebar or a phone.', CHAT],
	ChatComposer: ['Chat', 'An auto-growing message box with a send button: Enter sends and Shift+Enter adds a newline (or Ctrl/Cmd+Enter to send), IME-safe, with a busy state, an optional Stop button, attributes for the field and send button, and room for extra actions.', CHAT],
	ChatSessions: ['Chat', 'A conversation list: select, rename in place (double-click, F2 or the row menu), archive and unarchive, delete after a confirmation (with ondelete), with a "Show archived" switch and an empty state.', CHAT],
	ChatTitle: ['Chat', 'The open conversation\'s title row: a heading with an in-place rename (pencil button or double-click) and a slot for actions.', CHAT],
	CommentThread: ['Chat', 'An issue-tracker style thread of comments between people and a bot, oldest first: each Comment has an author with avatar, a role badge, a relative time with an absolute title and a Markdown body, ThreadEvent adds quiet status lines ("Solution shared", "Merged") with an icon and intent colour, and a composer slot holds the reply box.', CHAT],
	Comment: ['Chat', 'One entry of a CommentThread: an avatar, the author, an optional role badge, a relative time with an absolute title and a Markdown body (rendered without injecting HTML), as a labelled article in the list.', CHAT],
	ThreadEvent: ['Chat', 'A quiet status line inside a CommentThread ("Solution shared", "Merged") with an icon, an intent colour and an optional relative time.', CHAT],
	ChatStatus: ['Chat', 'An inline status line such as "Thinking…" with a spinner, or an error (role=alert).', CHAT],
	QuestionAnswers: ['Chat', 'A read-only record of an answered QuestionForm, tinted and aligned like the user\'s own message ("You answered"), with a declined state and unanswered questions; built from the same Question[] and QuestionAnswer[] types so stored answers can be shown again.', CHAT],
	ProposalCard: ['Chat', 'An agent-proposed action the user posts, edits or discards: the proposal as Markdown with an optional title, Post (once; busy with a spinner while a returned promise settles, the buttons staying focusable, then a Posted status; a failure clears busy and is announced), Edit in place with Save and Cancel (Escape cancels, Ctrl/Cmd+Enter saves, focus moves to the editor and back), Discard, an error alert, bindable draft, editing and posted, and room for extra actions. A list item inside a CommentThread.', CHAT],
	QuestionForm: ['Chat', 'A multi-question form shown one question per page: single or multiple choice with option descriptions, an Other free-text answer, optional questions, Back/Next, a review page with edit links, Submit and Skip. Fully keyboard operable and usable in a 320px sidebar.', CHAT],

	// Foundations
	GeneratedStyle: ['Foundations', 'A stylesheet from runtime data (admin-set colours, a tenant theme): a <style> element that carries the CSP nonce of configureCsp / setCspNonce, on the server and in the browser. Renders nothing while css is empty.'],
	Icon: ['Foundations', 'The built-in geometric 16/20px line icon set, plus custom { path, viewBox } definitions and snippets. Custom path strings are injected with {@html}: sanitising anything untrusted is the consumer\'s responsibility.'],

	// Charts
	LineChart: ['Charts', 'Line, area, stacked and 100% stacked area charts: dates or numbers on x, gaps for missing values, direct labels, crosshair tooltip, horizontal and vertical reference lines, axis titles, a bindable cursor that can follow an animation, table view.', CHART],
	BarChart: ['Charts', 'Grouped, stacked and 100% stacked bars, horizontal or vertical, with negatives and value labels.', CHART],
	DonutChart: ['Charts', 'A donut with legend toggles and an “Other” fold-in past 8 slices.', CHART],
	Histogram: ['Charts', 'Binned distributions with drag-to-brush range selection: raw values or bins counted elsewhere, on a number or a time axis.', CHART],
	Sparkline: ['Charts', 'A tiny inline trend line.', CHART],
	ScatterChart: ['Charts', 'Scatter plots with optional size and group-colour encoding, hover and arrow-key readout, and a table view.', CHART],
	DensityChart: ['Charts', 'A canvas density plot for 10^5 to 10^6 points: a binned heatmap when zoomed out, individual markers when zoomed in, with pan, zoom, hit-test tooltip and a binned table view.', CHART],
	ColorScale: ['Charts', 'A gradient legend for continuous colour scales: caption, low/high (and optional mid) labels, sequential or diverging palette, horizontal or vertical.', CHART],
	StatTile: ['Charts', 'A KPI tile: big number, label, colour-and-arrow delta vs the previous period and an optional sparkline.', CHART],

	// Graph
	Graph: ['Graph', 'A node/edge editor: pan, zoom, drag, connect ports, minimap, custom node components and five edge routers.', GRAPH],

	// Map
	Map: ['Maps', 'An OpenLayers map styled by the design tokens: markers, GeoJSON, popups, themed controls and dark-mode tiles.', OL],
	ZoomControl: ['Maps', "Themed zoom in and out buttons for a Map (disabled at the view's zoom limits), with an optional fit-to-extent button and a proximity mode that shows the buttons only while the pointer nears their corner.", OL],
	Compass: ['Maps', 'A needle that turns with the map rotation; a click animates back to north-up. Optional heading-up mode follows the direction the device faces, from the orientation sensor on the device only.', OL],
	ScaleBar: ['Maps', 'Metric and imperial scale bars sized to round lengths, as plain bars or a USGS-style segmented bar, with an optional 1 : 24,000 ratio line. The scale is also given in words to screen readers.', OL],
	Attribution: ['Maps', "Lists the attributions of the map's visible layer sources, styled like the rest of the map chrome.", OL],

	// Code
	CodeEditor: ['Code', 'A Monaco code editor loaded on demand: one model per path (undo history per tab), token-derived light and dark themes, diagnostics, completions, and mod+s / mod+enter hooks.', CODE],
	CodeBlock: ['Code', 'A read-only, statically highlighted code block that shares the editor theme (Monaco tokenizers when registered, else a small built-in highlighter).', CODE],
	PatchText: ['Code', 'A read-only view that colours the +, \u2212, @@ and # lines of loosely annotated unified text that is not a strict patch; Monaco-free.', CODE],
	DiffView: ['Code', 'A static diff from two texts or a unified patch: unified or split layout, word or character marks, collapsed unchanged regions, change navigation and +/\u2212 symbols.', CODE],
	DiffFiles: ['Code', 'A multi-file diff: changed-files tree, per-file collapse, a viewed checkbox, status badges, +/\u2212 stats and n/p navigation across files.', CODE],
	DiffEditor: ['Code', 'Monaco\'s diff editor for editable side-by-side or inline diffs, with the same theme as CodeEditor.', CODE],
	MergeView: ['Code', 'A three-way merge: base, ours and theirs side by side with a result below, one-sided changes applied automatically, per-conflict accept / both / base / edit actions, bind:result with git-style markers and n/p navigation.', CODE],

	// PDF
	PdfViewer: ['PDF', 'An inline pdf.js viewer with hardened defaults for untrusted files: one page at a time, fit page or fit width, whole-page paging by buttons, keys, wheel and swipe, a selectable text layer, jumps to a page, region, fuzzy quote or named destination (goTo reports found, partial or missing), and host-supplied annotation overlays with tooltips, selection and optional drawing.', PDF],
	PdfDialog: ['PDF', 'A PdfViewer in a full-size Dialog, with every viewer prop passed through and goTo forwarded.', PDF],
	ReviewPanel: ['PDF', 'A review list that drives a PdfViewer: items grouped by page (and a Document group), filter segments with counts, previous / next with j/k and [/] keys, host-defined actions with shortcuts, an optional confirmation with an excerpt and a note, auto-advance when an action takes the item out of the filter, a detail snippet, bulk selection and live announcements.', PDF],

	// Network
	Network: ['Network', 'A link-analysis chart on a canvas: people, organisations, events and theme lines joined by fanned, styled links, smooth at thousands of items. Controlled through an op stream (begin, update, end, cancel) that is safe to share with other users, with selection, marquee, drag, resize, bends, inline labels, a keyboard model, a synced screen-reader list and presence cursors.', NETWORK],
	PdfReview: ['PDF', 'A PdfViewer and a ReviewPanel side by side in a SplitPane (stacked on narrow screens), with the review keys scoped to it and goTo, next and previous forwarded.', PDF]
};

/** Source files for components that don't live in src/lib/components. */
export const files = {
	Icon: 'src/lib/icons/Icon.svelte',
	LineChart: 'packages/charts/src/lib/LineChart.svelte',
	BarChart: 'packages/charts/src/lib/BarChart.svelte',
	DonutChart: 'packages/charts/src/lib/DonutChart.svelte',
	Histogram: 'packages/charts/src/lib/Histogram.svelte',
	Sparkline: 'packages/charts/src/lib/Sparkline.svelte',
	ScatterChart: 'packages/charts/src/lib/ScatterChart.svelte',
	DensityChart: 'packages/charts/src/lib/DensityChart.svelte',
	ColorScale: 'packages/charts/src/lib/ColorScale.svelte',
	StatTile: 'packages/charts/src/lib/StatTile.svelte',
	Graph: 'packages/graph/src/lib/Graph.svelte',
	Map: 'packages/map/src/lib/Map.svelte',
	ZoomControl: 'packages/map/src/lib/ZoomControl.svelte',
	Compass: 'packages/map/src/lib/Compass.svelte',
	ScaleBar: 'packages/map/src/lib/ScaleBar.svelte',
	Attribution: 'packages/map/src/lib/Attribution.svelte',
	CodeEditor: 'packages/code/src/lib/CodeEditor.svelte',
	CodeBlock: 'packages/code/src/lib/CodeBlock.svelte',
	PatchText: 'packages/code/src/lib/PatchText.svelte',
	DiffView: 'packages/code/src/lib/DiffView.svelte',
	DiffFiles: 'packages/code/src/lib/DiffFiles.svelte',
	DiffEditor: 'packages/code/src/lib/DiffEditor.svelte',
	MergeView: 'packages/code/src/lib/MergeView.svelte',
	Markdown: 'packages/markdown/src/lib/Markdown.svelte',
	MarkdownEditor: 'packages/markdown/src/lib/MarkdownEditor.svelte',
	Math: 'packages/markdown/src/lib/Math.svelte',
	ChatThread: 'packages/chat/src/lib/ChatThread.svelte',
	ChatMessage: 'packages/chat/src/lib/ChatMessage.svelte',
	ToolCall: 'packages/chat/src/lib/ToolCall.svelte',
	ToolCalls: 'packages/chat/src/lib/ToolCalls.svelte',
	ChatComposer: 'packages/chat/src/lib/ChatComposer.svelte',
	ChatSessions: 'packages/chat/src/lib/ChatSessions.svelte',
	ChatTitle: 'packages/chat/src/lib/ChatTitle.svelte',
	CommentThread: 'packages/chat/src/lib/CommentThread.svelte',
	Comment: 'packages/chat/src/lib/Comment.svelte',
	ThreadEvent: 'packages/chat/src/lib/ThreadEvent.svelte',
	ChatStatus: 'packages/chat/src/lib/ChatStatus.svelte',
	ProposalCard: 'packages/chat/src/lib/ProposalCard.svelte',
	QuestionForm: 'packages/chat/src/lib/QuestionForm.svelte',
	QuestionAnswers: 'packages/chat/src/lib/QuestionAnswers.svelte',
	PdfViewer: 'packages/pdf/src/lib/PdfViewer.svelte',
	PdfDialog: 'packages/pdf/src/lib/PdfDialog.svelte',
	ReviewPanel: 'packages/pdf/src/lib/ReviewPanel.svelte',
	PdfReview: 'packages/pdf/src/lib/PdfReview.svelte',
	Network: 'packages/network/src/lib/Network.svelte'
};

export const categoryOrder = ['Foundations', 'Actions', 'Text & numbers', 'Choice', 'Date & time', 'Files', 'Layout', 'Navigation', 'Overlays', 'Data display', 'Feedback', 'Chat', 'Charts', 'Graph', 'Maps', 'Code', 'PDF', 'Network'];
