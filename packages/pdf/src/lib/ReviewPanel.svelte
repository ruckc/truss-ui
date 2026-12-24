<!--
	@component
	A review list for a document: items grouped by page (and a "Document" group for the rest), filter segments with counts, previous / next
	with an "n of m" indicator and the `j`/`k` and `[`/`]` keys, host-defined actions with an optional confirmation and note, auto-advance when
	an action takes the item out of the filter, a detail snippet for the selected item and optional bulk selection. It drives a `PdfViewer`
	through `viewer` (its `goTo`) and `bind:selected` (the annotation shown as selected); `PdfReview` lays the two out side by side.
-->
<script module lang="ts">
	export type ReviewPanelLabels = {
		/** Accessible name of the panel. */
		panel: string;
		/** Accessible name of the filter segments. */
		filters: string;
		/** The default filter, when the host defines none. */
		all: string;
		/** A filter segment: its label and the number of items it matches. */
		filterOption: (label: string, count: number) => string;
		/** Accessible name of the item list. */
		list: string;
		/** Heading of the items without a page. */
		document: string;
		/** Heading of a page's items. */
		page: (page: number) => string;
		/** Accessible name of the previous / next group. */
		navigation: string;
		previous: string;
		next: string;
		/** The indicator while an item is selected. */
		position: (n: number, total: number) => string;
		/** The indicator while none is. */
		count: (total: number) => string;
		/** Announced when an item is selected; `title` is bidi-isolated. */
		announce: (n: number, total: number, title: string) => string;
		/** Accessible name of the selected item's actions. */
		actions: string;
		/** Announced when an action has run (a sentence: the next item may follow it); `target` is the item's title or the bulk count. */
		done: (action: string, target: string) => string;
		/** The toast (and announcement) when an action fails. */
		failed: (action: string, error: string) => string;
		/** Announced when the last item of the view has gone. */
		cleared: string;
		/** Shown without any items. */
		empty: string;
		/** Shown when the filter matches no item. */
		emptyFilter: string;
		/** The dialog's dismissing button. */
		cancel: string;
		/** The note field of a confirmation. */
		note: string;
		/** Accessible name of an item's bulk checkbox; `title` is bidi-isolated. */
		check: (title: string) => string;
		/** Accessible name of the check-all box. */
		checkAll: string;
		/** The bulk bar's count. */
		checked: (n: number) => string;
		/** Accessible name of the bulk bar. */
		bulk: string;
		/** Clears the bulk selection. */
		uncheck: string;
	};
	const DEFAULTS: ReviewPanelLabels = {
		panel: 'Review',
		filters: 'Filter',
		all: 'All',
		filterOption: (label, count) => `${label} (${count})`,
		list: 'Items',
		document: 'Document',
		page: (page) => `Page ${page}`,
		navigation: 'Review navigation',
		previous: 'Previous item',
		next: 'Next item',
		position: (n, total) => `${n} of ${total}`,
		count: (total) => `${total} ${total === 1 ? 'item' : 'items'}`,
		announce: (n, total, title) => `${n} of ${total}: ${title}`,
		actions: 'Actions',
		done: (action, target) => `${action}: ${target}.`,
		failed: (action, error) => `${action} failed: ${error}`,
		cleared: 'No items left in this view',
		empty: 'Nothing to review',
		emptyFilter: 'No items match this filter',
		cancel: 'Cancel',
		note: 'Note (optional)',
		check: (title) => `Select ${title}`,
		checkAll: 'Select all',
		checked: (n) => `${n} selected`,
		bulk: 'Bulk actions',
		uncheck: 'Clear selection'
	};
</script>

<script lang="ts" generics="T extends ReviewItem">
	import { onDestroy, tick, untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Checkbox, Dialog, EmptyState, Kbd, SegmentedControl, Tag, Textarea, toasts, matches, ariaKeyShortcuts } from '@ruckc/truss-ui';
	import { useLabels } from './labels.js';
	import { isolate } from './bidi.js';
	import type { PdfGoToResult, PdfTarget, ReviewAction, ReviewActionDetail, ReviewConfirm, ReviewFilter, ReviewItem, ReviewStatuses, ReviewViewer } from './types.js';

	let {
		items,
		filters,
		filter = $bindable(),
		current = $bindable(null),
		selected = $bindable(null),
		viewer,
		actions = [],
		onaction,
		onbulkaction,
		onnavigate,
		statuses = {},
		bulk = false,
		checked = $bindable([]),
		detail,
		keys = true,
		labels,
		class: klass,
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** What to review. Update the array (e.g. a new status after an action): the selection follows the ids. */
		items: T[];
		/** The filter segments, each with its count. Default: one "All" segment. */
		filters?: ReviewFilter<T>[];
		/** The id of the active filter. Bindable. Default: the first. */
		filter?: string;
		/** The id of the selected item. Bindable: setting it moves the viewer there. */
		current?: string | null;
		/** The id of the annotation shown as selected. Bindable: bind it to the viewer's `selected` too, so a click on an annotation selects its item. */
		selected?: string | null;
		/** The viewer to move (`PdfViewer`, `PdfDialog`, or anything with its `goTo`). */
		viewer?: ReviewViewer;
		/** The actions offered on the selected item. */
		actions?: ReviewAction<T>[];
		/** Runs an action. May return a promise: the panel is busy until it settles, and a rejection shows a toast. Then update `items`. */
		onaction?: (action: string, item: T, detail: ReviewActionDetail) => unknown;
		/** Runs a bulk action on the checked items it applies to (with `bulk`). */
		onbulkaction?: (action: string, items: T[], detail: ReviewActionDetail) => unknown;
		/** Called after each move with the item and the outcome of the viewer's `goTo`. */
		onnavigate?: (item: T, result: PdfGoToResult) => void;
		/** Label and tone of each status. */
		statuses?: ReviewStatuses;
		/** Checkboxes on the items and a bulk bar for the actions marked `bulk`. */
		bulk?: boolean;
		/** The ids of the checked items. Bindable. */
		checked?: string[];
		/** Host content for the selected item (an excerpt, notes, an analysis). */
		detail?: Snippet<[T]>;
		/** Handle the keys pressed inside the panel. `PdfReview` turns it off and passes the keys of the whole review (`handleKey`). */
		keys?: boolean;
		labels?: Partial<ReviewPanelLabels>;
		class?: string;
	} = $props();

	const L = useLabels('ReviewPanel', DEFAULTS, () => labels);
	const uid = $props.id();

	// ───── filters and the list (its order is the navigation order: the Document group, then the pages)
	const fs = $derived<ReviewFilter<T>[]>(filters?.length ? filters : [{ id: 'all', label: L.all, match: () => true }]);
	const active = $derived(fs.find((f) => f.id === filter) ?? fs[0]);
	const counts = $derived(fs.map((f) => items.filter(f.match).length));
	const pageOf = (it: ReviewItem) => (Number.isInteger(it.page) && it.page! > 0 ? it.page! : 0);
	const groups = $derived.by(() => {
		const by = new Map<number, T[]>();
		for (const it of items) if (active.match(it)) by.set(pageOf(it), [...(by.get(pageOf(it)) ?? []), it]);
		return [...by].sort((a, b) => a[0] - b[0]).map(([page, list]) => ({ page, list }));
	});
	const order = $derived(groups.flatMap((g) => g.list));
	const index = $derived(order.findIndex((it) => it.id === current));
	const item = $derived(order[index]);
	const offered = $derived(item ? actions.filter((a) => !a.applies || a.applies(item)) : []);

	let root = $state<HTMLDivElement>();
	let listEl = $state<HTMLDivElement>();
	let live = $state('');
	/** Where the selected item was in the list, so an item that leaves it is replaced by the one that takes its place. */
	let pos = 0;

	function moveTo(it: T | undefined) {
		if (!it) {
			current = null;
			selected = null;
			live = L.cleared;
			return;
		}
		pos = order.indexOf(it);
		current = it.id;
	}
	const step = (d: number) => moveTo(order[Math.min(Math.max(index + d, 0), order.length - 1)]);
	/** Selects the next item in the list. */
	export const next = () => step(1);
	/** Selects the previous item in the list. */
	export const previous = () => step(-1);

	function pickFilter(id: string) {
		filter = id;
		if (index < 0) moveTo(order[0]);
	}

	// auto-advance: when the selected item leaves the view (an action changed its status), the next one takes its place, else the previous
	$effect(() => {
		const list = order;
		const id = untrack(() => current);
		if (id === null) return;
		const i = list.findIndex((it) => it.id === id);
		if (i >= 0) return void (pos = i);
		untrack(() => moveTo(list[Math.min(pos, list.length - 1)]));
	});

	// a new selection (from the list, the keys, auto-advance or the host) moves the viewer there and is announced
	let shown: string | null = null;
	let shownOn: ReviewViewer | undefined;
	let fromViewer = false;
	// Only the latest goTo reports through onnavigate: the viewer resolves a superseded goTo too, so each move, a selection that
	// came from the viewer and the panel's destruction bump navSeq, and a goTo that settles after that reports to no one. After
	// destruction the host is gone too, and reading its props then is a stale read that svelte warns about (derived_inert).
	let navSeq = 0;
	let destroyed = false;
	onDestroy(() => {
		destroyed = true;
		navSeq++;
		// a confirmation left open answers as a cancel, so its run() ends instead of waiting forever
		const r = settle;
		settle = null;
		r?.(null);
	});
	$effect(() => {
		const id = current;
		const v = viewer;
		if (id === shown && v === shownOn) return;
		shown = id;
		shownOn = v;
		untrack(() => {
			const it = items.find((x) => x.id === id);
			if (!it) return;
			const n = order.indexOf(it) + 1;
			live = L.announce(n, order.length, isolate(it.title));
			void tick().then(() => listEl?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' }));
			if (fromViewer) {
				fromViewer = false;
				navSeq++;
				return;
			}
			selected = it.annotation ?? null;
			const t: PdfTarget | null = it.annotation ? { annotation: it.annotation } : (it.target ?? (pageOf(it) ? { page: pageOf(it) } : null));
			if (t && v) {
				const n = ++navSeq;
				void v.goTo(t).then((r) => n === navSeq && onnavigate?.(it, r));
			}
		});
	});

	// an annotation selected in the viewer (a click) selects its item
	$effect(() => {
		const a = selected;
		untrack(() => {
			const it = order.find((x) => x.annotation === a);
			if (!a || !it || it.id === current) return;
			fromViewer = true;
			moveTo(it);
		});
	});

	// ───── actions
	let busy = $state<string | null>(null);
	type Asking = ReviewConfirm & { action: ReviewAction<T>; value: string };
	/** The last confirmation asked (kept while its dialog closes; the dialog is mounted from the first one on). */
	let asking = $state<Asking | null>(null);
	let open = $state(false);
	/** Answers the confirmation on screen; null once it is answered. */
	let settle: ((note: string | null) => void) | null = null;
	const noteSpec = $derived(typeof asking?.note === 'object' ? asking.note : {});

	function ask(spec: ReviewConfirm, action: ReviewAction<T>): Promise<string | null> {
		return new Promise((resolve) => {
			asking = { ...spec, action, value: (typeof spec.note === 'object' && spec.note.value) || '' };
			settle = resolve;
			open = true;
		});
	}
	// the buttons, and any other close (Escape, the close button, a backdrop click) as a cancel; the dialog's own `close` follows a button
	function answer(ok: boolean) {
		const r = settle;
		settle = null;
		open = false;
		r?.(ok ? asking!.value : null);
	}

	const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

	// the keys and the buttons are off while an action runs, so one action runs at a time
	async function run(action: ReviewAction<T>, targets: T[], many: boolean) {
		const spec = many ? action.confirmBulk?.(targets) : action.confirm?.(targets[0]);
		let note: string | undefined;
		if (spec) {
			const answered = await ask(spec, action);
			if (answered === null || destroyed) return;
			note = spec.note ? answered : undefined;
		}
		busy = action.id;
		const was = current;
		try {
			await (many ? onbulkaction?.(action.id, targets, { note }) : onaction?.(action.id, targets[0], { note }));
			// a panel destroyed while the action ran has no one to tell (and its props are stale)
			if (destroyed) return;
			await tick();
			if (destroyed) return;
			// the outcome, then the item that took the place of this one (when the host's update moved the selection)
			const done = L.done(action.label, many ? L.checked(targets.length) : isolate(targets[0].title));
			live = current === was ? done : `${done} ${live}`;
			if (many) checked = [];
		} catch (e) {
			if (destroyed) return;
			live = L.failed(action.label, message(e));
			toasts.danger(live);
		} finally {
			if (!destroyed) busy = null;
		}
		// the button pressed may be gone with its item: keep the keys working inside the panel
		await tick();
		if (destroyed) return;
		if (!root?.contains(document.activeElement)) (listEl?.querySelector<HTMLElement>('[aria-current="true"]') ?? root)?.focus();
	}

	// ───── bulk selection
	const checkedItems = $derived(order.filter((it) => checked.includes(it.id)));
	const bulkActions = $derived(actions.filter((a) => a.bulk).map((a) => ({ a, targets: checkedItems.filter((it) => !a.applies || a.applies(it)) })));
	function check(id: string, on: boolean) {
		checked = on ? [...checked, id] : checked.filter((x) => x !== id);
	}
	function checkAll(on: boolean) {
		checked = on ? order.map((it) => it.id) : [];
	}

	// ───── keys
	const typing = (t: EventTarget | null) =>
		t instanceof HTMLElement && (t.isContentEditable || !!t.closest('textarea, select, dialog, [role="textbox"]') || (t instanceof HTMLInputElement && !['checkbox', 'radio'].includes(t.type)));

	/**
	 * Handles a key of the review: `j` or `]` selects the next item, `k` or `[` the previous one, and an action's `shortcut` runs it.
	 * Keys typed in a text field, a contenteditable or a dialog are left alone. Returns whether the key was used (it is then `preventDefault`ed).
	 */
	export function handleKey(e: KeyboardEvent): boolean {
		if (e.defaultPrevented || busy || typing(e.target)) return false;
		const d = matches(e, 'j') || matches(e, ']') ? 1 : matches(e, 'k') || matches(e, '[') ? -1 : 0;
		const a = offered.find((x) => x.shortcut && matches(e, x.shortcut));
		if (d) step(d);
		else if (a) void run(a, [item], false);
		else return false;
		e.preventDefault();
		return true;
	}

	const statusOf = (s: string) => statuses[s] ?? { label: s, tone: 'neutral' as const };
	const intentOf = (t: string | undefined) => (t === 'danger' || t === 'warning' ? t : 'primary');
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	{...rest}
	bind:this={root}
	class={['tr-review', klass]}
	role="region"
	aria-label={L.panel}
	aria-busy={!!busy || undefined}
	tabindex="-1"
	onkeydown={(e) => keys && handleKey(e)}
>
	<div class="head">
		<SegmentedControl size="sm" label={L.filters} value={active.id} onchange={pickFilter} options={fs.map((f, i) => ({ value: f.id, label: L.filterOption(f.label, counts[i]) }))} />
		<div class="nav" role="group" aria-label={L.navigation}>
			<Button size="sm" variant="outlined" icon="chevron-up" aria-label={L.previous} aria-keyshortcuts="K [" disabled={!order.length || index === 0} onclick={previous} />
			<span class="pos">{index >= 0 ? L.position(index + 1, order.length) : L.count(order.length)}</span>
			<Button size="sm" variant="outlined" icon="chevron-down" aria-label={L.next} aria-keyshortcuts="J ]" disabled={!order.length || index === order.length - 1} onclick={next} />
		</div>
	</div>

	{#if bulk && order.length}
		<div class="bulk" role="group" aria-label={L.bulk}>
			<Checkbox aria-label={L.checkAll} checked={checkedItems.length === order.length} indeterminate={checkedItems.length > 0 && checkedItems.length < order.length} oncheckedchange={checkAll} />
			<span class="pos">{L.checked(checkedItems.length)}</span>
			{#if checkedItems.length}
				{#each bulkActions as { a, targets } (a.id)}
					<Button size="sm" variant="tonal" intent={a.tone ?? 'primary'} disabled={!targets.length || !!busy} loading={busy === a.id} onclick={() => run(a, targets, true)}>{a.label}</Button>
				{/each}
				<Button size="sm" variant="minimal" onclick={() => checkAll(false)}>{L.uncheck}</Button>
			{/if}
		</div>
	{/if}

	<div class="list" bind:this={listEl}>
		{#if !order.length}
			<EmptyState icon="check" title={items.length ? L.emptyFilter : L.empty} />
		{/if}
		{#each groups as g (g.page)}
			<div class="group">
				<h3 id="{uid}-g{g.page}">{g.page ? L.page(g.page) : L.document}</h3>
				<ul aria-labelledby="{uid}-g{g.page}">
					{#each g.list as it (it.id)}
						{const st = $derived(statusOf(it.status))}
						<li data-tone={it.tone ?? 'warning'} data-item-id={it.id}>
							{#if bulk}
								<Checkbox aria-label={L.check(isolate(it.title))} checked={checked.includes(it.id)} oncheckedchange={(on) => check(it.id, on)} />
							{/if}
							<button type="button" class="item" aria-current={it.id === current || undefined} onclick={() => moveTo(it)}>
								<span class="dot" aria-hidden="true"></span>
								<span class="text">
									<span class="title"><bdi>{it.title}</bdi></span>
									{#if it.description}<span class="desc"><bdi>{it.description}</bdi></span>{/if}
								</span>
								<Tag size="sm" intent={st.tone ?? 'neutral'}><bdi>{st.label}</bdi></Tag>
							</button>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</div>

	{#if item}
		<div class="current">
			{#if offered.length}
				<div class="acts" role="group" aria-label={L.actions}>
					{#each offered as a (a.id)}
						<Button size="sm" variant={a.tone === 'neutral' ? 'outlined' : 'tonal'} intent={a.tone ?? 'primary'} disabled={!!busy} loading={busy === a.id} aria-keyshortcuts={a.shortcut ? ariaKeyShortcuts(a.shortcut) : undefined} onclick={() => run(a, [item], false)}>
							{a.label}{#if a.shortcut}<span class="kbd" aria-hidden="true"><Kbd keys={a.shortcut} /></span>{/if}
						</Button>
					{/each}
				</div>
			{/if}
			{#if detail}<div class="detail">{@render detail(item)}</div>{/if}
		</div>
	{/if}

	<div class="sr" role="status" aria-live="polite" aria-atomic="true">{live}</div>
</div>

{#if asking}
	<Dialog bind:open title={asking.title} alert size="sm" onclose={() => answer(false)} class="tr-review-confirm">
		{#if asking.message}<p class="msg">{asking.message}</p>{/if}
		{#if asking.excerpt}<blockquote class="excerpt"><bdi>{asking.excerpt}</bdi></blockquote>{/if}
		{#if asking.note}
			<Textarea label={noteSpec.label ?? L.note} placeholder={noteSpec.placeholder} rows={3} bind:value={asking.value} />
		{/if}
		{#snippet footer()}
			<Button variant="minimal" onclick={() => answer(false)}>{L.cancel}</Button>
			<Button intent={asking!.tone ?? intentOf(asking!.action.tone)} disabled={!!noteSpec.required && !asking!.value.trim()} onclick={() => answer(true)}>{asking!.confirmLabel ?? asking!.action.label}</Button>
		{/snippet}
	</Dialog>
{/if}

<style>
	.tr-review {
		display: flex;
		flex-direction: column;
		min-height: 0;
		height: 100%;
		background: var(--tr-surface);
		color: var(--tr-on-surface);
		font: var(--tr-text-md) var(--tr-font-sans);
		outline: none;
	}
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--tr-space-2, 8px);
		padding: var(--tr-space-2, 8px) var(--tr-space-3, 12px);
		border-bottom: 1px solid var(--tr-outline-variant);
		background: var(--tr-surface-container-low);
	}
	.nav,
	.bulk,
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--tr-space-1, 4px) var(--tr-space-2, 8px);
	}
	.pos {
		font-size: var(--tr-text-sm);
		font-variant-numeric: tabular-nums;
		color: var(--tr-on-surface-variant);
		white-space: nowrap;
	}
	.bulk {
		padding: var(--tr-space-1, 4px) var(--tr-space-3, 12px);
		border-bottom: 1px solid var(--tr-outline-variant);
	}
	.list {
		flex: 1;
		min-height: 6rem;
		overflow-y: auto;
		padding: var(--tr-space-1, 4px) 0;
	}
	.group h3 {
		margin: 0;
		padding: var(--tr-space-2, 8px) var(--tr-space-3, 12px) var(--tr-space-1, 4px);
		font: 600 var(--tr-text-xs, 0.75rem) var(--tr-font-sans);
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--tr-on-surface-variant);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		--c: var(--tr-warning);
		display: flex;
		align-items: center;
		gap: var(--tr-space-1, 4px);
		padding: 0 var(--tr-space-2, 8px) 0 var(--tr-space-3, 12px);
	}
	li[data-tone='danger'] {
		--c: var(--tr-danger);
	}
	li[data-tone='success'] {
		--c: var(--tr-success);
	}
	li[data-tone='primary'] {
		--c: var(--tr-primary);
	}
	li[data-tone='neutral'] {
		--c: var(--tr-outline);
	}
	.item {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--tr-space-2, 8px);
		min-height: 36px;
		padding: var(--tr-space-1, 4px) var(--tr-space-2, 8px);
		border: 0;
		border-radius: var(--tr-radius-sm, 4px);
		background: transparent;
		color: inherit;
		font: inherit;
		text-align: start;
		cursor: pointer;
	}
	.item:hover {
		background: var(--tr-surface-container);
	}
	.item[aria-current='true'] {
		background: var(--tr-surface-container-high);
		box-shadow: inset 3px 0 0 var(--tr-primary);
	}
	.item:focus-visible {
		outline: none;
		box-shadow: var(--tr-focus-ring);
	}
	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c);
	}
	.text {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.title,
	.desc {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.desc {
		font-size: var(--tr-text-sm);
		color: var(--tr-on-surface-variant);
	}
	.current {
		display: flex;
		flex-direction: column;
		gap: var(--tr-space-2, 8px);
		max-height: 50%;
		overflow-y: auto;
		padding: var(--tr-space-2, 8px) var(--tr-space-3, 12px);
		border-top: 1px solid var(--tr-outline-variant);
		background: var(--tr-surface-container-low);
	}
	.kbd {
		margin-inline-start: 6px;
		opacity: 0.8;
	}
	.detail {
		font-size: var(--tr-text-sm);
		min-width: 0;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: -1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	.msg {
		margin: 0 0 var(--tr-space-2, 8px);
	}
	.excerpt {
		margin: 0 0 var(--tr-space-3, 12px);
		padding: var(--tr-space-2, 8px) var(--tr-space-3, 12px);
		border-inline-start: 3px solid var(--tr-outline);
		background: var(--tr-surface-container);
		border-radius: var(--tr-radius-sm, 4px);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
</style>
