<script lang="ts" generics="V extends string | number | null">
	import { untrack, type Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../../field.js';
	import type { EditDirection } from '../../mask.js';
	import type { FormattedEdit } from '../../formatted.js';

	/** The shared field behind PhoneInput, CurrencyInput and CardInput: a text input whose text is re-formatted on every edit with the caret kept in place. */
	let {
		value = $bindable(),
		edit,
		display,
		wire,
		label,
		ariaLabel,
		hint,
		error,
		issues,
		name,
		disabled = false,
		size = 'md',
		left,
		right,
		onchange,
		onfocus,
		onblur,
		extraDescribedby,
		inputType = 'text',
		type: _t,
		defaultValue: _dv,
		fieldClass,
		fieldAttrs,
		class: klass,
		...rest
	}: Omit<HTMLInputAttributes, 'value' | 'size' | 'children' | 'oninput' | 'onchange' | 'onfocus' | 'onblur'> & {
		/** The native input type (`tel` for a phone). */
		inputType?: 'text' | 'tel';
		value?: V;
		/** Re-formats an edit: the new text and caret from the text the user produced. */
		edit: (text: string, caret: number, prev: string, dir?: EditDirection) => FormattedEdit<V>;
		/** The text for a model value; `focused` is true while the input has focus. */
		display: (value: V, focused: boolean) => string;
		/** The string a native form post submits for the value. */
		wire: (value: V) => string;
		label?: string;
		ariaLabel?: string;
		hint?: string;
		error?: string;
		issues?: FieldIssue[];
		name?: string;
		disabled?: boolean;
		size?: 'sm' | 'md' | 'lg';
		/** Content before the text, inside the control. */
		left?: Snippet;
		/** Content after the text, inside the control. */
		right?: Snippet;
		onchange?: (value: V) => void;
		onfocus?: HTMLInputAttributes['onfocus'];
		onblur?: HTMLInputAttributes['onblur'];
		/** Extra ids for `aria-describedby`. */
		extraDescribedby?: string;
		fieldClass?: string;
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
		class?: HTMLInputAttributes['class'];
	} = $props();

	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	let focused = false;
	let text = $state(untrack(() => display(value as V, false)));
	let last = value;
	// the model changed from outside (a form reset, a repopulated spread): show it; our own edits already set `last`
	$effect(() => {
		const v = value;
		if (v !== last) { last = v; text = display(v as V, focused); }
	});

	function onInput(e: Event & { currentTarget: HTMLInputElement }) {
		const el = e.currentTarget;
		const t = (e as unknown as InputEvent).inputType;
		const dir: EditDirection | undefined = t === 'deleteContentBackward' ? 'back' : t === 'deleteContentForward' ? 'forward' : undefined;
		const r = edit(el.value, el.selectionStart!, text, dir);
		text = r.text;
		el.value = r.text;
		el.setSelectionRange(r.caret, r.caret);
		last = r.value;
		if (r.value !== value) { value = r.value; onchange?.(r.value); }
	}
</script>

<div {...fieldAttrs} class={['tr-field', fieldClass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-control" data-size={size} data-invalid={invalid} data-disabled={disabled}>
		{#if left}<span class="slot">{@render left()}</span>{/if}
		<input
			autocomplete="off" spellcheck="false" {...rest} class={['tr-bare', klass]} {id} type={inputType} {disabled} value={text}
			aria-label={label ? undefined : ariaLabel} aria-invalid={invalid || undefined}
			aria-describedby={describe(rest['aria-describedby'], extraDescribedby, (err || hint) && `${id}-msg`)}
			oninput={onInput}
			onfocus={(e) => { focused = true; text = display(value as V, true); onfocus?.(e); }}
			onblur={(e) => { focused = false; text = display(value as V, false); onblur?.(e); }}
		/>
		{#if right}<span class="slot">{@render right()}</span>{/if}
	</div>
	{#if name}<input type="hidden" {name} value={wire(value as V)} {disabled} />{/if}
	{#if err || hint}<div class="tr-hint" id="{id}-msg" data-error={!!err}>{err ?? hint}</div>{/if}
</div>

<style>
	.slot { display: inline-flex; align-items: center; color: var(--tr-on-surface-variant); }
	.tr-control[data-size='sm'] { min-height: var(--tr-control-h-sm); font-size: var(--tr-text-sm); }
	.tr-control[data-size='lg'] { min-height: var(--tr-control-h-lg); }
</style>
