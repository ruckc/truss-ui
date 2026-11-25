<script module lang="ts">
	import { GANTT_DEFAULTS } from '../gantt.js';

	export type GanttChartLabels = {
		/** Accessible name of the chart's table (when `label` is not given). */
		plan: string;
		/** Accessible name of the zoom switcher. */
		zoom: string;
		/** Zoom option: one column per day. */
		zoomDay: string;
		/** Zoom option: one column per week. */
		zoomWeek: string;
		/** Zoom option: one column per month. */
		zoomMonth: string;
		/** Zoom option: one column per quarter. */
		zoomQuarter: string;
		/** Button that scrolls to today. */
		today: string;
		/** Accessible name of the divider between the table and the chart. */
		resizeTable: string;
		/** Column header: the task's name (unless the column sets its own `label`). */
		task: string;
		/** Column header: the first day. */
		start: string;
		/** Column header: the last day. */
		end: string;
		/** Column header: the length in days. */
		duration: string;
		/** Column header: the completion. */
		progress: string;
		/** Column header: the tasks this one depends on. */
		dependsOn: string;
		/** Accessible name of a summary row's fold button when it is open. */
		collapse: (name: string) => string;
		/** Accessible name of a summary row's fold button when it is folded. */
		expand: (name: string) => string;
		/** Announcement after a milestone changed; `date` is `YYYY-MM-DD`. */
		milestoneOn: (name: string, date: string) => string;
		/** Announcement after a task changed; the dates are `YYYY-MM-DD`, `days` is its length. */
		taskSummary: (name: string, start: string, end: string, days: number, progress: number) => string;
	};
	const DEFAULTS: GanttChartLabels = {
		plan: 'Project plan',
		zoom: 'Zoom',
		zoomDay: 'Day',
		zoomWeek: 'Week',
		zoomMonth: 'Month',
		zoomQuarter: 'Quarter',
		today: 'Today',
		resizeTable: 'Resize task table',
		task: 'Task',
		start: 'Start',
		end: 'End',
		duration: 'Duration',
		progress: 'Progress',
		dependsOn: 'Depends on',
		collapse: (name) => `Collapse ${name}`,
		expand: (name) => `Expand ${name}`,
		milestoneOn: GANTT_DEFAULTS.milestone,
		taskSummary: GANTT_DEFAULTS.task
	};
</script>

<script lang="ts">
	import { cssvars } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { tick } from 'svelte';
	import SplitPane from './SplitPane.svelte';
	import SegmentedControl from './SegmentedControl.svelte';
	import Button from './Button.svelte';
	import Icon from '../icons/Icon.svelte';
	import { startDrag } from '../drag.js';
	import { today as isoToday } from '../date.js';
	import { useLabels } from '../labels.js';
	import {
		SCALES, ZOOMS, buildRows, anchorRow, visibleRange, tiers, weekendRuns, snapDelta, snapProgress, dragDays, dependencyPoints, pointsToPath,
		reschedule, durationDays, describeTask, toDay, fromDay,
		type GanttTask, type GanttPatch, type GanttZoom, type GanttRow, type GanttDragKind
	} from '../gantt.js';

	type ColumnKey = 'name' | 'start' | 'end' | 'duration' | 'progress' | 'dependencies';
	interface GanttColumn {
		key: ColumnKey;
		/** Header text; defaults to the key's own name. */
		label?: string;
		/** Pixels. The name column fills the rest when it has none. */
		width?: number;
	}

	let {
		tasks = $bindable([]),
		zoom = $bindable('week'),
		columns = ['name', 'start', 'end', 'duration'],
		size = $bindable('38%'),
		collapsed = $bindable([]),
		selected = $bindable(),
		rowHeight = 32,
		height = '30rem',
		readonly = false,
		autoSchedule = false,
		snap,
		weekStart = 1,
		locale = 'en-US',
		today,
		range,
		toolbar = true,
		label,
		labels,
		onchange,
		class: klass = '',
		...rest
	}: {
		/** The plan. Dates are `YYYY-MM-DD` and `end` is the last day, included. A task with children is a summary: its bar and progress are rolled up from them. The chart applies each edit to its own copy, so `bind:tasks` (or the `onchange` callback) keeps yours in step. */
		tasks?: GanttTask[];
		/** Time scale: `day`, `week`, `month` or `quarter`. Sets the pixels per day and the size of a drag step. */
		zoom?: GanttZoom;
		/** The table's columns, in order: `name`, `start`, `end`, `duration`, `progress`, `dependencies`; or `{ key, label?, width? }` to relabel or resize one. */
		columns?: (ColumnKey | GanttColumn)[];
		/** Width of the table pane (a number is a percentage; `'320px'` or `'30%'`). Bindable; the divider resizes it. */
		size?: number | string;
		/** The ids of the collapsed summary tasks. */
		collapsed?: string[];
		/** The id of the selected task. */
		selected?: string;
		/** Row height in pixels. */
		rowHeight?: number;
		/** Height of the whole chart (CSS length or pixels). */
		height?: number | string;
		/** No dragging and no Alt+arrow editing. */
		readonly?: boolean;
		/** When a task moves or is resized, push later every task that now breaks one of its dependencies (keeping its length), and report each through `onchange`. Off by default: dependencies are drawn but never change dates by themselves. */
		autoSchedule?: boolean;
		/** Days one drag step (and one Alt+arrow) moves. Defaults to 1 at `day`, 7 at `week`, 30 at `month` and 91 at `quarter`. */
		snap?: number;
		/** First day of the week in the header and the week zoom: 0 Sunday, 1 Monday. */
		weekStart?: number;
		/** Locale of the month names in the header. */
		locale?: string;
		/** The date the today marker sits on (`YYYY-MM-DD`). Without it the marker is the browser's local date, and so only appears after hydration. */
		today?: string;
		/** Fix the visible days (`YYYY-MM-DD`, both included) instead of fitting the tasks. */
		range?: { start: string; end: string };
		/** Show the zoom switch and the Today button above the chart. */
		toolbar?: boolean;
		/** Accessible name of the task grid. Wins over `labels.plan`. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<GanttChartLabels>;
		/** Called once for each task a user edit changed (a drag, an Alt+arrow, or a task moved by `autoSchedule`), with the updated task and what changed: new `start` and `end` dates, or `progress`. */
		onchange?: (task: GanttTask, patch: GanttPatch) => void;
		class?: string;
		[k: string]: unknown;
	} = $props();

	const uid = $props.id();
	const qs = (s: string) => s.replace(/["\\]/g, '\\$&');
	/** The first-paint geometry by row / bar id (the markup carries no style attribute). */
	const ssrRules = (): Record<string, Record<string, string | undefined>> => {
		const o: Record<string, Record<string, string | undefined>> = {
			'': { height: cssH, '--tr-gantt-row-h': `${rowHeight}px`, '--tr-gantt-head': `${HEAD}px` },
			' .grid': { '--cols': template, 'min-width': px(tableMin) },
			' .tbody': { 'padding-top': virtual ? px(w0 * rowHeight) : undefined, 'padding-bottom': px((virtual ? (rows.length - w1) * rowHeight : 0) + sbH) },
			' .canvas': { width: px(width) },
			' .tl .body': { height: px(bodyH) }
		};
		header.top.forEach((s, k) => (o[` .head > .tier:nth-child(1) > .seg:nth-child(${k + 1})`] = { left: px(x(s.start)), width: px((s.end - s.start) * dayPx) }));
		header.bottom.forEach((s, k) => (o[` .head > .tier:nth-child(2) > .seg:nth-child(${k + 1})`] = { left: px(x(s.start)), width: px((s.end - s.start) * dayPx) }));
		for (const r of win) {
			const id = qs(r.id);
			const lane = ` .lane[data-lane="${id}"]`;
			o[` .trow[data-row="${id}"] .cell.name`] = { 'padding-inline-start': `${r.depth * 16 + 8}px` };
			o[lane] = { top: px(r.index * rowHeight) };
			if (r.milestone) {
				o[`${lane} .ms`] = { left: px(x(r.start) + dayPx / 2) };
				o[`${lane} .lbl`] = { left: px(x(r.start) + dayPx / 2 + 14) };
			} else {
				const bar = r.summary ? '.sum' : '.bar';
				o[`${lane} ${bar}`] = { left: px(x(r.start)), width: px((r.end - r.start + 1) * dayPx) };
				o[`${lane} ${bar} .fill`] = { width: `${r.progress}%` };
				if (!r.summary) o[`${lane} .hp`] = { left: `${r.progress}%` };
				o[`${lane} .lbl`] = { left: px(x(r.end + 1) + 6) };
			}
		}
		return o;
	};
	const HEAD = 48;
	const L = useLabels('GanttChart', DEFAULTS, () => labels);
	const VIRTUAL_AT = 100;
	const OVERSCAN = 8;
	const MIN_NAME = 160;

	const cols = $derived(
		columns.map((c) => {
			const k = typeof c === 'string' ? { key: c } : c;
			const label = ('label' in k && k.label) || { name: L.task, start: L.start, end: L.end, duration: L.duration, progress: L.progress, dependencies: L.dependsOn }[k.key];
			const width = ('width' in k && k.width) || ({ start: 100, end: 100, duration: 80, progress: 80, dependencies: 140 } as Record<string, number>)[k.key];
			return { key: k.key, label, width };
		})
	);
	const template = $derived(cols.map((c) => (c.width ? `${c.width}px` : `minmax(${MIN_NAME}px, 1fr)`)).join(' '));
	const tableMin = $derived(cols.reduce((n, c) => n + (c.width ?? MIN_NAME), 0));

	// the task being dragged: applied on top of `tasks`, so summaries, arrows and the table follow the pointer
	let live = $state<{ id: string; start?: string; end?: string; progress?: number } | undefined>();
	const shown = $derived(live ? tasks.map((t) => (t.id === live!.id ? { ...t, ...pick(live!) } : t)) : tasks);
	const set = $derived(new Set(collapsed));
	const built = $derived(buildRows(shown, set));
	const rows = $derived(built.rows);
	const scale = $derived(SCALES[zoom]);
	const dayPx = $derived(scale.dayPx);
	const step = $derived(snap ?? scale.snap);

	let now = $state<number | undefined>();
	$effect(() => { now = toDay(today ?? isoToday()); });
	const todayDay = $derived(today !== undefined ? toDay(today) : now);

	const span = $derived.by(() => {
		if (range && !Number.isNaN(toDay(range.start)) && !Number.isNaN(toDay(range.end))) return { from: toDay(range.start), to: toDay(range.end) + 1 };
		return visibleRange(built.all.values(), zoom, weekStart, todayDay ?? 0);
	});
	const days = $derived(span.to - span.from);
	const width = $derived(days * dayPx);
	const bodyH = $derived(rows.length * rowHeight);
	const header = $derived(tiers(zoom, span.from, span.to, weekStart, locale));
	const weekends = $derived(dayPx >= 3 ? weekendRuns(span.from, span.to) : []);
	const x = (day: number) => (day - span.from) * dayPx;

	// the two scrollers: actions hand over the elements and remove their listeners on teardown, so a scroll can never reach a gone element
	let tl: HTMLDivElement;
	let tbl: HTMLDivElement;
	let scrollTop = $state(0);
	let viewH = $state(0);
	let sbH = $state(0);
	function timeline(el: HTMLDivElement) {
		tl = el;
		const fit = () => { viewH = el.clientHeight; sbH = el.offsetHeight - el.clientHeight; };
		fit();
		const ro = new ResizeObserver(fit);
		ro.observe(el);
		el.addEventListener('scroll', syncTl);
		return { destroy: () => { ro.disconnect(); el.removeEventListener('scroll', syncTl); } };
	}
	function table(el: HTMLDivElement) {
		tbl = el;
		el.addEventListener('scroll', syncTbl);
		return { destroy: () => el.removeEventListener('scroll', syncTbl) };
	}

	const virtual = $derived(rows.length > VIRTUAL_AT);
	const w0 = $derived(virtual ? Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN) : 0);
	const w1 = $derived(virtual ? Math.min(rows.length, Math.ceil((scrollTop + (viewH || 600)) / rowHeight) + OVERSCAN) : rows.length);
	const win = $derived(rows.slice(w0, w1));

	function syncTl() {
		scrollTop = tl.scrollTop;
		if (Math.abs(tbl.scrollTop - tl.scrollTop) > 0.5) tbl.scrollTop = tl.scrollTop;
	}
	function syncTbl() {
		if (Math.abs(tl.scrollTop - tbl.scrollTop) > 0.5) tl.scrollTop = tbl.scrollTop;
		scrollTop = tbl.scrollTop;
	}

	// ---- selection, focus and keys
	let active = $state<string | undefined>();
	const tabId = $derived(win.some((r) => r.id === active) ? active : win[0]?.id);

	async function focusRow(i: number) {
		const r = rows[Math.max(0, Math.min(rows.length - 1, i))];
		active = r.id;
		const top = r.index * rowHeight;
		const room = viewH - HEAD - sbH;
		const sc = tl.scrollTop;
		const to = top < sc ? top : top + rowHeight > sc + room ? top + rowHeight - room : sc;
		// move both scrollers now, not through their (later) scroll events: a stale event from one would copy its old position over the other and undo the jump
		tl.scrollTop = tbl.scrollTop = to;
		scrollTop = tl.scrollTop;
		// the window renders the row on the next flush; focus it, and look again after a frame if the flush had not landed
		for (let tries = 0; tries < 2; tries++) {
			await tick();
			const el = tbl.querySelector<HTMLElement>(`[data-row="${CSS.escape(r.id)}"]`);
			el?.focus({ preventScroll: true });
			if (document.activeElement === el) return;
			await new Promise((res) => requestAnimationFrame(res));
		}
	}

	function toggle(id: string) {
		collapsed = set.has(id) ? collapsed.filter((c) => c !== id) : [...collapsed, id];
	}

	let message = $state('');
	const say = (name: string, r: GanttRow) => { message = describeTask(name, r, { milestone: L.milestoneOn, task: L.taskSummary }); };

	function onKey(e: KeyboardEvent, r: GanttRow) {
		if (e.target !== e.currentTarget) return;
		const k = e.key;
		if (e.altKey) {
			const dir = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
			const dp = k === 'ArrowUp' ? 10 : k === 'ArrowDown' ? -10 : 0;
			if (!dir && !dp) return;
			e.preventDefault();
			if (readonly || r.summary) return;
			if (dp) return void commit(r, undefined, Math.max(0, Math.min(100, r.progress + dp)));
			const kind: GanttDragKind = r.milestone ? 'move' : e.shiftKey ? 'end' : e.ctrlKey ? 'start' : 'move';
			commit(r, dragDays(kind, r.start, r.end, dir * step), undefined);
			return;
		}
		const i = r.index;
		if (k === 'ArrowDown') void focusRow(i + 1);
		else if (k === 'ArrowUp') void focusRow(i - 1);
		else if (k === 'Home') void focusRow(0);
		else if (k === 'End') void focusRow(rows.length - 1);
		else if (k === 'PageDown' || k === 'PageUp') void focusRow(i + (k === 'PageDown' ? 1 : -1) * Math.max(1, Math.floor((viewH - HEAD - sbH) / rowHeight) - 1));
		else if (k === 'ArrowRight') { if (r.summary && !r.expanded) toggle(r.id); else if (r.expanded) void focusRow(i + 1); else return; }
		else if (k === 'ArrowLeft') {
			if (r.expanded) toggle(r.id);
			else if (r.parent !== undefined) void focusRow(built.all.get(r.parent)!.index);
			else return;
		}
		else if (k === 'Enter' || k === ' ') selected = r.id;
		else return;
		e.preventDefault();
	}

	// ---- edits
	function pick(p: { start?: string; end?: string; progress?: number }): GanttPatch {
		const o: GanttPatch = {};
		if (p.start !== undefined) o.start = p.start;
		if (p.end !== undefined) o.end = p.end;
		if (p.progress !== undefined) o.progress = p.progress;
		return o;
	}

	/** Apply a new day range and/or progress to one task, then whatever auto-scheduling moves. */
	function commit(r: GanttRow, d: { start: number; end: number } | undefined, progress: number | undefined) {
		const patch: GanttPatch = {};
		if (d && (d.start !== r.start || d.end !== r.end)) {
			patch.start = fromDay(d.start);
			patch.end = r.milestone ? patch.start : fromDay(d.end);
		}
		if (progress !== undefined && progress !== r.progress) patch.progress = progress;
		if (!Object.keys(patch).length) return;
		const patches = new Map<string, GanttPatch>([[r.id, patch]]);
		if (autoSchedule && !('progress' in patch)) {
			const moved = reschedule(tasks.map((t) => (t.id === r.id ? { ...t, ...patch } : t)));
			for (const [id, p] of moved) if (id !== r.id) patches.set(id, p);
			const own = moved.get(r.id);
			if (own) Object.assign(patch, own);
		}
		const done: [GanttTask, GanttPatch][] = [];
		tasks = tasks.map((t) => {
			const p = patches.get(t.id);
			if (!p) return t;
			const n = { ...t, ...p };
			done.push([n, p]);
			return n;
		});
		for (const [t, p] of done) onchange?.(t, p);
		// the announcement describes the new dates, so build it from the rows the edit produced
		const upd = buildRows(tasks, set).all.get(r.id)!;
		say(r.task.name, upd);
	}

	function begin(e: PointerEvent, r: GanttRow, kind: GanttDragKind | 'progress') {
		if (readonly || r.summary) return;
		const el = e.currentTarget as HTMLElement;
		const bw = el.closest('[data-bar]')!.getBoundingClientRect().width;
		const p0 = r.progress;
		let latest: typeof live;
		selected = r.id;
		active = r.id;
		const stop = startDrag(e, {
			target: el,
			threshold: 3,
			cursor: kind === 'move' ? 'grabbing' : kind === 'progress' ? 'ew-resize' : 'col-resize',
			move: (_, dx) => {
				if (kind === 'progress') latest = { id: r.id, progress: snapProgress(p0 / 100 + dx / bw) };
				else { const d = dragDays(kind, r.start, r.end, snapDelta(dx, dayPx, step)); latest = { id: r.id, start: fromDay(d.start), end: r.milestone ? fromDay(d.start) : fromDay(d.end) }; }
				live = latest;
			},
			end: (_, cancelled) => {
				live = undefined;
				if (cancelled || !latest) return;
				if (kind === 'progress') commit(r, undefined, latest.progress);
				else commit(r, { start: toDay(latest.start!), end: toDay(latest.end!) }, undefined);
			}
		});
		if (stop) dispose = stop;
	}
	let dispose: (() => void) | undefined;
	$effect(() => () => dispose?.());

	// ---- dependency arrows
	const arrows = $derived.by(() => {
		const out: { key: string; d: string }[] = [];
		const lo = w0, hi = w1;
		const box = (r: GanttRow) => {
			const y = r.index * rowHeight + rowHeight / 2;
			if (r.milestone) { const c = x(r.start) + dayPx / 2, h = Math.min(rowHeight * 0.3, 10); return { left: c - h, right: c + h, y }; }
			return { left: x(r.start), right: x(r.end + 1), y };
		};
		for (const t of shown) {
			const to = built.all.get(t.id);
			if (!to || !t.dependencies) continue;
			const b = anchorRow(built.all, t.id);
			for (const dep of t.dependencies) {
				const a = anchorRow(built.all, dep.id);
				if (!a || !b || a === b || !built.all.has(dep.id)) continue;
				if ((a.index < lo || a.index >= hi) && (b.index < lo || b.index >= hi)) continue;
				out.push({ key: `${dep.id}>${t.id}`, d: pointsToPath(dependencyPoints(dep.type ?? 'FS', box(a), box(b), rowHeight)) });
			}
		}
		return out;
	});

	function toToday() {
		if (todayDay === undefined) return;
		tl.scrollLeft = Math.max(0, x(todayDay) - tl.clientWidth / 2);
	}

	const cell = (r: GanttRow, key: Exclude<ColumnKey, 'name'>): string => {
		switch (key) {
			case 'start': return fromDay(r.start);
			case 'end': return fromDay(r.end);
			case 'duration': return `${durationDays(r)} d`;
			case 'progress': return `${r.progress}%`;
			default: return (r.task.dependencies ?? []).map((d) => `${built.all.get(d.id)?.task.name ?? d.id} (${d.type ?? 'FS'})`).join(', ');
		}
	};
	const cssH = $derived(typeof height === 'number' ? `${height}px` : height);
	const zoomOptions = $derived(ZOOMS.map((z) => ({ value: z, label: { day: L.zoomDay, week: L.zoomWeek, month: L.zoomMonth, quarter: L.zoomQuarter }[z] })));
	const px = (n: number) => `${Math.round(n * 100) / 100}px`;
</script>

<SsrStyle {uid} rules={ssrRules()} />
<div {...rest} class="gantt {klass}" data-sv={uid} data-zoom={zoom} data-readonly={readonly || undefined} {@attach cssvars(() => ({ 'height': cssH }))} {@attach cssvars(() => ({ '--tr-gantt-row-h': `${rowHeight}px` }))} {@attach cssvars(() => ({ '--tr-gantt-head': `${HEAD}px` }))}>
	{#if toolbar}
		<div class="tools">
			<SegmentedControl size="sm" label={L.zoom} options={zoomOptions} value={zoom} onchange={(v) => (zoom = v as GanttZoom)} />
			<Button size="sm" variant="outlined" onclick={toToday}>{L.today}</Button>
		</div>
	{/if}
	<div class="main">
		<SplitPane bind:size minFirst={160} minSecond={200} label={L.resizeTable}>
			{#snippet first()}
				<div class="tbl" use:table>
					<div class="grid" role="treegrid" aria-label={label ?? L.plan} aria-rowcount={rows.length + 1} aria-colcount={cols.length} {@attach cssvars(() => ({ '--cols': template }))} {@attach cssvars(() => ({ 'min-width': px(tableMin) }))}>
						<div role="rowgroup" class="thead">
							<div role="row" aria-rowindex="1" class="hrow">
								{#each cols as c (c.key)}<div role="columnheader" class="hc">{c.label}</div>{/each}
							</div>
						</div>
						<div role="rowgroup" class="tbody" {@attach cssvars(() => ({ 'padding-top': virtual ? px(w0 * rowHeight) : undefined }))} {@attach cssvars(() => ({ 'padding-bottom': px((virtual ? (rows.length - w1) * rowHeight : 0) + sbH) }))}>
							{#each win as r (r.id)}
								<!-- svelte-ignore a11y_click_events_have_key_events -->
								<div
									role="row" class="trow" data-row={r.id} aria-rowindex={r.index + 2} aria-level={r.depth + 1} aria-expanded={r.summary ? r.expanded : undefined}
									aria-selected={selected === r.id} tabindex={tabId === r.id ? 0 : -1} data-selected={selected === r.id || undefined}
									onkeydown={(e) => onKey(e, r)} onclick={() => { selected = r.id; active = r.id; }} onfocus={() => (active = r.id)}
								>
									{#each cols as c (c.key)}
										{#if c.key === 'name'}
											<div role="gridcell" class="cell name" {@attach cssvars(() => ({ 'padding-inline-start': `${r.depth * 16 + 8}px` }))}>
												{#if r.summary}
													<button type="button" class="tog" tabindex="-1" aria-label={(r.expanded ? L.collapse : L.expand)(r.task.name)} onclick={(e) => { e.stopPropagation(); toggle(r.id); }}>
														<Icon name={r.expanded ? 'chevron-down' : 'chevron-right'} />
													</button>
												{:else}<span class="tog"></span>{/if}
												<span class="nm" data-kind={r.summary ? 'summary' : r.milestone ? 'milestone' : undefined}>{r.task.name}</span>
											</div>
										{:else}
											<div role="gridcell" class="cell">{cell(r, c.key)}</div>
										{/if}
									{/each}
								</div>
							{/each}
						</div>
					</div>
				</div>
			{/snippet}
			{#snippet second()}
				<div class="tl" use:timeline>
					<div class="canvas" {@attach cssvars(() => ({ 'width': px(width) }))}>
						<div class="head" aria-hidden="true">
							<div class="tier">
								{#each header.top as s (s.start)}<div class="seg" {@attach cssvars(() => ({ 'left': px(x(s.start)) }))} {@attach cssvars(() => ({ 'width': px((s.end - s.start) * dayPx) }))}><span>{s.label}</span></div>{/each}
							</div>
							<div class="tier">
								{#each header.bottom as s (s.start)}<div class="seg" {@attach cssvars(() => ({ 'left': px(x(s.start)) }))} {@attach cssvars(() => ({ 'width': px((s.end - s.start) * dayPx) }))}><span>{s.label}</span></div>{/each}
							</div>
						</div>
						<div class="body" aria-hidden="true" {@attach cssvars(() => ({ 'height': px(bodyH) }))} data-testid="gantt-body">
							<svg class="bg" width={width} height={bodyH}>
								{#each weekends as w (w.start)}<rect class="wk" x={x(w.start)} y="0" width={(w.end - w.start) * dayPx} height={bodyH}></rect>{/each}
								{#each header.bottom as s (s.start)}<line class="gl" x1={x(s.start)} x2={x(s.start)} y1="0" y2={bodyH}></line>{/each}
								{#if todayDay !== undefined && todayDay >= span.from && todayDay < span.to}
									<line class="today" data-testid="gantt-today" x1={x(todayDay) + dayPx / 2} x2={x(todayDay) + dayPx / 2} y1="0" y2={bodyH}></line>
								{/if}
							</svg>
							{#each win as r (r.id)}
								<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
								<div class="lane" data-lane={r.id} data-selected={selected === r.id || undefined} {@attach cssvars(() => ({ 'top': px(r.index * rowHeight) }))} onclick={() => { selected = r.id; active = r.id; }}>
									{#if r.milestone}
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<div
											class="ms" data-bar data-task={r.id} data-kind="milestone" data-start={fromDay(r.start)} {@attach cssvars(() => ({ 'left': px(x(r.start) + dayPx / 2) }))}
											onpointerdown={(e) => begin(e, r, 'move')}
										></div>
										<span class="lbl" {@attach cssvars(() => ({ 'left': px(x(r.start) + dayPx / 2 + 14) }))}>{r.task.name}</span>
									{:else if r.summary}
										<div class="sum" data-bar data-task={r.id} data-kind="summary" data-start={fromDay(r.start)} data-end={fromDay(r.end)} data-progress={r.progress} {@attach cssvars(() => ({ 'left': px(x(r.start)) }))} {@attach cssvars(() => ({ 'width': px((r.end - r.start + 1) * dayPx) }))}>
											<div class="fill" {@attach cssvars(() => ({ 'width': `${r.progress}%` }))}></div>
										</div>
										<span class="lbl" {@attach cssvars(() => ({ 'left': px(x(r.end + 1) + 6) }))}>{r.task.name}</span>
									{:else}
										<!-- svelte-ignore a11y_no_static_element_interactions -->
										<div
											class="bar" data-bar data-task={r.id} data-kind="task" data-start={fromDay(r.start)} data-end={fromDay(r.end)} data-progress={r.progress}
										 {@attach cssvars(() => ({ 'left': px(x(r.start)) }))} {@attach cssvars(() => ({ 'width': px((r.end - r.start + 1) * dayPx) }))} onpointerdown={(e) => begin(e, r, 'move')}
										>
											<div class="fill" {@attach cssvars(() => ({ 'width': `${r.progress}%` }))}></div>
											<!-- svelte-ignore a11y_no_static_element_interactions -->
											<span class="hd hs" data-handle="start" onpointerdown={(e) => { e.stopPropagation(); begin(e, r, 'start'); }}></span>
											<!-- svelte-ignore a11y_no_static_element_interactions -->
											<span class="hd he" data-handle="end" onpointerdown={(e) => { e.stopPropagation(); begin(e, r, 'end'); }}></span>
											<!-- svelte-ignore a11y_no_static_element_interactions -->
											<span class="hd hp" data-handle="progress" {@attach cssvars(() => ({ 'left': `${r.progress}%` }))} onpointerdown={(e) => { e.stopPropagation(); begin(e, r, 'progress'); }}></span>
										</div>
										<span class="lbl" {@attach cssvars(() => ({ 'left': px(x(r.end + 1) + 6) }))}>{r.task.name}</span>
									{/if}
								</div>
							{/each}
							<svg class="deps" width={width} height={bodyH}>
								<defs>
									<marker id="{uid}-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 L8 4 L0 8 z" fill="currentColor"></path></marker>
								</defs>
								{#each arrows as a (a.key)}<path class="dep" data-dep={a.key} d={a.d} marker-end="url(#{uid}-arrow)"></path>{/each}
							</svg>
						</div>
					</div>
				</div>
			{/snippet}
		</SplitPane>
	</div>
	<div class="tr-visually-hidden" role="status" aria-live="polite" data-testid="gantt-live">{message}</div>
</div>

<style>
	.gantt { display: flex; flex-direction: column; min-height: 0; width: 100%; color: var(--tr-on-surface); font-size: var(--tr-text-sm); }
	.tools { display: flex; align-items: center; gap: 8px; padding-block-end: 8px; }
	.main { flex: 1; min-height: 0; }

	/* both panes scroll vertically and are kept in step; only the timeline shows scrollbars */
	.tbl { height: 100%; overflow: auto; overflow-anchor: none; scrollbar-width: none; }
	.tbl::-webkit-scrollbar { display: none; }
	.tl { height: 100%; overflow: auto; overflow-anchor: none; position: relative; }
	.grid { display: block; }
	.thead { position: sticky; top: 0; z-index: 3; }
	.hrow, .trow { display: grid; grid-template-columns: var(--cols); align-items: center; }
	.hrow { height: var(--tr-gantt-head); background: var(--tr-surface-container); border-block-end: 1px solid var(--tr-outline-variant); font-weight: 600; color: var(--tr-on-surface-variant); }
	.hc, .cell { padding-inline: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.trow { height: var(--tr-gantt-row-h); border-block-end: 1px solid var(--tr-outline-variant); cursor: default; outline: none; box-sizing: border-box; }
	.trow:hover { background: var(--tr-surface-container-low); }
	.trow[data-selected] { background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.trow:focus-visible { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.name { display: flex; align-items: center; gap: 2px; }
	.tog { flex: none; width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; background: none; color: inherit; border-radius: var(--tr-radius-sm); }
	button.tog { cursor: pointer; }
	button.tog:hover { background: var(--tr-surface-container-high); }
	.nm { overflow: hidden; text-overflow: ellipsis; }
	.nm[data-kind='summary'] { font-weight: 600; }

	.canvas { position: relative; }
	.head { position: sticky; top: 0; z-index: 3; height: var(--tr-gantt-head); background: var(--tr-surface-container); border-block-end: 1px solid var(--tr-outline-variant); }
	.tier { position: relative; height: 50%; }
	.tier + .tier { border-block-start: 1px solid var(--tr-outline-variant); }
	.seg { position: absolute; top: 0; bottom: 0; box-sizing: border-box; border-inline-start: 1px solid var(--tr-outline-variant); padding-inline: 4px; display: flex; align-items: center; overflow: hidden; white-space: nowrap; color: var(--tr-on-surface-variant); font-weight: 500; }
	.body { position: relative; }
	.bg, .deps { position: absolute; inset: 0; pointer-events: none; }
	.wk { fill: var(--tr-gantt-weekend, color-mix(in srgb, var(--tr-on-surface) 6%, transparent)); }
	.gl { stroke: var(--tr-outline-variant); stroke-opacity: 0.5; }
	.today { stroke: var(--tr-gantt-today, var(--tr-danger)); stroke-width: 2; }
	.dep { fill: none; stroke: var(--tr-gantt-dep, var(--tr-on-surface-variant)); stroke-width: 1.5; }
	.deps { color: var(--tr-gantt-dep, var(--tr-on-surface-variant)); z-index: 1; }

	.lane { position: absolute; left: 0; right: 0; height: var(--tr-gantt-row-h); border-block-end: 1px solid color-mix(in srgb, var(--tr-outline-variant) 50%, transparent); box-sizing: border-box; }
	.lane[data-selected] { background: color-mix(in srgb, var(--tr-primary) 10%, transparent); }
	.lbl { position: absolute; top: 50%; transform: translateY(-50%); white-space: nowrap; pointer-events: none; color: var(--tr-on-surface); }
	.bar, .sum { position: absolute; top: 50%; height: 60%; transform: translateY(-50%); box-sizing: border-box; border-radius: var(--tr-radius-sm); }
	.bar { background: var(--tr-gantt-bar, color-mix(in srgb, var(--tr-primary) 28%, var(--tr-surface))); border: 1px solid var(--tr-gantt-bar-border, var(--tr-primary)); cursor: grab; touch-action: none; }
	.fill { height: 100%; background: var(--tr-gantt-progress, var(--tr-primary)); border-radius: inherit; pointer-events: none; opacity: 0.85; }
	.sum { height: 36%; background: color-mix(in srgb, var(--tr-on-surface-variant) 40%, var(--tr-surface)); border: 1px solid var(--tr-on-surface-variant); border-radius: 2px; overflow: hidden; }
	.sum .fill { background: var(--tr-on-surface-variant); border-radius: 0; }
	.ms { position: absolute; top: 50%; width: 16px; height: 16px; transform: translate(-50%, -50%) rotate(45deg); background: var(--tr-gantt-milestone, var(--tr-accent)); border-radius: 2px; cursor: grab; touch-action: none; }
	.hd { position: absolute; touch-action: none; }
	.hs, .he { top: 0; bottom: 0; width: 8px; cursor: col-resize; }
	.hs { left: -4px; }
	.he { right: -4px; }
	.hp { bottom: -5px; width: 0; height: 0; margin-left: -5px; border-inline: 5px solid transparent; border-block-end: 7px solid var(--tr-on-surface); cursor: ew-resize; opacity: 0; transition: opacity var(--tr-dur-fast) var(--tr-ease); }
	.hp::before { content: ''; position: absolute; left: -9px; top: -4px; width: 18px; height: 16px; }
	.bar:hover .hp, .lane[data-selected] .hp { opacity: 1; }
	@media (hover: none) { .hp { opacity: 1; } }
</style>
