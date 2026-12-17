<script lang="ts">
	// Test-only page (see tests/csp-251.spec.ts): served with `style-src 'self' 'nonce-…'` and no 'unsafe-inline'.
	// Renders the converted components so the test can fail on any security-policy violation and check their layout.
	import { onMount } from 'svelte';
	import type { Column } from '#lib';
	import {
		Shell, Navbar, Sidebar, Button, Tabs, SplitPane, CommandPaletteTrigger, Textarea, Tooltip, DataTable, Grid, Stack, Cluster, Tag, Timeline, GridLayout,
		Dashboard, Stat, Tree, Skeleton as Skel, GanttChart, EventCalendar, ImageCompare, Table, Slider, ProgressBar, Rating, Skeleton, TypeGlyph, Drawer, Dialog, Scroller, Prose, Band, Card, ColorPicker, ImageCropper, Image, Avatar, GeneratedStyle, setCspNonce
	} from '#lib';
	import { LineChart, BarChart, Sparkline } from '@ruckc/truss-chart';
	import { Graph } from '@ruckc/truss-graph';
	import { Map as TrussMap } from '@ruckc/truss-ol';
	import { CodeBlock, PatchText, DiffView } from '@ruckc/truss-code';
	import { ChatThread, ChatMessage, ToolCall } from '@ruckc/truss-chat';
	import type { DashboardItem, WidgetDef } from '#lib';

	let { data } = $props();
	// `?meta`: no context nonce, so the client falls back to the <meta property="csp-nonce"> tag
	// svelte-ignore state_referenced_locally
	if (!data.meta) setCspNonce(data.nonce);
	let late = $state(false);
	onMount(() => (document.documentElement.dataset.hydrated = 'true'));
	let active = $state('inbox');
	let openDialog = $state(false);
	let openDrawer = $state(false);
	let rating = $state(2.5);
	let slide = $state(40);
	const items = [{ id: 'inbox', label: 'Inbox', icon: 'download' as const }, { id: 'sent', label: 'Sent', icon: 'upload' as const }];
	const rows = [{ id: 1, name: 'Ada', age: 36 }, { id: 2, name: 'Grace', age: 45 }];
	const cols: Column<(typeof rows)[number]>[] = [{ key: 'name', header: 'Name', width: 180, dataType: 'string' }, { key: 'age', header: 'Age', width: 100, dataType: 'number' }];
	const grid = [{ id: 'a', x: 0, y: 0, w: 2, h: 1 }, { id: 'b', x: 2, y: 0, w: 2, h: 2 }];
	let layout = $state<DashboardItem[]>([{ id: 'w1', type: 'stat', x: 0, y: 0, w: 20, h: 8 }, { id: 'w2', type: 'note', x: 20, y: 0, w: 20, h: 8 }]);
	const widgets: WidgetDef[] = [
		{ type: 'stat', title: 'Users', render: statW, defaultSize: { w: 20, h: 8 } },
		{ type: 'note', title: 'Note', render: noteW, defaultSize: { w: 20, h: 8 } }
	];
	const gif = 'data:image/gif;base64,R0lGODlhAQABAIAAAMLCwgAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';
	// #373: ImageCropper, Image and Avatar watch their <img> on the client (no inline onload / onerror in the server markup); a picture and a missing one
	const pic = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60" fill="teal"/></svg>');
	// a picture that cannot be decoded: it fails without a request (a 404 from the dev server can take seconds on a busy machine)
	const missing = 'data:image/png;base64,AAAA';
	let imgLoads = $state(0);
	const tasks = [{ id: 't1', name: 'Plan', start: '2026-03-02', end: '2026-03-06', progress: 50 }, { id: 't2', name: 'Build', start: '2026-03-09', end: '2026-03-20' }];
	const series = [{ name: 'A', values: [1, 3, 2, 5] }, { name: 'B', values: [2, 1, 4, 3] }];
</script>

<svelte:head>
	<!-- the same tag Vite (dev style injection) and Monaco read their nonce from -->
	<meta property="csp-nonce" {...{ nonce: data.nonce }} />
</svelte:head>

{#snippet statW()}<Stat value="1,200" label="users" />{/snippet}
{#snippet noteW()}<p>Note</p>{/snippet}
{#snippet side()}<p data-testid="side">Side panel</p>{/snippet}
{#snippet a()}<div>First pane</div>{/snippet}
{#snippet b()}<div>Second pane</div>{/snippet}
{#snippet tile({ item }: { item: { id: string } })}<div>{item.id}</div>{/snippet}

<!-- `?max`: an aside, maximized (#360) -->
<Shell aside={data.max ? side : undefined} asideMaximized={data.max}>
	{#snippet header()}
		<Navbar sticky={false}>
			{#snippet start()}<CommandPaletteTrigger data-testid="cpt" />{/snippet}
			{#snippet end()}<Tooltip text="Find"><Button icon="search" collapseLabelBelow data-testid="btn">Find</Button></Tooltip>{/snippet}
		</Navbar>
	{/snippet}
	{#snippet sidebar()}<Sidebar {items} bind:active />{/snippet}
	<Tabs tabs={[{ id: 'a', label: 'Alpha', icon: 'home' }, { id: 'b', label: 'Beta', icon: 'search' }]} collapseLabelBelow maxTabWidth={160} />
	<Textarea label="Notes" data-testid="ta" />
	<div class="sp"><SplitPane narrow="second" breakpoint={639} first={a} second={b} /></div>
	<div class="dt"><DataTable caption="people" data-testid="dt" {rows} columns={cols} rowKey={(r) => String(r.id)} /></div>
	<Grid min="8rem" gap={2} data-testid="grid"><Card>One</Card><Card>Two</Card></Grid>
	<Stack gap={6} data-testid="stack"><span>a</span><span>b</span></Stack>
	<Cluster gap={5}><Tag color="#e11d48">rose</Tag><Tag intent="primary">plain</Tag><TypeGlyph kind="number" /></Cluster>
	<Timeline timeWidth={120} items={[{ id: '1', time: '09:00', title: 'Start' }, { id: '2', time: '10:30', title: 'Next' }]} />
	<div class="gl"><GridLayout items={grid} cols={4} rowHeight={40} {tile} /></div>
	<Table columns={[{ header: 'A', align: 'end' }, { header: 'B' }]} caption="t" maxHeight="120px"><tr><td>1</td><td>2</td></tr></Table>
	<Slider bind:value={slide} label="Level" />
	<ProgressBar value={60} label="p" />
	<Rating bind:value={rating} label="r" />
	<Skeleton variant="text" lines={2} />
	<Scroller label="s" itemWidth="10rem" gap={4}><div>x</div><div>y</div></Scroller>
	<Prose maxWidth="40ch"><p>Prose</p></Prose>
	<Band padding={6}>Band</Band>
	<ColorPicker label="Colour" value="#336699" />
	<Tree nodes={[{ id: 'a', label: 'Root', children: [{ id: 'b', label: 'Child' }] }]} label="Files" expanded={['a']} />
	<Skel variant="table" rows={2} cols={3} />
	<div class="gt"><GanttChart {tasks} height={200} /></div>
	<div class="ec"><EventCalendar events={[{ id: 'e1', title: 'Standup', start: '2026-03-04T09:00', end: '2026-03-04T10:00' }]} view="week" date="2026-03-04" /></div>
	<ImageCompare before={gif} after={gif} position={30} />
	<div class="crop"><ImageCropper src={pic} alt="Teal" data-testid="crop" /><ImageCropper src={missing} alt="Gone" data-testid="crop-missing" actions={false} /></div>
	<div class="pics"><Image src={pic} alt="Teal" loading="eager" data-testid="pic" onload={() => imgLoads++} /><Image src={missing} alt="Gone" loading="eager" data-testid="pic-missing" /></div>
	<p data-testid="pic-loads">{imgLoads}</p>
	<Cluster gap={2}><Avatar name="Ada Lovelace" src={pic} /><Avatar name="Grace Hopper" src={missing} /></Cluster>
	<!-- #394: an app's own generated rule, with nesting and a range query (both hold characters a server render escapes) -->
	<GeneratedStyle css={`.app-banner{color:${late ? 'rgb(9, 8, 7)' : 'rgb(1, 2, 3)'};& b{color:rgb(4, 5, 6)}}@media (1px < width){.app-banner{width:123px}}`} />
	<div class="app-banner" data-testid="app-banner">Planned work <b>tonight</b></div>
	<div class="mp"><TrussMap height={200} /></div>
	<CodeBlock code={'const a = 1;'} lang="ts" maxLines={2} />
	<PatchText text={'@@ -1 +1 @@\n-a\n+b'} maxHeight={80} />
	<DiffView old="a" new="b" />
	<div class="db"><Dashboard {widgets} bind:layout label="Widgets" /></div>
	<div class="cht"><ChatThread data-testid="thread"><ChatMessage role="user" text="Hello" /><ChatMessage role="assistant" text="Hi, **there**" /><ToolCall name="search" status="completed" summary="3 results" input={{ q: 'truss' }} output="ok" /></ChatThread></div>
	<div class="gr"><Graph interactive={false} fit="width" nodes={[{ id: 'a', label: 'A', x: 0, y: 0, width: 100 }, { id: 'b', label: 'B', x: 160, y: 80, width: 100 }]} edges={[{ id: 'e', from: 'a', to: 'b' }]} /></div>
	<div class="ch"><LineChart x={[1, 2, 3, 4]} {series} /><BarChart categories={["a", "b", "c", "d"]} {series} /><Sparkline values={[1, 2, 3, 2]} /></div>
	<Button onclick={() => (late = true)}>Late</Button>
	{#if late}<Button icon="search" collapseLabelBelow data-testid="late">Late label</Button>{/if}
	<Button onclick={() => (openDialog = true)}>Dialog</Button>
	<Button onclick={() => (openDrawer = true)}>Drawer</Button>
	<Dialog bind:open={openDialog} title="Hi" width="30rem">Body</Dialog>
	<Drawer bind:open={openDrawer} title="Side" width="20rem">Body</Drawer>
</Shell>

<style>
	.sp { height: 300px; }
	.dt { height: 160px; }
	.gl { min-height: 100px; }
	.ch { height: 160px; }
	.gr { min-height: 200px; }
	.db { min-height: 160px; }
	.gt, .ec { height: 260px; }
	.mp { height: 200px; }
	.crop { max-width: 320px; }
	.pics { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; max-width: 320px; }
	.cht { height: 240px; }
	:global(.tr-csp-root) { display: contents; }
</style>
