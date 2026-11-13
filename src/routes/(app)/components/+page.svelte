<script lang="ts">
	import { Button, SplitButton, Input, Select, Badge, DataTable, Dialog, Icon, toasts } from '#lib';
	import type { Column } from '#lib';

	type Job = { id: string; name: string; owner: string; status: 'ok' | 'warn' | 'fail'; runs: number; kids?: Job[] };

	const jobs: Job[] = [
		{ id: '1', name: 'ingest-core', owner: 'platform', status: 'ok', runs: 1204, kids: [
			{ id: '1a', name: 'ingest-core/eu', owner: 'platform', status: 'ok', runs: 600 },
			{ id: '1b', name: 'ingest-core/us', owner: 'platform', status: 'warn', runs: 604 }
		] },
		{ id: '2', name: 'billing-sync', owner: 'finance', status: 'fail', runs: 88 },
		{ id: '3', name: 'search-index', owner: 'search', status: 'ok', runs: 5120 },
		...Array.from({ length: 14 }, (_, i): Job => ({ id: `x${i}`, name: `batch-${i + 1}`, owner: ['ml', 'data', 'infra'][i % 3], status: i % 5 === 0 ? 'warn' : 'ok', runs: 40 + i * 17 }))
	];
	const columns: Column<Job>[] = [
		{ key: 'name', header: 'Job', width: 240, sortable: true },
		{ key: 'owner', header: 'Owner', width: 140, sortable: true },
		{ key: 'status', header: 'Status', width: 120 },
		{ key: 'runs', header: 'Runs', width: 100, align: 'end', sortable: true }
	];
	const intent = { ok: 'success', warn: 'warning', fail: 'danger' } as const;
	const label = { ok: 'Healthy', warn: 'Degraded', fail: 'Failing' } as const;

	let name = $state('');
	let region = $state<string>();
	let selected = $state<string>();
	let dialog = $state(false);
	let dark = $state(false);
	$effect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; });
</script>

<div class="pg">
	<header>
		<h1>truss</h1><a href="/" style="color:var(--tr-primary)">← Console demo</a> <a href="/forms/" style="color:var(--tr-primary)">Forms</a> <a href="/layout/" style="color:var(--tr-primary)">Layout</a>
		<Button variant="outlined" intent="neutral" icon="cog" onclick={() => (dark = !dark)}>{dark ? 'Light' : 'Dark'}</Button>
	</header>

	<section>
		<h2>Buttons</h2>
		<div class="row">
			<Button icon="plus">Primary</Button>
			<Button variant="tonal">Tonal</Button>
			<Button variant="outlined">Outlined</Button>
			<Button variant="minimal" icon="filter">Minimal</Button>
			<Button intent="danger" variant="tonal">Delete</Button>
			<Button loading>Saving</Button>
			<Button variant="tonal" icon="download" collapseLabelBelow={640}>Download</Button>
			<Button size="sm" variant="tonal" icon="download" aria-label="Download" />
			<SplitButton label="Run" icon="refresh" items={[
				{ label: 'Run with debug', onselect: () => toasts.push('Debug run queued') },
				{ label: 'Schedule…', icon: 'cog', onselect: () => toasts.warning('Scheduling unavailable') },
				{ label: 'Disabled', disabled: true, onselect: () => {} }
			]} onclick={() => toasts.success('Run started')} />
		</div>
	</section>

	<section>
		<h2>Inputs</h2>
		<div class="row top">
			<Input label="Search" placeholder="Filter jobs…" icon="search" bind:value={name} />
			<Input label="Email" placeholder="you@example.com" error="Enter a valid address" value="nope" />
			<Select label="Region" bind:value={region} options={[
				{ value: 'us-east', label: 'US East' }, { value: 'us-west', label: 'US West' },
				{ value: 'eu-west', label: 'EU West' }, { value: 'ap-south', label: 'Asia Pacific South', disabled: true },
				{ value: 'eu-central', label: 'EU Central' }
			]} />
		</div>
	</section>

	<section>
		<h2>Data table</h2>
		<DataTable caption="Jobs" {columns} rows={jobs} rowKey={(r) => r.id} getChildren={(r) => r.kids} bind:selected pageSize={8} maxHeight="360px">
			{#snippet cell(row, col)}
				{#if col.key === 'status'}<Badge intent={intent[row.status]}>{label[row.status]}</Badge>{:else}{row[col.key]}{/if}
			{/snippet}
		</DataTable>
	</section>

	<section>
		<h2>Overlays</h2>
		<div class="row">
			<Button variant="tonal" onclick={() => (dialog = true)}>Open dialog</Button>
			<Button variant="outlined" intent="success" onclick={() => toasts.success('Deployment succeeded')}>Success toast</Button>
			<Button variant="outlined" intent="warning" onclick={() => toasts.warning('Quota at 90%')}>Warning toast</Button>
			<Button variant="outlined" intent="danger" onclick={() => toasts.danger('Build failed', 0)}>Danger toast</Button>
		</div>
	</section>
</div>

<Dialog bind:open={dialog} title="Delete job">
	<p style="margin:0">This permanently removes <strong>billing-sync</strong> and its run history.</p>
	{#snippet footer()}
		<Button variant="minimal" intent="neutral" onclick={() => (dialog = false)}>Cancel</Button>
		<Button intent="danger" icon="cross" onclick={() => { dialog = false; toasts.danger('Job deleted'); }}>Delete</Button>
	{/snippet}
</Dialog>

<style>
	.pg { max-width: 960px; margin: 0 auto; padding: 24px 16px 96px; }
	header { display: flex; justify-content: space-between; align-items: center; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 32px 0 12px; }
	.row { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; }
	.row.top { align-items: flex-start; }
	.row.top > :global(*) { width: 240px; }
</style>
