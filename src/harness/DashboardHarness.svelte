<script lang="ts">
	import { Dashboard, Input, Stat, type DashboardItem, type WidgetContext, type WidgetDef } from '#lib';
	import { hs } from './state.svelte';

	let {
		layout = $bindable([]),
		editing = $bindable(false),
		chartState = 'ok',
		...rest
	}: { layout?: DashboardItem[]; editing?: boolean; chartState?: 'ok' | 'loading' | 'error' | 'empty'; [k: string]: any } = $props();

	const ev = (name: string, ...args: unknown[]) => hs.event(name, args);

	// the snippets are declared below, so the registry is derived (evaluated after they exist)
	const widgets: WidgetDef[] = $derived([
		{
			type: 'stat', title: 'Active users', icon: 'users', description: 'One big number', render: stat, settings: statSettings, help: 'Help for the stat.',
			defaultSize: { w: 20, h: 8 }, defaultShape: '1x1', defaultSettings: { value: '1,200' }, subtitle: 'Last 30 days', minSize: { w: 8, h: 4 }
		},
		{
			type: 'chart', title: 'Signups', icon: 'chart', render: chart, expandable: true, defaultSize: { w: 24, h: 12 }, defaultShape: '2x1',
			status: () => (chartState === 'loading' ? { loading: true } : chartState === 'error' ? { error: 'The data source did not answer.' } : chartState === 'empty' ? { empty: 'No signups yet.' } : undefined),
			onretry: (i) => ev('retry', i.id)
		},
		{
			type: 'list', title: 'Tasks', icon: 'list', subtitle: (i) => `${i.id} list`, render: list, defaultSize: { w: 20, h: 12 }, defaultShape: '1x2', settings: listSettings, settingsIn: 'drawer', help: listHelp,
			actions: (i) => [{ id: 'ping', label: 'Ping', icon: 'bell', onselect: () => ev('ping', i.id) }, { id: 'text', label: 'Text only', onselect: () => ev('text', i.id) }]
		},
		{ type: 'fixed', title: 'Pinned', render: pinned, collapsible: false, removable: false }
	]);
</script>

{#snippet stat({ item }: WidgetContext)}
	<Stat value={(item.settings as { value?: string } | undefined)?.value ?? '0'} label="users" data-testid="stat-{item.id}" />
{/snippet}
{#snippet statSettings({ item, update }: WidgetContext)}
	<Input label="Value" data-testid="stat-input" value={(item.settings as { value?: string } | undefined)?.value ?? ''} oninput={(e) => update({ value: e.currentTarget.value })} />
{/snippet}
{#snippet chart({ item }: WidgetContext)}
	<div data-testid="chart-{item.id}" style="height:100%;min-height:40px">chart</div>
{/snippet}
{#snippet list({ item }: WidgetContext)}
	<ul data-testid="list-{item.id}"><li>One</li><li>Two</li></ul>
{/snippet}
{#snippet listSettings()}<p data-testid="list-settings">List settings</p>{/snippet}
{#snippet listHelp()}<p data-testid="list-help">Rich help</p>{/snippet}
{#snippet pinned()}<p>Pinned body</p>{/snippet}

<div data-testid="lp" style="background: var(--tr-surface); color: var(--tr-on-surface)">
	<Dashboard {widgets} bind:layout bind:editing onchange={(l) => ev('change', l)} {...rest} />
</div>
