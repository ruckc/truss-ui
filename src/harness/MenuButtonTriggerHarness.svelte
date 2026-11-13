<script lang="ts">
	import { MenuButton, Avatar } from '#lib';

	/** #190: a MenuButton whose `trigger` snippet is an Avatar and reads `open`. */
	let { tooltip }: { tooltip?: string | false } = $props();
</script>

<MenuButton label="Account" {tooltip} data-testid="mb" items={[{ type: 'header', label: 'Ada Lovelace', description: 'ada@example.com', avatar: { name: 'Ada Lovelace' } }, { label: 'Profile' }, { label: 'Sign out' }]}>
	{#snippet trigger({ open })}<Avatar name="Ada Lovelace" /><span data-testid="state">{open ? 'open' : 'closed'}</span>{/snippet}
</MenuButton>
