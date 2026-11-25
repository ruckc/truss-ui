<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';
	import type { IconSource, Intent } from '../types.js';
	import Button from './Button.svelte';
	import { copyText } from '../clipboard.js';

	let {
		text,
		label = 'Copy',
		copiedLabel = 'Copied',
		iconOnly = false,
		timeout = 2000,
		toast = false,
		oncopy,
		variant = 'minimal',
		intent = 'neutral',
		size = 'sm',
		...rest
	}: Omit<HTMLButtonAttributes, 'children' | 'onclick' | 'type' | 'oncopy'> & {
		// A deliberately narrow, explicit slice of Button's props. Never `ComponentProps<typeof Button>`: that is a union (anchor | button) which TypeScript
		// cannot represent in a consumer's type-check once it comes from the packaged .d.ts ("union type that is too complex", #259).
		variant?: 'filled' | 'tonal' | 'outlined' | 'minimal';
		intent?: Intent;
		size?: 'sm' | 'md' | 'lg';
		rightIcon?: IconSource;
		shortcut?: string;
		tooltip?: string | false;
		collapseLabelBelow?: number | true;
		count?: number;
		disabledReason?: string;
		focusableWhenDisabled?: boolean;
		/** What to copy: a string, or a function called at the moment of the click (the current value of something). */
		text: string | (() => string);
		/** The button's text (its accessible name when `iconOnly`). */
		label?: string;
		/** What it says, and announces, after a successful copy. */
		copiedLabel?: string;
		/** Show only the icon; the label becomes the accessible name and the tooltip. */
		iconOnly?: boolean;
		/** Milliseconds the Copied state stays; 0 keeps it until the next click. */
		timeout?: number;
		/** Also show the success toast of `copyText`. Off by default: the button itself says Copied and announces it. A failure always toasts the text so it can be copied by hand. */
		toast?: boolean;
		/** Called with whether the copy worked. */
		oncopy?: (ok: boolean) => void;
	} = $props();

	let copied = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	$effect(() => () => clearTimeout(timer));

	async function copy() {
		const ok = await copyText(typeof text === 'function' ? text() : text, { success: toast ? undefined : false });
		clearTimeout(timer);
		copied = ok;
		if (ok && timeout > 0) timer = setTimeout(() => (copied = false), timeout);
		oncopy?.(ok);
	}
	const shown = $derived(copied ? copiedLabel : label);
</script>

<Button {...rest} {variant} {intent} {size} icon={copied ? 'tick' : 'copy'} aria-label={iconOnly ? shown : undefined} onclick={copy}>{iconOnly ? undefined : shown}</Button>
<span class="tr-visually-hidden" role="status">{copied ? copiedLabel : ''}</span>
