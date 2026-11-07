<script lang="ts">
	import Button from '../Button.svelte';
	import Dialog from '../Dialog.svelte';
	import Input from '../Input.svelte';
	import Textarea from '../Textarea.svelte';
	import { tick } from 'svelte';
	import Icon from '../../icons/Icon.svelte';
	import { dialogs, type DialogRequest } from '../../dialogs.svelte.js';

	/** One on-screen dialog for a queued `dialogs.alert/confirm/prompt` call. Used by DialogHost. */
	let { req }: { req: DialogRequest } = $props();
	// the host remounts this component per request (keyed), so reading `req` once is intended

	const glyph = { primary: 'info', warning: 'warning', danger: 'error' } as const;
	const formId = $props.id();

	let open = $state(true);
	// svelte-ignore state_referenced_locally
	let value = $state(req.defaultValue ?? '');
	let error = $state<string>();
	let body = $state<HTMLElement>();
	let busy = $state(false);
	let failure = $state<string>();
	let chosen = false;
	let result: unknown;

	function done(v: unknown) {
		chosen = true;
		result = v;
		open = false; // close natively first so focus returns to the opener; `onclose` then settles
	}
	async function submit(e?: Event) {
		e?.preventDefault();
		if (busy) return;
		const prompt = req.kind === 'prompt';
		if (prompt) {
			const msg = req.validate?.(value);
			if (msg) { error = msg; return; }
		}
		const answer = prompt ? value : req.kind === 'confirm' ? true : undefined;
		if (req.onconfirm) {
			failure = undefined;
			busy = true;
			try {
				await req.onconfirm(value);
			} catch (err) {
				failure = err instanceof Error ? err.message : String(err);
				busy = false;
				await tick();
				focusTarget(); // OK was disabled and lost focus; let the user retry straight away
				return;
			}
			busy = false;
		}
		done(answer);
	}
	function closed() {
		dialogs.settle(req.id, chosen ? result : req.kind === 'confirm' ? false : req.kind === 'prompt' ? null : undefined);
	}

	// Native dialogs put you straight into the answer: the field, the OK button, or Cancel for destructive confirmations.
	function focusTarget() {
		const target = body?.closest('dialog')?.querySelector<HTMLElement>('[data-autofocus]');
		target?.focus();
		if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) target.select();
	}
	$effect(focusTarget);

	// While `onconfirm` is running the dialog cannot be dismissed: Escape's `cancel` event is vetoed here, and the
	// close button / backdrop click (which write `open`) are ignored by the binding below.
	$effect(() => {
		const dlg = body?.closest('dialog');
		const veto = (e: Event) => { if (busy) e.preventDefault(); };
		dlg?.addEventListener('cancel', veto);
		return () => dlg?.removeEventListener('cancel', veto);
	});
</script>

<Dialog bind:open={() => open, (v) => { if (!(busy && !v)) open = v; }} title={req.title} size="sm" alert={req.kind !== 'prompt'} onclose={closed}>
	<div bind:this={body} class="row" data-intent={req.intent}>
		<span class="ic"><Icon name={glyph[req.intent]} size={20} /></span>
		<form id={formId} onsubmit={submit}>
			<p class="msg">{req.message}</p>
			{#if req.kind === 'prompt'}
				{#if req.multiline}
					<Textarea
						bind:value
						label={req.label}
						{error}
						placeholder={req.placeholder}
						readonly={busy}
						data-autofocus
						oninput={() => (error = undefined)}
						onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }}
					/>
				{:else}
					<Input
						bind:value
						label={req.label}
						{error}
						type={req.type ?? 'text'}
						placeholder={req.placeholder}
						readonly={busy}
						data-autofocus
						oninput={() => (error = undefined)}
					/>
				{/if}
			{/if}
			{#if failure}<p class="fail" role="alert">{failure}</p>{/if}
		</form>
	</div>
	{#snippet footer()}
		{#if req.kind !== 'alert'}
			<Button variant="minimal" intent="neutral" disabled={busy} data-autofocus={req.intent === 'danger' && req.kind === 'confirm' ? '' : undefined} onclick={() => done(req.kind === 'confirm' ? false : null)}>{req.cancelLabel}</Button>
		{/if}
		<Button
			type="submit"
			form={formId}
			loading={busy}
			intent={req.intent}
			data-autofocus={req.kind === 'alert' || (req.kind === 'confirm' && req.intent !== 'danger') ? '' : undefined}
		>{req.okLabel}</Button>
	{/snippet}
</Dialog>

<style>
	.row { display: flex; gap: 12px; line-height: 1.45; }
	.row form { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
	.msg { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; padding-top: 5px; }
	.fail { margin: 0; color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.ic { flex: none; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 50%; background: var(--tr-primary-container); color: var(--tr-on-primary-container); }
	.row[data-intent='warning'] .ic { background: var(--tr-warning-container); color: var(--tr-on-warning-container); }
	.row[data-intent='danger'] .ic { background: var(--tr-danger-container); color: var(--tr-on-danger-container); }
</style>
