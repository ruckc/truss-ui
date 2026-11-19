<script lang="ts">
	import { ToolCall, ToolCalls, formatToolName } from '@ruckc/truss-chat';

	let open = $state(true);
	const code = `<!-- show a raw tool id readably: strips "mcp__server__" and turns underscores into spaces -->
<ToolCall name="mcp__github__create_issue" formatName={formatToolName} status="in_progress" />

<!-- or your own formatter -->
<ToolCall name={t.id} formatName={(n) => labels[n] ?? n} status={t.status} />

<!-- expandable details: a disclosure button with aria-expanded -->
<ToolCall name="read_file" status="completed" bind:open>
  {#snippet details()}<pre>{JSON.stringify(args, null, 2)}</pre>{/snippet}
</ToolCall>

<!-- a one-line result next to the status (ellipsised), and a call waiting for the user -->
<ToolCall name="run_query" status="completed" summary="3 rows" />
<ToolCall name="delete_file" status="awaiting" labels={{ awaiting: 'Needs approval' }} />

<!-- not run (neither done nor failed): a muted row with an optional reason -->
<ToolCall name="apply_patch" status="skipped" reason="depends on a denied change" />

<!-- a leading icon per tool kind, long output cut to 12 lines with a "Show all (N more lines)" toggle, Input folded at first -->
<ToolCall name="Run tests" status="completed" output={out} maxOutputLines={12} inputOpen={false} input={args}>
  {#snippet leading()}<Icon name="terminal" />{/snippet}
</ToolCall>`;
	const input = { path: 'src/auth.ts', options: { encoding: 'utf8', lines: [1, 80] } };
	const chips = `<!-- a chip per call; wrap them in ToolCalls so they flow onto new lines in a narrow sidebar -->
<ToolCalls>
  {#each calls as c (c.id)}
    <ToolCall variant="chip" name={c.name} formatName={formatToolName} status={c.status}
      input={c.args} output={c.result} error={c.error} />
  {/each}
</ToolCalls>

<!-- click (or Enter/Space) opens a Dialog (details="dialog", the default for chips);
     "inline" unfolds the same content under the chip instead -->
<ToolCall variant="chip" name="read_file" status="completed" input={args} output={result} details="inline" />

<!-- a row can show the dialog too (rows are inline by default) -->
<ToolCall name="read_file" status="completed" input={args} details="dialog" />`;
</script>

<h2>Recipe: tool calls</h2>
<p>
	The status is always shown as an icon <em>and</em> a text label (Pending, Running, Done, Failed, Not run), never by colour alone. <code>name</code> is displayed as given; pass
	<code>formatName</code> to tidy raw identifiers. The exported <code>formatToolName</code> drops an <code>mcp__server__</code> prefix and replaces underscores with spaces, so
	<code>mcp__github__create_issue</code> reads <code>create issue</code>. Give a call a <code>details</code> snippet and the row becomes a disclosure button.
</p>
<div class="demo">
	<ToolCall name="mcp__repo__list_files" formatName={formatToolName} status="pending" />
	<ToolCall name="mcp__repo__read_file" formatName={formatToolName} status="in_progress" />
	<ToolCall name="mcp__repo__run_tests" formatName={formatToolName} status="completed" bind:open>
		{#snippet details()}<code>npm test: 42 passed</code>{/snippet}
	</ToolCall>
	<ToolCall name="mcp__repo__deploy" formatName={formatToolName} status="failed" labels={{ failed: 'Failed (exit 1)' }} />
	<ToolCall name="mcp__repo__publish" formatName={formatToolName} status="skipped" reason="depends on a denied change" />
</div>
<pre><code>{code}</code></pre>

<p>
	<code>leading</code> is a snippet placed after the status icon (the status stays visible). <code>maxOutputLines</code> cuts the Output (and Input) to that many lines behind a
	<em>Show all (N more lines)</em> button with <code>aria-expanded</code> that points at the text; Copy always copies everything. <code>inputOpen={'{'}false{'}'}</code> starts the Input folded behind a <em>Show input</em> button.
</p>

<p>
	<code>summary</code> is a one-line result (<code>3 rows</code>, the error message) shown between the name and the status, muted and cut with an ellipsis; the full text is its tooltip and is repeated in the details.
	A chip adds it to its tooltip and accessible name. <code>status="awaiting"</code> is for a call waiting for the user to confirm it: a question-mark icon, the text <em>Awaiting confirmation</em> (change it with <code>labels</code>) and its own warning tint.
</p>
<div class="demo">
	<ToolCall name="run_query" status="completed" summary="3 rows" />
	<ToolCall name="read_file" status="failed" summary="ENOENT: no such file or directory, open 'src/missing.ts'" />
	<ToolCall name="delete_file" status="awaiting" />
</div>

<h3>Chips with a details dialog</h3>
<p>
	<code>variant="chip"</code> is a compact pill tinted by status. Colour is never the only signal: every chip keeps its status icon (a spinner while running) and an accessible name that includes the status
	(<code>read file, Done</code>). A tooltip shows the status and a one-line preview of <code>input</code> (cut at about 80 characters; the pure helper is <code>previewInput</code>).
	Click, Enter or Space opens a <code>Dialog</code> titled with the tool name, with the status and the <code>input</code>, <code>output</code> (or <code>error</code>) pretty-printed in scrollable monospace blocks, each with a Copy button.
	The dialog uses the browser's top layer, so it stacks above a modal <code>Drawer</code>, a sheet or a Shell bottom sheet; on a phone it spans the viewport width. Set <code>details="inline"</code> to unfold the same content in place.
	The <code>details</code> snippet still works as a custom body, shown after the status line.
</p>
<div class="demo wide">
	<ToolCalls>
		<ToolCall variant="chip" name="mcp__repo__list_files" formatName={formatToolName} status="pending" />
		<ToolCall variant="chip" name="mcp__repo__read_file" formatName={formatToolName} status="in_progress" input={input} />
		<ToolCall variant="chip" name="mcp__repo__run_tests" formatName={formatToolName} status="completed" {input} output={{ passed: 42, failed: 0 }} />
		<ToolCall variant="chip" name="mcp__repo__deploy" formatName={formatToolName} status="failed" input="deploy --env prod" error="Permission denied" />
		<ToolCall variant="chip" name="inline_example" status="completed" input={input} output="ok" details="inline" />
	</ToolCalls>
</div>
<pre><code>{chips}</code></pre>

<style>
	.demo.wide { max-width: 520px; }
	.demo { display: flex; flex-direction: column; gap: 6px; max-width: 420px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
