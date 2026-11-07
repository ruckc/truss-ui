<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, ButtonGroup, CommandPalette, Menu, ShortcutSheet, registerCommand } from '#lib';
	import { fn } from './kit';

	let palette = $state(false);
	let sheet = $state(false);
	const ran = fn('ran');

	onMount(() => {
		const off = [
			registerCommand({ id: 'go-home', label: 'Go to home', group: 'Navigate', icon: 'info', shortcut: 'g h', keywords: ['start'], run: () => ran('go-home') }),
			registerCommand({ id: 'go-settings', label: 'Go to settings', group: 'Navigate', shortcut: 'g s', run: () => ran('go-settings') }),
			registerCommand({ id: 'save', label: 'Save document', group: 'File', shortcut: 'mod+s', allowInInput: true, run: () => ran('save') }),
			registerCommand({ id: 'hidden', label: 'Hidden command', when: () => false, run: () => ran('hidden') })
		];
		return () => off.forEach((f) => f());
	});

	const providers = [{ id: 'docs', label: 'Documents', search: async (q: string) => [{ id: `doc-${q}`, label: `Document about ${q}`, run: () => ran(`doc:${q}`) }] }];
</script>

<ButtonGroup>
	<Button variant="outlined" intent="neutral" shortcut="mod+s">Save</Button>
	<Button variant="outlined" intent="neutral">Other</Button>
</ButtonGroup>
<Menu items={[{ label: 'New', shortcut: 'mod+n' }]} />
<input data-testid="field" aria-label="Field" />
<CommandPalette bind:open={palette} {providers} />
<ShortcutSheet bind:open={sheet} />
