import type { Spec } from './combos';

const B = [false, true] as const;
const intents5 = ['primary', 'neutral', 'success', 'warning', 'danger'] as const;
const intents4 = ['primary', 'success', 'warning', 'danger'] as const;
const sizes3 = ['sm', 'md', 'lg'] as const;
const sizes2 = ['sm', 'md'] as const;
/** `'none'` stands for “prop not set”. */
const N = 'none';

/**
 * Every optional feature of every component, with the values it takes.
 * Every entry is covered pairwise (see combos.ts): each option value renders, and every pair of
 * values appears together. (With ≤2 options this equals the full product.) The cartesian product
 * added ~30k tests with no extra coverage, so `mode: 'full'` is reserved for a spec that needs it.
 * Builders in components.ts translate these symbolic values into real props.
 */
export const specs: Record<string, Spec> = {
	// ───────────── actions
	Button: { options: { variant: ['filled', 'tonal', 'outlined', 'minimal'], intent: [...intents5, 'secondary', 'accent'], size: sizes3, icon: B, rightIcon: B, loading: B, disabled: B, href: B, label: B, pressed: B, count: [N, 3, 120], anchor: [N, 'blank'] }, where: (c) => !!c.href || c.anchor === N, mode: 'pairwise' },
	ProviderButton: { options: { provider: ['google', 'microsoft', 'apple', 'facebook', 'github', 'acme', 'okta', 'tweaked'], theme: ['light', 'dark', 'neutral', 'auto'], shape: ['rectangular', 'pill'], text: ['signin', 'signup', 'continue'], iconOnly: B, loading: B, disabled: B, href: B }, mode: 'pairwise' },
	ButtonGroup: { options: { vertical: B, fill: B, count: [1, 2, 3], variant: ['filled', 'outlined'] }, mode: 'pairwise' },
	SegmentedControl: { options: { size: sizes2, fill: B, icons: B, labels: B, value: [N, 'b'], disabledOption: B }, where: (c) => !!(c.icons || c.labels), mode: 'pairwise' },
	Toolbar: { options: { orientation: ['horizontal', 'vertical'], overflow: ['wrap', 'scroll', 'menu'], disabledItem: B, input: B, segmented: B }, mode: 'pairwise' },
	SplitButton: { options: { variant: ['filled', 'tonal', 'outlined'], intent: intents5, size: sizes3, icon: B, disabledItem: B, meta: B, descriptions: B }, mode: 'pairwise' },
	MenuButton: { options: { variant: ['filled', 'tonal', 'outlined', 'minimal'], intent: ['neutral', 'primary', 'danger'], size: sizes3, iconOnly: B, align: ['start', 'end'], icon: B, meta: B, descriptions: B }, mode: 'pairwise' },
	Menu: { options: { icons: B, shortcuts: B, nested: B, checked: B, disabled: B, danger: B, dividers: B, headings: B, meta: B, descriptions: B }, mode: 'pairwise' },
	ContextMenu: { options: { nested: B, icons: B, disabled: B, meta: B, descriptions: B }, mode: 'pairwise' },

	// ───────────── text & numbers
	Input: { options: { label: B, hint: B, error: B, icon: B, right: B, size: sizes3, disabled: B, placeholder: B, value: ['', 'abc'] }, mode: 'pairwise' },
	Textarea: { options: { label: B, hint: B, error: B, autosize: B, rows: [2, 5], mono: B, minRows: [N, 1, 6], maxRows: [N, 4], disabled: B, value: ['', 'one\ntwo'] }, mode: 'pairwise' },
	NumberInput: { options: { label: B, hint: B, error: B, min: [N, 0], max: [N, 10], step: [1, 0.5], disabled: B, placeholder: B, value: [null, 5] }, mode: 'pairwise' },
	PhoneInput: { options: { label: B, hint: B, error: B, disabled: B, size: sizes3, country: ['1', '44'], value: ['', '+15551234567'] }, mode: 'pairwise' },
	CurrencyInput: { options: { label: B, hint: B, error: B, disabled: B, size: sizes3, currency: ['USD', 'EUR', 'JPY'], locale: ['en-US', 'de-DE'], value: [null, 1234.5] }, mode: 'pairwise' },
	CardInput: { options: { label: B, hint: B, error: B, disabled: B, size: sizes3, value: ['', '4242424242424242', '378282246310005'] }, mode: 'pairwise' },
	EditableText: { options: { affordance: ['icon', 'underline', 'none'], multiline: B, selectAll: B, disabled: B, placeholder: B, value: ['', 'hello world'] }, mode: 'pairwise' },
	InputGroup: { options: { kind: ['input-button', 'addon-input-addon', 'select-input', 'number-select', 'combobox-button', 'multiselect-button', 'taginput-button', 'date-time', 'daterange-button', 'time-time', 'datetime', 'duration-menu', 'color-input', 'split-input', 'segmented-input', 'textarea-button', 'buttons'], label: B, hint: B, error: B, size: sizes3, vertical: B, disabled: B }, mode: 'pairwise' },
	FormGroup: { options: { labelFor: B, helper: B, error: B, required: B, inline: B }, mode: 'pairwise' },

	// ───────────── choice
	Select: { options: { label: B, searchable: B, disabled: B, error: B, size: sizes3, value: [N, 'a'], placeholder: B, many: B }, mode: 'pairwise' },
	Combobox: { options: { label: B, allowCustom: B, showDetail: B, disabled: B, error: B, async: B, value: [N, 'a'], placeholder: B }, mode: 'pairwise' },
	MultiSelect: { options: { label: B, allowCreate: B, disabled: B, error: B, async: B, value: [[], ['a', 'b']], placeholder: B }, mode: 'pairwise' },
	TagInput: { options: { label: B, semicolon: B, allowDuplicates: B, validate: B, disabled: B, error: B, suggestions: B, notes: B, warns: B, value: [[], ['x']] }, mode: 'pairwise' },
	CheckboxGroup: { options: { label: B, description: B, error: B, orientation: ['vertical', 'horizontal'], disabled: B, optionDisabled: B, optionDescriptions: B, value: [[], ['b']] }, mode: 'pairwise' },
	Checkbox: { options: { checked: B, indeterminate: B, disabled: B, hint: B, children: B, label: B, description: B }, mode: 'pairwise' },
	Switch: { options: { checked: B, disabled: B, children: B, label: B, description: B }, mode: 'pairwise' },
	RadioGroup: { options: { label: B, orientation: ['vertical', 'horizontal'], disabled: B, optionDisabled: B, value: [N, 'b'], descriptions: B }, mode: 'pairwise' },
	Slider: { options: { range: B, nullable: B, marks: B, disabled: B, label: B, step: [1, 5, 0.5], format: B, bounds: ['0-100', '-50-50'] }, mode: 'pairwise' },
	ColorPicker: { options: { label: B, alpha: B, disabled: B, error: B, swatches: B, value: ['#1f5fbf', '#e87ba4cc'] }, mode: 'pairwise' },

	// ───────────── date & time
	Calendar: { options: { mode: ['single', 'range'], min: B, max: B, weekStart: [0, 1, 6], disabledDate: B, locale: ['en-US', 'de-DE'], value: [N, 'set'] }, mode: 'pairwise' },
	DatePicker: { options: { label: B, min: B, max: B, disabled: B, error: B, weekStart: [0, 1], value: [N, '2026-03-15'], placeholder: B }, mode: 'pairwise' },
	DateRangePicker: { options: { label: B, min: B, max: B, presets: B, disabled: B, error: B, value: [{}, { start: '2026-03-10', end: '2026-03-20' }] }, mode: 'pairwise' },
	TimePicker: { options: { label: B, hour12: B, step: [1, 5, 15], disabled: B, error: B, placeholder: B, value: [N, '14:30'] }, mode: 'pairwise' },
	DateTimePicker: { options: { label: B, min: B, max: B, hour12: B, step: [5, 15], disabled: B, error: B, value: [N, '2026-03-15T14:30'] }, mode: 'pairwise' },
	DateTimeRangePicker: { options: { label: B, min: B, max: B, presets: B, hour12: B, step: [5, 15], disabled: B, error: B, value: [{}, { start: '2026-03-10T09:00', end: '2026-03-12T17:30' }] }, mode: 'pairwise' },
	TimeRangePicker: { options: { label: B, hour12: B, allowOvernight: B, step: [5, 30], disabled: B, error: B, value: [{}, { start: '09:00', end: '17:00' }, { start: '22:00', end: '06:00' }] }, mode: 'pairwise' },
	DurationInput: { options: { label: B, units: ['dhm', 'hm', 'ms', 'dhms'], min: [0, 60], max: [N, 86400], presets: B, disabled: B, error: B, placeholder: B, value: [null, 5400] }, mode: 'pairwise' },
	FileUpload: { options: { accept: [N, '.csv'], list: B, prompt: B, multiple: B, maxSize: [N, 1000], maxFiles: [N, 2], upload: B, hint: B, disabled: B }, mode: 'pairwise' },

	// ───────────── layout
	Card: { options: { padding: ['none', 'sm', 'md'], elevation: [0, 1, 2, 3], kind: ['static', 'link', 'button'], header: B, footer: B, children: B, media: B, actions: B }, where: (c) => (c.kind === 'static' || !!(c.header || c.footer || c.children || c.media || c.actions)) && !(c.kind === 'button' && c.actions), mode: 'pairwise' },
	Page: { options: { compact: B, inset: [N, 'zero', 'sm'], fill: B, icon: B, subtitle: B, meta: B, actions: B, toolbar: B, level: [N, 2] }, mode: 'pairwise' },
	PageHeader: { options: { compact: B, inset: [N, 'zero', 'sm'], icon: B, subtitle: B, meta: B, actions: B, toolbar: B, longTitle: B, level: [N, 2] }, mode: 'pairwise' },
	PageShell: { options: { fill: B, compact: B }, mode: 'pairwise' },
	IconTile: { options: { size: sizes2, iconKind: ['def', 'snippet', 'name'] }, mode: 'pairwise' },
	ItemList: { options: { href: [false, 'all', 'some'], onselect: B, rich: B, meta: B, actions: B, bordered: B, dense: B, count: [0, 3], empty: [N, 'text', 'snippet'] }, mode: 'pairwise' },
	CardGrid: { options: { href: B }, mode: 'pairwise' },
	Panel: { options: { collapsible: B, open: B, subtitle: B, icon: B, actions: B }, mode: 'pairwise' },
	FloatingPanel: { options: { anchor: ['top-left', 'top-right', 'bottom-left', 'bottom-right'], stack: B, autohide: B, title: B, withActions: B, toggle: ['touch', 'always', 'never'], open: B, padding: ['none', 'sm', 'md'] }, mode: 'pairwise' },
	Accordion: { options: { multiple: B, open: [[], ['a'], ['a', 'b']], disabledItem: B }, mode: 'pairwise' },
	SplitPane: { options: { orientation: ['horizontal', 'vertical'], size: [30, 50, 80], minFirst: [0, 120], nested: B, defaultSize: [50, 25] }, mode: 'pairwise' },
	Divider: { options: { vertical: B, label: B }, mode: 'pairwise' },
	Heading: { options: { level: [1, 2, 3, 4, 5, 6], size: [N, 'sm', '2xl', '4xl'] }, mode: 'pairwise' },
	Text: { options: { size: ['xs', 'md', 'xl'], tone: ['default', 'muted', 'primary', 'danger'], as: ['p', 'span'], mono: B, numeric: B }, mode: 'pairwise' },
	Eyebrow: { options: { tone: ['primary', 'muted', 'default'], as: ['p', 'span'] }, mode: 'pairwise' },
	Overline: { options: { as: ['p', 'span'] }, mode: 'pairwise' },
	Link: { options: { href: ['internal', 'external', 'origin'], external: [N, true, false] }, mode: 'pairwise' },
	AspectRatio: { options: { ratio: [N, 1, '4/3', '21:9'] }, mode: 'pairwise' },
	Image: { options: { src: ['ok', 'broken'], ratio: [N, 1], fit: ['cover', 'contain'], placeholder: B }, mode: 'pairwise' },
	ImageCompare: { options: { source: ['url', 'snippet'], orientation: ['horizontal', 'vertical'], checkerboard: B, toolbar: B, mode: ['split', 'side-by-side', 'before', 'after'], fit: ['contain', 'cover'] }, mode: 'pairwise' },
	DescriptionList: { options: { layout: ['stacked', 'inline', 'grid'], dividers: B, source: ['items', 'children'] }, mode: 'pairwise' },
	List: { options: { ordered: B, marker: ['disc', 'check', 'dash', 'none'], gap: [1, 2, 3, 4, 5, 6], size: sizes2, plain: B, lead: B, leadWeight: ['medium', 'semibold', 'bold'] }, mode: 'pairwise' },
	Scroller: { options: { snap: ['start', 'center', 'none'], controls: B, fade: B, itemWidth: [N, '160px'], gap: [1, 4, 8], count: [1, 5], wrapped: B, theme: ['light', 'dark'], density: ['compact', 'default', 'comfortable'], narrow: B }, mode: 'pairwise' },
	Stat: { options: { content: ['string', 'snippet'], tone: ['default', 'primary'], size: ['md', 'lg'], align: ['start', 'center'], theme: ['light', 'dark'], density: ['compact', 'default', 'comfortable'], narrow: B }, mode: 'pairwise' },
	Prose: { options: { as: ['div', 'article'], size: ['sm', 'md', 'lg'], maxWidth: [N, '40ch'], wrap: B, theme: ['light', 'dark'], density: ['compact', 'default', 'comfortable'], narrow: B }, mode: 'pairwise' },
	Container: { options: { size: ['sm', 'md', 'lg', 'full'], as: ['div', 'main'] }, mode: 'pairwise' },
	Stack: { options: { gap: [1, 4, 8], align: ['start', 'center', 'end', 'stretch'], as: ['div', 'section'] }, mode: 'pairwise' },
	Cluster: { options: { gap: [1, 4, 8], align: ['start', 'center', 'end', 'baseline', 'stretch'], justify: ['start', 'center', 'end', 'between'] }, mode: 'pairwise' },
	Grid: { options: { min: ['8rem', '16rem'], gap: [2, 6], as: ['div', 'section'] }, mode: 'pairwise' },
	GridLayout: { options: { cols: [12, 6], editable: B, handle: B, breakpoints: B, withStatic: B }, mode: 'pairwise' },
	Band: { options: { background: ['surface', 'container', 'primary'], padding: [6, 10], size: ['md', 'full'] }, mode: 'pairwise' },
	Hero: { options: { eyebrow: B, lede: B, actions: B, media: B, align: ['start', 'center'], level: [1, 2] }, mode: 'pairwise' },
	Dialog: { options: { size: [...sizes3, 'xl', 'full'], footer: B, alert: B }, mode: 'pairwise' },
	DialogHost: { options: { kind: ['alert', 'confirm', 'prompt'], intent: ['primary', 'warning', 'danger'], multiline: B }, where: (c) => c.kind === 'prompt' || !c.multiline, mode: 'pairwise' },
	Alert: { options: { intent: ['primary', 'warning', 'danger'], cancelLabel: B, confirmLabel: B }, mode: 'pairwise' },
	Drawer: { options: { position: ['left', 'right', 'bottom'], size: sizes3, footer: B }, mode: 'pairwise' },
	Tooltip: { options: { placement: ['top', 'bottom', 'left', 'right'], delay: [0, 200], shortcut: B, rich: B }, mode: 'pairwise' },
	Tabs: { options: { variant: ['line', 'pill', 'document'], count: [2, 4], iconOnly: B, overflow: [N, 'menu'], disabledTab: B, icons: B, value: [N, 'b'], closable: B, dirty: B }, where: (c) => c.variant === 'document' || (!c.closable && !c.dirty), mode: 'pairwise' },
	Tour: { options: { mode: ['steps', 'overview'], missing: B, content: B, plain: B, intro: B, connector: [N, 'curve', 'straight', 'off'], markers: [true, false], group: B, stepper: [N, 'dots', 'segments'], stepTitles: B, overview: B, tourLabel: B, late: [N, 'sync', 'async'] }, mode: 'pairwise' },
	HoverCard: { options: { placement: ['top', 'bottom', 'left', 'right'], load: B, timing: ['fast', 'default'] }, mode: 'pairwise' },
	FormSpread: { options: { kind: ['input', 'input-number', 'textarea', 'select', 'multiselect', 'combobox', 'checkbox', 'checkboxgroup', 'radio', 'switch', 'number', 'date', 'time', 'datetime'] }, mode: 'pairwise' },
	Stepper: { options: { orientation: ['horizontal', 'vertical'], clickable: B, current: [0, 1, 3], descriptions: B, optional: B, error: B, panel: B }, mode: 'pairwise' },
	Tree: { options: { checkable: B, lazy: B, expanded: [[], ['a']], selected: [N, 'a1'], icons: B, disabledNode: B }, mode: 'pairwise' },
	TreeSelect: { options: { label: B, multiple: B, leafOnly: B, clearable: B, disabled: B, error: B, placeholder: B, fullPath: B, value: [N, 'paris'] }, mode: 'pairwise' },
	TransferList: { options: { label: B, hint: B, error: B, disabled: B, searchable: B, optionDisabled: B, descriptions: B, value: [[], ['b']] }, mode: 'pairwise' },
	TreeAdvanced: { options: { virtual: B, multiple: B, draggable: B, menu: B, actions: B, activate: B }, mode: 'pairwise' },
	Breadcrumbs: { options: { count: [1, 3, 7], max: [3, 5], hrefs: B, handlers: B }, mode: 'pairwise' },
	NavLink: { options: { current: B, icon: B, variant: ['default', 'inline'] }, mode: 'pairwise' },
	NavList: { options: { orientation: ['horizontal', 'vertical'], items: B, variant: ['default', 'inline'] }, mode: 'pairwise' },
	Footer: { options: { variant: ['plain', 'bordered'], start: B, center: B, end: B, free: B, brand: B, meta: B, links: B, contained: B }, where: (c) => (!c.free || (!c.start && !c.center && !c.end && !c.brand && !c.meta && !c.links)) && (!(c.brand || c.meta || c.links) || (!c.start && !c.center && !c.end)), mode: 'pairwise' },
	SkipLink: { options: { href: [N, '#content'], label: B }, mode: 'pairwise' },
	Navbar: { options: { brand: B, start: B, center: B, end: B, sticky: B, variant: ['solid', 'translucent'], elevated: B, menu: B, menuAlign: ['center', 'end'], contained: B }, mode: 'pairwise' },
	Sidebar: { options: { shortcut: B, collapsed: B, active: [N, 'b'], headings: B, children: B, badges: B, hrefs: B }, mode: 'pairwise' },
	BottomNav: { options: { showBelow: [99999, 640, 400], current: B, icons: B, items: [2, 4] } },
	BottomSheet: { options: { snaps: [N, 'px'], snap: [0, 1, 2], field: B } },
	Shell: { options: { header: B, sidebar: B, aside: B, footer: B, sidebarCollapsed: B, asideOpen: B, theme: ['system', 'light', 'dark'], narrow: B }, mode: 'pairwise' },

	// ───────────── data & feedback
	DataTable: {
		options: { pagination: B, virtual: B, selectable: B, columnMenu: B, filterable: [false, 'row', 'menu', 'both'], remote: B, tree: B, toolbar: B, cell: B, infinite: B, rows: [0, 7, 60], pageSize: [5, 10] },
		where: (c) => !(c.virtual && c.pagination) && !(c.infinite && c.pagination) && !(c.rows === 0 && (c.tree || c.infinite)),
		mode: 'pairwise'
	},
	DataTableResize: { options: { host: ['plain', 'card', 'dialog', 'drawer', 'aside'], virtual: B, wide: B, pagination: B }, where: (c) => !(c.virtual && c.pagination), mode: 'pairwise' },
	DataTableGroup: { options: { mode: ['header', 'span'], detail: ['none', 'always', 'expand'], virtual: B, byFn: B, custom: B }, mode: 'pairwise' },
	DataTableOps: { options: { virtual: B, pagination: B, selectable: B, loading: B, stale: B, menu: B, cancel: B, showStatus: B }, where: (c) => !(c.virtual && c.pagination), mode: 'pairwise' },
	DataTableEdit: { options: { host: ['flex', 'grid', 'fixed'], fill: ['height', 'none'], virtual: B, tree: B, selectable: B, custom: B, count: [5, 200] }, where: (c) => !(c.virtual && c.count === 5), mode: 'pairwise' },
	DataTableHeader: { options: { mode: ['icons', 'snippet', 'extra', 'plain', 'types'] }, mode: 'pairwise' },
	DataTableCells: { options: { mode: ['none', 'column', 'table', 'fallback', 'both'] }, mode: 'pairwise' },
	Table: { options: { caption: B, columns: ['simple', 'aligned', 'none'], dense: B, striped: B, hover: B, borders: ['rows', 'all', 'none'], sticky: B, rows: [3, 8] }, mode: 'pairwise' },
	ReorderList: { options: { buttons: B, handles: B, selected: [N, 'b'], count: [2, 3], reorderable: B, details: B, actions: B, actionsOn: ['always', 'hover'] }, mode: 'pairwise' },
	Timeline: { options: { timeWidth: [N, 'auto', '140px', 120], longTime: B, kinds: B, icons: B, descriptions: B, body: B, count: [0, 1, 5] }, mode: 'pairwise' },
	RelativeTime: { options: { numeric: ['auto', 'always'], live: B, now: B } },
	TextDiff: { options: { source: ['strings', 'tokens'], identical: B } },
	Tag: { options: { intent: ['neutral', ...intents4, 'secondary', 'accent'], variant: ['tonal', 'outlined'], size: sizes2, icon: B, removable: B, clickable: B, extras: B }, mode: 'pairwise' },
	ToggleChip: { options: { intent: ['primary', 'secondary', 'accent', 'neutral', 'success', 'warning', 'danger'], size: sizes2, pressed: B, icon: B, check: B, disabled: B }, mode: 'pairwise' },
	ChipGroup: { options: { multiple: B, allowEmpty: [N, true, false], value: [N, 'rust'], icons: B, check: B, size: sizes2, disabledOption: B, desc: [N, 'inline', 'list'] }, where: (c) => c.desc === N || (c.size === 'md' && !c.check), mode: 'pairwise' },
	TypeGlyph: { options: { kind: [N, 'string', 'number', 'boolean', 'datetime', 'geo', 'json', 'ref', 'vector', 'sensitive'], type: [N, 'timestamptz', 'int[]'], label: [N, true, 'Custom'], size: [16, 20] }, mode: 'pairwise' },
	CommandPaletteTrigger: { options: { placeholder: B, shortcut: [N, 'mod+k', 'none'], collapse: [N, 0] }, mode: 'pairwise' },
	Badge: { options: { intent: ['neutral', 'primary', 'secondary', 'accent', 'success', 'warning', 'danger'], status: [N, 'failed', 'Running', 'weird'], dot: B, icon: B, extras: B }, mode: 'pairwise' },
	Avatar: { options: { size: sizes3, src: ['none', 'broken', 'inline'], status: [N, 'success', 'warning', 'danger'], name: ['Ada Lovelace', 'X', 'Ünïcode Ñame'] }, mode: 'pairwise' },
	AvatarGroup: { options: { max: [2, 4], size: sizes3, count: [1, 3, 8] }, mode: 'pairwise' },
	Callout: { options: { intent: ['primary', 'accent', 'success', 'warning', 'danger', 'neutral'], title: B, icon: B, onclose: B, actions: B, children: B }, mode: 'pairwise' },
	Spinner: { options: { size: [16, 24, 40], value: [N, 0, 50, 100], intent: ['primary', 'success', 'warning', 'danger', 'neutral'] }, mode: 'pairwise' },
	ProgressBar: { options: { value: [N, 0, 50, 100], indeterminate: B, intent: ['primary', 'success', 'warning', 'danger', 'neutral'], label: B, showValue: B, size: sizes2 }, mode: 'pairwise' },
	Skeleton: { options: { variant: ['text', 'rect', 'circle', 'table', 'tree', 'card', 'header'], lines: [1, 3], width: B, height: B, rows: [N, 3] }, mode: 'pairwise' },
	DesktopOnly: { options: { gate: ['on', 'off'], what: [N, 'The SQL workbench'], summary: B }, mode: 'pairwise' },
	EmptyState: { options: { icon: [N, 'search'], intent: ['neutral', 'danger'], description: B, actions: B }, mode: 'pairwise' },
	FormDialog: { options: { mode: ['declarative', 'imperative'], theme: ['light', 'dark'], density: ['compact', 'default', 'comfortable'], description: B, required: B, hint: B, withCustom: B, size: sizes3 }, mode: 'pairwise' },
	Toaster: { options: { intent: ['primary', ...intents4.slice(1)], timeout: [0, 5000], count: [1, 3] }, mode: 'pairwise' },

	// ───────────── visualisation
	LineChart: { options: { area: B, stacked: [false, true, 'percent'], zeroBaseline: B, directLabels: B, series: [1, 3, 8], nulls: B, dates: B, title: B, subtitle: B }, mode: 'pairwise' },
	BarChart: { options: { stacked: [false, true, 'percent'], horizontal: B, showValues: B, series: [1, 3, 8], negatives: B, cats: [1, 5, 12], title: B }, mode: 'pairwise' },
	DonutChart: { options: { slices: [1, 3, 8, 12], centerLabel: B, format: B, title: B, size: [160, 220] }, mode: 'pairwise' },
	Histogram: { options: { bins: ['auto', 5, 30], domain: B, data: ['few', 'many', 'empty'], title: B, range: B }, mode: 'pairwise' },
	Sparkline: { options: { values: ['flat', 'trend', 'nulls', 'single'], width: [60, 120], height: [20, 28] }, mode: 'pairwise' },
	ScatterChart: { options: { points: [1, 12, 40], groups: [0, 3, 8], size: B, labels: B, axisLabels: B, title: B }, mode: 'pairwise' },
	DensityChart: { options: { points: [1, 500, 30000], typed: B, groups: [0, 3], axisLabels: B, title: B, highlight: B, tooltip: B }, mode: 'pairwise' },
	FloatingTip: { options: { open: B, content: ['text', 'none'], rich: B, at: ['top-left', 'bottom-right'] }, mode: 'pairwise' },
	ColorScale: { options: { palette: ['sequential', 'diverging'], vertical: B, mid: B, caption: B, label: B }, mode: 'pairwise' },
	StatTile: { options: { size: ['md', 'sm'], value: ['number', 'text'], format: B, delta: [N, 'up', 'down', 'zero'], good: ['up', 'down'], spark: B }, mode: 'pairwise' },
	Graph: {
		options: { edgeType: ['bezier', 'straight', 'step', 'smoothstep', 'avoid'], direction: ['LR', 'TB'], minimap: B, minimapPosition: ['bottom-right', 'bottom-left'], connectable: B, editable: B, nodeTypes: B, node: B, body: B, edgeLabel: B, ports: B, animated: B },
		mode: 'pairwise'
	},
	GraphExplorer: {
		options: { layout: ['layered', 'force', 'radial'], shapes: B, legend: B, editable: B, minimap: B },
		mode: 'pairwise'
	},
	Map: { options: { basemap: ['none'], markers: B, geojson: B, popup: B, toolbar: B, selected: [N, 'a'], fitOnLoad: B }, mode: 'pairwise' },
	MapControls: { options: { which: ['zoom', 'compass', 'scale', 'attribution', 'all'], reveal: ['always', 'proximity'], extra: B, segmented: B }, mode: 'pairwise' },

	// ───────────── code
	CodeEditor: { options: { language: ['sql', 'typescript', 'json', N], dialect: [N, 'postgres', 'mysql', 'sqlite', 'mssql'], schema: B, typescript: B, readonly: B, minimap: B, lineNumbers: B, wordWrap: B, markers: B, handlers: B, autoSurround: [N, 'never', 'quotes'], autoClosingBrackets: [N, 'never'], autoClosingQuotes: [N, 'never'], files: B }, mode: 'pairwise' },
	CodeTabs: { options: { handlers: B }, mode: 'pairwise' },
	CodeBlock: { options: { language: ['sql', 'json', N], dialect: [N, 'postgres', 'sqlite'], lineNumbers: B, wrap: B, maxHeight: B, copy: B }, mode: 'pairwise' },
	PatchText: { options: { lineNumbers: B, wrap: B, maxHeight: B }, mode: 'pairwise' },
	DiffView: { options: { source: ['text', 'patch'], layout: ['unified', 'split', 'inline-word'], granularity: ['word', 'char', 'line'], collapse: B, language: ['ts', 'none'], toolbar: B, annotations: B, actions: B, detectMoves: B, virtualize: B, overview: [N, true, false], selection: B, wrap: [true, false], load: B }, mode: 'pairwise' },
	DiffFiles: { options: { source: ['files', 'patch'], layout: ['unified', 'split', 'inline-word'], tree: B, detectMoves: B, virtualize: B, extra: [N, 'above', 'below'], attrs: B, load: B }, mode: 'pairwise' },
	MergeView: { options: { theme: ['light', 'dark'], narrow: B, sample: ['conflicts', 'clean', 'empty'], language: ['ts', 'none'] }, mode: 'pairwise' },
	DiffEditor: { options: { sideBySide: B, readonly: B, language: ['sql', 'none'] }, mode: 'pairwise' },
	Markdown: { options: { sample: ['plain', 'rich', 'code', 'xss', 'table', 'gfm', 'empty'], offset: [2, 0] }, mode: 'pairwise' },
	MarkdownOverrides: { options: { via: ['markdown', 'message', 'codeblock', 'prop', 'thread', 'both'] }, mode: 'pairwise' },
	ChatThread: { options: { count: [0, 3, 30], streaming: B }, mode: 'pairwise' },
	ChatKit: { options: { theme: ['light', 'dark'], density: ['compact', 'default', 'comfortable'], narrow: B }, mode: 'pairwise' },
	ChatMessage: { options: { role: ['user', 'assistant'], text: ['plain', 'rich', 'empty'], streaming: B, typing: B, tools: B, children: B, markdown: B, plain: B, reasoning: [N, 'plain', 'rich'], show: [N, true, false] }, mode: 'pairwise' },
	ChatReasoning: { options: { shown: B, key: B, own: [N, true, false], streaming: B }, mode: 'pairwise' },
	ToolCalls: { options: { count: [1, 8, 20], variant: ['chip', 'row'], details: [N, 'dialog', 'inline'] }, mode: 'pairwise' },
	LayerSheet: { options: { host: ['shell', 'drawer'], kind: ['tool', 'select', 'menu', 'context', 'tooltip', 'nested', 'button-tip'] }, mode: 'pairwise' },
	ToolDrawer: { options: { position: ['bottom', 'right'], details: [N, 'dialog', 'inline'] }, mode: 'pairwise' },
	ToolCall: { options: { status: ['pending', 'awaiting', 'in_progress', 'completed', 'failed'], summary: B, name: ['plain', 'mcp'], format: B, details: B, open: B, variant: ['row', 'chip'], mode: [N, 'dialog', 'inline'], data: [N, 'input', 'full', 'error'], leading: B }, where: (c) => !c.open || !!c.details || c.data !== N, mode: 'pairwise' },
	ChatComposerRef: { options: { trim: [true, false] }, mode: 'pairwise' },
	ChatComposer: { options: { sendOn: ['enter', 'mod-enter'], busy: B, minRows: [1, 3], value: ['', 'hi'], actions: B, maxRows: [3, 8], disabled: B }, mode: 'pairwise' },
	ChatSessions: { options: { archived: B, empty: B, titleRow: B }, mode: 'pairwise' },
	ChatTitle: { options: { actions: B, rename: B }, mode: 'pairwise' },
	ChatStatus: { options: { variant: ['progress', 'error'], label: B, children: B }, where: (c) => !!(c.label || c.children), mode: 'pairwise' },
	QuestionAnswers: { options: { set: ['mixed', 'single'], declined: B }, mode: 'pairwise' },
	QuestionForm: { options: { set: ['mixed', 'single', 'multi', 'optional'], allowOther: B, skip: B, tabs: [false, true] }, mode: 'pairwise' },
};
