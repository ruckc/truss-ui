<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import { Callout, DialogHost, FormDialog, Input, dialogs, type FormAll, type FormCustomContext, type FormItem, type FormMessage, type FormOption } from '#lib';
	import { fn } from './kit';

	/**
	 * #419: the richer FormDialog fields, on a relationship form like csra's. "Other entity" is a combobox whose saved value is shown through
	 * `resolveLabels` and whose choice shows its description (`showDetail`); the labels and placeholders follow the relationship type; the
	 * direction select is not searchable; a sentence and a Callout sit between the fields; "Since" and "Until" share a line (`columns`); a
	 * custom owner control shows its own label (`hideLabel`); and the attribute fields of the chosen type come and go with `when`.
	 * `mode: 'load'` opens on a saved record, `mode: 'imperative'` asks the same through `dialogs.form()`, `slow` (ms) makes the check of
	 * "Licence" (checked again when the share changes) async and that slow, `size` sizes the dialog.
	 */
	let { mode = 'new', slow = 0, size = 'md' }: { mode?: 'new' | 'load' | 'imperative'; slow?: number; size?: 'sm' | 'md' | 'lg' } = $props();

	const types: FormOption[] = [
		{ value: 'employs', label: 'Employs' },
		{ value: 'owns', label: 'Owns' }
	];
	const entities: FormOption[] = [
		{ value: 'p1', label: 'Ada', description: 'A person' },
		{ value: 'o1', label: 'Acme', description: 'An organisation' },
		{ value: 'a1', label: 'Truck 7', description: 'An asset' }
	];
	const result = fn('result');
	const closed = fn('close');
	const resolved = fn('resolveLabels');
	const checks = fn('validate');
	let open = $state(untrack(() => mode) !== 'imperative');

	const verb = (all: FormAll) => (all.relType === 'owns' ? 'Owned' : all.relType === 'employs' ? 'Employee' : 'Other entity');
	const licence = (v: string): FormMessage | Promise<FormMessage> => {
		const m = v && !/^L-\d+$/.test(v) ? 'Use L-<number>' : undefined;
		if (!slow) return m;
		checks({ v, m });
		return new Promise<FormMessage>((r) => setTimeout(() => r(m), slow));
	};

	const fields = [
		{ name: 'relType', type: 'select', label: 'Relationship type', options: types, required: true },
		{ name: 'direction', type: 'select', label: 'Direction', searchable: false, default: 'out', options: [{ value: 'out', label: 'Outgoing' }, { value: 'in', label: 'Incoming' }] },
		{ name: 'intro', type: 'content', text: (all) => (all.relType ? `This records who ${all.relType === 'owns' ? 'owns what' : 'employs whom'}.` : 'Pick a relationship type first.') },
		{ name: 'tip', type: 'content', snippet: tip, when: (all) => all.relType === 'owns' },
		{
			name: 'other', type: 'combobox', label: verb, placeholder: (all) => (all.relType ? `Search ${all.relType === 'owns' ? 'assets' : 'people'}` : 'Search'),
			hint: 'Type to search', options: [], showDetail: true, dependsOn: ['relType'],
			loadOptions: async (q: string) => entities.filter((e) => e.label.toLowerCase().includes(q.toLowerCase())),
			resolveLabels: async (vals: string[], all: FormAll) => {
				resolved({ vals, relType: all.relType });
				return entities.filter((e) => vals.includes(e.value));
			}
		},
		{
			name: 'period', type: 'columns', label: 'Period', fields: [
				{ name: 'since', type: 'date', label: 'Since' },
				{ name: 'until', type: 'date', label: 'Until' }
			]
		},
		{ name: 'owner', type: 'custom', label: 'Owner', hideLabel: true, hint: 'Who answers for it', required: true },
		// a control the dialog cannot find (no input or button): only `attrs` link its hint and error
		{ name: 'mood', type: 'custom', label: 'Mood', hideLabel: true, hint: 'One word', validate: (v) => (v === 'bad' ? 'Keep it civil' : undefined) },
		// the attribute fields of the chosen type: out of the form (not shown, checked or submitted) for the other type
		{ name: 'role', type: 'text', label: 'Job title', required: true, when: (all) => all.relType === 'employs' },
		{
			name: 'asset', type: 'columns', when: (all) => all.relType === 'owns', fields: [
				{ name: 'share', type: 'number', label: 'Share (%)', required: true, min: 0, max: 100 },
				{ name: 'licence', type: 'text', label: 'Licence', validate: licence, dependsOn: ['share'], dependencyChange: 'revalidate' }
			]
		},
		{
			name: 'attrs', type: 'rows', label: 'Attributes', rowLabel: 'attribute', min: 1, fields: [
				{ name: 'key', type: 'text', label: 'Key' },
				{ name: 'value', type: 'text', label: 'Value', required: true, when: (row) => !!row.key }
			]
		}
	] satisfies FormItem[];

	const load = untrack(() => mode) === 'load' ? async () => ({ relType: 'owns', other: 'a1', owner: 'Grace', share: 50 }) : undefined;

	onMount(() => {
		if (mode === 'imperative') {
			void dialogs.form({ title: 'Relationship', testid: 'rel', size, fields, custom: owner, onsubmit: (v) => result(v) }).then((v) => closed(v));
		}
		return () => dialogs.clear();
	});
</script>

{#snippet tip()}
	<Callout intent="primary" title="Ownership">The share is the owner's part of the asset.</Callout>
{/snippet}

{#snippet owner({ field, label, value, set, attrs }: FormCustomContext)}
	{#if field.name === 'mood'}
		<div role="textbox" tabindex="0" contenteditable="true" aria-label={label} oninput={(e) => set(e.currentTarget.textContent)} {...attrs}>{(value as string) ?? ''}</div>
	{:else}
		<!-- a control with a label of its own: the dialog leaves its label out, and shows the hint and the error under it -->
		<Input {label} value={(value as string) ?? ''} oninput={(e) => set(e.currentTarget.value)} {...attrs} />
	{/if}
{/snippet}

<button type="button" data-testid="reopen" onclick={() => (open = true)}>Open</button>
{#if mode === 'imperative'}
	<DialogHost />
{:else}
	<FormDialog bind:open title="Relationship" testid="rel" {size} {fields} {load} custom={owner} onsubmit={(v) => result(v)} />
{/if}
