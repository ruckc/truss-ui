<script lang="ts">
	import { ChatSessions, ChatTitle, type ChatSession } from '@ruckc/truss-chat';
	import { Button } from '@ruckc/truss-ui';

	let sessions = $state<ChatSession[]>([
		{ id: 'a', title: 'Fix the sign-in bug', meta: 'Reviewing the stack trace', time: 0 },
		{ id: 'b', title: 'Plan the release', meta: 'Yesterday', time: 0 },
		{ id: 'c', title: 'Old experiment', archived: true }
	]);
	// Relative to the browser clock, so set after mount (the server renders the stable absolute time).
	$effect(() => {
		sessions[0].time = Date.now() - 2 * 3_600_000;
		sessions[1].time = Date.now() - 26 * 3_600_000;
	});
	let selected = $state<string | undefined>('a');
	let showArchived = $state(false);
	const current = $derived(sessions.find((s) => s.id === selected));
	const rename = (id: string, title: string) => (sessions.find((s) => s.id === id)!.title = title);
	const archive = (id: string, archived: boolean) => (sessions.find((s) => s.id === id)!.archived = archived);
	function remove(id: string) {
		sessions = sessions.filter((s) => s.id !== id);
		if (selected === id) selected = sessions.find((s) => !s.archived)?.id;
	}
	const code = `<ChatTitle title={current.title} onrename={(t) => rename(current.id, t)}>
  {#snippet actions()}<Button variant="minimal" icon="share" aria-label="Share" />{/snippet}
</ChatTitle>

<ChatSessions {sessions} bind:selected bind:showArchived
  onselect={(id) => open(id)}
  onrename={(id, title) => save(id, { title })}
  onarchive={(id, archived) => save(id, { archived })}
  ondelete={(id) => remove(id)} />`;
</script>

<h2>Recipe: conversation list</h2>
<p>
	<code>ChatSessions</code> lists <code>{'{'} id, title, archived?, meta?, time? {'}'}</code> items. Picking one sets the bindable <code>selected</code> (marked with <code>aria-current</code>) and calls <code>onselect</code>.
	Double-click, <kbd>F2</kbd> or the row's menu starts an inline rename: <kbd>Enter</kbd> or leaving the field commits the trimmed title through <code>onrename</code>, <kbd>Escape</kbd> cancels, and a blank or unchanged title is dropped.
	The menu also archives or unarchives (<code>onarchive</code>). Archived conversations are hidden until the bindable <code>showArchived</code> is on; the <em>Show archived</em> switch appears only when something is archived.
	With <code>ondelete</code> the menu also offers <em>Delete</em>: the reader confirms it in a dialog, then you remove the conversation from <code>sessions</code>, and focus moves to a neighbouring row. Return a promise and the row is busy until it settles; when it rejects, the failure is announced and the reader can try again. A promise that never settles keeps the row busy; return nothing and guarding against a second delete is up to your app.
	<code>meta</code> is a muted second line; <code>time</code> (a <code>Date</code>, epoch ms or ISO string) is a right-aligned, live, narrow <code>RelativeTime</code> ("5m", "3h", "2d") on the title line, whose title attribute holds the absolute time.
	The list never changes <code>sessions</code> itself: update your data in the callbacks. <code>ChatTitle</code> is the title row for the open conversation, with the same inline rename and an <code>actions</code> slot.
	The exported <code>rename(id)</code> methods start editing from your own shortcut. All texts can be replaced (<code>label</code>, <code>archivedLabel</code>, <code>renameLabel</code>, <code>archiveLabel</code>, <code>empty</code>, ...).
</p>
<div class="demo">
	{#if current}
		<ChatTitle title={current.title} onrename={(t) => rename(current.id, t)}>
			{#snippet actions()}<Button variant="minimal" size="sm" icon="share" aria-label="Share" />{/snippet}
		</ChatTitle>
	{/if}
	<ChatSessions {sessions} bind:selected bind:showArchived onrename={rename} onarchive={archive} ondelete={remove} />
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: flex; flex-direction: column; gap: 12px; max-width: 320px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
