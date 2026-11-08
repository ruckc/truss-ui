<script lang="ts">
	import { Drawer } from '@ruckc/truss-ui';
	import { ChatThread, ChatMessage, ToolCall, ToolCalls } from '@ruckc/truss-chat';

	let { position = 'bottom', open = $bindable(true), details }: { position?: 'bottom' | 'right'; open?: boolean; details?: 'dialog' | 'inline' } = $props();
	const input = { path: 'src/auth.ts', options: { encoding: 'utf8', lines: [1, 80] } };
	const output = { ok: true, lines: 80, text: 'x'.repeat(40) };
</script>

<Drawer bind:open title="Chat" {position} size="md">
	<ChatThread>
		<ChatMessage role="assistant" text="Reading the file.">
			{#snippet tools()}
				<ToolCalls>
					<ToolCall variant="chip" name="read_file" status="completed" {input} {output} {details} />
					<ToolCall variant="chip" name="run_tests" status="failed" input="npm test" error="2 tests failed" {details} />
					<ToolCall variant="chip" name="lint" status="in_progress" />
				</ToolCalls>
			{/snippet}
		</ChatMessage>
	</ChatThread>
</Drawer>
