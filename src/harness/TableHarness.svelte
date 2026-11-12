<script lang="ts">
	import { Table } from '#lib';

	let { rows = 3, bare = false, matrix = false, useHead = false, ...rest }: { rows?: number; bare?: boolean; matrix?: boolean; useHead?: boolean; [k: string]: any } = $props();
</script>

{#snippet run(i: number)}<a href="#run-{i}" data-testid="hs-{i}">#{i}</a> <small>10:0{i}</small>{/snippet}
{#snippet headed(c: { header: unknown }, i: number)}<em data-testid="head-{i}">{typeof c.header === 'string' ? c.header : `col${i}`}</em>{/snippet}
{#if matrix}
	<Table
		{...rest}
		caption="Runs"
		columns={['Step', { header: run, align: 'end' }, { header: run, align: 'center' }, ...Array.from({ length: 12 }, () => ({ header: run }))]}
		head={useHead ? headed : undefined}
	>
		{#each Array.from({ length: rows }, (_, i) => i) as i (i)}
			<tr><th scope="row">Step {i}</th>{#each Array.from({ length: 14 }, (_, j) => j) as j (j)}<td>{'cell '.repeat(3)}{i}.{j}</td>{/each}</tr>
		{/each}
	</Table>
{:else if bare}
	<Table {...rest} />
{:else}
	<Table {...rest}>
		{#each Array.from({ length: rows }, (_, i) => i) as i (i)}
			<tr data-testid="row-{i}"><td>Row {i}</td><td>{i * 10}</td><td data-testid="cell-{i}" data-align={i === 0 ? 'end' : undefined}>ok</td></tr>
		{/each}
	</Table>
{/if}
