<script module lang="ts">
	import { CHANGE_DEFAULTS, type ChangeLabels } from './diff.js';

	export type DiffViewLabels = ChangeLabels & {
		/** Accessible name of the diff when `label` is not set. */
		diff: string;
		/** Accessible name of the diff when it has a file name: the label and the name. */
		named: (label: string, name: string) => string;
		/** Toolbar summary of a binary file. */
		binaryFile: string;
		/** Toolbar summary of a diff too large to draw. */
		largeDiff: string;
		/** Toolbar summary when nothing changed. */
		noChanges: string;
		/** Toolbar summary: the number of changes. */
		changeCount: (n: number) => string;
		/** Toolbar summary: the number of moved blocks. */
		movedCount: (n: number) => string;
		/** Placeholder of the find field. */
		find: string;
		/** Accessible name of the find field. */
		findInDiff: string;
		/** Beside the find field: the number of matches. */
		matchCount: (n: number) => string;
		/** Placeholder and accessible name of the go-to-line field. */
		goToLine: string;
		/** Accessible name of the previous-change button. */
		previousChange: string;
		/** Accessible name of the next-change button. */
		nextChange: string;
		/** Accessible name of the layout switch. */
		layout: string;
		/** Layout option: one column. */
		unified: string;
		/** Layout option: two columns. */
		split: string;
		/** Layout option: one column with the changed words marked in line. */
		inline: string;
		/** Selection bar: how many lines are selected, on which side (`old` or `new`) and which numbers (`3` or `3–5`). */
		selected: (count: number, side: string, range: string) => string;
		/** A number of lines, as said in the copy confirmation. */
		lineCount: (n: number) => string;
		/** Button that copies the selected lines. */
		copyLines: string;
		/** Button that clears the selection. */
		clear: string;
		/** Confirmation after a copy; `what` is `lineCount`, `hunkName` or `hunkText`. */
		copied: (what: string) => string;
		/** Confirmation text when copying failed. */
		copyFailed: string;
		/** What was copied: a whole hunk (from 1). */
		hunkName: (n: number) => string;
		/** What was copied: one side of a hunk (from 1). */
		hunkText: (side: 'new' | 'old', n: number) => string;
		/** Hunk button: copy the hunk as a patch. */
		copyHunk: string;
		/** Accessible name of that button. */
		copyHunkAria: (n: number) => string;
		/** Hunk button: copy the new text. */
		copyNew: string;
		/** Accessible name of that button. */
		copyNewAria: (n: number) => string;
		/** Hunk button: copy the old text. */
		copyOld: string;
		/** Accessible name of that button. */
		copyOldAria: (n: number) => string;
		/** Gap between hunks of a patch whose lines are not available: how many lines it hides. */
		unchangedNotInPatch: (count: number) => string;
		/** The same, when the number of lines is not known. */
		notInPatch: string;
		/** Accessible name of the button that shows more lines above a gap. */
		showAbove: (n: number) => string;
		/** Accessible name of the button that shows more lines below a gap. */
		showBelow: (n: number) => string;
		/** Button that unfolds a gap of `count` lines. */
		expand: (count: number) => string;
		/** Button that tries again after the file could not be loaded. */
		retry: string;
		/** Shown beside it; `message` is the loader's error message. */
		loadFailed: (message: string) => string;
		/** Binary file in place of the diff. */
		binaryNotShown: string;
		/** Large diff in place of the diff: how many lines. */
		largeNote: (lines: number) => string;
		/** Button that draws a large diff. */
		showAnyway: string;
		/** Shown when the two texts are equal. */
		noDifferences: string;
		/** Accessible name of the diff table when it has no file name. */
		changes: string;
		/** Accessible name of the diff table of a named file. */
		changesIn: (name: string) => string;
		/** Accessible name and tooltip of the overview ruler. */
		overview: (changes: number, added: number, removed: number, moved: number, notes: number) => string;
		/** Accessible name of a line number button: the side (`old` or `new`) and the number. */
		selectLine: (side: string, n: number) => string;
		/** Announcement: no such line. */
		noLine: (n: number) => string;
		/** Announcement: moved to this line. */
		line: (n: number) => string;
		/** Announcement: the go-to-line field holds nothing usable. */
		lineHint: string;
		/** Announcement: the find found nothing. */
		noMatches: string;
		/** Announcement: this is match `n` of `total`. */
		matchOf: (n: number, total: number) => string;
		/** Label of the link on a moved block's first line: where it went (line from 1). */
		movedTo: (line: number) => string;
		/** Label of the link on a moved block's first line: where it came from. */
		movedFrom: (line: number) => string;
		/** Screen-reader text before an added line. */
		added: string;
		/** Screen-reader text before a removed line. */
		removed: string;
		/** Screen-reader text before the first line of a moved block that arrived here. */
		movedHere: string;
		/** Screen-reader text before the first line of a moved block that left. */
		movedAway: string;
		/** Screen-reader text before a line whose words changed (inline layout). */
		changed: string;
		/** Wraps one of those words so it reads as a prefix of the line, e.g. `added:`. */
		mark: (what: string) => string;
		/** After a line that has no final newline. */
		noNewline: string;
	};
	const DEFAULTS: DiffViewLabels = {
		...CHANGE_DEFAULTS,
		diff: 'Diff',
		named: (label, name) => `${label}: ${name}`,
		binaryFile: 'Binary file',
		largeDiff: 'Large diff',
		noChanges: 'No changes',
		changeCount: (n) => `${n} ${n === 1 ? 'change' : 'changes'}`,
		movedCount: (n) => `${n} moved`,
		find: 'Find',
		findInDiff: 'Find in diff',
		matchCount: (n) => `${n} ${n === 1 ? 'match' : 'matches'}`,
		goToLine: 'Go to line',
		previousChange: 'Previous change',
		nextChange: 'Next change',
		layout: 'Diff layout',
		unified: 'Unified',
		split: 'Split',
		inline: 'Inline',
		selected: (count, side, range) => `${count} ${count === 1 ? 'line' : 'lines'} selected (${side}, ${range})`,
		lineCount: (n) => `${n} ${n === 1 ? 'line' : 'lines'}`,
		copyLines: 'Copy lines',
		clear: 'Clear',
		copied: (what) => `Copied ${what}`,
		copyFailed: 'Copy failed',
		hunkName: (n) => `hunk ${n}`,
		hunkText: (side, n) => `${side} text of hunk ${n}`,
		copyHunk: 'Copy hunk',
		copyHunkAria: (n) => `Copy hunk ${n} as a patch`,
		copyNew: 'Copy new',
		copyNewAria: (n) => `Copy the new text of hunk ${n}`,
		copyOld: 'Copy old',
		copyOldAria: (n) => `Copy the old text of hunk ${n}`,
		unchangedNotInPatch: (count) => `${count} unchanged ${count === 1 ? 'line' : 'lines'} not in this patch`,
		notInPatch: 'Lines not in this patch',
		showAbove: (n) => `Show ${n} more lines from above`,
		showBelow: (n) => `Show ${n} more lines from below`,
		expand: (count) => `Expand ${count === 1 ? '1 line' : `${count} lines`}`,
		retry: 'Retry',
		loadFailed: (message) => `Could not load the file: ${message}`,
		binaryNotShown: 'Binary file not shown.',
		largeNote: (lines) => `This diff is large (${lines} lines), so it is not drawn until you ask.`,
		showAnyway: 'Show anyway',
		noDifferences: 'No differences.',
		changes: 'Changes',
		changesIn: (name) => `Changes in ${name}`,
		overview: (changes, added, removed, moved, notes) =>
			`Overview of ${changes} ${changes === 1 ? 'change' : 'changes'}: ${added} lines added, ${removed} removed` +
			(moved ? `, ${moved} moved ${moved === 1 ? 'block' : 'blocks'}` : '') + (notes ? `, ${notes} annotations` : '') + '. Click or drag to scroll.',
		selectLine: (side, n) => `Select ${side} line ${n}`,
		noLine: (n) => `No line ${n}`,
		line: (n) => `Line ${n}`,
		lineHint: 'Type a line number, such as 42 or old 42',
		noMatches: 'No matches',
		matchOf: (n, total) => `Match ${n} of ${total}`,
		movedTo: (line) => `Moved to line ${line}`,
		movedFrom: (line) => `Moved from line ${line}`,
		added: 'added',
		removed: 'removed',
		movedHere: 'moved here',
		movedAway: 'moved away',
		changed: 'changed',
		mark: (what) => `${what}:`,
		noNewline: 'No newline at end of file'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { cssvars, csstext } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	const uid = $props.id();
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { Button, SegmentedControl, startDrag } from '@ruckc/truss-ui';
	import {
		diffLines, intraline, foldItems, expandFold, changeStarts, describeChange, diffStats, pairLines, inlineWords, hunkSpans, toHunks, formatHunks, hunkHeader,
		sideIndex, firstAtLeast, lineNo, selectedLines, parseLineRef, locateLine,
		type DiffLine, type Expansion, type Hunk, type IntraSeg, type LineSelection, type Side, type WordPart
	} from './diff.js';
	import { detectMoves as findMoves, type Move } from './moves.js';
	import { buildRows, rowLine, type Fold, type Layout, type Row } from './rows.js';
	import { offsets, rulerRuns, windowOf, type Lane } from './virtual.js';
	import { layoutPatch, parsePatch } from './patch.js';
	import { cachedLoader, type LoadText } from './load.js';
	import { overlay, paletteVars, segmentLine, type Seg } from './highlight.js';
	import { highlightText } from './syntax.js';
	import { resolveLanguage } from './lang.js';
	import { readTheme, watchTheme, type Theme } from './theme.js';
	import type { PatchFile } from './patch.js';
	import type { DiffAnnotation } from './types.js';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		old: oldText = '',
		new: newText = '',
		patch,
		file,
		path,
		language,
		layout = $bindable('unified'),
		persist,
		context = 3,
		collapse = true,
		granularity = 'word',
		ignoreWhitespace = false,
		ignoreCase = false,
		highlight: syntax = true,
		maxLines = 200000,
		virtualize,
		height,
		overview,
		find,
		detectMoves = false,
		moveMinLines = 3,
		hunkActions = true,
		selection = $bindable(null),
		label,
		toolbar = true,
		annotations = [],
		annotation,
		lineActions,
		onlayout,
		onselect,
		onedge,
		wrap = true,
		load,
		class: cls,
		style: userStyle,
		labels,
		...rest
	}: {
		/** The original text. */
		old?: string;
		/** The changed text. */
		new?: string;
		/** A unified patch (the first file of `git diff` output) shown instead of `old`/`new`. Only the lines the patch contains are available, so the gaps between its hunks cannot be expanded unless you give `load`. */
		patch?: string;
		/** An already parsed file, as from `parsePatch`. Wins over `patch`. */
		file?: PatchFile;
		/** File name: sets the language for syntax colours and the accessible name. */
		path?: string;
		/** A Monaco language id; defaults to the language of `path`. */
		language?: string;
		/** `unified` (one column), `split` (old beside new) or `inline-word` (one pane; each changed line once, with removed words struck through and added words marked). */
		layout?: Layout;
		/** localStorage key that remembers the chosen layout across visits. */
		persist?: string;
		/** Unchanged lines kept around each change. */
		context?: number;
		/** Collapse long unchanged regions (with expand buttons). */
		collapse?: boolean;
		/** What is marked inside a changed line: whole words, single characters, or nothing. */
		granularity?: 'line' | 'word' | 'char';
		ignoreWhitespace?: boolean;
		ignoreCase?: boolean;
		/** Colour the code (only when the language is known and the diff is under 20000 lines): with Monaco's tokenizers when a Monaco loader is registered, else with the small built-in highlighter. */
		highlight?: boolean;
		/** Above this many lines in `old` plus `new`, a placeholder with a "Show anyway" button replaces the diff. Rendering is virtual, so the default is high. */
		maxLines?: number;
		/**
		 * Draw only the rows in view (plus a few more), so a diff of any size stays fast. `true` always, `false` never, a number the row count above which
		 * to start; by default above 2000 rows. Virtual rows do not wrap (long lines scroll sideways in the unified layout and are clipped in the split one),
		 * and the browser's find-in-page only searches the rows drawn: use the Find box that appears with virtual rendering.
		 */
		virtualize?: boolean | number;
		/** Height limit of the scrolling area (a number is pixels, or any CSS length). With virtual rows it defaults to 36rem. */
		height?: number | string;
		/** The overview ruler beside the diff. By default shown when the diff is taller than its area. */
		overview?: boolean;
		/** Show the Find box (a search over every line, even those not drawn). By default shown with virtual rendering. */
		find?: boolean;
		/** Mark blocks that were removed in one place and added unchanged in another as moved. */
		detectMoves?: boolean;
		/** Smallest block that counts as moved. */
		moveMinLines?: number;
		/** A header above each hunk with "Copy hunk", "Copy new" and "Copy old". */
		hunkActions?: boolean;
		/** The selected lines: a range of line numbers on the old or the new side. Click a line number, Shift+click to extend; Space and Shift+Up/Down on a focused row. */
		selection?: LineSelection | null;
		/** Accessible name of the diff (default: "Diff"). */
		label?: string;
		/** Show the summary, layout switch and change navigation. */
		toolbar?: boolean;
		/** Inline notes rendered under a line: `{ line, side?: 'old' | 'new' }` plus anything your `annotation` snippet needs. */
		annotations?: DiffAnnotation[];
		annotation?: Snippet<[a: DiffAnnotation]>;
		/** Rendered beside the line numbers of each changed or unchanged line (for example an "add comment" button). */
		lineActions?: Snippet<[info: { line: DiffLine; side: 'old' | 'new'; number: number }]>;
		onlayout?: (layout: Layout) => void;
		/** The selection changed (a click, a key, `goto` with a line); `null` when it was cleared. */
		onselect?: (selection: LineSelection | null) => void;
		/** `n` on the last change or `p` on the first: lets a parent (such as a file list) move on. */
		onedge?: (dir: 'next' | 'prev') => void;
		/** Keep long lines on one line and scroll sideways instead of wrapping them. With `layout="split"` both sides scroll together, so rows stay aligned. */
		wrap?: boolean;
		/**
		 * For a `patch` or `file` without the full text: fetches the whole file (`side` is always `'new'` here) the first time "Expand N lines" is pressed on a gap
		 * between hunks. The unchanged lines are then filled in and the hunks re-folded as for text input. The button shows a loading state, and a rejection shows
		 * the error with a Retry button. Results are cached per path and side. Without `load` those gaps cannot be expanded.
		 */
		load?: LoadText;
		class?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<DiffViewLabels>;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'role' | 'tabindex' | 'onkeydown' | 'onselect'> = $props();

	const L = useLabels('DiffView', DEFAULTS, () => labels);

	const AUTO = 2000; // rows above which virtual rendering starts by itself
	const OVERSCAN = 20;
	const HIGHLIGHT_MAX = 20000;
	const EXPAND = 20;
	const KEY = 'truss-code:diff-layout:';
	const LAYOUTS = ['unified', 'split', 'inline-word'];

	let root: HTMLDivElement;
	let scroller = $state<HTMLDivElement>();
	let ov = $state<HTMLDivElement>();
	let gotoInput = $state<HTMLInputElement>();
	let theme = $state.raw<Theme>();
	let expansion = $state.raw<Expansion>({});
	let cur = $state(-1);
	let announce = $state('');
	let copied = $state('');
	let forced = $state(false);
	let hl = $state.raw<{ lines: DiffLine[]; lang: string; old: Seg[][]; new: Seg[][] }>();
	let top = $state(0);
	let vh = $state(480);
	let measured = $state(0);
	let lineH = $state(20);
	let hv = $state(0);
	let kb = $state(-1);
	let q = $state('');
	let hitCur = $state(-1);
	const heights = new Map<string, number>();
	let anchor: { side: Side; n: number } | null = null;
	let stopOv: (() => void) | undefined; // the running overview drag, abandoned if the view unmounts mid-drag
	$effect(() => () => stopOv?.());
	let raf = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;

	const countLines = (s: string) => (s.match(/\n/g)?.length ?? 0) + (s && !s.endsWith('\n') ? 1 : 0);
	const opts = $derived({ ignoreWhitespace, ignoreCase });

	const parsed = $derived(file ?? (patch !== undefined ? parsePatch(patch)[0] : undefined));
	const fromPatch = $derived(file !== undefined || patch !== undefined);
	const source = $derived.by(() => {
		if (fromPatch) {
			if (!parsed) return { lines: [] as DiffLine[], anchors: [] as number[], binary: false, oversize: false };
			if (parsed.binary) return { lines: [] as DiffLine[], anchors: [] as number[], binary: true, oversize: false };
			return { ...layoutPatch(parsed), binary: false, oversize: false };
		}
		if (!forced && countLines(oldText) + countLines(newText) > maxLines) return { lines: [] as DiffLine[], anchors: [] as number[], binary: false, oversize: true };
		return { lines: diffLines(oldText, newText, opts), anchors: [] as number[], binary: false, oversize: false };
	});
	// the full text of a patched file, once `load` has fetched it: the gaps between hunks are then real lines
	let fetched = $state.raw<{ file: PatchFile; text: string }>();
	let busy = $state(-1); // key of the fold being loaded
	let failed = $state<{ key: number; message: string }>();
	const fetcher = $derived(load && cachedLoader(load));
	const model = $derived(fetched && fetched.file === parsed ? { ...source, ...layoutPatch(fetched.file, fetched.text) } : source);
	const lines = $derived(model.lines);
	const starts = $derived(changeStarts(lines));
	const stats = $derived(diffStats(lines));
	const items = $derived(foldItems(lines, collapse ? context : Infinity, expansion));
	const lang = $derived(resolveLanguage(language, path ?? file?.newPath ?? file?.oldPath));
	const name = $derived(path ?? file?.newPath ?? file?.oldPath ?? '');
	const sidesOld = $derived(sideIndex(lines, 'old'));
	const sidesNew = $derived(sideIndex(lines, 'new'));

	// ───── moved blocks
	const moves = $derived<Move[]>(detectMoves ? findMoves(lines, { minLines: moveMinLines, ignoreWhitespace, ignoreCase }) : []);
	const moveAt = $derived.by(() => {
		const a = new Int32Array(lines.length).fill(-1);
		for (const m of moves) for (const side of [m.from, m.to]) a.fill(m.id, side.start, side.end);
		return a;
	});
	const heads = $derived(new Map<number, { text: string; target: number }>(moves.flatMap((m) => [
		[m.from.start, { text: L.movedTo(m.newNo!), target: m.to.start }] as const,
		[m.to.start, { text: L.movedFrom(m.oldNo!), target: m.from.start }] as const
	])));

	// ───── intra-line and inline-word marks, worked out for a pair of lines the first time a row shows them
	const pairs = $derived(pairLines(lines, moves.length ? (i) => moveAt[i] >= 0 : undefined));
	const segCache = $derived.by(() => { lines; granularity; opts; pairs; return new Map<number, IntraSeg[] | null>(); });
	const wordCache = $derived.by(() => { lines; granularity; opts; pairs; return new Map<number, WordPart[] | null>(); });
	function segsFor(i: number): IntraSeg[] | undefined {
		const p = pairs[i];
		if (granularity === 'line' || p < 0) return undefined;
		if (!segCache.has(i)) {
			const [d, a] = lines[i].type === 'del' ? [i, p] : [p, i];
			const r = intraline(lines[d].text, lines[a].text, granularity, opts);
			segCache.set(d, r?.old ?? null);
			segCache.set(a, r?.new ?? null);
		}
		return segCache.get(i) ?? undefined;
	}
	function wordsFor(d: number): WordPart[] | null {
		if (!wordCache.has(d)) wordCache.set(d, inlineWords(lines[d].text, lines[pairs[d]].text, granularity === 'char' ? 'char' : 'word', opts));
		return wordCache.get(d)!;
	}

	// ───── hunks
	const hunks = $derived<Hunk[]>(fromPatch ? (parsed?.hunks ?? []) : toHunks(lines, context));
	const anchors = $derived(!hunkActions ? [] : fromPatch ? model.anchors : hunkSpans(lines, context).map((s) => s[0]));

	// ───── rows
	const noteMap = $derived.by(() => {
		const m = new Map<string, DiffAnnotation[]>();
		for (const a of annotations) {
			const k = (a.side === 'old' ? 'o' : 'n') + a.line;
			m.set(k, [...(m.get(k) ?? []), a]);
		}
		return m;
	});
	const notes = (...idx: (number | null)[]) => {
		const seen = new Set<number>();
		const out: DiffAnnotation[] = [];
		for (const i of idx) {
			if (i === null || seen.has(i)) continue;
			seen.add(i);
			const l = lines[i];
			if (l.type !== 'add') out.push(...(noteMap.get('o' + l.oldNo) ?? []));
			if (l.type !== 'del') out.push(...(noteMap.get('n' + l.newNo) ?? []));
		}
		return out;
	};
	const built = $derived(buildRows({ lines, items, layout, anchors, pairs, mergeable: (i) => granularity !== 'line' && wordsFor(i) !== null, notes }));
	const rows = $derived(built.rows);

	// ───── virtual window
	const virt = $derived(virtualize === true || (virtualize !== false && rows.length > (typeof virtualize === 'number' ? virtualize : AUTO)));
	const estimate = (r: Row) => (r.k === 'note' ? 44 : r.k === 'fold' || r.k === 'hunk' ? lineH + 8 : lineH);
	const offs = $derived.by(() => { hv; return virt ? offsets(rows.length, (i) => heights.get(rows[i].key) ?? estimate(rows[i])) : new Float64Array(1); });
	const win = $derived<[number, number]>(virt ? windowOf(offs, top, vh, OVERSCAN) : [0, rows.length]);
	const shown = $derived(rows.slice(win[0], win[1]));
	const content = $derived(virt ? offs[rows.length] : measured);
	const maxH = $derived(height === undefined ? (virt ? '36rem' : undefined) : typeof height === 'number' ? `${height}px` : height);

	function measure() {
		if (!scroller) return;
		let changed = false, line = Infinity;
		for (const tr of scroller.querySelectorAll<HTMLElement>('tr[data-vk]')) {
			const h = tr.getBoundingClientRect().height;
			if (tr.dataset.line) line = Math.min(line, h);
			else if (Math.abs((heights.get(tr.dataset.vk!) ?? -1) - h) > 0.5) { heights.set(tr.dataset.vk!, h); changed = true; }
		}
		if (line < Infinity && Math.abs(line - lineH) > 0.5) { lineH = line; changed = true; }
		if (changed) hv++;
	}
	$effect(() => {
		shown;
		if (virt) untrack(measure);
		else measured = scroller?.scrollHeight ?? 0;
	});
	function onscroll() {
		raf ||= requestAnimationFrame(() => { raf = 0; top = scroller!.scrollTop; });
	}

	// a new diff starts with nothing expanded, no current change and the top in view
	$effect.pre(() => {
		source;
		expansion = {};
		busy = -1;
		failed = undefined;
		cur = -1;
		kb = -1;
		hitCur = -1;
		heights.clear();
		untrack(() => { if (scroller) scroller.scrollTop = top = 0; });
	});

	// ───── syntax colours: tokenize the old and the new side as documents, then look lines up by their position in each
	const docs = $derived.by(() => {
		const oldIdx: number[] = [], newIdx: number[] = [], o: string[] = [], n: string[] = [];
		for (const l of lines) {
			oldIdx.push(l.type === 'ctx' || l.type === 'del' ? o.push(l.text) - 1 : -1);
			newIdx.push(l.type === 'ctx' || l.type === 'add' ? n.push(l.text) - 1 : -1);
		}
		return { oldIdx, newIdx, old: o.join('\n'), new: n.join('\n') };
	});

	$effect(() => {
		const d = docs, language = lang, ls = lines;
		if (!syntax || language === 'plaintext' || !ls.length || ls.length > HIGHLIGHT_MAX) return;
		let stale = false;
		Promise.all([highlightText(d.old, language), highlightText(d.new, language)]).then(([o, n]) => {
			if (!stale) hl = { lines: ls, lang: language, old: o, new: n };
		});
		return () => { stale = true; };
	});

	const base = (i: number): Seg[] => {
		const l = lines[i];
		const set = hl && hl.lines === lines && hl.lang === lang ? hl : undefined;
		const row = set ? (l.type === 'del' ? set.old[docs.oldIdx[i]] : set.new[docs.newIdx[i]]) : undefined;
		return row ?? segmentLine(l.text, []);
	};
	const pieces = (i: number) => overlay(base(i), segsFor(i));

	// ───── layout persistence and theme
	onMount(() => {
		if (persist) {
			try {
				const v = localStorage.getItem(KEY + persist);
				if (v && LAYOUTS.includes(v)) layout = v as Layout;
			} catch { /* storage blocked */ }
		}
		theme = readTheme(root);
		const stop = watchTheme(root, () => (theme = readTheme(root)));
		return () => { stop(); clearTimeout(timer); cancelAnimationFrame(raf); };
	});
	function setLayout(v: string) {
		const l = v as Layout;
		layout = l;
		if (persist) {
			try { localStorage.setItem(KEY + persist, l); } catch { /* storage blocked */ }
		}
		onlayout?.(l);
	}

	// ───── scrolling to a row
	async function reveal(p: number, how: 'center' | 'nearest') {
		if (virt) {
			const y0 = offs[p], y1 = offs[p + 1];
			let t = top;
			if (how === 'center') t = y0 - (vh - (y1 - y0)) / 2;
			else if (y0 < top) t = y0;
			else if (y1 > top + vh) t = y1 - vh;
			scroller!.scrollTop = Math.max(0, t);
			top = scroller!.scrollTop;
			await tick();
		} else {
			await tick();
			scroller?.querySelector(`tr[aria-rowindex="${p + 1}"]`)?.scrollIntoView({ block: how });
		}
	}
	/** Scrolls to a line (unfolding the region it is in). */
	async function show(i: number, how: 'center' | 'nearest') {
		if (built.pos[i] < 0) {
			expansion = expandFold(expansion, items.find((it): it is Fold => it.type === 'fold' && it.from <= i && i < it.to)!, 'all');
			await tick();
		}
		await reveal(built.pos[i], how);
	}

	// ───── navigation
	const range = $derived.by((): [number, number] | undefined => {
		if (cur < 0 || cur >= starts.length) return undefined;
		let e = starts[cur];
		while (e < lines.length && (lines[e].type === 'add' || lines[e].type === 'del')) e++;
		return [starts[cur], e];
	});
	const active = (...idx: (number | null)[]) => !!range && idx.some((i) => i !== null && i >= range[0] && i < range[1]);

	async function go(n: number) {
		cur = n;
		announce = describeChange(lines, starts, n, L);
		await show(starts[n], 'nearest');
		// a change that fits the view is shown whole, not just its first row
		if (virt) {
			const last = built.pos[range![1] - 1];
			if (offs[last + 1] - offs[built.pos[starts[n]]] <= vh) await reveal(last, 'nearest');
		}
	}
	/** Moves to the next change; after the last one, `onedge('next')` fires. */
	export function next() { if (cur + 1 < starts.length) go(cur + 1); else onedge?.('next'); }
	/** Moves to the previous change; before the first one, `onedge('prev')` fires. */
	export function prev() { if (cur > 0) go(cur - 1); else onedge?.('prev'); }
	/**
	 * Moves to a change by number, or to the `first` or `last` one. With a `side`, `where` is a line number on that side instead (see `gotoLine`).
	 * Returns whether there was one to move to.
	 */
	export function goto(where: number | 'first' | 'last', side?: Side): boolean {
		if (side) return gotoLine(where as number, side);
		if (!starts.length) return false;
		go(where === 'first' ? 0 : where === 'last' ? starts.length - 1 : Math.max(0, Math.min(starts.length - 1, where)));
		return true;
	}
	/** Scrolls to a line number and selects it, unfolding what hides it. Without a side the new file is tried first, then the old one. Returns whether the line exists. */
	export function gotoLine(line: number, side?: Side): boolean {
		const hit = locateLine(lines, sidesOld, sidesNew, line, side);
		if (!hit) { announce = L.noLine(line); return false; }
		pick(hit.side, line, false);
		announce = L.line(line);
		show(hit.index, 'center');
		return true;
	}
	export const focus = () => root.focus();

	function jump(e: KeyboardEvent) {
		const input = e.currentTarget as HTMLInputElement;
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const ref = parseLineRef(input.value);
		if (ref) gotoLine(ref.line, ref.side); else announce = L.lineHint;
	}

	// ───── find
	const matches = $derived.by(() => {
		const s = q.trim().toLowerCase();
		return s ? lines.flatMap((l, i) => (l.text.toLowerCase().includes(s) ? [i] : [])) : [];
	});
	$effect.pre(() => { matches; hitCur = -1; });
	function findStep(e: KeyboardEvent) {
		if (e.key !== 'Enter') return;
		e.preventDefault();
		const n = matches.length;
		if (!n) { announce = L.noMatches; return; }
		hitCur = hitCur < 0 ? (e.shiftKey ? n - 1 : 0) : (hitCur + (e.shiftKey ? -1 : 1) + n) % n;
		announce = L.matchOf(hitCur + 1, n);
		show(matches[hitCur], 'center');
	}
	const showFind = $derived(find ?? virt);

	// ───── selection
	const inSel = (i: number | null, side: Side) => {
		if (i === null || selection?.side !== side) return false;
		const n = lineNo(lines[i], side);
		return n !== undefined && n >= selection.start && n <= selection.end;
	};
	const rowSel = (e: Row) => (e.k === 'u' ? inSel(e.i, selection?.side ?? 'new') : e.k === 's' ? inSel(e.l, 'old') || inSel(e.r, 'new') : e.k === 'w' ? inSel(selection?.side === 'old' ? e.i : e.j, selection?.side ?? 'new') : false);
	function setSel(s: LineSelection | null) {
		selection = s;
		onselect?.(s);
	}
	function pick(side: Side, n: number, extend: boolean) {
		if (extend && selection?.side === side) {
			const a = anchor && anchor.side === side && anchor.n >= selection.start && anchor.n <= selection.end ? anchor.n : selection.start;
			setSel({ side, start: Math.min(a, n), end: Math.max(a, n) });
		} else {
			anchor = { side, n };
			setSel({ side, start: n, end: n });
		}
	}
	async function focusRow(p: number) {
		kb = p;
		await reveal(p, 'nearest');
		scroller?.querySelector<HTMLElement>(`tr[aria-rowindex="${p + 1}"]`)?.focus({ preventScroll: true });
	}
	const isLine = (r: Row) => r.k === 'u' || r.k === 's' || r.k === 'w';
	function step(p: number, dir: 1 | -1) {
		for (let x = p + dir; x >= 0 && x < rows.length; x += dir) if (isLine(rows[x])) return x;
		return -1;
	}
	function extend(p: number, dir: 1 | -1) {
		if (!selection) {
			const rl = rowLine(rows[p], lines);
			if (!rl) return;
			pick(rl.side, lineNo(lines[rl.i], rl.side)!, false);
		}
		const s = selection!;
		const idx = s.side === 'old' ? sidesOld : sidesNew;
		const a = anchor && anchor.side === s.side && anchor.n >= s.start && anchor.n <= s.end ? anchor.n : s.start;
		const at = firstAtLeast(lines, idx, s.side, a === s.start ? s.end : s.start) + dir;
		if (at < 0 || at >= idx.length) return;
		pick(s.side, lineNo(lines[idx[at]], s.side)!, true);
		focusRow(built.pos[idx[at]]);
	}
	function toggle(p: number) {
		const rl = rowLine(rows[p], lines, selection?.side) ?? rowLine(rows[p], lines);
		if (!rl) return;
		const n = lineNo(lines[rl.i], rl.side)!;
		if (selection?.side === rl.side && selection.start === n && selection.end === n) setSel(null); else pick(rl.side, n, false);
	}
	const selectionText = () => (selection ? selectedLines(lines, selection.side === 'old' ? sidesOld : sidesNew, selection).map((l) => l.text).join('\n') : '');
	const selectionCount = $derived(selection ? selection.end - selection.start + 1 : 0);

	// ───── copy
	async function copy(text: string, what: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = L.copied(what);
		} catch {
			copied = L.copyFailed;
		}
		clearTimeout(timer);
		timer = setTimeout(() => (copied = ''), 2500);
	}
	function copyHunk(n: number, how: 'patch' | 'new' | 'old') {
		const h = hunks[n];
		const body = how === 'patch' ? (name ? `--- a/${name}\n+++ b/${name}\n` : '') + formatHunks([h]) : h.lines.filter((l) => l.type === 'ctx' || l.type === (how === 'new' ? 'add' : 'del')).map((l) => l.text).join('\n');
		return copy(body, how === 'patch' ? L.hunkName(n + 1) : L.hunkText(how, n + 1));
	}

	// ───── keys
	function onkey(e: KeyboardEvent) {
		if (e.defaultPrevented) return;
		if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'g' && gotoInput) { e.preventDefault(); gotoInput.focus(); gotoInput.select(); return; }
		const t = e.target as HTMLElement;
		if (e.ctrlKey || e.metaKey || e.altKey || t.closest('input, textarea, select, [contenteditable]')) return;
		if (e.key === 'n' || (e.key === 'F7' && !e.shiftKey)) { e.preventDefault(); next(); }
		else if (e.key === 'p' || (e.key === 'F7' && e.shiftKey)) { e.preventDefault(); prev(); }
		else if (e.key === 'Escape' && selection) setSel(null);
		else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && (t === root || t.matches('tr.row'))) {
			const dir = e.key === 'ArrowDown' ? 1 : -1;
			e.preventDefault();
			const here = t === root ? -1 : +t.getAttribute('aria-rowindex')! - 1;
			if (here < 0) { const at = kb >= win[0] && kb < win[1] ? kb : win[0]; const first = isLine(rows[at]) ? at : step(at, 1); if (first >= 0) focusRow(first); }
			else if (e.shiftKey) extend(here, dir);
			else { const x = step(here, dir); if (x >= 0) focusRow(x); }
		} else if (e.key === ' ' && t.matches('tr.row')) { e.preventDefault(); toggle(+t.getAttribute('aria-rowindex')! - 1); }
	}

	// ───── overview ruler
	const runs = $derived.by(() => {
		if (!showOv) return [];
		const marks: { at: number; lane: Lane }[] = [];
		const total = virt ? offs[rows.length] : rows.length;
		rows.forEach((r, p) => {
			const at = (virt ? offs[p] : p) / total;
			const lane = (i: number): Lane => (moveAt[i] >= 0 ? 'moved' : lines[i].type === 'del' ? 'del' : 'add');
			if (r.k === 'u') { if (lines[r.i].type !== 'ctx') marks.push({ at, lane: lane(r.i) }); }
			else if (r.k === 's') { for (const i of [r.l, r.r]) if (i !== null && lines[i].type !== 'ctx') marks.push({ at, lane: lane(i) }); }
			else if (r.k === 'w') marks.push({ at, lane: 'del' }, { at, lane: 'add' });
			else if (r.k === 'note') marks.push({ at, lane: 'note' });
		});
		return rulerRuns(marks);
	});
	const noteCount = $derived(rows.filter((r) => r.k === 'note').length);
	const overviewText = $derived(
		L.overview(starts.length, stats.additions, stats.deletions, moves.length, noteCount)
	);
	// where the part in view sits on the ruler, as percentages (all of it before anything is measured)
	const thumb = $derived<[number, number]>(content > 0 ? [(top / content) * 100, Math.min(100, (vh / content) * 100)] : [0, 100]);
	const showOv = $derived(overview ?? content > vh + 1);
	function ovDown(e: PointerEvent) {
		stopOv = startDrag(e, { move: ovScroll, cursor: 'ns-resize', end: () => (stopOv = undefined) });
		if (stopOv) ovScroll(e);
	}
	function ovScroll(e: PointerEvent) {
		const r = ov!.getBoundingClientRect();
		scroller!.scrollTop = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) * content - vh / 2;
		top = scroller!.scrollTop;
	}

	const SYM = { add: '+', del: '−', ctx: '', gap: '' } as const;
	const SR = $derived({ add: L.added, del: L.removed, ctx: '', gap: '' } as const);
	const grow = (f: Fold, how: 'top' | 'bottom' | 'all') => (expansion = expandFold(expansion, f, how, EXPAND));
	/** Fetches the whole file for a gap between hunks, fills the gaps with its lines and opens the region that was asked for. */
	async function fill(f: Fold) {
		const file = parsed!;
		const before = lines[f.from - 1], after = lines[f.to]; // the lines on either side of the gap survive the fill
		busy = f.key;
		failed = undefined;
		try {
			fetched = { file, text: await fetcher!(name, 'new') };
		} catch (e) {
			failed = { key: f.key, message: e instanceof Error ? e.message : String(e) };
			return;
		} finally {
			busy = -1;
		}
		await tick();
		const from = before ? lines.indexOf(before) + 1 : 0, to = lines.indexOf(after);
		for (const it of items) if (it.type === 'fold' && it.from >= from && it.to <= to) expansion = expandFold(expansion, it, 'all');
	}
	const cols = $derived(layout === 'split' ? 6 : 4);
	// the line-number column is sized from the largest number shown: its figures plus one, in ch
	const figures = $derived(String(lines.reduce((m, l) => Math.max(m, l.oldNo ?? 0, l.newNo ?? 0), 1)).length);
	// without wrapping, the code column is as wide as the longest line
	const longest = $derived(wrap ? 0 : lines.reduce((m, l) => Math.max(m, l.text.replace(/\t/g, '    ').length), 0));
	const style = $derived((theme ? paletteVars(theme.palette) + `;--dv-font:${theme.metrics.fontSize}px` : ''));
	const sr = (i: number) => (moveAt[i] >= 0 ? (lines[i].type === 'add' ? L.movedHere : L.movedAway) : SR[lines[i].type]);
</script>

<SsrStyle
	{uid}
	rules={{
		'': [style, userStyle].join(';'),
		' .scroll': maxH ? `max-height:${maxH}` : '',
		' .tbl': `--dv-no:${figures + 1}ch${wrap ? '' : `;--dv-code:calc(${longest + 1}ch + 2 * var(--tr-space-2))`}`,
		...(virt ? { ' tbody > tr.pad:first-child > td': `height:${offs[win[0]]}px`, ' tbody > tr.pad:last-child > td': `height:${offs[rows.length] - offs[win[1]]}px` } : {}),
		...(showOv ? Object.fromEntries([...runs.map((r, k) => [` .ov > .mk:nth-child(${k + 1})`, `top:${r.from}%;height:${r.to - r.from}%`]), [' .ov > .thumb', `top:${thumb[0]}%;height:${thumb[1]}%`]]) : {})
	}}
/>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div bind:this={root} data-sv={uid} class={['dv', cls]} {...rest} {@attach csstext(() => [style, userStyle].join(';'))} role="group" aria-label={name ? L.named(label ?? L.diff, name) : (label ?? L.diff)} tabindex="0" onkeydown={onkey}>
	{#if toolbar}
		<div class="bar">
			<span class="sum" data-testid="summary">
				{#if model.binary}{L.binaryFile}{:else if model.oversize}{L.largeDiff}{:else if !starts.length}{L.noChanges}{:else}{L.changeCount(starts.length)}<span class="plus">+{stats.additions}</span><span class="minus">&minus;{stats.deletions}</span>{#if moves.length}<span class="moved-sum" data-testid="moved-summary">{L.movedCount(moves.length)}</span>{/if}{/if}
			</span>
			<span class="grow"></span>
			{#if showFind}
				<input class="field" type="search" placeholder={L.find} size="10" aria-label={L.findInDiff} bind:value={q} onkeydown={findStep} />
				{#if q.trim()}<span class="cnt" data-testid="find-count">{L.matchCount(matches.length)}</span>{/if}
			{/if}
			{#if !model.binary && !model.oversize && starts.length}
				<input class="field" type="text" inputmode="numeric" placeholder={L.goToLine} size="9" aria-label={L.goToLine} aria-keyshortcuts="Control+G Meta+G" bind:this={gotoInput} onkeydown={jump} />
			{/if}
			<Button variant="minimal" intent="neutral" size="sm" icon="chevron-up" aria-label={L.previousChange} shortcut="p" disabled={!starts.length} onclick={prev} />
			<Button variant="minimal" intent="neutral" size="sm" icon="chevron-down" aria-label={L.nextChange} shortcut="n" disabled={!starts.length} onclick={next} />
			<SegmentedControl size="sm" label={L.layout} value={layout} onchange={setLayout} options={[{ value: 'unified', label: L.unified }, { value: 'split', label: L.split }, { value: 'inline-word', label: L.inline }]} />
		</div>
	{/if}
	{#if selection}
		<div class="selbar" data-testid="selection">
			<span>{L.selected(selectionCount, selection.side, selection.start === selection.end ? String(selection.start) : `${selection.start}–${selection.end}`)}</span>
			<Button size="sm" variant="minimal" intent="neutral" onclick={() => copy(selectionText(), L.lineCount(selectionCount))}>{L.copyLines}</Button>
			<Button size="sm" variant="minimal" intent="neutral" onclick={() => setSel(null)}>{L.clear}</Button>
		</div>
	{/if}
	<div class="vh" role="status" aria-live="polite">{announce}</div>
	<div class={['copied', { on: copied }]} role="status" aria-live="polite" data-testid="copied">{copied}</div>

	{#if model.binary}
		<p class="ph">{L.binaryNotShown}</p>
	{:else if model.oversize}
		<div class="ph">
			<p>{L.largeNote(countLines(oldText) + countLines(newText))}</p>
			<Button size="sm" variant="outlined" intent="neutral" onclick={() => (forced = true)}>{L.showAnyway}</Button>
		</div>
	{:else if !starts.length}
		<p class="ph" role="status">{L.noDifferences}</p>
	{:else}
		<div class="view">
			<div class={['scroll', { virt, nowrap: !wrap }]} bind:this={scroller} bind:clientHeight={vh} {onscroll} {@attach cssvars(() => ({ 'max-height': maxH }))} data-virtual={virt}>
				<table class="tbl" data-layout={layout} {@attach cssvars(() => ({ '--dv-no': `${figures + 1}ch` }))} {@attach cssvars(() => ({ '--dv-code': wrap ? undefined : `calc(${longest + 1}ch + 2 * var(--tr-space-2))` }))} aria-label={name ? L.changesIn(name) : L.changes} aria-rowcount={rows.length}>
					{#if layout === 'split'}
						<colgroup>
							{#each ['old', 'new'] as s (s)}<col class="c-no" /><col class="c-sym" /><col class="c-code" />{/each}
						</colgroup>
					{/if}
					<tbody>
						{#if virt}<tr class="pad" aria-hidden="true"><td colspan={cols} {@attach cssvars(() => ({ 'height': `${offs[win[0]]}px` }))}></td></tr>{/if}
						{#each shown as e, n (e.key)}
							{@render row(e, win[0] + n)}
						{/each}
						{#if virt}<tr class="pad" aria-hidden="true"><td colspan={cols} {@attach cssvars(() => ({ 'height': `${offs[rows.length] - offs[win[1]]}px` }))}></td></tr>{/if}
					</tbody>
				</table>
			</div>
			{#if showOv}
				<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
				<div
					bind:this={ov}
					class="ov"
					role="img"
					aria-label={overviewText}
					title={overviewText}
					data-testid="overview"
					onpointerdown={ovDown}
				>
					{#each runs as r}<span class="mk {r.lane}" {@attach cssvars(() => ({ 'top': `${r.from}%` }))} {@attach cssvars(() => ({ 'height': `${r.to - r.from}%` }))}></span>{/each}
					<span class="thumb" {@attach cssvars(() => ({ 'top': `${thumb[0]}%` }))} {@attach cssvars(() => ({ 'height': `${thumb[1]}%` }))}></span>
				</div>
			{/if}
		</div>
	{/if}
</div>

{#snippet row(e: Row, ri: number)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	{#if e.k === 'hunk'}
		<tr class="hunk" aria-rowindex={ri + 1} data-vk={e.key} data-hunk={e.n}>
			<td colspan={cols}>
				<span class="hh">{hunkHeader(hunks[e.n])}</span>
				<Button size="sm" variant="minimal" intent="neutral" aria-label={L.copyHunkAria(e.n + 1)} onclick={() => copyHunk(e.n, 'patch')}>{L.copyHunk}</Button>
				<Button size="sm" variant="minimal" intent="neutral" aria-label={L.copyNewAria(e.n + 1)} onclick={() => copyHunk(e.n, 'new')}>{L.copyNew}</Button>
				<Button size="sm" variant="minimal" intent="neutral" aria-label={L.copyOldAria(e.n + 1)} onclick={() => copyHunk(e.n, 'old')}>{L.copyOld}</Button>
			</td>
		</tr>
	{:else if e.k === 'fold'}
		<tr class="fold" aria-rowindex={ri + 1} data-vk={e.key}><td colspan={cols}>
			{#if e.f.fixed && !load}
				<span class="note">{e.f.count ? L.unchangedNotInPatch(e.f.count) : L.notInPatch}</span>
			{:else}
				{#if !e.f.fixed && e.f.count > EXPAND}
					<Button size="sm" variant="minimal" intent="neutral" aria-label={L.showAbove(EXPAND)} data-testid="diff-expand-above" data-fold={e.f.key} data-fold-id="diff-expand-above-{e.f.key}" onclick={() => grow(e.f, 'top')}>&darr; {EXPAND}</Button>
					<Button size="sm" variant="minimal" intent="neutral" aria-label={L.showBelow(EXPAND)} data-testid="diff-expand-below" data-fold={e.f.key} data-fold-id="diff-expand-below-{e.f.key}" onclick={() => grow(e.f, 'bottom')}>&uarr; {EXPAND}</Button>
				{/if}
				<Button size="sm" variant="minimal" intent="neutral" data-testid="diff-expand" data-fold={e.f.key} data-fold-id="diff-expand-{e.f.key}" data-lines={e.f.count} loading={busy === e.f.key} onclick={() => (e.f.fixed ? fill(e.f) : grow(e.f, 'all'))}>{failed?.key === e.f.key ? L.retry : L.expand(e.f.count)}</Button>
				{#if failed?.key === e.f.key}<span class="note err" role="alert">{L.loadFailed(failed.message)}</span>{/if}
			{/if}
		</td></tr>
	{:else if e.k === 'note'}
		<tr class="note-row" aria-rowindex={ri + 1} data-vk={e.key}><td colspan={cols}>{#if annotation}{@render annotation(e.a)}{/if}</td></tr>
	{:else if e.k === 'u'}
		{const l = $derived(lines[e.i])}
		<tr class={['row', l.type, { moved: moveAt[e.i] >= 0, hit: hitCur >= 0 && matches[hitCur] === e.i }]} tabindex={kb === ri ? 0 : -1} onfocus={() => (kb = ri)} aria-rowindex={ri + 1} aria-selected={selection ? rowSel(e) : undefined} data-sel={rowSel(e)} data-vk={e.key} data-line="1" data-i={e.i} data-active={active(e.i)}>
			<td class="no">{#if l.type !== 'add'}{@render ln('old', l.oldNo!)}{#if lineActions}<span class="act">{@render lineActions({ line: l, side: 'old', number: l.oldNo! })}</span>{/if}{/if}</td>
			<td class="no">{#if l.type !== 'del'}{@render ln('new', l.newNo!)}{#if lineActions && l.type === 'add'}<span class="act">{@render lineActions({ line: l, side: 'new', number: l.newNo! })}</span>{/if}{/if}</td>
			<td class="sym" aria-hidden={sr(e.i) ? undefined : 'true'}>{#if sr(e.i)}<span aria-hidden="true">{SYM[l.type]}</span><span class="vh">{L.mark(sr(e.i))}</span>{/if}</td>
			<td class="code">{@render code(e.i)}</td>
		</tr>
	{:else if e.k === 'w'}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<tr class={['row word', { hit: hitCur >= 0 && (matches[hitCur] === e.i || matches[hitCur] === e.j) }]} tabindex={kb === ri ? 0 : -1} onfocus={() => (kb = ri)} aria-rowindex={ri + 1} aria-selected={selection ? rowSel(e) : undefined} data-sel={rowSel(e)} data-vk={e.key} data-line="1" data-i={e.i} data-active={active(e.i, e.j)}>
			<td class="no">{@render ln('old', lines[e.i].oldNo!)}</td>
			<td class="no">{@render ln('new', lines[e.j].newNo!)}</td>
			<td class="sym"><span aria-hidden="true">±</span><span class="vh">{L.mark(L.changed)}</span></td>
			<td class="code">{#each wordsFor(e.i)! as p}{#if p.kind === 'eq'}{p.text}{:else if p.kind === 'del'}<del class="wd">{p.text}</del>{:else}<ins class="wi">{p.text}</ins>{/if}{/each}{#if lines[e.j].noEol}<span class="eof">&#8629; {L.noNewline}</span>{/if}</td>
		</tr>
	{:else}
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<tr class={['row split', { hit: hitCur >= 0 && (matches[hitCur] === e.l || matches[hitCur] === e.r) }]} tabindex={kb === ri ? 0 : -1} onfocus={() => (kb = ri)} aria-rowindex={ri + 1} aria-selected={selection ? rowSel(e) : undefined} data-sel={rowSel(e)} data-vk={e.key} data-line="1" data-active={active(e.l, e.r)} data-i={e.l ?? e.r}>
			{@render side(e.l, 'old', e.l !== null && lines[e.l].type === 'del' ? 'del' : 'ctx')}
			{@render side(e.r, 'new', e.r !== null && lines[e.r].type === 'add' ? 'add' : 'ctx')}
		</tr>
	{/if}
{/snippet}

{#snippet ln(side: Side, n: number)}
	<button type="button" class="ln" tabindex="-1" aria-label={L.selectLine(side, n)} onclick={(e) => pick(side, n, e.shiftKey)}>{n}</button>
{/snippet}

{#snippet code(i: number)}
	{#if heads.has(i)}{const h = $derived(heads.get(i)!)}<button type="button" class="mv" onclick={() => show(h.target, 'center')}><span aria-hidden="true">↪</span> {h.text}</button>{/if}{#each pieces(i) as p}{#if p.role || p.changed}<span class={[p.role ? `s-${p.role}` : undefined, { chg: p.changed }]}>{p.text}</span>{:else}{p.text}{/if}{/each}{#if lines[i].noEol}<span class="eof">&#8629; {L.noNewline}</span>{/if}
{/snippet}

{#snippet side(i: number | null, which: Side, kind: 'del' | 'add' | 'ctx')}
	{#if i === null}
		<td class="no filler"></td><td class="sym filler" aria-hidden="true"></td><td class="code filler" data-side={which}></td>
	{:else}
		{const l = $derived(lines[i])}
		{const num = $derived(which === 'old' ? l.oldNo : l.newNo)}
		<td class={['no', kind, { sel: inSel(i, which), moved: moveAt[i] >= 0 }]} data-side={which}>{@render ln(which, num!)}{#if lineActions}<span class="act">{@render lineActions({ line: l, side: which, number: num! })}</span>{/if}</td>
		<td class={['sym', kind, { sel: inSel(i, which), moved: moveAt[i] >= 0 }]}>{#if sr(i)}<span aria-hidden="true">{SYM[kind]}</span><span class="vh">{L.mark(sr(i))}</span>{/if}</td>
		<td class={['code', kind, { sel: inSel(i, which), moved: moveAt[i] >= 0 }]} data-side={which}>{@render code(i)}</td>
	{/if}
{/snippet}

<style>
	.dv {
		--add: var(--code-added, color-mix(in srgb, var(--tr-success) 15%, var(--tr-surface))); --add-strong: var(--code-added-strong, color-mix(in srgb, var(--tr-success) 36%, var(--tr-surface)));
		--del: var(--code-removed, color-mix(in srgb, var(--tr-danger) 14%, var(--tr-surface))); --del-strong: var(--code-removed-strong, color-mix(in srgb, var(--tr-danger) 34%, var(--tr-surface)));
		--mv: var(--code-moved, color-mix(in srgb, var(--tr-primary) 14%, var(--tr-surface)));
		--sel: color-mix(in srgb, var(--tr-primary) 22%, transparent);
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--code-bg, var(--tr-surface)); color: var(--code-fg, var(--tr-on-surface)); overflow: hidden; flex-shrink: 0; /* never squeezed (and so clipped) inside a scrolling flex column */
	}
	.dv:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	.bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--tr-gap); padding: var(--tr-space-1) var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); background: var(--tr-surface-container-low); font-size: var(--tr-text-sm); }
	.selbar { display: flex; align-items: center; gap: var(--tr-gap); padding: var(--tr-space-1) var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); background: color-mix(in srgb, var(--tr-primary) 10%, var(--tr-surface)); font-size: var(--tr-text-sm); }
	.copied { display: none; padding: var(--tr-space-1) var(--tr-space-2); font-size: var(--tr-text-sm); color: var(--tr-success); border-bottom: 1px solid var(--tr-outline-variant); }
	.copied.on { display: block; }
	.field { font: inherit; font-size: var(--tr-text-sm); width: 9rem; padding: 2px var(--tr-space-2); border: 1px solid var(--tr-outline); border-radius: var(--tr-radius-sm); background: var(--tr-surface); color: inherit; }
	.field:focus-visible { outline: none; border-color: var(--tr-primary); box-shadow: var(--tr-focus-ring); }
	.cnt { color: var(--tr-on-surface-variant); }
	.grow { flex: 1; }
	.sum { display: inline-flex; gap: var(--tr-space-2); align-items: baseline; color: var(--tr-on-surface-variant); }
	.plus { color: var(--tr-success); font-weight: 600; } .minus { color: var(--tr-danger); font-weight: 600; } .moved-sum { color: var(--tr-primary); font-weight: 600; }
	.ph { margin: 0; padding: var(--tr-space-5); text-align: center; color: var(--tr-on-surface-variant); font-size: var(--tr-text-md); display: grid; gap: var(--tr-space-3); justify-items: center; }
	.ph p { margin: 0; }
	.view { display: flex; align-items: stretch; }
	.scroll { overflow: auto; flex: 1; min-width: 0; }
	.tbl { border-collapse: collapse; width: 100%; font-family: var(--tr-font-mono); font-size: var(--dv-font, var(--tr-text-sm)); line-height: 1.5; tab-size: 4; }
	.tbl[data-layout='split'] { table-layout: fixed; }
	.c-no { width: var(--dv-no); } .c-sym { width: 2ch; } .c-code { width: var(--dv-code, auto); }
	td { padding: 0 var(--tr-space-2); vertical-align: top; }
	.pad td { padding: 0; border: 0; }
	.no { box-sizing: border-box; width: var(--dv-no); min-width: var(--dv-no); padding: 0 0.5ch; text-align: right; white-space: nowrap; color: var(--code-comment, var(--tr-on-surface-variant)); user-select: none; position: relative; }
	.ln { all: unset; cursor: pointer; font: inherit; color: inherit; }
	.ln:hover { text-decoration: underline; }
	.ln:focus-visible { outline: 2px solid var(--tr-primary); }
	.sym { width: 2ch; min-width: 2ch; text-align: center; user-select: none; font-weight: 700; padding: 0; }
	.code { white-space: pre-wrap; overflow-wrap: anywhere; width: 100%; }
	tr.add, td.add { background: var(--add); } tr.del, td.del { background: var(--del); }
	tr.moved, td.moved { background: var(--mv); background-image: repeating-linear-gradient(135deg, transparent 0 5px, color-mix(in srgb, var(--tr-primary) 22%, transparent) 5px 7px); }
	.add .sym, .add.sym { color: var(--tr-success); } .del .sym, .del.sym { color: var(--tr-danger); } .moved .sym, .moved.sym { color: var(--tr-primary); }
	td.filler { background: var(--tr-surface-container); }
	tr.row[data-active='true'] td { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, var(--tr-primary) 10%, transparent); }
	tr.row[data-active='true'] td.no:first-child { box-shadow: inset 3px 0 0 var(--tr-primary), inset 0 0 0 100vmax color-mix(in srgb, var(--tr-primary) 10%, transparent); }
	tr.row[data-sel='true']:not(.split) td { box-shadow: inset 0 0 0 100vmax var(--sel); }
	tr.row[data-sel='true']:not(.split) .ln { font-weight: 700; text-decoration: underline; }
	td.sel { box-shadow: inset 0 0 0 100vmax var(--sel); } td.sel .ln { font-weight: 700; text-decoration: underline; }
	tr.row:focus-visible { outline: 2px solid var(--tr-primary); outline-offset: -2px; }
	tr.row.hit td.code { box-shadow: inset 0 0 0 100vmax color-mix(in srgb, var(--tr-warning) 28%, transparent); }
	.add .chg { background: var(--add-strong); border-radius: 2px; } .del .chg { background: var(--del-strong); border-radius: 2px; }
	.wd { background: var(--del-strong); text-decoration: line-through; border-radius: 2px; }
	.wi { background: var(--add-strong); text-decoration: underline; text-decoration-style: dotted; border-radius: 2px; }
	tr.word .sym { color: var(--tr-primary); }
	.mv { all: unset; cursor: pointer; margin-right: var(--tr-space-2); padding: 0 var(--tr-space-2); font-family: var(--tr-font-sans); font-size: 0.85em; color: var(--tr-primary); border: 1px solid currentColor; border-radius: 999px; user-select: none; }
	.mv:hover { background: color-mix(in srgb, var(--tr-primary) 12%, transparent); } .mv:focus-visible { outline: 2px solid var(--tr-primary); }
	.split + .split td.code { border-left: 0; }
	td.code[data-side='new'], td.no[data-side='new'] { border-left: 1px solid var(--tr-outline-variant); }
	.eof { margin-left: var(--tr-space-3); color: var(--tr-on-surface-variant); font-family: var(--tr-font-sans); font-style: italic; font-size: 0.9em; line-height: 1; user-select: none; }
	.fold td, .hunk td { background: var(--tr-surface-container-low); padding: 2px var(--tr-space-2); border-block: 1px solid var(--tr-outline-variant); font-family: var(--tr-font-sans); }
	.hunk td { font-size: var(--tr-text-sm); }
	.hh { margin-right: var(--tr-space-3); color: var(--tr-on-surface-variant); font-family: var(--tr-font-mono); }
	.note { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); } .note.err { color: var(--tr-danger); margin-left: var(--tr-space-2); }
	.note-row td { padding: var(--tr-space-2); font-family: var(--tr-font-sans); background: var(--tr-surface-container-low); }
	.act { position: absolute; left: 0; top: 0; opacity: 0; } tr:hover .act, .act:focus-within { opacity: 1; }
	.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

	/* virtual rows are one line tall (no wrapping), with the line numbers pinned while the code scrolls sideways */
	.virt .tbl { width: max-content; min-width: 100%; }
	.virt .tbl[data-layout='split'] { width: 100%; }
	.virt .code { white-space: pre; overflow-wrap: normal; width: auto; }
	.virt .tbl[data-layout='split'] .code { overflow: hidden; text-overflow: ellipsis; }
	.virt .fold td, .virt .hunk td, .virt .note-row td { position: sticky; left: 0; }
	.virt td.no { position: sticky; left: 0; z-index: 1; background-color: var(--code-bg, var(--tr-surface)); }
	.virt .tbl:not([data-layout='split']) td.no:nth-child(2) { left: var(--dv-no); }
	.virt .tbl[data-layout='split'] td.no[data-side='new'] { position: relative; }
	.virt tr.add td.no, .virt td.no.add, .nowrap tr.add td.no, .nowrap td.no.add { background-image: linear-gradient(var(--add), var(--add)); }
	.virt tr.del td.no, .virt td.no.del, .nowrap tr.del td.no, .nowrap td.no.del { background-image: linear-gradient(var(--del), var(--del)); }
	.virt tr.moved td.no, .virt td.no.moved, .nowrap tr.moved td.no, .nowrap td.no.moved { background-image: linear-gradient(var(--mv), var(--mv)); }

	/* wrap={false}: lines keep to one line and the whole diff scrolls sideways, so the rows of the two sides stay aligned */
	.nowrap .tbl { width: max-content; min-width: 100%; }
	.nowrap .tbl[data-layout='split'] { width: max(100%, calc(2 * (var(--dv-no) + 2ch + var(--dv-code)))); }
	.nowrap .code { white-space: pre; overflow-wrap: normal; width: auto; overflow: hidden; }
	.nowrap td.no { position: sticky; left: 0; z-index: 1; background-color: var(--code-bg, var(--tr-surface)); }
	.nowrap .tbl[data-layout='split'] td.no[data-side='new'] { position: relative; }
	.nowrap .tbl:not([data-layout='split']) td.no:nth-child(2) { left: var(--dv-no); }

	.ov { position: relative; flex: 0 0 14px; border-left: 1px solid var(--tr-outline-variant); background: var(--tr-surface-container-low); cursor: pointer; touch-action: none; min-height: 3rem; }
	.mk { position: absolute; min-height: 2px; width: 25%; }
	.mk.del { left: 0; background: var(--tr-danger); } .mk.add { left: 25%; background: var(--tr-success); }
	.mk.moved { left: 50%; background: var(--tr-primary); } .mk.note { left: 75%; background: var(--tr-warning); border-radius: 50%; }
	.thumb { position: absolute; left: 0; right: 0; min-height: 6px; background: color-mix(in srgb, var(--tr-on-surface) 18%, transparent); border: 1px solid var(--tr-outline); box-sizing: border-box; pointer-events: none; }

	.s-keyword { color: var(--code-keyword); } .s-string { color: var(--code-string); } .s-number { color: var(--code-number); }
	.s-type { color: var(--code-type); } .s-function { color: var(--code-function); } .s-variable { color: var(--code-variable); }
	.s-constant { color: var(--code-constant); } .s-operator { color: var(--code-operator); } .s-tag { color: var(--code-tag); }
	.s-attribute { color: var(--code-attribute); } .s-regexp { color: var(--code-regexp); } .s-comment { color: var(--code-comment); font-style: italic; }
	.s-invalid { color: var(--code-invalid); } .s-delimiter { color: var(--code-delimiter); } .s-meta { color: var(--code-meta); }
</style>
