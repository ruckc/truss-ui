<script lang="ts">
	import { LogView, Switch } from '@ruckc/truss-ui';

	const job = [
		'$ npm ci',
		'added 812 packages in 9s',
		'npm warn deprecated inflight@1.0.6: not supported',
		'$ npm test',
		'\u001b[32m ✓\u001b[0m src/math.test.ts \u001b[2m(4 tests)\u001b[22m',
		'\u001b[31m ✘\u001b[0m src/sum.test.ts > adds numbers',
		'\u001b[1mAssertionError\u001b[0m: expected 3 to be 4',
		'    at src/sum.test.ts:12:5',
		' Tests  \u001b[31m1 failed\u001b[39m | \u001b[32m4 passed\u001b[39m',
		'Process completed with exit code 1.'
	].join('\n');
	let wrap = $state(false);
	let numbers = $state(true);

	const code = `<LogView text={job.log} title="test (ubuntu-latest)" lineNumbers tail={50} bind:wrap />

<!-- no header, no copy: a quiet block of output -->
<LogView text={output} copy={false} maxHeight="12rem" />

<!-- your own error and warning patterns; false turns one off -->
<LogView text={log} errorPattern={/^E\\d{4}|FATAL/} warningPattern={false} ansi="strip" />`;

	const md = `<Markdown text={comment} />                      <!-- \`\`\`log, \`\`\`console and \`\`\`output fences use LogView -->
<Markdown text={comment} plainFences="log" />    <!-- fences without a language too -->
<Markdown text={comment} logOptions={{ tail: 30, lineNumbers: true }} />
<Markdown text={comment} logLanguages={[]} />   <!-- every fence a code block, as before -->`;
</script>

<h2>Recipe: a failing CI job</h2>
<p>
	<code>LogView</code> shows command output compactly: monospace lines with no header unless you give a <code>title</code>, and a copy button that copies the whole log as plain text.
	Lines that match <code>errorPattern</code> (default <code>/error|fail|✘|panic/i</code>) or <code>warningPattern</code> (default <code>/warn/i</code>) are tinted and marked in the gutter, and a
	screen reader hears “Error:” or “Warning:” before them. ANSI colours become theme colours (<code>ansi="strip"</code> drops them); nothing is injected as HTML.
</p>
<div class="demo">
	<div class="opts">
		<Switch bind:checked={wrap} label="Wrap lines" />
		<Switch bind:checked={numbers} label="Line numbers" />
	</div>
	<LogView text={job} title="test (ubuntu-latest)" lineNumbers={numbers} bind:wrap tail={6} />
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: long logs</h2>
<p>
	<code>tail</code> shows the last lines, scrolled to the end, with <em>Show N more</em> and <em>Show all</em> above them; line numbers stay those of the whole log. Past
	<code>virtualizeAbove</code> lines (default 1000) only the lines in view are rendered, in a list that announces each line's position. While the log scrolls it is a named,
	focusable region, so the arrow keys, Page Up/Down, Home and End scroll it. The area is capped at <code>maxHeight</code> (default <code>24rem</code>).
</p>

<h2>Recipe: log fences in Markdown</h2>
<p>
	<code>@ruckc/truss-markdown</code> renders fences tagged <code>log</code>, <code>console</code> or <code>output</code> with <code>LogView</code>. A fence without a language stays a code block unless
	<code>plainFences="log"</code>. A <code>code</code> snippet, when given, still renders every fence.
</p>
<pre><code>{md}</code></pre>

<style>
	.demo { display: flex; flex-direction: column; gap: 12px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.opts { display: flex; gap: 16px; flex-wrap: wrap; }
</style>
