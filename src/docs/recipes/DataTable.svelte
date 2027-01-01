<script lang="ts">
	import { Button, DataTable, MenuButton, SegmentedControl, displayValue, type Column, type MenuEntry } from '@ruckc/truss-ui';

	type Row = { id: number; name: string; status: string; due: string; score: number | null };
	const rows: Row[] = [
		{ id: 1, name: 'Alpha', status: 'Live', due: '2024-03-01', score: 1234.5 },
		{ id: 2, name: 'Beta', status: 'Draft', due: '2024-03-02', score: null }
	];
	const columns: Column<Row>[] = [
		{ key: 'name', header: 'Name', sortable: true },
		{ key: 'status', header: 'Status', cell: statusCell },
		{ key: 'due', header: 'Due', type: 'date' },
		{ key: 'score', header: 'Score', type: 'number' }
	];

	const perColumn = `const columns: Column<Row>[] = [
  { key: 'name', header: 'Name' },
  { key: 'status', header: 'Status', cell: statusCell },  // only this column
  { key: 'due', header: 'Due', type: 'date' }              // default rendering
];

{#snippet statusCell(row)}<Badge intent="success">{row.status}</Badge>{/snippet}`;
	const fallback = `<DataTable {columns} {rows} {rowKey}>
  {#snippet cell(row, column, text)}
    {#if column.key === 'name'}
      <a href="/projects/{row.id}">{row.name}</a>
    {:else}
      {text}   <!-- the default: Column.type, Column.format and locale applied -->
    {/if}
  {/snippet}
</DataTable>`;
	const fillCode = `<!-- the parent needs a definite height; a flex item needs min-height: 0 -->
<div style="display:flex; flex-direction:column; height:100vh">
  <header>…</header>
  <div style="flex:1; min-height:0">
    <DataTable caption="Orders" {columns} {rows} {rowKey} virtual pagination={false} height="fill" />
  </div>
</div>`;
	type Item = { id: number; name: string; qty: number | null; status: string };
	let items = $state<Item[]>([
		{ id: 1, name: 'Bolts', qty: 120, status: 'open' },
		{ id: 2, name: 'Nuts', qty: 80, status: 'done' },
		{ id: 3, name: 'Washers', qty: null, status: 'open' }
	]);
	const editColumns: Column<Item>[] = [
		{ key: 'name', header: 'Name', editable: true },
		{ key: 'qty', header: 'Qty', type: 'number', editable: (r) => r.status !== 'done' },
		{ key: 'status', header: 'Status', editable: true, options: ['open', 'done'] }
	];
	let lastCommit = $state('');
	function oncommit(row: Item, key: keyof Item & string, value: unknown) {
		lastCommit = `${row.name}.${key} = ${JSON.stringify(value)}`;
		items = items.map((r) => (r.id === row.id ? { ...r, [key]: value } : r));
	}
	const editCode = `const columns: Column<Item>[] = [
  { key: 'name', header: 'Name', editable: true },                           // Input
  { key: 'qty', header: 'Qty', type: 'number', editable: (r) => !r.locked }, // NumberInput, per row
  { key: 'status', header: 'Status', editable: true, options: ['open', 'done'] } // Select
];

<DataTable {columns} {rows} {rowKey}
  oncommit={(row, key, value) => (rows = rows.map((r) => (r === row ? { ...r, [key]: value } : r)))} />`;
	const editCellCode = `<DataTable {columns} {rows} {rowKey} {oncommit}>
  {#snippet editCell({ row, column, value, set, commit, cancel })}
    <input aria-label={column.header} {value} oninput={(e) => set(e.currentTarget.value.trim())} />
    <button type="button" onclick={() => commit(null)}>Clear</button>
  {/snippet}
</DataTable>`;
	const dndCode = `<Tree nodes={folders} draggable bind:selected={current}
  canDropExternal={(payload, folder) => !payload.items.some((f) => inside(folder.id, f.id))}
  ondropexternal={(payload, folder) => move(payload.items, folder.id)}
  ondrop={(nodes, folder) => move(nodes, folder.id)} />

<DataTable caption="Files" {columns} {rows} {rowKey} selectable bind:checked
  dragRows={(rows) => ({ type: 'files', items: rows, label: rows.length === 1 ? rows[0].name : rows.length + ' items' })}
  canDropOnRow={(payload, row) => row.isFolder}
  ondroprow={(payload, row) => move(payload.items, row.id)}
  rowMenu={(row) => [{ label: 'Move to…', items: folders.map((f) => ({ label: f.name, onselect: () => move([row], f.id) })) }]} />`;
	const visCode = `const columns: Column<Feature>[] = [
  { key: 'name', header: 'Name' },
  { key: 'area', header: 'Area', type: 'number' },
  { key: 'wkt', header: 'Geometry', hidden: true }   // starts hidden
];
let hidden = $state<string[]>();   // undefined: Column.hidden (or the stored state) applies

<DataTable {columns} {rows} {rowKey} columnMenu bind:hiddenColumns={hidden} persist="parcels-table" />
<Button onclick={() => (hidden = [])}>Show all columns</Button>`;
	const headMenuCode = `<DataTable {columns} {rows} {rowKey} filterable="menu" columnMenu
  headerMenu={(column) => [
    { label: 'Rename column', icon: 'edit', onselect: () => rename(column.key) },
    { label: 'Delete column', icon: 'trash', danger: true, onselect: () => remove(column.key) }
  ]} />`;
	const syncCode = `let table: DataTable<Feature>;
let selected = $state<string>();

// map → table: setting selected scrolls the row into view (its page, a virtual list, a collapsed group or tree parent)
map.on('click', (e) => (selected = e.features[0]?.id));

<DataTable bind:this={table} bind:selected {columns} {rows} {rowKey} virtual pagination={false} />

// or scroll without selecting; resolves to false when no visible row has the key
await table.scrollToRow('parcel-42');`;
	const hoverCode = `let hovered = $state<string>();

<DataTable {columns} {rows} {rowKey}
  onrowhover={(row) => (hovered = row?.id)}
  onfocusrow={(row) => (hovered = row.id)}
  highlighted={hovered ? [hovered] : []} />

<ParcelMap {features} highlight={hovered} onhover={(id) => (hovered = id)} />`;
	const remoteCode = `let page = $state(Number(url.searchParams.get('page') ?? 1));
let pageSize = $state(25);
let rows = $state<Entity[]>([]);
let total = $state(0); // a number from the start (not undefined): the table pages on the server from the first render
let stale = $state(true);
let ctrl: AbortController | undefined;

async function onquery({ filters, sort, search, page, pageSize }: DataTableQuery) {
  ctrl?.abort();
  ctrl = new AbortController();
  stale = true;
  const params = new URLSearchParams({ q: search, page: String(page), size: String(pageSize), filters: JSON.stringify(filters) });
  if (sort) params.set('sort', \`\${sort.key}:\${sort.dir}\`);
  const res = await fetch(\`/api/entities?\${params}\`, { signal: ctrl.signal });
  ({ rows, total } = await res.json()); // rows: this page only; total: every match on the server
  stale = false;
}

<DataTable caption="Entities" {columns} {rows} {rowKey} remote {total} {stale} {onquery}
  bind:page bind:pageSize searchable filterable="menu" />`;
	const searchCode = `let q = $state('');

<!-- the built-in field in the bar -->
<DataTable {columns} {rows} {rowKey} searchable bind:search={q} filterable="menu" />

<!-- or your own control -->
<SearchField bind:value={q} />
<DataTable {columns} {rows} {rowKey} search={q} />`;
	// an attribute table: one layer's features, many properties, the name kept in view (#436)
	type Feature = Record<string, string | number> & { fid: number; name: string };
	const props = ['kind', 'county', 'owner', 'zoning', 'use', 'built', 'storeys', 'area', 'assessed', 'updated'];
	const features: Feature[] = Array.from({ length: 12 }, (_, i) => ({
		fid: i + 1, name: ['Oak Hall', 'Mill Lot', 'Pier 4', 'Old Depot', 'Kiln Yard', 'North Field'][i % 6] + (i >= 6 ? ' B' : ''),
		...Object.fromEntries(props.map((p, k) => [p, k >= 6 ? (i + 1) * (k + 3) * 11 : `${p}-${(i % 4) + 1}`]))
	}));
	let pinnedName = $state(true);
	// #449: stacked rows below a container width
	type Job = { id: number; name: string; status: string; owner: string; updated: string; notes: string };
	const jobs: Job[] = [
		{ id: 1, name: 'Nightly backup', status: 'Running', owner: 'Ada', updated: '2026-12-30', notes: 'S3, 30 days' },
		{ id: 2, name: 'Thumbnail rebuild', status: 'Paused', owner: 'Grace', updated: '2026-12-28', notes: 'Waits on storage' },
		{ id: 3, name: 'Search reindex', status: 'Failed', owner: 'Linus', updated: '2026-12-31', notes: 'Retry at 02:00' }
	];
	const jobMenu = (j: Job): MenuEntry[] => [
		{ label: 'Duplicate', icon: 'copy' },
		{ label: 'Share', icon: 'share' },
		{ divider: true },
		{ label: 'Delete', icon: 'trash', danger: true, onselect: () => (lastAction = `Delete ${j.name}`) }
	];
	let lastAction = $state('');
	let saving = $state<number>();
	let stackW = $state('360');
	const jobColumns: Column<Job>[] = [
		{ key: 'name', header: 'Job', sortable: true, stack: 'title' },
		{ key: 'status', header: 'Status', stackLabel: true },
		{ key: 'owner', header: 'Owner', stackLabel: true },
		{ key: 'updated', header: 'Updated', type: 'date', sortable: true },
		{ key: 'notes', header: 'Notes', stack: 'hidden', width: 200 },
		{ key: 'id', header: 'Actions', stack: 'action', width: 100, cell: jobActions }
	];
	const stackCode = `const columns: Column<Job>[] = [
  { key: 'name', header: 'Job', sortable: true, stack: 'title' },
  { key: 'status', header: 'Status', stackLabel: true },        // secondary (the default), after its header
  { key: 'owner', header: 'Owner', stackLabel: true },
  { key: 'updated', header: 'Updated', type: 'date', sortable: true },
  { key: 'notes', header: 'Notes', stack: 'hidden' },           // not shown while stacked (nor read)
  { key: 'id', header: 'Actions', stack: 'action', cell: actions }
];

{#snippet actions(job)}
  <!-- one main action as an icon button, everything else in the ⋯ menu, destructive last after a divider.
       Both names carry the row's title, so they are unique in the table; loading + focusableWhenDisabled keeps focus while it works -->
  <Button size="sm" variant="minimal" icon="edit" aria-label="Edit {job.name}" loading={saving === job.id} focusableWhenDisabled onclick={() => edit(job)} />
  <MenuButton size="sm" variant="minimal" iconOnly icon="more" label="More actions for {job.name}" items={[
    { label: 'Duplicate', icon: 'copy', onselect: () => duplicate(job) },
    { label: 'Share', icon: 'share', onselect: () => share(job) },
    { divider: true },
    { label: 'Delete', icon: 'trash', danger: true, onselect: () => remove(job) }
  ]} />
{/snippet}

<DataTable caption="Jobs" {columns} {rows} rowKey={(j) => String(j.id)} stackBelow={560} />`;
	const attrColumns: Column<Feature>[] = $derived([
		{ key: 'name', header: 'Name', width: 120, sortable: true, pinned: pinnedName ? 'start' : undefined },
		...props.map((p, k): Column<Feature> => ({ key: p, header: p[0].toUpperCase() + p.slice(1), width: 120, type: k >= 6 ? 'number' : undefined })),
		{ key: 'fid', header: 'FID', width: 70, type: 'number', pinned: 'end' }
	]);
	const pinCode = `const columns: Column<Feature>[] = [
  { key: 'name', header: 'Name', width: 120, pinned: 'start' },   // stays in view at the start edge
  ...props.map((p) => ({ key: p, header: p, width: 120 })),
  { key: 'fid', header: 'FID', width: 70, pinned: 'end' }        // and this one at the end edge
];

<DataTable caption="Parcels" {columns} rows={features} rowKey={(f) => String(f.fid)} selectable columnMenu />`;
	const pinMenuCode = `let pins = $state<Record<string, 'start' | 'end' | undefined>>({ name: 'start' });
const columns = $derived(base.map((c) => ({ ...c, pinned: pins[c.key] })));

<DataTable {columns} {rows} {rowKey}
  headerMenu={(column) => [
    column.pinned
      ? { label: 'Unpin', icon: 'pin', onselect: () => (pins[column.key] = undefined) }
      : { label: 'Pin to start', icon: 'pin', onselect: () => (pins[column.key] = 'start') }
  ]} />`;
	const dv = `import { displayValue } from '@ruckc/truss-ui';

{displayValue(row, column, locale)}   // same text the table shows by default`;
</script>

{#snippet statusCell(row: Row)}<strong>{row.status}</strong>{/snippet}
{#snippet cell(row: Row, column: Column<Row>, text: string)}{#if column.key === 'name'}<em>{row.name}</em>{:else}{text}{/if}{/snippet}

<h2>Recipe: custom cells for some columns</h2>
<p>
	There are two levels, and they behave differently. A <strong>column-level</strong> <code>Column.cell</code> affects only that column; every other
	column still renders its default formatted text. The <strong>table-level</strong> <code>cell</code> snippet replaces the rendering of every column
	(a column it does not handle renders nothing unless you render the <code>text</code> it receives as its third argument). Reach for
	<code>Column.cell</code> when you customise a few columns, and for the table-level snippet when you want one renderer for all of them.
</p>
<p>
	Give a column its own <code>cell</code> snippet to render only that column; it receives the row and wins over the table-level
	<code>cell</code>. Every other column keeps the default rendering.
</p>
<div class="demo">
	<DataTable caption="Per-column cell" {columns} {rows} rowKey={(r) => String(r.id)} />
</div>
<pre><code>{perColumn}</code></pre>

<h2>Recipe: a table-level cell with a default fallback</h2>
<p>
	The table-level <code>cell</code> snippet is called for every column without its own <code>cell</code>. Its third argument,
	<code>text</code>, is the default display text, so you customise some columns and render <code>{'{text}'}</code> for the rest instead of
	reformatting numbers and dates yourself. Custom cells are display only: sorting, filtering and CSV / JSON export keep using the raw value and
	<code>Column.format</code>.
</p>
<div class="demo">
	<DataTable caption="Table-level cell" columns={columns.map((c) => ({ ...c, cell: undefined }))} {rows} rowKey={(r) => String(r.id)} {cell} />
</div>
<pre><code>{fallback}</code></pre>

<h2>Recipe: fill the parent's height</h2>
<p>
	<code>maxHeight</code> takes any CSS length, but a percentage such as <code>maxHeight="100%"</code> has nothing to resolve against while the
	table itself is as tall as its content, so the scroll area is unbounded and a virtual table renders every row. Use <code>height="fill"</code>
	instead: the table takes the full height of its parent and the rows scroll inside it, also when there are only a few rows
	(<code>maxHeight</code> is ignored). The parent must have a definite height: a fixed size, a flex or grid item sized by its container
	(give a flex item <code>min-height: 0</code>), or a <code>height: 100%</code> chain up to a sized ancestor. With <code>virtual</code>, the
	window and keyboard paging follow the parent as it resizes.
</p>
<pre><code>{fillCode}</code></pre>

<h2>Recipe: fit a page-level table to the viewport</h2>
<p>
	The default <code>maxHeight</code> of 420px holds the toolbar, the rows and the pager, so a 25-row page shows about eleven rows at a time.
	For a table that is the main content of a page, <code>maxHeight="viewport"</code> lets it reach down to 16px above the bottom of the
	viewport from where its top sits in the page, and never below 240px. It uses <code>100dvh</code>, so it follows window resizes and a phone's
	collapsing browser toolbar, and it measures its top again when content above it grows, shrinks, appears or goes (a banner, a filter panel).
	Scrolling the page does not change it. Inside a modal <code>Dialog</code>, a popover or a <code>position: fixed</code> panel, which stay put
	when the page scrolls, the top is measured in that container, and measured again once its opening animation ends. Like any value but a
	percentage, it caps the whole table: a short page stays short. Without a DOM (on the server) the cap assumes the top sits 17rem down, so the
	first paint is a little short rather than past the fold, and it is refined after mount. It is set through the stylesheet and the CSSOM, so it works under a strict
	Content Security Policy.
</p>
<pre><code>{'<DataTable caption="Orders" {columns} {rows} rowKey={(r) => r.id} pageSize={25} maxHeight="viewport" />'}</code></pre>

<h2>Recipe: inline cell editing</h2>
<p>
	Mark columns <code>editable</code> (or give a function to decide per row). Press the Right Arrow on a row to move into its cells, then Enter or F2
	(or double-click) to edit. Enter saves, Escape cancels, Tab and Shift+Tab save and jump to the next or previous editable cell, and clicking
	elsewhere saves. The default editor is an Input, a NumberInput for <code>type: 'number'</code> (the value is a number or <code>null</code>), or a
	Select when the column has <code>options</code> (strings or <code>{'{ value, label }'}</code>). Each editor is labelled by the column header and the
	grid announces edit mode to screen readers. The table never changes <code>rows</code>: apply the value in <code>oncommit(row, key, value)</code>,
	which is not called when the value is unchanged. Row focus, <code>onactivate</code>, <code>rowMenu</code>, copy and selection behave as before.
</p>
<div class="demo">
	<DataTable caption="Editable items" columns={editColumns} rows={items} rowKey={(r) => String(r.id)} pagination={false} {oncommit} />
	<p>Last commit: <code>{lastCommit || 'none yet'}</code></p>
</div>
<pre><code>{editCode}</code></pre>
<p>
	For other editors, pass an <code>editCell</code> snippet. It receives <code>{'{ row, column, value, set, commit, cancel }'}</code>: call <code>set(v)</code>
	as the user types so Enter, Tab and click-outside save it, <code>commit(v)</code> to save immediately, or <code>cancel()</code>. The first
	focusable element in the snippet gets focus.
</p>
<pre><code>{editCellCode}</code></pre>

<h2>Recipe: drag rows to a folder (file browser move)</h2>
<p>
	Rows and tree nodes share one drag payload, <code>{'{ type, items, label }'}</code> (<code>label</code> is the drag image text, such as "3 items").
	<code>dragRows(rows)</code> makes rows draggable: it receives the checked rows when you press one of them, else just that row, and returns the
	payload (or <code>null</code> to veto). Drop it on a <code>Tree</code> node (<code>ondropexternal</code>, vetoed by <code>canDropExternal</code>) or on a row of
	any table with <code>ondroprow</code> (vetoed by <code>canDropOnRow</code>). A tree node dragged out of a <code>draggable</code> Tree carries its nodes the same way
	(override with <code>Tree.dragPayload</code>). The target shows a highlight, Escape cancels, and the result is announced to screen readers. Neither component moves
	data: apply the move in your callback. The keyboard alternative is Ctrl+X on a row or node, then Ctrl+V on a target, and the app can add a "Move to…" entry
	to <code>rowMenu</code>. Touch: rows keep native scrolling, so use the menu or the keyboard keys there.
</p>
<pre><code>{dndCode}</code></pre>

<h2>Recipe: column visibility</h2>
<p>
	<code>Column.hidden</code> hides a column the first time it appears (including columns added after mount, when <code>columns</code> changes), unless the user or the app already chose, and <code>bind:hiddenColumns</code> holds the keys of the hidden columns: the built-in
	Columns menu (<code>columnMenu</code>) and a heading's Hide column write it, and the app can set it to drive its own controls. The last visible
	column is never hidden; a value that hides every column keeps the first one. With <code>persist</code>, the widths and the user's per-column choices are stored as
	<code>{'{ widths, shown: [key], hidden: [key] }'}</code> and restored on mount: only columns the user explicitly showed or hid are listed, so
	<code>Column.hidden</code> keeps applying to every column they never touched, including ones that appear later. Values stored by older versions
	still restore (the widths object alone means no visibility choices; <code>{'{ widths, hidden }'}</code> lists user-hidden keys). Writing
	<code>hiddenColumns</code> counts as a choice for each key you add (hidden) or remove (shown). A <code>hiddenColumns</code> passed at mount wins
	over the stored one, so leave it <code>undefined</code> when you want the stored state.
</p>
<pre><code>{visCode}</code></pre>

<h2>Recipe: column actions in the heading menu</h2>
<p>
	<code>headerMenu(column)</code> returns <code>MenuEntry</code> items (the same entries as <code>Menu</code>: icons, dividers, headings, submenus,
	links) for a column's heading menu. They come after the built-in sort, filter and Hide column entries, below a divider. A column with app entries
	gets the heading menu even without <code>filterable="menu"</code>: a menu button in its heading, right-click, Shift+F10 or the Menu key. Return an
	empty list for columns without actions. Choosing an entry closes the menu and returns focus to the heading.
</p>
<pre><code>{headMenuCode}</code></pre>

<h2>Recipe: follow the focused row</h2>
<p>
	<code>onfocusrow(row)</code> reports every change of the focused row: the row itself taking focus, a click on one of its cells, the arrow keys
	(also between cells in cell-navigation mode) and a programmatic <code>focus()</code>. It is called once per change, so moving between the cells
	of one row does not call it again, and focus on a row's inner controls (its checkbox, expander or an editor) does not count. Use it to highlight
	the matching feature on a map while the user walks the table with the keyboard.
</p>
<pre><code>{'<DataTable {columns} {rows} {rowKey} onfocusrow={(row) => (hovered = row.id)} />'}</code></pre>

<h2>Recipe: sync the selection from a map</h2>
<p>
	When the app changes <code>selected</code> (not a click or key in the table), the row is scrolled into view: a paged table switches to the
	row's page, a virtual list scrolls to it, and a collapsed group or tree parent around it opens. Focus stays where it is, so a map click does not
	pull the keyboard into the table, and a row already in view does not move. <code>scrollToRow(key)</code>, reached with <code>bind:this</code>,
	does the same without selecting and resolves to whether the row was found (a row the filters hide is not).
</p>
<pre><code>{syncCode}</code></pre>

<h2>Recipe: highlight the same record in a table and a map</h2>
<p>
	<code>onrowhover(row)</code> reports the row under the pointer, once per change, and <code>null</code> when the pointer leaves the rows.
	<code>highlighted</code> is the other direction: the keys of the rows to show as hovered. Keep one shared id and both views light up together. Touch
	has no hover and the keyboard has focus instead, so set the same id from <code>onfocusrow</code> (a tap focuses the row too).
	<code>highlighted</code> is visual only: it does not scroll; call <code>scrollToRow(key)</code> if the row may be out of view.
</p>
<pre><code>{hoverCode}</code></pre>

<h2>Recipe: quick search</h2>
<p>
	<code>search</code> (bindable) keeps the rows where any visible column's display text contains the query: the text <code>displayValue</code>
	returns, so formatted numbers and dates match as shown, also for a column with a <code>cell</code> snippet. Case and accents are ignored
	("elo" finds "Élodie"). It combines with the column filters and the sort, returns to the first page, and in a tree keeps the parents of matching
	rows. <code>searchable</code> adds a search field to the bar, next to the Columns and Copy / Export buttons; it commits after the same debounce as
	the typed filters (<code>filterDelay</code>), and at once on Enter or clear. Its placeholder and accessible names are the <code>search</code>,
	<code>searchPlaceholder</code> and <code>clearSearch</code> labels. With <code>remote</code>, the table only reports <code>search</code> for your
	data source to apply.
</p>
<div class="demo">
	<DataTable caption="Searchable" {columns} {rows} rowKey={(r) => String(r.id)} searchable pagination={false} />
</div>
<pre><code>{searchCode}</code></pre>

<h2>Recipe: server paging (remote with a total)</h2>
<p>
	With <code>remote</code> the table never filters, sorts or slices on its own: it reports <code>filters</code>, <code>sort</code> and <code>search</code>
	and shows <code>rows</code> as they are. Add <code>total</code>, the number of rows the server has for the current query, and the paging moves to the server too (#414):
	<code>rows</code> is taken as the current page, the built-in pager counts its pages from <code>total</code> ("26–50 of 1,240") and its Previous / Next buttons set
	<code>page</code>. <code>onquery</code> receives the whole query, <code>{'{ filters, sort, search, page, pageSize }'}</code>, once on mount and whenever a part of it
	changes (typed filters and the search after their debounce); a filter, sort or search change made in the table (the filter row, the column menu, a header sort,
	the search field) returns to page 1 in the same call, so one change makes one request. Filters, sort or search the app sets through their bindings (a back
	navigation restoring them from the URL) leave <code>page</code> as the app sets it, even when it is the page already shown; set <code>page = 1</code> yourself
	when an app-side change should start over.
	<code>page</code> (1-based) and <code>pageSize</code> are bindable, so the page can live in the URL; start <code>total</code> at a number (0) and set <code>stale</code> while a page loads, and a restored
	<code>page</code> is not pulled back to 1 before the first answer arrives (rows and a positive <code>total</code> already there at mount, from a
	<code>load</code> function, count as that answer, so a page past the end is still pulled back when <code>onquery</code> skips its first call). The pager is the same accessible <code>Pagination</code> (a labelled navigation landmark,
	the range as text, disabled buttons at the ends; its texts come from <code>paginationLabels</code>), and "Select all rows on this page" selects the server page.
</p>
<p>
	A remote table without <code>total</code> behaves as before: it pages whatever <code>rows</code> it is given. A continuous or virtual remote list
	(<code>pagination={'{false}'}</code> with <code>hasMore</code> / <code>onloadmore</code>) keeps loading as you scroll, can ignore <code>page</code>, and shows <code>total</code> as its row count.
</p>
<pre><code>{remoteCode}</code></pre>

<h2>Recipe: an attribute table with a pinned name column</h2>
<p>
	A feature layer has many properties, so its attribute table scrolls sideways, and the row's name must stay in view while it does. Set
	<code>pinned: 'start'</code> on the column: it sticks to the start edge (the left, or the right in a right-to-left page) while the other
	columns scroll under it, and <code>pinned: 'end'</code> sticks a column to the other edge. Several pinned columns stack side by side in
	the order they are declared, the start group after the <code>selectable</code> checkbox column, which sticks with them. A pinned column is shown in its group wherever
	it is declared (start group, the other columns, end group), and the Columns menu, keyboard navigation, copy and export follow that display order, and a faint shadow on the group's inner edge
	appears only while rows are scrolled under it. Resizing moves the pinned columns after it as you drag, hiding a pinned column in the
	Columns menu closes the gap, and keyboard navigation scrolls a cell that would sit under a pinned column back into view, as does an
	editor opening from the keyboard. On a narrow table, a phone say, pinned columns would leave no room for the rest, so the groups stop sticking:
	the end group only sticks while both groups (and the checkbox column) take at most 60% of the width, the start group while it alone does, and the order
	stays as it is. With <code>width="fill"</code> a pinned column keeps its width and takes no leftover space unless you give it <code>flex</code>.
	The offsets are set through the CSSOM and a nonced first-paint rule, so pinning works under a strict Content Security Policy.
</p>
<div class="demo">
	<label class="pin-toggle"><input type="checkbox" bind:checked={pinnedName} /> Pin the name column</label>
	<div class="narrow">
		<DataTable caption="Parcel attributes" columns={attrColumns} rows={features} rowKey={(f) => String(f.fid)} selectable columnMenu pagination={false} maxHeight="300px" />
	</div>
</div>
<pre><code>{pinCode}</code></pre>
<p>
	DataTable has no drag-reordering of columns, so a column only joins or leaves a pinned group when the app changes <code>pinned</code>: offer
	it from the column's heading menu, for example.
</p>
<pre><code>{pinMenuCode}</code></pre>

<h2>Recipe: stacked rows on a narrow container</h2>
<p>
	In a side panel or on a phone a table of six columns scrolls sideways. With <code>stackBelow={'{560}'}</code> each row becomes a block while the table
	is narrower than 560px: the table's own width (a container query on its root), never the viewport's, so the same page can show it as a table in a
	wide column and as blocks in a narrow one. Each column chooses its place with <code>stack</code>: the <code>'title'</code> leads the block (by default
	the first column), the <code>'action'</code> column sits at the end of the title line, <code>'secondary'</code> columns (the default) flow under them,
	each after its header when the column sets <code>stackLabel</code>, and <code>'hidden'</code> columns are not shown. Above the width it is the normal
	table with every column. Drag the corner of the box below, or pick a width.
</p>
<div class="demo">
	<SegmentedControl label="Container width" size="sm" bind:value={stackW} options={[{ value: '360', label: '360px' }, { value: '480', label: '480px' }, { value: '720', label: '720px' }]} />
	<div class="stack-box" data-w={stackW}>
		<DataTable caption="Jobs" columns={jobColumns} rows={jobs} rowKey={(j) => String(j.id)} stackBelow={560} selectable pagination={false} maxHeight="420px" />
	</div>
	{#if lastAction}<p class="stack-note">{lastAction}</p>{/if}
</div>
{#snippet jobActions(j: Job)}
	<Button size="sm" variant="minimal" icon="edit" aria-label="Edit {j.name}" loading={saving === j.id} focusableWhenDisabled onclick={() => { lastAction = `Edit ${j.name}`; saving = j.id; setTimeout(() => (saving = undefined), 1500); }} />
	<MenuButton size="sm" variant="minimal" iconOnly icon="more" label="More actions for {j.name}" items={jobMenu(j)} />
{/snippet}
<pre><code>{stackCode}</code></pre>
<p>
	Screen readers still get a grid: the elements stay a table, with explicit <code>row</code>, <code>gridcell</code>, <code>columnheader</code> and
	<code>rowgroup</code> roles (a browser may drop the implicit ones when <code>display</code> changes), and every cell names its column header with
	<code>headers</code>. The header row is out of sight but stays in the accessibility tree, its sort buttons leave the Tab order, and a
	<strong>Sort by</strong> control above the blocks lists each sortable column in both directions. A hidden column is <code>display: none</code> while stacked,
	so it is hidden from assistive technology too; the label before a secondary cell is <code>aria-hidden</code>, since its column header is already announced.
	On a touch screen the action buttons, checkboxes and twisties are 44px targets.
	The table does not render the row's actions itself: name each one after its row (<code>Edit Nightly backup</code>, <code>More actions for Nightly backup</code>), so every
	name is unique in the table and still says which row it acts on when the block is read out of context, and give a button that starts work
	<code>loading</code> with <code>focusableWhenDisabled</code>: it becomes soft disabled (<code>aria-disabled</code>, <code>aria-busy</code>) instead of natively disabled, so keyboard focus stays on it instead of falling to the page.
</p>
<p>
	The other features in stacked mode: checkboxes (<code>selectable</code>) start each block and the select-all checkbox stays above them; pinned columns do not stick;
	group headers become full-width blocks, and in <code>groupMode="span"</code> every block shows its group value; inline editing, detail rows, trees, drag and drop
	and the row menu work as in the table; column resizing is off. Two things are not supported and warn in development: <code>virtual</code> (a virtual table never stacks,
	its rows must all be one height), and the filter row and heading menus of <code>filterable</code>, which are hidden while stacked (the filters keep applying, and
	<code>searchable</code> and Clear filters stay). <code>Table</code> takes the same <code>stackBelow</code> and the same <code>stack</code> and <code>stackLabel</code> on its columns.
</p>

<h2>Recipe: displayValue</h2>
<p>
	<code>displayValue(row, column, locale?)</code> is the function the table uses for default cell text: <code>Column.format</code> if set,
	otherwise the value formatted by <code>Column.type</code> (numbers, dates and datetimes follow <code>locale</code>; null shows nothing). It is
	exported from the package, so a snippet can call it directly, for example to build a label that mixes default text with your own markup:
	<code>{displayValue(rows[0], columns[3], 'en-US')}</code>.
</p>
<pre><code>{dv}</code></pre>

<style>
	.narrow { max-width: 560px; }
	/* the live stacked example: a box the reader can resize (or set with the buttons) */
	.stack-box { box-sizing: border-box; max-width: 100%; margin-top: 12px; padding: 8px; overflow: hidden; resize: horizontal; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-sm); }
	.stack-box[data-w='360'] { width: 360px; }
	.stack-box[data-w='480'] { width: 480px; }
	.stack-box[data-w='720'] { width: 720px; }
	.stack-note { margin: 8px 0 0; font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	.pin-toggle { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: var(--tr-text-sm); }
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
