<script module lang="ts">
	export type PinInputLabels = {
		/** Name of the group when the field has no `label`, and the default name in `character`. */
		code: string;
		/** Accessible name of one box, from the field's name, the box number (1-based) and the number of boxes. */
		character: (name: string, n: number, total: number) => string;
	};
	const DEFAULTS: PinInputLabels = { code: 'Code', character: (name, n, total) => `${name} character ${n} of ${total}` };
</script>

<script lang="ts">
	import { useLabels } from '../labels.js';
	import { describe, issueText, type FieldIssue } from '../field.js';
	import { pinBackspace, pinCells, pinInsert, sanitizePin, type PinType } from '../pin.js';

	/**
	 * A one-time-code / PIN field: one box per character, in a `role="group"`. Typing fills a box and moves on, Backspace clears it and
	 * steps back, the arrow keys, Home and End move between boxes, and a paste (or the one-time code your phone offers from an SMS,
	 * which arrives in the focused box) spreads over the boxes. Characters the `type` does not accept are dropped. The value is a plain
	 * string of up to `length` characters; `oncomplete` fires once every box is filled. Every box has `autocomplete="one-time-code"`
	 * and, for `numeric`, a numeric keyboard (`inputmode`). With `mask` the characters are hidden like a password.
	 * With `name` a hidden input carries the value into a native form. The server render shows the value in its boxes.
	 */
	let {
		value = $bindable(''),
		length = 6,
		type = 'numeric',
		mask = false,
		label,
		hint,
		error,
		issues,
		disabled = false,
		autofocus = false,
		name,
		size = 'md',
		labels,
		oncomplete,
		onchange,
		class: klass = ''
	}: {
		/** The characters entered so far (at most `length`). Bindable. */
		value?: string;
		/** Number of boxes. */
		length?: number;
		/** Accepted characters: digits, letters and digits, or anything but whitespace. */
		type?: PinType;
		/** Hide the characters (`type="password"` boxes). */
		mask?: boolean;
		/** Visible label, also the name of the group. Without it the group is named "Code". */
		label?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`). Their messages show as the error text; `error` wins when both are set. */
		issues?: FieldIssue[];
		disabled?: boolean;
		/** Focus the first empty box when the component mounts. */
		autofocus?: boolean;
		/** Name of a hidden input that submits the value with a native form. */
		name?: string;
		size?: 'sm' | 'md' | 'lg';
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<PinInputLabels>;
		/** Called with the full code as soon as every box is filled. */
		oncomplete?: (value: string) => void;
		/** Called with the new value after the user edits it. */
		onchange?: (value: string) => void;
		class?: string;
	} = $props();
	const L = useLabels('PinInput', DEFAULTS, () => labels);

	const uid = $props.id();
	const err = $derived(error ?? issueText(issues));
	const cells = $derived(pinCells(value, length));
	let boxes = $state<HTMLInputElement[]>([]);
	let root = $state<HTMLElement>();

	function commit(next: string, focus?: number) {
		const full = next.length === length;
		if (next !== value) {
			value = next;
			onchange?.(next);
			if (full) oncomplete?.(next);
		}
		// the boxes show the value even when an edit was rejected (a letter in a numeric pin)
		const shown = pinCells(next, length);
		boxes.forEach((b, i) => { if (b.value !== shown[i]) b.value = shown[i]; });
		if (focus !== undefined) { boxes[focus]?.focus(); boxes[focus]?.select(); }
	}
	function put(i: number, raw: string) {
		const chars = sanitizePin(raw, type, length);
		if (!chars) return commit(value);
		const r = pinInsert(value, chars.length >= length ? 0 : i, chars, length);
		commit(r.value, r.focus);
	}
	function onkeydown(e: KeyboardEvent, i: number) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		const rtl = getComputedStyle(root!).direction === 'rtl';
		const go = (to: number) => { e.preventDefault(); boxes[Math.min(length - 1, Math.max(0, to))]?.focus(); };
		if (e.key === 'ArrowLeft') go(i + (rtl ? 1 : -1));
		else if (e.key === 'ArrowRight') go(i + (rtl ? -1 : 1));
		else if (e.key === 'Home') go(0);
		else if (e.key === 'End') go(length - 1);
		else if (e.key === 'Backspace' || e.key === 'Delete') {
			e.preventDefault();
			if (e.key === 'Delete') return commit(value.slice(0, i) + value.slice(i + 1), i);
			const r = pinBackspace(value, i);
			commit(r.value, r.focus);
		}
	}
	function oninput(e: Event, i: number) {
		const el = e.currentTarget as HTMLInputElement;
		if (!el.value) return commit(value.slice(0, i) + value.slice(i + 1), i);
		put(i, el.value);
	}
	function onpaste(e: ClipboardEvent, i: number) {
		e.preventDefault();
		put(i, e.clipboardData?.getData('text') ?? '');
	}
	$effect(() => {
		if (autofocus) boxes[Math.min(value.length, length - 1)]?.focus();
	});
</script>

<div class={['tr-field', klass]}>
	{#if label}<div class="tr-label" id="{uid}-lbl">{label}</div>{/if}
	<div
		bind:this={root}
		class="pin"
		role="group"
		aria-labelledby={label ? `${uid}-lbl` : undefined}
		aria-label={label ? undefined : L.code}
		aria-describedby={describe(undefined, (err || hint) && `${uid}-msg`)}
		data-size={size}
		data-invalid={!!err}
		data-disabled={disabled || undefined}
	>
		{#each cells as c, i (i)}
			<input
				bind:this={boxes[i]}
				class="box"
				type={mask ? 'password' : 'text'}
				inputmode={type === 'numeric' ? 'numeric' : 'text'}
				autocomplete="one-time-code"
				autocapitalize="off"
				autocorrect="off"
				spellcheck="false"
				enterkeyhint="done"
				aria-label={L.character(label ?? L.code, i + 1, length)}
				aria-invalid={!!err || undefined}
				{disabled}
				value={c}
				onkeydown={(e) => onkeydown(e, i)}
				oninput={(e) => oninput(e, i)}
				onpaste={(e) => onpaste(e, i)}
				onfocus={(e) => e.currentTarget.select()}
			/>
		{/each}
	</div>
	{#if name}<input type="hidden" {name} {value} />{/if}
	{#if err || hint}<div class="tr-hint" id="{uid}-msg" data-error={!!err}>{err ?? hint}</div>{/if}
</div>

<style>
	.pin { display: inline-flex; flex-wrap: wrap; gap: 8px; }
	.box {
		--ring: var(--tr-primary);
		width: 2.5em; height: var(--tr-control-h-lg, 40px); padding: 0; box-sizing: border-box;
		background: var(--tr-field-bg, var(--tr-surface-container-low)); color: var(--tr-on-surface);
		border: 1px solid var(--tr-field-border-color, var(--tr-outline-variant)); border-radius: var(--tr-radius-field, var(--tr-radius-sm));
		box-shadow: var(--tr-field-shadow, none);
		font: inherit; font-size: max(1.125em, var(--tr-text-input-min)); font-variant-numeric: tabular-nums; text-align: center;
		transition: background-color var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease);
	}
	.pin[data-size='sm'] .box { height: var(--tr-control-h); width: 2em; }
	.pin[data-size='lg'] .box { height: 48px; width: 3em; }
	.box:hover:not(:disabled) { background: var(--tr-field-bg-hover, var(--tr-surface-container)); border-color: var(--tr-field-border-color-hover, var(--tr-outline)); }
	.box:focus { outline: none; background: var(--tr-field-bg-hover, var(--tr-surface-container)); border-color: var(--tr-field-border-color-focus, var(--ring)); box-shadow: var(--tr-field-shadow-focus, inset 0 -2px 0 var(--ring), var(--tr-focus-ring)); }
	.pin[data-invalid='true'] .box { --ring: var(--tr-danger); border-color: var(--tr-danger); }
	.pin[data-invalid='true'] .box:not(:focus) { box-shadow: var(--tr-field-shadow-invalid, var(--tr-field-shadow, none)); }
	.box:disabled { opacity: 0.5; cursor: not-allowed; }
</style>
