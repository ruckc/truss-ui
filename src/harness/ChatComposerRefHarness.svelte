<script lang="ts">
	import { untrack } from 'svelte';
	import { ChatComposer } from '@ruckc/truss-chat';

	let { value = 'hello world', trim = true }: { value?: string; trim?: boolean } = $props();
	let composer: ChatComposer;
	let draft = $state(untrack(() => value));
	let sent = $state('');
</script>

<button type="button" data-testid="focus" onclick={() => composer.focus()}>focus</button>
<button type="button" data-testid="caret" onclick={() => composer.select(2)}>caret</button>
<button type="button" data-testid="range" onclick={() => composer.select(1, 4)}>range</button>
<button type="button" data-testid="end" onclick={() => composer.select()}>end</button>
<ChatComposer bind:this={composer} bind:value={draft} {trim} onsend={(text, raw) => (sent = JSON.stringify([text, raw]))} />
<output data-testid="sent">{sent}</output>
