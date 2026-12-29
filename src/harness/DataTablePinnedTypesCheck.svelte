<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when `Column.pinned` (#436) stops taking 'start' / 'end', or takes other values.
	import { DataTable, type Column } from '#lib';

	type Row = { id: number; name: string };
	const columns: Column<Row>[] = [
		{ key: 'name', header: 'Name', pinned: 'start' },
		{ key: 'id', header: 'ID', pinned: 'end', flex: 1 },
		{ key: 'id', header: 'ID again', pinned: undefined }
	];
	// @ts-expect-error physical sides are not offered: 'start' and 'end' follow the writing direction
	const left: Column<Row> = { key: 'name', header: 'Name', pinned: 'left' };
	// @ts-expect-error not a side
	const yes: Column<Row> = { key: 'name', header: 'Name', pinned: true };
	void [left, yes];
</script>

<DataTable caption="Pinned" {columns} rows={[{ id: 1, name: 'a' }]} rowKey={(r) => String(r.id)} />
