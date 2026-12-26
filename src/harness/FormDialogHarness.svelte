<script lang="ts">
	import { onMount } from 'svelte';
	import { Button, DialogHost, FormDialog, dialogs, type FormCustomContext, type FormDialogLabels, type FormField, type FormItem } from '#lib';
	import { fn } from './kit';

	let {
		mode = 'declarative',
		theme = 'light',
		density = 'default',
		description = false,
		required = false,
		hint = false,
		withCustom = true,
		layout = false,
		size = 'md',
		submitAttrs = undefined,
		cancelAttrs = undefined,
		testid = undefined,
		load = undefined,
		fields,
		steps = undefined,
		nextLabel = undefined,
		backLabel = undefined,
		submitLabel = undefined,
		cancelLabel = undefined,
		labels = undefined,
		onsubmit
	}: {
		mode?: 'declarative' | 'imperative';
		theme?: 'light' | 'dark';
		density?: 'compact' | 'default' | 'comfortable';
		description?: boolean;
		required?: boolean;
		hint?: boolean;
		withCustom?: boolean;
		/** #419: a sentence between the fields, and the two dates side by side in a labelled `columns` group. */
		layout?: boolean;
		size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
		submitAttrs?: Record<string, string>;
		cancelAttrs?: Record<string, string>;
		testid?: string;
		load?: () => Promise<any>;
		/** Replaces the built-in field list (tests pass their own, with callbacks, through the `fns` mount option). */
		fields?: FormField[];
		nextLabel?: string;
		backLabel?: string;
		submitLabel?: string;
		cancelLabel?: string;
		labels?: FormDialogLabels;
		steps?: { title: string; description?: string; fields: string[] }[];
		onsubmit?: (values: any) => unknown;
	} = $props();

	const result = fn('result');
	const closed = fn('close');
	let open = $state(true);
	let dead = false;

	const opts = [{ value: 'viewer', label: 'Viewer' }, { value: 'editor', label: 'Editor', description: 'Can change things' }, { value: 'admin', label: 'Admin' }];
	const h = (s: string) => (hint ? s : undefined);
	const flat: FormField[] = $derived([
		{ name: 'name', type: 'text', label: 'Name', placeholder: 'My project', hint: h('Shown in lists'), required },
		{ name: 'notes', type: 'textarea', label: 'Notes', hint: h('Markdown is fine'), required },
		{ name: 'count', type: 'number', label: 'Count', hint: h('How many'), min: 0, max: 10, default: 1, required },
		{ name: 'role', type: 'select', label: 'Role', options: opts, hint: h('Pick one'), required },
		{ name: 'branch', type: 'combobox', label: 'Branch', options: [{ value: 'main', label: 'main' }, { value: 'dev', label: 'dev' }], hint: h('Base branch'), required },
		{ name: 'scopes', type: 'multiselect', label: 'Scopes', options: [{ value: 'read', label: 'read' }, { value: 'write', label: 'write' }], hint: h('Pick any'), required },
		{ name: 'agree', type: 'checkbox', label: 'I agree', hint: h('Terms apply'), required },
		{ name: 'notify', type: 'switch', label: 'Notify me', hint: h('Email only'), required },
		{ name: 'due', type: 'date', label: 'Due date', hint: h('Local time'), required },
		{ name: 'starts', type: 'datetime', label: 'Starts', hint: h('Local time'), required },
		{ name: 'ttl', type: 'duration', label: 'Expires after', hint: h('Token lifetime'), required },
		{ name: 'labels', type: 'tags', label: 'Labels', hint: h('Free text'), required },
		{ name: 'extra', type: 'custom', label: 'Extra', hint: h('Custom control'), required }
	]);
	const all: FormItem[] = $derived(layout ? [
		...flat.slice(0, 2),
		{ name: 'intro', type: 'content', text: 'The fields below set up the token.' },
		...flat.filter((f) => !['name', 'notes', 'due', 'starts'].includes(f.name)),
		{ name: 'when', type: 'columns', label: 'Schedule', fields: flat.filter((f) => f.name === 'due' || f.name === 'starts') as Exclude<FormField, { type: 'rows' }>[] }
	] : flat);
	const list = $derived(fields ?? all);

	onMount(() => {
		const root = document.documentElement;
		const prevTheme = root.dataset.theme;
		const prevDensity = root.dataset.density;
		root.dataset.theme = theme;
		root.dataset.density = density;
		if (mode === 'imperative') {
			dialogs
				.form({ title: 'Create token', description: description ? 'Tokens can be revoked at any time.' : undefined, fields: list, steps, nextLabel, backLabel, size, submitAttrs, cancelAttrs, testid, load, onsubmit, custom: withCustom ? customBody : undefined })
				.then((v) => { if (!dead) result(v); });
		}
		return () => {
			dead = true;
			dialogs.clear();
			if (prevTheme === undefined) delete root.dataset.theme; else root.dataset.theme = prevTheme;
			if (prevDensity === undefined) delete root.dataset.density; else root.dataset.density = prevDensity;
		};
	});
</script>

{#snippet customBody(ctx: FormCustomContext)}
	<input id={ctx.id} value={(ctx.value as string) ?? ''} oninput={(e) => ctx.set(e.currentTarget.value)} {...ctx.attrs} data-testid="custom-input" data-field-testid={ctx.attrs['data-testid']} />
	<code data-testid="custom-all">{JSON.stringify(ctx.all, (_, v) => (v === null ? "" : v))}</code>
{/snippet}

{#if mode === 'declarative'}
	<FormDialog
		bind:open
		title="Create token"
		description={description ? 'Tokens can be revoked at any time.' : undefined}
		fields={list}
		{steps}
		{nextLabel}
		{backLabel}
		{submitLabel}
		{cancelLabel}
		{labels}
		{size}
		{submitAttrs}
		{cancelAttrs}
		{testid}
		{load}
		{onsubmit}
		custom={withCustom ? customBody : undefined}
		onclose={(v) => closed(v)}
	/>
	<Button onclick={() => (open = true)}>Reopen</Button>
{:else}
	<DialogHost />
{/if}
