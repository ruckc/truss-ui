<script lang="ts">
	import type { HTMLAttributes, HTMLTextareaAttributes } from 'svelte/elements';
	import { ariaInvalid, describe, issueText, type FieldIssue } from '../field.js';

	let {
		value = $bindable(''),
		label,
		hint,
		error,
		issues,
		defaultValue: _dv,
		rows = 3,
		autosize = false,
		mono = false,
		minRows,
		maxRows,
		class: klass = '',
		fieldAttrs,
		...rest
	}: Omit<HTMLTextareaAttributes, 'value' | 'defaultValue'> & { /** A number (as `.as('text')` may type it) is shown as its text. */ value?: string | number | null; /** Ignored: a `.as()` spread carries it, but `value` is the source of truth. */ defaultValue?: string | number | null; label?: string; hint?: string; error?: string; /** Validation issues (SvelteKit remote `form()`: `issues={f.bio.issues()}`): their messages show as the error text and the control gets `aria-invalid` and `aria-describedby`. `error` wins when both are set. */ issues?: FieldIssue[]; /** Number of visible text rows. Without `autosize` this is the fixed height, unless `minRows` is set. With `autosize` it is the default for `minRows`. */ rows?: number; /** Grow the height with the content, between `minRows` and `maxRows`. */ autosize?: boolean; /** Code/config editing: the monospace font (`--tr-font-mono`) at the code text size (never below `--tr-text-input-min`, so at least 16px on touch screens), with spellcheck, autocorrect and autocapitalize off. Attributes you pass override those defaults. Lines wrap by default (phones need it); pass `wrap="off"` to scroll horizontally instead. */ mono?: boolean; /** iOS Safari: automatic correction (`on`/`off`). Off by default with `mono`. The same type as Svelte's own `autocorrect` attribute, so spread textarea attributes fit. */ autocorrect?: 'on' | 'off' | '' | null; /** Minimum height in text rows. Without `autosize` it sets `rows`; with `autosize` the height starts here (default: `rows`, 3). */ minRows?: number; /** With `autosize`: the height stops growing at this many text rows and the field scrolls (default: unlimited). Rows are measured from the computed line height, padding and border, so it is exact in every density and in `mono`. */ maxRows?: number; /** Attributes for the outer `.tr-field` wrapper `<div>` (`data-testid`, `style`, ...). Here `class` already goes to the wrapper (added to `tr-field`) and all other attributes go to the `<textarea>`. */ fieldAttrs?: Omit<HTMLAttributes<HTMLDivElement>, 'children'> } = $props();

	const uid = $props.id();
	const id = $derived(rest.id ?? uid);
	const msgId = $derived(`${id}-msg`);
	const err = $derived(error ?? issueText(issues));
	const invalid = $derived(!!err || ariaInvalid(rest['aria-invalid']));
	let el: HTMLTextAreaElement;
	const monoAttrs = $derived(mono ? { spellcheck: false, autocorrect: 'off', autocapitalize: 'off' } as const : {});
	const minR = $derived(minRows ?? rows);

	$effect(() => {
		value; mono; minR; maxRows;
		if (!autosize || !el) return;
		const cs = getComputedStyle(el);
		const lh = parseFloat(cs.lineHeight);
		// padding is inside scrollHeight; the border is not, and border-box height includes it
		const border = parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth);
		const chrome = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) + border;
		const max = maxRows === undefined ? Infinity : Math.max(maxRows, minR) * lh + chrome;
		el.style.height = '0px';
		const want = el.scrollHeight + border;
		el.style.height = `${Math.min(Math.max(want, minR * lh + chrome), max)}px`;
		el.style.overflowY = want > max ? 'auto' : 'hidden';
	});
</script>

<div {...fieldAttrs} class={['tr-field', klass, fieldAttrs?.class]}>
	{#if label}<label class="tr-label" for={id}>{label}</label>{/if}
	<div class="tr-control" data-invalid={invalid} data-disabled={rest.disabled}>
		<textarea {...monoAttrs} {...rest} {id} rows={minR} class={{ mono }} bind:this={el} bind:value aria-invalid={invalid || undefined} aria-describedby={describe(rest['aria-describedby'], (err || hint) && msgId)} data-autosize={autosize || undefined}></textarea>
	</div>
	{#if err || hint}<div class="tr-hint" id={msgId} data-error={!!err}>{err ?? hint}</div>{/if}
</div>

<style>
	.tr-control { align-items: flex-start; padding: 6px 10px; }
	textarea { resize: vertical; flex: 1; min-width: 0; padding: 0; border: 0; outline: 0; background: none; color: var(--tr-on-surface); font: inherit; font-size: max(1em, var(--tr-text-input-min)); line-height: 1.4; }
	textarea[data-autosize] { resize: none; }
	textarea.mono { font-family: var(--tr-font-mono); font-size: max(var(--tr-text-sm), var(--tr-text-input-min)); tab-size: 2; }
	textarea::placeholder { color: var(--tr-placeholder); }
</style>
