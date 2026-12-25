<script lang="ts">
	import { RRuleInput } from '@ruckc/truss-ui';
	import { parseRRule } from '@ruckc/truss-ui/rrule';

	let weekdays = $state('DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
	let daily = $state('DTSTART;TZID=America/New_York:20261209T063000\nRRULE:FREQ=DAILY');
	let twice = $state('DTSTART;TZID=America/New_York:20261209T060000\nRRULE:FREQ=DAILY;BYHOUR=6,18;BYMINUTE=0');
	let sixHours = $state('DTSTART:20261209T000000Z\nRRULE:FREQ=HOURLY;INTERVAL=6');
	let thanksgiving = $state('DTSTART;TZID=America/New_York:20261126T120000\nRRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=4TH');
	let service = $state('DTSTART;TZID=Europe/London:20260301T080000\nRRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=1');
	const parsed = $derived.by(() => { try { return JSON.stringify(parseRRule(weekdays), null, 2); } catch (e) { return String(e); } });

	const weekdaysCode = `<script lang="ts">
  import { RRuleInput } from '@ruckc/truss-ui';
  // the bound value is the RFC 5545 text: what the form posts and the database stores
  let schedule = $state('DTSTART;TZID=America/New_York:20261209T070000\\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
<\/script>

<RRuleInput label="Fetch schedule" name="schedule" bind:value={schedule} />
<!-- summary: "Weekdays at 7:00 AM ET", and a preview of the next 5 runs in New York time -->`;
	const dailyCode = `<RRuleInput label="Backup" bind:value={schedule} />
<!-- DTSTART;TZID=America/New_York:20261209T063000
     RRULE:FREQ=DAILY
     summary: "Daily at 6:30 AM ET"; the time is the DTSTART time, picked in the "At" TimePicker -->`;
	const sixHoursCode = `<RRuleInput label="Fetch schedule" bind:value={schedule} presets={['hours', 'minutes']} minMinutes={15} timeZone="UTC" />
<!-- DTSTART:20261209T000000Z
     RRULE:FREQ=HOURLY;INTERVAL=6
     HOURLY and MINUTELY step the wall clock: 00:00, 06:00, 12:00 and 18:00 in the zone, every day -->`;
	const yearlyCode = `<RRuleInput label="Holiday shutdown" bind:value={schedule} presets={['daily', 'weekly', 'monthly', 'yearly']} />
<!-- DTSTART;TZID=America/New_York:20261126T120000
     RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=4TH
     summary: "Yearly on the fourth Thursday in November at 12:00 PM ET" (US Thanksgiving) -->

<RRuleInput label="Boiler service" bind:value={service} presets={['monthly', 'yearly']} />
<!-- DTSTART;TZID=Europe/London:20260301T080000
     RRULE:FREQ=YEARLY;BYMONTH=3,9;BYMONTHDAY=1
     every March 1 and September 1: not FREQ=MONTHLY;INTERVAL=6, which drifts when DTSTART moves -->`;
	const yearlyServerCode = `import { nextOccurrences } from '@ruckc/truss-ui/rrule';

// February 29 occurs in leap years only (RFC 5545 ignores a date that does not exist, it never rolls it over to March 1)
nextOccurrences('DTSTART:20240229T090000Z\\nRRULE:FREQ=YEARLY', { count: 3, after: new Date('2024-01-01') });
// [2024-02-29T09:00Z, 2028-02-29T09:00Z, 2032-02-29T09:00Z]

// BYMONTH also limits the other frequencies: every Saturday in summer
nextOccurrences('DTSTART;TZID=Europe/London:20260101T080000\\nRRULE:FREQ=WEEKLY;BYDAY=SA;BYMONTH=6,7,8', { count: 5 });`;
	const remoteCode = `<!-- SvelteKit remote form(): a hidden input posts the RFC 5545 text under the field name -->
<RRuleInput label="Fetch schedule" {...f.schedule.as('text')} issues={f.schedule.issues()} />`;
	const serverCode = `// a job scheduler (pg-boss, a cron-free worker loop, ...): plain Node, no Svelte, no time zone database
import { nextOccurrences, occurrences, parseRRule, RRuleError } from '@ruckc/truss-ui/rrule';

export function validateSchedule(text: string) {
  try {
    parseRRule(text); // throws RRuleError naming any part outside the supported subset (BYSETPOS, BYWEEKNO, EXDATE, ...) or a rule that never occurs
    return null;
  } catch (e) {
    if (e instanceof RRuleError) return e.message;
    throw e;
  }
}

/** Queue the next run of a source after its last one (or now). */
export async function scheduleNext(boss: PgBoss, source: { id: string; schedule: string; lastRun?: Date }) {
  const [next] = nextOccurrences(source.schedule, { after: source.lastRun ?? new Date(), count: 1 });
  if (!next) return; // COUNT or UNTIL has run out
  await boss.send('fetch-source', { id: source.id }, { startAfter: next, singletonKey: \`\${source.id}:\${next.toISOString()}\` });
}

// every run in a window, e.g. for a calendar of upcoming fetches: occurrences() is lazy and ends at \`until\`
const runs = [...occurrences(source.schedule, { after: new Date('2026-12-01'), until: new Date('2026-12-31') })];
// nextOccurrences() needs a count (1 to 10000), so a list is always bounded
const nextTen = nextOccurrences(source.schedule, { count: 10 });`;
	const objectCode = `import { parseRRule, formatRRule, describeRRule } from '@ruckc/truss-ui/rrule';

const rule = parseRRule(schedule);
// { dtstart: '2026-12-09T07:00:00', tzid: 'America/New_York', freq: 'WEEKLY', byDay: [{ day: 'MO' }, ...] }
rule.byDay = [{ day: 'TU', n: 2 }];
rule.freq = 'MONTHLY';
formatRRule(rule); // 'DTSTART;TZID=America/New_York:20261209T070000\\nRRULE:FREQ=MONTHLY;BYDAY=2TU'
describeRRule(rule, { locale: 'en-US' }); // 'Monthly on the second Tuesday at 7:00 AM ET'`;
</script>

<h2>Recipe: weekdays at 07:00 in New York</h2>
<p>
	The value is RFC 5545 text, never cron: a <code>DTSTART</code> line that carries the time zone and an <code>RRULE</code> line. That one string is what a form
	posts (with <code>name</code>, through a hidden input), what a column stores and what a server expands. "07:00 America/New_York" stays 07:00 in New York
	across daylight saving, so the UTC time of the runs moves by an hour in March and November.
</p>
<div class="demo">
	<RRuleInput label="Fetch schedule" name="schedule" bind:value={weekdays} />
	<pre><code>{weekdays}</code></pre>
</div>
<pre><code>{weekdaysCode}</code></pre>

<h2>Recipe: daily at one time</h2>
<p>
	"Daily" runs once a day at the time in its "At" field, the same TimePicker as "Weekdays", "Weekly" and "Monthly". The rule is a plain
	<code>FREQ=DAILY</code>, and the time is the <code>DTSTART</code> time in the zone. For several runs a day, use "Every N hours" (every 12 hours from
	06:00 is 06:00 and 18:00).
</p>
<div class="demo">
	<RRuleInput label="Backup" bind:value={daily} />
	<pre><code>{daily}</code></pre>
</div>
<pre><code>{dailyCode}</code></pre>
<p>
	One RRULE can only give every combination of its <code>BYHOUR</code> and <code>BYMINUTE</code> values, so a daily rule written elsewhere at
	several times (<code>BYHOUR=6,18</code>) shows as "Custom rule": kept as it is, summarised and previewed, and only its zone can change. Picking a
	preset replaces it.
</p>
<div class="demo">
	<RRuleInput label="Written elsewhere" bind:value={twice} />
</div>

<h2>Recipe: every 6 hours</h2>
<p>
	<code>presets</code> narrows the choice. "Every N hours" and "every N minutes" step the wall clock of the zone from <code>DTSTART</code>, as other RFC 5545
	tools do: every 6 hours from midnight is 00:00, 06:00, 12:00 and 18:00 local time, also on the day the clocks change (when two runs are 5 or 7 hours
	apart). <code>minMinutes</code> (default 5) keeps anyone from polling every minute by accident.
</p>
<div class="demo">
	<RRuleInput label="Fetch schedule" bind:value={sixHours} presets={['hours', 'minutes']} minMinutes={15} timeZone="UTC" />
	<pre><code>{sixHours}</code></pre>
</div>
<pre><code>{sixHoursCode}</code></pre>
<pre><code>{remoteCode}</code></pre>

<h2>Recipe: yearly, in chosen months</h2>
<p>
	"Yearly" picks one or more months (the month chips) and, like "Monthly", a day of the month or the nth weekday of the month. It writes
	<code>FREQ=YEARLY</code> with <code>BYMONTH</code>: US Thanksgiving is <code>BYMONTH=11;BYDAY=4TH</code>, and a service every March and September
	is <code>BYMONTH=3,9;BYMONTHDAY=1</code>, which keeps its months whatever the <code>DTSTART</code> (unlike <code>FREQ=MONTHLY;INTERVAL=6</code>). The
	day select offers only days that exist in one of the chosen months: there is no February 30th, and February 29 means leap years only.
	"Yearly" is opt-in: the default <code>presets</code> leave it out, so pass a list that includes <code>'yearly'</code>. Without it a YEARLY value still
	loads, as a custom rule: summarised and previewed, its time zone editable, and kept as it is.
</p>
<div class="demo">
	<RRuleInput label="Holiday shutdown" bind:value={thanksgiving} presets={['daily', 'weekly', 'monthly', 'yearly']} />
	<pre><code>{thanksgiving}</code></pre>
</div>
<div class="demo">
	<RRuleInput label="Boiler service" bind:value={service} presets={['monthly', 'yearly']} />
	<pre><code>{service}</code></pre>
</div>
<pre><code>{yearlyCode}</code></pre>
<p>
	The helpers expand any YEARLY rule RFC 5545 describes with <code>BYMONTH</code>, <code>BYMONTHDAY</code> and <code>BYDAY</code>, including ordinals counted in the
	whole year (<code>BYDAY=20MO</code>, the 20th Monday) when there is no <code>BYMONTH</code>; the picker shows such a rule as "Custom rule". A date that
	does not exist is skipped, never moved: a yearly rule from February 29 runs in leap years only, and <code>BYMONTHDAY=31</code> skips the months without a
	31st. <code>BYMONTH</code> on a daily, weekly or monthly rule keeps only the runs in those months.
</p>
<pre><code>{yearlyServerCode}</code></pre>

<h2>Recipe: the next runs on the server, for a job scheduler</h2>
<p>
	The helpers are exported from <code>@ruckc/truss-ui/rrule</code> only (the main entry exports the component): plain TypeScript with no Svelte import and no
	dependency, time zones from the runtime's <code>Intl</code>. Validate the posted text with <code>parseRRule</code>, ask <code>nextOccurrences</code> when to run
	next, and walk a window with <code>occurrences</code>. A local time that does not exist (02:30 on the day clocks go forward) runs at 03:30, the way RFC 5545
	reads a date-time in a gap (it deliberately does not skip the run, as RFC 5545 §3.3.10 would); one that happens twice (01:30 when clocks go back) runs once,
	the first time.
</p>
<pre><code>{serverCode}</code></pre>

<h2>Recipe: the typed object</h2>
<p><code>parseRRule</code> and <code>formatRRule</code> convert between the text and a typed <code>RRule</code>, e.g. to build a rule in code or to read a part of it.</p>
<pre><code>{parsed}</code></pre>
<pre><code>{objectCode}</code></pre>
