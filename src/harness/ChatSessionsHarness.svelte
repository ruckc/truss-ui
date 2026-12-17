<script lang="ts">
	import { ChatSessions, ChatTitle, type ChatSession, type ChatSessionsLabels } from '@ruckc/truss-chat';
	import { untrack } from 'svelte';
	import { fn } from './kit';

	let { archived = true, empty = false, titleRow = true, timed = false, labels, extra = {} }: { extra?: Record<string, unknown>; labels?: Partial<ChatSessionsLabels>; archived?: boolean; empty?: boolean; titleRow?: boolean; timed?: boolean } = $props();

	let sessions = $state<ChatSession[]>(untrack(() =>
		empty
			? []
			: [
					{ id: 'a', title: 'Fix the login bug', meta: '2 hours ago', ...(timed ? { time: Date.now() - 5 * 60_000 } : {}) },
					{ id: 'b', title: 'Plan the release', ...(timed ? { time: Date.now() - 59_500 } : {}) },
					...(archived ? [{ id: 'c', title: 'Old experiment', archived: true }] : [])
				]
	));
	let selected = $state<string | undefined>('a');
	let showArchived = $state(false);
	const current = $derived(sessions.find((s) => s.id === selected));
	const events = { select: fn('select'), rename: fn('rename'), archive: fn('archive') };
	let list: ChatSessions;
</script>

<div style="width: 320px" data-testid="host">
	{#if titleRow && current}
		<ChatTitle
			title={current.title}
			onrename={(t) => {
				events.rename(current.id, t);
				current.title = t;
			}}
			data-testid="title"
		>
			{#snippet actions()}<button type="button" data-testid="action">Share</button>{/snippet}
		</ChatTitle>
	{/if}
	<ChatSessions
		bind:this={list}
		{labels}
		{...extra}
		{sessions}
		bind:selected
		bind:showArchived
		onselect={(id: string) => events.select(id) /* typed on purpose: fails `npm run check` if the DOM `onselect` is merged into the prop again (#385) */}
		onrename={(id, t) => {
			events.rename(id, t);
			sessions.find((s) => s.id === id)!.title = t;
		}}
		onarchive={(id, a) => {
			events.archive(id, a);
			sessions.find((s) => s.id === id)!.archived = a;
		}}
		data-testid="sessions"
	/>
	<button type="button" data-testid="start" onclick={() => list.rename('b')}>start rename</button>
</div>
