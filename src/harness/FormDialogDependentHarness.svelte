<script lang="ts">
	import { FormDialog, type FormAll, type FormMessage, type FormOption, type LoadPage } from '#lib';
	import { fn } from './kit';

	/**
	 * #411: a relationship form. The "Other entity" combobox loads entities of the types the chosen relationship type allows (and the
	 * direction flips it), so it depends on `relType` and `direction`. `until` (a date) is revalidated, not cleared, when `since` changes.
	 * A `rows` field shows the same inside a row. `mode: 'load'` opens on a saved record through `load`.
	 */
	let { mode = 'new', delay = 20 }: { mode?: 'new' | 'load'; delay?: number } = $props();

	const types: FormOption[] = [
		{ value: 'employs', label: 'Employs' },
		{ value: 'owns', label: 'Owns' },
		{ value: 'member', label: 'Member of' }
	];
	/** What each relationship type allows on its far end, outgoing / incoming. */
	const allowed: Record<string, { out: string[]; in: string[] }> = {
		employs: { out: ['person'], in: ['org'] },
		owns: { out: ['asset', 'org'], in: ['person', 'org'] },
		member: { out: ['org'], in: ['person'] }
	};
	const entities = [
		{ id: 'p1', name: 'Ada (person)', kind: 'person' },
		{ id: 'p2', name: 'Grace (person)', kind: 'person' },
		{ id: 'o1', name: 'Acme (org)', kind: 'org' },
		{ id: 'a1', name: 'Truck 7 (asset)', kind: 'asset' }
	];
	const calls = fn('loadOptions');
	const result = fn('result');
	let open = $state(true);

	async function loadEntities(query: string, signal: AbortSignal, _page: LoadPage, all: FormAll) {
		calls({ query, relType: all.relType, direction: all.direction });
		await new Promise((r) => setTimeout(r, delay));
		if (signal.aborted) return [];
		const kinds = all.relType ? allowed[all.relType as string][all.direction === 'in' ? 'in' : 'out'] : [];
		return entities.filter((e) => kinds.includes(e.kind) && e.name.toLowerCase().includes(query.toLowerCase())).map((e) => ({ value: e.id, label: e.name }));
	}
	const after = (v: string, all: FormAll): FormMessage => (v && all.since && v < all.since ? 'Must be on or after the start' : undefined);
</script>

<button type="button" data-testid="reopen" onclick={() => (open = true)}>Open</button>
<FormDialog
	bind:open
	title="Relationship"
	testid="rel"
	fields={[
		{ name: 'relType', type: 'select', label: 'Relationship type', options: types, required: true },
		{ name: 'direction', type: 'select', label: 'Direction', options: [{ value: 'out', label: 'Outgoing' }, { value: 'in', label: 'Incoming' }], default: 'out', required: true },
		{ name: 'other', type: 'combobox', label: 'Other entity', options: [], loadOptions: loadEntities, dependsOn: ['relType', 'direction'], required: true },
		{ name: 'note', type: 'text', label: 'Note', dependsOn: ['relType'], default: (all) => (all.relType ? `about ${all.relType}` : '') },
		{ name: 'since', type: 'date', label: 'Since' },
		{ name: 'until', type: 'date', label: 'Until', dependsOn: ['since'], dependencyChange: 'revalidate', validate: after },
		{
			name: 'links', type: 'rows', label: 'Links', rowLabel: 'link', min: 1,
			fields: [
				{ name: 'kind', type: 'select', label: 'Kind', options: [{ value: 'web', label: 'Web' }, { value: 'mail', label: 'Mail' }] },
				{ name: 'target', type: 'text', label: 'Target', dependsOn: ['kind'] }
			]
		}
	]}
	load={mode === 'load' ? async () => ({ relType: 'owns', direction: 'in' as const, other: 'p2', note: 'saved' }) : undefined}
	onsubmit={(v) => result(v)}
/>
