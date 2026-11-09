<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes } from 'svelte/elements';
	import { Button, Textarea } from '@ruckc/truss-ui';

	let {
		value = $bindable(''),
		onsend,
		onkeydown: hook,
		trim = true,
		busy = false,
		sendOn = 'enter',
		placeholder = 'Message',
		maxRows = 8,
		disabled = false,
		label = 'Message',
		sendLabel = 'Send',
		actions,
		class: klass = '',
		...rest
	}: Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'class'> & {
		/** The draft text. Bindable; cleared after a send. */
		value?: string;
		/** Called with the text when the user sends (trimmed unless `trim` is false) and, as the second argument, the raw draft. Not called while `busy` or when the draft is blank. */
		onsend?: (text: string, raw: string) => void;
		/** Called first on every keydown in the field, also during an IME composition (check `e.isComposing`). Call `e.preventDefault()` to skip the built-in send/newline handling, e.g. for history or completion keys. */
		onkeydown?: (e: KeyboardEvent) => void;
		/** Trim the text passed to `onsend`. Set false to keep leading/trailing whitespace and newlines (the blank check still ignores whitespace-only drafts). */
		trim?: boolean;
		/** A reply is in progress: the send button shows a spinner and is disabled, and sending does nothing. The text stays editable. */
		busy?: boolean;
		/** `enter`: Enter sends and Shift+Enter adds a newline. `mod-enter`: Ctrl/Cmd+Enter sends and Enter adds a newline. Enter never sends while an IME composition is in progress. */
		sendOn?: 'enter' | 'mod-enter';
		placeholder?: string;
		/** The field grows with its content up to this many rows, then scrolls. */
		maxRows?: number;
		/** Disables the field and the send button. */
		disabled?: boolean;
		/** Accessible name of the text field. */
		label?: string;
		/** Accessible name of the send button. */
		sendLabel?: string;
		/** Extra buttons placed between the field and the send button (attach, stop, voice, ...). */
		actions?: Snippet;
		/** Other attributes (`data-testid`, `id`, ...) go to the root `<div>`. `class` is added to it. */
		class?: string;
	} = $props();

	const empty = $derived(!value.trim());

	function send() {
		if (busy || disabled || empty) return;
		const raw = value;
		value = '';
		onsend?.(trim ? raw.trim() : raw, raw);
	}

	let root: HTMLDivElement;
	const field = () => root.querySelector('textarea')!;
	/** Focus the text field, e.g. after a dialog closes. */
	export function focus(options?: FocusOptions) {
		field().focus(options);
	}
	/** Select a range of the text, or put the caret at `start` (the end when omitted), e.g. after completing a command. Focuses the field. */
	export function select(start?: number, end?: number) {
		const el = field();
		const a = start ?? el.value.length;
		el.focus();
		el.setSelectionRange(a, end ?? a);
	}

	function onkeydown(e: KeyboardEvent) {
		hook?.(e);
		if (e.defaultPrevented) return;
		// keyCode 229 is the IME's "processing" key on browsers that report isComposing too late
		if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
		const wanted = sendOn === 'enter' ? !e.shiftKey : e.ctrlKey || e.metaKey;
		if (!wanted) return;
		e.preventDefault();
		send();
	}
</script>

<div {...rest} bind:this={root} class={['composer', klass]} aria-busy={busy}>
	<Textarea bind:value minRows={1} {maxRows} autosize {placeholder} {disabled} aria-label={label} {onkeydown} class="field" />
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
	<Button icon="send" aria-label={sendLabel} loading={busy} disabled={disabled || busy || empty} onclick={send} />
</div>

<style>
	.composer { display: flex; align-items: flex-end; gap: var(--tr-space-2); min-width: 0; }
	.composer :global(.field) { flex: 1; min-width: 0; }
	.actions { display: flex; align-items: center; gap: var(--tr-space-1); flex: none; }
</style>
