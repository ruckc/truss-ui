<script lang="ts">
	import { ToolCall, ToolCalls, formatToolName, type ToolCallsLabels, type ToolCallLabels } from '@ruckc/truss-chat';

	let { count = 8, variant = 'chip', details, label, labels, itemLabels }: { labels?: Partial<ToolCallsLabels>; itemLabels?: Partial<ToolCallLabels>; label?: string; count?: number; variant?: 'row' | 'chip'; details?: 'dialog' | 'inline' } = $props();
	const statuses = ['pending', 'in_progress', 'completed', 'failed'] as const;
	const names = ['mcp__repo__read_file', 'mcp__repo__run_tests', 'search', 'mcp__github__create_issue'];
</script>

<ToolCalls data-testid="calls" {label} {labels}>
	{#each Array.from({ length: count }, (_, i) => i) as i (i)}
		<ToolCall {variant} {details} labels={itemLabels} name={names[i % 4]} formatName={formatToolName} status={statuses[i % 4]} input={{ n: i, path: 'src/a.ts' }} output={i % 4 === 2 ? 'ok' : undefined} error={i % 4 === 3 ? 'boom' : undefined} />
	{/each}
</ToolCalls>
