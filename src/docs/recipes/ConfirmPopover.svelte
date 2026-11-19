<script lang="ts">
	import { Button, ConfirmPopover } from '@ruckc/truss-ui';

	let removed = $state(false);
	const code = `<ConfirmPopover message="Delete this file?" confirmLabel="Delete" intent="danger" onconfirm={() => api.remove(id)}>
  {#snippet trigger(p)}<Button intent="danger" variant="outlined" {...p}>Delete</Button>{/snippet}
</ConfirmPopover>`;
</script>

<h2>Recipe: confirm a risky action in place</h2>
<p>
	Spread the snippet's props onto the trigger: they carry the click handler, <code>aria-haspopup="dialog"</code> and <code>aria-expanded</code>. The question is a small dialog named by <code>message</code>.
	Focus lands on Cancel for <code>danger</code> and <code>warning</code> and on Confirm otherwise; Escape, Cancel, tabbing away or pressing elsewhere dismiss it (<code>oncancel</code>), and Escape or Cancel returns focus to the trigger.
	An async <code>onconfirm</code> keeps the Confirm button busy and closes when it settles; if it rejects the question stays open. Use <code>Alert</code> or <code>dialogs.confirm</code> when the choice deserves the whole screen.
</p>
<div class="demo">
	{#if removed}
		<span>Removed.</span> <Button size="sm" variant="minimal" onclick={() => (removed = false)}>Undo</Button>
	{:else}
		<ConfirmPopover message="Delete this file?" confirmLabel="Delete" intent="danger" onconfirm={() => (removed = true)}>
			{#snippet trigger(p)}<Button intent="danger" variant="outlined" {...p}>Delete</Button>{/snippet}
		</ConfirmPopover>
	{/if}
</div>
<pre><code>{code}</code></pre>

<style>
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
