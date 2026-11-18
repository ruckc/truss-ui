<script lang="ts">
	import { SplitPane, DataTable, type Column } from '#lib';
	type Row = { id: number; name: string };
	let { narrow = 'first', boxH = 600 }: { narrow?: 'first' | 'second' | 'stack'; boxH?: number } = $props();
	const columns: Column<Row>[] = [{ key: 'id', header: '#', width: 60 }, { key: 'name', header: 'Name', width: 140 }];
	const rows: Row[] = Array.from({ length: 40 }, (_, i) => ({ id: i + 1, name: `row-${i + 1}` }));
</script>

{#snippet table()}
	<DataTable caption="Fill" {columns} {rows} rowKey={(r) => String(r.id)} height="fill" pagination={false} />
{/snippet}
{#snippet other()}<div data-testid="other">Other pane</div>{/snippet}

<div data-testid="box" style="height:{boxH}px">
	<SplitPane {narrow} size={50} minFirst={0} minSecond={0} first={narrow === 'second' ? other : table} second={narrow === 'second' ? table : other} />
</div>
