<script lang="ts">
	import { MenuButton, ContextMenu, Menu } from '#lib';
	import { fn } from './kit';

	/** #242: a switcher whose rows carry a secondary Archive action. */
	let { keepOpen, timed }: { keepOpen?: boolean; timed?: boolean } = $props();
	const T = Date.now();
	let rows = $state(['Weekly headcount', 'Budget review', 'Roadmap']);
	const select = fn('select');
	const archive = fn('archive');
	const items = $derived(rows.map((r) => ({ label: r, meta: '3h ago', time: timed ? T - 59_000 : undefined, onselect: () => select(r), action: { icon: 'archive', label: 'Archive', keepOpen, onselect: () => { archive(r); rows = rows.filter((x) => x !== r); } } })));
	const plain = [{ label: 'Plain', onselect: () => select('Plain') }, { label: 'Locked', disabled: true, action: { icon: 'archive', label: 'Archive', onselect: () => archive('Locked') } }, { label: 'More', items: [{ label: 'Inner' }], action: { icon: 'archive', label: 'Archive', onselect: () => archive('More') } }, { label: 'Danger', action: { icon: 'trash', label: 'Remove', danger: true, onselect: () => archive('Danger') } }];
</script>

<MenuButton label="Chats" icon="chat" {items} data-testid="mb" />
<ContextMenu {items} label="Chats"><button type="button" data-testid="ctx-target">Chats area</button></ContextMenu>
<div data-testid="plain"><Menu items={plain} label="Plain" /></div>
<output data-testid="state">{rows.join(',')}</output>
