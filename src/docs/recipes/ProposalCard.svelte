<script lang="ts">
	import { ChatMessage, ChatThread, ProposalCard } from '@ruckc/truss-chat';
	import { Switch } from '@ruckc/truss-ui';

	type Proposal = { id: number; text: string; error?: string };
	let proposals = $state<Proposal[]>([{ id: 1, text: 'Thanks for the report. The export **times out** on large reports; a fix ships in `v2.4`. In the meantime, export by month.' }]);
	let posted = $state<string[]>([]);
	let fail = $state(false);
	const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
	async function post(p: Proposal, text: string) {
		p.error = undefined;
		await sleep(800); // the request
		if (fail) {
			p.error = 'The server is not answering. Try again.';
			throw new Error(p.error);
		}
		posted.push(text);
		proposals = proposals.filter((x) => x !== p);
	}
	const code = `<ProposalCard
  title="Proposed comment"
  text={proposal.text}
  error={proposal.error}
  onpost={async (text) => {
    proposal.error = undefined;
    try {
      await api.postComment(issue, text);
      remove(proposal);
    } catch (e) {
      proposal.error = e.message;
      throw e; // rethrow, or the card treats the post as done
    }
  }}
  ondiscard={() => remove(proposal)}
  onsave={(text) => (proposal.text = text)}
/>`;
</script>

<h2>Recipe: an agent proposes, the user decides</h2>
<p>
	The agent drafts a comment; the user posts it as is, edits it first or discards it. <code>ProposalCard</code> is an <code>article</code> named by its <code>title</code> (or "Proposed action"), with the draft as Markdown.
	<em>Edit</em> swaps the body for a text field, focused and prefilled with the draft: <em>Save</em> (or Ctrl/Cmd+Enter) keeps the edit and calls <code>onsave</code> if it changed (persist it into <code>text</code>), <em>Cancel</em> (or Escape) drops it, and focus returns to Edit.
	<em>Post</em> calls <code>onpost</code> once with the current text; return the promise, and while it is pending the buttons are disabled (but keep focus) and Post shows a spinner. Success shows <em>Posted</em>; a rejection clears busy and is announced. Show the reason with <code>error</code> and <strong>rethrow</strong>, or the card treats the post as done.
	Remove the card once posted and move focus to the next sensible place; inside a <code>ChatThread</code> a focused card that disappears hands focus to the log. Turn on the switch to see a failure.
</p>
<Switch label="Make the post fail" bind:checked={fail} />
<div class="demo">
	<ChatThread label="Support chat">
		<ChatMessage role="user" text="Can you answer the reporter on issue 42?" />
		{#each posted as text, i (i)}<ChatMessage role="assistant" label="Posted" {text} />{/each}
		{#each proposals as p (p.id)}
			<ProposalCard title="Proposed comment" text={p.text} error={p.error} onpost={(text) => post(p, text)} onsave={(text) => (p.text = text)} ondiscard={() => (proposals = proposals.filter((x) => x !== p))} />
		{/each}
	</ChatThread>
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { display: flex; flex-direction: column; height: 380px; max-width: 560px; margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
