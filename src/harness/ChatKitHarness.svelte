<script lang="ts">
	import { Markdown } from '@ruckc/truss-markdown';
	import { ChatThread, ChatMessage, ToolCall, ToolCalls, ChatStatus, ChatComposer, QuestionForm, formatToolName } from '@ruckc/truss-chat';

	let {
		theme = 'light',
		density = 'default',
		narrow = false
	}: { theme?: 'light' | 'dark'; density?: 'compact' | 'default' | 'comfortable'; narrow?: boolean } = $props();

	let draft = $state('');
	const questions = [
		{ header: 'Scope', question: 'Which area should I look at?', options: [{ label: 'Frontend', description: 'Components and styles' }, { label: 'Backend' }] },
		{ question: 'Which checks?', multiSelect: true, options: [{ label: 'Types' }, { label: 'Tests', description: 'Unit and e2e' }] }
	];
</script>

<div data-theme={theme} data-density={density} class="kit" style="width: {narrow ? 320 : 640}px; height: 560px; display: flex; flex-direction: column; background: var(--tr-surface); color: var(--tr-on-surface); padding: 8px; box-sizing: border-box">
	<ChatThread>
		<ChatMessage role="user" text="Fix the login bug, see auth.ts." />
		<ChatMessage role="assistant" reasoning={'The user wants **a fix**.\n\nCheck `auth.ts` first.'}>
			{#snippet content()}<Markdown text={'I will look.\n\n- read the file\n- run the tests\n\n```ts\nconst x = 1;\n```'} />{/snippet}
			{#snippet tools()}
				<ToolCall name="mcp__fs__read_file" formatName={formatToolName} status="completed">
					{#snippet details()}path: auth.ts{/snippet}
				</ToolCall>
				<ToolCall name="run_tests" status="in_progress" />
				<ToolCall name="deploy" status="failed" />
				<ToolCalls>
					<ToolCall variant="chip" name="read_file" status="completed" input={{ path: 'auth.ts' }} output={'export const login = () => {};'} />
					<ToolCall variant="chip" name="run_tests" status="in_progress" input="npm test" />
					<ToolCall variant="chip" name="deploy_to_production_environment" status="failed" input={{ env: 'prod' }} error="denied" />
					<ToolCall variant="chip" name="lint" status="pending" />
				</ToolCalls>
			{/snippet}
		</ChatMessage>
		<ChatStatus label="Thinking…" />
		<QuestionForm {questions} onskip={() => {}} onsubmit={() => {}} />
	</ChatThread>
	<ChatComposer bind:value={draft} />
</div>
