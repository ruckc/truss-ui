<script lang="ts">
	import { ChatComposer, Comment, CommentThread, ThreadEvent } from '@ruckc/truss-chat';
	import { fn } from './kit';

	let { reply = true, events = true, role = true, plain = false, format = 'long', timed = true, avatar = false, slot = false }: { reply?: boolean; events?: boolean; role?: boolean; plain?: boolean; format?: 'long' | 'narrow'; timed?: boolean; avatar?: boolean; slot?: boolean } = $props();
	let value = $state('');
	const now = Date.now();
	const at = (min: number) => (timed ? now - min * 60_000 : undefined);
	const send = fn('send');
	const BROKEN = 'data:image/png;base64,broken';
	const body1 = 'The **export** fails with `E_TIMEOUT`.\n\nSee [the log](https://example.com/log) and <' + 'script>alert(1)<' + '/script>.';
</script>

<div style="width: 360px" data-testid="host">
	<CommentThread label="Issue 42" data-testid="thread">
		<Comment author="Dana Customer" role={role ? 'Customer' : undefined} time={at(180)} {plain} avatar={avatar ? BROKEN : undefined} text={body1} data-testid="c1" />
		{#if events}<ThreadEvent text="Solution shared" intent="success" time={at(60)} timeFormat={format} data-testid="e1" />{/if}
		<Comment author="Triage Bot" role={role ? 'Bot' : undefined} roleIntent="accent" time={at(2)} timeFormat={format} text={'Fixed in `v1.2.3`.'} data-testid="c2" />
		<Comment author="You" tone="self" data-testid="c3">{#if slot}<span data-testid="slotted">Custom body</span>{/if}</Comment>
		{#if events}
			<ThreadEvent intent="danger" icon="lock" data-testid="e2">Closed <b>locked</b></ThreadEvent>
			<ThreadEvent text="Warned" intent="warning" />
			<ThreadEvent text="Failed" intent="danger" />
			<ThreadEvent text="Noted" />
			<ThreadEvent text="Linked" intent="primary" />
		{/if}
		{#snippet composer()}{#if reply}<ChatComposer bind:value onsend={send} placeholder="Reply" />{/if}{/snippet}
	</CommentThread>
</div>
