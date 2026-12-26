<script module lang="ts">
	import { FIELDS_DEFAULTS, type FormFieldsLabels } from './form-labels.js';
	export type FormDialogLabels = FormFieldsLabels & {
		/** Text of the Next button (when no `nextLabel` is given). */
		next: string;
		/** Text of the Back button (when no `backLabel` is given). */
		back: string;
		/** Text of the submit button (when no `submitLabel` is given). */
		submit: string;
		/** Text of the cancel button (when no `cancelLabel` is given). */
		cancel: string;
	};
	const DEFAULTS: FormDialogLabels = { next: 'Next', back: 'Back', submit: 'Save', cancel: 'Cancel', ...FIELDS_DEFAULTS };
</script>

<script lang="ts" generics="const F extends readonly FormItem[]">
	import { useLabels } from '../labels.js';
	import { tick, untrack, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Dialog from './Dialog.svelte';
	import FormFields from './internal/FormFields.svelte';
	import Stepper from './Stepper.svelte';
	import type { DialogIntent } from '../dialogs.svelte.js';
	import { FormState } from '../form-state.svelte.js';
	import type { FormButtonAttrs, FormCustomContext, JsonEditorContext, FormField, FormItem, FormLoadResult, FormLoadValues, FormStep, FormSubmitResult, FormValues } from '../form.js';

	/**
	 * A modal form built from the library's inputs, declared by `fields`. Each field renders the matching control
	 * (`text`, `textarea`, `number`, `select`, `combobox`, `multiselect`, `checkbox`, `switch`, `date`, `datetime`, `duration`,
	 * `tags`, `file`, `rows` (repeatable rows of any of these), or `custom` through the `custom` snippet) with its label, hint and error.
	 * Free `content` (a sentence, a snippet) can sit between the fields, and a `columns` group puts fields side by side (one column on a
	 * narrow dialog). A field whose `when(values)` is false is out of the form: not rendered, not validated and not submitted.
	 *
	 * Submitting (the button, or Enter in a single-line field; Ctrl/Cmd+Enter in a textarea) validates visible, enabled fields
	 * (`required`, then `validate`, sync or async) and focuses the first invalid one. Then `onsubmit(values)` runs: while it is pending the
	 * dialog stays open and busy; a throw or a returned `{ fieldErrors, error }` shows inline; otherwise the dialog closes and
	 * `onclose` receives the values. Cancel, Escape, the close button and a backdrop click close it with `null`.
	 * Values reset to each field's `default` whenever the dialog opens; a `default` may be a function, which runs on every open,
	 * and `load` can then fill in asynchronously fetched defaults (the fields are disabled meanwhile).
	 * A `required` select with no `default` (or a `default` of `undefined`) starts with no option chosen: `undefined`, shown as the placeholder.
	 *
	 * Each field sits in a wrapper with `data-field="<name>"`; its control carries `data-testid` (`testid`, else `form-field-<name>`). The description
	 * is linked with `aria-describedby`, controls get `aria-invalid`, `aria-required` and `aria-describedby` (hint, error), and a
	 * polite live region summarizes validation errors.
	 *
	 * With `steps` the fields are split over pages with a step indicator and Back / Next (Enter in a single-line field is Next); Next validates its own step,
	 * and the last step submits after validating every step.
	 *
	 * Use `dialogs.form()` for the promise-based form of the same dialog.
	 */
	let {
		open = $bindable(false),
		title,
		description,
		fields,
		steps,
		nextLabel,
		backLabel,
		submitLabel,
		cancelLabel,
		labels,
		intent = 'primary',
		size = 'md',
		submitAttrs,
		cancelAttrs,
		testid,
		load,
		onsubmit,
		onclose,
		custom,
		jsonEditor
	}: {
		/** Whether the dialog is shown. Bindable; values reset to the defaults each time it opens. */
		open?: boolean;
		/** Heading of the dialog. */
		title: string;
		/** Text above the fields, linked to the dialog with `aria-describedby`. */
		description?: string;
		/**
		 * The fields, in order. Declare the array in place (or `as const`) so the value type is inferred from it. Besides fields it may hold
		 * free `content` and `columns` groups of fields shown side by side (#419).
		 */
		fields: F;
		/** Split the fields over steps with a step indicator and Back / Next. A field named in no step appears on the last one. Values and their types are unchanged. */
		steps?: readonly FormStep[];
		/** Label of the Next button on every step but the last. Defaults to "Next". */
		nextLabel?: string;
		/** Label of the Back button. Defaults to "Back". */
		backLabel?: string;
		/** Label of the submit button. Defaults to "Save". */
		submitLabel?: string;
		/** Label of the cancel button. Defaults to "Cancel". */
		cancelLabel?: string;
		intent?: DialogIntent;
		/** Dialog width, as on `<Dialog>`. Defaults to `md`. */
		size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
		/** Extra attributes for the submit button, e.g. `{ 'data-testid': 'save' }`. */
		submitAttrs?: FormButtonAttrs;
		/** Extra attributes for the cancel button, e.g. `{ 'data-testid': 'cancel' }`. */
		cancelAttrs?: FormButtonAttrs;
		/**
		 * Prefix for the test ids, so several dialogs on one page (closed ones stay in the DOM) can be told apart:
		 * `testid="new-branch"` gives `new-branch-submit`, `new-branch-cancel`, `new-branch-error` (the form-level error) and `new-branch-field-<name>`.
		 * A field's own `testid`, and a `data-testid` in `submitAttrs` / `cancelAttrs`, win over the prefix.
		 * Without it the ids are `form-field-<name>`, and the buttons get none.
		 */
		testid?: string;
		/**
		 * Defaults fetched each time the dialog opens (the current branch head, a suggested name). Runs after the synchronous
		 * `default`s are applied; the fields and the submit button stay disabled while it is pending. The returned values
		 * (keyed by field `name`; `undefined` entries are ignored) replace those defaults. A rejection shows as the form
		 * error and leaves the synchronous defaults in place. Closing the dialog first discards a late result.
		 *
		 * It may instead return `{ values, fields }`: `values` as above, and `fields` keyed by field `name` with `options` (for a
		 * `select`, `combobox` or `multiselect`, e.g. fetched on open) and `description` (the field's help text), which replace the
		 * declared ones until the dialog is reopened. A result is read this way only when it has a `values` or `fields` key and no
		 * field is named `values` or `fields`.
		 */
		load?: () => Promise<FormLoadValues<F> | FormLoadResult<F>>;
		/**
		 * Called with the validated values. May be async: the dialog then stays open and busy (fields, Cancel, Escape and the
		 * close button disabled) until it settles. A thrown error, or a returned `{ fieldErrors, error }`, shows inline and keeps
		 * the dialog open. Otherwise the dialog closes.
		 */
		onsubmit?: (values: FormValues<F>) => unknown;
		/** Called after the dialog has closed: the submitted values, or `null` when it was dismissed (Cancel, Escape, close button, backdrop). */
		onclose?: (values: FormValues<F> | null) => void;
		/** Renders the control of every `type: 'custom'` field: put `id` on the control and spread `attrs` onto it. */
		custom?: Snippet<[FormCustomContext]>;
		/** The code editor of every `type: 'json'` field on desktop (wire `text` / `onchange`, put `id` on the editor and spread `attrs`); without it, or on a phone, those fields use a monospace textarea. */
		jsonEditor?: Snippet<[JsonEditorContext]>;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<FormDialogLabels>;
	} = $props();
	const L = useLabels('FormDialog', DEFAULTS, () => labels);

	const uid = $props.id();
	const formId = `${uid}-form`;
	const descId = `${uid}-desc`;

	let formError = $state<string>();
	let busy = $state(false);
	let loading = $state(false);
	let gen = 0;
	let result: FormValues<F> | null = null;
	let was: boolean | undefined;
	// multi-step: the shown step; a field not named in any step belongs to the last one
	let step = $state(0);
	const last = $derived(steps ? steps.length - 1 : 0);
	/** The step of an entry: a `columns` group is on the first step that names it or one of its fields, and its fields go with it. */
	const stepOf = (it: FormItem | string): number => {
		const name = typeof it === 'string' ? it : it.name;
		const g = typeof it !== 'string' && it.type === 'columns' ? it : form.groupOf(name);
		const names = g ? [g.name, ...g.fields.map((f) => f.name)] : [name];
		const i = steps?.findIndex((s) => names.some((n) => s.fields.includes(n))) ?? -1;
		if (i >= 0) return i;
		// unnamed top-level content stays beside what it explains: the step of the entry before it, or of the first field after it when it leads
		if (typeof it !== 'string' && it.type === 'content' && !g) {
			const at = form.items.indexOf(it);
			if (at > 0) return stepOf(form.items[at - 1]);
			const next = form.items.find((x) => x.type !== 'content');
			if (next) return stepOf(next);
		}
		return last;
	};
	const onStep = (f: FormItem): boolean => !steps || stepOf(f) === step;
	/** The field an error key belongs to (a name can contain dots itself, and `name.0.sub` is a cell of a rows field). */
	const ownerOf = (key: string) => form.fields.find((f) => f.name === key) ?? form.fields.find((f) => key.startsWith(`${f.name}.`));
	const stepErrors = (i: number) => Object.keys(form.errors).some((k) => stepOf(ownerOf(k) ?? k) === i);
	const form: FormState = new FormState({ fields: () => fields, shown: onStep, testid: () => testid ?? 'form', required: (l) => L.required(l) });

	function reset() {
		if (step) void tick().then(() => form.painted++);
		step = 0;
		form.reset();
		formError = undefined;
		busy = false;
		loading = false;
		const mine = ++gen;
		if (load) {
			loading = true;
			load().then(
				(res) => {
					if (mine !== gen) return;
					const structured = !!res && ('values' in res || 'fields' in res) && !form.fields.some((f) => f.name === 'values' || f.name === 'fields');
					const got = (structured ? (res as FormLoadResult<F>).values : res) as Record<string, unknown> | null | undefined;
					if (structured) form.patches = { ...(res as FormLoadResult<F>).fields };
					form.load(got);
					loading = false;
					void tick().then(refocus);
				},
				(err) => {
					if (mine !== gen) return;
					formError = err instanceof Error ? err.message : String(err);
					loading = false;
					void tick().then(refocus);
				}
			);
		}
	}
	// values start over every time the dialog opens (and once at creation, even when closed)
	$effect.pre(() => {
		if (was === undefined || (open && !was)) untrack(reset);
		if (was && !open) gen++; // a pending `load` is discarded once the dialog closes
		was = open;
	});

	const announcement = $derived.by(() => {
		const list = Object.values(form.errors);
		return list.length ? L.errors(list.length, list) : '';
	});

	function refocus() {
		if (!open) return;
		const first = form.entries().find((e) => !e.off && !e.rows);
		if (first) form.controlOf(first.key)?.focus();
	}
	// Initial focus: the first field you can type into.
	$effect(() => {
		if (!open) return;
		untrack(refocus);
	});

	function focusInvalid() {
		const bad = form.entries().find((e) => form.errors[e.key]);
		(bad ? form.controlOf(bad.key) : form.root?.closest('dialog')?.querySelector<HTMLElement>('[data-submit]'))?.focus();
	}

	/** Messages for the visible, enabled fields that `which` selects: `required`, then `validate`. */
	async function validate(which: (f: FormField) => boolean) {
		const found: Record<string, string> = {};
		const list = form.entries(which).filter((e) => !e.off);
		const messages = await Promise.all(list.map(async (e) => form.problem(e.f, e.key, e.scope)));
		// a field that left the form (`when`) while its check was on its way keeps no message
		const still = new Set(form.entries(which).map((e) => e.key));
		messages.forEach((m, i) => { if (m && still.has(list[i].key)) found[list[i].key] = String(m); });
		return found;
	}

	/** Shows step `i` and puts focus on its first field. */
	async function go(i: number) {
		step = i;
		await tick();
		refocus();
	}

	async function submit(e?: Event) {
		e?.preventDefault();
		if (busy || loading) return;
		busy = true;
		formError = undefined;
		let found: Record<string, string> = {};
		let next: FormValues<F> | null = null;
		const paging = !!steps && step < last;
		try {
			// Next checks this step only; the submit checks every step
			found = await validate(paging ? onStep : () => true);
			if (!paging && !Object.keys(found).length) {
				next = form.flat() as FormValues<F>;
				const r = (await onsubmit?.(next)) as FormSubmitResult;
				Object.assign(found, r?.fieldErrors);
				formError = r?.error;
			}
		} catch (err) {
			formError = err instanceof Error ? err.message : String(err);
		}
		form.errors = found;
		busy = false;
		if (Object.keys(found).length || formError) {
			// an error on an earlier step: go back to it
			const bad = form.fields.find((f) => Object.keys(found).some((k) => ownerOf(k) === f));
			if (bad && steps) step = stepOf(bad);
			await tick();
			focusInvalid();
			return;
		}
		if (paging) return go(step + 1);
		result = next;
		open = false; // close natively first so focus returns to the opener; `onclose` then reports
	}

	function closed() {
		const r = result;
		result = null;
		onclose?.(r);
	}

	// While submitting the dialog cannot be dismissed: Escape's `cancel` event is vetoed here, and the
	// close button / backdrop click (which write `open`) are ignored by the binding below.
	$effect(() => {
		const dlg = form.root?.closest('dialog');
		const veto = (e: Event) => { if (busy) e.preventDefault(); };
		dlg?.addEventListener('cancel', veto);
		return () => dlg?.removeEventListener('cancel', veto);
	});
</script>

<Dialog
	bind:open={() => open, (v) => { if (!(busy && !v)) open = v; }}
	{title}
	{size}
	onclose={closed}
	aria-describedby={description ? descId : undefined}
>
	<div bind:this={form.root} class="body">
		{#if description}<p class="desc" id={descId}>{description}</p>{/if}
		{#if steps}
			<Stepper
				steps={steps.map((s, i) => ({ id: String(i), label: s.title, description: s.description, error: stepErrors(i) }))}
				bind:current={() => step, (i) => void go(i)}
				clickable={!busy && !loading}
			/>
		{/if}
		<form id={formId} novalidate aria-busy={busy || loading || undefined} onsubmit={submit}>
			<fieldset disabled={busy || loading}>
				<FormFields {form} labels={L} {uid} errorOf={(key) => form.errors[key]} onsubmit={submit} {custom} {jsonEditor} />
			</fieldset>
			{#if formError}<p class="fail" role="alert" data-testid={testid ? `${testid}-error` : undefined}>{formError}</p>{/if}
		</form>
		<div class="sr" role="status" aria-live="polite">{announcement}</div>
	</div>
	{#snippet footer()}
		<Button data-testid={testid ? `${testid}-cancel` : undefined} {...cancelAttrs} variant="minimal" intent="neutral" disabled={busy} onclick={() => (open = false)}>{cancelLabel ?? L.cancel}</Button>
		{#if steps && step > 0}
			<Button data-testid={testid ? `${testid}-back` : undefined} variant="outlined" intent="neutral" disabled={busy || loading} onclick={() => go(step - 1)}>{backLabel ?? L.back}</Button>
		{/if}
		{#if steps && step < last}
			<Button data-testid={testid ? `${testid}-next` : undefined} type="submit" form={formId} loading={busy} disabled={loading} {intent} data-submit>{nextLabel ?? L.next}</Button>
		{:else}
			<Button data-testid={testid ? `${testid}-submit` : undefined} {...submitAttrs} type="submit" form={formId} loading={busy} disabled={loading} {intent} data-submit>{submitLabel ?? L.submit}</Button>
		{/if}
	{/snippet}
</Dialog>

<style>
	.body { display: flex; flex-direction: column; gap: 12px; }
	.desc { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
	form { min-width: 0; }
	fieldset { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; border: 0; min-width: 0; }
	.fail { margin: 12px 0 0; color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.sr { position: absolute; top: 0; left: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
