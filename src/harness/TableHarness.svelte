<script lang="ts">
	import { Table } from '#lib';

	let { rows = 3, bare = false, ...rest }: { rows?: number; bare?: boolean; [k: string]: any } = $props();
</script>

{#if bare}
	<Table {...rest} />
{:else}
	<Table {...rest}>
		{#each Array.from({ length: rows }, (_, i) => i) as i (i)}
			<tr data-testid="row-{i}"><td>Row {i}</td><td>{i * 10}</td><td data-testid="cell-{i}" data-align={i === 0 ? 'end' : undefined}>ok</td></tr>
		{/each}
	</Table>
{/if}
