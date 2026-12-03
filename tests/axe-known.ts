/**
 * Axe violations that are known and not fixed yet, by harness component name (issue #283).
 * The matrix (axe-matrix.spec.ts) tolerates exactly these rule ids for that component and FAILS when a listed rule no longer
 * occurs in any sampled combination, so the list can only shrink: delete the entry together with its fix.
 * Every entry says why it is not fixed and what the fix would be.
 */
export type KnownAxe = { rule: string; reason: string; todo: string };

const TARGET = 'WCAG 2.2 target size (24px): the dense/compact controls are smaller by design and rely on the spacing exception only at default density';
const NAME = 'The aria-label differs from the visible text (label-in-name, WCAG 2.5.3): voice-control users saying the visible words do not match';
const PDF_TARGET = "The document's own links (and the annotations a host draws over its text) are hit areas at the size and place the PDF gives them, e.g. ~10px for a link around a 12pt line: an essential presentation that 2.5.8 exempts, which axe cannot tell";
const PDF_TODO = 'Give each hit area an invisible 24px minimum that overflows the drawn box where neighbours allow';
const CONTRAST_DISABLED = 'Disabled/placeholder-style text is drawn with the muted token; axe does not treat these elements as inactive controls';

export const knownAxe: Record<string, KnownAxe[]> = {
	AppShell: [{ rule: 'label-content-name-mismatch', reason: 'Without an avatarUrl the account trigger shows the Avatar initials ("JD"), which are not part of its name ("Account: Jane Doe"); the Avatar is aria-hidden, but axe reads its visible text', todo: 'Decide whether avatar initials count as a visible label; if so, name the trigger with them or draw the initials without text nodes' }],
	ButtonGroup: [{ rule: 'target-size', reason: TARGET, todo: 'Raise the minimum hit area of sm buttons in a group to 24px (padding, not visual size)' }],
	CardInput: [{ rule: 'color-contrast', reason: 'The card-brand badge shown while the field is disabled uses the muted on-surface token (2.4:1)', todo: 'Use on-surface-variant for the brand text, or exempt it by marking it aria-disabled' }],
	ChatMessage: [{ rule: 'color-contrast', reason: 'The streaming "thinking" label uses the disabled-text token (2.5:1)', todo: 'Use on-surface-variant for .thinking' }],
	ChatReasoning: [{ rule: 'color-contrast', reason: 'The reasoning summary text uses the disabled-text token', todo: 'Use on-surface-variant for the summary' }],
	ChatSessions: [{ rule: 'target-size', reason: TARGET, todo: 'Enlarge the per-session action buttons' }],
	ColorScale: [{ rule: 'aria-allowed-role', reason: '<figure role="img"> is not an allowed role for figure; tests rely on the figure/figcaption markup', todo: 'Render a div role="img" with a plain caption element (and update the figcaption specs)' }],
	DataTable: [{ rule: 'empty-table-header', reason: 'The filter row has an empty <th> for columns that cannot be filtered and for the selection column', todo: 'Give those cells a visually hidden label, or use <td>' }],
	DataTableGroup: [
		{ rule: 'aria-conditional-attr', reason: 'Expandable rows carry aria-expanded inside a role=grid, which only treegrid rows support', todo: 'Use role=treegrid when rows expand (getChildren, groups, detail)' },
		{ rule: 'empty-table-header', reason: 'The filter row has an empty <th> for columns without a filter', todo: 'Give those cells a visually hidden label, or use <td>' }
	],
	DataTableOps: [{ rule: 'color-contrast', reason: 'Rows of a stale (re-loading) table are dimmed on purpose while the new data loads (3.8:1)', todo: 'Dim with a method that keeps 4.5:1 for the text, e.g. a loading overlay' }],
	DataTableResize: [{ rule: 'empty-table-header', reason: 'The filter row has an empty <th> for columns without a filter', todo: 'Give those cells a visually hidden label, or use <td>' }],
	DensityChart: [{ rule: 'aria-allowed-role', reason: 'It embeds ColorScale, which is a <figure role="img">', todo: 'Fixed together with ColorScale' }],
	DiffFiles: [{ rule: 'label-content-name-mismatch', reason: NAME, todo: 'Start the aria-label of the hunk copy buttons with their visible text' }],
	DiffView: [{ rule: 'label-content-name-mismatch', reason: NAME, todo: 'Start the aria-label of the hunk copy buttons with their visible text' }],
	EventCalendar: [
		{ rule: 'target-size', reason: TARGET, todo: 'Make all-day and "now" event chips at least 24px tall' },
		{ rule: 'label-content-name-mismatch', reason: NAME, todo: 'Put the visible day number at the start of the day button label' }
	],
	FileUpload: [
		{ rule: 'label-content-name-mismatch', reason: 'The drop zone is a role=button named "Upload files" while its visible text says "Drop files here or browse"', todo: 'Name it from its visible prompt (aria-labelledby the prompt)' },
		{ rule: 'nested-interactive', reason: 'The zone (role=button) contains the native file input and the "browse" link', todo: 'Move the input out of the button, or make the zone a <label> for it' }
	],
	GanttChart: [{ rule: 'scrollable-region-focusable', reason: 'The timeline pane scrolls and holds nothing focusable; the task grid beside it is the keyboard surface', todo: 'Give the timeline a tab stop (it needs a name and arrow-key scrolling)' }],
	PdfViewer: [{ rule: 'target-size', reason: PDF_TARGET, todo: PDF_TODO }],
	PdfReview: [{ rule: 'target-size', reason: `It embeds a PdfViewer with annotations. ${PDF_TARGET}`, todo: 'Fixed together with PdfViewer' }],
	InputGroup: [{ rule: 'target-size', reason: TARGET, todo: 'Enlarge the add-on buttons' }],
	Menu: [{ rule: 'label-content-name-mismatch', reason: NAME, todo: 'Include the visible label in the aria-label of items that also show a description or shortcut' }],
	ProviderButton: [{ rule: 'color-contrast', reason: 'White on the Facebook brand blue is 4.23:1; brand guidelines fix the colour', todo: 'Darken the brand fill slightly or use a dark label' }],
	SkipLink: [{ rule: 'skip-link', reason: 'The harness page has no #main for the link to jump to; real pages do', todo: 'Mount SkipLink in the harness with a focusable target' }],
	Slider: [{ rule: 'color-contrast', reason: CONTRAST_DISABLED, todo: 'Keep the label and value at 4.5:1 when disabled' }],
	TableOfContents: [{ rule: 'empty-heading', reason: 'The harness document deliberately contains a blank <h2> to prove the contents skip it', todo: 'None: fixture content' }],
	Tabs: [{ rule: 'aria-required-children', reason: 'Closable document tabs hold the close button, a non-tab interactive child, inside the tablist', todo: 'Restructure so only role=tab elements are owned by the tablist' }],
	Tag: [{ rule: 'target-size', reason: TARGET, todo: 'Enlarge the remove button of removable tags' }],
	Toolbar: [{ rule: 'target-size', reason: TARGET, todo: 'Enlarge dense toolbar buttons' }],
	Tour: [{ rule: 'target-size', reason: TARGET, todo: 'Enlarge the step dots' }],
	TransferList: [
		{ rule: 'aria-required-children', reason: 'An empty target listbox has no option children', todo: 'Render a non-option placeholder outside the listbox, or aria-owns the empty-state text' },
		{ rule: 'label-content-name-mismatch', reason: NAME, todo: 'Include the description in the accessible name' }
	],
	VirtualList: [{ rule: 'aria-required-children', reason: 'The footer (a role=status loader) renders inside the role=list scroller', todo: 'Render the footer outside the list element, or inside a presentation wrapper that axe skips' }]
};
