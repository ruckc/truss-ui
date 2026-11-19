<script lang="ts">
	const usage = `<script lang="ts">
  import { EventCalendar, type CalendarEvent } from '@ruckc/truss-ui';

  let events = $state<CalendarEvent[]>([
    { id: '1', title: 'Standup', start: '2026-03-11T09:00', end: '2026-03-11T09:30' },
    { id: '2', title: 'Offsite', start: '2026-03-16', end: '2026-03-18', allDay: true, color: 'success' }
  ]);
  let view = $state<'month' | 'week' | 'agenda'>('week');
  let date = $state('2026-03-11');
<\/script>

<EventCalendar
  bind:events bind:view bind:date
  locale="de-DE" weekStart={1} step={15} startHour={7} endHour={20}
  onchange={({ event, previous, type }) => api.save(event)}     // type: 'move' | 'resize'
  onselect={(event) => open(event.id)}
  canChange={(next) => next.start >= '2026-01-01'}              // veto a move or resize
/>`;
</script>

<h2>Recipe: a team schedule</h2>
<p>
	Events are <code>{'{ id, title, start, end?, allDay?, color? }'}</code> with local ISO strings: <code>YYYY-MM-DD</code> for an all-day event (the end day is inclusive) and <code>YYYY-MM-DDTHH:MM</code> for a timed one
	(the end is exclusive; without one it lasts an hour). <code>events</code>, <code>view</code> and <code>date</code> are bindable. <code>Calendar</code> is the date picker; this component is the schedule.
	Pass <code>date</code> so the server and the browser render the same month (the default is today).
</p>
<pre><code>{usage}</code></pre>

<h2>Views</h2>
<ul>
	<li><b>Month:</b> a grid of days; each cell lists its events (<code>maxPerDay</code>, then "+N more" opens that week). Multi-day events appear on every day they cover.</li>
	<li><b>Week:</b> day headings, an all-day row and a time axis (<code>startHour</code>, <code>endHour</code>, <code>hourHeight</code>). Events that overlap sit side by side.</li>
	<li><b>Agenda:</b> the month's days that have events, each with its events and times.</li>
</ul>
<p>Month, weekday and time labels follow <code>locale</code>; <code>hour12</code> forces a 12 or 24 hour clock and <code>weekStart</code> sets the first day. The <code>event</code> snippet replaces an event's text.</p>

<h2>Editing</h2>
<ul>
	<li><b>Move:</b> drag an event to another day (the month and week views) or another time (the week view, snapping to <code>step</code> minutes). A timed event keeps its time on the month grid. The drag uses the shared drag-and-drop module.</li>
	<li><b>Resize:</b> drag the bottom edge of a timed event in the week view; it keeps at least one step and stops at midnight.</li>
	<li><b>Keyboard:</b> Tab reaches the day buttons (one tab stop) and then the focused day's events. Arrows move the day, Home / End the week, Page Up / Page Down the month (week view: the week). On an event, <kbd>Alt</kbd>+arrows move it (Left / Right a day; Up / Down a week in the month view, <code>step</code> minutes in the week view) and <kbd>Alt</kbd>+<kbd>Shift</kbd>+Up / Down resizes it. Every change is announced.</li>
	<li><code>editable={'{false}'}</code> makes it read-only. <code>onchange</code> receives <code>{'{ event, previous, type }'}</code> and <code>events</code> already holds the result.</li>
</ul>
