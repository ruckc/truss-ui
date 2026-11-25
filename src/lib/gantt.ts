// Pure helpers behind GanttChart: a self-contained time scale (whole days since 1970-01-01, UTC, so there is no daylight-saving drift
// and a server and a browser agree), the task tree with summary roll-ups, drag arithmetic, dependency routing and auto-scheduling.
import { labelFor } from './labels.js';

export type GanttZoom = 'day' | 'week' | 'month' | 'quarter';
export type GanttDependencyType = 'FS' | 'SS' | 'FF' | 'SF';

export interface GanttDependency {
	/** The predecessor task's id. */
	id: string;
	/** `FS` finish-to-start (default): this task starts after the predecessor finishes. `SS`, `FF` and `SF` are start-to-start, finish-to-finish and start-to-finish. */
	type?: GanttDependencyType;
}

export interface GanttTask {
	id: string;
	name: string;
	/** First day, `YYYY-MM-DD`. */
	start: string;
	/** Last day (inclusive), `YYYY-MM-DD`. A milestone's end is ignored. */
	end: string;
	/** 0 to 100. */
	progress?: number;
	/** The id of the summary task this one belongs to. A task with children is a summary: its dates and progress are rolled up from them. */
	parent?: string;
	/** Drawn as a diamond on `start`. */
	milestone?: boolean;
	/** The tasks this one depends on. */
	dependencies?: GanttDependency[];
}

export interface GanttPatch {
	start?: string;
	end?: string;
	progress?: number;
}

export const DAY_MS = 864e5;
export const ZOOMS: GanttZoom[] = ['day', 'week', 'month', 'quarter'];
/** Pixels per day, and the number of days one drag step or Alt+arrow moves, at each zoom. */
export const SCALES: Record<GanttZoom, { dayPx: number; snap: number }> = {
	day: { dayPx: 36, snap: 1 },
	week: { dayPx: 12, snap: 7 },
	month: { dayPx: 4, snap: 30 },
	quarter: { dayPx: 1.5, snap: 91 }
};

/** Days since 1970-01-01 of a `YYYY-MM-DD` date (NaN when it is not one). */
export function toDay(iso: string): number {
	const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
	if (!m) return NaN;
	const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
	const d = new Date(t);
	return d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] ? t / DAY_MS : NaN;
}

/** The `YYYY-MM-DD` date of a day number. */
export const fromDay = (n: number): string => new Date(n * DAY_MS).toISOString().slice(0, 10);

/** Day of the week, 0 = Sunday. */
export const weekday = (day: number): number => (((day + 4) % 7) + 7) % 7;
export const isWeekend = (day: number): boolean => weekday(day) % 6 === 0;

const ymd = (day: number) => { const d = new Date(day * DAY_MS); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; };
const monthStart = (y: number, m: number) => Date.UTC(y, m, 1) / DAY_MS;

/** First day of the zoom unit that contains `day` (weeks start on `weekStart`, 0 = Sunday). */
export function unitStart(zoom: GanttZoom, day: number, weekStart = 1): number {
	if (zoom === 'day') return day;
	if (zoom === 'week') return day - ((weekday(day) - weekStart + 7) % 7);
	const { y, m } = ymd(day);
	return monthStart(y, zoom === 'month' ? m : m - (m % 3));
}

/** First day of the unit after the one containing `day`. */
export function unitEnd(zoom: GanttZoom, day: number, weekStart = 1): number {
	if (zoom === 'day') return day + 1;
	if (zoom === 'week') return unitStart('week', day, weekStart) + 7;
	const { y, m } = ymd(day);
	return monthStart(y, zoom === 'month' ? m + 1 : m - (m % 3) + 3);
}

export interface GanttSegment { start: number; end: number; label: string }

const fmt = (locale: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...o });

function cut(from: number, to: number, next: (d: number) => number, label: (d: number) => string): GanttSegment[] {
	const out: GanttSegment[] = [];
	for (let d = from; d < to;) {
		const e = Math.min(next(d), to);
		out.push({ start: d, end: e, label: label(d) });
		d = e;
	}
	return out;
}

/** The two header tiers for the days `[from, to)`: month over day number, month over week start, year over month, year over quarter. */
export function tiers(zoom: GanttZoom, from: number, to: number, weekStart = 1, locale = 'en-US'): { top: GanttSegment[]; bottom: GanttSegment[] } {
	const monthYear = fmt(locale, { month: 'short', year: 'numeric' });
	const month = fmt(locale, { month: 'short' });
	const text = (f: Intl.DateTimeFormat) => (d: number) => f.format(new Date(d * DAY_MS));
	const year = (d: number) => String(ymd(d).y);
	const yearEnd = (d: number) => monthStart(ymd(d).y + 1, 0);
	const monthEnd = (d: number) => unitEnd('month', d);
	if (zoom === 'month') return { top: cut(from, to, yearEnd, year), bottom: cut(from, to, monthEnd, text(month)) };
	if (zoom === 'quarter') return { top: cut(from, to, yearEnd, year), bottom: cut(from, to, (d) => unitEnd('quarter', d), (d) => `Q${Math.floor(ymd(d).m / 3) + 1}`) };
	const top = cut(from, to, monthEnd, text(monthYear));
	if (zoom === 'day') return { top, bottom: cut(from, to, (d) => d + 1, (d) => String(ymd(d).d)) };
	return { top, bottom: cut(from, to, (d) => unitEnd('week', d, weekStart), (d) => String(ymd(d).d)) };
}

/** Runs of weekend days in `[from, to)`: a Saturday and its Sunday are one run. */
export function weekendRuns(from: number, to: number): { start: number; end: number }[] {
	const out: { start: number; end: number }[] = [];
	for (let d = from; d < to; d++) {
		if (!isWeekend(d)) continue;
		const e = Math.min(d + (weekday(d) === 6 ? 2 : 1), to);
		out.push({ start: d, end: e });
		d = e - 1;
	}
	return out;
}

export interface GanttRow {
	task: GanttTask;
	id: string;
	/** Nesting level, 0 for a top-level task. */
	depth: number;
	/** Index among the visible rows, -1 for a task hidden under a collapsed summary. */
	index: number;
	/** First and last day (inclusive), rolled up for a summary. */
	start: number;
	end: number;
	/** 0 to 100, rolled up (weighted by duration) for a summary. */
	progress: number;
	summary: boolean;
	milestone: boolean;
	expanded: boolean;
	parent?: string;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * The task tree as rows. `rows` are the visible ones in display order (a collapsed summary hides its descendants); `all` has every task by id.
 * A task with an unknown, self or circular parent is a top-level task; one with an invalid date is left out.
 */
export function buildRows(tasks: GanttTask[], collapsed: ReadonlySet<string> = new Set()): { rows: GanttRow[]; all: Map<string, GanttRow> } {
	const byId = new Map<string, GanttTask>();
	for (const t of tasks) if (!byId.has(t.id) && !Number.isNaN(toDay(t.start)) && (t.milestone || !Number.isNaN(toDay(t.end)))) byId.set(t.id, t);
	const parentOf = (t: GanttTask): string | undefined => {
		const p = t.parent;
		if (p === undefined || !byId.has(p)) return undefined;
		// walk up: reaching the task again is a cycle, which makes it a top-level task
		let a: string | undefined = p;
		for (let i = 0; a !== undefined && i <= byId.size; i++) {
			if (a === t.id) return undefined;
			a = byId.get(a)?.parent;
		}
		return a === undefined ? p : undefined;
	};
	const kids = new Map<string | undefined, GanttTask[]>();
	for (const t of byId.values()) {
		const p = parentOf(t);
		(kids.get(p) ?? kids.set(p, []).get(p)!).push(t);
	}
	const all = new Map<string, GanttRow>();
	const rows: GanttRow[] = [];
	const build = (t: GanttTask, depth: number, shown: boolean): GanttRow => {
		const children = kids.get(t.id) ?? [];
		const summary = children.length > 0;
		const expanded = summary && !collapsed.has(t.id);
		const row: GanttRow = { task: t, id: t.id, depth, index: -1, start: 0, end: 0, progress: 0, summary, milestone: !!t.milestone && !summary, expanded, parent: parentOf(t) };
		all.set(t.id, row);
		if (shown) { row.index = rows.length; rows.push(row); }
		if (!summary) {
			row.start = toDay(t.start);
			row.end = row.milestone ? row.start : Math.max(row.start, toDay(t.end));
			row.progress = clamp(t.progress ?? 0, 0, 100);
			return row;
		}
		let lo = Infinity, hi = -Infinity, weight = 0, done = 0;
		for (const c of children) {
			const r = build(c, depth + 1, shown && expanded);
			lo = Math.min(lo, r.start);
			hi = Math.max(hi, r.end);
			const w = r.end - r.start + 1;
			weight += w;
			done += w * r.progress;
		}
		row.start = lo;
		row.end = hi;
		row.progress = Math.round(done / weight);
		return row;
	};
	for (const t of kids.get(undefined) ?? []) build(t, 0, true);
	return { rows, all };
}

/** The visible row that stands for `id`: itself, or the collapsed summary that hides it. */
export function anchorRow(all: Map<string, GanttRow>, id: string): GanttRow | undefined {
	let r = all.get(id);
	while (r && r.index < 0) r = r.parent === undefined ? undefined : all.get(r.parent);
	return r;
}

/** The days `[from, to)` the chart shows: every task, a unit of padding each side, aligned to the zoom unit. `fallback` is the day shown when there are no tasks. */
export function visibleRange(rows: Iterable<GanttRow>, zoom: GanttZoom, weekStart: number, fallback: number): { from: number; to: number } {
	let lo = Infinity, hi = -Infinity;
	for (const r of rows) { lo = Math.min(lo, r.start); hi = Math.max(hi, r.end); }
	if (lo === Infinity) { lo = fallback; hi = fallback; }
	const from = unitStart(zoom, unitStart(zoom, lo, weekStart) - 1, weekStart);
	const to = unitEnd(zoom, unitEnd(zoom, hi, weekStart), weekStart);
	return { from, to };
}

/** Whole days a drag of `dx` pixels moves, snapped to `snap` days. */
export function snapDelta(dx: number, dayPx: number, snap: number): number {
	return Math.round(dx / dayPx / snap) * snap || 0;
}

/** Progress (0 to 100) at the fraction `frac` of a bar's width, snapped to 5%. */
export const snapProgress = (frac: number): number => clamp(Math.round(frac * 20) * 5, 0, 100);

export type GanttDragKind = 'move' | 'start' | 'end';

/** New first and last days after moving a bar, or one of its ends, by `delta` days; a bar is never shorter than one day. */
export function dragDays(kind: GanttDragKind, start: number, end: number, delta: number): { start: number; end: number } {
	if (kind === 'move') return { start: start + delta, end: end + delta };
	if (kind === 'start') return { start: Math.min(end, start + delta), end };
	return { start, end: Math.max(start, end + delta) };
}

export interface BarBox { left: number; right: number; y: number }
type P = [number, number];

/** The orthogonal route of a dependency arrow from the predecessor's bar `a` to the successor's bar `b`; `gap` is the stub left outside a bar. */
export function dependencyPoints(type: GanttDependencyType, a: BarBox, b: BarBox, rowH: number, gap = 8): P[] {
	const fromEnd = type[0] === 'F', toStart = type[1] === 'S';
	const sx = fromEnd ? a.right : a.left, tx = toStart ? b.left : b.right;
	const out = fromEnd ? 1 : -1, into = toStart ? -1 : 1;
	const p1: P = [sx + out * gap, a.y], p3: P = [tx + into * gap, b.y];
	if (out === 1 && into === -1 && p1[0] <= p3[0]) return [[sx, a.y], p1, [p1[0], b.y], [tx, b.y]];
	const mid = a.y + (b.y >= a.y ? rowH / 2 : -rowH / 2);
	return [[sx, a.y], p1, [p1[0], mid], [p3[0], mid], p3, [tx, b.y]];
}

export const pointsToPath = (pts: P[]): string => pts.map((p, i) => `${i ? 'L' : 'M'}${Math.round(p[0] * 10) / 10} ${Math.round(p[1] * 10) / 10}`).join(' ');

const need = (type: GanttDependencyType, pred: { start: number; end: number }, s: { start: number; end: number }): number => {
	switch (type) {
		case 'SS': return pred.start - s.start;
		case 'FF': return pred.end - s.end;
		case 'SF': return pred.start - s.end;
		default: return pred.end + 1 - s.start;
	}
};

/**
 * What auto-scheduling does: every task that starts or finishes too early for its dependencies is moved later, keeping its length,
 * and so on down the chain. Nothing is ever pulled earlier, and summaries are left alone (they follow their children). Returns the patch of each task that moved.
 * It stops after as many passes as there are tasks, so a circular dependency does not loop.
 */
export function reschedule(tasks: GanttTask[]): Map<string, { start: string; end: string }> {
	const moved = new Map<string, number>();
	const { all } = buildRows(tasks);
	const cur = (id: string) => {
		const r = all.get(id)!;
		const m = moved.get(id) ?? 0;
		return { start: r.start + m, end: r.end + m };
	};
	for (let pass = 0; pass <= all.size; pass++) {
		let again = false;
		for (const r of all.values()) {
			if (r.summary) continue;
			let shift = 0;
			for (const d of r.task.dependencies ?? []) {
				const p = all.get(d.id);
				if (!p || p.id === r.id) continue;
				// a summary predecessor's dates follow its (possibly moved) children
				const pd = p.summary ? rolled(all, p.id, cur) : cur(p.id);
				shift = Math.max(shift, need(d.type ?? 'FS', pd, cur(r.id)));
			}
			if (shift > 0) { moved.set(r.id, (moved.get(r.id) ?? 0) + shift); again = true; }
		}
		if (!again) break;
	}
	const out = new Map<string, { start: string; end: string }>();
	for (const [id, m] of moved) { const c = cur(id); out.set(id, { start: fromDay(c.start), end: fromDay(c.end) }); }
	return out;
}

function rolled(all: Map<string, GanttRow>, id: string, cur: (id: string) => { start: number; end: number }): { start: number; end: number } {
	let lo = Infinity, hi = -Infinity;
	for (const r of all.values()) {
		if (r.parent !== id) continue;
		const c = r.summary ? rolled(all, r.id, cur) : cur(r.id);
		lo = Math.min(lo, c.start);
		hi = Math.max(hi, c.end);
	}
	return { start: lo, end: hi };
}

/** Length in days, both ends included (0 for a milestone). */
export const durationDays = (row: Pick<GanttRow, 'start' | 'end' | 'milestone'>): number => (row.milestone ? 0 : row.end - row.start + 1);

/** The English sentences of `describeTask`; GanttChart passes its own (translated) pair in, so `labels`, `setLabels` and `configureLabels` all reach it. */
export const GANTT_DEFAULTS = {
	/** What a screen reader gets for a milestone; `date` is `YYYY-MM-DD`. */
	milestone: (name: string, date: string): string => `${name}: milestone on ${date}`,
	/** What a screen reader gets for a task; the dates are `YYYY-MM-DD`, `days` is its length. */
	task: (name: string, start: string, end: string, days: number, progress: number): string => `${name}: ${start} to ${end}, ${days} ${days === 1 ? 'day' : 'days'}, ${progress}% complete`
};
export type GanttDescribe = Pick<typeof GANTT_DEFAULTS, 'milestone' | 'task'>;

/** The sentence a screen reader gets after a task changes. `say` replaces the English sentences (the app-wide `configureLabels({ GanttChart: { milestone, task } })` applies without it). */
export function describeTask(
	name: string,
	row: Pick<GanttRow, 'start' | 'end' | 'milestone' | 'progress'>,
	say: GanttDescribe = { milestone: labelFor('GanttChart', 'milestoneOn', GANTT_DEFAULTS.milestone), task: labelFor('GanttChart', 'taskSummary', GANTT_DEFAULTS.task) }
): string {
	if (row.milestone) return say.milestone(name, fromDay(row.start));
	return say.task(name, fromDay(row.start), fromDay(row.end), durationDays(row), row.progress);
}
