<script lang="ts">
	import { Button, ButtonGroup } from '#lib';
	import { fn } from './kit';

	let { vertical = false, fill = false, count = 2, variant = 'outlined' }: { vertical?: boolean; fill?: boolean; count?: number; variant?: 'filled' | 'outlined' } = $props();
	const click = fn('click');
</script>

<ButtonGroup {vertical} {fill}>
	{#each Array.from({ length: count }) as _, i}
		<Button {variant} intent="neutral" onclick={() => click(i)}>Item {i + 1}</Button>
	{/each}
</ButtonGroup>
