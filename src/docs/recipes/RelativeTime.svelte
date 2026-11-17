<script lang="ts">
	import { RelativeTime, relativeTime } from '@ruckc/truss-ui';

	const DAY = 86_400_000;
	const then = Date.UTC(2026, 10, 14, 9, 30);
	const now = Date.UTC(2026, 10, 17, 9, 30);
	const code = `<RelativeTime value={comment.createdAt} />                 <!-- "3 days ago", title "Nov 14, 2026, 09:30 AM EST" -->
<RelativeTime value={comment.createdAt} now={data.now} />  <!-- identical on the server and in the browser -->
<RelativeTime value={job.startedAt} live />                <!-- re-renders every second, minute or hour as needed -->
<RelativeTime value={date} locale="fr" numeric="always" /> <!-- "il y a 3 jours" -->

relativeTime(date, { now, locale, numeric })              // the same text as a plain string`;
</script>

<h2>Recipe: relative times without hydration mismatches</h2>
<p>
	<code>RelativeTime</code> renders <code>&lt;time datetime="2026-11-14T09:30:00.000Z" title="absolute, localised"&gt;3 days ago&lt;/time&gt;</code>. The unit is the largest one the difference fills (seconds, minutes, hours,
	days, weeks, months, years), and the text comes from <code>Intl.RelativeTimeFormat</code>; <code>numeric="always"</code> turns "yesterday" into "1 day ago".
</p>
<p>
	"Ago" depends on the clock, which differs between the server and the browser, so the component never reads it while rendering on the server. Two ways to stay in sync:
</p>
<ul>
	<li><strong>Pass <code>now</code></strong> (say, the request time from your load function). The server and the first client render produce the same relative text, and nothing changes after mount unless you set <code>live</code>.</li>
	<li><strong>Omit <code>now</code></strong>. The server and the first client render show a stable absolute time in UTC (<code>Nov 14, 2026, 09:30 AM UTC</code>), and the relative text replaces it once the component is mounted. Nothing mismatches and the page works without JavaScript.</li>
</ul>
<p>
	The <code>title</code> follows the same rule: UTC until mounted, then the viewer's own locale and time zone. A <code>title</code> you pass wins. <code>live</code> refreshes on a timer sized to the unit (every second under a minute, 30 seconds under an hour,
	a minute under a day, then hourly) and clears it when the component is destroyed.
</p>
<div class="demo">
	<RelativeTime value={then} {now} locale="en-US" /> ·
	<RelativeTime value={now - 2 * 3_600_000} {now} locale="en-US" /> ·
	<RelativeTime value={now + DAY} {now} locale="en-US" /> ·
	<RelativeTime value={then} {now} locale="en-US" numeric="always" /> ·
	<RelativeTime value={then} {now} locale="de" /> ·
	<code>{relativeTime(then, { now, locale: 'en-US' })}</code>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
