<script lang="ts">
	import { ChatComposer, Comment, CommentThread, ThreadEvent } from '@ruckc/truss-chat';

	type Entry = { id: number; kind: 'comment' | 'event'; author?: string; role?: string; intent?: 'accent' | 'success' | 'primary'; tone?: 'self' | 'other'; text: string; time: number };
	// Fixed instants: the server renders the absolute time, the browser the relative one once mounted.
	const base = Date.UTC(2026, 10, 20, 9, 0);
	let entries = $state<Entry[]>([
		{ id: 1, kind: 'comment', author: 'Dana Whitfield', role: 'Customer', text: 'Exporting a report **times out** with `E_TIMEOUT` after about 30 seconds.\n\n- Chrome 130\n- about 40k rows', time: base },
		{ id: 2, kind: 'comment', author: 'Truss Bot', role: 'Bot', intent: 'accent', text: 'I can reproduce this. Looking into the [export job](https://example.com/jobs/42).', time: base + 5 * 60_000 },
		{ id: 3, kind: 'event', intent: 'success', text: 'Solution shared', time: base + 3_600_000 },
		{ id: 4, kind: 'event', intent: 'primary', text: 'Merged', time: base + 7_200_000 }
	]);
	let draft = $state('');
	const reply = (text: string) => entries.push({ id: entries.length + 1, kind: 'comment', author: 'You', tone: 'self', text, time: Date.now() });
	const code = `<CommentThread label="Issue 42">
  <Comment author="Dana Whitfield" role="Customer" time={issue.created} text={issue.body} />
  <Comment author="Truss Bot" role="Bot" roleIntent="accent" avatar="/bot.png" time={t} text={reply} />
  <ThreadEvent intent="success" text="Solution shared" time={t} />
  <Comment author="You" tone="self" time={t} text={mine} />
  {#snippet composer()}<ChatComposer bind:value onsend={post} placeholder="Reply" />{/snippet}
</CommentThread>`;
</script>

<h2>Recipe: issue thread</h2>
<p>
	<code>CommentThread</code> is a labelled <code>section</code> holding an ordered list, oldest first, so the newest entry is at the bottom and the page (not the thread) scrolls.
	A <code>Comment</code> is an <code>article</code> named by its author and time, with an <code>Avatar</code> (initials when there is no <code>avatar</code> URL or it fails to load; <code>avatarReferrerpolicy</code> and <code>avatarCrossorigin</code> go to its <code>&lt;img&gt;</code>), an optional <code>role</code> badge (<code>roleIntent</code> colours it),
	a <code>RelativeTime</code> (<code>timeFormat</code> <code>long</code> or <code>narrow</code>; its title is the absolute time, and server-rendered it shows that absolute UTC time until mounted)
	and a Markdown body rendered from the parsed tree, never as HTML. <code>tone="self"</code> tints the reader's own comments; <code>plain</code> keeps the text literal; children replace the body.
	<code>ThreadEvent</code> is a quiet status line with an icon (chosen from its <code>intent</code>, or your <code>icon</code>) and an optional time. The <code>composer</code> snippet places the reply box under the list; use a <code>ChatComposer</code>.
</p>
<div class="demo">
	<CommentThread label="Issue 42">
		{#each entries as e (e.id)}
			{#if e.kind === 'comment'}
				<Comment author={e.author!} role={e.role} roleIntent={e.intent} tone={e.tone} time={e.time} text={e.text} />
			{:else}
				<ThreadEvent intent={e.intent} text={e.text} time={e.time} />
			{/if}
		{/each}
		{#snippet composer()}<ChatComposer bind:value={draft} onsend={reply} placeholder="Reply" />{/snippet}
	</CommentThread>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { max-width: 560px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
