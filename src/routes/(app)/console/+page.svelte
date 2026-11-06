<script lang="ts">
	import { Button, SplitButton, Input, Select, Badge, DataTable, Dialog, Icon, toasts } from '#lib';
	import type { Column, IconName } from '#lib';

	type Status = 'running' | 'queued' | 'failed' | 'done';
	type Job = { id: string; name: string; owner: string; env: string; status: Status; duration: number; kids?: Job[] };

	const envs = ['prod', 'staging', 'dev'];
	const owners = ['platform', 'data', 'ml', 'infra', 'search'];
	const statuses: Status[] = ['done', 'running', 'queued', 'failed'];
	const mk = (i: number): Job => ({
		id: `job-${i}`, name: `${['ingest', 'etl', 'train', 'reindex', 'backup', 'deploy'][i % 6]}-${100 + i}`,
		owner: owners[i % 5], env: envs[i % 3], status: statuses[(i * 7) % 4], duration: 20 + ((i * 37) % 600)
	});
	let jobs = $state<Job[]>(
		Array.from({ length: 36 }, (_, i) => {
			const j = mk(i);
			if (i % 9 === 0) j.kids = [1, 2, 3].map((k) => ({ ...mk(i * 10 + k), name: `${j.name}/shard-${k}` }));
			return j;
		})
	);

	const columns: Column<Job>[] = [
		{ key: 'name', header: 'Pipeline', width: 260, sortable: true },
		{ key: 'env', header: 'Env', width: 100, sortable: true },
		{ key: 'owner', header: 'Owner', width: 130, sortable: true },
		{ key: 'status', header: 'Status', width: 130, sortable: true },
		{ key: 'duration', header: 'Duration', width: 110, align: 'end', sortable: true }
	];
	const intent = { running: 'primary', queued: 'neutral', failed: 'danger', done: 'success' } as const;
	const nav: { icon: IconName; label: string }[] = [
		{ icon: 'refresh', label: 'Pipelines' }, { icon: 'filter', label: 'Datasets' },
		{ icon: 'search', label: 'Explorer' }, { icon: 'cog', label: 'Settings' }
	];

	let q = $state('');
	let statusFilter = $state<string>('all');
	let selected = $state<string>();
	let creating = $state(false);
	let newName = $state('');
	let newEnv = $state<string>('dev');

	const matches = (j: Job) =>
		j.name.toLowerCase().includes(q.toLowerCase()) && (statusFilter === 'all' || j.status === statusFilter);
	const view: Job[] = $derived(
		jobs.map((j) => ({ ...j, kids: j.kids?.filter(matches) })).filter((j) => matches(j) || j.kids?.length)
	);
	const all = $derived(jobs.flatMap((j) => [j, ...(j.kids ?? [])]));
	const current = $derived(all.find((j) => j.id === selected));
	const counts = $derived(Object.fromEntries(statuses.map((s) => [s, all.filter((j) => j.status === s).length])));

	function create() {
		if (!newName.trim()) return;
		jobs.unshift({ id: `new-${Date.now()}`, name: newName.trim(), owner: 'platform', env: newEnv, status: 'queued', duration: 0 });
		toasts.success(`Created ${newName.trim()}`);
		newName = ''; creating = false;
	}
	function rerun(j: Job) { j.status = 'running'; toasts.push(`${j.name} restarted`); }
	const fmt = (s: number) => `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
</script>

<div class="shell">

	<div class="main">
		<header class="top">
			<h1>Pipelines</h1>
			<div class="spacer"></div>
		</header>

		<section class="stats">
			{#each statuses as s}
				<button class="stat" data-on={statusFilter === s} onclick={() => (statusFilter = statusFilter === s ? 'all' : s)}>
					<span class="n">{counts[s]}</span><Badge intent={intent[s]}>{s}</Badge>
				</button>
			{/each}
		</section>

		<div class="toolbar">
			<div class="w"><Input placeholder="Search pipelines…" icon="search" aria-label="Search" bind:value={q} /></div>
			<div class="w">
				<Select ariaLabel="Status" bind:value={statusFilter} searchable={false} options={[
					{ value: 'all', label: 'All statuses' }, ...statuses.map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) }))
				]} />
			</div>
			<div class="spacer"></div>
			<Button variant="tonal" icon="download" onclick={() => toasts.push('Export queued')}>Export</Button>
			<SplitButton label="New pipeline" icon="plus" variant="filled" onclick={() => (creating = true)} items={[
				{ label: 'From template', icon: 'filter', onselect: () => toasts.push('Template picker not mocked') },
				{ label: 'Import YAML…', icon: 'download', onselect: () => toasts.warning('Import not mocked') }
			]} />
		</div>

		<div class="content">
			<DataTable caption="Pipelines" {columns} rows={view} rowKey={(r) => r.id} getChildren={(r) => r.kids} bind:selected pageSize={10} maxHeight="calc(100vh - 290px)">
				{#snippet cell(row, col)}
					{#if col.key === 'status'}<Badge intent={intent[row.status]}>{row.status}</Badge>
					{:else if col.key === 'duration'}{row.duration ? fmt(row.duration) : '—'}
					{:else}{row[col.key]}{/if}
				{/snippet}
			</DataTable>

			{#if current}
				<aside class="detail" aria-label="Details">
					<div class="dh"><strong>{current.name}</strong>
						<Button variant="minimal" intent="neutral" size="sm" icon="cross" aria-label="Close details" onclick={() => (selected = undefined)} />
					</div>
					<dl>
						<dt>Status</dt><dd><Badge intent={intent[current.status]}>{current.status}</Badge></dd>
						<dt>Environment</dt><dd>{current.env}</dd>
						<dt>Owner</dt><dd>{current.owner}</dd>
						<dt>Duration</dt><dd>{current.duration ? fmt(current.duration) : '—'}</dd>
					</dl>
					<div class="actions">
						<Button icon="refresh" onclick={() => rerun(current)}>Re-run</Button>
						<Button variant="outlined" intent="danger" onclick={() => toasts.danger(`${current.name} cancelled`)}>Cancel</Button>
					</div>
				</aside>
			{/if}
		</div>
	</div>
</div>

<Dialog bind:open={creating} title="New pipeline" size="sm">
	<div class="form">
		<Input label="Name" placeholder="e.g. nightly-etl" bind:value={newName} />
		<Select label="Environment" bind:value={newEnv} searchable={false} options={envs.map((e) => ({ value: e, label: e }))} />
	</div>
	{#snippet footer()}
		<Button variant="minimal" intent="neutral" onclick={() => (creating = false)}>Cancel</Button>
		<Button icon="plus" onclick={create}>Create</Button>
	{/snippet}
</Dialog>

<style>
	.shell { display: block; }
	.main { min-width: 0; padding: 0 20px 20px; max-width: 1200px; margin: 0 auto; }
	.top { display: flex; align-items: center; gap: 8px; height: 52px; }
	h1 { margin: 0; font-size: var(--tr-text-xl); }
	.spacer { flex: 1; }
	.stats { display: flex; gap: 8px; margin-bottom: 12px; }
	.stat { display: flex; align-items: center; gap: 10px; padding: 8px 12px; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); color: inherit; cursor: pointer; font: inherit; }
	.stat:hover { background: var(--tr-surface-container); }
	.stat[data-on='true'] { border-color: var(--tr-primary); box-shadow: inset 0 -2px 0 var(--tr-primary); }
	.stat:focus-visible { outline: none; box-shadow: var(--tr-focus-ring); }
	.n { font-size: var(--tr-text-xl); font-weight: 700; font-variant-numeric: tabular-nums; }
	.toolbar { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 12px; }
	.w { width: 240px; }
	.content { display: flex; gap: 12px; align-items: flex-start; }
	.content > :global(.tr-table) { flex: 1; min-width: 0; }
	.detail { width: 260px; flex: none; background: var(--tr-surface-container-low); border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); box-shadow: var(--tr-elevation-1); }
	.dh { display: flex; align-items: center; justify-content: space-between; padding: 6px 6px 6px 12px; background: var(--tr-surface-container); border-bottom: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md) var(--tr-radius-md) 0 0; }
	dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; margin: 0; padding: 12px; }
	dt { color: var(--tr-on-surface-variant); font-size: var(--tr-text-sm); font-weight: 600; }
	dd { margin: 0; }
	.actions { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid var(--tr-outline-variant); }
	.form { display: grid; gap: 12px; }
	@media (max-width: 800px) { .content { flex-direction: column; } .detail { width: 100%; } }
</style>
