<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, DialogHost, dialogs } from '#lib';
	import { fn } from './kit';

	let { kind = 'alert', intent = 'primary', multiline = false, queued = false }: { queued?: boolean; kind?: 'alert' | 'confirm' | 'prompt'; intent?: 'primary' | 'warning' | 'danger'; multiline?: boolean } = $props();
	const result = fn('result');
	let dead = false;

	function ask() {
		const o = { intent, title: 'Heads up' };
		const done = (v: unknown) => { if (!dead) result(v); };
		if (kind === 'alert') dialogs.alert('Saved.\nSecond line.', o).then(() => done('ok'));
		else if (kind === 'confirm') dialogs.confirm('Delete the file?', { ...o, okLabel: 'Delete' }).then(done);
		else dialogs.prompt('Your name?', { ...o, label: 'Name', defaultValue: 'Ada', multiline, validate: (v) => (v.trim() ? undefined : 'Required') }).then(done);
	}

	onMount(() => {
		ask();
		if (queued) ask(); // a second request waits behind the first
		return () => { dead = true; dialogs.clear(); };
	});
</script>

<Button onclick={ask}>Open</Button>
<DialogHost />
