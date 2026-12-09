<script lang="ts">
	import { RRuleInput, parseRRule } from '@ruckc/truss-ui';

	let weekdays = $state('DTSTART;TZID=America/New_York:20261209T070000\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
	let sixHours = $state('DTSTART:20261209T000000Z\nRRULE:FREQ=HOURLY;INTERVAL=6');
	const parsed = $derived.by(() => { try { return JSON.stringify(parseRRule(weekdays), null, 2); } catch (e) { return String(e); } });

	const weekdaysCode = `<script lang="ts">
  import { RRuleInput } from '@ruckc/truss-ui';
  // the bound value is the RFC 5545 text: what the form posts and the database stores
  let schedule = $state('DTSTART;TZID=America/New_York:20261209T070000\\nRRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR');
<\/script>

<RRuleInput label="Fetch schedule" name="schedule" bind:value={schedule} />
<!-- summary: "Weekdays at 7:00 AM ET", and a preview of the next 5 runs in New York time -->`;
	const sixHoursCode = `<RRuleInput label="Fetch schedule" bind:value={schedule} presets={['hours', 'minutes']} minMinutes={15} timeZone="UTC" />
<!-- DTSTART:20261209T000000Z
     RRULE:FREQ=HOURLY;INTERVAL=6
     HOURLY and MINUTELY count elapsed time: always 6 hours apart, also across a daylight-saving change -->`;
	const remoteCode = `<!-- SvelteKit remote form(): a hidden input posts the RFC 5545 text under the field name -->
<RRuleInput label="Fetch schedule" {...f.schedule.as('text')} issues={f.schedule.issues()} />`;
	const serverCode = `// a job scheduler (pg-boss, a cron-free worker loop, ...): plain Node, no Svelte, no time zone database
import { nextOccurrences, parseRRule, RRuleError } from '@ruckc/truss-ui/rrule';

export function validateSchedule(text: string) {
  try {
    parseRRule(text); // throws RRuleError naming any part outside the supported subset (YEARLY, BYSETPOS, EXDATE, ...)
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

// every run in a window, e.g. for a calendar of upcoming fetches
const runs = nextOccurrences(source.schedule, { after: new Date('2026-12-01'), until: new Date('2026-12-31') });`;
	const objectCode = `import { parseRRule, formatRRule, describeRRule } from '@ruckc/truss-ui/rrule';

const rule = parseRRule(schedule);
// { dtstart: '2026-12-09T07:00:00', tzid: 'America/New_York', freq: 'WEEKLY', byDay: [{ day: 'MO' }, ...] }
rule.byDay = [{ day: 'TU', n: 2 }];
rule.freq = 'MONTHLY';
formatRRule(rule); // 'DTSTART;TZID=America/New_York:20261209T070000\\nRRULE:FREQ=MONTHLY;BYDAY=2TU'
describeRRule(rule, 'en-US'); // 'Monthly on the second Tuesday at 7:00 AM ET'`;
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

<h2>Recipe: every 6 hours</h2>
<p>
	<code>presets</code> narrows the choice. "Every N hours" and "every N minutes" count elapsed time from <code>DTSTART</code>, so the runs are always exactly that
	far apart; <code>minMinutes</code> (default 5) keeps anyone from polling every minute by accident.
</p>
<div class="demo">
	<RRuleInput label="Fetch schedule" bind:value={sixHours} presets={['hours', 'minutes']} minMinutes={15} timeZone="UTC" />
	<pre><code>{sixHours}</code></pre>
</div>
<pre><code>{sixHoursCode}</code></pre>
<pre><code>{remoteCode}</code></pre>

<h2>Recipe: the next runs on the server, for a job scheduler</h2>
<p>
	<code>@ruckc/truss-ui/rrule</code> is plain TypeScript with no Svelte import and no dependency: time zones come from the runtime's <code>Intl</code>. Validate
	the posted text with <code>parseRRule</code> and ask <code>nextOccurrences</code> when to run next. A local time that does not exist (02:30 on the day clocks
	go forward) runs at 03:30, as RFC 5545 says; one that happens twice (01:30 when clocks go back) runs once, the first time.
</p>
<pre><code>{serverCode}</code></pre>

<h2>Recipe: the typed object</h2>
<p><code>parseRRule</code> and <code>formatRRule</code> convert between the text and a typed <code>RRule</code>, e.g. to build a rule in code or to read a part of it.</p>
<pre><code>{parsed}</code></pre>
<pre><code>{objectCode}</code></pre>
