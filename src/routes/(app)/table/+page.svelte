<script lang="ts">
	import { untrack } from 'svelte';
	import { DataTable, Badge, Callout, toasts } from '#lib';
	import type { Column, ColumnFilters, SortState } from '#lib';

	type Row = { id: number; name: string; team: string; status: 'ok' | 'warn' | 'fail'; latency: number };
	const teams = ['platform', 'data', 'ml', 'infra', 'search', 'billing'];
	const gen = (i: number): Row => ({
		id: i + 1, name: `service-${String((i * 7919) % 100000).padStart(5, '0')}`, team: teams[(i * 31) % teams.length],
		status: (['ok', 'ok', 'ok', 'warn', 'fail'] as const)[(i * 13) % 5], latency: 20 + ((i * 2654435761) % 900)
	});
	const columns: Column<Row>[] = [
		{ key: 'id', header: '#', width: 90, align: 'end', sortable: true, filter: 'number' },
		{ key: 'name', header: 'Service', width: 200, sortable: true, filter: 'text' },
		{ key: 'team', header: 'Team', width: 130, sortable: true, filter: 'select' },
		{ key: 'status', header: 'Status', width: 130, sortable: true, filter: 'select', filterOptions: ['ok', 'warn', 'fail'] },
		{ key: 'latency', header: 'Latency (ms)', width: 150, align: 'end', sortable: true, filter: 'number' }
	];
	const tone = { ok: 'success', warn: 'warning', fail: 'danger' } as const;

	// ---- 1) Remote: a pretend server with 50,000 rows, latency, filtering, sorting
	const SERVER = Array.from({ length: 50000 }, (_, i) => gen(i));
	const BATCH = 200;
	function serverQuery(f: ColumnFilters, s: SortState): Row[] {
		let out = SERVER;
		for (const [k, v] of Object.entries(f)) {
			if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
			out = out.filter((r) => {
				const raw = (r as Record<string, unknown>)[k];
				if (Array.isArray(v)) return v.includes(String(raw));
				if (typeof v === 'object') return (v.min == null || Number(raw) >= v.min) && (v.max == null || Number(raw) <= v.max);
				return String(raw).toLowerCase().includes(String(v).toLowerCase());
			});
		}
		if (s) out = [...out].sort((a, b) => ((a as any)[s.key] > (b as any)[s.key] ? s.dir : (a as any)[s.key] < (b as any)[s.key] ? -s.dir : 0));
		return out;
	}
	let remoteFilters = $state<ColumnFilters>({});
	let remoteSort = $state<SortState>(null);
	let remoteRows = $state<Row[]>([]);
	let remoteTotal = $state(0);
	let remoteLoading = $state(false);
	let token = 0;
	async function fetchMore(reset = false) {
		const t = ++token;
		remoteLoading = true;
		const all = serverQuery($state.snapshot(remoteFilters) as ColumnFilters, $state.snapshot(remoteSort) as SortState);
		await new Promise((r) => setTimeout(r, 350));
		if (t !== token) return; // a newer query superseded this one
		remoteTotal = all.length;
		remoteRows = reset ? all.slice(0, BATCH) : [...remoteRows, ...all.slice(remoteRows.length, remoteRows.length + BATCH)];
		remoteLoading = false;
	}
	$effect(() => { remoteFilters; remoteSort; untrack(() => { remoteRows = []; fetchMore(true); }); });
	const remoteHasMore = $derived(remoteRows.length < remoteTotal);

	// ---- 2) Local virtual: 20,000 rows in memory
	const local = Array.from({ length: 20000 }, (_, i) => gen(i + 100000));
	let localFilters = $state<ColumnFilters>({});

	// ---- 3) Paginated with filters
	const small = Array.from({ length: 64 }, (_, i) => gen(i + 5));
	let selected = $state<string>();

	// ---- 4) Typed columns, header extras, row actions, copy / export, stale refresh
	type Ev = { id: number; host: string; at: string; ts: string; ms: number; ok: boolean; tags: string[] };
	const events: Ev[] = Array.from({ length: 60 }, (_, i) => ({
		id: i + 1, host: `node-${(i * 7) % 23}`, at: `2024-0${(i % 9) + 1}-${String((i % 27) + 1).padStart(2, '0')}T00:00:00`,
		ts: new Date(Date.UTC(2024, 2, 5, 14, i)).toISOString(), ms: 1000 + i * 137.25, ok: i % 4 !== 0, tags: i % 3 ? ['a'] : []
	}));
	const typed: Column<Ev>[] = [
		{ key: 'id', header: '#', width: 70, type: 'number' },
		{ key: 'host', header: 'Host', width: 140, sortable: true },
		{ key: 'at', header: 'Day', width: 130, type: 'date', sortable: true },
		{ key: 'ts', header: 'Timestamp', width: 190, type: 'datetime' },
		{ key: 'ms', header: 'Duration (ms)', width: 140, type: 'number', sortable: true },
		{ key: 'ok', header: 'OK', width: 80, type: 'boolean' },
		{ key: 'tags', header: 'Tags', width: 120, type: 'json' }
	];
	const iconed: Column<Ev>[] = [
		{ key: 'id', header: '#', width: 70, type: 'number', icon: 'info', iconLabel: 'Number' },
		{ key: 'host', header: 'Host', width: 160, sortable: true, icon: 'search', iconLabel: 'Text' },
		{ key: 'at', header: 'Day', width: 140, type: 'date', sortable: true, icon: 'calendar', iconLabel: 'Date' },
		{ key: 'ms', header: 'Duration (ms)', width: 150, type: 'number', sortable: true }
	];
	let refreshing = $state(false);
	let opened = $state('');
	function refresh() { refreshing = true; setTimeout(() => (refreshing = false), 1500); }
</script>

<div class="pg">
	<header><h1>Data table modes</h1></header>

	<h2>Virtual + infinite scroll · remote filtering &amp; sorting</h2>
	<Callout intent="primary">A simulated server holds 50,000 rows. Rows arrive {BATCH} at a time as you near the bottom; filters and sorting are sent to the “server” (bind <code>filters</code> / <code>sort</code> with <code>remote</code>). Only the rows in view are in the DOM.</Callout>
	<div class="gap"></div>
	<DataTable
		caption="Services (remote)" {columns} rows={remoteRows} rowKey={(r) => String(r.id)} pagination={false} virtual remote filterable selectable columnMenu
		bind:filters={remoteFilters} bind:sort={remoteSort} loading={remoteLoading} hasMore={remoteHasMore} onloadmore={() => fetchMore()} maxHeight="420px"
	>
		{#snippet toolbar()}<span class="meta">{remoteTotal.toLocaleString()} match · {remoteRows.length.toLocaleString()} loaded</span>{/snippet}
		{#snippet cell(row, col)}{#if col.key === 'status'}<Badge intent={tone[row.status]}>{row.status}</Badge>{:else}{row[col.key]}{/if}{/snippet}
	</DataTable>

	<h2>Virtual · 20,000 rows in memory · client-side column filters</h2>
	<DataTable caption="Services (local)" {columns} rows={local} rowKey={(r) => String(r.id)} pagination={false} virtual filterable bind:filters={localFilters} bind:selected maxHeight="340px">
		{#snippet cell(row, col)}{#if col.key === 'status'}<Badge intent={tone[row.status]}>{row.status}</Badge>{:else}{row[col.key]}{/if}{/snippet}
	</DataTable>

	<h2>Paginated · column filters</h2>
	<Callout intent="primary">Drag a column's right edge (or focus it and press <kbd>←</kbd> / <kbd>→</kbd>, 12px a step) to resize it. A column stops at <code>minWidth</code> (default 60) and <code>maxWidth</code>; the handle exposes <code>aria-valuenow</code> / <code>aria-valuemin</code> / <code>aria-valuemax</code>. <code>bind:widths</code> holds the widths by column key (seed it to restore saved ones) and <code>oncolumnresize(key, width)</code> reports each change.</Callout>
	<div class="gap"></div>
	<DataTable caption="Services (paged)" {columns} rows={small} rowKey={(r) => String(r.id)} filterable pageSize={8} maxHeight="400px">
		{#snippet cell(row, col)}{#if col.key === 'status'}<Badge intent={tone[row.status]}>{row.status}</Badge>{:else}{row[col.key]}{/if}{/snippet}
	</DataTable>

	<h2>Typed columns · header extras · row actions · copy &amp; export</h2>
	<Callout intent="primary">Columns declare a <code>type</code> (numbers and dates end-align with tabular figures; dates show without a time, with the ISO value in the tooltip). Press Enter or double-click a row to activate it, right-click (or Shift+F10) for its menu, and Ctrl/Cmd+C to copy the checked rows, or the focused one, as TSV. “Copy / Export” in the bar does CSV, TSV and JSON; <code>exportRows(format)</code> is available through <code>bind:this</code>. CSV and TSV guard text a spreadsheet would run as a formula with a leading <code>'</code> (numbers stay numbers); <code>formulaGuard=&#123;false&#125;</code> turns that off, and <code>guardFormula</code> guards a custom exporter's values the same way. <code>onexport</code> reports each copy or download (format, rows, menu or keyboard), e.g. for an audit log. For real link rows, render an anchor in the <code>cell</code> snippet.</Callout>
	<div class="gap"></div>
	<DataTable
		caption="Events" columns={typed} rows={events} rowKey={(r) => String(r.id)} pagination={false} virtual selectable maxHeight="320px" stale={refreshing} locale="en-US"
		onactivate={(r) => (opened = r.host)}
		rowMenu={(r) => [{ label: `Open ${r.host}`, onselect: () => (opened = r.host) }, { label: 'Copy host', onselect: () => { navigator.clipboard?.writeText(r.host); toasts.success('Host copied'); } }]}
	>
		{#snippet toolbar()}<span class="meta">Activated: {opened || 'none'}</span> <button type="button" onclick={refresh}>Refresh</button>{/snippet}
		{#snippet headerExtra(c)}<span class="meta">{c.type ?? 'text'}</span>{/snippet}
		{#snippet status({ count, loading })}{count.toLocaleString()} events{refreshing || loading ? ' · refreshing…' : ''}{/snippet}
	</DataTable>
	<p class="meta">Streaming: append new rows to <code>rows</code> (keep each row's key). Scroll position, focus and selection are preserved; use <code>stale</code> while a re-query loads, <code>status</code> for the row count text and <code>oncancel</code> for a Cancel button while <code>loading</code>.</p>

	<h2>Header icons · header snippet</h2>
	<Callout intent="primary"><code>Column.icon</code> renders a glyph inline before the label, so the header stays one line. It is decorative (hidden from assistive tech) unless you set <code>iconLabel</code>, which becomes its tooltip and the header's accessible description; the header's name is still just its label. The <code>header</code> snippet replaces the label text only (sort indicator, resize handle, column menu and keyboard keep working). <code>headerExtra</code> is different: it renders on its own line <em>below</em> the label, which makes every header taller, so keep it for multi-line content such as stats or a sparkline.</Callout>
	<div class="gap"></div>
	<DataTable caption="Events (icons)" columns={iconed} rows={events.slice(0, 6)} rowKey={(r) => String(r.id)} pagination={false} locale="en-US">
		{#snippet header(c)}{#if c.key === 'ms'}<abbr title="Milliseconds">{c.header}</abbr>{:else}{c.header}{/if}{/snippet}
	</DataTable>
</div>

<style>
	.pg { max-width: 1000px; margin: 0 auto; padding: 24px 16px 80px; }
	h1 { font-size: var(--tr-text-xl); }
	h2 { font-size: var(--tr-text-sm); text-transform: uppercase; letter-spacing: 0.06em; color: var(--tr-on-surface-variant); margin: 32px 0 10px; }
	.gap { height: 10px; }
	.meta { font-size: var(--tr-text-sm); color: var(--tr-on-surface-variant); }
	code { font: var(--tr-text-sm) var(--tr-font-mono); }
</style>
