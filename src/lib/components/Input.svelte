<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { HTMLAttributes, HTMLInputAttributes } from 'svelte/elements';
	import Icon from '../icons/Icon.svelte';
	import type { IconSource } from '../types.js';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	type Props = Omit<HTMLInputAttributes, 'size'> & {
		value?: string | number | null;
		/** Ignored: the spread from `.as()` carries it, but the current `value` already is the source of truth. */
		defaultValue?: string | number | null;
		label?: string;
		hint?: string;
		error?: string;
		/** Validation issues (SvelteKit remote `form()`: `issues={f.title.issues()}`). Their messages show as the error text; the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */
		issues?: FieldIssue[];
		icon?: IconSource;
		right?: Snippet;
		size?: 'sm' | 'md' | 'lg';
		/** Monospace (`--tr-font-mono`) with tabular figures, like `Text` `mono`: cron expressions, ids, hashes. Spellcheck, autocorrect and autocapitalize are off unless you pass them. */
		mono?: boolean;
		/** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `style`, ...). Here `class` already goes to the wrapper (added to `tr-field`) and all other attributes go to the `<input>`. */
		fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'>;
	};

	let { value = $bindable(), label, hint, error, issues, defaultValue: _dv, icon, right, size = 'md', mono = false, class: klass = '', fieldAttrs, ...rest }: Props = $props();
	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	const msgId = $derived(`${id}-msg`);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
</script>

<div {...fieldAttrs} class={['tr-field', klass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="control" data-size={size} data-invalid={invalid} data-disabled={rest.disabled}>
		{#if icon}<span class="slot left"><Icon name={icon} /></span>{/if}
		<input {...(mono ? { spellcheck: false, autocorrect: 'off', autocapitalize: 'off' } as const : {})} {...rest} {id} class={{ mono }} bind:value aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], (err || hint) && msgId)} />
		{#if right}<span class="slot right">{@render right()}</span>{/if}
	</div>
	{#if err || hint}<div class="tr-hint" id={msgId} data-error={!!err}>{err ?? hint}</div>{/if}
</div>

<style>
	.control {
		--ring: var(--tr-primary);
		display: flex; align-items: center; gap: 6px;
		height: var(--tr-control-h); padding: 0 10px;
		background: var(--tr-field-bg, var(--tr-surface-container-low));
		border: 1px solid var(--tr-field-border-color, var(--tr-outline-variant));
		border-radius: var(--tr-radius-field, var(--tr-radius-sm));
		box-shadow: var(--tr-field-shadow, none);
		color: var(--tr-on-surface-variant);
		transition: background-color var(--tr-dur) var(--tr-ease), box-shadow var(--tr-dur) var(--tr-ease), border-color var(--tr-dur) var(--tr-ease);
	}
	.control[data-size='sm'] { height: var(--tr-control-h-sm); font-size: var(--tr-text-sm); }
	.control[data-size='lg'] { height: var(--tr-control-h-lg); }
	/* Material tonal fill on hover */
	.control:hover:not([data-disabled='true']) { background: var(--tr-field-bg-hover, var(--tr-surface-container)); border-color: var(--tr-field-border-color-hover, var(--tr-outline)); }
	/* Focus: tonal fill + 2px bottom indicator + soft glow — border width never changes, so layout doesn't shift */
	.control:focus-within {
		background: var(--tr-field-bg-hover, var(--tr-surface-container));
		border-color: var(--tr-field-border-color-focus, var(--ring));
		box-shadow: var(--tr-field-shadow-focus, inset 0 -2px 0 var(--ring), var(--tr-focus-ring));
	}
	.control[data-invalid='true'] { --ring: var(--tr-danger); border-color: var(--tr-danger); }
	.control[data-invalid='true']:not(:focus-within) { box-shadow: var(--tr-field-shadow-invalid, var(--tr-field-shadow, none)); }
	.control[data-invalid='true']:focus-within { box-shadow: var(--tr-input-shadow-focus-invalid, inset 0 -2px 0 var(--ring), 0 0 0 3px color-mix(in srgb, var(--tr-danger) 30%, transparent)); }
	.control[data-disabled='true'] { opacity: 0.5; cursor: not-allowed; }
	input {
		flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: 0; background: none;
		color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min));
	}
	input.mono { font-family: var(--tr-font-mono); font-variant-numeric: tabular-nums; }
	input::placeholder { color: var(--tr-placeholder); opacity: 1; }
	.slot { display: inline-flex; align-items: center; }
</style>
