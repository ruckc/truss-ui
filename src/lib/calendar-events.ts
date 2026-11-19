// Pure helpers behind EventCalendar: event spans, the overlap layout of a day, moving and resizing, and the week and agenda ranges.
// Dates are local ISO strings: `YYYY-MM-DD` for an all-day event (the end day is inclusive) and `YYYY-MM-DDTHH:MM` for a timed one.

import { addDays, parseISO, pad, toISO } from './date.js';

export type EventColor = 'primary' | 'secondary' | 'success' | 'warning' | 'danger' | 'accent';

export interface CalendarEvent {
	id: string;
	title: string;
	/** `YYYY-MM-DD` (all-day) or `YYYY-MM-DDTHH:MM`. */
	start: string;
	/** Same format as `start`. An all-day event's end day is inclusive; a timed event's end is exclusive. Default: the start day, or an hour after the start. */
	end?: string;
	allDay?: boolean;
	color?: EventColor;
}

/** Minutes of a timed event with no `end`. */
export const DEFAULT_MINUTES = 60;

export const dayOf = (s: string) => s.slice(0, 10);
/** Minutes since midnight of a `YYYY-MM-DDTHH:MM` string. */
export const minuteOf = (s: string) => +s.slice(11, 13) * 60 + +s.slice(14, 16);

/** `YYYY-MM-DDTHH:MM` plus `n` minutes (negative goes back), crossing midnight. */
export function addMinutes(dt: string, n: number): string {
	const d = parseISO(dayOf(dt))!;
	d.setMinutes(minuteOf(dt) + n);
	return `${toISO(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Whole days from `a` to `b` (both ISO dates). */
export const daysBetween = (a: string, b: string) => Math.round((parseISO(b)!.getTime() - parseISO(a)!.getTime()) / 864e5);

/** The event's end in its own format (all-day: the last day; timed: the exclusive end time). */
export const endOf = (e: CalendarEvent) => e.end ?? (e.allDay ? dayOf(e.start) : addMinutes(e.start, DEFAULT_MINUTES));

/** Does the event cover any part of the day `iso`? A timed event ending exactly at midnight does not cover the next day. */
export function spansDay(e: CalendarEvent, iso: string): boolean {
	const s = dayOf(e.start), end = endOf(e), d = dayOf(end);
	if (iso < s || iso > d) return false;
	return e.allDay || iso !== d || iso === s || minuteOf(end) > 0;
}

/** The events that cover `iso`: all-day (and any whole-day span) first, then by start time and title. */
export function eventsOnDay(events: CalendarEvent[], iso: string): CalendarEvent[] {
	return events.filter((e) => spansDay(e, iso)).sort((a, b) => Number(!!b.allDay) - Number(!!a.allDay) || a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

/** The part of a timed event on `iso`, in minutes since midnight (at least `min` long so a zero-length event is visible). */
export function daySegment(e: CalendarEvent, iso: string, min = 15): { from: number; to: number } {
	const end = endOf(e);
	const from = iso === dayOf(e.start) ? minuteOf(e.start) : 0;
	const to = iso === dayOf(end) ? minuteOf(end) : 1440;
	return { from, to: Math.min(1440, Math.max(to, from + min)) };
}

export interface Placed { id: string; from: number; to: number; /** The event's column inside its cluster of overlapping events. */ col: number; /** The number of columns of that cluster. */ cols: number }

/**
 * The overlap layout of one day: events that overlap (directly or through others) form a cluster; each takes the first column free at its start
 * and all share the cluster's column count, so they sit side by side without covering each other.
 */
export function layoutDay(segs: { id: string; from: number; to: number }[]): Placed[] {
	const sorted = segs.slice().sort((a, b) => a.from - b.from || b.to - a.to || a.id.localeCompare(b.id));
	const out: Placed[] = [];
	let cluster: Placed[] = [], ends: number[] = [], reach = -1;
	const flush = () => { for (const p of cluster) p.cols = ends.length; out.push(...cluster); cluster = []; ends = []; };
	for (const s of sorted) {
		if (s.from >= reach) flush();
		let col = ends.findIndex((x) => x <= s.from);
		if (col < 0) col = ends.length;
		ends[col] = s.to;
		reach = cluster.length ? Math.max(reach, s.to) : s.to;
		cluster.push({ ...s, col, cols: 1 });
	}
	flush();
	return out;
}

/** Move an event by whole days and minutes (an all-day event only moves by days). */
export function shiftEvent(e: CalendarEvent, days: number, minutes = 0): CalendarEvent {
	const shift = (s: string) => (e.allDay ? toISO(addDays(parseISO(s)!, days)) : addMinutes(s, days * 1440 + minutes));
	return { ...e, start: shift(e.start), end: shift(endOf(e)) };
}

/** Move the end of a timed event by `minutes`, keeping it at least `min` after the start. All-day events are not resized this way. */
export function resizeEvent(e: CalendarEvent, minutes: number, min = 15): CalendarEvent {
	const end = addMinutes(endOf(e), minutes);
	const least = addMinutes(e.start, min);
	return { ...e, end: end < least ? least : end };
}

/** Round `minutes` to the nearest multiple of `step`. */
export const snap = (minutes: number, step: number) => Math.round(minutes / step) * step;

/** The minute of the day at pixel `y` of a column that starts at `top`, rows `hourHeight` tall, the first at `startHour`; snapped to `step` and kept inside the day. */
export function minuteAt(y: number, top: number, hourHeight: number, startHour: number, step: number): number {
	return Math.max(0, Math.min(1440 - step, snap(startHour * 60 + ((y - top) / hourHeight) * 60, step)));
}

/** The seven days of the week that contains `iso`, starting on `weekStart` (0 = Sunday). */
export function weekOf(iso: string, weekStart = 0): string[] {
	const d = parseISO(iso)!;
	const start = addDays(d, -((d.getDay() - weekStart + 7) % 7));
	return Array.from({ length: 7 }, (_, i) => toISO(addDays(start, i)));
}

/** The days of the month of `iso` that have events, each with its events (see `eventsOnDay`). */
export function agendaDays(events: CalendarEvent[], iso: string): { day: string; events: CalendarEvent[] }[] {
	const [y, m] = [+iso.slice(0, 4), +iso.slice(5, 7)];
	const n = new Date(y, m, 0).getDate();
	const out: { day: string; events: CalendarEvent[] }[] = [];
	for (let d = 1; d <= n; d++) {
		const day = `${iso.slice(0, 7)}-${pad(d)}`;
		const list = eventsOnDay(events, day);
		if (list.length) out.push({ day, events: list });
	}
	return out;
}
