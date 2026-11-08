<script lang="ts">
	import { ToolCall, formatToolName } from '@ruckc/truss-chat';

	let open = $state(true);
	const code = `<!-- show a raw tool id readably: strips "mcp__server__" and turns underscores into spaces -->
<ToolCall name="mcp__github__create_issue" formatName={formatToolName} status="in_progress" />

<!-- or your own formatter -->
<ToolCall name={t.id} formatName={(n) => labels[n] ?? n} status={t.status} />

<!-- expandable details: a disclosure button with aria-expanded -->
<ToolCall name="read_file" status="completed" bind:open>
  {#snippet details()}<pre>{JSON.stringify(args, null, 2)}</pre>{/snippet}
</ToolCall>`;
</script>

<h2>Recipe: tool calls</h2>
<p>
	The status is always shown as an icon <em>and</em> a text label (Pending, Running, Done, Failed), never by colour alone. <code>name</code> is displayed as given; pass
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
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: flex; flex-direction: column; gap: 6px; max-width: 420px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
