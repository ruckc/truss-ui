<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '../Button.svelte';
	import Checkbox from '../Checkbox.svelte';
	import Combobox from '../Combobox.svelte';
	import DatePicker from '../DatePicker.svelte';
	import DateTimePicker from '../DateTimePicker.svelte';
	import DurationInput from '../DurationInput.svelte';
	import FileUpload from '../FileUpload.svelte';
	import Input from '../Input.svelte';
	import JsonControl from '../JsonControl.svelte';
	import MultiSelect from '../MultiSelect.svelte';
	import NumberInput from '../NumberInput.svelte';
	import Select from '../Select.svelte';
	import Switch from '../Switch.svelte';
	import TagInput from '../TagInput.svelte';
	import Textarea from '../Textarea.svelte';
	import type { FormFieldsLabels } from '../form-labels.js';
	import type { FormState } from '../../form-state.svelte.js';
	import type { OptionGroup } from '../../types.js';
	import type { FormCustomContext, FormField, FormFieldPatch, FormOption, JsonEditorContext, RowField, RowsField } from '../../form.js';

	/**
	 * Internal: the controls of a `FormState`, with their labels, hints, errors, section headings and rows. `FormDialog` and `SchemaFieldset` render their
	 * fields with it. It has no element of its own: the parent lays the fields out and binds `form.root` to the element that holds them.
	 */
	let { form, labels: L, uid, errorOf, disabled = false, headingLevel = 3, onsubmit, custom, jsonEditor }: {
		form: FormState;
		labels: FormFieldsLabels;
		/** Prefix of the generated ids. */
		uid: string;
		/** The error to show on a field, by key. */
		errorOf: (key: string) => string | undefined;
		/** Disables every field. */
		disabled?: boolean;
		headingLevel?: 2 | 3 | 4 | 5 | 6;
		/** Ctrl/Cmd+Enter in a textarea. */
		onsubmit?: (e: KeyboardEvent) => void;
		custom?: Snippet<[FormCustomContext]>;
		jsonEditor?: Snippet<[JsonEditorContext]>;
	} = $props();

	type Cell = { key: string; tid: string; scope: Record<string, any>; patch: FormFieldPatch | undefined; off: boolean; put: (v: any) => void; reset: () => void };
	let seq = 0;

	const off = (f: FormField) => disabled || form.disabled(f);
	const label = (f: FormField | RowField) => (f.required ? `${f.label} *` : f.label);
	const options = (f: { options: readonly (FormOption | OptionGroup)[] }, patch?: FormFieldPatch) => [...(patch?.options ?? f.options)];
	/** The text of a select with nothing selected: a value that is not one of the options is shown as it is. */
	const unlisted = (v: unknown, f: { options: readonly (FormOption | OptionGroup)[] }, patch?: FormFieldPatch) =>
		v === undefined || v === null || v === '' || options(f, patch).some((o) => ('options' in o ? o.options.some((x) => x.value === v) : o.value === v)) ? undefined : String(v);
	/** An optional select that holds a value gets a first choice that empties it (`null` here, `undefined` in the form): without it, one could only be replaced. */
	const clearable = (f: { required?: boolean; options: readonly (FormOption | OptionGroup)[] }, v: unknown, patch?: FormFieldPatch) =>
		!f.required && v !== undefined && v !== null ? [{ value: null, label: L.none }, ...options(f, patch)] : options(f, patch);
	const hintOf = (f: FormField | RowField, patch?: FormFieldPatch) => patch?.description ?? f.hint;
	/** A field's element id: a key can hold spaces (a JSON Schema property), an id in an `aria-*` id list cannot. */
	const idOf = (key: string) => `${uid}-${key.replace(/\s+/g, '_')}`;
	const rowName = (f: RowsField) => f.rowLabel ?? L.rowName;

	// the fields that open a new `section` (a heading is shown above them)
	const headings = $derived.by(() => {
		const out = new Set<string>();
		let prev: string | undefined;
		for (const f of form.fields) {
			if (!form.shown(f)) continue;
			if (f.section && f.section !== prev) out.add(f.name);
			prev = f.section;
		}
		return out;
	});

	// Not every input forwards ARIA attributes, so state, requiredness and hints are applied to the control here.
	$effect(() => {
		void form.painted;
		for (const { key, f, tid, rows } of form.entries()) {
			if (rows) continue;
			const msg = errorOf(key);
			const c = form.controlOf(key);
			if (!c) continue;
			if (f.type !== 'custom') c.setAttribute('data-testid', tid);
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
</script>

{#snippet field(f: Exclude<FormField, RowsField> | RowField, c: Cell)}
	{const dis = $derived(c.off)}
	{const value = $derived(c.scope[f.name])}
	{const hint = $derived(hintOf(f, c.patch))}
	{const err = $derived(errorOf(c.key))}
	<div class="ff" data-field={c.key} data-type={f.type}>
		{#if f.type === 'text'}
			<Input type={f.inputType ?? 'text'} label={label(f)} {hint} error={err} placeholder={f.placeholder} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'textarea'}
			<Textarea
				label={label(f)} {hint} error={err} placeholder={f.placeholder} disabled={dis}
				bind:value={() => value, c.put}
				onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onsubmit?.(e); }}
			/>
		{:else if f.type === 'number'}
			<NumberInput label={label(f)} {hint} error={err} placeholder={f.placeholder} min={f.min} max={f.max} step={f.step} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'select'}
			<Select label={label(f)} error={err} placeholder={unlisted(value, f, c.patch) ?? f.placeholder} options={clearable(f, value, c.patch)} disabled={dis} bind:value={() => value, (v) => c.put(v ?? undefined)} />
		{:else if f.type === 'combobox'}
			<!-- a change of a field it depends on starts it over, so options loaded for the old values are gone (#411) -->
			{#key form.gens[c.key]}
				<Combobox
					label={label(f)} error={err} placeholder={f.placeholder} options={options(f, c.patch)} allowCustom={f.allowCustom} disabled={dis} bind:value={() => value, c.put}
					loadOptions={f.loadOptions && ((q, signal, page) => f.loadOptions!(q, signal, page, $state.snapshot(c.scope)))}
				/>
			{/key}
		{:else if f.type === 'multiselect'}
			<MultiSelect label={label(f)} error={err} placeholder={f.placeholder} options={options(f, c.patch)} allowCreate={f.allowCreate} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'checkbox'}
			<Checkbox label={label(f)} description={hint} disabled={dis} bind:checked={() => value ?? false, c.put} />
		{:else if f.type === 'switch'}
			<Switch label={label(f)} description={hint} disabled={dis} bind:checked={() => value ?? false, c.put} />
		{:else if f.type === 'date'}
			<DatePicker label={label(f)} error={err} placeholder={f.placeholder} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'datetime'}
			<DateTimePicker label={label(f)} error={err} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'duration'}
			<DurationInput label={label(f)} error={err} placeholder={f.placeholder} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'tags'}
			<TagInput label={label(f)} error={err} placeholder={f.placeholder} allowDuplicates={f.allowDuplicates} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'file'}
			<div class="tr-field">
				<div class="tr-label">{label(f)}</div>
				<FileUpload
					label={label(f)} {hint} accept={f.accept} multiple={f.multiple === true} maxSize={f.maxSize} maxFiles={f.maxFiles} prompt={f.prompt} disabled={dis}
					bind:files={() => form.uploads[c.key] ?? [], (items) => {
						form.uploads[c.key] = items;
						const ok = items.filter((x) => x.status !== 'error').map((x) => x.file);
						c.put(f.multiple ? ok : (ok[0] ?? null));
					}}
				/>
			</div>
		{:else if f.type === 'json'}
			{#key form.epoch}<JsonControl
				field={f} label={label(f)} {hint} error={err} placeholder={f.placeholder} required={f.required} disabled={dis} id={idOf(c.key)} testid={c.tid}
				bind:value={() => value, c.put} onparseerror={(m) => form.json(c.key, m)} editor={jsonEditor} labels={L.json}
			/>{/key}
		{:else if custom}
			{const cid = $derived(idOf(f.name))}
			<div class="tr-field">
				<label class="tr-label" for={cid}>{label(f)}</label>
				{@render custom({
					field: f,
					value,
					set: c.put,
					error: err,
					id: cid,
					all: form.values,
					disabled: dis,
					attrs: { 'data-testid': c.tid, 'aria-invalid': err ? true : undefined, 'aria-required': f.required ? true : undefined, disabled: dis ? true : undefined }
				})}
			</div>
		{/if}
		{#if hint && !['text', 'textarea', 'number', 'checkbox', 'switch', 'file', 'json'].includes(f.type)}<div class="tr-hint">{hint}</div>{/if}
		{#if err && ['checkbox', 'switch', 'file', 'custom'].includes(f.type)}<div class="tr-hint" data-error="true">{err}</div>{/if}
		{#if f.derive && form.touched[c.key]}
			<button type="button" class="reset" aria-label={L.resetField(f.label)} data-testid="{c.tid}-reset" disabled={dis} onclick={c.reset}>{L.resetToDerived}</button>
		{/if}
	</div>
{/snippet}

{#each form.fields as f (f.name)}
	{#if form.shown(f)}
		{#if headings.has(f.name)}<svelte:element this={`h${headingLevel}`} class="sec" data-section={f.section}>{f.section}</svelte:element>{/if}
		{#if f.type === 'rows'}
			{const rl = $derived(rowName(f))}
			{const tid = $derived(form.testidOf(f))}
			<div class="ff rows" data-field={f.name} data-type="rows" role="group" aria-labelledby="{idOf(f.name)}-lbl">
				<div class="tr-label" id="{idOf(f.name)}-lbl">{label(f)}</div>
				{#each form.rids[f.name] as rk, i (rk)}
					{const row = $derived(form.values[f.name][i])}
					<div class="row" role="group" aria-label={L.row(rl, i + 1)} data-row={i}>
						<div class="cells">
							{#each f.fields as sub (sub.name)}
								{#if form.rowVisible(sub, row)}
									{@render field(sub, {
										key: form.rowKey(f, i, sub), tid: form.rowTestid(f, i, sub), scope: row, patch: form.patches[f.name]?.fields?.[sub.name],
										off: off(f) || form.rowDisabled(sub, row),
										put: (v) => form.edit(row, sub.name, form.rowKey(f, i, sub), v),
										reset: () => form.restore(form.rowKey(f, i, sub))
									})}
								{/if}
							{/each}
						</div>
						<Button
							variant="minimal" intent="neutral" icon="cross" aria-label={L.removeRow(rl, i + 1)} data-testid="{tid}-remove-{i}" data-rows-remove
							disabled={off(f) || !form.canRemove(f)} onclick={() => form.removeRow(f, i)}
						>{L.remove}</Button>
					</div>
				{/each}
				<div>
					<Button
						variant="outlined" intent="neutral" icon="plus" aria-label={f.addLabel ?? L.add(rl)} data-testid="{tid}-add" data-rows-add
						disabled={off(f) || !form.canAdd(f)} onclick={() => form.addRow(f)}
					>{f.addLabel ?? L.add(rl)}</Button>
				</div>
				{#if hintOf(f, form.patches[f.name])}<div class="tr-hint">{hintOf(f, form.patches[f.name])}</div>{/if}
				{#if errorOf(f.name)}<div class="tr-hint" data-error="true">{errorOf(f.name)}</div>{/if}
			</div>
		{:else}
			{@render field(f, { key: f.name, tid: form.testidOf(f), scope: form.values, patch: form.patches[f.name], off: off(f), put: (v) => form.edit(form.values, f.name, f.name, v), reset: () => form.restore(f.name) })}
		{/if}
	{/if}
{/each}

<style>
	.sec { margin: 6px 0 -4px; font-size: 0.9375rem; font-weight: 600; }
	.rows { display: flex; flex-direction: column; gap: 8px; }
	.row { display: flex; gap: 8px; align-items: flex-end; padding: 8px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.cells { display: flex; flex: 1; flex-wrap: wrap; gap: 10px; min-width: 0; }
	.cells > :global(.ff) { flex: 1 1 10rem; min-width: 0; }
	.reset { align-self: flex-start; margin-top: 2px; padding: 0; border: 0; background: none; color: var(--tr-primary, inherit); font: inherit; font-size: 0.8125rem; text-decoration: underline; cursor: pointer; }
</style>
