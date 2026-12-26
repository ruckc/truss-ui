<script module lang="ts">
	import { defaultRequiredText } from '../wizard.js';
	export type WizardLabels = {
		/** The Next button (when no `nextLabel` is given). */
		next: string;
		/** The Back button (when no `backLabel` is given). */
		back: string;
		/** The Submit button on the last step (when no `submitLabel` is given). */
		submit: string;
		/** The Cancel button (when no `cancelLabel` is given). */
		cancel: string;
		/** The error of an empty required field, from its label. */
		required: (label: string) => string;
		/** The polite summary of the errors, from their number and messages. */
		errors: (count: number, messages: string[]) => string;
		/** The choice of an optional select that empties it, offered while it holds a value. */
		none: string;
	};
	const DEFAULTS: WizardLabels = {
		next: 'Next', back: 'Back', submit: 'Submit', cancel: 'Cancel', required: defaultRequiredText,
		errors: (n, list) => `${n === 1 ? '1 error' : `${n} errors`}: ${list.join('. ')}`,
		none: 'None'
	};
</script>

<script lang="ts" generics="const F extends readonly WizardField[]">
	import { tick, untrack, type Snippet } from 'svelte';
	import { useLabels } from '../labels.js';
	import Button from './Button.svelte';
	import Checkbox from './Checkbox.svelte';
	import Combobox from './Combobox.svelte';
	import DatePicker from './DatePicker.svelte';
	import DateTimePicker from './DateTimePicker.svelte';
	import DurationInput from './DurationInput.svelte';
	import Input from './Input.svelte';
	import MultiSelect from './MultiSelect.svelte';
	import NumberInput from './NumberInput.svelte';
	import Select from './Select.svelte';
	import Stepper from './Stepper.svelte';
	import Switch from './Switch.svelte';
	import TagInput from './TagInput.svelte';
	import Textarea from './Textarea.svelte';
	import { formText, type FormCustomContext, type FormStep, type FormSubmitResult, type FormValues } from '../form.js';
	import { firstErrorStep, initialValues, stepOf, validateFields, type WizardField } from '../wizard.js';

	/**
	 * A multi-step form on the page (not a dialog): the same field model as `FormDialog` (`fields` with `required`, `validate`, `visible`,
	 * `disabled`, `default`; the kinds `text`, `textarea`, `number`, `select`, `combobox`, `multiselect`, `checkbox`, `switch`, `date`,
	 * `datetime`, `duration`, `tags` and `custom`), split over `steps` (each lists the field names it holds; a field in no step is on the last).
	 * A `Stepper` shows the progress and lets you jump back to a finished step. Next validates only the current step's visible, enabled
	 * fields and stays put, focusing the first invalid one, until they pass; Back never validates. The last step's button submits: it
	 * validates every step (returning to the first one with an error) and then calls `onsubmit(values)`, which may be async (the form stays
	 * busy) and may return `{ fieldErrors, error }` or throw to show errors inline. Enter in a single-line field is Next; Ctrl/Cmd+Enter
	 * does it in a textarea. Steps with an error are marked in the Stepper, and a polite live region summarizes the errors.
	 * The first step renders on the server, each field wrapped in `data-field="<name>"`; once mounted, its control also gets `data-testid="<testid>-field-<name>"`.
	 */
	let {
		fields,
		steps,
		initial,
		current = $bindable(0),
		onsubmit,
		oncancel,
		nextLabel,
		backLabel,
		submitLabel,
		cancelLabel,
		labels,
		orientation = 'horizontal',
		intent = 'primary',
		testid = 'wizard',
		custom,
		class: klass = ''
	}: {
		/** The fields, declared in place (or `as const`) so the value type is inferred. */
		fields: F;
		/** The pages: a title, an optional description (shown in the Stepper) and the field `name`s on it. */
		steps: readonly FormStep[];
		/** Starting values by field name, taking the place of a field's `default`. */
		initial?: Partial<FormValues<F>>;
		/** Zero-based shown step. Bindable. */
		current?: number;
		/** Called with the validated values from the last step. May be async; return `{ fieldErrors, error }` (or throw) to show errors and stay. */
		onsubmit?: (values: FormValues<F>) => unknown;
		/** Adds a Cancel button that calls this. */
		oncancel?: () => void;
		nextLabel?: string;
		backLabel?: string;
		submitLabel?: string;
		cancelLabel?: string;
		/** Replaces the built-in texts (translation). Missing keys keep the defaults. */
		labels?: Partial<WizardLabels>;
		/** Direction of the step indicator. */
		orientation?: 'horizontal' | 'vertical';
		intent?: 'primary' | 'success' | 'danger' | 'neutral';
		/** Prefix of the test ids: `<testid>-field-<name>`, `-next`, `-back`, `-submit`, `-cancel`. */
		testid?: string;
		/** Renders the control of every `type: 'custom'` field: put `id` on the control and spread `attrs` onto it. */
		custom?: Snippet<[FormCustomContext]>;
		class?: string;
	} = $props();

	const L = useLabels('Wizard', DEFAULTS, () => labels);
	const uid = $props.id();
	let values = $state<Record<string, any>>(untrack(() => initialValues(fields, initial as Record<string, unknown> | undefined)));
	let errors = $state<Record<string, string>>({});
	let formError = $state<string>();
	let busy = $state(false);
	let seq = 0;
	let root = $state<HTMLElement>();

	const last = $derived(steps.length - 1);
	const at = $derived(Math.min(Math.max(0, current), last));
	const onStep = (f: WizardField) => stepOf(steps, f.name) === at;
	const visible = (f: WizardField) => f.visible?.(values) !== false;
	const disabled = (f: WizardField) => f.disabled?.(values) === true;
	const label = (f: WizardField) => (f.required ? `${formText(f.label, values)} *` : formText(f.label, values));
	const tidOf = (f: WizardField) => f.testid ?? `${testid}-field-${f.name}`;
	/** Ids of a custom field's control, hint and error (built here: interpolated in markup they would add unreachable `?? ''` branches). */
	const ids = (f: WizardField) => ({ control: `${uid}-${f.name}`, hint: `${uid}-${f.name}-hint`, error: `${uid}-${f.name}-err` });
	/** A custom field's `aria-describedby` for its `attrs`: its hint and its error, the ones shown. */
	const describedBy = (f: WizardField, err: string | undefined) => [f.hint && ids(f).hint, err && ids(f).error].filter(Boolean).join(' ') || undefined;
	const shown = $derived(fields.filter((f) => onStep(f) && visible(f)));
	const bad = (i: number) => Object.keys(errors).some((k) => stepOf(steps, k) === i);
	const announcement = $derived.by(() => {
		const list = Object.values(errors);
		return list.length ? L.errors(list.length, list) : '';
	});

	function set(name: string, v: unknown) {
		if (Object.is(values[name], v)) return;
		values[name] = v;
		delete errors[name];
	}

	function controlOf(name: string): HTMLElement | undefined {
		const w = root?.querySelector<HTMLElement>(`[data-field="${CSS.escape(name)}"]`);
		return (w?.querySelector<HTMLElement>('input:not([type=hidden]), textarea') ?? w?.querySelector<HTMLElement>('button')) ?? undefined;
	}
	// Not every input forwards ARIA attributes, so state, requiredness and hints are applied to the control here.
	$effect(() => {
		for (const f of shown) {
			const c = controlOf(f.name);
			if (!c) continue;
			if (f.type !== 'custom') c.setAttribute('data-testid', tidOf(f));
			if (errors[f.name]) c.setAttribute('aria-invalid', 'true');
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

	function focusFirst(invalid: boolean) {
		const f = shown.find((x) => (invalid ? errors[x.name] : !disabled(x)));
		(f ? controlOf(f.name) : root?.querySelector<HTMLElement>('[data-submit]'))?.focus();
	}
	async function go(i: number) {
		current = i;
		await tick();
		focusFirst(false);
	}

	async function submit(e?: Event) {
		e?.preventDefault();
		if (busy) return;
		busy = true;
		formError = undefined;
		let found: Record<string, string> = {};
		const paging = at < last;
		try {
			// Next checks this step only; the submit checks every step
			found = await validateFields(fields, values, paging ? onStep : () => true, L.required);
			if (!paging && !Object.keys(found).length) {
				const r = (await onsubmit?.($state.snapshot(values) as FormValues<F>)) as FormSubmitResult;
				Object.assign(found, r?.fieldErrors);
				formError = r?.error;
			}
		} catch (err) {
			formError = err instanceof Error ? err.message : String(err);
		}
		errors = found;
		busy = false;
		if (Object.keys(found).length || formError) {
			const first = firstErrorStep(steps, found);
			if (first >= 0) current = first;
			await tick();
			focusFirst(true);
			return;
		}
		if (paging) await go(at + 1);
	}
</script>

{#snippet field(f: WizardField)}
	{const dis = $derived(disabled(f))}
	{const value = $derived(values[f.name] as any)}
	{const err = $derived(errors[f.name])}
	{const put = $derived((v: any) => set(f.name, v))}
	<div class="ff" data-field={f.name} data-type={f.type}>
		{#if f.type === 'text'}
			<Input type={f.inputType ?? 'text'} label={label(f)} hint={f.hint} error={err} placeholder={formText(f.placeholder, values)} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'textarea'}
			<Textarea
				label={label(f)} hint={f.hint} error={err} placeholder={formText(f.placeholder, values)} disabled={dis} rows={f.rows}
				bind:value={() => value, put}
				onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(e); }}
			/>
		{:else if f.type === 'number'}
			<NumberInput label={label(f)} hint={f.hint} error={err} placeholder={formText(f.placeholder, values)} min={f.min} max={f.max} step={f.step} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'select'}
			<Select label={label(f)} error={err} placeholder={formText(f.placeholder, values)} options={!f.required && value !== undefined && value !== null ? [{ value: null, label: L.none }, ...f.options] : [...f.options]} searchable={f.searchable} disabled={dis} bind:value={() => value, (v) => put(v ?? undefined)} />
		{:else if f.type === 'combobox'}
			<Combobox label={label(f)} error={err} placeholder={formText(f.placeholder, values)} options={[...f.options]} loadOptions={f.loadOptions && ((q, signal, page) => f.loadOptions!(q, signal, page, $state.snapshot(values)))} allowCustom={f.allowCustom} resolveLabels={f.resolveLabels && ((vals) => f.resolveLabels!(vals, $state.snapshot(values)))} showDetail={f.showDetail} unknownText={f.unknownText} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'multiselect'}
			<MultiSelect label={label(f)} error={err} placeholder={formText(f.placeholder, values)} options={[...f.options]} allowCreate={f.allowCreate} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'checkbox'}
			<Checkbox label={label(f)} description={f.hint} disabled={dis} bind:checked={() => value, put} />
		{:else if f.type === 'switch'}
			<Switch label={label(f)} description={f.hint} disabled={dis} bind:checked={() => value, put} />
		{:else if f.type === 'date'}
			<DatePicker label={label(f)} error={err} placeholder={formText(f.placeholder, values)} min={f.min} max={f.max} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'datetime'}
			<DateTimePicker label={label(f)} error={err} min={f.min} max={f.max} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'duration'}
			<DurationInput label={label(f)} error={err} placeholder={formText(f.placeholder, values)} min={f.min} max={f.max} disabled={dis} bind:value={() => value, put} />
		{:else if f.type === 'tags'}
			<TagInput label={label(f)} error={err} placeholder={formText(f.placeholder, values)} allowDuplicates={f.allowDuplicates} separators={f.separators} disabled={dis} bind:value={() => value, put} />
		{:else if custom}
			{const cid = $derived(ids(f).control)}
			<div class="tr-field">
				{#if !f.hideLabel}<label class="tr-label" for={cid}>{label(f)}</label>{/if}
				{@render custom({
					field: f, label: label(f), value, set: put, error: err, id: cid, all: values, disabled: dis,
					attrs: { 'data-testid': tidOf(f), 'aria-invalid': err ? true : undefined, 'aria-describedby': describedBy(f, err), 'aria-required': f.required ? true : undefined, disabled: dis ? true : undefined }
				})}
			</div>
		{/if}
		{#if f.hint && !['text', 'textarea', 'number', 'checkbox', 'switch'].includes(f.type)}<div class="tr-hint" id={f.type === 'custom' ? ids(f).hint : undefined}>{f.hint}</div>{/if}
		{#if err && ['checkbox', 'switch', 'custom'].includes(f.type)}<div class="tr-hint" data-error="true" id={f.type === 'custom' ? ids(f).error : undefined}>{err}</div>{/if}
	</div>
{/snippet}

<div bind:this={root} class={['wz', klass]}>
	<Stepper
		{orientation}
		steps={steps.map((s, i) => ({ id: String(i), label: s.title, description: s.description, error: bad(i) }))}
		bind:current={() => at, (i) => void go(i)}
		clickable={!busy}
	/>
	<form novalidate aria-busy={busy || undefined} onsubmit={submit}>
		<fieldset class="step" disabled={busy} data-step={at}>
			<legend>{steps[at].title}</legend>
			{#each shown as f (f.name)}
				{@render field(f)}
			{/each}
		</fieldset>
		{#if formError}<p class="fail" role="alert">{formError}</p>{/if}
		<div class="actions">
			{#if oncancel}<Button variant="minimal" intent="neutral" disabled={busy} data-testid="{testid}-cancel" onclick={oncancel}>{cancelLabel ?? L.cancel}</Button>{/if}
			<span class="sp"></span>
			{#if at > 0}<Button variant="outlined" intent="neutral" disabled={busy} data-testid="{testid}-back" onclick={() => go(at - 1)}>{backLabel ?? L.back}</Button>{/if}
			{#if at < last}
				<Button type="submit" {intent} loading={busy} data-testid="{testid}-next" data-submit>{nextLabel ?? L.next}</Button>
			{:else}
				<Button type="submit" {intent} loading={busy} data-testid="{testid}-submit" data-submit>{submitLabel ?? L.submit}</Button>
			{/if}
		</div>
	</form>
	<div class="sr" role="status" aria-live="polite">{announcement}</div>
</div>

<style>
	.wz { position: relative; display: flex; flex-direction: column; gap: 16px; }
	form { min-width: 0; }
	fieldset { display: flex; flex-direction: column; gap: 14px; margin: 0; padding: 0; border: 0; min-width: 0; }
	legend { margin: 0 0 10px; padding: 0; font-size: var(--tr-text-lg); font-weight: 600; }
	.actions { display: flex; align-items: center; gap: 8px; margin-top: 16px; }
	.sp { flex: 1; }
	.fail { margin: 12px 0 0; color: var(--tr-danger); font-size: 0.875rem; overflow-wrap: anywhere; }
	.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
