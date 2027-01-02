import { createRawSnippet, type Component } from 'svelte';
import * as K from '#lib';
import { LineChart, BarChart, DonutChart, Histogram, Sparkline, ScatterChart, DensityChart, StatTile, ColorScale } from '@ruckc/truss-chart';
import { Graph } from '@ruckc/truss-graph';
import { Markdown } from '@ruckc/truss-markdown';
import { TeX } from '@ruckc/truss-markdown/math';
import { MarkdownEditor } from '@ruckc/truss-markdown/editor';
import * as C from '@ruckc/truss-chat';
import { Map as OLMap, esriBasemaps } from '@ruckc/truss-ol';
import { CodeEditor, CodeBlock, PatchText, DiffView, DiffFiles, DiffEditor } from '@ruckc/truss-code';
import { PdfViewer, PdfDialog, ReviewPanel } from '@ruckc/truss-pdf';
import { Network } from '@ruckc/truss-network';
import * as netFx from './network-fixtures';
import NetworkAppHarness from './NetworkAppHarness.svelte';
import NetworkPerfHarness from './NetworkPerfHarness.svelte';
import { samplePdf, badPdf, pdfAnnotations, reviewItems, reviewFilters, reviewActions, reviewStatuses } from './pdf-fixtures';
import PdfReviewHarness from './PdfReviewHarness.svelte';
import MergeViewHarness from './MergeViewHarness.svelte';
import LabelsLabHarness from './LabelsLabHarness.svelte';
import ScreenFlexHarness from './ScreenFlexHarness.svelte';
import CodeTabsHarness from './CodeTabsHarness.svelte';
import DockHarness from './DockHarness.svelte';
import { DOCK_LAYOUTS, dockTabs } from './dock-fixtures';
import FloatingTipHarness from './FloatingTipHarness.svelte';
import FooterLinksHarness from './FooterLinksHarness.svelte';
import ContainedChromeHarness from './ContainedChromeHarness.svelte';
import ButtonGroupHarness from './ButtonGroupHarness.svelte';
import SoftButtonHarness from './SoftButtonHarness.svelte';
import HistoricalDateFormHarness from './HistoricalDateFormHarness.svelte';
import DescriptionListHarness from './DescriptionListHarness.svelte';
import StepperHarness from './StepperHarness.svelte';
import TocHarness from './TocHarness.svelte';
import WizardHarness from './WizardHarness.svelte';
import FormSpreadHarness from './FormSpreadHarness.svelte';
import TableHarness from './TableHarness.svelte';
import ListHarness from './ListHarness.svelte';
import ManyTagsHarness from './ManyTagsHarness.svelte';
import GeneratedStyleHarness from './GeneratedStyleHarness.svelte';
import VirtualListHarness from './VirtualListHarness.svelte';
import InfiniteHarness from './InfiniteHarness.svelte';
import MasonryHarness from './MasonryHarness.svelte';
import LargeChoiceHarness from './LargeChoiceHarness.svelte';
import ListItemsHarness from './ListItemsHarness.svelte';
import ScrollerHarness from './ScrollerHarness.svelte';
import LightboxHarness from './LightboxHarness.svelte';
import LightboxActionsHarness from './LightboxActionsHarness.svelte';
import GalleryActionsHarness from './GalleryActionsHarness.svelte';
import CarouselHarness from './CarouselHarness.svelte';
import MediaPlayerHarness from './MediaPlayerHarness.svelte';
import { pic, quadrants } from './media-fixtures';
import StatHarness from './StatHarness.svelte';
import DashboardHarness from './DashboardHarness.svelte';
import ProseHarness from './ProseHarness.svelte';
import BottomNavFrameHarness from './BottomNavFrameHarness.svelte';
import BottomNavShellHarness from './BottomNavShellHarness.svelte';
import BottomSheetHarness from './BottomSheetHarness.svelte';
import ShellHarness from './ShellHarness.svelte';
import AppShellHarness from './AppShellHarness.svelte';
import ToolbarHarness from './ToolbarHarness.svelte';
import PageHeaderToolbarHarness from './PageHeaderToolbarHarness.svelte';
import ToasterHarness from './ToasterHarness.svelte';
import DesktopOnlyHarness from './DesktopOnlyHarness.svelte';
import DialogHostHarness from './DialogHostHarness.svelte';
import FormDialogHarness from './FormDialogHarness.svelte';
import SchemaFormHarness from './SchemaFormHarness.svelte';
import SchemaFieldsetHarness from './SchemaFieldsetHarness.svelte';
import ConfirmPopoverHarness from './ConfirmPopoverHarness.svelte';
import ShowMoreHarness from './ShowMoreHarness.svelte';
import KanbanHarness from './KanbanHarness.svelte';
import EventCalendarHarness from './EventCalendarHarness.svelte';
import MaskHarness from './MaskHarness.svelte';
import PaletteLabHarness from './PaletteLabHarness.svelte';
import PopoverLabHarness from './PopoverLabHarness.svelte';
import ClipLabHarness from './ClipLabHarness.svelte';
import InheritLabHarness from './InheritLabHarness.svelte';
import KeysCommandsHarness from './KeysCommandsHarness.svelte';
import InputGroupHarness from './InputGroupHarness.svelte';
import FloatingPanelHarness from './FloatingPanelHarness.svelte';
import CardGridHarness from './CardGridHarness.svelte';
import CardEachHarness from './CardEachHarness.svelte';
import DataTableOpsHarness from './DataTableOpsHarness.svelte';
import DataTableGroupHarness from './DataTableGroupHarness.svelte';
import DndHarness from './DndHarness.svelte';
import PanelFlexHarness from './PanelFlexHarness.svelte';
import PageShellHarness from './PageShellHarness.svelte';
import TipDialogHarness from './TipDialogHarness.svelte';
import PageNavHarness from './PageNavHarness.svelte';
import DataTableResizeHarness from './DataTableResizeHarness.svelte';
import SplitFillHarness from './SplitFillHarness.svelte';
import DataTableHeaderHarness from './DataTableHeaderHarness.svelte';
import DataTableCellHarness from './DataTableCellHarness.svelte';
import DataTableEditHarness from './DataTableEditHarness.svelte';
import DataTableRemotePagingHarness from './DataTableRemotePagingHarness.svelte';
import DataTableViewportHarness from './DataTableViewportHarness.svelte';
import DataTablePinnedHarness from './DataTablePinnedHarness.svelte';
import TableStackHarness from './TableStackHarness.svelte';
import FormDialogDependentHarness from './FormDialogDependentHarness.svelte';
import FormDialogRichHarness from './FormDialogRichHarness.svelte';
import TreeAdvancedHarness from './TreeAdvancedHarness.svelte';
import TreeOptionsHarness from './TreeOptionsHarness.svelte';
import RovingHarness from './RovingHarness.svelte';
import GraphOverlayHarness from './GraphOverlayHarness.svelte';
import TourHarness from './TourHarness.svelte';
import NavbarMenuEndHarness from './NavbarMenuEndHarness.svelte';
import NavbarOverlapHarness from './NavbarOverlapHarness.svelte';
import NavbarShrinkHarness from './NavbarShrinkHarness.svelte';
// internal: every chart validates its legend colours before they reach the frame, so only a direct mount reaches the frame's own check
import ChartFrameInternal from '../../packages/charts/src/lib/ChartFrame.svelte';
import MenuButtonTriggerHarness from './MenuButtonTriggerHarness.svelte';
import MenuLayersHarness from './MenuLayersHarness.svelte';
import MenuActionHarness from './MenuActionHarness.svelte';
import ContextMenuApiHarness from './ContextMenuApiHarness.svelte';
import ContextMenuBareHarness from './ContextMenuBareHarness.svelte';
import MenuSubCollisionHarness from './MenuSubCollisionHarness.svelte';
import MenuHeightHarness from './MenuHeightHarness.svelte';
import ResponsivePanelHarness from './ResponsivePanelHarness.svelte';
import TruncateHarness from './TruncateHarness.svelte';
import BellBarHarness from './BellBarHarness.svelte';
import ToolbarBellsHarness from './ToolbarBellsHarness.svelte';
import MapControlsHarness from './MapControlsHarness.svelte';
import MapRefHarness from './MapRefHarness.svelte';
import ChromeOverMapHarness from './ChromeOverMapHarness.svelte';
import ChatThreadHarness from './ChatThreadHarness.svelte';
import ChatReasoningHarness from './ChatReasoningHarness.svelte';
import ToolDrawerHarness from './ToolDrawerHarness.svelte';
import LayerSheetHarness from './LayerSheetHarness.svelte';
import PeekFollowupsHarness from './PeekFollowupsHarness.svelte';
import SidebarRouteHarness from './SidebarRouteHarness.svelte';
import DrawerListHarness from './DrawerListHarness.svelte';
import ToolCallsHarness from './ToolCallsHarness.svelte';
import ChatKitHarness from './ChatKitHarness.svelte';
import ChatQuestionHarness from './ChatQuestionHarness.svelte';
import ChatComposerRefHarness from './ChatComposerRefHarness.svelte';
import ChatSessionsHarness from './ChatSessionsHarness.svelte';
import CommentThreadHarness from './CommentThreadHarness.svelte';
import ProposalCardHarness from './ProposalCardHarness.svelte';
import MarkdownOverridesHarness from './MarkdownOverridesHarness.svelte';
import MarkdownRelativeHarness from './MarkdownRelativeHarness.svelte';
import MarkdownEditorPaletteHarness from './MarkdownEditorPaletteHarness.svelte';
import { bind, clean, fn, html, opt, rich, sleep, text } from './kit';
import { FR } from './french';
import { RRULE_SAMPLES, RRULE_PREVIEW_FROM } from './rrule-samples';
import { hs } from './state.svelte';

/** An icon in one of the accepted forms: built-in name (default), `{ path }` definition or a snippet. Absent when `on` is falsy. */
const CUSTOM_PATH = '<circle cx="8" cy="8" r="5"/>';
const iconSrc = (on: unknown, kind: unknown, name: string): any =>
	!on ? undefined : kind === 'text' ? { text: '📜' } : kind === 'def' ? { path: CUSTOM_PATH, viewBox: '0 0 16 16' } : kind === 'snippet' ? html('<svg data-testid="custom-icon" viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="5"/></svg>') : name;
/** GridLayout pitch combos: the 12-column harness tiles scaled up k times, so they are big enough to grab on a 16px lattice. */
const scaleTile = (i: Record<string, any>, k: number) => ({ ...i, ...Object.fromEntries(['x', 'y', 'w', 'h', 'minW', 'maxW', 'minH'].filter((p) => i[p] != null).map((p) => [p, i[p] * k])) });
/** `n` labelled boxes for layout samples (a snippet needs one root, so they sit in a `display: contents` wrapper). */
const boxes = (n: number) => html(`<span style="display:contents">${Array.from({ length: n }, (_, i) => `<span data-box style="display:block;padding:4px 8px;border:1px solid currentColor">Item ${i + 1}</span>`).join('')}</span>`);

/** A row of buttons for the page header's toolbar slot. */
const pageToolbar = html('<div role="group" aria-label="Views" style="display:flex;gap:6px"><button type="button" data-testid="tb1">Overview</button><button type="button">Schema</button><button type="button">Activity</button><button type="button">Settings</button></div>');

type Combo = Record<string, any>;
export type Builder = { component: Component<any>; props: (c: Combo) => Record<string, any>; /** ms to wait after mounting (async widgets). */ settle?: number };

// ───────────── code sample data
const connectorSchema = {
	type: 'object', required: ['name'],
	properties: {
		name: { type: 'string', title: 'Name', description: 'Shown in lists', minLength: 3 },
		mode: { oneOf: [{ const: 'pull', title: 'Pull from the source' }, { const: 'push', title: 'Push to the target' }], title: 'Mode', default: 'pull' },
		enabled: { type: 'boolean', title: 'Enabled' },
		tags: { type: 'array', title: 'Tags', items: { type: 'string' } },
		headers: { type: 'object', title: 'Headers', additionalProperties: true },
		steps: { type: 'array', title: 'Steps', items: { type: 'object', title: 'Step', required: ['op'], properties: { op: { type: 'string', title: 'Operation' } } } },
		auth: { type: 'object', title: 'Sign-in', properties: { user: { type: 'string', title: 'User' } } }
	}
};
const jsonSchema = { type: 'object', properties: { name: { type: 'string' }, age: { type: 'number' } }, required: ['name'], additionalProperties: false };
const tsSetup = { compilerOptions: { noImplicitAny: false }, extraLibs: [{ content: 'declare const trussEnv: string;', filePath: 'file:///truss-env.d.ts' }] };
const codeOld = Array.from({ length: 40 }, (_, i) => `const v${i + 1} = ${i + 1};`).join('\n') + '\n';
const codeNew = codeOld.replace('const v5 = 5;', 'const v5 = 500;').replace('const v30 = 30;', 'const total = v1 + v2;\nconst v30 = 31;');
const codePatch = ['diff --git a/src/a.ts b/src/a.ts', 'index 111..222 100644', '--- a/src/a.ts', '+++ b/src/a.ts', '@@ -3,5 +3,5 @@ function f() {', ' const v3 = 3;', ' const v4 = 4;', '-const v5 = 5;', '+const v5 = 500;', ' const v6 = 6;', ' const v7 = 7;', '@@ -30 +30,2 @@', '-const v30 = 30;', '+const total = v1 + v2;', '+const v30 = 31;', ''].join('\n');
const patchLoose = ['# src/a.ts', 'key `x` will be saved to disk', '@@ [modes.plan] @@', ' unchanged', '-old value', '+new value', '', '--- a/f', '+++ b/f'].join('\n');
const codeFiles = [
	{ path: 'src/a.ts', old: codeOld, new: codeNew },
	{ path: 'src/lib/b.ts', status: 'added', old: '', new: 'export const b = 1;\n' },
	{ path: 'README.md', status: 'deleted', old: '# hello\n', new: '' },
	{ path: 'src/c.ts', oldPath: 'src/old-c.ts', old: 'let x = 1;\n', new: 'let x = 2;\n' }
];
const mergeBase = ["import { load } from './load';", '', 'export function greet(name: string) {', "\tconst title = 'Hello';", '\treturn `${title}, ${name}!`;', '}', '', 'export const retries = 3;', '', 'export function run() {', '\treturn load();', '}', ''].join('\n');
const mergeSamples: Record<string, [string, string]> = {
	conflicts: [
		mergeBase.replace("{ load }", "{ load, save }").replace("'Hello'", "'Hi'").replace('retries = 3', 'retries = 5').replace('return load();', 'console.log(1);\n\treturn load();'),
		mergeBase.replace("import { load } from './load';\n\n", '').replace("'Hello'", "'Howdy'").replace('retries = 3', 'retries = 4').replace('export function run', '/** Runs. */\nexport function run')
	],
	clean: [mergeBase.replace('retries = 3', 'retries = 5'), mergeBase.replace("'Hello'", "'Hi'")],
	empty: ['', '']
};
const codeMoveOld = ['alpha one', 'alpha two', 'alpha three', 'keep 1', 'keep 2', 'keep 3', 'keep 4', 'keep 5', 'keep 6', 'keep 7', 'keep 8', 'omega one', 'omega two', 'omega three', 'tail'].join('\n') + '\n';
const codeMoveNew = ['keep 1', 'keep 2', 'keep 3', 'keep 4', 'keep 5', 'keep 6', 'keep 7', 'keep 8', 'alpha one', 'alpha two', 'alpha three', 'omega one', 'omega two', 'omega three', 'tail 2'].join('\n') + '\n';
const codeAnnotations = [{ line: 5, text: 'Why 500?' }, { line: 5, side: 'old', text: 'Was 5' }];
// ───────────── chat samples
const toolInput = { path: 'src/auth.ts', options: { encoding: 'utf8', lines: [1, 80] } };
const toolOutput = { ok: true, lines: 80, text: 'export const login = () => {};' };
export const MD: Record<string, string> = {
	plain: 'Hello there.',
	rich: '# Title\n\nSome **bold**, *italic* and `code` with a [link](https://example.com).\nA second line.\n\n- one\n- two\n  - nested\n\n1. first\n2. second\n\n> quoted\n\n```ts\nconst long = "a very long line of code that should scroll horizontally instead of wrapping around the edge";\n```\n\n---\n\nEnd.',
	code: '```ts\nconst a: number = 1; // note\n```\n\n```python\ndef f(x):\n    return "s"\n```\n\n```\nplain text\n```',
	xss: '<script>window.__pwned = 1</script> <img src=x onerror="window.__pwned = 1"> [bad](javascript:alert(1)) [ok](https://example.com)',
	table: 'Results:\n\n| Package | Size | Status |\n|:--|--:|:-:|\n| core | 120 kB | **ok** |\n| a very long package name that forces the table to scroll sideways in a narrow column | 3 kB | `warn` |\n| escaped \\| pipe | 1 kB |\n\nDone.',
	gfm: '~~old~~ text, see https://example.com/docs. Also www.example.org, or <https://example.net/a>.\n\n- [x] shipped\n- [ ] pending\n\n![diagram](https://example.com/d.png)',
	empty: ''
};
/** #376: TeX for Math (kinematics, as the lego app writes it) and Markdown with math. */
export const TEX: Record<string, string> = {
	kinematics: 'x = x_0 + v_0 t + \\tfrac{1}{2} a t^2',
	aligned: '\\begin{aligned} v &= v_0 + a t \\\\ v^2 &= v_0^2 + 2 a \\Delta x \\\\ \\boxed{\\vec{F}} &= m \\vec{a} \\end{aligned}',
	wide: 'x(t) = x_0 + v_0 t + \\frac{1}{2} a t^2 + \\frac{1}{6} j t^3 + \\frac{1}{24} s t^4 + \\frac{1}{120} c t^5 + \\frac{1}{720} p t^6 + \\cdots',
	invalid: '\\frac{1}{'
};
export const MD_MATH: Record<string, string> = {
	kinematics: 'A cart starts at $x_0$ with speed $v_0$ and constant acceleration $a$. After $t$ seconds:\n\n$$\nx = x_0 + v_0 t + \\tfrac{1}{2} a t^2\n$$\n\nand its speed is $$v = v_0 + a t$$ so $v^2 = v_0^2 + 2a\\Delta x$.\n\n```math\nF = m a\n```',
	currency: 'Parts cost $5 and $10, or \\$15 together; $x$ is fine, $ 5 is not math, and neither is 5$.'
};
const questionSets: Record<string, any[]> = {
	single: [{ header: 'Auth', question: 'Which method?', options: [{ label: 'OAuth', description: 'Sign in with a provider' }, { label: 'Password' }, { label: 'Passkey', description: 'No password to remember', recommended: true }] }],
	multi: [{ question: 'Which checks?', multiSelect: true, options: [{ label: 'Types', description: 'svelte-check' }, { label: 'Tests' }, { label: 'Lint' }] }],
	optional: [{ question: 'Anything else?', optional: true, options: [{ label: 'No' }, { label: 'Yes' }] }],
	batch: [{ question: 'Fix these 3 pull requests?\n#12 Add retry\n#15 Fix the date test\n- Own branch each\n- No auto-merge', options: [{ label: 'Fix all' }, { label: 'Skip' }] }],
	batchMulti: [{ question: 'Run these checks?\n- types\n- lint', multiSelect: true, options: [{ label: 'Types' }, { label: 'Lint' }] }],
	batchOdd: [{ question: '\nFirst\r\n\r\n* star item\nplain\n- next list', options: [{ label: 'A' }] }, { question: '', options: [{ label: 'B' }] }],
	mixed: [
		{ header: 'Auth', question: 'Which method?', options: [{ label: 'OAuth', description: 'Sign in with a provider' }, { label: 'Password' }] },
		{ question: 'Which checks?', multiSelect: true, options: [{ label: 'Types', description: 'svelte-check' }, { label: 'Tests' }, { label: 'Lint' }] },
		{ question: 'Anything else?', optional: true, options: [{ label: 'No' }, { label: 'Yes' }] }
	]
};

// ───────────── shared sample data
const people = [
	{ value: 'a', label: 'Alpha', description: 'First' },
	{ value: 'b', label: 'Bravo', icon: 'info' },
	{ value: 'c', label: 'Charlie', disabled: true },
	{ value: 'd', label: 'Delta' }
];
// a 1x1 grey GIF
/** A solid-colour SVG as a data URL. */
const svg = (fill: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 90"><rect width="160" height="90" fill="${fill}"/></svg>`)}`;
const PIXEL = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
const manyOptions = Array.from({ length: 30 }, (_, i) => ({ value: i === 0 ? 'a' : `o${i}`, label: `Option ${i}` }));
const load = async (q: string) => { await sleep(15); return people.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())); };
const upload = async (_f: File, progress: (n: number) => void) => { for (const p of [25, 60, 100]) { await sleep(10); progress(p); } };
/** Optional misbehaving sources/uploaders for error and abort paths (`loader` / `uploader` combo keys). */
const failLoad = async () => { await sleep(5); throw new Error('boom'); };
const slowLoad = async (q: string, signal: AbortSignal) => { await sleep(q.startsWith('slow') ? 300 : 10); return signal.aborted ? [] : people.filter((p) => p.label.toLowerCase().includes(q.toLowerCase())); };
const slowFailLoad = async () => { await sleep(120); throw new Error('late boom'); };
/**
 * #333: a paged source of 1,240 items in pages of 50. `window.__paged` steers it from a test: `delay` (ms, or `delays[query]`), `fail`
 * (throw instead of answering), `mode` (`cursor`: `{ options, total, nextCursor }`; `offset`: `{ options, total }`; `bare`: no total, a
 * cursor only), and it logs every `calls` entry (query, cursor, offset, aborted) and every `resolved` batch. It never looks at the
 * AbortSignal, so a late answer for an old query really arrives and the component has to drop it.
 */
type PagedCtl = { delay: number; delays: Record<string, number>; fail: boolean; mode: 'cursor' | 'offset' | 'bare'; calls: { query: string; cursor?: unknown; offset: number; aborted: boolean }[]; resolved: string[][] };
const pagedItems = Array.from({ length: 1240 }, (_, i) => ({ value: `p${i + 1}`, label: `Item ${String(i + 1).padStart(4, '0')}` }));
const pagedCtl = (): PagedCtl => ((window as any).__paged ??= { delay: 0, delays: {}, fail: false, mode: 'cursor', calls: [], resolved: [] });
const pagedLoad = async (q: string, signal: AbortSignal, page: { cursor?: unknown; offset: number }) => {
	const c = pagedCtl();
	const call = { query: q, ...page, aborted: false };
	c.calls.push(call);
	signal.addEventListener('abort', () => (call.aborted = true));
	await sleep(c.delays[q] ?? c.delay);
	if (c.fail) throw new Error('page failed');
	const all = pagedItems.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
	const start = c.mode === 'offset' ? page.offset : Number(page.cursor ?? 0);
	const options = all.slice(start, start + 50);
	const next = start + options.length < all.length ? String(start + options.length) : undefined;
	return c.mode === 'offset' ? { options, total: all.length } : c.mode === 'bare' ? { options, nextCursor: next } : { options, total: all.length, nextCursor: next };
};
const pagedResolve = async (values: string[]) => { pagedCtl().resolved.push(values); await sleep(10); return pagedItems.filter((o) => values.includes(o.value)); };
const loaderFor = (k: unknown) => (k === 'fail' ? failLoad : k === 'slow' ? slowLoad : k === 'slowFail' ? slowFailLoad : k === 'paged' ? pagedLoad : load);
const uploaderFor = (k: unknown) =>
	k === 'fail' ? async () => { await sleep(5); throw new Error('Server said no'); }
	: k === 'soft' ? async () => { await sleep(5); return { error: 'Not a valid CSV' }; }
	: k === 'softEmpty' ? async () => ({ error: '' })
	: k === 'failPlain' ? async () => { await sleep(5); throw 'nope'; }
	: k === 'hang' ? (_f: File, _p: (n: number) => void, signal: AbortSignal) => new Promise<void>((_, rej) => signal.addEventListener('abort', () => rej(new Error('aborted'))))
	: upload;

const menuItems = (c: Combo) => {
	const items: any[] = [];
	if (c.header) items.push({ type: 'header', label: 'Ada Lovelace', description: 'ada@example.com', avatar: c.header === 'snippet' ? html('<span data-testid="hav">AL</span>') : c.header === 'plain' ? undefined : { name: 'Ada Lovelace', src: c.header === 'src' ? PIXEL : undefined } });
	if (c.headings) items.push({ heading: 'File' });
	items.push({ label: 'New', icon: iconSrc(c.icons, c.iconKind, 'plus'), shortcut: c.shortcuts ? '⌘N' : undefined, meta: c.meta ? 'just now' : undefined, description: c.descriptions ? 'Create a file' : undefined, onselect: fn('new') });
	if (c.checked) items.push({ label: 'Auto-save', checked: true, onselect: fn('autosave') });
	if (c.dividers) items.push({ divider: true });
	if (c.nested) items.push({ label: 'Open recent', icon: c.icons ? 'folder' : undefined, items: [{ label: 'a.csv', onselect: fn('a.csv') }, { label: 'More', items: [{ label: 'deep', onselect: fn('deep') }] }] });
	items.push({ label: 'Delete', danger: !!c.danger, disabled: !!c.disabled, icon: c.icons ? 'trash' : undefined, onselect: fn('delete') });
	if (c.links) items.push({ label: 'Docs', href: 'https://example.com/docs', target: c.links === 'named' ? 'google-maps' : '_blank' }, { label: 'Same tab', href: '#same', target: c.links === 'rel' ? '_self' : undefined, rel: c.links === 'rel' ? 'external' : undefined });
	return items;
};

/** #351: `n` hourly timestamps in local time from Dec 2 2026 15:00 (48 of them cross two midnights), as on a "last 48 hours" usage page. */
const hourly = (n: number) => Array.from({ length: n }, (_, i) => new Date(2026, 11, 2, 15 + i));
/** An hour as a category name, the way an app might format it itself ("Wed 15:00"). */
const hourName = (d: Date) => d.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const xs = (n: number, dates = false) => Array.from({ length: n }, (_, i) => (dates ? new Date(Date.UTC(2026, 0, 1 + i)) : i));
const seriesN = (n: number, len: number, o: { nulls?: boolean; negatives?: boolean } = {}) =>
	Array.from({ length: n }, (_, i) => ({
		name: `S${i + 1}`,
		values: Array.from({ length: len }, (_, k) => {
			if (o.nulls && i === 0 && k === 3) return null;
			const v = Math.round(50 + 30 * Math.sin(k / 2 + i) + i * 10);
			return o.negatives && (k + i) % 3 === 0 ? -v : v;
		})
	}));
/** Deterministic clustered point cloud (LCG + Box-Muller), as typed arrays plus a group slot per point. */
function cloud(n: number, groups: number) {
	const xs = new Float64Array(n), ys = new Float64Array(n), ids = new Uint8Array(n);
	let s = 12345;
	const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296) || 1e-9;
	for (let i = 0; i < n; i++) {
		const k = i % 3, r = Math.sqrt(-2 * Math.log(rnd())), t = 2 * Math.PI * rnd();
		xs[i] = 30 + k * 25 + 8 * r * Math.cos(t);
		ys[i] = 40 + (k === 1 ? 20 : 0) + 8 * r * Math.sin(t);
		ids[i] = groups ? k % groups : 0;
	}
	return { xs, ys, ids };
}
const lorem = Array.from({ length: 200 }, (_, i) => ((i * 7919) % 1000) / 10);

// ───────────── generic pieces for composite components
/** A small place hierarchy for TreeSelect. */
export const places = [
	{ id: 'eu', label: 'Europe', children: [{ id: 'fr', label: 'France', children: [{ id: 'paris', label: 'Paris' }, { id: 'lyon', label: 'Lyon' }] }, { id: 'de', label: 'Germany', children: [{ id: 'berlin', label: 'Berlin' }] }] },
	{ id: 'as', label: 'Asia', children: [{ id: 'jp', label: 'Japan', children: [{ id: 'tokyo', label: 'Tokyo' }] }] },
	{ id: 'aq', label: 'Antarctica' }
];
const transferItems = (c: Combo) => [
	{ value: 'a', label: 'Alpha', description: c.descriptions ? 'First' : undefined },
	{ value: 'b', label: 'Bravo' },
	{ value: 'c', label: 'Charlie', disabled: !!c.optionDisabled },
	{ value: 'd', label: 'Delta' }
];
const treeNodes = (c: Combo) => [
	{ id: 'a', label: 'Alpha', icon: c.icons ? 'home' : undefined, children: [{ id: 'a1', label: 'Alpha 1', badge: c.meta ? 12 : undefined, description: c.meta ? 'First child' : undefined }, { id: 'a2', label: 'Alpha 2', disabled: !!c.disabledNode }] },
	{ id: 'b', label: 'Bravo', hasChildren: !!c.lazy },
	{ id: 'c', label: 'Charlie', badge: c.meta ? 0 : undefined, description: c.meta ? 'Third' : undefined }
];

const columns = (c: Combo) => [
	{ key: 'id', header: '#', width: 70, align: 'end', sortable: true, filter: c.filterable ? 'number' : undefined },
	{ key: 'name', header: 'Name', width: 160, sortable: true, filter: c.filterable ? 'text' : undefined },
	{ key: 'team', header: 'Team', width: 120, sortable: true, filter: c.filterable ? 'select' : undefined },
	{ key: 'score', header: 'Score', width: 100, align: 'end' }
];
const makeRows = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i + 1, name: `row-${i + 1}`, team: ['red', 'green', 'blue'][i % 3], score: (i * 37) % 100, kids: i % 5 === 0 ? [{ id: 1000 + i, name: `kid-of-${i + 1}`, team: 'green', score: 1 }] : undefined }));

/** Custom providers for the ProviderButton harness: a spec object with a snippet logo, one registered by id, and a tweaked built-in. */
const acmeLogo = createRawSnippet(() => ({ render: () => '<svg class="acme-logo" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="#e11d48"/></svg>' }));
export const acme = { name: 'Acme', label: { signin: 'Log in with Acme SSO', signup: 'Register with Acme SSO', continue: 'Go on with Acme SSO' }, logo: acmeLogo, themes: { light: { bg: '#FFF7ED', border: '#C2410C', fg: '#7C2D12' }, dark: { bg: '#431407', border: '#FB923C', fg: '#FFEDD5' } }, font: "700 13px/16px Georgia, serif", radius: 2, height: 36, shapes: ['rectangular'] } as const;
K.registerProvider('okta', { name: 'Okta', label: 'Sign in with Okta', logo: 'key', themes: { light: { bg: '#FFFFFF', border: '#007DC1', fg: '#00297A' }, dark: { bg: '#00297A', fg: '#FFFFFF' } } });
const providerFor = (p?: string): any => (p === 'acme' ? acme : p === 'tweaked' ? { ...K.providers.github, label: 'Log in with GitHub', radius: 12 } : p ?? 'google');

/** A small plan: two summaries, a dependency of each type and a milestone. */
const ganttSample = () => [
	{ id: 'design', name: 'Design', start: '2026-11-02', end: '2026-11-13' },
	{ id: 'spec', name: 'Write spec', start: '2026-11-02', end: '2026-11-06', progress: 100, parent: 'design' },
	{ id: 'mock', name: 'Mockups', start: '2026-11-09', end: '2026-11-13', progress: 60, parent: 'design', dependencies: [{ id: 'spec', type: 'FS' }] },
	{ id: 'build', name: 'Build', start: '2026-11-16', end: '2026-11-27' },
	{ id: 'api', name: 'API', start: '2026-11-16', end: '2026-11-27', progress: 20, parent: 'build', dependencies: [{ id: 'mock', type: 'FS' }] },
	{ id: 'ui', name: 'UI', start: '2026-11-16', end: '2026-11-25', progress: 0, parent: 'build', dependencies: [{ id: 'api', type: 'SS' }] },
	{ id: 'qa', name: 'QA', start: '2026-11-30', end: '2026-12-02', dependencies: [{ id: 'api', type: 'FF' }, { id: 'ui', type: 'SF' }] },
	{ id: 'launch', name: 'Launch', start: '2026-12-03', end: '2026-12-03', milestone: true, dependencies: [{ id: 'qa', type: 'FS' }] }
];

/** PlaybackControls (#375): the steps of a small assembly, short enough to show as tick labels. */
export const ASSEMBLY = ['Base', 'Axle', 'Wheels', 'Chassis', 'Motor', 'Roof'];

/** LogView samples (#298): a CI job with a warning and a failure, ANSI colours, and a long log with an error every 50 lines. */
export const logLines = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}: ${(i + 1) % 50 ? 'ok, step done' : 'error: step failed'}`).join('\n');
const LOG: Record<string, string> = {
	ci: ['$ npm ci', 'added 812 packages in 9s', 'npm warn deprecated inflight@1.0.6: not supported', '$ npm test', '> vitest run', ' ✓ src/a.test.ts (4 tests)', ' ✘ src/b.test.ts > adds numbers', 'AssertionError: expected 3 to be 4', '    at src/b.test.ts:12:5', ' Tests  1 failed | 4 passed', 'Process completed with exit code 1.'].join('\n'),
	ansi: '\u001b[1m$ cargo build\u001b[0m\n\u001b[32m   Compiling\u001b[0m truss v1.0.0\n\u001b[33mwarning\u001b[0m: unused variable `x`\n\u001b[31;1merror[E0308]\u001b[0m: mismatched types\n\u001b[36minfo\u001b[39m: \u001b[2mdim\u001b[22m \u001b[4munderlined\u001b[24m \u001b[3mitalic\u001b[23m \u001b[90mgrey\u001b[0m \u001b[44mblue background\u001b[49m \u001b]0;title\u0007done',
	long: logLines(200)
};

export const builders: Record<string, Builder> = {
	// ───────────── actions
	Button: { component: K.Button, props: (c) => clean({ variant: c.variant, intent: c.intent, size: c.size, icon: iconSrc(c.icon, c.iconKind, 'plus'), rightIcon: iconSrc(c.rightIcon, c.iconKind, 'chevron-down'), loading: c.loading, disabled: c.disabled, disabledReason: c.reason as string | undefined, focusableWhenDisabled: c.focusable as boolean | undefined, href: c.href ? '#go' : undefined, target: c.anchor === 'blank' ? '_blank' : undefined, rel: c.rel === 'none' ? undefined : (c.rel as string | undefined), download: c.anchor === 'download' ? 'file.txt' : undefined, class: c.klass ? 'x-extra' : undefined, 'aria-label': c.label ? undefined : 'Action', shortcut: c.shortcut as string | undefined, collapseLabelBelow: c.collapse as number | true | undefined, count: opt(c.count), 'aria-describedby': c.describedby as string | undefined, pressed: c.pressed && !c.href ? true : undefined, tooltip: c.tooltip as string | false | undefined, children: c.label ? text('Label') : undefined, onclick: fn('click') }) },
	/** #448: the count badge's cap and dot, apart from the Button sample (icon-only with an aria-label, or labelled). */
	ButtonCount: { component: K.Button, props: (c) => clean({ variant: c.variant, intent: 'neutral', size: c.size, icon: 'bell', 'aria-label': c.label && c.variant !== 'fab' ? undefined : 'Notifications', children: c.label ? text('Alerts') : undefined, count: c.count, countMax: opt(c.countMax), countDisplay: opt(c.countDisplay), href: c.href ? '#alerts' : undefined }) as any },
	ProviderButton: { component: K.ProviderButton, props: (c) => clean({ labels: c.labels ? FR.ProviderButton : undefined, provider: providerFor(c.provider as string), theme: c.theme as string, shape: c.shape as string, text: c.text as string, iconOnly: c.iconOnly, loading: c.loading, disabled: c.disabled, href: c.href ? '#go' : undefined, class: c.klass ? 'x-extra' : undefined, onclick: fn('click') }) },
	SoftButton: { component: SoftButtonHarness, props: (c) => ({ mode: c.mode }) },
	HistoricalDateForm: { component: HistoricalDateFormHarness, props: (c) => clean({ novalidate: c.novalidate, hint: c.hint, defaults: c.defaults }) },
	ButtonGroup: { component: ButtonGroupHarness, props: (c) => ({ vertical: c.vertical, fill: c.fill, count: c.count, variant: c.variant }) },
	SegmentedControl: {
		component: K.SegmentedControl,
		props: (c) => bind({ size: c.size, fill: c.fill, label: 'View', options: [{ value: 'a', label: c.labels ? 'Alpha' : undefined, icon: iconSrc(c.icons, c.iconKind, 'menu') }, { value: 'b', label: c.labels ? 'Bravo' : undefined, icon: c.icons ? 'filter' : undefined }, { value: 'c', label: c.labels ? 'Charlie' : undefined, icon: c.icons ? 'cog' : undefined, disabled: !!c.disabledOption }].map((o) => clean({ ...o })) }, 'value', opt(c.value))
	},
	PageHeaderToolbar: { component: PageHeaderToolbarHarness, props: (c) => clean({ title: c.title, compact: c.compact, titleMin: c.titleMin }), settle: 50 },
	Toolbar: { component: ToolbarHarness, props: (c) => ({ orientation: c.orientation, overflow: c.overflow, many: c.many, disabledItem: c.disabledItem, input: c.input, segmented: c.segmented }) },
	SplitButton: { component: K.SplitButton, props: (c) => ({ labels: c.labels ? FR.SplitButton : undefined, label: 'Run', variant: c.variant, intent: c.intent, size: c.size, icon: iconSrc(c.icon, c.iconKind, 'refresh'), collapseLabelBelow: c.collapse as number | true | undefined, onclick: fn('click'), items: [{ label: 'With debug', icon: c.itemIcons ? 'cog' : undefined, meta: c.meta ? 'just now' : undefined, description: c.descriptions ? 'Run with the debugger' : undefined, onselect: fn('debug') }, { label: 'Schedule', disabled: !!c.disabledItem, onselect: fn('schedule') }, ...(c.links ? [{ label: 'Docs', href: 'https://example.com/docs', target: c.links === 'named' ? 'google-maps' : '_blank' }, { label: 'Changelog', href: '#changelog', onselect: c.links === 'select' ? fn('changelog') : undefined }] : [])] }) },
	MenuButton: { component: K.MenuButton, props: (c) => ({ label: 'Actions', variant: c.variant, intent: c.intent, size: c.size, iconOnly: c.iconOnly, collapseLabelBelow: c.collapse as number | true | undefined, align: c.align, icon: iconSrc(c.icon, c.iconKind, 'cog'), tooltip: c.tooltip as string | false | undefined, trigger: c.trigger ? html('<span data-testid="trig">AL</span>') as any : undefined, 'data-testid': 'mb', items: menuItems({ icons: true, nested: true, meta: c.meta, descriptions: c.descriptions, header: c.header, links: c.links }) }) },
	Menu: { component: K.Menu, props: (c) => ({ items: menuItems(c), label: 'Actions' }) },
	ContextMenu: { component: K.ContextMenu, props: (c) => ({ labels: c.labels ? FR.ContextMenu : undefined, items: menuItems({ nested: c.nested, icons: c.icons, disabled: c.disabled, meta: c.meta, descriptions: c.descriptions, links: c.links }), children: html('<div data-testid="ctx-target" tabindex="0" style="padding:30px;border:1px dashed gray">Right-click me</div>') }) },

	Icon: { component: K.Icon, props: (c) => clean({ name: c.kind === 'text' ? { text: (c.text as string | undefined) ?? '📜' } : c.kind === 'def' ? { path: CUSTOM_PATH, viewBox: c.viewBox as string | undefined } : c.kind === 'snippet' ? html('<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="5"/></svg>') : c.kind === 'children' ? undefined : c.name, size: c.size, title: c.title ? 'Icon title' : undefined, children: c.kind === 'children' ? html('<svg data-testid="kids" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5"/></svg>') : undefined }) },
	Kbd: { component: K.Kbd, props: (c) => clean({ labels: c.labels ? FR.Kbd : undefined, keys: c.keys ?? 'mod+shift+p', class: c.klass ? 'x-kbd' : undefined, ...c.rest }) },

	// ───────────── text & numbers
	Input: { component: K.Input, props: (c) => bind(clean({ label: c.label ? 'Name' : undefined, hint: c.hint ? 'A hint' : undefined, error: c.error ? 'Bad value' : undefined, icon: iconSrc(c.icon, c.iconKind, 'search'), right: c.right ? html('<span data-testid="right-slot">R</span>') : undefined, size: c.size, disabled: c.disabled, placeholder: c.placeholder ? 'Type…' : undefined, 'aria-label': c.label ? undefined : 'Field' }), 'value', c.value) },
	Textarea: { component: K.Textarea, props: (c) => bind(clean({ label: c.label ? 'Notes' : undefined, hint: c.hint ? 'A hint' : undefined, error: c.error ? 'Bad' : undefined, autosize: c.autosize, rows: c.rows, mono: c.mono, minRows: c.minRows === 'none' ? undefined : c.minRows, maxRows: c.maxRows === 'none' ? undefined : c.maxRows, disabled: c.disabled, 'aria-label': c.label ? undefined : 'Notes' }), 'value', c.value) },
	SearchField: { component: K.SearchField, props: (c) => bind(clean({ labels: c.labels ? FR.SearchField : undefined, label: c.label ? 'Find' : undefined, disabled: c.disabled, landmark: c.landmark, size: c.size, debounce: c.debounce, onsearch: fn('search'), onclear: fn('clear') }), 'value', c.value ?? '') },
	PasswordInput: { component: K.PasswordInput, props: (c) => bind(bind(clean({ labels: c.labels ? FR.PasswordInput : undefined, label: 'Password', strength: c.strength, hint: c.hint ? 'At least 8 characters' : undefined, disabled: c.disabled, capsLockHint: c.capsLockHint, size: c.size }), 'value', c.value ?? ''), 'visible', c.visible ?? false) },
	CopyButton: { component: K.CopyButton, props: (c) => clean({ text: 'hello world', iconOnly: c.iconOnly, toast: c.toast, timeout: c.timeout, variant: c.variant, size: c.size, oncopy: fn('copy') }) },
	Pagination: { component: K.Pagination, props: (c) => bind(bind(clean({ total: c.total, pageCount: opt(c.pageCount as any), pageSizes: c.sizes ? [10, 25, 50] : undefined, compact: c.compact, size: c.size, siblings: c.siblings, boundary: c.boundary, labels: c.labels ? FR.Pagination : undefined, label: c.labels ? undefined : 'Results pages', onpagechange: fn('page'), onpagesizechange: fn('size') }), 'page', c.page ?? 1), 'pageSize', c.pageSize ?? 10) },
	ShowMore: { component: ShowMoreHarness, props: (c) => clean({ labels: c.labels ? FR.ShowMore : undefined, lines: c.lines, long: c.long, rich: c.rich, expanded: c.expanded }), settle: 60 },
	ConfirmPopover: { component: ConfirmPopoverHarness, props: (c) => clean({ intent: c.intent, placement: c.placement, slow: c.slow, fail: c.fail, open: c.open }), settle: 60 },
	NumberInput: { component: K.NumberInput, props: (c) => bind(clean({ labels: c.labels ? FR.NumberInput : undefined, label: c.label ? 'Count' : undefined, ariaLabel: c.label ? undefined : 'Count', hint: c.hint ? 'Hint' : undefined, error: c.error ? 'Bad' : undefined, min: opt(c.min), max: opt(c.max), step: c.step, disabled: c.disabled, placeholder: c.placeholder ? '0' : undefined }), 'value', c.value) },
	PhoneInput: { component: K.PhoneInput, props: (c) => bind(clean({ label: c.label ? 'Phone' : undefined, ariaLabel: c.label ? undefined : 'Phone', hint: c.hint ? 'Include area code' : undefined, error: c.error ? 'Bad number' : undefined, disabled: c.disabled, size: c.size, country: c.country }), 'value', c.value) },
	CurrencyInput: { component: K.CurrencyInput, props: (c) => bind(clean({ label: c.label ? 'Amount' : undefined, ariaLabel: c.label ? undefined : 'Amount', hint: c.hint ? 'Before tax' : undefined, error: c.error ? 'Too low' : undefined, disabled: c.disabled, size: c.size, currency: c.currency, locale: c.locale }), 'value', c.value) },
	CardInput: { component: K.CardInput, props: (c) => bind(bind(clean({ labels: c.labels ? FR.CardInput : undefined, label: c.label ? 'Card number' : undefined, ariaLabel: c.label ? undefined : 'Card number', hint: c.hint ? 'No spaces needed' : undefined, error: c.error ? 'Declined' : undefined, disabled: c.disabled, size: c.size }), 'value', c.value), 'brand', 'unknown') },
	EditableText: { component: K.EditableText, props: (c) => bind({ labels: c.labels ? FR.EditableText : undefined, multiline: c.multiline, selectAll: c.selectAll, disabled: c.disabled, placeholder: c.placeholder ? 'Click to edit' : '', label: 'Title', affordance: c.affordance, onconfirm: fn('confirm') }, 'value', c.value) },
	InputGroup: { component: InputGroupHarness, props: (c) => clean({ kind: c.kind, label: c.label ? 'Connection' : undefined, hint: c.hint ? 'A hint' : undefined, error: c.error ? 'Something is wrong' : undefined, size: c.size, vertical: c.vertical, disabled: c.disabled }), settle: 20 },
	InputAddon: { component: K.InputAddon, props: (c) => clean({ icon: c.icon ? 'info' : undefined, children: c.empty ? undefined : text('https://') }) },
	FormGroup: { component: K.FormGroup, props: (c) => clean({ label: 'Email', labelFor: c.labelFor ? 'fg-ctl' : undefined, helper: c.helper ? 'We never share it' : undefined, error: c.error ? 'Required' : undefined, required: c.required, inline: c.inline, children: html('<input id="fg-ctl" aria-label="Email control" />') }) },

	// ───────────── choice
	Select: { component: K.Select, props: (c) => bind(clean({ labels: c.labels ? FR.Select : undefined, options: c.many ? manyOptions : c.nullOption ? [{ value: null, label: 'None' }, { value: 'a', label: 'Alpha', icon: iconSrc(c.iconOptions, c.iconKind, 'info') }, { value: 'b', label: 'Bravo' }] : c.iconOptions ? [{ value: 'a', label: 'Alpha', icon: iconSrc(true, c.iconKind, 'info') }, { value: 'b', label: 'Bravo', disabled: true }, { value: 'c', label: 'Charlie' }, { value: 'd', label: 'Delta', disabled: true }] : people, label: c.label ? 'Pick' : undefined, ariaLabel: c.label ? undefined : 'Pick', searchable: c.searchable, disabled: c.disabled, error: c.error ? 'Required' : undefined, size: c.size, placeholder: c.placeholder ? 'Choose one…' : undefined, popoverWidth: opt(c.popoverWidth), wrapLabels: opt(c.wrapLabels) }), 'value', c.value === 'null' ? null : opt(c.value)) },
	Combobox: { component: K.Combobox, props: (c) => bind(bind(clean({ labels: c.labels ? FR.Combobox : undefined, ...(c.async ? { loadOptions: loaderFor(c.loader) } : { options: people }), resolveLabels: c.resolve ? pagedResolve : undefined, label: c.label ? 'Person' : undefined, ariaLabel: c.label ? undefined : 'Person', allowCustom: c.allowCustom, showDetail: c.showDetail, disabled: c.disabled, error: c.error ? 'Required' : undefined, placeholder: c.placeholder ? 'Search…' : undefined, debounce: 10, oninput: c.oninput ? (e: Event) => hs.event('input', [(e.currentTarget as HTMLInputElement).value]) : undefined, onkeydown: c.onkeydown ? (e: KeyboardEvent) => { hs.event('keydown', [e.key]); if (e.key === 'Enter') e.preventDefault(); } : undefined }), 'value', opt(c.value)), 'text', ''), settle: 30 },
	MultiSelect: { component: K.MultiSelect, props: (c) => bind(clean({ labels: c.labels ? FR.MultiSelect : undefined, ...(c.async ? { loadOptions: loaderFor(c.loader) } : { options: people }), resolveLabels: c.resolve ? pagedResolve : undefined, label: c.label ? 'Tags' : undefined, ariaLabel: c.label ? undefined : 'Tags', allowCreate: c.allowCreate, keepQuery: c.keepQuery, disabled: c.disabled, error: c.error ? 'Required' : undefined, placeholder: c.placeholder ? 'Add…' : undefined, debounce: 10, popoverWidth: opt(c.popoverWidth), wrapLabels: opt(c.wrapLabels) }), 'value', c.value) },
	TagInput: { component: K.TagInput, props: (c) => bind(clean({ labels: c.labels ? FR.TagInput : undefined, label: c.label ? 'Labels' : undefined, ariaLabel: c.label ? undefined : 'Labels', separators: c.semicolon ? [';', 'Enter'] : undefined, allowDuplicates: c.allowDuplicates, validate: c.validate ? (t: string) => (t.length > 5 ? 'Too long' : undefined) : undefined, disabled: c.disabled, error: c.error ? 'Required' : undefined, suggestions: c.suggestions ? ['read', 'write', 'exec'] : undefined, note: c.notes ? (t: string) => `Note for ${t}` : undefined, warn: c.warns ? (t: string) => (t.includes('*') ? `${t} is broad` : undefined) : undefined }), 'value', c.value) },
	CheckboxGroup: { component: K.CheckboxGroup, props: (c) => bind(clean({ 'data-testid': 'cg', label: c.label ? 'Modes' : undefined, description: c.description ? 'Pick any' : undefined, error: c.error ? 'Pick at least one' : undefined, orientation: c.orientation, disabled: c.disabled, options: [{ value: 'a', label: 'Alpha', description: c.optionDescriptions ? 'First mode' : undefined, attrs: { 'data-testid': 'cg-a' } }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma', disabled: !!c.optionDisabled }] }), 'value', c.value) },
	Checkbox: { component: K.Checkbox, props: (c) => bind(clean({ 'data-testid': 'cb', indeterminate: c.indeterminate, disabled: c.disabled, hint: c.hint ? 'Some hint' : undefined, label: c.label ? 'Label text' : undefined, description: c.description ? 'Helper text' : undefined, children: c.children ? text('Accept') : undefined, onchange: c.onchange ? fn('change') : undefined, 'aria-label': c.children || c.label ? undefined : 'Accept' }), 'checked', c.checked) },
	Switch: { component: K.Switch, props: (c) => bind(clean({ 'data-testid': 'sw', disabled: c.disabled, label: c.label ? 'Label text' : undefined, description: c.description ? 'Helper text' : undefined, children: c.children ? text('Notifications') : undefined, 'aria-label': c.children || c.label ? undefined : 'Notifications' }), 'checked', c.checked) },
	// `options` is bound too, so a test can re-render the option list (`h.set('options', …)`)
	RadioGroup: { component: K.RadioGroup, props: (c) => bind(bind(clean({ 'data-testid': 'rg', label: c.label ? 'Size' : undefined, orientation: c.orientation, disabled: c.disabled }), 'value', opt(c.value)), 'options', [{ value: 'a', label: 'Small', description: c.descriptions ? 'Fits compact layouts' : undefined, attrs: { 'data-testid': 'rg-a' } }, { value: 'b', label: 'Medium', description: c.descriptions ? 'The default' : undefined, attrs: { 'data-testid': 'rg-b' } }, { value: 'c', label: 'Large', disabled: !!c.optionDisabled }]) },
	Slider: {
		component: K.Slider,
		props: (c) => {
			const [min, max] = c.bounds === '-50-50' ? [-50, 50] : c.bounds === '5-5' ? [5, 5] : [0, 100];
			return bind(clean({ labels: c.labels ? FR.Slider : undefined, min, max, step: c.step, marks: c.marks, nullable: c.nullable, disabled: c.disabled, label: c.label ? 'Level' : undefined, ariaLabel: c.label || c.bare ? undefined : 'Level', format: c.format ? (n: number) => `${n}%` : undefined }), 'value', c.range ? [min + (max - min) * 0.2, min + (max - min) * 0.7] : min + (max - min) * 0.4);
		}
	},
	ColorPicker: { component: K.ColorPicker, props: (c) => bind(clean({ labels: c.labels ? FR.ColorPicker : undefined, label: c.label ? 'Color' : undefined, ariaLabel: c.label ? undefined : 'Color', alpha: c.alpha, disabled: c.disabled, error: c.error ? 'Bad' : undefined, swatches: c.swatches ? undefined : [] }), 'value', c.value) },

	// ───────────── date & time
	Calendar: {
		component: K.Calendar,
		props: (c) => {
			const base = clean({ labels: c.labels ? FR.Calendar : undefined, mode: c.mode, min: c.min ? '2026-03-05' : undefined, max: c.max ? '2026-03-25' : undefined, weekStart: c.weekStart, locale: c.locale, disabledDate: c.disabledDate ? (iso: string) => iso.endsWith('-13') : undefined, onpick: fn('pick') });
			return c.mode === 'range' ? bind(base, 'range', c.value === 'set' ? { start: '2026-03-10', end: '2026-03-14' } : {}) : bind(base, 'value', c.value === 'set' ? '2026-03-15' : undefined);
		}
	},
	DatePicker: { component: K.DatePicker, props: (c) => bind(clean({ labels: c.labels ? FR.DatePicker : undefined, label: c.label ? 'Due' : undefined, ariaLabel: c.label ? undefined : 'Due date', min: c.min ? '2026-03-05' : undefined, max: c.max ? '2026-03-25' : undefined, disabled: c.disabled, error: c.error ? 'Bad' : undefined, weekStart: c.weekStart, placeholder: c.placeholder ? 'pick a date' : undefined }), 'value', opt(c.value)) },
	DateRangePicker: { component: K.DateRangePicker, props: (c) => bind(clean({ labels: c.labels ? FR.DateRangePicker : undefined, label: c.label ? 'Period' : undefined, min: c.min ? '2026-03-05' : undefined, max: c.max ? '2026-03-25' : undefined, presets: c.presets, disabled: c.disabled, error: c.error ? 'Bad' : undefined }), 'value', c.value) },
	TimePicker: { component: K.TimePicker, props: (c) => bind(clean({ labels: c.labels ? FR.TimePicker : undefined, label: c.label ? 'At' : undefined, ariaLabel: c.label || c.bare ? undefined : 'Time', hour12: c.hour12, step: c.step, disabled: c.disabled, error: c.error ? 'Bad' : undefined, placeholder: c.placeholder ? 'time' : undefined }), 'value', opt(c.value)) },
	DateTimePicker: { component: K.DateTimePicker, props: (c) => bind(clean({ labels: c.labels ? FR.DateTimePicker : undefined, label: c.label ? 'Deploy at' : undefined, ariaLabelPrefix: c.label ? undefined : 'Deploy at', min: c.min ? '2026-03-05' : undefined, max: c.max ? '2026-03-25' : undefined, hour12: c.hour12, step: c.step, disabled: c.disabled, error: c.error ? 'Bad' : undefined }), 'value', opt(c.value)) },
	DateTimeRangePicker: { component: K.DateTimeRangePicker, props: (c) => bind(clean({ labels: c.labels ? FR.DateTimeRangePicker : undefined, label: c.label ? 'Window' : undefined, min: c.min ? '2026-03-05' : undefined, max: c.max ? '2026-03-25' : undefined, presets: c.presets, hour12: c.hour12, step: c.step, disabled: c.disabled, error: c.error ? 'Bad' : undefined }), 'value', c.value) },
	TimeRangePicker: { component: K.TimeRangePicker, props: (c) => bind(clean({ labels: c.labels ? FR.TimeRangePicker : undefined, label: c.label ? 'Hours' : undefined, hour12: c.hour12, allowOvernight: c.allowOvernight, step: c.step, disabled: c.disabled, error: c.error ? 'Bad' : undefined }), 'value', c.value) },
	RRuleInput: { component: K.RRuleInput, props: (c) => bind(clean({ labels: c.labels ? FR.RRuleInput : undefined, label: c.label ? 'Schedule' : undefined, ariaLabel: c.label ? undefined : 'Fetch schedule', disabled: c.disabled, error: c.error ? 'Bad' : undefined, hint: c.hint ? 'When the source is fetched' : undefined, name: c.name ? 'schedule' : undefined, required: c.required, locale: 'en-US', timeZone: 'America/New_York', previewFrom: new Date(RRULE_PREVIEW_FROM), onchange: fn('change') }), 'value', RRULE_SAMPLES[c.value as string]) },
	HistoricalDateInput: { component: K.HistoricalDateInput, props: (c) => bind(bind(clean({ labels: c.labels ? FR.HistoricalDateInput : undefined, label: c.label ? 'Born' : undefined, ariaLabel: c.label ? undefined : 'Date of birth', disabled: c.disabled, error: c.error ? 'Bad' : undefined, hint: c.hint ? 'As the record gives it' : undefined, name: c.name ? 'born' : undefined, required: c.required, size: c.size, locale: 'en-US', onchange: fn('change'), onvalidity: fn('validity'), 'data-testid': 'hdate' }), 'value', opt(c.value)), 'valid', undefined) },
	DurationInput: { component: K.DurationInput, props: (c) => bind(clean({ labels: c.labels ? FR.DurationInput : undefined, label: c.label ? 'Timeout' : undefined, ariaLabel: c.label ? undefined : 'Timeout', units: [...(c.units as string)], min: c.min, max: opt(c.max), presets: c.presets ? undefined : [], placeholder: c.placeholder ? 'e.g. 1h' : undefined, disabled: c.disabled, error: c.error ? 'Bad' : undefined }), 'value', c.value) },
	FileUpload: { component: K.FileUpload, props: (c) => bind(clean({ labels: c.labels ? FR.FileUpload : undefined, accept: opt(c.accept), multiple: c.multiple, maxSize: opt(c.maxSize), maxFiles: opt(c.maxFiles), upload: c.upload ? uploaderFor(c.uploader) : undefined, hint: c.hint ? 'Drop CSVs' : undefined, list: c.list === false ? false : undefined, prompt: c.prompt ? 'Drop an image here' : undefined, disabled: c.disabled }), 'files', []) },
	FileUploadButton: { component: K.FileUpload, props: (c) => bind(clean({ labels: c.labels ? FR.FileUpload : undefined, accept: opt(c.accept), multiple: c.multiple, maxSize: opt(c.maxSize), maxFiles: opt(c.maxFiles), upload: c.upload ? uploaderFor(c.uploader) : undefined, hint: c.hint ? 'Drop CSVs' : undefined, list: c.list === false ? false : undefined, prompt: c.prompt ? 'Drop an image here' : undefined, disabled: c.disabled, variant: 'button', size: opt(c.size) as 'sm' | undefined, buttonVariant: opt(c.buttonVariant) as 'tonal' | undefined }), 'files', []) },

	// ───────────── layout
	Card: {
		component: K.Card,
		props: (c) => clean({ ...c.rest, padding: c.padding, elevation: c.elevation, href: c.kind === 'link' ? '#card' : undefined, 'aria-label': c.kind !== 'static' && !(c.header || c.children) ? 'Open card' : c.rest?.['aria-label'], /* a link with no text of its own needs a name */ onclick: c.kind === 'button' ? fn('click') : undefined, header: c.header ? html('<span>Header</span>') : undefined, footer: c.footer ? html('<span>Footer</span>') : undefined, children: c.children ? html('<span>Body</span>') : undefined, mediaPlaceholder: c.placeholder === true ? true : (c.placeholder as string | undefined), mediaAspect: c.aspect as string | number | undefined, media: c.mediaIcon ? html('<svg class="tr-icon" data-testid="mi" width="16" height="16" viewBox="0 0 16 16"><path d="M2 8h12"/></svg>') : c.mediaSvg ? html('<svg data-testid="ms" viewBox="0 0 160 90"><rect width="160" height="90"/></svg>') : c.media ? html('<div data-testid="media" style="height:96px;background:var(--tr-primary-container)"></div>') : undefined, actions: c.actions ? html('<button type="button" data-testid="act">Edit</button>') : undefined })
	},
	Page: {
		component: PageNavHarness,
		props: (c) => ({ kind: 'Page', mode: c.nav || false, both: c.both, overlay: c.overlay, leaf0: c.leaf0, ...clean({ title: 'Datasets', subtitle: c.subtitle ? 'acme / main' : undefined, icon: iconSrc(c.icon, c.iconKind, 'database'), compact: c.compact, inset: (c.inset === 'zero' ? 'none' : opt(c.inset)) as 'none' | 'sm' | undefined, fill: c.fill, level: opt(c.level) as 2 | undefined, meta: c.meta ? html('<span data-testid="meta">live</span>') : undefined, actions: c.actions ? html('<button type="button" data-testid="act">New</button>') : undefined, toolbar: c.toolbar ? pageToolbar : undefined, 'data-testid': 'page-title', headerAttrs: c.attrs ? { 'data-testid': 'hdr' } : undefined, bodyAttrs: c.attrs ? { 'data-testid': 'bdy', class: 'extra' } : undefined, children: html('<p data-testid="body">Body</p>') }) })
	},
	PageHeader: {
		component: PageNavHarness,
		props: (c) => ({ kind: 'PageHeader', mode: c.nav || false, both: c.both, overlay: c.overlay, leaf0: c.leaf0, ...clean({ title: c.longTitle ? 'A very long dataset title that has to truncate when the header is narrow and compact' : 'Datasets', subtitle: c.subtitle ? 'acme / main' : undefined, icon: iconSrc(c.icon, c.iconKind, 'database'), compact: c.compact, inset: (c.inset === 'zero' ? 'none' : opt(c.inset)) as 'none' | 'sm' | undefined, level: opt(c.level) as 2 | undefined, meta: c.meta ? (c.manyMeta ? html('<span style="display:contents"><span data-testid="meta">live</span><span>Open</span><span>Unreviewed</span><span>3 conflicts</span></span>') : html('<span data-testid="meta">live</span>')) : undefined, actions: c.actions ? html('<button type="button" data-testid="act">New</button>') : undefined, toolbar: c.toolbar ? pageToolbar : undefined, 'data-testid': 'page-title', headerAttrs: c.attrs ? { 'data-testid': 'hdr', class: 'extra' } : undefined }) })
	},
	TipDialog: { component: TipDialogHarness, props: (c) => ({ kind: c.kind }), settle: 30 },
	PageShell: { component: PageShellHarness, props: (c) => ({ ...c }), settle: 50 },
	IconTile: { component: K.IconTile, props: (c) => clean({ icon: iconSrc(true, c.iconKind, 'database'), size: c.size }) },
	ItemList: {
		component: K.ItemList,
		props: (c) => {
			const n = (c.count as number) ?? 3;
			const items = Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, title: `Review ${i + 1}`, note: `feature/${i + 1} -> main` }));
			return clean({
				items,
				label: 'Reviews',
				bordered: c.bordered,
				dense: c.dense,
				rowAttrs: c.attrs ? (r: any, i: number) => (i === 2 ? undefined : { 'data-testid': `row-${r.id}`, 'data-index': String(i) }) : undefined,
				linkAttrs: c.attrs ? (r: any, i: number) => (i === 2 ? undefined : { 'data-testid': `link-${r.id}` }) : undefined,
				href: c.href ? (r: any, i: number) => (c.href === 'some' && i === 1 ? undefined : `#${r.id}`) : undefined,
				onselect: c.onselect ? fn('select') : undefined,
				item: c.rich ? rich((r: any) => `<span data-testid="item-${r.id}"><strong>${r.title}</strong> <span style="border:1px solid currentColor;padding:0 4px">passed</span></span>`) : undefined,
				meta: c.meta ? rich((r: any) => `<span data-testid="meta-${r.id}">${r.note}</span>`) : undefined,
				actions: c.actions
					? createRawSnippet((it: () => any, i: () => number) => ({
							render: () => `<button type="button" data-testid="act-${it().id}" data-index="${i()}" aria-label="Open ${it().title}">Open</button>`,
							setup: (el: Element) => { const id = it().id; (el as HTMLElement).onclick = () => hs.event('action', [id]); }
						}))
					: undefined,
				empty: c.empty === 'text' ? 'Nothing open.' : c.empty === 'snippet' ? html('<em data-testid="empty">Nothing open.</em>') : undefined
			});
		}
	},
	CardEach: { component: CardEachHarness, props: (c) => ({ keyed: c.keyed, selecting: c.selecting }) },
	CardGrid: { component: CardGridHarness, props: (c) => ({ href: c.href }) },
	Panel: { component: K.Panel, props: (c) => bind(clean({ title: 'Details', subtitle: c.subtitle ? 'More info' : undefined, icon: iconSrc(c.icon, c.iconKind, 'info'), collapsible: c.collapsible, actions: c.actions ? html('<button type="button" aria-label="Add">+</button>') : undefined, children: html('<p data-testid="section-body">Body</p>') }), 'open', c.open) },
	Accordion: {
		component: K.Accordion,
		props: (c) => {
			// `longTitles`: wrapped questions (two and three lines at phone width); `richTitle`: a `title` snippet; `native`: <details> mode
			const titles: Record<string, string> = c.longTitles
				? { a: 'Can it tell me if my piano needs tuning, and how often should I check?', b: 'Does it work with digital pianos, keyboards and other instruments, or only acoustic upright pianos at home?', c: 'Charlie' }
				: { a: 'Alpha', b: 'Bravo', c: 'Charlie' };
			const p = clean({
				items: ['a', 'b', 'c'].map((id) => ({ id, title: titles[id], disabled: id === 'b' && !!c.disabledItem })),
				multiple: c.multiple,
				native: c.native,
				name: c.groupName,
				ontoggle: c.native || c.withToggle ? fn('toggle') : undefined,
				title: c.richTitle ? rich((id) => `<em data-testid="rt-${id}">Rich ${id}</em>`) : undefined,
				body: rich((id) => `<p data-testid="body-${id}">Body ${id}</p>`)
			});
			// `unbound`: no `open` binding at all, so the component's own default (nothing expanded) applies
			return c.unbound ? p : bind(p, 'open', c.open);
		}
	},
	DockWorkspace: {
		component: DockHarness,
		props: (c) => bind(bind(clean({ labels: c.labels ? FR.DockWorkspace : undefined, controlled: c.controlled, frozen: c.frozen, onchange: fn('change'), onclose: fn('close'), oncollapse: fn('collapse'), onadd: fn('add'), ondrop: fn('dropitem') }), 'layout', structuredClone(DOCK_LAYOUTS[c.layout as string])), 'tabs', dockTabs(c.keepMounted === 'none' ? undefined : (c.keepMounted as boolean)))
	},
	SplitPane: {
		component: K.SplitPane,
		props: (c) => bind(clean({ labels: c.labels ? FR.SplitPane : undefined, orientation: c.orientation, minFirst: c.minFirst, minSecond: 0, defaultSize: c.defaultSize, narrow: opt(c.narrow) as 'stack' | undefined, narrowSize: opt(c.narrowSize), first: c.fillFirst ? html('<div data-testid="first" style="height:100%">First</div>') : html('<div data-testid="first">First</div>'), second: c.nested ? html('<div data-testid="second">Second</div>') : html('<div data-testid="second">Second</div>') }), 'size', c.size)
	},
	SplitFill: { component: SplitFillHarness, props: (c) => clean({ narrow: c.narrow, boxH: c.boxH }) },
	Divider: { component: K.Divider, props: (c) => clean({ vertical: c.vertical, children: c.label ? text('or') : undefined }) },
	Heading: { component: K.Heading, props: (c) => clean({ level: c.level, size: opt(c.size), ...c.rest, children: c.empty ? undefined : text('Heading') }) },
	Text: { component: K.Text, props: (c) => clean({ size: c.size, tone: c.tone, as: c.as, mono: c.mono, numeric: c.numeric, wrap: c.wrap, ...c.rest, children: c.empty ? undefined : text(c.token ? 'trk_live_9f2c4e1ab7d34c0e8a51f6b29d0c3e7741aa05bd92c8e6f1d3b4a7c0e5f8912d9f2c4e1ab7d34c0e8a51f6b29d0c3e77' : 'Body text') }) },
	Eyebrow: { component: K.Eyebrow, props: (c) => clean({ tone: c.tone, as: c.as, children: text('Featured') }) },
	Overline: { component: K.Overline, props: (c) => clean({ as: c.as, children: text('Overline') }) },
	Link: { component: K.Link, props: (c) => clean({ labels: c.labels ? FR.Link : undefined, href: c.href === 'none' ? undefined : c.href === 'bad' ? 'http://' : c.href === 'internal' ? '/docs' : c.href === 'origin' ? `${location.origin}/docs` : 'https://example.com/', external: opt(c.external), ...c.rest, children: c.empty ? undefined : text('Read more') }) },
	AspectRatio: { component: K.AspectRatio, props: (c) => clean({ ratio: opt(c.ratio), ...c.rest, children: c.empty ? undefined : html('<div data-testid="ar-child" style="position:absolute;inset:0;background:var(--tr-primary-container)"></div>') }) },
	Image: { component: K.Image, props: (c) => clean({ src: c.src === 'ok' ? PIXEL : c.src === 'empty' ? '' : '/__missing__.png', alt: 'Sample', ratio: opt(c.ratio), fit: c.fit, position: opt(c.position), children: c.kids === 'picture' ? html(`<picture data-testid="pic"><source srcset="${PIXEL}" type="image/gif" /><img data-testid="pic-img" alt="Pic" src="${PIXEL}" /></picture>`) : c.kids === 'broken' ? html('<picture><img data-testid="pic-img" alt="Pic" src="/__missing__.png" /></picture>') : c.kids === 'none' ? html('<span>No image</span>') : undefined, placeholder: c.placeholder ? html('<div data-testid="ph" style="background:var(--tr-surface-container-high)">Loading</div>') : undefined, style: 'width:240px', ...c.rest }) },
	ImageCompare: {
		component: K.ImageCompare,
		props: (c) => bind(clean({
			before: c.source === 'snippet' ? html('<div data-testid="b-snip" style="width:100%;height:100%;background:#c33">B</div>') : svg('#c33'),
			after: c.source === 'snippet' ? html('<div data-testid="a-snip" style="width:100%;height:100%;background:#36c">A</div>') : svg('#36c'),
			labels: c.labels ? FR.ImageCompare : undefined, orientation: c.orientation, checkerboard: c.checkerboard, toolbar: c.toolbar, fit: c.fit, mode: c.mode, ratio: opt(c.ratio), ...c.rest
		}), 'position', 50)
	},
	Lightbox: { component: LightboxHarness, props: (c) => clean({ labels: c.labels ? FR.Lightbox : undefined, count: c.count, captions: c.captions, open: c.open, index: c.start, loop: c.loop, zoomable: c.zoomable, ...c.rest }), settle: 40 },
	Gallery: { component: K.Gallery, props: (c) => bind(clean({ items: Array.from({ length: c.count as number }, (_, i) => ({ src: pic(i + 1), alt: `Picture ${i + 1}`, caption: c.captions ? `Caption ${i + 1}` : undefined })), label: 'Trip photos', labels: c.labels ? FR.Gallery : undefined, lightboxLabels: c.labels ? FR.Lightbox : undefined, captions: c.captions, ratio: c.ratio, loop: c.loop, zoomable: c.zoomable, columns: opt(c.columns), ...c.rest }), 'open', false), settle: 40 },
	LightboxActions: { component: LightboxActionsHarness, props: (c) => clean({ count: c.count as number | undefined, actions: c.actions as boolean | undefined, ...c.rest }), settle: 40 },
	GalleryActions: { component: GalleryActionsHarness, props: (c) => clean({ count: c.count as number | undefined, ids: c.ids as boolean | undefined, ...c.rest }), settle: 40 },
	Carousel: { component: CarouselHarness, props: (c) => clean({ labels: c.labels ? FR.Carousel : undefined, count: c.count, dots: c.dots, arrows: c.arrows, loop: c.loop, autoplay: c.autoplay, linked: c.linked, ratio: opt(c.ratio), interval: c.interval, ...c.rest }), settle: 40 },
	ImageCropper: {
		component: K.ImageCropper,
		props: (c) => bind(bind(bind(bind(clean({
			labels: c.labels ? FR.ImageCropper : undefined, src: c.source === 'broken' ? '/__missing__.png' : quadrants(), alt: 'Sample', aspects: c.aspects === 'none' ? [] : undefined, actions: c.actions,
			minSize: c.minSize, type: c.type, tools: c.tools === 'both' ? ['crop', 'redact'] : c.tools === 'redact' ? ['redact'] : undefined, fill: c.fill,
			oncrop: (r: K.CropResult) => hs.event('crop', [{ w: r.canvas.width, h: r.canvas.height, rect: r.rect, type: r.blob?.type, size: r.blob?.size, redactions: r.redactions, px: Array.from(r.canvas.getContext('2d')!.getImageData(0, 0, 1, 1).data) }]), ...c.rest
		}), 'value', undefined), 'aspect', opt(c.aspect)), 'redactions', c.redactions ?? []), 'mode', c.mode ?? 'crop'),
		settle: 60
	},
	MediaPlayer: { component: MediaPlayerHarness, props: (c) => clean({ labels: c.labels ? FR.MediaPlayer : undefined, kind: c.kind, tracks: c.tracks, sources: c.sources, poster: c.poster, loop: c.loop, muted: c.muted, native: c.native, ...c.rest }), settle: 60 },
	PlaybackControls: { component: K.PlaybackControls, props: (c) => bind(bind(bind(clean({ steps: c.mode === 'labelled' ? ASSEMBLY : c.mode === 'steps' ? 12 : undefined, duration: c.mode === 'time' ? 4 : undefined, ticks: c.ticks, loop: c.loop, clock: c.clock, speeds: c.speeds === 'none' ? [] : undefined, label: c.named ? 'Assembly animation' : undefined, labels: c.labels ? FR.PlaybackControls : undefined, dir: c.rtl ? 'rtl' : undefined, onstep: fn('step'), onchange: fn('change'), 'data-testid': 'pc' }), 'playing', false), 'value', 0), 'speed', 1) },
	FloatingPanel: { component: FloatingPanelHarness, props: (c) => clean({ labels: c.labels ? FR.FloatingPanel : undefined, anchor: c.anchor, stack: c.stack, autohide: c.autohide, title: c.title, withActions: c.withActions, toggle: c.toggle, open: c.open, padding: c.padding, shape: c.shape, minWidth: c.minWidth, count: c.count, edge: c.edge, position: c.position, ...c.rest }) },
	FloatingPanelPill: { component: FloatingPanelHarness, props: (c) => clean({ labels: c.labels ? FR.FloatingPanel : undefined, shape: 'pill', anchor: c.anchor, stack: c.stack, autohide: c.autohide, title: c.title, toggle: c.toggle, open: c.open, padding: c.padding === 'default' ? undefined : c.padding, count: c.count, ...c.rest }) },
	// two panels at one anchor always stack: unstacked, they would overlap, and with no background both stay visible on top of each other
	FloatingPanelBare: { component: FloatingPanelHarness, props: (c) => clean({ labels: c.labels ? FR.FloatingPanel : undefined, surface: 'bare', shape: c.kind === 'card' ? 'card' : 'pill', anchor: c.anchor, stack: c.stack || c.count === 2, title: c.kind === 'card' ? false : c.title, toggle: c.toggle, open: c.open, padding: c.padding === 'default' ? undefined : c.padding, avatar: c.kind === 'pill-avatar' ? 'plain' : c.kind === 'pill-menu' ? 'menu' : undefined, count: c.count, ...c.rest }) },
	DescriptionList: { component: DescriptionListHarness, props: (c) => ({ layout: c.layout, dividers: c.dividers, source: c.source }) },
	// standalone item: `lead` is a string, a snippet, an empty string or absent (combo keys are not in specs.ts on purpose)
	ListItem: { component: K.ListItem, props: (c) => clean({ lead: c.lead === 'snippet' ? html('<em data-testid="rich-lead">Rich lead</em>') : c.lead === 'text' ? 'Tight scope.' : c.lead === 'empty' ? '' : undefined, children: c.body === false ? undefined : text('Item body') }) },
	LogView: { component: K.LogView, props: (c) => bind(clean({ text: LOG[c.sample as string] ?? LOG.ci, title: c.title ? 'Build log' : undefined, lineNumbers: c.lineNumbers, ansi: c.ansi, tail: opt(c.tail as number | undefined), copy: c.copy, labels: c.labels ? FR.LogView : undefined, 'data-testid': 'log' }), 'wrap', c.wrap ?? false) },
	VirtualList: { component: VirtualListHarness, props: (c) => clean({ count: c.count, variable: c.variable, itemHeight: c.itemHeight, overscan: c.overscan, role: c.role, buttons: c.buttons, pinned: opt(c.pinned), infinite: c.infinite, keyed: c.keyed, height: c.height === 'none' ? null : c.height, maxHeight: opt(c.maxHeight), estimatedHeight: c.estimatedHeight }) },
	InfiniteScroll: { component: InfiniteHarness, props: (c) => clean({ labels: c.labels ? FR.InfiniteScroll : undefined, pageSize: c.pageSize, max: c.max, button: c.button, href: opt(c.href), failTimes: c.failTimes, sync: c.sync, inScroller: c.inScroller, rootMargin: c.rootMargin, endLabel: opt(c.endLabel), delay: c.delay }) },
	Masonry: { component: MasonryHarness, props: (c) => clean({ count: c.count, columns: opt(c.columns), minColumnWidth: c.minColumnWidth, gap: c.gap, keyed: c.keyed }) },
	LargeChoice: { component: LargeChoiceHarness, props: (c) => bind(clean({ kind: c.kind, count: c.count, described: c.described, grouped: c.grouped, virtualizeAbove: c.virtualizeAbove }), 'value', c.kind === 'multiselect' ? [] : undefined) },
	ListItems: { component: ListItemsHarness, props: (c) => clean({ count: c.count, virtual: c.virtual, ordered: c.ordered, marker: c.marker, itemHeight: c.itemHeight, variable: c.variable, height: opt(c.height) }) },
	GeneratedStyle: { component: GeneratedStyleHarness, props: (c) => clean({ pkg: c.pkg, css: c.css, nonce: c.nonce, ambient: c.ambient }) },
	ManyTags: { component: ManyTagsHarness, props: (c) => ({ count: c.count, kind: c.kind }) },
	List: { component: ListHarness, props: (c) => ({ ordered: c.ordered, marker: c.marker, gap: c.gap, size: c.size, plain: c.plain, lead: typeof c.lead === 'string' ? c.lead : c.lead ? 'Tight scope.' : undefined, leadWeight: c.leadWeight }) },
	Scroller: { component: ScrollerHarness, props: (c) => clean({ ...c.rest, theme: c.theme, density: c.density, narrow: c.narrow, count: c.count, wrapped: c.wrapped, empty: c.empty, snap: c.snap, controls: c.controls, fade: c.fade, gap: c.gap, itemWidth: opt(c.itemWidth) }) },
	Stat: { component: StatHarness, props: (c) => clean({ ...c.rest, theme: c.theme, density: c.density, narrow: c.narrow, content: c.content, tone: c.tone, size: c.size, align: c.align }) },
	Prose: { component: ProseHarness, props: (c) => clean({ ...c.rest, theme: c.theme, density: c.density, narrow: c.narrow, as: c.as, empty: c.empty, size: c.size, maxWidth: opt(c.maxWidth), wrap: c.wrap }) },
	Container: { component: K.Container, props: (c) => clean({ ...c.rest, size: c.size, as: c.as, 'data-testid': 'lp', children: c.empty ? undefined : boxes(1) }) },
	Stack: { component: K.Stack, props: (c) => clean({ ...c.rest, gap: c.gap, align: c.align, as: c.as, 'data-testid': 'lp', children: c.empty ? undefined : boxes(3) }) },
	Cluster: { component: K.Cluster, props: (c) => clean({ ...c.rest, gap: c.gap, align: c.align, justify: c.justify, as: c.as, 'data-testid': 'lp', children: c.empty ? undefined : boxes(3) }) },
	Grid: { component: K.Grid, props: (c) => clean({ ...c.rest, min: c.min, gap: c.gap, as: c.as, 'data-testid': 'lp', children: c.empty ? undefined : boxes(5) }) },
	GridLayout: {
		component: K.GridLayout,
		props: (c) => bind(clean({
			labels: c.labels ? FR.GridLayout : undefined, cols: c.cols, editable: c.editable, rowHeight: c.defaults ? undefined : 60, gap: c.defaults ? undefined : 8, handle: c.handle ? '.hd' : undefined, breakpoints: c.breakpoints ? { 0: 3, 700: c.cols } : undefined, overflow: c.overflow, pitch: opt(c.pitch), compact: opt(c.compact), keyStep: opt(c.keyStep), stackBelow: opt(c.stackBelow), guides: opt(c.guides), oncolschange: fn('colschange'), 'data-testid': 'gl', onchange: fn('change'),
			tile: rich(({ item }: any) => `<div class="tilebox" style="border:1px solid var(--tr-outline-variant);background:var(--tr-surface-container);border-radius:8px;padding:4px"><div class="hd" data-testid="hd-${item.id}" style="font-weight:600">Tile ${item.id}${c.handleButton ? ` <button type="button" data-testid="menu-${item.id}">Menu</button>` : ''}</div><span data-testid="in-${item.id}">body</span>${c.interactive ? `<button type="button" data-testid="btn-${item.id}">Act</button>` : ''}</div>`)
		}), 'items', [
			{ id: 'a', x: 0, y: 0, w: 4, h: 2 }, { id: 'b', x: 4, y: 0, w: 4, h: 2, static: !!c.withStatic }, { id: 'c', x: 8, y: 0, w: 4, h: 2, minW: 2, maxW: 6, minH: 1 }, { id: 'd', x: 0, y: 2, w: 6, h: 2 }
		].map((i) => ({ ...i, x: Math.min(i.x, c.cols - i.w) })).map((i: any) => (typeof c.pitch === 'number' ? scaleTile(i, 4) : i)))
	},
	Dashboard: {
		component: DashboardHarness,
		props: (c) => bind(bind(clean({ labels: c.labels ? FR.Dashboard : undefined, widgetLabels: c.labels ? FR.Widget : undefined, gridLabels: c.labels ? FR.GridLayout : undefined, mode: c.mode, unit: 16, persist: c.persist ? 'harness-dashboard' : undefined, chartState: c.state, gap: c.mode === 'slots' ? 8 : undefined }), 'layout', c.mode === 'slots'
			? [{ id: 'stat-1', type: 'stat', x: 0, y: 0, w: 1, h: 1, shape: '1x1', settings: { value: '2,300' } }, { id: 'chart-1', type: 'chart', x: 1, y: 0, w: 2, h: 1, shape: '2x1' }, { id: 'list-1', type: 'list', x: 0, y: 1, w: 1, h: 2, shape: '1x2' }]
			: [{ id: 'stat-1', type: 'stat', x: 0, y: 0, w: 20, h: 8, settings: { value: '2,300' } }, { id: 'chart-1', type: 'chart', x: 20, y: 0, w: 24, h: 12 }, { id: 'list-1', type: 'list', x: 0, y: 8, w: 20, h: 12 }]), 'editing', c.editing),
		settle: 30
	},
	Widget: {
		component: K.Widget,
		props: (c) => clean({
			labels: c.labels ? FR.Widget : undefined, title: 'Tasks', icon: c.icon ? 'list' : undefined, subtitle: c.subtitle ? 'Last 30 days' : undefined, editing: c.editing, collapsible: c.collapsible, expandable: c.expandable,
			settings: c.settings === 'popover' || c.settings === 'drawer' ? html('<p data-testid="wsettings">Settings body</p>') : undefined, settingsIn: c.settings === 'drawer' ? 'drawer' : undefined,
			onsettings: c.settings === 'callback' ? fn('settings') : undefined, help: c.help === 'text' ? 'Help text' : c.help === 'snippet' ? html('<p data-testid="whelp">Rich help</p>') : undefined,
			removable: c.removable, onremove: fn('remove'), confirmRemove: c.confirm === false ? false : undefined,
			actions: c.actions ? [{ id: 'ping', label: 'Ping', icon: 'bell', onselect: fn('ping') }, { id: 'text', label: 'Text only', onselect: fn('text') }] : undefined,
			loading: c.state === 'loading', error: c.state === 'error' ? 'It failed.' : undefined, onretry: fn('retry'), empty: c.state === 'empty', compactBelow: c.narrow ? 100000 : undefined,
			extra: c.extra ? html('<span data-testid="wextra">Extra</span>') : undefined, children: html('<p data-testid="wbody">Body</p>')
		})
	},
	Band: { component: K.Band, props: (c) => clean({ background: c.background, padding: c.padding, size: c.size, as: c.as, ...c.rest, 'data-testid': 'band', children: c.empty ? undefined : html('<p data-testid=\"band-body\">Band content</p>') }) },
	Hero: { component: K.Hero, props: (c) => clean({ align: c.align, level: c.level, as: c.as, ...c.rest, 'data-testid': 'hero', title: text('Ship the interface'), eyebrow: c.eyebrow ? text('New release') : undefined, lede: c.lede ? text('A short supporting sentence.') : undefined, actions: c.actions ? html('<span style=\"display:contents\"><button type=\"button\">Start</button><a href=\"#docs\">Docs</a></span>') : undefined, media: c.media ? html('<div data-testid=\"hero-media\" style=\"height:200px;background:var(--tr-primary-container)\"></div>') : undefined }) },
	Dialog: { component: K.Dialog, props: (c) => bind(clean({ title: 'Edit', labels: c.labels ? FR.Dialog : undefined, size: c.size, alert: c.alert, children: html('<p>Dialog body</p>'), footer: c.footer ? html('<span>Footer</span>') : undefined }), 'open', true), settle: 30 },
	Alert: { component: K.Alert, props: (c) => bind(clean({ title: 'Delete?', intent: c.intent, confirmLabel: c.confirmLabel ? 'Delete' : undefined, cancelLabel: c.cancelLabel ? 'Cancel' : undefined, onconfirm: fn('confirm'), oncancel: fn('cancel'), children: html('<span>Are you sure?</span>') }), 'open', true), settle: 30 },
	Drawer: { component: K.Drawer, props: (c) => bind(clean({ labels: c.labels ? FR.Drawer : undefined, title: 'Settings', position: c.position, size: c.size, children: html('<p>Drawer body</p>'), footer: c.footer ? html('<span>Footer</span>') : undefined }), 'open', true), settle: 30 },
	Tooltip: { component: K.Tooltip, props: (c) => clean({ text: 'Helpful tip', shortcut: c.shortcut ? 'mod+shift+k' : undefined, content: c.rich ? html('<em data-testid="rich">Rich note</em>') : undefined, placement: c.placement, delay: c.delay, children: html('<button type="button" data-testid="tip-target">Hover me</button>') }) },
	FloatingTip: { component: FloatingTipHarness, props: (c) => clean({ open: c.open, rich: c.rich, text: c.content === 'text' ? 'Pointer tip' : undefined, x: c.at === 'bottom-right' ? 290 : 20, y: c.at === 'bottom-right' ? 190 : 20 }) },
	KeysCommands: { component: KeysCommandsHarness, props: () => ({}), settle: 30 },
	Tabs: {
		component: K.Tabs,
		props: (c) =>
			bind(
				bind(
					clean({
						labels: c.labels ? FR.Tabs : undefined,
						variant: c.variant,
						iconOnly: c.iconOnly,
						collapseLabelBelow: c.collapse as number | true | undefined,
						overflow: opt(c.overflow) as 'menu' | undefined,
						maxTabWidth: opt(c.maxw) as number | undefined,
						panel: rich((id) => `<p data-testid="panel-${id}">Panel ${id}</p>`),
						onclose: (id: string) => { hs.event('close', [id]); hs.vals.tabs = hs.vals.tabs.filter((t: any) => (c.closeAll ? false : t.id !== id)); },
						onreorder: fn('reorder'),
						tabExtra: c.extra ? rich((t: any) => `<span data-testid="extra-${t.id}"><button type="button" data-testid="extra-btn-${t.id}">x</button>${t.id}</span>`) : undefined,
						tabExtraLabel: c.extraLabel ? (t: any) => (t.id === 'a' ? '3 collaborators' : '') : undefined
					}),
					'tabs',
					['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].slice(0, c.count).map((id, i) => ({ id, label: `Tab ${id.toUpperCase()}${c.long === 'many' || (c.long === 'one' && id === 'a') ? ' with a very long descriptive label that cannot possibly fit in a narrow tab strip' : ''}`, icon: c.icons ? 'info' : undefined, disabled: !!c.disabledTab && i === 1, closable: !!c.closable, dirty: !!c.dirty && i === 0, href: c.href ? `#tab-${id}` : undefined }))
				),
				'value',
				opt(c.value)
			)
	},
	Tour: { component: TourHarness, props: (c) => bind(bind(bind(clean({ labels: c.labels ? FR.Tour : undefined, missing: c.missing, content: c.content, far: c.far, plain: c.plain, intro: c.intro, placement: c.placement as string | undefined, bare: c.bare, connector: c.connector === 'off' ? 'none' : opt(c.connector as string | undefined), markers: c.markers, group: c.group, radius: c.radius, stepper: opt(c.stepper as string | undefined), stepTitles: c.stepTitles, overview: c.overview, tourLabel: c.tourLabel, late: opt(c.late as string | undefined) }), 'open', c.open ?? true), 'step', c.step ?? 0), 'mode', c.mode ?? 'steps') },
	HoverCard: {
		component: K.HoverCard,
		props: (c) => {
			const load = c.load || c.fail ? async () => { fn('load')(); await sleep(c.slow ? 400 : 150); if (c.fail === 'always' || (c.fail === 'once' && hs.events.filter((e) => e.name === 'load').length === 1)) throw new Error('nope'); return 'Ada Lovelace'; } : undefined;
			return clean({
				label: 'Record preview', labels: c.labels ? FR.HoverCard : undefined, placement: c.placement, openDelay: c.timing === 'fast' ? 50 : undefined, closeDelay: c.timing === 'fast' ? 150 : undefined, load,
				openKeys: c.openKeys,
				error: c.errorSnippet ? rich((r: any) => `<p data-testid="hc-error">Failed: ${String((r as Error)?.message ?? r)}</p>`) : undefined,
				loading: c.loadingSnippet ? html('<p data-testid="hc-loading">Fetching…</p>') : undefined,
				trigger: c.plain ? html('<span data-testid="hc-trigger">Record 42</span>') : html('<a href="#rec" data-testid="hc-trigger">Record 42</a>'),
				children: rich((v) => c.bare ? `<span data-testid="hc-body">${v ?? 'Static preview'}</span>` : `<span data-testid="hc-body">${v ?? 'Static preview'} <button type="button" data-testid="hc-action">Open</button></span>`)
			});
		}
	},
	PaletteLab: { component: PaletteLabHarness, props: (c) => clean({ paletteLabels: c.labels ? FR.CommandPalette : undefined, sheetLabels: c.labels ? FR.ShortcutSheet : undefined, providers: c.providers, paletteShortcut: c.paletteShortcut, sheetShortcut: c.sheetShortcut, recents: c.recents, storageKey: c.storageKey, withCommands: c.withCommands, showShortcuts: c.showShortcuts, commandPrefix: c.commandPrefix, commandPlaceholder: c.commandPlaceholder }) },
	InheritLab: { component: InheritLabHarness, props: (c) => clean({ comp: c.comp }) },
	ClipLab: { component: ClipLabHarness, props: (c) => clean({ host: c.host, comp: c.comp, pad: c.pad, hostH: c.hostH }) },
	PopoverLab: { component: PopoverLabHarness, props: (c) => clean({ fixed: c.fixed, placement: c.placement, align: c.align, x: c.x, y: c.y, width: c.width, height: c.height, owner: c.owner, popWidth: c.popWidth, popMaxWidth: c.popMaxWidth }) },
	FormSpread: { component: FormSpreadHarness, props: (c) => ({ kind: c.kind }), settle: 20 },
	Stepper: { component: StepperHarness, props: (c) => bind(clean({ labels: c.labels ? FR.Stepper : undefined, steps: ['One', 'Two', 'Three', 'Four'].map((label, i) => ({ id: `s${i}`, label, description: c.descriptions ? `About ${label}` : undefined, optional: !!c.optional && i === 2, error: !!c.error && i === 1 })), orientation: c.orientation, clickable: c.clickable, withPanel: c.panel ? true : undefined }), 'current', c.current) },
	Tree: { component: K.Tree, props: (c) => bind(bind(bind(clean({ labels: c.labels ? FR.Tree : undefined, nodes: treeNodes(c), checkable: c.checkable, label: 'Files', loadChildren: c.lazy ? async (n: any) => { await sleep(10); if (c.lazy === 'fail') throw new Error('load failed'); return [{ id: `${n.id}-x`, label: `${n.label} child` }]; } : undefined }), 'expanded', c.expanded), 'selected', opt(c.selected)), 'checked', []) },
	TreeSelect: { component: K.TreeSelect, props: (c) => bind(clean({ labels: c.labels ? FR.TreeSelect : undefined, nodes: places, multiple: c.multiple, leafOnly: c.leafOnly, clearable: c.clearable, disabled: c.disabled, label: c.label ? 'Place' : undefined, ariaLabel: c.label ? undefined : 'Place', error: c.error ? 'Required' : undefined, placeholder: c.placeholder ? 'Pick a place' : undefined, fullPath: c.fullPath, popoverWidth: opt(c.popoverWidth), wrapLabels: opt(c.wrapLabels) }), 'value', c.multiple ? (c.value === 'none' ? [] : ['paris']) : opt(c.value)), settle: 20 },
	TransferList: { component: K.TransferList, props: (c) => bind(clean({ labels: c.labels ? FR.TransferList : undefined, options: transferItems(c), label: c.label ? 'Roles' : undefined, hint: c.hint ? 'Pick roles' : undefined, error: c.error ? 'Required' : undefined, disabled: c.disabled, searchable: c.searchable }), 'value', c.value) },
	Roving: { component: RovingHarness, props: (c) => clean({ orientation: c.orientation, wrap: c.wrap, selector: c.selector, rtl: c.rtl, bare: c.bare }) },
	TreeAdvanced: { component: TreeAdvancedHarness, props: (c) => clean({ folders: c.folders, per: c.per, expandAll: c.expandAll, virtual: c.virtual, multiple: c.multiple, draggable: c.draggable, menu: c.menu, actions: c.actions, activate: c.activate, rowHeight: c.rowHeight, height: c.height, selected0: c.selected0, menuEmpty: c.menuEmpty, meta: c.meta, canDropAll: c.canDropAll }), settle: 30 },
	TreeOptions: { component: TreeOptionsHarness, props: (c) => clean({ clickAction: c.clickAction, actionsVisibility: opt(c.actionsVisibility), checkable: c.checkable, status: c.status, statusTip: c.statusTip, actions: c.actions, draggable: c.draggable, multiple: c.multiple, activate: c.activate, menu: c.menu, longLabel: c.longLabel, width: c.width, selected0: opt(c.selected0), virtual: c.virtual, toolbar: c.toolbar, pin: c.pin, disabledGroup: c.disabledGroup }), settle: 30 },
	LabelsLab: {
		component: LabelsLabHarness,
		props: (c) => clean({
			config: c.config ? { Pagination: { previous: 'Config previous' }, Lab: { x: 'from config', a: 'Config A' }, Unused: undefined } : undefined,
			outer: c.outer ? { Pagination: { next: 'Outer next', previous: 'Outer previous' }, Dialog: { close: 'Outer close' } } : undefined,
			inner: c.inner ? { Pagination: { next: 'Inner next' } } : undefined,
			reactive: c.reactive
		})
	},
	Breadcrumbs: {
		component: K.Breadcrumbs,
		props: (c) => ({ max: c.max, current: c.current, trailing: c.trailing, ...(c.labels === 'labels' ? { labels: FR.Breadcrumbs } : c.labels ? { label: 'Fil d’Ariane', moreLabel: 'Afficher le chemin' } : {}), onnavigate: c.navigate ? fn('navigate') : undefined, items: Array.from({ length: c.count }, (_, i) => (i === c.count - 1 && c.current !== false ? { label: `Page ${i + 1}` } : c.hrefs ? { label: `Page ${i + 1}`, href: `#p${i}` } : c.handlers ? { label: `Page ${i + 1}`, onclick: fn(`crumb${i}`) } : { label: `Page ${i + 1}` })) })
	},
	NavLink: { component: K.NavLink, props: (c) => ({ href: '#here', current: c.current, icon: c.glyph ? 'file' : undefined, variant: c.variant, 'data-x': 'y', children: text(c.icon ? 'Docs ↗' : 'Docs') }) },
	NavList: { component: K.NavList, props: (c) => ({ label: 'Main', orientation: c.orientation, variant: c.variant, items: c.items ? [{ label: 'Home', href: '#home', current: true, icon: c.icons ? 'home' : undefined }, { label: 'Docs', href: '#docs', icon: c.icons ? 'file' : undefined }] : undefined, children: html('<li><a href="#extra">Extra</a></li>') }) },
	Footer: { component: K.Footer, props: (c) => clean({ variant: c.variant, contained: c.contained, class: 'extra', 'data-x': 'y', brand: c.brand ? html('<strong>Brand</strong>') : undefined, meta: c.meta ? html('<span>Meta text</span>') : undefined, links: c.links ? html('<span style="display:contents"><a href="#g1">Group one</a><a href="#g2">Group two</a></span>') : undefined, children: c.free ? html('<span>Free form</span>') : undefined, start: c.start ? html('<span>Copyright</span>') : undefined, center: c.center ? html('<a href="#l">Links</a>') : undefined, end: c.end ? html('<a href="#s">Social</a>') : undefined }) },
	FooterLinks: { component: FooterLinksHarness, props: (c) => clean({ variant: c.variant, list: c.list }) },
	ContainedChrome: { component: ContainedChromeHarness, props: (c) => clean({ size: c.size, sticky: c.sticky, variant: c.variant }) },
	SkipLink: { component: K.SkipLink, props: (c) => clean({ labels: c.labels ? FR.SkipLink : undefined, href: opt(c.href), children: c.label ? text('Jump to main') : undefined }) },
	Truncate: { component: TruncateHarness, props: (c) => clean({ width: c.width, label: c.label, tooltip: c.tooltip as string | false | undefined }) },
	ToolbarBells: { component: ToolbarBellsHarness, props: (c) => clean({ size: c.size, count: c.count, countMax: c.countMax, countDisplay: c.countDisplay, dir: c.dir, density: c.density }) as any },
	BellBar: { component: BellBarHarness, props: (c) => clean({ kind: c.kind, size: c.size, count: c.count, dir: c.dir, density: c.density, countMax: c.countMax, countDisplay: c.countDisplay }) as any },
	ContextMenuApi: { component: ContextMenuApiHarness, props: (c) => clean({ longPress: c.longPress as boolean | number | undefined, dynamic: c.dynamic as boolean | undefined, empty: c.empty as boolean | undefined, noItems: c.noItems as boolean | undefined }) },
	ContextMenuBare: { component: ContextMenuBareHarness, props: (c) => clean({ children: c.children as boolean | undefined }) },
	MenuSubCollision: { component: MenuSubCollisionHarness, props: (c) => clean({ corner: c.corner as string | undefined }) },
	MenuHeight: { component: MenuHeightHarness, props: (c) => clean({ mode: c.mode as string | undefined, at: c.at as string | undefined, count: c.count as number | undefined, density: c.density as string | undefined, nested: c.nested as boolean | undefined, spacer: c.spacer as boolean | undefined }) as any },
	MenuAction: { component: MenuActionHarness, props: (c) => clean({ keepOpen: c.keepOpen, timed: c.timed as boolean | undefined }) },
	MenuLayers: { component: MenuLayersHarness, props: (c) => clean({ keepOpen: c.keepOpen }) },
	MenuButtonTrigger: { component: MenuButtonTriggerHarness, props: (c) => clean({ tooltip: c.tooltip as string | undefined }) },
	NavbarOverlap: { component: NavbarOverlapHarness, props: (c) => clean({ collapseBelow: c.collapseBelow, menuAlign: c.menuAlign }) },
	NavbarShrink: { component: NavbarShrinkHarness, props: (c) => clean({ content: c.end, centered: c.center, brandButton: c.brandButton, brandKind: c.brandKind }) },
	NavbarMenuEnd: { component: NavbarMenuEndHarness, props: (c) => clean({ collapseBelow: c.collapseBelow }) },
	Navbar: { component: K.Navbar, props: (c) => clean({ brand: c.brand ? html('<strong>Acme</strong>') : undefined, sticky: c.sticky, variant: c.variant, elevated: c.elevated, class: 'extra', collapseBelow: c.collapseBelow, menuAlign: c.menuAlign, menuPosition: c.menuPosition, menuFooter: c.menuFooter ? html('<p>Footer note</p>') : undefined, contained: c.contained, menu: c.menu ? html('<nav aria-label="Site"><ul style="display:flex;gap:8px;margin:0;padding:0;list-style:none"><li><a href="#alpha">Alpha</a></li><li><a href="#beta">Beta</a></li></ul></nav>') : undefined, start: c.start ? html('<strong>Brand</strong>') : undefined, center: c.center ? html('<span>Center</span>') : undefined, end: c.end ? html('<span>End</span>') : undefined }) },
	Sidebar: {
		component: K.Sidebar,
		props: (c) => bind(bind({ labels: c.labels ? FR.Sidebar : undefined, items: [...(c.headings ? [{ heading: 'Main' }] : []), { id: 'a', label: 'Alpha', icon: 'home', shortcut: c.shortcut ? 'mod+k' : undefined, attrs: { 'data-testid': 'sb-a' }, href: c.hrefs ? '#a' : undefined, badge: c.badges ? 3 : undefined }, { id: 'b', label: 'Bravo', icon: 'file', href: c.hrefs ? '#b' : undefined }, ...(c.children ? [{ id: 'g', label: 'Group', icon: 'folder', children: [{ id: 'g1', label: 'Child 1' }, { id: 'g2', label: 'Child 2' }] }] : [])] }, 'active', opt(c.active)), 'collapsed', c.collapsed)
	},
	BottomNav: { component: BottomNavFrameHarness, props: (c) => { const all = [['Home', 'home'], ['Docs', 'book'], ['Cart', 'cart'], ['Account', 'user']] as const; return { framed: c.framed ?? true, 'data-x': 'y', showBelow: c.showBelow, items: all.slice(0, c.items).map(([label, icon], i) => ({ label, href: `#${label.toLowerCase()}`, icon: c.icons ? icon : undefined, current: c.current && i === 0 })) }; } },
	BottomSheet: { component: BottomSheetHarness, props: (c) => bind(bind(bind(clean({ labels: c.labels ? FR.BottomSheet : undefined, snaps: opt(c.snaps) === 'px' ? [80, 200, 320] : undefined, field: c.field }), 'snap', c.snap), 'height', 0), 'inset', 0), settle: 30 },
	ResponsivePanel: { component: ResponsivePanelHarness, props: (c) => bind(bind(bind(bind(bind(clean({ labels: c.labels ? FR.ResponsivePanel : undefined, side: opt(c.side) as 'left' | 'right' | undefined, resizable: c.resizable ? true : undefined, sheetBelow: opt(c.sheetBelow) as number | string | undefined, snaps: opt(c.snaps) === 'px' ? [80, 200, 320] : undefined, label: c.label as string | undefined }), 'snap', c.snap ?? 0), 'sheet', false), 'height', 0), 'inset', 0), 'width', opt(c.width) ?? '360px'), settle: 30 },
	BottomNavShell: { component: BottomNavShellHarness, props: (c) => ({ ...c }) },
	AppShell: { component: AppShellHarness, props: (c) => clean({ ...c, labels: c.labels ? FR.AppShell : undefined }) as any },
	Shell: { component: ShellHarness, props: (c) => ({ ...c, labels: c.labels ? FR.Shell : undefined }), settle: 50 },

	// ───────────── data & feedback
	DataTable: {
		component: K.DataTable as unknown as Component<any>,
		props: (c) => {
			const rows = makeRows(c.rows);
			return bind(bind(bind(bind(clean({
				caption: 'Table', columns: columns(c), rows, rowKey: (r: any) => String(r.id), maxHeight: '320px', labels: c.labels ? FR.DataTable : undefined, paginationLabels: c.labels ? FR.Pagination : undefined,
				pagination: c.pagination, pageSize: c.pageSize, virtual: c.virtual, rowHeight: 32,
				selectable: c.selectable, columnMenu: c.columnMenu, filterable: c.filterable, remote: c.remote, searchable: c.searchable,
				getChildren: c.tree ? (r: any) => r.kids : undefined,
				toolbar: c.toolbar ? html('<span data-testid="toolbar">Toolbar</span>') : undefined,
				cell: c.cell ? rich((row, col) => (col.key === 'team' ? `<b data-testid="cell-team">${row.team}</b>` : `<span>${row[col.key]}</span>`)) : undefined,
				hasMore: !!c.infinite, onloadmore: c.infinite ? fn('loadmore') : undefined
			}), 'filters', {}), 'sort', null), 'checked', []), 'selected', undefined);
		}
	},
	DataTableHeader: { component: DataTableHeaderHarness, props: (c) => ({ mode: c.mode }), settle: 30 },
	DataTableCells: { component: DataTableCellHarness, props: (c) => ({ mode: c.mode }), settle: 30 },
	DataTableEdit: { component: DataTableEditHarness, props: (c) => clean({ labels: c.labels ? FR.DataTable : undefined, count: c.count, host: c.host, fill: c.fill, virtual: c.virtual, pagination: c.pagination, tree: c.tree, selectable: c.selectable, custom: c.custom, apply: c.apply, hostH: c.hostH, locale: c.locale }), settle: 30 },
	DataTableResize: { component: DataTableResizeHarness, props: (c) => clean({ host: c.host, virtual: c.virtual, count: c.count, wide: c.wide, pagination: c.pagination, persist: c.persist, seed: c.seed, fill: c.fill, hostW: c.hostW, flex: c.flex, selectable: c.selectable }), settle: 30 },
	PanelFlex: { component: PanelFlexHarness, props: () => ({}), settle: 30 },
	ScreenFlex: { component: ScreenFlexHarness, props: (c) => clean({ collapsible: c.collapsible, minHeight0: c.minHeight0 }), settle: 400 },
	KanbanBoard: { component: KanbanHarness, props: (c) => clean({ labels: c.labels ? FR.KanbanBoard : undefined, limits: c.limits, strict: c.strict, collapsed: c.collapsed, draggable: c.draggable, veto: c.veto, custom: c.custom, collapsible: c.collapsible, narrow: c.narrow, plain: c.plain }), settle: 30 },
	EventCalendar: { component: EventCalendarHarness, props: (c) => clean({ labels: c.labels ? FR.EventCalendar : undefined, withToday: c.withToday, view: c.view, date: opt(c.date as any), weekStart: c.weekStart, locale: c.locale, editable: c.editable, hour12: opt(c.hour12 as any), custom: c.custom, veto: c.veto, crowded: c.crowded, hours: c.hours }), settle: 30 },
	Dnd: { component: DndHarness, props: (c) => clean({ tableLabels: c.labels ? FR.DataTable : undefined, menu: c.menu, tree: c.tree, table: c.table, rowDrop: c.rowDrop, customPayload: c.customPayload }), settle: 30 },
	DataTableGroup: { component: DataTableGroupHarness, props: (c) => clean({ labels: c.labels ? FR.DataTable : undefined, mode: c.mode, detail: c.detail, virtual: c.virtual, byFn: c.byFn, count: c.count, custom: c.custom, fill: c.fill }), settle: 30 },
	DataTablePinned: { component: DataTablePinnedHarness, props: (c) => clean({ labels: c.labels ? FR.DataTable : undefined, count: c.count, selectable: c.selectable, virtual: c.virtual, pagination: c.pagination, edit: c.edit, fill: c.fill, group: c.group, flexName: c.flexName, pins: c.pins, filters: c.filters, hostW: c.hostW, hide: c.hide as string[] | undefined, groupFn: c.groupFn }), settle: 30 },
	// #449: stacked rows below a container width, for Table and DataTable
	TableStack: { component: TableStackHarness, props: (c) => clean({ labels: c.labels ? FR.DataTable : undefined, kind: c.kind, hostW: c.hostW, stackBelow: c.stackBelow, count: c.count, selectable: c.selectable, labelled: c.labelled, group: c.group, edit: c.edit, virtual: c.virtual, filterable: c.filterable, pinned: c.pinned, pagination: c.pagination, noTitle: c.noTitle, dir: c.dir, pad: c.pad, fewCols: c.fewCols, role: c.role as string | undefined, initialSort: c.initialSort as any }), settle: 30 },
	DataTableViewport: { component: DataTableViewportHarness, props: (c) => clean({ mode: c.mode }), settle: 30 },
	DataTableRemotePaging: { component: DataTableRemotePagingHarness, props: (c) => clean({ count: c.count, withTotal: c.withTotal, virtual: c.virtual, startPage: c.startPage, delay: c.delay, pageSize: c.pageSize, startStale: c.startStale, startFilters: c.startFilters, preload: c.preload, clearRows: c.clearRows, noStale: c.noStale, filterRow: c.filterRow }), settle: 30 },
	FormDialogDependent: { component: FormDialogDependentHarness, props: (c) => clean({ mode: c.mode, delay: c.delay, slow: c.slow, badDep: c.badDep }), settle: 80 },
	FormDialogRich: { component: FormDialogRichHarness, props: (c) => clean({ mode: c.mode, slow: c.slow, size: c.size }), settle: 80 },
	DataTableOps: { component: DataTableOpsHarness, props: (c) => clean({ count: c.count, virtual: c.virtual, pagination: c.pagination, selectable: c.selectable, loading: c.loading, stale: c.stale, menu: c.menu, cancel: c.cancel, showStatus: c.showStatus }), settle: 30 },
	Table: {
		component: TableHarness,
		props: (c) =>
			clean({
				caption: c.caption ? 'API keys' : undefined,
				columns: c.columns === 'none' ? undefined : c.columns === 'aligned' ? ['Name', { header: 'Size', align: 'end' }, { header: 'State', align: 'center' }] : ['Name', 'Size', 'State'],
				dense: c.dense,
				striped: c.striped,
				hover: c.hover,
				borders: c.borders,
				stickyHeader: c.sticky,
				maxHeight: c.sticky ? '90px' : undefined,
				rows: c.rows
			})
	},
	ReorderList: {
		component: K.ReorderList,
		props: (c) =>
			bind(
				bind(
					clean({
						labels: c.labels ? FR.ReorderList : undefined,
						buttons: c.buttons,
						handles: c.handles,
						reorderable: c.reorderable,
						actionsOn: c.actionsOn,
						label: 'Modes',
						// `details` rows use the default body (label, description, meta); otherwise the caller's own row content
						item: c.details ? undefined : rich((m: any) => `<span data-testid="item-${m.id}">${m.label}</span>`),
						getDescription: c.details ? (m: any) => `${m.label} description that is long enough to need an ellipsis in a narrow list` : undefined,
						getMeta: c.details ? () => '2h ago' : undefined,
						actions: c.actions
							? createRawSnippet((it: () => any) => ({
									render: () => `<button type="button" data-testid="del-${it().id}" aria-label="Delete ${it().label}">x</button>`,
									setup: (el: Element) => { const id = it().id; (el as HTMLElement).onclick = () => hs.event('delete', [id]); }
								}))
							: undefined,
						onselect: fn('select'),
						onreorder: (from: number, to: number) => {
							hs.event('reorder', [from, to]);
							const next = [...hs.vals.items];
							next.splice(to, 0, ...next.splice(from, 1));
							hs.vals.items = next;
						}
					}),
					'items',
					['a', 'b', 'c'].slice(0, c.count).map((id) => ({ id, label: `Mode ${id.toUpperCase()}` }))
				),
				'selected',
				opt(c.selected)
			)
	},
	Timeline: { component: K.Timeline, props: (c) => clean({ labels: c.labels ? FR.Timeline : undefined, timeWidth: opt(c.timeWidth) as string | number | undefined, items: Array.from({ length: c.count }, (_, i) => ({ id: `t${i}`, time: c.longTime ? `2026-11-14 10:0${i}:00 UTC` : `0${i}:00`, title: `Event ${i + 1}`, kind: c.kinds ? (['primary', 'success', 'warning', 'danger', 'neutral'] as const)[i % 5] : undefined, icon: c.icons ? 'tick' : undefined, description: c.descriptions ? 'Details here' : undefined, href: c.links && i % 2 === 0 ? `#event-${i + 1}` : undefined })), title: c.titleSnippet ? rich((it) => `<span data-testid="tl-title">${it.title} <small>(${it.id})</small></span>`) : undefined, body: c.body ? rich((it) => `<em data-testid="tl-body">${it.id}</em>`) : undefined }) },
	RelativeTime: { component: K.RelativeTime, props: (c) => clean({ value: (c.value as number | string | undefined) ?? Date.UTC(2026, 0, 1, 9, 30), now: c.now === false ? undefined : (c.nowAt as number | undefined) ?? Date.UTC(2026, 0, 4, 9, 30), locale: (c.locale as string | undefined) ?? 'en-US', numeric: c.numeric, live: c.live, ...c.rest }) },
	TextDiff: { component: K.TextDiff, props: (c) => c.source === 'empty' ? clean({ labels: c.labels ? FR.TextDiff : undefined, ...c.rest }) : c.source === 'tokens' ? clean({ labels: c.labels ? FR.TextDiff : undefined, tokens: [{ type: 'eq', text: 'the ' }, { type: 'del', text: 'quick' }, { type: 'ins', text: 'slow' }, { type: 'eq', text: ' fox' }], ...c.rest }) : clean({ labels: c.labels ? FR.TextDiff : undefined, old: 'the quick brown fox', new: c.identical ? 'the quick brown fox' : 'the slow brown dog', ...c.rest }) },
	Tag: { component: K.Tag, props: (c) => clean({ color: c.color as string | undefined, intent: c.intent, variant: c.variant, size: c.size, icon: iconSrc(c.icon && !c.iconSnippet, c.iconKind, 'info'), iconSnippet: c.iconSnippet ? html('<svg data-testid="custom-icon" viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="5"/></svg>') : undefined, ...(c.extras ? { class: 'x-extra', 'data-x': 'y', 'aria-label': 'Custom tag', title: 'Tip', removeLabel: 'Dismiss' } : {}), onremove: c.removable ? fn('remove') : undefined, actions: c.actions && c.actions !== 'none' ? [{ icon: 'cog', label: 'Settings', onselect: fn('act-settings') }, { icon: 'star', label: 'Pin', onselect: fn('act-pin'), pressed: c.actions === 'pressed' }, { icon: 'plus', label: 'Add', onselect: fn('act-add'), disabled: true }] : undefined, href: c.href ? '#tag' : undefined, onclick: c.clickable ? fn('click') : undefined, ...c.rest, children: text('Label') }) },
	ToggleChip: { component: K.ToggleChip, props: (c) => bind(clean({ color: c.color as string | undefined, intent: c.intent, size: c.size, icon: c.icon ? 'info' : undefined, check: c.check, disabled: c.disabled, onchange: c.silent ? undefined : fn('change'), ...c.rest, children: c.empty ? undefined : text('Rust') }), 'pressed', c.pressed) },
	ChipGroup: {
		component: K.ChipGroup,
		props: (c) => bind(clean({ multiple: c.multiple, allowEmpty: opt(c.allowEmpty), label: 'Technology', color: c.color as string | undefined, size: c.size, check: c.check, layout: c.desc === 'list' ? 'list' : undefined, onchange: fn('change'), options: ['Rust', 'Go', 'Svelte', 'TypeScript', 'PostgreSQL', 'Kubernetes', 'WebAssembly', 'GraphQL'].map((l, i) => clean({ value: l.toLowerCase(), label: l, icon: c.icons ? 'info' : undefined, description: c.desc !== 'none' && i % 2 === 0 ? `About ${l}` : undefined, disabled: i === 2 && c.disabledOption ? true : undefined, color: i === 0 ? (c.optionColor as string | undefined) : undefined })) }), 'value', c.multiple ? (c.value === 'rust' ? ['rust'] : []) : opt(c.value))
	},
	TypeGlyph: { component: K.TypeGlyph, props: (c) => clean({ kind: opt(c.kind), type: opt(c.type), label: opt(c.label), size: c.size }) },
	CommandPaletteTrigger: { component: K.CommandPaletteTrigger, props: (c) => bind(clean({ placeholder: c.placeholder ? 'Find anything…' : undefined, shortcut: c.shortcut === 'none' ? null : opt(c.shortcut), collapseBelow: opt(c.collapse), 'data-testid': 'cpt' }), 'open', false) },
	Badge: { component: K.Badge, props: (c) => clean({ intent: opt(c.intent), status: opt(c.status), dot: c.dot, icon: iconSrc(c.icon && !c.iconSnippet, c.iconKind, 'info'), iconSnippet: c.iconSnippet ? html('<svg data-testid="custom-icon" viewBox="0 0 16 16" width="16" height="16"><circle cx="8" cy="8" r="5"/></svg>') : undefined, ...(c.extras ? { class: 'x-extra', 'data-x': 'y', 'aria-label': 'Custom badge', title: 'Tip' } : {}), ...c.rest, children: c.bare ? undefined : text('Status') }) },
	Avatar: { component: K.Avatar, props: (c) => clean({ name: c.name, size: c.size, status: opt(c.status), src: c.src === 'broken' ? 'http://127.0.0.1:1/none.png' : c.src === 'inline' ? 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' : undefined }) },
	AvatarGroup: { component: K.AvatarGroup, props: (c) => ({ labels: c.labels ? FR.AvatarGroup : undefined, max: c.max, size: c.size, people: Array.from({ length: c.count }, (_, i) => ({ name: `Person ${i + 1}` })) }) },
	Callout: { component: K.Callout, props: (c) => clean({ labels: c.labels ? FR.Callout : undefined, intent: c.intent, title: c.title ? 'Heads up' : undefined, icon: iconSrc(c.icon, c.iconKind, 'cog'), onclose: c.onclose ? fn('close') : undefined, actions: c.actions ? html('<button type="button">Act</button>') : undefined, children: c.children ? text('Body text') : undefined }) },
	Spinner: { component: K.Spinner, props: (c) => clean({ size: c.size, value: opt(c.value), intent: c.intent }) },
	ProgressBar: { component: K.ProgressBar, props: (c) => clean({ labels: c.labels ? FR.ProgressBar : undefined, value: opt(c.value), indeterminate: c.indeterminate || undefined, intent: c.intent, label: c.label ? 'Uploading' : undefined, showValue: c.showValue, size: c.size }) },
	Skeleton: { component: K.Skeleton, props: (c) => clean({ variant: c.variant, lines: c.lines, rows: opt(c.rows as any), cols: opt(c.cols as any), label: c.label as any, width: c.width ? 120 : undefined, height: c.height ? 24 : undefined }) },
	EmptyState: { component: K.EmptyState, props: (c) => clean({ title: 'Nothing here', icon: c.iconKind ? iconSrc(true, c.iconKind, 'search') : opt(c.icon), intent: c.intent, description: c.description ? 'Try something else.' : undefined, actions: c.actions ? html('<button type="button">Create</button>') : undefined }) },
	TableOfContents: { component: TocHarness, props: (c) => bind(clean({ labels: c.labels ? FR.TableOfContents : undefined, explicit: c.explicit, pageScroll: c.pageScroll, scroller: opt(c.scroller as any), container: opt(c.container as any), offset: c.offset, activeZone: c.activeZone, title: c.title ? 'Contents' : undefined, minItems: opt(c.minItems as any) }), 'active', undefined), settle: 60 },
	Wizard: { component: WizardHarness, props: (c) => bind(clean({ labels: c.labels ? FR.Wizard : undefined, orientation: c.orientation, cancel: c.cancel, initial: c.initial ? { name: 'Ada' } : undefined }), 'current', 0), settle: 60 },
	PinInput: { component: K.PinInput, props: (c) => bind(clean({ labels: c.labels ? FR.PinInput : undefined, length: c.length, type: c.type, mask: c.mask, label: c.label ? 'Verification code' : undefined, hint: c.hint ? 'Sent by SMS' : undefined, error: c.error ? 'Wrong code' : undefined, disabled: c.disabled, name: c.name ? 'code' : undefined, size: c.size, onchange: fn('change'), oncomplete: fn('complete') }), 'value', c.value) },
	Rating: { component: K.Rating, props: (c) => bind(clean({ half: c.half, readonly: c.readonly, disabled: c.disabled, size: c.size, max: c.max, clearable: c.clearable, labels: c.labels ? FR.Rating : undefined, label: c.label ? 'Quality' : undefined, name: c.name ? 'stars' : undefined, onchange: fn('change') }), 'value', c.value) },
	DialogHost: { component: DialogHostHarness, props: (c) => ({ kind: c.kind, intent: c.intent, multiline: c.multiline, queued: c.queued }), settle: 60 },
	Mask: { component: MaskHarness, props: (c) => bind(clean({ value: c.value, type: c.type, inPlace: c.inPlace }), 'pattern', c.pattern ?? '(999) 999-9999') },
	GanttChart: {
		component: K.GanttChart,
		props: (c) => ({ labels: c.labels ? FR.GanttChart : undefined, tasks: ganttSample(), today: '2026-11-18', zoom: c.zoom ?? 'week', collapsed: c.collapsed ? ['design'] : [], readonly: !!c.readonly, toolbar: c.toolbar !== false, height: '24rem', onchange: fn('change') }),
		settle: 60
	},
	SchemaForm: { component: SchemaFormHarness, props: () => ({ schema: { type: 'object', properties: {} } }), settle: 80 },
	SchemaFieldset: {
		component: SchemaFieldsetHarness,
		props: (c) => bind(bind(clean({
			schema: connectorSchema, labels: c.labels ? FR.FormDialog : undefined, disabled: c.disabled, editor: c.editor, errors: c.errors ? { 'auth.user': 'Unknown user', '': 'Could not save' } : undefined, onchange: fn('change')
		}), 'value', c.value === 'filled' ? { name: 'Orders', mode: 'push', tags: ['prod'], auth: { user: 'sync' }, steps: [{ op: 'copy' }], headers: { a: 1 } } : opt(c.value)), 'valid', undefined),
		settle: 80
	},
	JsonControl: {
		component: SchemaFieldsetHarness,
		props: (c) => bind(clean({ json: true, label: c.label === false ? undefined : 'Payload', ariaLabel: c.label === false ? 'Payload' : undefined, hint: c.hint ? 'Raw JSON' : undefined, error: c.error ? 'Rejected' : undefined, required: c.required, disabled: c.disabled, editor: c.editor, labels: c.labels ? FR.JsonControl : undefined, onchange: fn('change'), onparseerror: fn('parseerror') }), 'value', c.value === 'object' ? { a: 1 } : opt(c.value))
	},
	FormDialog: { component: FormDialogHarness, props: (c) => ({ mode: c.mode, theme: c.theme, density: c.density, description: c.description, required: c.required, hint: c.hint, withCustom: c.withCustom, layout: c.layout, size: c.size, labels: c.labels ? FR.FormDialog : undefined }), settle: 80 },
	DesktopOnly: { component: DesktopOnlyHarness, props: (c) => clean({ labels: c.labels ? FR.DesktopOnly : undefined, gate: c.gate, what: opt(c.what), title: c.title, description: c.description, summary: c.summary, flags: c.flags, attrs: c.attrs }) },
	Toaster: { component: ToasterHarness, props: (c) => ({ labels: c.labels ? FR.Toaster : undefined, intent: c.intent, timeout: c.timeout, count: c.count, nav: c.nav, dialog: c.dialog }), settle: 30 },

	// ───────────── visualisation
	LineChart: { component: LineChart, props: (c) => clean({ labels: c.labels ? FR.LineChart : undefined, x: c.hourly ? hourly(c.hourly) : xs(10, c.dates), series: seriesN(c.series, c.hourly || 10, { nulls: c.nulls }), area: c.area, stacked: c.stacked, zeroBaseline: c.zeroBaseline, directLabels: c.directLabels, title: c.title ? 'Traffic' : undefined, subtitle: c.subtitle ? 'Daily' : undefined,
		// #374: vertical reference line, axis titles, and a cursor (Dates when x holds Dates: JSON props from a test cannot carry them)
		referenceLines: c.xRefs ? [{ axis: 'x', value: c.dates ? new Date(Date.UTC(2026, 0, 3)) : 2, label: 'Release' }] : undefined,
		xLabel: c.axisTitles ? (c.dates ? 'Day' : 'Crank angle (°)') : undefined, yLabel: c.axisTitles ? 'Requests (per s)' : undefined,
		cursor: c.cursor && c.cursor !== 'none' ? (c.dates ? new Date(Date.UTC(2026, 0, 5, 12)) : 4.5) : undefined,
		cursorReadout: c.cursor && c.cursor !== 'none' ? true : undefined, cursorInteractive: c.cursor === 'interactive' || undefined }) },
	BarChart: { component: BarChart, props: (c) => clean({ labels: c.labels ? FR.BarChart : undefined, categories: c.hourly ? hourly(c.hourly) : c.hourNames ? hourly(c.hourNames).map(hourName) : Array.from({ length: c.cats }, (_, i) => `Cat ${i + 1}`), series: seriesN(c.series, c.hourly || c.hourNames || c.cats, { negatives: c.negatives }), stacked: c.stacked, horizontal: c.horizontal, showValues: c.showValues, title: c.title ? 'Revenue' : undefined }) },
	ChartFrame: {
		component: ChartFrameInternal,
		props: () => ({
			items: [{ name: 'Hostile', color: 'red}body{display:none}x{' }, { name: 'Valid', color: 'rgb(1, 2, 3)' }, { name: 'Loader', color: 'url(https://example.invalid/x)' }],
			labels: { chart: 'Chart', table: 'Table', legend: 'Legend' },
			plot: html('<div data-testid="plot">plot</div>'),
			table: html('<table><tbody><tr><td>1</td></tr></tbody></table>'),
			ontoggle: fn('toggle')
		})
	},
	DonutChart: { component: DonutChart, props: (c) => clean({ labels: c.labels ? FR.DonutChart : undefined, slices: Array.from({ length: c.slices }, (_, i) => ({ name: `Slice ${i + 1}`, value: 10 + i * 7 })), centerLabel: c.centerLabel ? 'Total' : undefined, format: c.format ? (n: number) => `${n} u` : undefined, title: c.title ? 'Share' : undefined, size: c.size }) },
	Histogram: { component: Histogram, props: (c) => bind(clean({ labels: c.labels ? FR.Histogram : undefined, values: c.data === 'empty' ? [] : c.data === 'few' ? [1, 2, 2, 3, 5, 8, 9] : lorem, bins: c.bins, domain: c.domain ? [0, 100] : undefined, title: c.title ? 'Latency' : undefined }), 'range', c.range ? [20, 60] : null) },
	Sparkline: { component: Sparkline, props: (c) => ({ values: ({ flat: [5, 5, 5, 5], trend: [1, 3, 2, 5, 8], nulls: [1, null, 3, null, 2], single: [4], allnull: [null, null, null] } as Record<string, (number | null)[]>)[c.values], width: c.width, height: c.height, color: c.color ? 'var(--tr-primary)' : undefined, label: c.label === null ? null : c.label ? 'Revenue' : undefined }) },
	ScatterChart: { component: ScatterChart, props: (c) => clean({ labels: c.translated ? FR.ScatterChart : undefined, points: Array.from({ length: c.points }, (_, i) => clean({ x: (i * 37) % 100, y: ((i * 53) % 80) + (i % 3) * 5, size: c.size ? 1 + ((i * 7) % 20) : undefined, group: c.groups ? `Group ${(i % c.groups) + 1}` : undefined, label: c.labels ? `Item ${i + 1}` : undefined })), xLabel: c.axisLabels ? 'Latency (ms)' : undefined, yLabel: c.axisLabels ? 'Errors' : undefined, title: c.title ? 'Latency vs errors' : undefined }) },
	DensityChart: {
		component: DensityChart,
		props: (c) => {
			const { xs, ys, ids } = cloud(c.points, c.groups);
			const names = Array.from({ length: c.groups }, (_, i) => `Group ${i + 1}`);
			return clean({
				labels: c.labels ? FR.DensityChart : undefined,
				...(c.typed ? { xs, ys, groupIds: c.groups ? ids : undefined, groupNames: c.groups ? names : undefined } : { points: Array.from(xs, (x, i) => clean({ x, y: ys[i], group: c.groups ? names[ids[i]] : undefined })) }),
				xLabel: c.axisLabels ? 'Latency (ms)' : undefined,
				yLabel: c.axisLabels ? 'Errors' : undefined,
				title: c.title ? 'Request density' : undefined,
				highlight: c.highlight ? { xs: [-1000, 0, 1000], ys: [-1000, 0, 1000], labels: ['Alpha', 'Bravo', 'Charlie'], name: 'Incidents' } : undefined,
				tooltip: c.tooltip ? rich((it: any) => `<div data-testid="dc-tip">${it.kind === 'bin' ? `bin ${it.count}` : `${it.highlight ? 'highlight' : 'point'} ${it.index} ${it.group ?? ''}`}</div>`) : undefined
			});
		}
	},
	ColorScale: { component: ColorScale, props: (c) => clean({ labels: c.labels ? FR.ColorScale : undefined, low: '0%', high: '40+%', mid: c.mid ? '20%' : undefined, caption: c.caption ? 'Error rate' : undefined, label: c.label ? 'Share of failing requests' : undefined, palette: c.palette, vertical: c.vertical }) },
	StatTile: { component: StatTile, props: (c) => clean({ labels: c.labels ? FR.StatTile : undefined, size: c.size, label: 'Revenue', value: c.value === 'text' ? 'n/a' : 12480, format: c.format && c.value === 'number' ? (n: number) => `$${n}` : undefined, delta: ({ up: 4.2, down: -3.1, zero: 0 } as Record<string, number>)[c.delta], deltaGoodDirection: c.good, spark: c.spark ? [3, 5, 4, 7, 6, 9] : undefined }) },
	Graph: {
		component: Graph,
		props: (c) => {
			const tb = c.direction === 'TB';
			const at = (x: number, y: number) => (tb ? { x: y * 1.4, y: x * 0.7 } : { x, y });
			const custom = c.nodeTypes || c.updater ? 'custom' : undefined;
			const nodes: any[] = [
				{ id: 'a', label: 'Alpha', ...at(0, 0), kind: 'primary', input: false },
				{ id: 'b', label: 'Bravo', type: custom, ...at(260, 0), ...(c.ports ? { ports: [{ id: 'in', side: tb ? 'top' : 'left', kind: 'in' }, { id: 'yes', side: tb ? 'bottom' : 'right', kind: 'out', label: 'yes' }, { id: 'no', side: 'bottom', kind: 'out', label: 'no' }] } : {}) },
				{ id: 'c', label: 'Charlie', ...at(260, 130), kind: 'warning' },
				{ id: 'd', label: 'Delta', ...at(520, 60), kind: 'success', output: false }
			];
			const edges: any[] = [
				{ id: 'e1', from: 'a', to: 'b', animated: !!c.animated, label: 'one' },
				{ id: 'e2', from: 'a', to: 'c' },
				{ id: 'e3', from: 'b', to: 'd', ...(c.ports ? { fromPort: 'yes' } : {}) },
				{ id: 'e4', from: 'c', to: 'd', label: 'four' }
			];
			const p: Record<string, any> = clean({
				labels: c.labels ? FR.Graph : undefined, edgeType: c.edgeType, direction: c.direction, minimap: c.minimap, minimapPosition: c.minimapPosition, connectable: c.connectable, editable: c.editable, height: 420,
				nodeTypes: c.updater
					// interactive custom node: renames itself through `ctx.update`, hosts a text input and a wheel-opt-out region
					? { custom: createRawSnippet((ctx: () => any) => ({
						render: () => `<div data-testid="upd-node" style="padding:8px;border:1px solid var(--tr-outline-variant);background:var(--tr-surface-container-low);color:var(--tr-on-surface);width:100%;height:100%;box-sizing:border-box"><button type="button" data-testid="upd">rename</button> <input data-testid="upd-input" aria-label="note" /> <span data-testid="upd-state">${ctx().node.label}</span><div class="nowheel" data-testid="nowheel">scroll</div></div>`,
						setup: (el: Element) => { (el.querySelector('button') as HTMLButtonElement).onclick = () => ctx().update({ label: 'Renamed' }); }
					})) as any }
					: c.nodeTypes ? { custom: rich((ctx) => `<div data-testid="custom-node" style="padding:8px;border:1px solid var(--tr-outline-variant);background:var(--tr-surface-container-low);color:var(--tr-on-surface);width:100%;height:100%;box-sizing:border-box">custom ${ctx.node.label}</div>`) } : undefined,
				node: c.node ? rich((ctx) => `<div data-testid="default-custom" style="padding:8px">⬡ ${ctx.node.label}</div>`) : undefined,
				body: c.body ? rich((n) => `<small data-testid="body-extra">${n.id}</small>`) : undefined,
				edgeLabel: c.edgeLabel ? rich((e) => (e.label ? `<span data-testid="edge-label">${e.label}</span>` : '<span></span>')) : undefined
			});
			bind(p, 'nodes', nodes); bind(p, 'edges', edges); bind(p, 'selected', []); bind(p, 'selectedEdge', undefined);
			return p;
		},
		settle: 60
	},
	Network: {
		component: Network,
		props: (c) => {
			const doc = c.sample === 'small' ? netFx.small() : netFx.kinds();
			const ids = doc.entities.map((e) => e.id);
			const p: Record<string, any> = clean({
				label: 'Investigation chart', labels: c.labels ? FR.Network : undefined, readonly: c.readonly || undefined, grid: c.grid ? { size: 20, snap: true, visible: true } : undefined,
				emphasis: c.emphasis ? { hidden: [ids[1]], dimmed: [ids[2], doc.links[0].id], highlighted: [ids[3], doc.links[1].id] } : undefined,
				peers: c.peers ? netFx.peers : undefined, onchange: fn('change'), onselect: fn('select'), onactivate: fn('activate'), oncursor: c.peers ? fn('cursor') : undefined
			});
			bind(p, 'entities', doc.entities); bind(p, 'links', doc.links); bind(p, 'mode', c.mode ?? 'select');
			bind(p, 'selection', c.selection === 'one' ? [ids[0]] : c.selection === 'many' ? [ids[0], ids[3], doc.links[0].id] : []);
			return p;
		},
		settle: 60
	},
	/** A Network wired like an app: changes applied with applyOps (`apply`), remote batches through the bound `remote` prop. */
	NetworkApp: {
		component: NetworkAppHarness,
		props: (c) => {
			const doc = c.sample === 'kinds' ? netFx.kinds() : c.sample === 'findPath' ? netFx.findPath() : c.sample === 'themelines' ? netFx.themelines() : netFx.small();
			const p: Record<string, any> = clean({ apply: c.apply, reid: c.reid, veto: c.veto, onselect: fn('select'), onactivate: fn('activate'), oncontextmenu: fn('contextmenu'), onviewport: fn('viewport') });
			bind(p, 'entities', doc.entities); bind(p, 'links', doc.links); bind(p, 'selection', []); bind(p, 'mode', 'select'); bind(p, 'remote', []); bind(p, 'viewport', { x: -50, y: -50, zoom: 1 });
			return p;
		},
		settle: 60
	},
	/** The performance fixture: 5,000 entities and 10,000 links (`n` / `m` override the counts). */
	NetworkPerf: {
		component: NetworkPerfHarness,
		props: (c) => {
			const p: Record<string, any> = clean({ n: c.n, m: c.m, timed: c.timed, mode: c.mode, timeZone: c.timeZone });
			bind(p, 'selection', []);
			return p;
		},
		settle: 100
	},
	GraphOverlay: { component: GraphOverlayHarness, props: (c) => clean({ closeDelay: c.closeDelay }), settle: 60 },
	GraphExplorer: {
		component: Graph,
		props: (c) => {
			// a binary tree of `n` nodes plus a few cross links; kinds and shapes cycle so every variant shows up
			const n = c.n ?? 12;
			const kinds = ['primary', 'success', 'warning', 'danger', 'neutral'];
			const shapes = ['rect', 'circle', 'diamond'];
			const nodes: any[] = Array.from({ length: n }, (_, i) => ({
				id: `n${i}`, label: `Node ${i}`, x: (i % 40) * 220, y: Math.floor(i / 40) * 90, kind: kinds[i % 5],
				...(c.shapes ? { shape: shapes[i % 3], ...(i % 3 ? { width: 96, height: 96 } : {}) } : {})
			}));
			const edges: any[] = [];
			for (let i = 1; i < n; i++) edges.push({ id: `e${i}`, from: `n${Math.floor((i - 1) / 2)}`, to: `n${i}`, kind: kinds[i % 3] });
			for (let i = 4; i < n; i += 7) edges.push({ id: `x${i}`, from: `n${i}`, to: `n${i - 3}`, kind: 'danger' });
			const p: Record<string, any> = clean({ labels: c.labels ? FR.Graph : undefined, layout: c.layout, legend: c.legend ? true : undefined, editable: c.editable, edgeType: c.edgeType, minimap: c.minimap, height: 420 });
			bind(p, 'nodes', nodes); bind(p, 'edges', edges); bind(p, 'selected', []); bind(p, 'collapsed', []); bind(p, 'hiddenEdgeKinds', []);
			return p;
		},
		settle: 60
	},
	Map: {
		component: OLMap,
		props: (c) => bind(bind(clean({
			labels: c.labels ? FR.Map : undefined, basemap: c.basemap, height: 320, fitOnLoad: c.fitOnLoad, editSelected: c.editSelected,
			markers: c.markers ? [{ id: 'a', lon: -122.4, lat: 37.8, label: 'SF', description: 'West', kind: 'success' }, { id: 'b', lon: 2.35, lat: 48.85, label: 'Paris', kind: 'warning' }] : [],
			geojson: c.geojson ? { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { name: 'Line', kind: 'primary' }, geometry: { type: 'LineString', coordinates: [[-10, 10], [20, 40]] } }, { type: 'Feature', properties: { name: 'Zone' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] } }] } : undefined,
			popup: c.popup ? rich((m) => `<div data-testid="popup-body">${m.label}</div>`) : undefined,
			featurePopup: c.popup ? rich((f) => `<div data-testid="feature-popup-body">${f.id}</div>`) : undefined,
			toolbar: c.toolbar ? html('<button type="button" aria-label="Extra">x</button>') : undefined
		}), 'selected', opt(c.selected)), 'center', [0, 20]),
		settle: 700
	},
	Markdown: { component: Markdown, props: (c) => clean({ text: MD[c.sample], headingOffset: c.offset, labels: c.labels ? FR.Markdown : undefined }) },
	MarkdownEditor: { component: MarkdownEditor, props: (c) => bind(bind(clean({ label: 'Body', hint: c.hint ? 'Markdown is supported.' : undefined, error: c.error ? 'Write a few words' : undefined, preview: c.preview === 'none' ? false : c.preview, autosize: c.autosize, disabled: c.disabled, readonly: c.readonly, rows: 6, name: 'body', labels: c.labels ? FR.MarkdownEditor : undefined, markdown: { allowRelative: true, math: c.math ? TeX : undefined, labels: c.labels ? FR.Markdown : undefined } }), 'value', c.value ?? '## Opening hours\n\nOpen **every day** from 9 to 17, see [the map](/map).\n\n- Ring the bell\n- Bring a `ticket`'), 'view', c.view ?? 'write') },
	Math: { component: TeX, props: (c) => clean({ tex: TEX[c.sample], display: c.display, label: c.label ? 'Position after t seconds' : undefined, labels: c.labels ? FR.Math : undefined }) },
	MarkdownMath: { component: Markdown, props: (c) => clean({ text: MD_MATH[c.sample], math: c.math ? TeX : undefined }) },
	MarkdownOverrides: { component: MarkdownOverridesHarness, props: (c) => ({ text: MD.rich, via: c.via }) },
	MarkdownEditorPalette: { component: MarkdownEditorPaletteHarness, props: () => ({}) },
	MarkdownRelative: { component: MarkdownRelativeHarness, props: (c) => clean({ text: 'See [Station 123](/records/abc), [notes](#notes), [out](https://example.com) and [evil](//evil.example).', via: c.via, allowRelative: c.allowRelative, own: c.own, snippet: c.link }) },
	ChatThread: { component: ChatThreadHarness, props: (c) => bind(bind(bind({ count: c.count, onfinish: fn('finish'), labels: c.labels ? FR.ChatThread : undefined, messageLabels: c.labels ? FR.ChatMessage : undefined } as Record<string, any>, 'tail', c.streaming ? 'Streaming…' : 'Done.'), 'streaming', c.streaming), 'follow', true), settle: 30 },
	ChatQuestion: { component: ChatQuestionHarness, props: (c) => bind(clean({ height: c.height, options: c.options, before: c.before, after: c.after }), 'follow', c.follow ?? true), settle: 50 },
	ChatKit: { component: ChatKitHarness, props: (c) => ({ theme: c.theme, density: c.density, narrow: c.narrow }) },
	ChatMessage: {
		component: C.ChatMessage,
		props: (c) => clean({ labels: c.labels ? FR.ChatMessage : undefined, role: c.role, text: MD[c.text], plain: c.plain, markdown: c.markdown, streaming: c.streaming, typing: c.typing, onfinish: fn('finish'), tools: c.tools ? html('<div data-testid="tools">Tool row</div>') : undefined, children: c.children ? html('<div data-testid="extra">Extra content</div>') : undefined, reasoning: c.reasoning === 'none' ? undefined : MD[c.reasoning], showReasoning: opt(c.show) })
	},
	ChatReasoning: {
		component: ChatReasoningHarness,
		props: (c) => bind(bind(bind(bind(bind(clean({ storageKey: c.key ? 'truss-chat-reasoning' : undefined, onfinish: fn('finish') }), 'showReasoning', c.shown), 'own', opt(c.own)), 'streaming', c.streaming), 'text', 'The answer is 42.'), 'reasoning', 'Let me **think** about the `question`.\n\n- check the input\n- compare options'),
		settle: 30
	},
	ToolCalls: { component: ToolCallsHarness, props: (c) => clean({ count: c.count, variant: c.variant, details: opt(c.details), labels: c.labels ? FR.ToolCalls : undefined, itemLabels: c.labels ? FR.ToolCall : undefined }) },
	ToolDrawer: { component: ToolDrawerHarness, props: (c) => bind(clean({ position: c.position, details: opt(c.details) }), 'open', true), settle: 30 },
	LayerSheet: { component: LayerSheetHarness, props: (c) => clean({ host: c.host, kind: c.kind }), settle: 30 },
	// #450: link items follow real SvelteKit navigations on the harness route
	SidebarRoute: { component: SidebarRouteHarness, props: (c) => bind(clean({ followRoute: c.followRoute, variant: c.variant }), 'active', opt(c.active)) },
	PeekFollowups: { component: PeekFollowupsHarness, props: (c) => clean({ host: c.host, content: c.content }), settle: 30 },
	DrawerList: { component: DrawerListHarness, props: (c) => bind(clean({ height: c.height, parentHeight: c.parentHeight, items: c.items, ...c.rest }), 'open', true), settle: 30 },
	ToolCall: {
		component: C.ToolCall,
		props: (c) => bind(clean({
			name: c.name === 'mcp' ? 'mcp__github__create_issue' : 'Read file',
			status: c.status,
			labels: c.labels ? FR.ToolCall : undefined,
			summary: c.summary ? '3 rows' : undefined,
			reason: c.status === 'skipped' && c.summary ? 'depends on a denied change' : undefined,
			variant: c.variant,
			formatName: c.format ? C.formatToolName : undefined,
			input: c.data === 'input' || c.data === 'full' ? toolInput : undefined,
			output: c.data === 'full' ? toolOutput : undefined,
			error: c.data === 'error' ? 'ENOENT: no such file' : undefined,
			leading: c.leading ? html('<svg data-testid="leading" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="5"/></svg>') : undefined,
			details: c.details ? html('<pre data-testid="details">{"path": "a.ts"}</pre>') : opt(c.mode)
		}), 'open', c.open),
		settle: 20
	},
	ChatComposerRef: { component: ChatComposerRefHarness, props: (c) => clean({ value: opt(c.value), trim: c.trim }) },
	ChatComposer: {
		component: C.ChatComposer,
		props: (c) => bind(clean({ sendOn: c.sendOn, busy: c.busy, minRows: c.minRows, maxRows: c.maxRows, disabled: c.disabled, onsend: fn('send'), actions: c.actions ? html('<button type="button" aria-label="Attach">+</button>') : undefined }), 'value', c.value)
	},
	ChatSessions: { component: ChatSessionsHarness, props: (c) => clean({ labels: c.labels ? FR.ChatSessions : undefined, archived: c.archived, empty: c.empty, titleRow: c.titleRow, timed: c.timed, deletable: c.deletable, deleteDelay: c.deleteDelay, deleteAs: c.deleteAs }) },
	ChatTitle: { component: C.ChatTitle, props: (c) => clean({ title: 'Untitled', actions: c.actions ? html('<button type="button">Share</button>') : undefined, onrename: c.rename ? fn('rename') : undefined }) },
	CommentThread: { component: CommentThreadHarness, props: (c) => clean({ reply: c.reply, events: c.events, role: c.role, plain: c.plain, format: c.format, timed: c.timed, avatar: c.avatar, slot: c.slot }), settle: 30 },
	ChatStatus: { component: C.ChatStatus, props: (c) => clean({ variant: c.variant, label: c.label ? 'Thinking…' : undefined, children: c.children ? text(' (step 2)') : undefined }) },
	QuestionForm: { component: C.QuestionForm, props: (c) => clean({ labels: c.labels ? FR.QuestionForm : undefined, questions: questionSets[c.set], allowOther: c.allowOther, mode: c.tabs ? 'tabs' : undefined, review: opt(c.review), header: c.header ? html('<span data-testid="attn-icon">Needs your answer</span>') : undefined, numberKeys: c.tabs ? true : undefined, submitOnModEnter: c.tabs ? true : undefined, onsubmit: fn('submit'), onskip: c.skip ? fn('skip') : undefined }) },
	ProposalCard: { component: ProposalCardHarness, props: (c) => { const p = clean({ title: c.title, editable: c.editable, discard: c.discard, save: c.save, actions: c.actions, async: c.async, readme: c.readme, host: c.host, named: c.named, labels: c.labels }); for (const [k, v] of Object.entries({ text: undefined, busy: c.busy ?? false, error: undefined, draft: undefined, editing: false, posted: false })) bind(p, k, v); return p; }, settle: 30 },
	QuestionAnswers: { component: C.QuestionAnswers, props: (c) => clean({ labels: c.labels ? FR.QuestionAnswers : undefined, questions: questionSets[c.set], declined: c.declined }) },
	/** The Map with its exported methods (fit, setView, getView, updateSize) reachable as window.__mapRef. */
	MapRef: { component: MapRefHarness, props: () => ({ height: 320, basemap: 'none' }), settle: 500 },
	ChromeOverMap: { component: ChromeOverMapHarness, props: () => ({}), settle: 500 },
	/** #302: `layers` (simplestyle points, lines and a hidden layer) and a `basemaps` list with its switcher. Tiles come from a path that serves none, so nothing is fetched. */
	MapLayers: {
		component: OLMap,
		props: (c) => {
			const local = (b: { id: string; layers: { url: string }[] }) => ({ ...b, layers: b.layers.map((l, i) => ({ ...l, url: `/__no-tiles/${b.id}-${i}/{z}/{x}/{y}.png` })) });
			const pt = (id: string, lon: number, lat: number, properties: Record<string, unknown>) => ({ type: 'Feature', id, properties, geometry: { type: 'Point', coordinates: [lon, lat] } });
			return bind(bind(clean({
				labels: c.labels ? FR.Map : undefined, height: 320, center: [0, 10], zoom: 3, fitOnLoad: false,
				basemaps: [local(esriBasemaps.streets), local(esriBasemaps.hybrid), { id: 'none', none: true }],
				controls: c.switcher ? undefined : { basemap: false },
				layers: c.layers ? [
					{ id: 'pois', label: 'Points of interest', geojson: { type: 'FeatureCollection', features: [pt('p1', -20, 10, { name: 'Depot', 'marker-color': '#c0392b', 'marker-symbol': '1', 'marker-size': 'large' }), pt('p2', 20, 15, { name: 'Gate', 'marker-symbol': 'rail' })] } },
					{ id: 'routes', label: 'Routes', style: { stroke: '#2a78d6', strokeWidth: 3 }, geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', id: 'r1', properties: { name: 'Route', 'stroke-opacity': 0.6 }, geometry: { type: 'LineString', coordinates: [[-30, 0], [30, 20]] } }] } },
					{ id: 'hidden', visible: false, geojson: { type: 'FeatureCollection', features: [] } }
				] : undefined
			}), 'basemapId', c.hybrid ? 'esri-hybrid' : undefined), 'selected', undefined);
		},
		settle: 700
	},
	MapControls: {
		component: MapControlsHarness,
		props: (c) => bind(bind(clean({ labels: c.labels ? { zoom: FR.ZoomControl, compass: FR.Compass, scale: FR.ScaleBar, attribution: FR.Attribution } : undefined, which: c.which, reveal: c.reveal, extra: c.extra, variant: c.segmented ? 'segmented' : undefined, showRatio: c.segmented, onstatus: fn('status') }), 'headingUp', false), 'hide', false),
		settle: 500
	},
	CodeEditor: {
		component: CodeEditor,
		props: (c) => bind(bind(clean({
			labels: c.labels ? FR.CodeEditor : undefined, path: c.files ? 'a.sql' : undefined,
			language: opt(c.language), dialect: opt(c.dialect), schema: c.schema ? jsonSchema : undefined, typescript: c.typescript ? tsSetup : undefined, readonly: c.readonly, minimap: c.minimap, lineNumbers: c.lineNumbers, wordWrap: c.wordWrap, height: 200, autoSurround: opt(c.autoSurround), autoClosingBrackets: opt(c.autoClosingBrackets), autoClosingQuotes: opt(c.autoClosingQuotes), 'data-testid': 'code-editor',
			markers: c.markers ? [{ line: 1, col: 1, severity: 'error', message: 'Bad token' }, { line: 1, col: 8, endCol: 12, severity: 'warning', message: 'Careful' }] : [],
			onsave: c.handlers ? fn('save') : undefined, onrun: c.handlers ? fn('run') : undefined, onchange: fn('change')
		}), 'value', 'select name from users;\n-- a comment\nselect 1;\n'), 'files', c.files ? { 'a.sql': 'select 2;\n' } : undefined),
		settle: 800
	},
	CodeTabs: { component: CodeTabsHarness, props: (c) => clean({ onsave: c.handlers ? fn('save') : undefined, onrun: c.handlers ? fn('run') : undefined }), settle: 800 },
	CodeBlock: {
		component: CodeBlock,
		props: (c) => clean({ labels: c.labels ? FR.CodeBlock : undefined, code: opt(c.language) === 'json' ? '{ "a": [1, 2, true] }' : 'SELECT id, "name" FROM users WHERE id = 42; -- done', language: opt(c.language), dialect: opt(c.dialect), lineNumbers: c.lineNumbers, wrap: c.wrap, maxHeight: c.maxHeight ? 60 : undefined, copy: c.copy || undefined }),
		settle: 500
	}	,
	PatchText: {
		component: PatchText,
		props: (c) => clean({ labels: c.labels ? FR.PatchText : undefined, text: patchLoose, lineNumbers: c.lineNumbers, wrap: c.wrap, maxHeight: c.maxHeight ? 60 : undefined })
	},
	DiffView: {
		component: DiffView,
		props: (c) => bind(bind(clean({
			labels: c.labels ? FR.DiffView : undefined, old: c.source === 'text' ? (c.detectMoves ? codeMoveOld : codeOld) : undefined, new: c.source === 'text' ? (c.detectMoves ? codeMoveNew : codeNew) : undefined, detectMoves: c.detectMoves, virtualize: c.virtualize ? true : undefined, overview: opt(c.overview), onselect: fn('select'), patch: c.source === 'patch' ? codePatch : undefined,
			path: c.language === 'none' ? undefined : 'src/a.ts', layout: undefined, granularity: c.granularity, collapse: c.collapse, toolbar: c.toolbar, highlight: c.language !== 'none',
			annotations: c.annotations ? codeAnnotations : undefined,
			annotation: c.annotations ? rich((a) => `<div data-testid="note">${a.text}</div>`) : undefined,
			lineActions: c.actions ? rich((i) => `<button type="button" data-testid="la" aria-label="Comment on ${i.side} line ${i.number}">+</button>`) : undefined,
			onlayout: fn('layout'), onedge: fn('edge'), wrap: c.wrap === false ? false : undefined, load: c.load ? async () => codeNew : undefined
		}), 'layout', c.layout), 'selection', c.selection ? { side: 'new', start: 5, end: 6 } : null),
		settle: 300
	},
	MergeView: {
		component: MergeViewHarness,
		props: (c) => bind(bind(clean({
			theme: c.theme, narrow: c.narrow, base: c.sample === 'empty' ? '' : mergeBase, ours: mergeSamples[c.sample][0], theirs: mergeSamples[c.sample][1],
			path: c.language === 'none' ? undefined : 'src/greet.ts', onresolve: fn('resolve'), labels: c.labels ? FR.MergeView : undefined
		}), 'result', ''), 'conflicts', 0),
		settle: 300
	},
	DiffFiles: {
		component: DiffFiles,
		props: (c) => bind(bind(bind(bind(clean({
			labels: c.labels ? FR.DiffFiles : undefined, viewLabels: c.labels ? FR.DiffView : undefined, files: c.source === 'files' ? codeFiles : undefined, patch: c.source === 'patch' ? codePatch + ['diff --git a/img.png b/img.png', 'Binary files a/img.png and b/img.png differ', ''].join('\n') : undefined, tree: c.tree, detectMoves: c.detectMoves, virtualize: c.virtualize ? true : undefined, highlight: false, onviewed: fn('viewed'),
			fileExtra: opt(c.extra) ? rich(({ file, index }) => `<div data-testid="extra-${file.path}">Extra ${index}: ${file.status}</div>`) : undefined, fileExtraPosition: opt(c.extra),
			fileAttrs: c.attrs ? (f: { path: string }) => ({ 'data-review': f.path }) : undefined, load: c.load ? async () => codeNew : undefined
		}), 'layout', c.layout), 'viewed', []), 'collapsed', []), 'selected', undefined),
		settle: 300
	},
	PdfViewer: {
		component: PdfViewer,
		props: (c) => bind(bind(bind(clean({
			src: c.doc === 'bad' ? badPdf() : c.doc === 'none' ? undefined : samplePdf(), title: 'sample.pdf', height: 560,
			labels: c.labels ? FR.PdfViewer : undefined, toolbar: c.toolbar === false ? false : undefined, annotations: c.annotations ? pdfAnnotations : undefined,
			onselect: fn('select'), oncreate: c.create ? fn('create') : undefined, ontarget: fn('target'), 'data-testid': 'pdf',
			actions: c.actions ? html('<button type="button" data-testid="pdf-action">Download</button>') : undefined
		}), 'page', 1), 'mode', c.mode ?? 'page'), 'selected', null),
		settle: 800
	},
	PdfDialog: {
		component: PdfDialog,
		props: (c) => bind(bind(clean({ title: 'report \u202Egnp.pdf', src: samplePdf(), labels: c.labels ? FR.PdfViewer : undefined, ontarget: fn('target') }), 'open', true), 'page', 1),
		settle: 800
	},
	// #345 phase 2: the review workflow (PdfReview, or a PdfViewer beside a ReviewPanel), and the panel on its own
	PdfReview: {
		component: PdfReviewHarness,
		props: (c) => bind(bind(bind(bind(bind(bind(clean({ standalone: c.standalone, filters: c.filters, bulk: c.bulk, detail: c.detail, labels: c.labels }), 'items', reviewItems()), 'filter', undefined), 'current', opt(c.current) ?? null), 'checked', []), 'selected', null), 'page', 1),
		settle: 800
	},
	ReviewPanel: {
		component: ReviewPanel as unknown as Component<any>, // its exports (next, previous, handleKey) do not fit the plain Component type
		props: (c) => bind(bind(bind(clean({
			items: c.empty ? [] : reviewItems(), filters: c.filters ? reviewFilters : undefined, actions: reviewActions, statuses: c.statuses ? reviewStatuses : undefined, bulk: c.bulk,
			onaction: fn('action'), onbulkaction: fn('bulkaction'), labels: c.labels ? FR.ReviewPanel : undefined, style: 'height: 480px', 'data-testid': 'panel',
			// a stand-in viewer that records the jumps (and no onnavigate)
			viewer: c.viewer ? { goTo: (t: unknown) => (fn('goTo')(t), Promise.resolve('found')) } : undefined
		}), 'current', opt(c.current) ?? null), 'filter', undefined), 'checked', [])
	},
	DiffEditor: {
		component: DiffEditor,
		props: (c) => bind(clean({ labels: c.labels ? FR.DiffEditor : undefined, original: 'select 1;\nselect 2;\n', sideBySide: c.sideBySide, readonly: c.readonly, language: opt(c.language), height: 200, onchange: fn('change') }), 'modified', 'select 1;\nselect 3;\n'),
		settle: 900
	}

};
