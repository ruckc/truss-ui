<script lang="ts" generics="const F extends readonly FormField[]">
	import { tick, untrack, type Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Checkbox from './Checkbox.svelte';
	import Combobox from './Combobox.svelte';
	import DatePicker from './DatePicker.svelte';
	import DateTimePicker from './DateTimePicker.svelte';
	import Dialog from './Dialog.svelte';
	import DurationInput from './DurationInput.svelte';
	import Input from './Input.svelte';
	import MultiSelect from './MultiSelect.svelte';
	import NumberInput from './NumberInput.svelte';
	import Select from './Select.svelte';
	import Switch from './Switch.svelte';
	import TagInput from './TagInput.svelte';
	import Textarea from './Textarea.svelte';
	import type { DialogIntent } from '../dialogs.svelte.js';
	import type { FormButtonAttrs, FormCustomContext, FormField, FormLoadResult, FormOption, FormSubmitResult, FormValues } from '../form.js';

	/**
	 * A modal form built from the library's inputs, declared by `fields`. Each field renders the matching control
	 * (`text`, `textarea`, `number`, `select`, `combobox`, `multiselect`, `checkbox`, `switch`, `date`, `datetime`, `duration`,
	 * `tags`, or `custom` through the `custom` snippet) with its label, hint and error.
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
	 * Use `dialogs.form()` for the promise-based form of the same dialog.
	 */
	let {
		open = $bindable(false),
		title,
		description,
		fields,
		submitLabel = 'Save',
		cancelLabel = 'Cancel',
		intent = 'primary',
		size = 'md',
		submitAttrs,
		cancelAttrs,
		testid,
		load,
		onsubmit,
		onclose,
		custom
	}: {
		/** Whether the dialog is shown. Bindable; values reset to the defaults each time it opens. */
		open?: boolean;
		/** Heading of the dialog. */
		title: string;
		/** Text above the fields, linked to the dialog with `aria-describedby`. */
		description?: string;
		/** The fields, in order. Declare the array in place (or `as const`) so the value type is inferred from it. */
		fields: F;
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
		 * `testid="new-branch"` gives `new-branch-submit`, `new-branch-cancel` and `new-branch-field-<name>`.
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
		load?: () => Promise<Partial<FormValues<F>> | FormLoadResult<F>>;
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
	} = $props();

	const uid = $props.id();
	const formId = `${uid}-form`;
	const descId = `${uid}-desc`;

	const blank: Record<FormField['type'], () => unknown> = {
		text: () => '', textarea: () => '', number: () => null, select: () => undefined, combobox: () => '', multiselect: () => [],
		checkbox: () => false, switch: () => false, date: () => '', datetime: () => '', duration: () => null, tags: () => [], custom: () => undefined
	};

	let values = $state<Record<string, any>>({});
	let errors = $state<Record<string, string>>({});
	let formError = $state<string>();
	let busy = $state(false);
	let loading = $state(false);
	let patches = $state.raw<Record<string, { options?: readonly FormOption[]; description?: string } | undefined>>({});
	let gen = 0;
	let root = $state<HTMLElement>();
	let result: FormValues<F> | null = null;
	let was: boolean | undefined;
	let seq = 0;

	function reset() {
		const v: Record<string, unknown> = {};
		for (const f of fields) {
			const d: unknown = typeof f.default === 'function' ? f.default(v) : f.default;
			v[f.name] = d === undefined ? blank[f.type]() : Array.isArray(d) ? [...d] : d;
		}
		values = v;
		errors = {};
		formError = undefined;
		busy = false;
		loading = false;
		patches = {};
		const mine = ++gen;
		if (load) {
			loading = true;
			load().then(
				(res) => {
					if (mine !== gen) return;
					const structured = !!res && ('values' in res || 'fields' in res) && !fields.some((f) => f.name === 'values' || f.name === 'fields');
					const got = (structured ? (res as FormLoadResult<F>).values : res) as Record<string, unknown> | null | undefined;
					if (structured) patches = { ...(res as FormLoadResult<F>).fields };
					for (const f of fields) {
						const d = got?.[f.name];
						if (d !== undefined) values[f.name] = Array.isArray(d) ? [...d] : d;
					}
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

	const visible = (f: FormField) => f.visible?.(values) !== false;
	const disabled = (f: FormField) => f.disabled?.(values) === true;
	// a select is empty until an option is chosen, and `''` can be an option
	const unset = (f: FormField, v: unknown) => (f.type === 'select' ? v === undefined : empty(v));
	const empty = (v: unknown) => v == null || v === false || (typeof v === 'string' ? !v.trim() : Array.isArray(v) && !v.length);
	const label = (f: FormField) => (f.required ? `${f.label} *` : f.label);
	const options = (f: { name: string; options: readonly FormOption[] }) => [...(patches[f.name]?.options ?? f.options)];
	const hintOf = (f: FormField) => patches[f.name]?.description ?? f.hint;
	const testidOf = (f: FormField) => f.testid ?? `${testid ?? 'form'}-field-${f.name}`;

	function set(name: string, v: unknown) {
		values[name] = v;
		delete errors[name];
	}

	const announcement = $derived.by(() => {
		const list = Object.values(errors);
		return list.length ? `${list.length === 1 ? '1 error' : `${list.length} errors`}: ${list.join('. ')}` : '';
	});

	/** The element that takes focus and the ARIA attributes of a field: its first input, else its first button. */
	function controlOf(name: string): HTMLElement | undefined {
		const w = root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(name)}"]`);
		return (w?.querySelector<HTMLElement>('input:not([type=hidden]), textarea') ?? w?.querySelector<HTMLElement>('button')) ?? undefined;
	}

	// Not every input forwards ARIA attributes, so state, requiredness and hints are applied to the control here.
	$effect(() => {
		for (const f of fields) {
			void visible(f);
			const msg = errors[f.name];
			const c = controlOf(f.name);
			if (!c) continue;
			if (f.type !== 'custom') c.setAttribute('data-testid', testidOf(f));
			if (msg) c.setAttribute('aria-invalid', 'true');
			else c.removeAttribute('aria-invalid');
			if (f.required) c.setAttribute('aria-required', 'true');
			else c.removeAttribute('aria-required');
			const hints = [...c.closest('[data-field]')!.querySelectorAll<HTMLElement>('.tr-hint')];
			hints.forEach((h) => { h.id ||= `${uid}-hint${seq++}`; });
			// a control that describes itself (Input, checkbox, switch) keeps its own list
			if (c.hasAttribute('aria-describedby') && !('ffDesc' in c.dataset)) continue;
			if (hints.length) {
				c.setAttribute('aria-describedby', hints.map((h) => h.id).join(' '));
				c.dataset.ffDesc = '';
			} else {
				c.removeAttribute('aria-describedby');
				delete c.dataset.ffDesc;
			}
		}
	});

	function refocus() {
		if (!open) return;
		const first = fields.find((f) => visible(f) && !disabled(f));
		if (first) controlOf(first.name)?.focus();
	}
	// Initial focus: the first field you can type into.
	$effect(() => {
		if (!open) return;
		untrack(refocus);
	});

	function focusInvalid() {
		const bad = fields.find((f) => errors[f.name]);
		(bad ? controlOf(bad.name) : root?.closest('dialog')?.querySelector<HTMLElement>('[data-submit]'))?.focus();
	}

	async function submit(e?: Event) {
		e?.preventDefault();
		if (busy || loading) return;
		busy = true;
		formError = undefined;
		const found: Record<string, string> = {};
		let next: FormValues<F> | null = null;
		try {
			await Promise.all(
				fields.map(async (f) => {
					if (!visible(f) || disabled(f)) return;
					const v = values[f.name];
					if (f.required && unset(f, v)) found[f.name] = `${f.label} is required`;
					else {
						const m = await (f.validate as ((v: unknown, all: Record<string, unknown>) => unknown) | undefined)?.(v, values);
						if (m) found[f.name] = String(m);
					}
				})
			);
			if (!Object.keys(found).length) {
				next = $state.snapshot(values) as FormValues<F>;
				const r = (await onsubmit?.(next)) as FormSubmitResult;
				Object.assign(found, r?.fieldErrors);
				formError = r?.error;
			}
		} catch (err) {
			formError = err instanceof Error ? err.message : String(err);
		}
		errors = found;
		busy = false;
		if (Object.keys(found).length || formError) {
			await tick();
			focusInvalid();
			return;
		}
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
		const dlg = root?.closest('dialog');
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
	<div bind:this={root} class="body">
		{#if description}<p class="desc" id={descId}>{description}</p>{/if}
		<form id={formId} novalidate aria-busy={busy || loading || undefined} onsubmit={submit}>
			<fieldset disabled={busy || loading}>
				{#each fields as f (f.name)}
					{#if visible(f)}
						<div class="ff" data-field={f.name} data-type={f.type}>
							{#if f.type === 'text'}
								<Input type={f.inputType ?? 'text'} label={label(f)} hint={hintOf(f)} error={errors[f.name]} placeholder={f.placeholder} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'textarea'}
								<Textarea
									label={label(f)} hint={hintOf(f)} error={errors[f.name]} placeholder={f.placeholder} disabled={disabled(f)}
									bind:value={() => values[f.name], (v) => set(f.name, v)}
									onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }}
								/>
							{:else if f.type === 'number'}
								<NumberInput label={label(f)} hint={hintOf(f)} error={errors[f.name]} placeholder={f.placeholder} min={f.min} max={f.max} step={f.step} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'select'}
								<Select label={label(f)} error={errors[f.name]} placeholder={f.placeholder} options={options(f)} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'combobox'}
								<Combobox label={label(f)} error={errors[f.name]} placeholder={f.placeholder} options={options(f)} allowCustom={f.allowCustom} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'multiselect'}
								<MultiSelect label={label(f)} error={errors[f.name]} placeholder={f.placeholder} options={options(f)} allowCreate={f.allowCreate} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'checkbox'}
								<Checkbox label={label(f)} description={hintOf(f)} disabled={disabled(f)} bind:checked={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'switch'}
								<Switch label={label(f)} description={hintOf(f)} disabled={disabled(f)} bind:checked={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'date'}
								<DatePicker label={label(f)} error={errors[f.name]} placeholder={f.placeholder} min={f.min} max={f.max} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'datetime'}
								<DateTimePicker label={label(f)} error={errors[f.name]} min={f.min} max={f.max} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'duration'}
								<DurationInput label={label(f)} error={errors[f.name]} placeholder={f.placeholder} min={f.min} max={f.max} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if f.type === 'tags'}
								<TagInput label={label(f)} error={errors[f.name]} placeholder={f.placeholder} allowDuplicates={f.allowDuplicates} disabled={disabled(f)} bind:value={() => values[f.name], (v) => set(f.name, v)} />
							{:else if custom}
								{@const cid = `${uid}-${f.name}`}
								<div class="tr-field">
									<label class="tr-label" for={cid}>{label(f)}</label>
									{@render custom({
										field: f,
										value: values[f.name],
										set: (v) => set(f.name, v),
										error: errors[f.name],
										id: cid,
										all: values,
										disabled: disabled(f),
										attrs: { 'data-testid': testidOf(f), 'aria-invalid': errors[f.name] ? true : undefined, 'aria-required': f.required ? true : undefined, disabled: disabled(f) ? true : undefined }
									})}
								</div>
							{/if}
							{#if hintOf(f) && !['text', 'textarea', 'number', 'checkbox', 'switch'].includes(f.type)}<div class="tr-hint">{hintOf(f)}</div>{/if}
							{#if errors[f.name] && ['checkbox', 'switch', 'custom'].includes(f.type)}<div class="tr-hint" data-error="true">{errors[f.name]}</div>{/if}
						</div>
					{/if}
				{/each}
			</fieldset>
			{#if formError}<p class="fail" role="alert">{formError}</p>{/if}
		</form>
		<div class="sr" role="status" aria-live="polite">{announcement}</div>
	</div>
	{#snippet footer()}
		<Button data-testid={testid ? `${testid}-cancel` : undefined} {...cancelAttrs} variant="minimal" intent="neutral" disabled={busy} onclick={() => (open = false)}>{cancelLabel}</Button>
		<Button data-testid={testid ? `${testid}-submit` : undefined} {...submitAttrs} type="submit" form={formId} loading={busy} disabled={loading} {intent} data-submit>{submitLabel}</Button>
	{/snippet}
</Dialog>

<style>
	.body { display: flex; flex-direction: column; gap: 12px; }
	.desc { margin: 0; line-height: 1.45; overflow-wrap: anywhere; }
	form { min-width: 0; }
	fieldset { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; border: 0; min-width: 0; }
	.fail { margin: 12px 0 0; color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
