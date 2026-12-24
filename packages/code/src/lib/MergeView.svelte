<script module lang="ts">
	export type MergeViewLabels = {
		/** Name of the base (common ancestor) side: heading, announcements and the `|||||||` conflict marker. */
		base: string;
		/** Name of the "ours" side: heading, announcements and the `<<<<<<<` conflict marker. */
		ours: string;
		/** Name of the "theirs" side: heading, announcements and the `>>>>>>>` conflict marker. */
		theirs: string;
		/** Heading of the merged result, and the name of its tab and region. */
		result: string;
		/** Accessible name of the whole view when no `label` is given. */
		merge: string;
		/** Name of the whole view when it has a file `name`: `label: name`. */
		mergeOf: (label: string, name: string) => string;
		/** Accessible name of the table of the three versions. */
		versions: string;
		/** Same, when the view has a file `name`. */
		versionsOf: (name: string) => string;
		/** Accessible name of the table of the merged result. */
		merged: string;
		/** Same, when the view has a file `name`. */
		mergedOf: (name: string) => string;
		/** Accessible name of the scrolling region of the three versions. */
		versionsRegion: string;
		/** Label of the pane switcher in a narrow view. */
		mergePane: string;
		/** Number of lines: "1 line", "3 lines". */
		lines: (n: number) => string;
		/** Hidden description of the base column. */
		baseDescription: (name: string, lines: string) => string;
		/** Hidden description of the ours / theirs column. */
		sideDescription: (name: string, lines: string) => string;
		/** Button that deletes the file (modify/delete or binary conflicts and the toolbar). */
		deleteFile: string;
		/** Accessible name of the previous-conflict button. */
		previousConflict: string;
		/** Accessible name of the next-conflict button. */
		nextConflict: string;
		/** Message when the files could not be loaded; `error` is the reason. */
		loadFailed: (error: string) => string;
		/** Retry button after a load failure. */
		retry: string;
		/** Hidden keyboard help of the view. */
		help: string;
		/** Name of the group shown for a modify/delete conflict. */
		modifyDelete: string;
		/** Name of the group shown for a binary file. */
		binaryFile: string;
		/** Note of a modify/delete conflict: which side deleted the file and which modified it (side names as given). */
		modifyDeleteNote: (deleted: string, modified: string) => string;
		/** Note of a binary file. */
		binaryNote: string;
		/** Button that keeps the modified file. */
		keepModified: string;
		/** Button that keeps one side of a binary file (the side's name as given). */
		keep: (side: string) => string;
		/** Status line while the files load. */
		loading: string;
		/** Status line: the file will be deleted. */
		willDelete: string;
		/** Status line: a side of a binary file was picked. */
		keeping: (side: string) => string;
		/** Status line: modified on one side, deleted on the other, nothing chosen yet. */
		modifiedAndDeleted: string;
		/** Status line: binary file, nothing chosen yet. */
		binaryChoose: string;
		/** Status line: how many conflicts are resolved. */
		progress: (resolved: number, total: number) => string;
		/** Status line without conflicts. */
		noConflicts: string;
		/** The state line of a conflict, e.g. "Conflict 1 of 3: unresolved". `resolution` is the `resolvedWith` text, absent when unresolved. */
		conflictState: (n: number, total: number, resolution: string | undefined) => string;
		/** "resolved with ours": `choice` is one of the `choice*` texts. */
		resolvedWith: (choice: string) => string;
		/** Announcement when jumping to a conflict: `state` is the `conflictState` text, `ours` and `theirs` the `sideHas` texts. */
		conflictFocus: (state: string, ours: string, theirs: string) => string;
		/** "Ours has 3 lines". */
		sideHas: (side: string, lines: string) => string;
		/** Announcement after resolving a conflict. */
		announceResolved: (n: number, choice: string) => string;
		/** Announcement after resetting a conflict. */
		announceReset: (n: number) => string;
		/** Announcement tail while conflicts remain. */
		announceProgress: (resolved: number, total: number) => string;
		/** Announcement tail when the last conflict is done. */
		announceAllResolved: (total: number) => string;
		/** Name of a conflict's action group. */
		conflictActions: (n: number) => string;
		/** A conflict button's accessible name: the button text plus which conflict. */
		forConflict: (text: string, n: number) => string;
		/** Button: take our side. */
		acceptOurs: string;
		/** Button: take their side. */
		acceptTheirs: string;
		/** Button: both sides, ours first. */
		acceptOursTheirs: string;
		/** Button: both sides, theirs first. */
		acceptTheirsOurs: string;
		/** Button: take the base. */
		acceptBase: string;
		/** Button: edit the resolution. */
		edit: string;
		/** Button: undo the resolution. */
		reset: string;
		/** Button: apply the edit. */
		apply: string;
		/** Button text: cancel the edit. */
		cancel: string;
		/** Accessible name prefix of the cancel-edit button. */
		cancelEdit: string;
		/** Label of the edit text area. */
		customResolution: (n: number) => string;
		/** "resolved with ___": our side. */
		choiceOurs: string;
		/** "resolved with ___": their side. */
		choiceTheirs: string;
		/** "resolved with ___": both, ours first. */
		choiceOursTheirs: string;
		/** "resolved with ___": both, theirs first. */
		choiceTheirsOurs: string;
		/** "resolved with ___": the base. */
		choiceBase: string;
		/** "resolved with ___": a custom edit. */
		choiceCustom: string;
		/** Hidden text beside a marker line of the result. */
		conflictMarker: string;
		/** Hidden text beside a line of the result that is an unresolved conflict. */
		unresolvedConflict: string;
		/** Hidden text beside a line of the result merged from a source (`both sides`, ours or theirs). */
		mergedFrom: (source: string) => string;
		/** "both sides", the source of a line changed on both. */
		bothSides: string;
		/** Hidden text beside a conflicting line of a side. */
		srConflict: string;
		/** Hidden text beside a changed line of a side. */
		srChanged: string;
		/** Row shown when the result is empty. */
		resultEmpty: string;
		/** Note after a last line that has no line ending. */
		noNewline: string;
	};
	const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
	const DEFAULTS: MergeViewLabels = {
		base: 'Base',
		ours: 'Ours',
		theirs: 'Theirs',
		result: 'Result',
		merge: 'Merge',
		mergeOf: (label, name) => `${label}: ${name}`,
		versions: 'Versions',
		versionsOf: (name) => `Versions of ${name}`,
		merged: 'Merged result',
		mergedOf: (name) => `Merged ${name}`,
		versionsRegion: 'Base, ours and theirs',
		mergePane: 'Merge pane',
		lines: (n) => `${n} ${plural(n, 'line', 'lines')}`,
		baseDescription: (name, lines) => `${name}: the common ancestor, ${lines}.`,
		sideDescription: (name, lines) => `${name}: ${lines}. Lines marked changed were changed on this side only and are applied; lines marked conflict were changed on both sides.`,
		deleteFile: 'Delete file',
		previousConflict: 'Previous conflict',
		nextConflict: 'Next conflict',
		loadFailed: (error) => `Could not load the files: ${error}`,
		retry: 'Retry',
		help: 'Three-way merge. Press n or F7 for the next conflict, p or Shift and F7 for the previous one. Each conflict has buttons to accept one side, both sides, the base, or to edit the result.',
		modifyDelete: 'Modify/delete conflict',
		binaryFile: 'Binary file',
		modifyDeleteNote: (deleted, modified) => `${deleted} deleted this file and ${modified.toLowerCase()} modified it. Keep the modified file or delete it.`,
		binaryNote: 'This file cannot be merged as text. Keep one version or delete it.',
		keepModified: 'Keep modified',
		keep: (side) => `Keep ${side.toLowerCase()}`,
		loading: 'Loading...',
		willDelete: 'The file will be deleted',
		keeping: (side) => `Keeping ${side.toLowerCase()}`,
		modifiedAndDeleted: 'Modified and deleted: choose',
		binaryChoose: 'Binary file: choose a version',
		progress: (resolved, total) => `${resolved} of ${total} ${plural(total, 'conflict', 'conflicts')} resolved`,
		noConflicts: 'No conflicts',
		conflictState: (n, total, resolution) => `Conflict ${n} of ${total}: ${resolution ?? 'unresolved'}`,
		resolvedWith: (choice) => `resolved with ${choice}`,
		conflictFocus: (state, ours, theirs) => `${state}. ${ours}, ${theirs}.`,
		sideHas: (side, lines) => `${side} has ${lines}`,
		announceResolved: (n, choice) => `Conflict ${n} resolved with ${choice}.`,
		announceReset: (n) => `Conflict ${n} reset.`,
		announceProgress: (resolved, total) => `${resolved} of ${total} conflicts resolved.`,
		announceAllResolved: (total) => `All ${total === 1 ? '1 conflict' : `${total} conflicts`} resolved.`,
		conflictActions: (n) => `Actions for conflict ${n}`,
		forConflict: (text, n) => `${text} (conflict ${n})`,
		acceptOurs: 'Accept ours',
		acceptTheirs: 'Accept theirs',
		acceptOursTheirs: 'Accept both (ours then theirs)',
		acceptTheirsOurs: 'Accept both (theirs then ours)',
		acceptBase: 'Accept base',
		edit: 'Edit',
		reset: 'Reset',
		apply: 'Apply',
		cancel: 'Cancel',
		cancelEdit: 'Cancel edit',
		customResolution: (n) => `Custom resolution for conflict ${n}`,
		choiceOurs: 'ours',
		choiceTheirs: 'theirs',
		choiceOursTheirs: 'both (ours then theirs)',
		choiceTheirsOurs: 'both (theirs then ours)',
		choiceBase: 'base',
		choiceCustom: 'a custom edit',
		conflictMarker: 'conflict marker',
		unresolvedConflict: 'unresolved conflict',
		mergedFrom: (source) => `merged from ${source}`,
		bothSides: 'both sides',
		srConflict: 'conflict',
		srChanged: 'changed',
		resultEmpty: 'The result is empty.',
		noNewline: 'No newline at end of file'
	};
</script>

<script lang="ts">
	import { useLabels } from './labels.js';
	import { scrollFocus } from './scrollfocus.js';
	import { csstext } from './cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { prepareMonacoCsp } from './monaco-csp.js';
	// with a CSP nonce configured, Monaco's own styles get it too (a no-op without one)
	prepareMonacoCsp();
	import { onMount, tick, untrack } from 'svelte';
	import type { ClassValue } from 'svelte/elements';
	import { Button, SegmentedControl, Textarea } from '@ruckc/truss-ui';
	import { diff3, render, chosenLines, customResolution, linesText, type Choice, type FileResolution, type Merge, type MergeLabels, type Resolution } from './merge.js';
	import { splitDocument, type Line } from './diff.js';
	import { paletteVars, segmentLine, type Seg } from './highlight.js';
	import { highlightText } from './syntax.js';
	import { resolveLanguage } from './lang.js';
	import { readTheme, watchTheme, type Theme } from './theme.js';

	type Col = 'base' | 'ours' | 'theirs';
	type Cell = { n: number; line: Line; sym: '' | '~' | '!' } | null;
	type Entry = { k: 'bar'; c: number } | { k: 'row'; c: number; cells: [Cell, Cell, Cell] };
	type Tab = Col | 'result';

	/** What `onresolve` receives. */
	export interface MergeState {
		/** The merged text; unresolved conflicts are written as `diff3` conflict blocks. */
		result: string;
		/** How many conflicts have a resolution. */
		resolved: number;
		/** How many conflicts there are. */
		conflicts: number;
		/** Whether nothing is left to decide: every conflict has a resolution (or there are none), or the file is to be deleted, or a binary file has a choice. */
		allResolved: boolean;
		/**
		 * What to do with the file: `{ kind: 'text', text }` write `text` (the merged text; it still holds conflict markers while `allResolved` is false),
		 * `{ kind: 'delete' }` remove it, or in `binary` mode `{ kind: 'keep', side }` keep that version. `undefined` while a binary file is undecided.
		 */
		resolution: FileResolution | undefined;
	}

	let {
		base: baseProp,
		ours: oursProp,
		theirs: theirsProp,
		path,
		language,
		result = $bindable(''),
		conflicts = $bindable(0),
		labels,
		highlight: syntax = true,
		label,
		height,
		binary = false,
		deletable,
		deleted: deletedSide,
		load,
		loadAll,
		onresolve,
		class: klass,
		style: userStyle,
		...rest
	}: {
		/** The common ancestor. Omit it (with `load`) to have it fetched; without either it is empty. */
		base?: string;
		/** Our version (the left side of the merge). Omit it (with `load`) to have it fetched. */
		ours?: string;
		/** Their version (the side being merged in). Omit it (with `load`) to have it fetched. */
		theirs?: string;
		/** File name: sets the language for syntax colours and the accessible name. */
		path?: string;
		/** A Monaco language id; defaults to the language of `path`. */
		language?: string;
		/** The merged text (output only). While conflicts remain they are written as `<<<<<<<` / `|||||||` / `=======` / `>>>>>>>` blocks. */
		result?: string;
		/** The number of conflicts between the two sides (output only). */
		conflicts?: number;
		/** Replaces the built-in texts (translation): the names of the three sides (also in the conflict markers), the buttons, the status and the screen-reader announcements. Missing keys keep the defaults. */
		labels?: Partial<MergeViewLabels>;
		/** Colour the code (only when the language is known): with Monaco's tokenizers when a Monaco loader is registered, else with the small built-in highlighter. */
		highlight?: boolean;
		/** Accessible name of the whole view. Wins over `labels.merge`. */
		label?: string;
		/**
		 * How tall the view is. Unset keeps the default: the three panes scroll within 28rem and the result within 20rem.
		 * `'auto'` grows with the content and the page scrolls (it sets `flex-shrink: 0`, so it is not squeezed inside a flex column whose children can shrink; the parent must scroll or grow). `'fill'` takes the height of the parent (which needs one), splitting it between the
		 * panes and the result, each scrolling inside. Any CSS length (`'32rem'`) or number of pixels does the same with a fixed height.
		 */
		height?: 'auto' | 'fill' | (string & {}) | number;
		/**
		 * The file cannot be merged as text (an image, an archive): no diff is drawn. The view is one unresolved conflict with the buttons
		 * Keep ours, Keep theirs and Delete file (`onresolve` reports `resolution` `{ kind: 'keep', side }` or `{ kind: 'delete' }`).
		 * `base`, `ours` and `theirs` are not shown, but a change to them starts the decision afresh; `load` is not called.
		 */
		binary?: boolean;
		/**
		 * A modify/delete conflict: which side deleted the file (`'ours'` or `'theirs'`); the other side modified it. No diff is drawn (a deleted side
		 * would only be an empty column in a diff3 block); the view is one unresolved conflict with the buttons "Keep modified" (`onresolve`
		 * reports `resolution` `{ kind: 'keep', side }` with the modifying side) and "Delete file" (`{ kind: 'delete' }`), as in `binary` mode, which it also
		 * works with. Like `binary`, `base`, `ours` and `theirs` are not shown, `load` is not called, and a change to them starts the decision afresh.
		 * Pass the flag instead of an empty string for the missing side: a deleted file is not an empty file.
		 */
		deleted?: 'ours' | 'theirs';
		/**
		 * Offer "Delete file". Defaults to on in `binary` and `deleted` mode and off for a text merge; for a text merge it is for a modify/delete conflict you
		 * cannot express with `deleted`. While chosen, `onresolve` reports `resolution` `{ kind: 'delete' }` and `allResolved: true`.
		 * `false` hides it in every mode (when the file must be kept).
		 */
		deletable?: boolean;
		/**
		 * Fetches the whole text of a side you did not pass as a prop, e.g. when the app only has conflict regions and assembles
		 * the files on demand (like `DiffFiles`' `load`). All missing sides are fetched together when the view mounts, and again when
		 * `load` or the set of missing sides changes. While they load the view shows "Loading..." and reports no merge;
		 * a rejection shows the error with a Retry button. A side passed as a prop is never fetched.
		 */
		load?: (side: 'base' | 'ours' | 'theirs') => Promise<string>;
		/**
		 * Like `load`, but one request for everything: it is called once (without arguments) and returns all three texts, of which only the
		 * sides you did not pass as props are used. Wins over `load` when both are given.
		 */
		loadAll?: () => Promise<{ base: string; ours: string; theirs: string }>;
		/** Called whenever the merge changes: new inputs, or a conflict resolved, edited or reset. */
		onresolve?: (state: MergeState) => void;
		class?: ClassValue;
		style?: string;
		[attr: string]: unknown;
	} = $props();

	const uid = $props.id();
	const COLS: Col[] = ['base', 'ours', 'theirs'];
	const L = useLabels('MergeView', DEFAULTS, () => labels);
	const names = $derived({ base: L.base, ours: L.ours, theirs: L.theirs });
	const CHOICE = $derived<Record<Choice, string>>({ ours: L.choiceOurs, theirs: L.choiceTheirs, 'ours-theirs': L.choiceOursTheirs, 'theirs-ours': L.choiceTheirsOurs, base: L.choiceBase, custom: L.choiceCustom });
	const stateText = (n: number, res: Resolution | undefined) => L.conflictState(n, total, res ? L.resolvedWith(CHOICE[res.choice]) : undefined);

	let root: HTMLDivElement;
	let theme = $state.raw<Theme>();
	let narrow = $state(false);
	let tab = $state<Tab>('ours');
	let cur = $state(-1);
	let announce = $state('');
	let editing = $state<number | null>(null);
	let draft = $state('');
	let hl = $state.raw<{ lang: string; texts: Record<Col, string>; rows: Record<Col, Seg[][]> }>();
	let hlResult = $state.raw<{ lang: string; text: string; rows: Seg[][] }>();

	// ───── the merge, and what has been decided about its conflicts (kept per merge, so new inputs start afresh)
	let loaded = $state.raw<Partial<Record<Col, string>>>({});
	let loading = $state(false);
	let loadError = $state<string>();
	let attempt = $state(0);
	const base = $derived(baseProp ?? loaded.base ?? '');
	const ours = $derived(oursProp ?? loaded.ours ?? '');
	const theirs = $derived(theirsProp ?? loaded.theirs ?? '');
	$effect(() => {
		const fetch = load, fetchAll = loadAll;
		void attempt;
		const given = { base: baseProp, ours: oursProp, theirs: theirsProp };
		const sides = COLS.filter((c) => given[c] === undefined);
		const fetching = !whole && (!!fetch || !!fetchAll) && sides.length > 0;
		untrack(() => { loading = fetching; loadError = undefined; });
		if (!fetching) return;
		let stale = false;
		const request = fetchAll ? fetchAll().then((all) => sides.map((side) => all[side])) : Promise.all(sides.map(async (side) => fetch!(side)));
		request.then(
			(texts) => {
				if (stale) return;
				loaded = { ...loaded, ...Object.fromEntries(sides.map((side, i) => [side, texts[i]])) };
				loading = false;
			},
			(err) => {
				if (stale) return;
				loadError = err instanceof Error ? err.message : String(err);
				loading = false;
			}
		);
		return () => { stale = true; };
	});
	const merge = $derived(diff3(base, ours, theirs));
	let decided = $state.raw<{ merge: Merge; list: (Resolution | undefined)[] }>();
	const resolutions = $derived(decided?.merge === merge ? decided.list : []);
	const out = $derived(render(merge, resolutions, names));
	const total = $derived(merge.conflicts);
	/** Region index of each conflict, and the conflict number of each region. */
	const confRegion = $derived(merge.regions.flatMap((r, i) => (r.kind === 'conflict' ? [i] : [])));
	const confOf = $derived(new Map(confRegion.map((ri, c) => [ri, c])));
	const lang = $derived(resolveLanguage(language, path));
	const name = $derived(path ?? '');

	// the decision about the file as a whole: delete it (a text merge with `deletable`, or a binary file), or keep one side of a binary file
	let fileChoice = $state.raw<{ merge: Merge; pick: 'ours' | 'theirs' | 'delete' } | undefined>();
	const pick = $derived(fileChoice?.merge === merge ? fileChoice.pick : undefined);
	/** The file is decided as a whole (no diff): a binary file, or a modify/delete conflict. */
	const whole = $derived(binary || !!deletedSide);
	/** The side that modified the file in a modify/delete conflict. */
	const modified = $derived<'ours' | 'theirs' | undefined>(deletedSide === 'ours' ? 'theirs' : deletedSide ? 'ours' : undefined);
	const canDelete = $derived(whole ? deletable !== false : deletable === true);
	const deleted = $derived(pick === 'delete' && canDelete);
	const shown = $derived<MergeState>(
		whole
			? { result: '', resolved: pick ? 1 : 0, conflicts: 1, allResolved: !!pick, resolution: pick === 'delete' ? { kind: 'delete' } : pick ? { kind: 'keep', side: pick } : undefined }
			: { result: out.text, resolved: out.resolved, conflicts: out.conflicts, allResolved: deleted || out.resolved === out.conflicts, resolution: deleted ? { kind: 'delete' } : { kind: 'text', text: out.text } }
	);
	const choose = (p: 'ours' | 'theirs' | 'delete') => (fileChoice = pick === p ? undefined : { merge, pick: p });

	$effect.pre(() => {
		if (loading) return;
		result = shown.result;
		conflicts = shown.conflicts;
	});
	$effect(() => {
		const s = shown;
		if (untrack(() => loading)) return;
		untrack(() => onresolve?.(s));
	});
	$effect.pre(() => {
		merge;
		untrack(() => { cur = -1; editing = null; announce = ''; });
	});

	const status = $derived(loading ? L.loading : whole ? (deleted ? L.willDelete : pick ? L.keeping(names[pick as 'ours' | 'theirs']) : deletedSide ? L.modifiedAndDeleted : L.binaryChoose) : deleted ? L.willDelete : total ? L.progress(out.resolved, total) : L.noConflicts);

	function decide(c: number, res: Resolution | undefined) {
		const list = [...resolutions];
		list[c] = res;
		decided = { merge, list };
		cur = c;
		editing = null;
		const left = total - list.filter(Boolean).length;
		announce = `${res ? L.announceResolved(c + 1, CHOICE[res.choice]) : L.announceReset(c + 1)} ${left ? L.announceProgress(total - left, total) : L.announceAllResolved(total)}`;
	}

	// ───── rows: the three documents side by side, aligned region by region
	const view = $derived.by((): Entry[] => {
		const out: Entry[] = [];
		merge.regions.forEach((r, ri) => {
			const c = confOf.get(ri) ?? -1;
			if (c >= 0) out.push({ k: 'bar', c });
			const rows = Math.max(r.base.length, r.ours.length, r.theirs.length);
			const sym = (col: Col): '' | '~' | '!' => (r.kind === 'conflict' ? '!' : r.kind === 'stable' || col === 'base' || (r.kind === 'ours' && col === 'theirs') || (r.kind === 'theirs' && col === 'ours') ? '' : '~');
			for (let i = 0; i < rows; i++) {
				const cells = COLS.map((col): Cell => {
					const line = r[col][i];
					return line ? { n: r.at[col] + i, line, sym: sym(col) } : null;
				}) as [Cell, Cell, Cell];
				out.push({ k: 'row', c, cells });
			}
		});
		return out;
	});

	const resultRows = $derived.by(() => {
		const rows: { n: number; line: Line; region: number; c: number; sym: string; sr: string; marker: boolean }[] = [];
		let n = 0;
		for (const p of out.parts) {
			const r = merge.regions[p.region];
			const c = confOf.get(p.region) ?? -1;
			const res = c >= 0 ? resolutions[c] : undefined;
			const open = r.kind === 'conflict' && !res;
			const sym = open ? '!' : res ? '✓' : r.kind === 'stable' ? '' : '~';
			const sr = p.marker ? L.conflictMarker : open ? L.unresolvedConflict : res ? L.resolvedWith(CHOICE[res.choice]) : r.kind === 'stable' ? '' : L.mergedFrom(r.kind === 'both' ? L.bothSides : r.kind === 'ours' ? L.choiceOurs : L.choiceTheirs);
			for (const line of splitDocument(p.text)) rows.push({ n: n++, line, region: p.region, c, sym, sr, marker: p.marker });
		}
		// the document ends without a line ending: the last line says so
		if (out.parts.at(-1)?.added) rows[rows.length - 1].line = { ...rows[rows.length - 1].line, noEol: true };
		return rows;
	});

	const count = (ls: Line[]) => L.lines(ls.length);
	const desc = $derived({
		base: L.baseDescription(names.base, count(merge.docs.base)),
		ours: L.sideDescription(names.ours, count(merge.docs.ours)),
		theirs: L.sideDescription(names.theirs, count(merge.docs.theirs))
	});

	// ───── syntax colours: each document is tokenized whole, then lines are looked up by their position
	const texts = $derived({ base, ours, theirs });
	$effect(() => {
		const t = texts, language = lang;
		if (!syntax || language === 'plaintext') return;
		let stale = false;
		Promise.all([highlightText(t.base, language), highlightText(t.ours, language), highlightText(t.theirs, language)]).then(([b, o, th]) => {
			if (!stale) hl = { lang: language, texts: t, rows: { base: b, ours: o, theirs: th } };
		});
		return () => { stale = true; };
	});
	$effect(() => {
		const t = out.text, language = lang;
		if (!syntax || language === 'plaintext') return;
		let stale = false;
		highlightText(t, language).then((rows) => { if (!stale) hlResult = { lang: language, text: t, rows }; });
		return () => { stale = true; };
	});
	const segs = (col: Col, n: number, line: Line): Seg[] => (hl && hl.lang === lang && hl.texts[col] === texts[col] ? hl.rows[col][n] : undefined) ?? segmentLine(line.text, []);
	const segsResult = (n: number, line: Line): Seg[] => (hlResult && hlResult.lang === lang && hlResult.text === out.text ? hlResult.rows[n] : undefined) ?? segmentLine(line.text, []);

	// ───── theme and width
	onMount(() => {
		theme = readTheme(root);
		const stop = watchTheme(root, () => (theme = readTheme(root)));
		const measure = () => (narrow = root.clientWidth < 720);
		measure();
		// switching layout resizes the element again, so the update waits for the next frame (no "loop with undelivered notifications")
		let frame = 0;
		const ro = new ResizeObserver(() => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); });
		ro.observe(root);
		return () => { stop(); ro.disconnect(); cancelAnimationFrame(frame); };
	});
	const style = $derived(
		(theme ? paletteVars(theme.palette) + `;--mv-font:${theme.metrics.fontSize}px` : '') +
		(height != null && height !== 'auto' && height !== 'fill' ? `;height:${typeof height === 'number' ? height + 'px' : height}` : '') +
		(userStyle ? `;${userStyle}` : '')
	);
	const sizing = $derived(height == null ? 'capped' : height === 'auto' || height === 'fill' ? height : 'fixed');

	// ───── navigation
	async function go(c: number) {
		cur = c;
		const r = merge.regions[confRegion[c]];
		const res = resolutions[c];
		announce = L.conflictFocus(stateText(c + 1, res), L.sideHas(names.ours, count(r.ours)), L.sideHas(names.theirs, count(r.theirs)));
		if (narrow && tab === 'result') tab = 'ours';
		await tick();
		root.querySelector('[data-bar][data-active="true"]')?.scrollIntoView({ block: 'nearest' });
	}
	/** Moves to the next conflict, resolved or not; after the last one it starts again at the first. */
	export function next() { if (total) go(cur + 1 < total ? cur + 1 : 0); }
	/** Moves to the previous conflict; before the first one it goes to the last. */
	export function prev() { if (total) go(cur > 0 ? cur - 1 : total - 1); }
	/** Moves to a conflict by number (0-based) or to the `first` or `last` one. Returns whether there was one to move to. */
	export function goto(where: number | 'first' | 'last'): boolean {
		if (!total) return false;
		go(where === 'first' ? 0 : where === 'last' ? total - 1 : Math.max(0, Math.min(total - 1, where)));
		return true;
	}

	function onkey(e: KeyboardEvent) {
		if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
		if (e.key === 'n' || (e.key === 'F7' && !e.shiftKey)) { e.preventDefault(); next(); }
		else if (e.key === 'p' || (e.key === 'F7' && e.shiftKey)) { e.preventDefault(); prev(); }
	}

	// ───── editing one conflict
	async function edit(c: number) {
		const r = merge.regions[confRegion[c]];
		const res = resolutions[c];
		draft = linesText(res ? chosenLines(r, res) : r.ours);
		editing = c;
		cur = c;
		await tick();
		root.querySelector<HTMLTextAreaElement>(`#${CSS.escape(uid)}-edit`)?.focus();
	}
	const apply = (c: number) => decide(c, customResolution(merge.regions[confRegion[c]], draft));
	function editKey(e: KeyboardEvent) {
		if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); const c = editing!; editing = null; tick().then(() => root.querySelector<HTMLElement>(`[data-edit-btn="${c}"]`)?.focus()); }
	}

	const ACTIONS: { choice: Choice; text: string }[] = [
		{ choice: 'ours', text: L.acceptOurs },
		{ choice: 'theirs', text: L.acceptTheirs },
		{ choice: 'ours-theirs', text: L.acceptOursTheirs },
		{ choice: 'theirs-ours', text: L.acceptTheirsOurs },
		{ choice: 'base', text: L.acceptBase }
	];
	const TABS = $derived([{ value: 'base', label: L.base }, { value: 'ours', label: L.ours }, { value: 'theirs', label: L.theirs }, { value: 'result', label: L.result }]);
	const showTable = $derived(!narrow || tab !== 'result');
	const showResult = $derived(!narrow || tab === 'result');
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<SsrStyle {uid} rules={{ '': style }} />
<div {...rest} bind:this={root} data-sv={uid} class={['mv', klass]} {@attach csstext(() => style)} role="group" aria-label={name ? L.mergeOf(label ?? L.merge, name) : (label ?? L.merge)} data-narrow={narrow} data-height={sizing} data-binary={binary || undefined} data-deleted={deletedSide} aria-busy={loading || undefined} onkeydown={onkey} aria-describedby="{uid}-help">
	<div class="bar">
		<span class="sum" role="status" data-testid="status" data-done={whole ? !!pick : deleted || (total > 0 && out.resolved === total)}>{status}</span>
		<span class="grow"></span>
		{#if canDelete && !whole}
			<Button variant="outlined" intent="danger" size="sm" pressed={deleted} data-testid="delete-file" onclick={() => choose('delete')}>{L.deleteFile}</Button>
		{/if}
		<Button variant="minimal" intent="neutral" size="sm" icon="chevron-up" aria-label={L.previousConflict} shortcut="p" disabled={!total || whole} onclick={prev} />
		<Button variant="minimal" intent="neutral" size="sm" icon="chevron-down" aria-label={L.nextConflict} shortcut="n" disabled={!total || whole} onclick={next} />
	</div>
	{#if loadError}
		<div class="load-err" role="alert" data-testid="load-error"><span>{L.loadFailed(loadError)}</span> <Button size="sm" variant="minimal" intent="neutral" data-testid="load-retry" onclick={() => attempt++}>{L.retry}</Button></div>
	{/if}
	<div class="vh" id="{uid}-help">{L.help}</div>
	<div class="vh" role="status" aria-live="polite" data-testid="announce">{announce}</div>
	{#if whole}
		<div class="bin" role="group" aria-label={modified ? L.modifyDelete : L.binaryFile} data-testid={modified ? 'modify-delete' : 'binary'}>
			<p class="bin-note">{#if modified}{L.modifyDeleteNote(names[deletedSide!], names[modified])}{:else}{L.binaryNote}{/if}</p>
			<div class="acts">
				{#if modified}
					<Button size="sm" variant="outlined" intent="neutral" pressed={pick === modified} data-testid="keep-modified" onclick={() => choose(modified)}>{L.keepModified}</Button>
				{:else}
					<Button size="sm" variant="outlined" intent="neutral" pressed={pick === 'ours'} data-testid="keep-ours" onclick={() => choose('ours')}>{L.keep(names.ours)}</Button>
					<Button size="sm" variant="outlined" intent="neutral" pressed={pick === 'theirs'} data-testid="keep-theirs" onclick={() => choose('theirs')}>{L.keep(names.theirs)}</Button>
				{/if}
				{#if canDelete}<Button size="sm" variant="outlined" intent="danger" pressed={pick === 'delete'} data-testid="delete-file" onclick={() => choose('delete')}>{L.deleteFile}</Button>{/if}
			</div>
		</div>
	{:else if narrow}
		<div class="tabs"><SegmentedControl size="sm" label={L.mergePane} value={tab} onchange={(v) => (tab = v as Tab)} options={TABS} /></div>
	{/if}

	{#if showTable && !whole}
		<!-- the keyboard entry point of the merge (n / p / F7 are handled for focus anywhere inside it), so it stays a tab stop even when it does not scroll -->
		<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
		<div class="scroll" role="region" aria-label={L.versionsRegion} tabindex="0">
			<table class="tbl" data-show={narrow ? tab : 'all'} aria-label={name ? L.versionsOf(name) : L.versions}>
				<colgroup>
					{#each COLS as col}<col class="c-no" data-col={col} /><col class="c-sym" data-col={col} /><col class="c-code" data-col={col} />{/each}
				</colgroup>
				<thead>
					<tr>
						{#each COLS as col}
							<th colspan="3" scope="col" data-col={col} aria-describedby="{uid}-d-{col}">{names[col]}<span class="vh" id="{uid}-d-{col}">{desc[col]}</span></th>
						{/each}
					</tr>
				</thead>
				<tbody>
					{#each view as e, n (n)}
						{#if e.k === 'bar'}
							{const res = $derived(resolutions[e.c])}
							<tr class="hunk" data-bar data-conflict={e.c + 1} data-active={cur === e.c} data-resolved={!!res}>
								<td colspan="9">
									<div class="head">
										<span class="tag" data-testid="hunk-state"><span aria-hidden="true">{res ? '✓' : '⚠'}</span> {stateText(e.c + 1, res)}</span>
										<span class="acts" role="group" aria-label={L.conflictActions(e.c + 1)}>
											{#each ACTIONS as a}
												<Button size="sm" variant="outlined" intent="neutral" pressed={res?.choice === a.choice} aria-label={L.forConflict(a.text, e.c + 1)} onclick={() => decide(e.c, { choice: a.choice })}>{a.text}</Button>
											{/each}
											<Button size="sm" variant="outlined" intent="neutral" pressed={res?.choice === 'custom'} aria-label={L.forConflict(L.edit, e.c + 1)} data-edit-btn={e.c} onclick={() => edit(e.c)}>{L.edit}</Button>
											{#if res}<Button size="sm" variant="minimal" intent="neutral" aria-label={L.forConflict(L.reset, e.c + 1)} onclick={() => decide(e.c, undefined)}>{L.reset}</Button>{/if}
										</span>
									</div>
									{#if editing === e.c}
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<div class="editor" onkeydown={editKey}>
											<Textarea id="{uid}-edit" label={L.customResolution(e.c + 1)} bind:value={draft} rows={Math.min(12, Math.max(3, draft.split('\n').length))} spellcheck="false" />
											<div class="acts">
												<Button size="sm" variant="filled" aria-label={L.forConflict(L.apply, e.c + 1)} onclick={() => apply(e.c)}>{L.apply}</Button>
												<Button size="sm" variant="minimal" intent="neutral" aria-label={L.forConflict(L.cancelEdit, e.c + 1)} onclick={() => { editing = null; }}>{L.cancel}</Button>
											</div>
										</div>
									{/if}
								</td>
							</tr>
						{:else}
							<tr class="row" data-conflict={e.c >= 0 ? e.c + 1 : undefined} data-active={e.c >= 0 && cur === e.c}>
								{#each e.cells as cell, ci}
									{@render pane(cell, COLS[ci])}
								{/each}
							</tr>
						{/if}
					{/each}
				</tbody>
			</table>
		</div>
	{/if}

	{#if showResult && !whole}
		<div class="result" {@attach scrollFocus(() => ({ label: L.result }))}>
			<div class="rhead" aria-hidden="true">{L.result}</div>
			<table class="tbl res" aria-label={name ? L.mergedOf(name) : L.merged}>
				<colgroup><col class="c-no" /><col class="c-sym" /><col class="c-code" /></colgroup>
				<tbody>
					{#each resultRows as r (r.n)}
						<tr class="row" data-kind={r.marker ? 'marker' : r.sym === '!' ? 'open' : r.sym === '✓' ? 'done' : r.sym === '~' ? 'auto' : 'plain'} data-active={r.c >= 0 && cur === r.c}>
							<td class="no">{r.n + 1}</td>
							<td class="sym">{#if r.sym}<span aria-hidden="true">{r.sym}</span><span class="vh">{r.sr}: </span>{/if}</td>
							<td class="code">{@render code(segsResult(r.n, r.line), r.line)}</td>
						</tr>
					{:else}
						<tr class="row"><td class="empty" colspan="3">{L.resultEmpty}</td></tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>

{#snippet pane(cell: Cell, col: Col)}
	{#if cell}
		<td class="no" data-col={col} data-s={cell.sym}>{cell.n + 1}</td>
		<td class="sym" data-col={col} data-s={cell.sym}>{#if cell.sym}<span aria-hidden="true">{cell.sym}</span><span class="vh">{cell.sym === '!' ? L.srConflict : L.srChanged}: </span>{/if}</td>
		<td class="code" data-col={col} data-s={cell.sym}>{@render code(segs(col, cell.n, cell.line), cell.line)}</td>
	{:else}
		<td class="no filler" data-col={col}></td><td class="sym filler" data-col={col}></td><td class="code filler" data-col={col}></td>
	{/if}
{/snippet}

{#snippet code(parts: Seg[], line: Line)}
	{#each parts as p}{#if p.role}<span class="s-{p.role}">{p.text}</span>{:else}{p.text}{/if}{/each}{#if line.noEol}<span class="eof">&#8629; {L.noNewline}</span>{/if}
{/snippet}

<style>
	.load-err { padding: 6px 10px; color: var(--tr-danger); font-size: 0.875rem; border-bottom: 1px solid var(--tr-outline-variant); display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
	.mv {
		--m-conflict: color-mix(in srgb, var(--tr-warning) 20%, var(--code-bg, var(--tr-surface)));
		--m-conflict-strong: var(--tr-warning);
		--m-change: color-mix(in srgb, var(--tr-primary) 14%, var(--code-bg, var(--tr-surface)));
		--m-done: color-mix(in srgb, var(--tr-success) 16%, var(--code-bg, var(--tr-surface)));
		border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--code-bg, var(--tr-surface)); color: var(--code-fg, var(--tr-on-surface)); overflow: hidden;
	}
	.bar { display: flex; align-items: center; gap: var(--tr-gap); padding: var(--tr-space-1) var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); background: var(--tr-surface-container-low); font-size: var(--tr-text-sm); }
	.grow { flex: 1; }
	.sum { color: var(--tr-on-surface-variant); font-weight: 600; }
	.sum[data-done='true'] { color: var(--tr-success); }
	.tabs { padding: var(--tr-space-1) var(--tr-space-2); border-bottom: 1px solid var(--tr-outline-variant); }
	.scroll { overflow: auto; max-height: 28rem; }
	.bin { display: grid; gap: var(--tr-space-2); padding: var(--tr-space-3); font-family: var(--tr-font-sans); }
	.bin-note { margin: 0; color: var(--tr-on-surface-variant); }
	/* height: `auto` lets the page scroll; `fill` and a length make the view a column whose panes scroll inside it */
	/* `auto` must not shrink: in a flex column whose children can shrink (a Panel with `overflow: hidden`) the view would be cut off */
	.mv[data-height='auto'] { flex-shrink: 0; }
	.mv[data-height='auto'] .scroll, .mv[data-height='auto'] .result { max-height: none; }
	.mv[data-height='fill'], .mv[data-height='fixed'] { display: flex; flex-direction: column; min-height: 0; }
	.mv[data-height='fill'] { height: 100%; }
	.mv[data-height='fill'] .scroll, .mv[data-height='fixed'] .scroll, .mv[data-height='fill'] .result, .mv[data-height='fixed'] .result { max-height: none; min-height: 0; flex: 1 1 auto; }
	.scroll:focus-visible, .result:focus-visible { outline: none; box-shadow: var(--tr-focus-ring-inset); }
	.tbl { border-collapse: collapse; width: 100%; table-layout: fixed; font-family: var(--tr-font-mono); font-size: var(--mv-font, var(--tr-text-sm)); line-height: 1.5; tab-size: 4; }
	.c-no { width: 5ch; } .c-sym { width: 3ch; }
	th { position: sticky; top: 0; z-index: 1; text-align: left; padding: var(--tr-space-1) var(--tr-space-2); background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); font-family: var(--tr-font-sans); font-size: var(--tr-text-sm); }
	th[data-col='ours'], th[data-col='theirs'], .no[data-col='ours'], .no[data-col='theirs'] { border-left: 1px solid var(--tr-outline-variant); }
	td { padding: 0 var(--tr-space-2); vertical-align: top; }
	.no { text-align: right; white-space: nowrap; color: var(--code-comment, var(--tr-on-surface-variant)); user-select: none; }
	.sym { text-align: center; padding: 0; user-select: none; font-weight: 700; }
	.code { white-space: pre-wrap; overflow-wrap: anywhere; }
	td[data-s='!'] { background: var(--m-conflict); } td[data-s='~'] { background: var(--m-change); }
	td.filler { background: var(--tr-surface-container); }
	tr.row[data-active='true'] td:first-child { box-shadow: inset 3px 0 0 var(--tr-primary); }
	.hunk td { padding: var(--tr-space-2); background: var(--m-conflict); border-block: 2px solid var(--m-conflict-strong); font-family: var(--tr-font-sans); white-space: normal; }
	.hunk[data-resolved='true'] td { background: var(--m-done); border-color: var(--tr-success); }
	.hunk[data-active='true'] td { box-shadow: inset 4px 0 0 var(--tr-primary); }
	.head { display: flex; flex-wrap: wrap; gap: var(--tr-space-2) var(--tr-space-3); align-items: center; }
	.tag { font-weight: 700; font-size: var(--tr-text-md); }
	.acts { display: inline-flex; flex-wrap: wrap; gap: var(--tr-space-1); }
	.editor { display: grid; gap: var(--tr-space-2); margin-top: var(--tr-space-2); max-width: 60ch; }
	.editor :global(textarea) { font-family: var(--tr-font-mono); }
	.result { border-top: 2px solid var(--tr-outline-variant); overflow: auto; max-height: 20rem; }
	.rhead { position: sticky; top: 0; z-index: 1; padding: var(--tr-space-1) var(--tr-space-2); background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); font-family: var(--tr-font-sans); font-size: var(--tr-text-sm); font-weight: 600; }
	.res tr[data-kind='marker'] td, .res tr[data-kind='open'] td { background: var(--m-conflict); } .res tr[data-kind='done'] td { background: var(--m-done); } .res tr[data-kind='auto'] td { background: var(--m-change); }
	.res tr[data-active='true'] td:first-child { box-shadow: inset 3px 0 0 var(--tr-primary); }
	.empty { padding: var(--tr-space-3); font-family: var(--tr-font-sans); color: var(--tr-on-surface-variant); }
	.eof { margin-left: var(--tr-space-3); color: var(--tr-on-surface-variant); font-family: var(--tr-font-sans); font-style: italic; font-size: 0.9em; user-select: none; }
	.vh { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
	/* narrow: one pane at a time, chosen with the tabs */
	.tbl[data-show='base'] [data-col]:not([data-col='base']), .tbl[data-show='ours'] [data-col]:not([data-col='ours']), .tbl[data-show='theirs'] [data-col]:not([data-col='theirs']) { display: none; }
	.s-keyword { color: var(--code-keyword); } .s-string { color: var(--code-string); } .s-number { color: var(--code-number); }
	.s-type { color: var(--code-type); } .s-function { color: var(--code-function); } .s-variable { color: var(--code-variable); }
	.s-constant { color: var(--code-constant); } .s-operator { color: var(--code-operator); } .s-tag { color: var(--code-tag); }
	.s-attribute { color: var(--code-attribute); } .s-regexp { color: var(--code-regexp); } .s-comment { color: var(--code-comment); font-style: italic; }
	.s-invalid { color: var(--code-invalid); } .s-delimiter { color: var(--code-delimiter); } .s-meta { color: var(--code-meta); }
</style>
