<script lang="ts">
	import {
		Button, ButtonGroup, SegmentedControl, Tooltip, Menu, MenuButton, ContextMenu, Alert, Callout, Card, Section, Tag, TagInput,
		Spinner, ProgressBar, Skeleton, Breadcrumbs, Divider, Drawer, EmptyState, FormGroup, Input, Avatar, AvatarGroup,
		Tree, Stepper, EditableText, FileUpload, Timeline, ColorPicker, toasts
	} from '$lib';
	import type { MenuEntry, TreeNode, UploadItem } from '$lib';

	const menu: MenuEntry[] = [
		{ heading: 'File' },
		{ label: 'New', icon: 'plus', shortcut: '⌘N', onselect: () => toasts.push('New') },
		{ label: 'Open recent', icon: 'folder', items: [{ label: 'report.csv', onselect: () => toasts.push('report.csv') }, { label: 'More', items: [{ label: 'Deep item', onselect: () => toasts.push('Deep item') }] }] },
		{ label: 'Auto-save', checked: true, onselect: () => toasts.push('Toggled') },
		{ divider: true },
		{ label: 'Delete', icon: 'trash', danger: true, onselect: () => toasts.danger('Deleted') },
		{ label: 'Disabled', disabled: true }
	];

	let confirm = $state(false);
	let drawer = $state(false);
	let seg = $state('week');
	let tags = $state(['alpha', 'beta']);
	let name = $state('Quarterly report');
	let notes = $state('Click to edit this note.\nMultiple lines supported.');
	let color = $state('#1f5fbf');
	let colorA = $state('#e87ba4cc');
	let step = $state(1);
	let files = $state<UploadItem[]>([]);
	let selected = $state<string>();
	let checked = $state<string[]>([]);
	let expanded = $state<string[]>(['src']);

	const tree: TreeNode[] = [
		{ id: 'src', label: 'src', children: [
			{ id: 'lib', label: 'lib', children: [{ id: 'index', label: 'index.ts' }, { id: 'btn', label: 'Button.svelte' }, { id: 'tbl', label: 'DataTable.svelte' }] },
			{ id: 'routes', label: 'routes', children: [{ id: 'page', label: '+page.svelte' }] }
		] },
		{ id: 'remote', label: 'remote (lazy)', hasChildren: true },
		{ id: 'pkg', label: 'package.json' }
	];
	const loadChildren = async (n: TreeNode): Promise<TreeNode[]> => {
		await new Promise((r) => setTimeout(r, 700));
		return [1, 2, 3].map((i) => ({ id: `${n.id}-${i}`, label: `${n.label.split(' ')[0]}-child-${i}` }));
	};

	// Fake uploader with progress + occasional failure
	async function upload(file: File, progress: (p: number) => void, signal: AbortSignal) {
		for (let p = 0; p <= 100; p += 10) {
			await new Promise((r) => setTimeout(r, 120));
			if (signal.aborted) return;
			progress(p);
		}
		if (file.name.includes('fail')) throw new Error('Server rejected the file');
	}
	let pct = $state(35);
</script>

<div class="pg">
	<header><h1>Kit</h1></header>
	<div class="grid">
		<section><h2>Tooltip</h2>
			<div class="row">
				<Tooltip text="Download report"><Button icon="download" variant="tonal" aria-label="Download" /></Tooltip>
				<Tooltip text="Below" placement="bottom"><Button variant="outlined">Hover me</Button></Tooltip>
				<Tooltip text="To the right" placement="right"><Button variant="minimal">Right</Button></Tooltip>
			</div>
		</section>
		<section><h2>Menus</h2>
			<div class="row">
				<MenuButton label="Actions" items={menu} icon="cog" />
				<MenuButton label="More" iconOnly items={menu} variant="tonal" align="end" />
			</div>
			<ContextMenu items={menu}><div class="ctx">Right-click here (or Shift+F10)</div></ContextMenu>
		</section>
		<section><h2>Button group · Segmented</h2>
			<div class="col">
				<ButtonGroup><Button variant="outlined" intent="neutral">Day</Button><Button variant="outlined" intent="neutral">Week</Button><Button variant="outlined" intent="neutral">Month</Button></ButtonGroup>
				<ButtonGroup><Button>Save</Button><Button icon="chevron-down" aria-label="More" /></ButtonGroup>
				<SegmentedControl bind:value={seg} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
				<SegmentedControl size="sm" options={[{ value: 'l', icon: 'menu' }, { value: 'g', icon: 'filter' }]} label="View" />
			</div>
		</section>
		<section><h2>Alert · Drawer</h2>
			<div class="row">
				<Button intent="danger" variant="tonal" onclick={() => (confirm = true)}>Delete…</Button>
				<Button variant="outlined" onclick={() => (drawer = true)}>Open drawer</Button>
			</div>
			<Alert bind:open={confirm} intent="danger" title="Delete project?" confirmLabel="Delete" cancelLabel="Cancel" onconfirm={() => toasts.danger('Project deleted')}>This removes all pipelines and cannot be undone.</Alert>
			<Drawer bind:open={drawer} title="Settings">
				<FormGroup label="Display name" labelFor="dn" helper="Shown to teammates"><Input id="dn" value="Curtis" /></FormGroup>
				{#snippet footer()}<Button variant="minimal" intent="neutral" onclick={() => (drawer = false)}>Close</Button><Button onclick={() => (drawer = false)}>Save</Button>{/snippet}
			</Drawer>
		</section>
		<section class="wide"><h2>Callouts</h2>
			<div class="col">
				<Callout title="Heads up">Primary information for the user.</Callout>
				<Callout intent="success" title="Deployed">Version 2.4.1 is live.</Callout>
				<Callout intent="warning" title="Quota at 90%">
					Upgrade soon to avoid throttling.
					{#snippet actions()}<Button size="sm" variant="tonal" intent="warning">Upgrade</Button>{/snippet}
				</Callout>
				<Callout intent="danger" onclose={() => toasts.push('Dismissed')}>Build failed on step 3.</Callout>
			</div>
		</section>
		<section><h2>Card · Section</h2>
			<div class="col">
				<Card>{#snippet header()}Card title{/snippet}Body content{#snippet footer()}<Button size="sm" variant="minimal">Action</Button>{/snippet}</Card>
				<Card onclick={() => toasts.push('Card clicked')}>Interactive card (button)</Card>
				<Section title="Collapsible section" subtitle="With header actions" collapsible>
					{#snippet actions()}<Button size="sm" variant="minimal" intent="neutral" icon="plus" aria-label="Add" />{/snippet}
					Section body.
				</Section>
			</div>
		</section>
		<section><h2>Tags</h2>
			<div class="row"><Tag>Neutral</Tag><Tag intent="primary" icon="info">Primary</Tag><Tag intent="success">Success</Tag><Tag intent="warning" variant="outlined">Warn</Tag><Tag intent="danger" onremove={() => toasts.push('Removed')}>Removable</Tag></div>
			<div style="height:10px"></div>
			<TagInput label="Labels (Enter, comma or paste)" bind:value={tags} validate={(t) => (t.length > 12 ? 'Max 12 characters' : undefined)} />
		</section>
		<section><h2>Progress</h2>
			<div class="col">
				<div class="row"><Spinner size={16} /><Spinner /><Spinner size={40} /><Spinner value={pct} /></div>
				<ProgressBar value={pct} label="Uploading" showValue />
				<ProgressBar intent="success" value={100} size="sm" />
				<ProgressBar />
				<div class="row"><Button size="sm" variant="outlined" onclick={() => (pct = Math.min(100, pct + 15))}>+15</Button><Button size="sm" variant="outlined" onclick={() => (pct = 0)}>Reset</Button></div>
			</div>
		</section>
		<section><h2>Skeleton</h2>
			<div class="row" style="align-items:flex-start"><Skeleton variant="circle" /><div style="flex:1"><Skeleton lines={3} /></div></div>
			<div style="height:8px"></div><Skeleton variant="rect" />
		</section>
		<section><h2>Breadcrumbs · Divider · Avatar</h2>
			<div class="col">
				<Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Projects', href: '/' }, { label: 'Alpha', href: '/' }, { label: 'Pipelines', href: '/' }, { label: 'Nightly ETL' }]} max={3} />
				<Divider>or</Divider>
				<div class="row"><Avatar name="Ada Lovelace" /><Avatar name="Alan Turing" status="success" /><Avatar name="Grace Hopper" size="lg" status="warning" /><AvatarGroup people={[{ name: 'Ada Lovelace' }, { name: 'Alan Turing' }, { name: 'Grace Hopper' }, { name: 'Linus T' }, { name: 'Ken T' }, { name: 'Dennis R' }]} max={4} /></div>
			</div>
		</section>
		<section><h2>Empty state</h2>
			<EmptyState title="No results" description="Try a different filter or create a new pipeline.">
				{#snippet actions()}<Button icon="plus">New pipeline</Button>{/snippet}
			</EmptyState>
		</section>
		<section><h2>Editable text</h2>
			<div class="col">
				<div style="font-size:20px;font-weight:700"><EditableText bind:value={name} label="Report name" onconfirm={(v) => toasts.success(`Renamed to ${v}`)} /></div>
				<EditableText bind:value={notes} multiline label="Notes" />
			</div>
		</section>
		<section><h2>Color</h2>
			<div class="col"><ColorPicker label="Brand color" bind:value={color} /><ColorPicker label="With opacity" alpha bind:value={colorA} /><p class="v">{color} · {colorA}</p></div>
		</section>
		<section><h2>Tree (checkable, lazy)</h2>
			<div class="box"><Tree nodes={tree} checkable bind:expanded bind:selected bind:checked {loadChildren} /></div>
			<p class="v">selected: {selected ?? '—'} · checked: {checked.length}</p>
		</section>
		<section class="wide"><h2>Stepper</h2>
			<Stepper bind:current={step} steps={[{ id: 'a', label: 'Source', description: 'Pick a dataset' }, { id: 'b', label: 'Transform', description: 'Map columns' }, { id: 'c', label: 'Review', optional: true }, { id: 'd', label: 'Publish' }]}>
				{#snippet panel(i, api)}
					<p style="margin-top:0">Step {i + 1} content.</p>
					<ButtonGroup><Button variant="outlined" intent="neutral" disabled={api.first} onclick={api.prev}>Back</Button><Button disabled={api.last} onclick={api.next}>{api.last ? 'Done' : 'Next'}</Button></ButtonGroup>
				{/snippet}
			</Stepper>
		</section>
		<section class="wide"><h2>File upload (name a file “fail” to see an error)</h2>
			<FileUpload bind:files {upload} accept=".csv,.txt,image/*" maxSize={5 * 1024 * 1024} />
		</section>
		<section class="wide"><h2>Timeline</h2>
			<Timeline items={[
				{ id: '1', time: '09:12', title: 'Deploy started', kind: 'primary', description: 'v2.4.1 → production' },
				{ id: '2', time: '09:14', title: 'Migrations applied', kind: 'success', icon: 'tick' },
				{ id: '3', time: '09:20', title: 'Latency spike detected', kind: 'warning', icon: 'warning', description: 'p95 up 40% in eu-west' },
				{ id: '4', time: '09:31', title: 'Rolled back', kind: 'danger', icon: 'cross' },
				{ id: '5', time: '10:02', title: 'Incident closed' }
			]} />
		</section>
	</div>
</div>

<style>
	.pg { max-width: 1100px; margin: 0 auto; padding: 24px 16px 80px; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 0 0 10px; }
	.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 28px 24px; }
	.wide { grid-column: 1 / -1; }
	.row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
	.col { display: grid; gap: 10px; justify-items: start; }
	.col > :global(*) { max-width: 100%; }
	.ctx { margin-top: 12px; padding: 22px; text-align: center; border: 1.5px dashed var(--tr-outline); border-radius: var(--tr-radius-md); color: var(--tr-on-surface-variant); }
	.box { border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); background: var(--tr-surface-container-low); }
	.v { font: var(--tr-text-sm) var(--tr-font-mono); color: var(--tr-on-surface-variant); }
</style>
