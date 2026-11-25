<script lang="ts">
	import { EventCalendar, type CalendarEvent } from '#lib';
	import { fn } from './kit';
	import { today } from '#lib/date.js';

	let { view = 'month', date = '2026-03-11', weekStart = 0, locale = 'en-US', editable = true, hour12 = undefined, custom = false, veto = false, crowded = false, hours = false, withToday = false, labels = undefined, unnamed = false }: { unnamed?: boolean;
		view?: 'month' | 'week' | 'agenda'; date?: string; weekStart?: number; locale?: string; editable?: boolean; hour12?: boolean; custom?: boolean; veto?: boolean; crowded?: boolean; hours?: boolean; withToday?: boolean; labels?: any;
	} = $props();

	// 2026-03-01 is a Sunday; the 11th a Wednesday
	// svelte-ignore state_referenced_locally
	let events = $state<CalendarEvent[]>([
		{ id: 'standup', title: 'Standup', start: '2026-03-11T09:00', end: '2026-03-11T09:30' },
		{ id: 'review', title: 'Review', start: '2026-03-11T09:15', end: '2026-03-11T10:15', color: 'success' },
		{ id: 'lunch', title: 'Lunch', start: '2026-03-11T09:20', end: '2026-03-11T11:00', color: 'warning' },
		{ id: 'holiday', title: 'Holiday', start: '2026-03-11', allDay: true, color: 'danger' },
		{ id: 'workshop', title: 'Workshop', start: '2026-03-12T14:00', end: '2026-03-12T16:00', color: 'accent' },
		{ id: 'night', title: 'Night shift', start: '2026-03-13T22:00', end: '2026-03-14T02:00', color: 'secondary' },
		{ id: 'offsite', title: 'Offsite', start: '2026-03-16', end: '2026-03-18', allDay: true },
		{ id: 'quick', title: 'Quick sync', start: '2026-03-19T08:00' },
		...(withToday ? [{ id: 'now', title: 'Today event', start: `${today()}T10:00` }, { id: 'nowall', title: 'Today all-day', start: today(), allDay: true }] : []),
		...(crowded ? ['a', 'b', 'c', 'd', 'e'].map((x, i) => ({ id: `x${x}`, title: `Crowd ${x}`, start: `2026-03-20T${String(8 + i).padStart(2, '0')}:00` })) : [])
	]);
	// svelte-ignore state_referenced_locally
	let current = $state(withToday ? today() : date);
	// svelte-ignore state_referenced_locally
	let shown = $state(view);
	const log = fn('change'), picked = fn('select');
	const dump = $derived(events.map((e) => `${e.id}=${e.start}${e.end ? '/' + e.end : ''}`).join(' '));
</script>

{#snippet content(e: CalendarEvent, v: string)}<span data-testid="ev-{e.id}">[{v}] {e.title}</span>{/snippet}

<EventCalendar
	bind:events bind:date={current} bind:view={shown} {weekStart} {locale} {editable} {hour12} {labels} label={unnamed ? undefined : 'Team'} data-testid="ec" maxPerDay={2}
	startHour={hours ? 8 : 0} endHour={hours ? 18 : 24} step={15}
	event={custom ? content : undefined}
	canChange={(next, _prev, type) => !(veto && (type === 'resize' || next.id === 'workshop'))}
	onchange={(c) => log(c.type, c.event.id, c.event.start, c.event.end)}
	onselect={(e) => picked(e.id)}
/>
<output data-testid="dump">{dump}</output>
<output data-testid="date">{current}</output>
<output data-testid="view">{shown}</output>
