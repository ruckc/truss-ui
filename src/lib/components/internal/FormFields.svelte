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
	import { formText, type ContentField, type FormCustomContext, type FormField, type FormFieldPatch, type FormOption, type FormText, type JsonEditorContext, type RowField, type RowsField } from '../../form.js';

	/**
	 * Internal: the controls of a `FormState`, with their labels, hints, errors, section headings, rows, free content and `columns` groups. `FormDialog` and `SchemaFieldset` render their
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
	/** The label as shown, read with the values the field lives in (a function label, #419), and `*` when required. */
	const label = (f: FormField | RowField, scope: Record<string, any> = form.values) => {
		const text = form.labelOf(f, scope);
		return f.required ? `${text} *` : text;
	};
	const ph = (f: { placeholder?: FormText }, scope: Record<string, any>) => formText(f.placeholder, scope);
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
	// ids derived from a key, built here: interpolated in markup ("{idOf(k)}-hint") they would add unreachable `?? ''` branches
	const hintId = (key: string) => `${idOf(key)}-hint`;
	const errId = (key: string) => `${idOf(key)}-err`;
	const lblId = (key: string) => `${idOf(key)}-lbl`;

	// the entries that open a new `section` (a heading is shown above them); `content` without one leaves the current section open
	const headings = $derived.by(() => {
		const out = new Set<string>();
		let prev: string | undefined;
		for (const it of form.items) {
			if (!form.itemShown(it) || (it.type === 'content' && !it.section)) continue;
			if (it.section && it.section !== prev) out.add(it.name);
			prev = it.section;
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
			<Input type={f.inputType ?? 'text'} label={label(f, c.scope)} {hint} error={err} placeholder={ph(f, c.scope)} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'textarea'}
			<Textarea
				label={label(f, c.scope)} {hint} error={err} placeholder={ph(f, c.scope)} disabled={dis} rows={f.rows}
				bind:value={() => value, c.put}
				onkeydown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onsubmit?.(e); }}
			/>
		{:else if f.type === 'number'}
			<NumberInput label={label(f, c.scope)} {hint} error={err} placeholder={ph(f, c.scope)} min={f.min} max={f.max} step={f.step} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'select'}
			<Select label={label(f, c.scope)} error={err} placeholder={unlisted(value, f, c.patch) ?? ph(f, c.scope)} options={clearable(f, value, c.patch)} searchable={f.searchable} disabled={dis} bind:value={() => value, (v) => c.put(v ?? undefined)} />
		{:else if f.type === 'combobox'}
			<!-- a change of a field it depends on starts it over, so options loaded for the old values are gone (#411) -->
			{#key form.gens[c.key]}
				<!-- it links the hint itself, with its own error and detail lines -->
				<Combobox
					label={label(f, c.scope)} error={err} placeholder={ph(f, c.scope)} options={options(f, c.patch)} allowCustom={f.allowCustom} disabled={dis} bind:value={() => value, c.put}
					loadOptions={f.loadOptions && ((q, signal, page) => f.loadOptions!(q, signal, page, $state.snapshot(c.scope)))}
					resolveLabels={f.resolveLabels && ((vals) => f.resolveLabels!(vals, $state.snapshot(c.scope)))}
					showDetail={f.showDetail} unknownText={f.unknownText}
					aria-describedby={hint ? hintId(c.key) : undefined}
				/>
			{/key}
		{:else if f.type === 'multiselect'}
			<MultiSelect label={label(f, c.scope)} error={err} placeholder={ph(f, c.scope)} options={options(f, c.patch)} allowCreate={f.allowCreate} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'checkbox'}
			<Checkbox label={label(f, c.scope)} description={hint} disabled={dis} bind:checked={() => value ?? false, c.put} />
		{:else if f.type === 'switch'}
			<Switch label={label(f, c.scope)} description={hint} disabled={dis} bind:checked={() => value ?? false, c.put} />
		{:else if f.type === 'date'}
			<DatePicker label={label(f, c.scope)} error={err} placeholder={ph(f, c.scope)} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'datetime'}
			<DateTimePicker label={label(f, c.scope)} error={err} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'duration'}
			<DurationInput label={label(f, c.scope)} error={err} placeholder={ph(f, c.scope)} min={f.min} max={f.max} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'tags'}
			<TagInput label={label(f, c.scope)} error={err} placeholder={ph(f, c.scope)} allowDuplicates={f.allowDuplicates} separators={f.separators} disabled={dis} bind:value={() => value, c.put} />
		{:else if f.type === 'file'}
			<div class="tr-field">
				<div class="tr-label">{label(f, c.scope)}</div>
				<FileUpload
					label={label(f, c.scope)} {hint} accept={f.accept} multiple={f.multiple === true} maxSize={f.maxSize} maxFiles={f.maxFiles} prompt={f.prompt} disabled={dis}
					bind:files={() => form.uploads[c.key] ?? [], (items) => {
						form.uploads[c.key] = items;
						const ok = items.filter((x) => x.status !== 'error').map((x) => x.file);
						c.put(f.multiple ? ok : (ok[0] ?? null));
					}}
				/>
			</div>
		{:else if f.type === 'json'}
			{#key form.epoch}<JsonControl
				field={f} label={label(f, c.scope)} {hint} error={err} placeholder={ph(f, c.scope)} required={f.required} disabled={dis} id={idOf(c.key)} testid={c.tid}
				bind:value={() => value, c.put} onparseerror={(m) => form.json(c.key, m)} editor={jsonEditor} labels={L.json}
			/>{/key}
		{:else if custom}
			{const cid = $derived(idOf(f.name))}
			{const lbl = $derived(label(f, c.scope))}
			<!-- the hint and the error, as the attrs promise (the control is yours, so the ids go to it here rather than by the effect above) -->
			{const described = $derived([hint && hintId(c.key), err && errId(c.key)].filter(Boolean).join(' ') || undefined)}
			<div class="tr-field">
				<!-- hideLabel: the control shows (and is named by) a label of its own, from `label` (#419) -->
				{#if !f.hideLabel}<label class="tr-label" for={cid}>{lbl}</label>{/if}
				{@render custom({
					field: f,
					label: lbl,
					value,
					set: c.put,
					error: err,
					id: cid,
					all: form.values,
					disabled: dis,
					attrs: { 'data-testid': c.tid, 'aria-invalid': err ? true : undefined, 'aria-describedby': described, 'aria-required': f.required ? true : undefined, disabled: dis ? true : undefined }
				})}
			</div>
		{/if}
		{#if hint && !['text', 'textarea', 'number', 'checkbox', 'switch', 'file', 'json'].includes(f.type)}<div class="tr-hint" id={hintId(c.key)}>{hint}</div>{/if}
		{#if err && ['checkbox', 'switch', 'file', 'custom'].includes(f.type)}<div class="tr-hint" data-error="true" id={errId(c.key)}>{err}</div>{/if}
		{#if f.derive && form.touched[c.key]}
			<button type="button" class="reset" aria-label={L.resetField(form.labelOf(f, c.scope))} data-testid={`${c.tid}-reset`} disabled={dis} onclick={c.reset}>{L.resetToDerived}</button>
		{/if}
	</div>
{/snippet}

{#snippet content(it: ContentField)}
	<div class="ff-content" data-content={it.name}>
		{#if it.text !== undefined}<p>{formText(it.text, form.values)}</p>{/if}
		{#if it.snippet}{@render it.snippet(form.values)}{/if}
	</div>
{/snippet}

{#snippet top(f: FormField)}
	{#if f.type === 'rows'}
		{const rl = $derived(rowName(f))}
		{const tid = $derived(form.testidOf(f))}
		<div class="ff rows" data-field={f.name} data-type="rows" role="group" aria-labelledby={lblId(f.name)}>
			<div class="tr-label" id={lblId(f.name)}>{label(f)}</div>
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
{/snippet}

{#each form.items as it (it.name)}
	{#if form.itemShown(it)}
		{#if headings.has(it.name)}<svelte:element this={`h${headingLevel}`} class="sec" data-section={it.section}>{it.section}</svelte:element>{/if}
		{#if it.type === 'columns'}
			<!-- side by side, one column when narrow (#419); a field left out gives its space to the others -->
			{const caption = $derived(formText(it.label, form.values))}
			<div class="ff-cols" data-columns={it.name} role={caption ? 'group' : undefined} aria-labelledby={caption ? lblId(it.name) : undefined}>
				{#if caption}<div class="tr-label" id={lblId(it.name)}>{caption}</div>{/if}
				<div class="cols">
					{#each it.fields as sub (sub.name)}
						{#if form.itemShown(sub)}
							{#if sub.section}
								<!-- a section inside a group heads its own column -->
								<div class="ff-cell">
									<svelte:element this={`h${headingLevel}`} class="sec" data-section={sub.section}>{sub.section}</svelte:element>
									{#if sub.type === 'content'}{@render content(sub)}{:else}{@render top(sub)}{/if}
								</div>
							{:else if sub.type === 'content'}{@render content(sub)}{:else}{@render top(sub)}{/if}
						{/if}
					{/each}
				</div>
			</div>
		{:else if it.type === 'content'}
			{@render content(it)}
		{:else}
			{@render top(it)}
		{/if}
	{/if}
{/each}

<style>
	.sec { margin: 6px 0 -4px; font-size: 0.9375rem; font-weight: 600; }
	.ff-content { min-width: 0; line-height: 1.45; overflow-wrap: anywhere; }
	.ff-content > p { margin: 0; }
	.ff-cols { container-type: inline-size; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
	.ff-cell { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
	.ff-cell > .sec { margin: 0; }
	.cols { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 14px; align-items: start; }
	@container (max-width: 24rem) { .cols { grid-auto-flow: row; } }
	.rows { display: flex; flex-direction: column; gap: 8px; }
	.row { display: flex; gap: 8px; align-items: flex-end; padding: 8px; border: 1px solid var(--tr-outline-variant); border-radius: var(--tr-radius-md); }
	.cells { display: flex; flex: 1; flex-wrap: wrap; gap: 10px; min-width: 0; }
	.cells > :global(.ff) { flex: 1 1 10rem; min-width: 0; }
	.reset { align-self: flex-start; margin-top: 2px; padding: 0; border: 0; background: none; color: var(--tr-primary, inherit); font: inherit; font-size: 0.8125rem; text-decoration: underline; cursor: pointer; }
</style>
