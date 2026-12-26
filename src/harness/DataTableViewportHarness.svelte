<script lang="ts">
	import { DataTable, Dialog, type Column } from '#lib';

	/**
	 * #427: a maxHeight="viewport" table below 3000px of page, either in a modal Dialog (`mode: 'dialog'`, opened with the `open` prop, with
	 * a slow, far pop-in so a top read mid-animation is visibly off) or in a `position: fixed` panel (`mode: 'fixed'`), neither of which
	 * moves when the page scrolls.
	 */
	let { mode = 'dialog', open = $bindable(false) }: { mode?: 'dialog' | 'fixed'; open?: boolean } = $props();

	type Row = { id: number; name: string };
	const rows: Row[] = Array.from({ length: 120 }, (_, i) => ({ id: i + 1, name: `item-${i + 1}` }));
	const columns: Column<Row>[] = [{ key: 'id', header: '#', width: 70, type: 'number' }, { key: 'name', header: 'Name', width: 160 }];
</script>

<div class="page-427">
	<p>Page content above</p>
</div>
{#if mode === 'dialog'}
	<Dialog bind:open title="Orders" size="lg" class="slow-427">
		<p>Above the table</p>
		<DataTable caption="Orders" {columns} {rows} rowKey={(r) => String(r.id)} pagination pageSize={50} maxHeight="viewport" />
	</Dialog>
{:else}
	<div class="fixed-427">
		<p>Above the table</p>
		<DataTable caption="Orders" {columns} {rows} rowKey={(r) => String(r.id)} pagination pageSize={50} maxHeight="viewport" />
	</div>
{/if}

<style>
	.page-427 { height: 3000px; }
	:global(.slow-427) { --tr-dialog-enter-dur: 500ms; --tr-dialog-enter-y: 150px; }
	.fixed-427 { position: fixed; top: 120px; left: 20px; width: 600px; background: var(--tr-surface); }
</style>
