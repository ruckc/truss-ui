<script lang="ts">
	import { KanbanBoard, type KanbanColumn, type KanbanMove } from '#lib';
	import { fn } from './kit';

	type Card = any;
	let { limits = true, strict = false, collapsed = false, draggable = true, veto = false, custom = false, collapsible = true, narrow = false, plain = false, labels = undefined, unnamed = false }: { unnamed?: boolean;
		limits?: boolean; strict?: boolean; collapsed?: boolean; draggable?: boolean; veto?: boolean; custom?: boolean; collapsible?: boolean; narrow?: boolean; plain?: boolean; labels?: any;
	} = $props();

	/* svelte-ignore state_referenced_locally */
	let columns = $state<KanbanColumn<Card>[]>(plain ? [
		{ id: 'p1', title: 'Strings', items: ['Alpha', 'Beta'] },
		{ id: 'p2', title: 'Named', items: [{ id: 'n1', name: 'Nameless' }, { id: 'n2', label: 'Labelled' }, { id: 'n3', title: 'Titled' }] }
	] : [
		{ id: 'todo', title: 'To do', items: [{ id: 'a', title: 'Write spec' }, { id: 'b', title: 'Design API' }, { id: 'c', title: 'Locked card' }] },
		{ id: 'doing', title: 'Doing', limit: limits ? 2 : undefined, items: [{ id: 'd', title: 'Build board' }, { id: 'e', title: 'Fix bug' }] },
		{ id: 'review', title: 'Review', limit: limits ? 3 : undefined, items: [] },
		{ id: 'done', title: 'Done', items: [{ id: 'f', title: 'Ship it' }] }
	]);
	// svelte-ignore state_referenced_locally
	let fold = $state<string[]>(collapsed ? ['done'] : []);
	const moved = fn('move');
	const refuse = (m: KanbanMove<Card>) => !(veto && (m.key === 'c' || m.to === 'review'));
	const dump = $derived(columns.map((c) => `${c.id}:${c.items.map((i) => i.id ?? i).join(',')}`).join(' | '));
</script>

{#snippet face(it: Card, col: KanbanColumn<Card>)}
	<strong class="face" data-testid="face-{it.id}">{it.title}</strong> <button type="button" data-testid="btn-{it.id}" onclick={() => moved('click', it.id, col.id)}>Open</button>
{/snippet}
{#snippet head(col: KanbanColumn<Card>)}<em data-testid="head-{col.id}">{col.title.toUpperCase()}</em>{/snippet}
{#snippet none(col: KanbanColumn<Card>)}<span data-testid="none-{col.id}">Drop here</span>{/snippet}

<div style={narrow ? 'width: 360px; height: 420px' : 'width: 1000px'}>
	<KanbanBoard
		bind:columns bind:collapsed={fold} {labels} label={unnamed ? undefined : 'Work'} {draggable} {collapsible} strictLimits={strict} data-testid="kb"
		canMove={refuse} onmove={(m) => moved('move', m)}
		card={custom ? face : undefined} column={custom ? head : undefined} empty={custom ? none : undefined}
	/>
</div>
<output data-testid="dump">{dump}</output>
<output data-testid="fold">{fold.join(',')}</output>
