<script lang="ts">
	import { Shell, Drawer, DataTable, GridLayout, KanbanBoard, Tree, ChipGroup, Select, Popover, Menu, ContextMenu, Tooltip, Dialog, Button } from '#lib';
	import { ToolCall } from '@ruckc/truss-chat';

	/** A layered surface (`kind`) opened inside a docked Drawer on its own, or inside the Shell's bottom sheet or (`aside`, #386) its docked aside with `asideCloseOnEscape`. */
	let { host = 'shell', kind = 'tool' }: { host?: 'shell' | 'aside' | 'drawer' | 'nested' | 'indialog'; kind?: 'tool' | 'select' | 'menu' | 'context' | 'tooltip' | 'nested' | 'button-tip' | 'chips' | 'surface' | 'table' | 'kanban' | 'tree' | 'grid' } = $props();

	let open = $state(true);
	let outer = $state(true);
	let dlg = $state(false);
	let pop = $state(false);
	let popAnchor = $state<HTMLElement>();
	let nestedAnchor = $state<HTMLElement>();
	let wrap = $state(true);
	let sel = $state('b');
	let columns = $state([{ id: 'todo', title: 'To do', items: [{ id: 'x', title: 'Write spec' }] }, { id: 'done', title: 'Done', items: [] }]);
	let tiles = $state([{ id: 'a', x: 0, y: 0, w: 2, h: 1 }]);
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Bravo' }];
	const items = [{ label: 'Copy', onselect: () => {} }, { label: 'Paste', onselect: () => {} }];
</script>

{#snippet content()}
	<div data-testid="layers">
		{#if kind === 'tool'}
			<ToolCall variant="chip" name="read_file" status="completed" input="a.ts" output="ok" details="dialog" />
		{:else if kind === 'select'}
			<Select label="Pick" options={options} bind:value={sel} />
		{:else if kind === 'menu'}
			<span bind:this={popAnchor} class="tr-anchor"><Button onclick={() => (pop = !pop)}>Actions</Button></span>
			<Popover bind:open={pop} anchor={popAnchor}><Menu {items} label="Actions menu" autofocus /></Popover>
		{:else if kind === 'context'}
			<ContextMenu {items}><p data-testid="ctx-target">Right-click me</p></ContextMenu>
		{:else if kind === 'tooltip'}
			<Tooltip text="Helpful hint" delay={0}><Button>Hover me</Button></Tooltip>
		{:else if kind === 'chips'}
			<ChipGroup label="Filters" options={[{ value: 'a', label: 'Alpha', description: 'First chip' }, { value: 'b', label: 'Bravo', description: 'Second chip' }]} />
		{:else if kind === 'surface'}
			<div data-tr-popover data-testid="surface" tabindex="-1">A surface that handles nothing</div>
		{:else if kind === 'table'}
			<DataTable caption="Parts" columns={[{ key: 'name', header: 'Name', editable: true }]} rows={[{ name: 'Bolt' }, { name: 'Nut' }]} rowKey={(r) => r.name} pagination={false} />
		{:else if kind === 'kanban'}
			<KanbanBoard bind:columns label="Work" draggable />
		{:else if kind === 'tree'}
			<Tree nodes={[{ id: 'one', label: 'One' }, { id: 'two', label: 'Two' }]} label="Files" draggable ondrop={() => {}} />
		{:else if kind === 'grid'}
			<GridLayout bind:items={tiles} cols={4} rowHeight={60} editable>{#snippet tile()}<span data-testid="tile">Tile</span>{/snippet}</GridLayout>
		{:else if kind === 'button-tip'}
			<Button shortcut="mod+k" aria-label="Info">Info</Button>
		{:else}
			<Button onclick={() => (dlg = true)}>Open dialog</Button>
			<Dialog bind:open={dlg} title="Inner dialog">
				<span bind:this={nestedAnchor} class="tr-anchor"><Button onclick={() => (pop = !pop)}>Inner popover</Button></span>
				<Popover bind:open={pop} anchor={nestedAnchor} fixed={false}><p data-testid="nested-pop">Popover body</p></Popover>
			</Dialog>
		{/if}
	</div>
{/snippet}

<span data-testid="open-state">{open}</span>
{#if host === 'nested'}
	<span data-testid="outer-state">{outer}</span>
	<div style="display:flex;height:480px;width:700px">
		<Drawer bind:open={outer} modal={false} position="right" title="Outer" size="md">
			<Drawer bind:open modal={false} position="right" title="Inner" size="sm">{@render content()}</Drawer>
		</Drawer>
	</div>
{:else if host === 'indialog'}
	<Dialog bind:open={wrap} title="Around">
		<div style="display:flex;height:240px;width:500px">
			<Drawer bind:open modal={false} position="right" title="Details" size="md">{@render content()}</Drawer>
		</div>
	</Dialog>
{:else if host === 'drawer'}
	<div style="display:flex;height:480px;width:700px">
		<div style="flex:1">Main</div>
		<Drawer bind:open modal={false} position="right" title="Details" size="md">{@render content()}</Drawer>
	</div>
{:else if host === 'aside'}
	<div style="position: fixed; inset: 0; z-index: 10; background: var(--tr-surface); overflow: hidden;">
		<Shell bind:asideOpen={open} asideCloseOnEscape aside={dockedAside}><p>Main content</p></Shell>
	</div>
{:else}
	<div style="position: fixed; inset: 0; z-index: 10; background: var(--tr-surface); overflow: hidden;">
		<Shell bind:asideOpen={open} breakpoint={840} asideNarrow="sheet" header={undefined} sidebar={undefined} footer={undefined} {aside}>
			<p>Main content</p>
		</Shell>
	</div>
{/if}

{#snippet aside()}{@render content()}{/snippet}
{#snippet dockedAside()}<button type="button" onclick={() => (open = false)}>Close drawer</button>{@render content()}{/snippet}
