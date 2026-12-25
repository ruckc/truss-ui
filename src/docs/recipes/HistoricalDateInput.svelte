<script lang="ts">
	import { HistoricalDateInput } from '@ruckc/truss-ui';
	import { edtfRange, historicalRangeLabel } from '@ruckc/truss-ui/edtf';

	let born = $state<string | undefined>('1850~');
	let died = $state<string | undefined>('1921-21');
	const range = $derived(born ? edtfRange(born) : undefined);
	const lifespan = $derived(historicalRangeLabel(born, died, { context: 'lifespan', locale: 'en-US' }));

	const basicCode = `<script lang="ts">
  import { HistoricalDateInput } from '@ruckc/truss-ui';
  // the bound value is the EDTF string: what the form posts and the database stores
  let born = $state('1850~');
<\/script>

<HistoricalDateInput label="Born" name="born" bind:value={born} />
<!-- the field shows "about 1850" and, under it, "Understood as: about 1850 (1845–1855)" -->`;
	const remoteCode = `<!-- SvelteKit remote form(): a hidden input posts the EDTF string under the field name -->
<HistoricalDateInput label="Born" {...f.born.as('text')} issues={f.born.issues()} />`;
	const serverCode = `// on the server: plain TypeScript, no Svelte, no dependency
import { isEDTF, edtfRange, formatEDTF, historicalRangeLabel } from '@ruckc/truss-ui/edtf';

// validate what was posted (the component only posts EDTF it understood, but a server never trusts a form)
if (born && !isEDTF(born)) return fail(400, { born: 'Not a date' });

// store sort keys next to the EDTF: earliest and latest day, null for an open end
const { earliest, latest } = edtfRange(born); // '1850~' -> { earliest: '1845-01-01', latest: '1855-12-31' }
await db.person.update({ where: { id }, data: { born, bornEarliest: earliest, bornLatest: latest } });

// readable text for a list or a card
formatEDTF('1850~', 'en-US');                       // "about 1850"
formatEDTF('1921-21', 'en-US');                     // "spring 1921"
historicalRangeLabel('1850~', '1921-21', { locale: 'en-US' }); // "about 1850 – spring 1921"
// a label that fits what the two dates are
historicalRangeLabel('1850', null, { context: 'lifespan' });   // "born 1850"
historicalRangeLabel(null, '1857', { context: 'lifespan' });   // "died 1857"
historicalRangeLabel('1768', null, { context: 'span' });       // "from 1768"
historicalRangeLabel(null, '1790');                            // "until 1790"`;
	const parseCode = `import { parseHistoricalDate } from '@ruckc/truss-ui/edtf';

parseHistoricalDate('between 1850 and 1855');
// { ok: true, edtf: '1850/1855', range: { earliest: '1850-01-01', latest: '1855-12-31' }, description: '1850 to 1855' }
parseHistoricalDate('30 February 1850');
// { ok: false, code: 'invalid-date', part: '30 February 1850', message: '30 February 1850 is not a real date.' }
parseHistoricalDate('4/12/1921', { locale: 'en-US' }); // month first: '1921-04-12'
parseHistoricalDate('4/12/1921', { locale: 'en-GB' }); // day first: '1921-12-04'
parseHistoricalDate('1930-24'); // { ok: false, code: 'ambiguous', ... }: a season code, or a typo for a range?
// approximate: 0 keeps the range of the date itself; the EDTF is '1850~' either way
parseHistoricalDate('c. 1850', { approximate: { years: 0 } }).range; // { earliest: '1850-01-01', latest: '1850-12-31' }`;
</script>

<h2>Recipe: a birth and a death in a genealogy record</h2>
<p>
	Records rarely give an exact day. Type the date the way the source has it: <code>c. 1850</code>, <code>1850?</code>, <code>spring 1921</code>,
	<code>1850s</code>, <code>19th century</code>, <code>1850 to 1855</code>, <code>before 1900</code> or an exact <code>12 March 1850</code>. The field stores
	EDTF (ISO 8601-2), which other archival tools read, and shows it back as readable text. The preview under the field says how the text was read, and the
	help button lists every accepted form.
</p>
<div class="demo">
	<HistoricalDateInput label="Born" name="born" bind:value={born} locale="en-US" />
	<HistoricalDateInput label="Died" name="died" bind:value={died} locale="en-US" />
	<pre><code>born = {JSON.stringify(born)}
died = {JSON.stringify(died)}
edtfRange(born) = {JSON.stringify(range)}
historicalRangeLabel(born, died, lifespan) = {JSON.stringify(lifespan)}</code></pre>
</div>
<pre><code>{basicCode}</code></pre>
<pre><code>{remoteCode}</code></pre>

<h2>Recipe: what each form is stored as</h2>
<table class="api">
	<thead><tr><th>Typed</th><th>EDTF</th><th>Earliest – latest</th></tr></thead>
	<tbody>
		<tr><td>12 March 1850, 1850-03-12</td><td><code>1850-03-12</code></td><td>1850-03-12 – 1850-03-12</td></tr>
		<tr><td>March 1850</td><td><code>1850-03</code></td><td>1850-03-01 – 1850-03-31</td></tr>
		<tr><td>c. 1850, circa 1850, about 1850</td><td><code>1850~</code></td><td>1845-01-01 – 1855-12-31</td></tr>
		<tr><td>1850?</td><td><code>1850?</code></td><td>1850-01-01 – 1850-12-31</td></tr>
		<tr><td>spring 1921 (type seasons as words)</td><td><code>1921-21</code></td><td>1921-03-01 – 1921-05-31</td></tr>
		<tr><td>1850s</td><td><code>185X</code></td><td>1850-01-01 – 1859-12-31</td></tr>
		<tr><td>19th century</td><td><code>18XX</code></td><td>1800-01-01 – 1899-12-31</td></tr>
		<tr><td>1850-1855, between 1850 and 1855</td><td><code>1850/1855</code></td><td>1850-01-01 – 1855-12-31</td></tr>
		<tr><td>1921-24, 1850-55 (typed)</td><td><code>1921/1924</code>, <code>1850/1855</code></td><td>1921-01-01 – 1924-12-31</td></tr>
		<tr><td>before 1900</td><td><code>../1899</code></td><td>open – 1899-12-31</td></tr>
		<tr><td>by 1900, until 1900, 1900 or earlier</td><td><code>../1900</code></td><td>open – 1900-12-31</td></tr>
		<tr><td>after 1900</td><td><code>1901/..</code></td><td>1901-01-01 – open</td></tr>
		<tr><td>since 1900, from 1900, 1900 or later</td><td><code>1900/..</code></td><td>1900-01-01 – open</td></tr>
		<tr><td>4/12/1921</td><td><code>1921-04-12</code> (en-US), <code>1921-12-04</code> (en-GB)</td><td>one day</td></tr>
	</tbody>
</table>
<p>
	An approximate date reaches 5 years, 1 month or 7 days either side, by its precision (<code>approximate</code> changes that); an uncertain one does not
	widen. Seasons follow the Northern Hemisphere's meteorological seasons, so winter 1921 runs from December 1921 to February 1922. Where text is both EDTF
	and a range of years, EDTF wins: <code>1921-04</code> is April 1921; write <code>1921 to 1924</code> or <code>1921–24</code> for the years.
</p>

<h2>Recipe: sorting and showing dates on the server</h2>
<p>
	The helpers are exported from <code>@ruckc/truss-ui/edtf</code> only (the main entry exports the component): plain TypeScript with no Svelte import and no
	dependency, month names from the runtime's <code>Intl</code>. Store <code>edtfRange</code>'s earliest and latest days next to the EDTF to sort and filter in
	SQL.
</p>
<pre><code>{serverCode}</code></pre>
<pre><code>{parseCode}</code></pre>

<style>
	.demo { display: grid; gap: 12px; max-width: 480px; }
</style>
