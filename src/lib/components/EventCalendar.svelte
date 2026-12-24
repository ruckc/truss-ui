<script module lang="ts">
	export type EventCalendarLabels = {
		/** Accessible name of the calendar (when `label` is not given). */
		calendar: string;
		/** Button to the previous week (week view). */
		previousWeek: string;
		/** Button to the previous month. */
		previousMonth: string;
		/** Button to the next week (week view). */
		nextWeek: string;
		/** Button to the next month. */
		nextMonth: string;
		/** Button that jumps to today. */
		today: string;
		/** Accessible name of the view switcher. */
		view: string;
		/** View switcher: the month grid. */
		month: string;
		/** View switcher: the week grid. */
		week: string;
		/** View switcher: the agenda list. */
		agenda: string;
		/** The word for an event that lasts the whole day: the all-day row heading of the week view and in the move announcements. */
		allDay: string;
		/** Heading of an all-day event in the agenda. */
		agendaAllDay: string;
		/** Accessible name of a day's all-day cell; `day` is the full date. */
		allDayOf: (day: string) => string;
		/** Accessible name of a day's timed column; `day` is the full date. */
		schedule: (day: string) => string;
		/** The time span of an event in announcements; the times are already formatted. */
		range: (from: string, to: string) => string;
		/** The time span of an event in the agenda. */
		agendaRange: (from: string, to: string) => string;
		/** Text of the "+N more" button of a crowded day. */
		more: (n: number) => string;
		/** Screen-reader suffix of the "+N more" button; keep the leading space. */
		moreOn: (day: string) => string;
		/** Text of an empty agenda. */
		noEvents: string;
		/** Announcement after an event moved; `day` and `when` are already formatted. */
		moved: (title: string, day: string, when: string) => string;
		/** Announcement after an event was resized. */
		resized: (title: string, day: string, when: string) => string;
		/** Announcement after a pointer drag was cancelled. */
		moveCancelled: string;
	};
	const DEFAULTS: EventCalendarLabels = {
		calendar: 'Calendar',
		previousWeek: 'Previous week',
		previousMonth: 'Previous month',
		nextWeek: 'Next week',
		nextMonth: 'Next month',
		today: 'Today',
		view: 'View',
		month: 'Month',
		week: 'Week',
		agenda: 'Agenda',
		allDay: 'all day',
		agendaAllDay: 'All day',
		allDayOf: (day) => `All day, ${day}`,
		schedule: (day) => `${day}, schedule`,
		range: (from, to) => `${from} to ${to}`,
		agendaRange: (from, to) => `${from} – ${to}`,
		more: (n) => `+${n} more`,
		moreOn: (day) => ` on ${day}`,
		noEvents: 'No events this month.',
		moved: (title, day, when) => `${title} moved to ${day}, ${when}`,
		resized: (title, day, when) => `${title} resized to ${day}, ${when}`,
		moveCancelled: 'Move cancelled'
	};
</script>

<script lang="ts">
	import { cssvars, csstext } from '../cssvars.js';
	import SsrStyle from './SsrStyle.svelte';
	import { tick, type Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import Button from './Button.svelte';
	import { useLabels } from '../labels.js';
	import SegmentedControl from './SegmentedControl.svelte';
	import { startDrag } from '../drag.js';
	import { announce, registerDropZone, startPayloadDrag, type DropHit } from '../dnd.js';
	import { addDays, addMonths, monthGrid, parseISO, toISO, today } from '../date.js';
	import {
		agendaDays, dayOf, daySegment, daysBetween, endOf, eventsOnDay, layoutDay, minuteAt, minuteOf, resizeEvent, shiftEvent, snap, spansDay, weekOf,
		type CalendarEvent
	} from '../calendar-events.js';

	type View = 'month' | 'week' | 'agenda';
	type ChangeType = 'move' | 'resize';
	type Change = { event: CalendarEvent; previous: CalendarEvent; type: ChangeType };

	/**
	 * A schedule of events in a month grid, a week with a time axis, or an agenda list. It is distinct from `Calendar`, the date picker.
	 *
	 * Events are `{ id, title, start, end?, allDay?, color? }` with local ISO strings: `YYYY-MM-DD` for an all-day event (its end day is inclusive) and `YYYY-MM-DDTHH:MM` for a timed one.
	 * Overlapping events in the week view sit side by side. With `editable`, drag an event to move it (to another day, and in the week view to another time) or drag the bottom edge of a timed event to resize it;
	 * the data is bindable and `onchange` reports every move and resize. `date` is the focused day (bindable) and `view` the current view (bindable).
	 *
	 * Keyboard: Tab reaches the day buttons (one tab stop) and then the events of the focused day. On a day button the arrows move the day, Home / End go to the start / end of the week and Page Up / Page Down
	 * to the previous / next month (week view: week). On an event, Alt+Arrow moves it (Left / Right by a day; Up / Down by a week in the month view, by `step` minutes in the week view) and Alt+Shift+Up / Down resizes a timed event. Moves are announced.
	 * Pass `date` for a render that is identical on the server and in the browser (the default is today).
	 */
	let {
		events = $bindable([]),
		view = $bindable('month'),
		date = $bindable(today()),
		weekStart = 0,
		locale = 'en-US',
		hour12,
		startHour = 0,
		endHour = 24,
		hourHeight = 44,
		step = 15,
		maxPerDay = 3,
		editable = true,
		event: eventContent,
		canChange,
		onchange,
		onselect,
		label,
		labels,
		class: klass = '',
		...rest
	}: {
		/** The events. Bindable: a move or resize replaces the changed event. */
		events?: CalendarEvent[];
		/** Which view shows. Bindable. */
		view?: View;
		/** The focused day, `YYYY-MM-DD`; the view shows the month or week that contains it. Bindable. */
		date?: string;
		/** First day of the week: 0 = Sunday ... 6 = Saturday. */
		weekStart?: number;
		/** Locale of the month, weekday and time labels. */
		locale?: string;
		/** Force a 12 or 24 hour clock; by default the locale's. */
		hour12?: boolean;
		/** First hour the week view shows (0-23). */
		startHour?: number;
		/** The hour the week view ends at (1-24). */
		endHour?: number;
		/** Pixels per hour in the week view. */
		hourHeight?: number;
		/** Minutes a move or resize snaps to in the week view. */
		step?: number;
		/** Events a month cell shows before "+N more". */
		maxPerDay?: number;
		/** Allow dragging and Alt+Arrow to move and resize events. */
		editable?: boolean;
		/** Replaces an event's text in every view. */
		event?: Snippet<[event: CalendarEvent, view: View]>;
		/** Return `false` to refuse a move or resize. Called while the pointer moves, so keep it cheap and free of side effects. */
		canChange?: (event: CalendarEvent, previous: CalendarEvent, type: ChangeType) => boolean;
		/** An event was moved or resized; `events` already holds the result. */
		onchange?: (change: Change) => void;
		/** An event was activated (click, Enter or Space). */
		onselect?: (event: CalendarEvent) => void;
		/** The calendar's accessible name. */
		label?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<EventCalendarLabels>;
		class?: string;
	} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class' | 'onkeydown' | 'onpointerdown' | 'onselect' | 'onchange'> = $props();

	const L = useLabels('EventCalendar', DEFAULTS, () => labels);
	const me = {};
	const uid = $props.id();
	let root = $state<HTMLDivElement>();
	let todayIso = $state(''); // set after mount, so the server and the first client render agree
	let grabbed: { id: string; day: string; grab: number } | null = null;
	let over = $state<{ next: CalendarEvent } | null>(null);
	let resizing = $state<{ id: string; next: CalendarEvent } | null>(null);
	let dragId = $state<string | null>(null);
	let stop: (() => void) | undefined;
	$effect(() => { todayIso = today(); });
	$effect(() => () => stop?.());

	const cur = $derived(parseISO(date) ?? new Date());
	const iso = $derived(toISO(cur));
	const days = $derived(weekOf(iso, weekStart));
	const weeks = $derived(monthGrid(cur.getFullYear(), cur.getMonth(), weekStart));
	const hours = $derived(Array.from({ length: Math.max(0, endHour - startHour) }, (_, i) => startHour + i));
	const timeFmt = $derived(new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hour12 }));
	const dayFmt = $derived(new Intl.DateTimeFormat(locale, { dateStyle: 'full' }));
	const wdFmt = $derived(new Intl.DateTimeFormat(locale, { weekday: 'short' }));
	const aheadFmt = $derived(new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric' }));
	const title = $derived(
		view === 'week'
			? new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).formatRange(parseISO(days[0])!, parseISO(days[6])!)
			: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(cur)
	);
	const weekdays = $derived(Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(2023, 0, 1 + ((weekStart + i) % 7)))));
	const agenda = $derived(view === 'agenda' ? agendaDays(events, iso) : []);

	const clock = (dt: string) => timeFmt.format(new Date(2000, 0, 1, 0, minuteOf(dt)));
	const when = (e: CalendarEvent) => (e.allDay ? L.allDay : L.range(clock(e.start), clock(endOf(e))));
	const day = (d: string) => dayFmt.format(parseISO(d)!);
	const byId = (id: string) => events.find((e) => e.id === id)!;
	const shown = (e: CalendarEvent) => (resizing?.id === e.id ? resizing.next : e);
	const spansDayOf = (e: CalendarEvent, d: string) => spansDay(e, d);
	const tabbable = (e: CalendarEvent) => view === 'agenda' || spansDay(e, iso);

	// ---------- navigation
	function go(next: string, focus = false) {
		date = next;
		if (focus) tick().then(() => root?.querySelector<HTMLElement>(`[data-focus-day="${next}"]`)?.focus());
	}
	function period(n: number) {
		go(toISO(view === 'week' ? addDays(cur, 7 * n) : addMonths(cur, n)));
	}

	// ---------- applying a change
	function apply(next: CalendarEvent, previous: CalendarEvent, type: ChangeType) {
		events = events.map((e) => (e.id === previous.id ? next : e));
		onchange?.({ event: next, previous, type });
		announce((type === 'move' ? L.moved : L.resized)(next.title, day(dayOf(next.start)), when(next)));
	}
	const allowed = (next: CalendarEvent, previous: CalendarEvent, type: ChangeType) => canChange?.(next, previous, type) !== false;

	// ---------- pointer: move (shared drag-and-drop module) and resize
	function onDown(e: PointerEvent) {
		const t = e.target as Element;
		const btn = t.closest<HTMLElement>('button[data-ev]');
		if (!editable || !btn || view === 'agenda') return;
		const ev = byId(btn.dataset.ev!);
		const cell = btn.closest<HTMLElement>('[data-day]')!;
		if (t.closest('.rs')) { startResize(e, ev, cell.dataset.day!, t.closest<HTMLElement>('.rs')!); return; }
		const col = btn.closest<HTMLElement>('[data-timed]');
		const seg = col && !ev.allDay ? daySegment(ev, cell.dataset.day!) : null;
		const grab = seg ? minuteAt(e.clientY, col!.getBoundingClientRect().top, hourHeight, startHour, 1) - seg.from : 0;
		grabbed = { id: ev.id, day: cell.dataset.day!, grab };
		stop?.();
		stop = startPayloadDrag(e, {
			source: me,
			target: btn,
			payload: () => ({ type: 'truss/calendar-event', items: [ev], label: ev.title }),
			onstart: () => (dragId = ev.id),
			onend: (_, cancelled) => { stop = undefined; grabbed = null; dragId = null; over = null; if (cancelled) announce(L.moveCancelled); }
		});
	}
	function startResize(e: PointerEvent, ev: CalendarEvent, dayIso: string, handle: HTMLElement) {
		const limit = `${toISO(addDays(parseISO(dayIso)!, 1))}T00:00`;
		const plan = (dy: number) => {
			let next = resizeEvent(ev, snap((dy / hourHeight) * 60, step), step);
			if (next.end! > limit) next = { ...next, end: limit };
			return next;
		};
		stop?.();
		stop = startDrag(e, {
			threshold: 3,
			cursor: 'ns-resize',
			target: handle,
			move: (_, _dx, dy) => (resizing = { id: ev.id, next: plan(dy) }),
			end: (e2, cancelled) => {
				stop = undefined;
				const next = resizing?.next;
				resizing = null;
				if (cancelled || !next || next.end === endOf(ev) || !allowed(next, ev, 'resize')) return;
				apply(next, ev, 'resize');
			}
		});
	}
	$effect(() => {
		const el = root;
		if (!el || !editable) return;
		return registerDropZone({
			el,
			hit(_x, y, under, _payload, source): (DropHit & { next: CalendarEvent }) | null {
				const cell = under.closest<HTMLElement>('[data-day]');
				if (source !== me || !grabbed || !cell || !el.contains(cell)) return null;
				const ev = byId(grabbed.id);
				const timed = cell.dataset.timed != null;
				if ((timed && ev.allDay) || (cell.dataset.allday != null && !ev.allDay)) return null;
				const d = daysBetween(grabbed.day, cell.dataset.day!);
				const seg = timed ? daySegment(ev, grabbed.day) : null;
				const to = timed ? minuteAt(y - (grabbed.grab / 60) * hourHeight, cell.getBoundingClientRect().top, hourHeight, startHour, step) : 0;
				const next = shiftEvent(ev, d, seg ? to - seg.from : 0);
				return next.start === ev.start || !allowed(next, ev, 'move') ? null : { key: next.start, next };
			},
			indicate: (h) => (over = h ? { next: h.next } : null),
			drop: (_p, h) => apply(h.next, byId(grabbed!.id), 'move')
		});
	});

	// ---------- keyboard
	function onKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (e.altKey && e.ctrlKey) return;
		const btn = t.closest<HTMLElement>('button[data-ev]');
		const k = e.key;
		if (btn) {
			const ev = byId(btn.dataset.ev!);
			const left = k === 'ArrowLeft', right = k === 'ArrowRight', up = k === 'ArrowUp', down = k === 'ArrowDown';
			if (!editable || !e.altKey || !(left || right || up || down)) return;
			e.preventDefault();
			let next: CalendarEvent;
			if (e.shiftKey) {
				if (!(up || down) || ev.allDay) return;
				next = resizeEvent(ev, (down ? 1 : -1) * step, step);
			} else if (left || right) next = shiftEvent(ev, left ? -1 : 1);
			else next = view === 'week' && !ev.allDay ? shiftEvent(ev, 0, (down ? 1 : -1) * step) : shiftEvent(ev, down ? 7 : -7);
			if (next.start === ev.start && next.end === endOf(ev) || !allowed(next, ev, e.shiftKey ? 'resize' : 'move')) return;
			apply(next, ev, e.shiftKey ? 'resize' : 'move');
			// keep focus on the event, or on its day (or the focused day) when it is now out of view or hidden behind "+N more"
			tick().then(() => [`button[data-ev="${CSS.escape(ev.id)}"]`, `[data-focus-day="${dayOf(next.start)}"]`, `[data-focus-day="${iso}"]`].map((q) => root?.querySelector<HTMLElement>(q)).find(Boolean)?.focus());
			return;
		}
		if (!t.matches('[data-focus-day]') || e.altKey || e.ctrlKey || e.metaKey) return;
		const d = parseISO(t.dataset.focusDay!)!;
		const off = (d.getDay() - weekStart + 7) % 7;
		const step1: Record<string, Date> = {
			ArrowLeft: addDays(d, -1), ArrowRight: addDays(d, 1), ArrowUp: addDays(d, -7), ArrowDown: addDays(d, 7), Home: addDays(d, -off), End: addDays(d, 6 - off),
			PageUp: view === 'week' ? addDays(d, -7) : addMonths(d, e.shiftKey ? -12 : -1), PageDown: view === 'week' ? addDays(d, 7) : addMonths(d, e.shiftKey ? 12 : 1)
		};
		if (!(k in step1)) return;
		e.preventDefault();
		go(toISO(step1[k]), true);
	}

	const eventStyle = (p: { from: number; to: number; col: number; cols: number }) =>
		`top:${((p.from - startHour * 60) / 60) * hourHeight}px;height:${Math.max(10, ((p.to - p.from) / 60) * hourHeight - 1)}px;inset-inline-start:${(p.col / p.cols) * 100}%;width:calc(${100 / p.cols}% - 2px)`;
	/** The timed events of a day laid out in the visible hours: [event, placement]. */
	function placed(d: string) {
		const timed = eventsOnDay(events, d).filter((e) => !e.allDay).map(shown);
		const lo = startHour * 60, hi = endHour * 60;
		const segs = timed.map((e) => ({ id: e.id, ...daySegment(e, d) })).map((s) => ({ ...s, from: Math.max(s.from, lo), to: Math.min(s.to, hi) })).filter((s) => s.to > s.from);
		return layoutDay(segs).map((p) => [timed.find((e) => e.id === p.id)!, p] as const);
	}
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div {...rest} class="ec {klass}" role="group" aria-label={label ?? L.calendar} bind:this={root} onkeydown={onKey} onpointerdown={onDown} data-view={view} data-dragging={dragId != null}>
	<div class="bar">
		<div class="nav">
			<Button variant="minimal" intent="neutral" size="sm" icon="chevron-left" aria-label={view === 'week' ? L.previousWeek : L.previousMonth} onclick={() => period(-1)} />
			<Button variant="minimal" intent="neutral" size="sm" icon="chevron-right" aria-label={view === 'week' ? L.nextWeek : L.nextMonth} onclick={() => period(1)} />
			<Button variant="minimal" size="sm" onclick={() => go(today())}>{L.today}</Button>
		</div>
		<h2 class="title" aria-live="polite">{title}</h2>
		<SegmentedControl size="sm" label={L.view} bind:value={view} options={[{ value: 'month', label: L.month }, { value: 'week', label: L.week }, { value: 'agenda', label: L.agenda }]} />
	</div>

	{#snippet chip(e: CalendarEvent, extra: string)}
		{const ev = $derived(shown(e))}
		<button
			type="button" class="ev {extra}" data-ev={ev.id} data-color={ev.color ?? 'primary'} data-allday={!!ev.allDay} data-dragging={dragId === ev.id}
			tabindex={tabbable(ev) ? 0 : -1} aria-keyshortcuts={editable ? 'Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown' : undefined} onclick={() => onselect?.(ev)}
		>
			{#if eventContent}{@render eventContent(ev, view)}{:else}
				{#if !ev.allDay}<span class="t">{clock(ev.start)}</span>{/if}<span class="n">{ev.title}</span>
			{/if}
			{#if editable && view === 'week' && !ev.allDay}<!-- svelte-ignore a11y_no_static_element_interactions --><span class="rs" aria-hidden="true"></span>{/if}
		</button>
	{/snippet}

	{#if view === 'month'}
		<div class="scroll">
			<div class="month" role="grid" aria-label={title}>
				<div class="row" role="row">{#each weekdays as w (w)}<div class="dow" role="columnheader">{w}</div>{/each}</div>
				{#each weeks as week (week[0])}
					<div class="row" role="row">
						{#each week as d (d)}
							{const list = $derived(eventsOnDay(events, d))}
							{const extra = $derived(list.length - maxPerDay)}
							<div role="gridcell" class="cell" data-day={d} data-outside={d.slice(0, 7) !== iso.slice(0, 7)} data-today={d === todayIso} data-drop={!!over && spansDayOf(over.next, d)} aria-selected={d === iso}>
								<button type="button" class="num" data-focus-day={d} tabindex={d === iso ? 0 : -1} aria-label={day(d)} aria-current={d === todayIso ? 'date' : undefined} onclick={() => go(d)}>{+d.slice(8)}</button>
								<ul class="evs">
									{#each list.slice(0, maxPerDay) as e (e.id)}<li>{@render chip(e, 'in-month')}</li>{/each}
									{#if extra > 0}<li><button type="button" class="more" tabindex={d === iso ? 0 : -1} onclick={() => { date = d; view = 'week'; }}>{L.more(extra)}<span class="tr-visually-hidden">{L.moreOn(day(d))}</span></button></li>{/if}
								</ul>
							</div>
						{/each}
					</div>
				{/each}
			</div>
		</div>
	{:else if view === 'week'}
		<SsrStyle
			{uid}
			rules={{
				'': { '--hh': `${hourHeight}px`, '--days': 7 },
				...Object.fromEntries(days.flatMap((d) => [[` .timed[data-day='${d}']`, { height: `${hours.length * hourHeight}px` }], ...placed(d).map(([, p], k) => [` .timed[data-day='${d}'] > .slot:nth-child(${k + 1})`, eventStyle(p)])]))
			}}
		/>
		<div class="scroll">
			<div class="week" data-sv={uid} {@attach cssvars(() => ({ '--hh': `${hourHeight}px`, '--days': 7 }))}>
				<div class="wrow heads">
					<div class="gutter"></div>
					{#each days as d (d)}
						<button type="button" class="dayh" data-focus-day={d} data-today={d === todayIso} tabindex={d === iso ? 0 : -1} aria-label={day(d)} aria-current={d === todayIso ? 'date' : undefined} onclick={() => go(d)}>{wdFmt.format(parseISO(d)!)} {+d.slice(8)}</button>
					{/each}
				</div>
				<div class="wrow alldays">
					<div class="gutter" aria-hidden="true">{L.allDay}</div>
					{#each days as d (d)}
						<div class="allcell" role="group" aria-label={L.allDayOf(day(d))} data-day={d} data-allday data-drop={!!over && !!over.next.allDay && spansDayOf(over.next, d)}>
							{#each eventsOnDay(events, d).filter((e) => e.allDay) as e (e.id)}{@render chip(e, 'in-all')}{/each}
						</div>
					{/each}
				</div>
				<div class="wrow body">
					<div class="gutter" aria-hidden="true">{#each hours as h (h)}<div class="hour"><span>{timeFmt.format(new Date(2000, 0, 1, h))}</span></div>{/each}</div>
					{#each days as d (d)}
						<div class="timed" role="group" aria-label={L.schedule(day(d))} data-day={d} data-timed data-today={d === todayIso} {@attach cssvars(() => ({ height: `${hours.length * hourHeight}px` }))}>
							{#each placed(d) as [e, p] (e.id)}<div class="slot" {@attach csstext(() => eventStyle(p))}>{@render chip(e, 'in-week')}</div>{/each}
							{#if over && !over.next.allDay && spansDayOf(over.next, d)}
								{#each layoutDay([{ id: over.next.id, ...daySegment(over.next, d) }]) as g (g.id)}<div class="ghost" aria-hidden="true" {@attach csstext(() => eventStyle(g))}></div>{/each}
							{/if}
						</div>
					{/each}
				</div>
			</div>
		</div>
	{:else}
		<div class="agenda">
			{#each agenda as g (g.day)}
				<section aria-labelledby="{uid}-{g.day}" data-today={g.day === todayIso}>
					<h3 id="{uid}-{g.day}">{aheadFmt.format(parseISO(g.day)!)}</h3>
					<ul>{#each g.events as e (e.id)}<li>{@render chip(e, 'in-agenda')}<span class="when">{e.allDay ? L.agendaAllDay : L.agendaRange(clock(e.start), clock(endOf(e)))}</span></li>{/each}</ul>
				</section>
			{:else}
				<p class="none">{L.noEvents}</p>
			{/each}
		</div>
	{/if}
</div>

<style>
	.ec { display: flex; flex-direction: column; gap: var(--tr-space-3); font: var(--tr-text-md) var(--tr-font-sans); color: var(--tr-on-surface); }
	.bar { display: flex; align-items: center; flex-wrap: wrap; gap: var(--tr-space-3); }
	.nav { display: flex; align-items: center; gap: 2px; }
	.title { flex: 1; min-width: 8em; margin: 0; font-size: var(--tr-text-lg); font-weight: 700; }
	.scroll { overflow-x: auto; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface); }
	.month { min-width: 640px; }
	.row { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
	.dow { padding: 6px; text-align: center; font-size: var(--tr-text-xs); font-weight: 700; text-transform: uppercase; color: var(--tr-on-surface-variant); background: var(--tr-surface-container-low); border-block-end: 1px solid var(--tr-outline-variant); }
	.cell { min-height: 96px; padding: 4px; border-inline-end: 1px solid var(--tr-outline-variant); border-block-end: 1px solid var(--tr-outline-variant); min-width: 0; }
	.cell[data-outside='true'] { background: var(--tr-surface-container-low); color: var(--tr-on-surface-variant); }
	.cell[data-drop='true'], .allcell[data-drop='true'] { box-shadow: inset 0 0 0 2px var(--tr-primary); }
	.num, .dayh { border: 0; border-radius: var(--tr-radius-sm); background: none; color: inherit; font: inherit; font-variant-numeric: tabular-nums; cursor: pointer; }
	.num { min-width: 26px; height: 26px; padding: 0 4px; }
	.num:hover, .dayh:hover { background: var(--tr-surface-container-highest); }
	.cell[data-today='true'] .num, .dayh[data-today='true'] { background: var(--tr-primary); color: var(--tr-on-primary); font-weight: 700; }
	.num:focus-visible, .dayh:focus-visible, .ev:focus-visible, .more:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.evs { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
	.ev {
		position: relative; display: flex; align-items: baseline; gap: 4px; width: 100%; min-width: 0; padding: 1px 6px; border: 0; border-inline-start: 3px solid var(--c); border-radius: var(--tr-radius-sm); background: var(--bg); color: var(--fg);
		font: var(--tr-text-xs) var(--tr-font-sans); text-align: start; cursor: pointer; overflow: hidden; touch-action: none;
	}
	.ev[data-color='primary'] { --c: var(--tr-primary); --bg: var(--tr-primary-container); --fg: var(--tr-on-primary-container); }
	.ev[data-color='secondary'] { --c: var(--tr-secondary); --bg: var(--tr-secondary-container); --fg: var(--tr-on-secondary-container); }
	.ev[data-color='success'] { --c: var(--tr-success); --bg: var(--tr-success-container); --fg: var(--tr-on-success-container); }
	.ev[data-color='warning'] { --c: var(--tr-warning); --bg: var(--tr-warning-container); --fg: var(--tr-on-warning-container); }
	.ev[data-color='danger'] { --c: var(--tr-danger); --bg: var(--tr-danger-container); --fg: var(--tr-on-danger-container); }
	.ev[data-color='accent'] { --c: var(--tr-accent); --bg: var(--tr-accent-container); --fg: var(--tr-on-accent-container); }
	.ev[data-dragging='true'] { opacity: 0.45; }
	.ev .t { flex: none; font-variant-numeric: tabular-nums; opacity: 0.8; }
	.ev .n { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.more { border: 0; background: none; padding: 0 6px; color: var(--tr-primary-text, var(--tr-primary)); font: var(--tr-text-xs) var(--tr-font-sans); cursor: pointer; }
	.week { min-width: 720px; }
	.wrow { display: grid; grid-template-columns: 56px repeat(7, minmax(0, 1fr)); }
	.heads { background: var(--tr-surface-container-low); border-block-end: 1px solid var(--tr-outline-variant); }
	.dayh { margin: 4px; padding: 4px 0; font-size: var(--tr-text-sm); }
	.gutter { font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); text-align: end; padding-inline-end: 6px; }
	.alldays { border-block-end: 1px solid var(--tr-outline-variant); }
	.allcell { min-height: 28px; padding: 2px; display: flex; flex-direction: column; gap: 2px; border-inline-start: 1px solid var(--tr-outline-variant); }
	.alldays .gutter { align-self: center; }
	.body .gutter .hour { height: var(--hh); }
	.body .gutter .hour span { position: relative; inset-block-start: -0.6em; }
	.body .gutter .hour:first-child span { visibility: hidden; }
	.timed { position: relative; border-inline-start: 1px solid var(--tr-outline-variant); background-image: repeating-linear-gradient(to bottom, transparent 0, transparent calc(var(--hh) - 1px), var(--tr-outline-variant) calc(var(--hh) - 1px), var(--tr-outline-variant) var(--hh)); }
	.timed[data-today='true'] { background-color: color-mix(in srgb, var(--tr-primary-container) 25%, transparent); }
	.slot { position: absolute; }
	.slot .ev { height: 100%; align-items: flex-start; flex-wrap: wrap; padding-block: 2px; }
	.rs { position: absolute; inset-inline: 0; inset-block-end: 0; height: 6px; cursor: ns-resize; }
	.ghost { position: absolute; border: 2px dashed var(--tr-primary); border-radius: var(--tr-radius-sm); background: color-mix(in srgb, var(--tr-primary) 15%, transparent); pointer-events: none; }
	.agenda { display: flex; flex-direction: column; gap: var(--tr-space-4); }
	.agenda h3 { margin: 0 0 4px; font-size: var(--tr-text-sm); font-weight: 700; color: var(--tr-on-surface-variant); }
	.agenda section[data-today='true'] h3 { color: var(--tr-primary-text, var(--tr-primary)); }
	.agenda ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
	.agenda li { display: flex; align-items: center; gap: var(--tr-space-3); }
	.agenda .ev { flex: 1; padding: 6px 10px; font-size: var(--tr-text-sm); }
	.agenda .when { flex: none; font-size: var(--tr-text-xs); color: var(--tr-on-surface-variant); }
	.none { margin: 0; padding: var(--tr-space-4); text-align: center; color: var(--tr-on-surface-variant); }
	.ec[data-dragging='true'] .ev { cursor: grabbing; }
</style>
