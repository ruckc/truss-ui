<script lang="ts">
	import { Button, ConfirmPopover, type ConfirmTriggerProps } from '#lib';
	import { fn } from './kit';

	let { intent = 'primary', placement = 'bottom', slow = false, fail = false, open = $bindable(false) }: { intent?: 'primary' | 'warning' | 'danger'; placement?: 'top' | 'bottom' | 'left' | 'right'; slow?: boolean; fail?: boolean; open?: boolean } = $props();
	const confirmed = fn('confirm');
	const cancelled = fn('cancel');
</script>

<div style="padding: 80px 120px">
	<ConfirmPopover
		bind:open
		message="Delete this file?"
		confirmLabel="Delete"
		{intent}
		{placement}
		onconfirm={slow || fail ? async () => { await new Promise((r) => setTimeout(r, 150)); if (fail) throw new Error('nope'); confirmed(); } : () => confirmed()}
		oncancel={() => cancelled()}
	>
		{#snippet trigger(p: ConfirmTriggerProps)}<Button intent="danger" variant="outlined" {...p}>Remove</Button>{/snippet}
	</ConfirmPopover>
	<button type="button">After</button>
	<span data-testid="state">{open ? 'open' : 'closed'}</span>
</div>
