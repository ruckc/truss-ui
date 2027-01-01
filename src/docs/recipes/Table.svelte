<script lang="ts">
	import { Table, Button, MenuButton } from '@ruckc/truss-ui';

	// #449: stacked rows below a container width
	const keys = [
		{ name: 'CI', owner: 'Ada', requests: '1,204', scope: 'read' },
		{ name: 'Laptop', owner: 'Grace', requests: '88', scope: 'write' }
	];
	let narrow = $state(true);
	const stackCode = `<Table caption="API keys" stackBelow={480} columns={[
  { header: 'Name', stack: 'title' },
  { header: 'Owner', stackLabel: true },
  { header: 'Requests', align: 'end', stackLabel: true },
  { header: 'Scope', stack: 'hidden' },
  { header: 'Actions', stack: 'action' }
]}>
  {#each keys as k}
    <tr>
      <td>{k.name}</td><td>{k.owner}</td><td>{k.requests}</td><td>{k.scope}</td>
      <td>
        <!-- names carry the row's title (unique in the table); a button that starts work keeps focus while loading -->
        <Button size="sm" variant="minimal" icon="copy" aria-label="Copy {k.name}" loading={copying === k.name} focusableWhenDisabled />
        <MenuButton size="sm" variant="minimal" iconOnly icon="more" label="More actions for {k.name}"
          items={[{ label: 'Rename', icon: 'edit' }, { divider: true }, { label: 'Revoke', icon: 'trash', danger: true }]} />
      </td>
    </tr>
  {/each}
</Table>`;

	const code = `<Table caption="API keys" columns={['Name', { header: 'Requests', align: 'end' }, '']} dense striped hover>
  <tr><td>CI</td><td>1,204</td><td><Button size="sm">Revoke</Button></td></tr>
  <tr><td>Laptop</td><td>88</td><td><Button size="sm">Revoke</Button></td></tr>
</Table>`;
	const sticky = `<Table caption="Rules" columns={['Tool', 'Mode']} stickyHeader maxHeight="240px">
  {#each rules as r}<tr><td>{r.tool}</td><td>{r.mode}</td></tr>{/each}
</Table>`;
	const matrix = `{#snippet run(i)}<a href="/runs/{i}">#{i}</a> <small>10:0{i}</small>{/snippet}

<Table caption="Runs" columns={['Step', { header: run, align: 'end' }, { header: run }]} stickyFirstColumn stickyHeader maxHeight="240px">
  {#each steps as s}<tr><th scope="row">{s.name}</th>{#each s.runs as r}<td>{r}</td>{/each}</tr>{/each}
</Table>`;
</script>

<h2>Recipe: a small table with row actions</h2>
<p>
	<code>Table</code> is a plain, semantic <code>&lt;table&gt;</code> for a handful of read-only rows. Rows are free-form (<code>tr</code>, <code>td</code>, buttons, inputs),
	and the component adds the header from <code>columns</code>, the caption, spacing, borders and hover from tokens. A column's <code>align</code> applies to its header and
	cells (the first 12 columns; use <code>data-align</code> on a cell otherwise). Reach for <a href="/docs/data-table/">DataTable</a> when you need sorting, filtering,
	virtualization or a grid keyboard model.
</p>
<div class="demo">
	<Table caption="API keys" columns={['Name', { header: 'Requests', align: 'end' }, '']} dense striped hover>
		<tr><td>CI</td><td>1,204</td><td><Button size="sm">Revoke</Button></td></tr>
		<tr><td>Laptop</td><td>88</td><td><Button size="sm">Revoke</Button></td></tr>
	</Table>
</div>
<pre><code>{code}</code></pre>

<h2>Recipe: a sticky header and small screens</h2>
<p>
	The table sits in a focusable, named region that scrolls horizontally on narrow screens. Set <code>maxHeight</code> with <code>stickyHeader</code> to scroll the rows under a fixed header.
</p>
<pre><code>{sticky}</code></pre>

<h2>Recipe: stacked rows on a narrow container</h2>
<p>
	<code>stackBelow</code> turns each row into a block while the table's container is narrower than that many px (a container query, not the viewport).
	Columns map to each row's cells by position and choose their place with <code>stack</code>: <code>'title'</code> leads the block (the first column by default),
	<code>'action'</code> ends the title line, <code>'secondary'</code> (the default) flows under it, after its header when <code>stackLabel</code> is set, and
	<code>'hidden'</code> is not shown (<code>display: none</code>, so screen readers skip it too). The rows keep their table semantics: explicit
	<code>table</code>, <code>row</code>, <code>cell</code> and <code>columnheader</code> roles, and each cell names its header with <code>headers</code>, also on rows added later.
	The header row is visually hidden while stacked, so keep buttons out of it; on a touch screen the row's controls get 44px targets. See
	<a href="/docs/data-table/">DataTable</a> for sorting and the other features in stacked mode.
</p>
<div class="demo">
	<label class="narrow-toggle"><input type="checkbox" bind:checked={narrow} /> Narrow container (320px)</label>
	<div class="stack-box" data-narrow={narrow}>
		<Table caption="API keys" stackBelow={480} columns={[{ header: 'Name', stack: 'title' }, { header: 'Owner', stackLabel: true }, { header: 'Requests', align: 'end', stackLabel: true }, { header: 'Scope', stack: 'hidden' }, { header: 'Actions', stack: 'action' }]}>
			{#each keys as k (k.name)}
				<tr>
					<td>{k.name}</td><td>{k.owner}</td><td>{k.requests}</td><td>{k.scope}</td>
					<td>
						<Button size="sm" variant="minimal" icon="copy" aria-label="Copy {k.name}" />
						<MenuButton size="sm" variant="minimal" iconOnly icon="more" label="More actions for {k.name}" items={[{ label: 'Rename', icon: 'edit' }, { divider: true }, { label: 'Revoke', icon: 'trash', danger: true }]} />
					</td>
				</tr>
			{/each}
		</Table>
	</div>
</div>
<pre><code>{stackCode}</code></pre>

<h2>Recipe: a matrix with a pinned first column and header markup</h2>
<p>
	<code>stickyFirstColumn</code> pins the first column (use <code>&lt;th scope="row"&gt;</code> for the row headers) while the rest scrolls sideways; it gets an opaque
	background and an edge shadow once scrolled, and with <code>stickyHeader</code> the corner cell stays above both axes. A column's <code>header</code> may be a snippet
	that receives the column index, for a link or a second line; or pass a <code>head</code> snippet that renders every header cell from the column and its index. The cells
	stay <code>&lt;th scope="col"&gt;</code>.
</p>
<pre><code>{matrix}</code></pre>

<style>
	.narrow-toggle { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 8px; font-size: var(--tr-text-sm); }
	.stack-box { box-sizing: border-box; width: 640px; max-width: 100%; overflow: hidden; resize: horizontal; }
	.stack-box[data-narrow='true'] { width: 320px; }
	.demo { margin: 12px 0 16px; padding: 16px; border: 1px dashed var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
</style>
