<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when the value shape inferred from `fields` regresses.
	import type { ComponentProps } from 'svelte';
	import { FormDialog, SchemaFieldset, SchemaForm, TagInput, dialogs, defineField, defineFields, formText, type ColumnsField, type FormCustomContext, type FormField, type FormItem, type FormText, type FormValues, type SchemaFieldsOptions, type TextField, type WizardField } from '#lib';

	type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
	const assert = <T extends true>(): T | void => {};

	let open = $state(false);

	// keys come from `name`, value types from `type` (and `required`, and the literal option values)
	const fields = [
		{ name: 'title', type: 'text', label: 'T' },
		{ name: 'bio', type: 'textarea', label: 'B' },
		{ name: 'count', type: 'number', label: 'C' },
		{ name: 'limit', type: 'number', label: 'L', required: true },
		{ name: 'role', type: 'select', label: 'R', options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
		{ name: 'must', type: 'select', label: 'M', required: true, options: [{ value: 'x', label: 'X' }] },
		{ name: 'branch', type: 'combobox', label: 'B', options: [] },
		{ name: 'scopes', type: 'multiselect', label: 'S', options: [] },
		{ name: 'agree', type: 'checkbox', label: 'A' },
		{ name: 'on', type: 'switch', label: 'O' },
		{ name: 'due', type: 'date', label: 'D' },
		{ name: 'at', type: 'datetime', label: 'A' },
		{ name: 'ttl', type: 'duration', label: 'T' },
		{ name: 'ttlReq', type: 'duration', label: 'T', required: true },
		{ name: 'tags', type: 'tags', label: 'T' },
		{ name: 'x', type: 'custom', label: 'X' }
	] as const;
	assert<Equal<FormValues<typeof fields>, {
		title: string; bio: string; count: number | null; limit: number; role: 'a' | 'b' | undefined; must: 'x'; branch: string; scopes: string[];
		agree: boolean; on: boolean; due: string; at: string; ttl: number | null; ttlReq: number; tags: string[]; x: unknown;
	}>>();

	// defaults may be values or functions, and a non-required select is `undefined` until chosen
	const withDefaults = [
		{ name: 'a', type: 'text', label: 'A', default: (all: Record<string, any>) => String(all.x ?? '') },
		{ name: 'b', type: 'number', label: 'B', default: () => 3 },
		{ name: 'c', type: 'tags', label: 'C', default: () => ['x'] },
		{ name: 'd', type: 'select', label: 'D', options: [{ value: '', label: 'None' }, { value: 'k', label: 'K' }] }
	] as const;
	assert<Equal<FormValues<typeof withDefaults>['d'], '' | 'k' | undefined>>();

	// an empty `options` (filled by `load`) infers `string`, not `never`; literal options keep their literals
	const loaded = [
		{ name: 'env', type: 'select', label: 'E', options: [] },
		{ name: 'envReq', type: 'select', label: 'E', required: true, options: [] },
		{ name: 'lit', type: 'select', label: 'L', options: [{ value: 'a', label: 'A' }] }
	] as const;
	assert<Equal<FormValues<typeof loaded>, { env: string | undefined; envReq: string; lit: 'a' | undefined }>>();

	// `rows` is an array of the sub-fields' values, typed from `fields`; sub-fields may use `derive` and `loadOptions`
	const withRows = [
		{ name: 'project', type: 'text', label: 'P' },
		{ name: 'slug', type: 'text', label: 'S', derive: (all: Record<string, any>) => String(all.project).toLowerCase() },
		{
			name: 'members', type: 'rows', label: 'Members', min: 1, max: 5, addLabel: 'Add member', rowLabel: 'member',
			fields: [
				{ name: 'user', type: 'combobox', label: 'User', required: true, options: [], loadOptions: async () => [{ value: 'u', label: 'U' }] },
				{ name: 'level', type: 'select', label: 'Level', required: true, options: [{ value: 'read', label: 'Read' }, { value: 'write', label: 'Write' }] },
				{ name: 'notify', type: 'switch', label: 'Notify' },
				{ name: 'n', type: 'number', label: 'N' }
			]
		}
	] as const;
	assert<Equal<FormValues<typeof withRows>, {
		project: string; slug: string;
		members: Array<{ user: string; level: 'read' | 'write'; notify: boolean; n: number | null }>;
	}>>();
	assert<Equal<FormValues<typeof withRows>['members'][number]['level'], 'read' | 'write'>>();
	const requiredRows = [{ name: 'r', type: 'rows', label: 'R', fields: [{ name: 'a', type: 'number', label: 'A', required: true }] }] as const;
	assert<Equal<FormValues<typeof requiredRows>, { r: Array<{ a: number }> }>>();
	// @ts-expect-error a derive result must match the field's value type
	const badDerive: FormField = { name: 'x', type: 'text', label: 'X', derive: () => 1 };
	void badDerive;
	// @ts-expect-error rows do not nest
	const nested: FormField = { name: 'x', type: 'rows', label: 'X', fields: [{ name: 'y', type: 'rows', label: 'Y', fields: [] }] };
	void nested;

	// `file` is `File | null` (`File` when required), or `File[]` with `multiple`; also inside rows
	const withFiles = [
		{ name: 'avatar', type: 'file', label: 'A', accept: 'image/*', maxSize: 1000 },
		{ name: 'doc', type: 'file', label: 'D', required: true },
		{ name: 'many', type: 'file', label: 'M', multiple: true },
		{ name: 'rows', type: 'rows', label: 'R', fields: [{ name: 'f', type: 'file', label: 'F', multiple: true }] }
	] as const;
	assert<Equal<FormValues<typeof withFiles>, { avatar: File | null; doc: File; many: File[]; rows: Array<{ f: File[] }> }>>();

	// fields from shared helpers: `defineField` / `defineFields` keep the literal names and types
	const nameField = () => defineField({ name: 'name', type: 'text', label: 'Name', required: true });
	const kindField = (extra: string) => defineField({ name: 'kind', type: 'select', label: extra, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }], required: true });
	const common = () => defineFields([nameField(), kindField('Kind')]);
	const shared = [...common(), { name: 'size', type: 'number', label: 'Size' }, defineField({ name: 'when', type: 'date', label: 'When' })] as const;
	assert<Equal<FormValues<typeof shared>, { name: string; kind: 'a' | 'b'; size: number | null; when: string }>>();
	// a plain helper that returns an object literal widens `name`: the keys are lost (this is what `defineField` fixes)
	const widened = () => ({ name: 'name', type: 'text' as const, label: 'Name' });
	assert<string extends keyof FormValues<readonly [ReturnType<typeof widened>]> ? true : false>();
	// `as const` on the helper's result works as well
	const constField = () => ({ name: 'tag', type: 'text', label: 'Tag' }) as const;
	assert<Equal<FormValues<readonly [ReturnType<typeof constField>]>, { tag: string }>>();
	async function askShared() {
		const r = await dialogs.form({
			title: 'Shared',
			fields: [nameField(), kindField('Kind'), ...common()],
			onsubmit: (v) => { assert<Equal<typeof v, { name: string; kind: 'a' | 'b' }>>(); }
		});
		if (r) takeString(r.name);
	}
	void askShared;

	// the declarative component infers it from `fields` written in place, so `onsubmit` is typed
	const takeString = (_: string) => {};
	const takeBool = (_: boolean) => {};

	// the imperative API resolves to the values, or null on cancel
	async function ask() {
		const r = await dialogs.form({
			title: 'New branch',
			fields: [
				{ name: 'branch', type: 'text', label: 'Branch', required: true },
				{ name: 'base', type: 'select', label: 'Base', options: [{ value: 'main', label: 'main' }, { value: 'dev', label: 'dev' }] },
				{ name: 'push', type: 'switch', label: 'Push' },
				{ name: 'age', type: 'number', label: 'Age', validate: (v) => (v === null || v > 0 ? null : 'Positive') }
			],
			onsubmit: (v) => { assert<Equal<typeof v.base, 'main' | 'dev' | undefined>>(); }
		});
		assert<Equal<typeof r, { branch: string; base: 'main' | 'dev' | undefined; push: boolean; age: number | null } | null>>();
		if (r) { takeString(r.branch); takeBool(r.push); }
	}
	void ask;
	async function askRows() {
		const r = await dialogs.form({
			title: 'Team',
			fields: [
				{ name: 'name', type: 'text', label: 'Name' },
				{ name: 'slug', type: 'text', label: 'Slug', derive: (all) => String(all.name).toLowerCase().replace(/\W+/g, '-') },
				{ name: 'members', type: 'rows', label: 'Members', fields: [{ name: 'user', type: 'text', label: 'User' }, { name: 'admin', type: 'checkbox', label: 'Admin' }] }
			],
			load: async () => ({ values: { members: [{ user: 'ada' }] } }),
			onsubmit: (v) => { assert<Equal<typeof v.members, Array<{ user: string; admin: boolean }>>>(); }
		});
		if (r) takeString(r.members[0].user);
	}
	void askRows;
	async function askLoaded() {
		const r = await dialogs.form({
			title: 'Env',
			fields: [{ name: 'env', type: 'select', label: 'Env', required: true, options: [] }],
			load: async () => ({ values: { env: 'prod' }, fields: { env: { options: [{ value: 'prod', label: 'Prod' }] } } }),
			onsubmit: (v) => { assert<Equal<typeof v.env, string>>(); }
		});
		if (r) takeString(r.env);
	}
	void askLoaded;

	// #419: a `columns` group's fields are at the top level, `content` has no key, and a field with `when` (or in a group with `when`) is optional
	async function askRich() {
		const r = await dialogs.form({
			title: 'Relationship',
			fields: [
				{ name: 'kind', type: 'select', label: 'Kind', required: true, searchable: false, options: [{ value: 'owns', label: 'Owns' }, { value: 'employs', label: 'Employs' }] },
				{ name: 'intro', type: 'content', text: (all) => `About ${all.kind ?? 'nothing'}` },
				{ name: 'who', type: 'combobox', label: (all) => `Owner of ${all.kind ?? '…'}`, placeholder: (all) => String(all.kind ?? ''), options: [],
					resolveLabels: async (vals, all) => vals.map((v) => ({ value: v, label: `${v} ${all.kind}` })), showDetail: true, unknownText: 'Not listed' },
				{ name: 'period', type: 'columns', label: 'Period', fields: [
					{ name: 'since', type: 'date', label: 'Since' },
					{ name: 'until', type: 'date', label: 'Until', required: true, when: (all) => !!all.since },
					{ name: 'note', type: 'content', text: 'Dates are local' }
				] },
				{ name: 'extra', type: 'columns', when: (all) => all.kind === 'owns', fields: [{ name: 'share', type: 'number', label: 'Share', required: true }] },
				{ name: 'pick', type: 'custom', label: 'Pick', hideLabel: true },
				{ name: 'attrs', type: 'rows', label: 'Attributes', fields: [{ name: 'k', type: 'text', label: 'Key' }, { name: 'v', type: 'text', label: 'Value', when: (row) => !!row.k }] }
			],
			onsubmit: (v) => { assert<Equal<typeof v.until, string | undefined>>(); }
		});
		assert<Equal<typeof r, {
			kind: 'owns' | 'employs'; who: string; since: string; until?: string; share?: number; pick: unknown; attrs: Array<{ k: string; v?: string }>;
		} | null>>();
	}
	void askRich;
	const richList = defineFields([
		{ name: 'a', type: 'text', label: 'A' },
		{ name: 'gap', type: 'content', text: 'Between' },
		{ name: 'pair', type: 'columns', fields: [{ name: 'b', type: 'switch', label: 'B' }, { name: 'c', type: 'number', label: 'C', when: (all: Record<string, any>) => all.b }] }
	]);
	assert<Equal<FormValues<typeof richList>, { a: string; b: boolean; c?: number | null }>>();
	// a field typed with the optional `when` key (a variable of a field type) may be out of the form, so its value is optional; so are the fields
	// of a group typed that way. A literal without `when` stays required.
	const typedText: TextField & { name: 'nick' } = { name: 'nick', type: 'text', label: 'Nick', when: Math.random() > 0.5 ? () => true : undefined };
	const typedGroup: ColumnsField<readonly [{ name: 'g'; type: 'switch'; label: 'G' }]> = { name: 'grp', type: 'columns', fields: [{ name: 'g', type: 'switch', label: 'G' }] };
	const typedList = [typedText, typedGroup, { name: 'plain', type: 'text', label: 'P' }] as const;
	assert<Equal<FormValues<typeof typedList>, { nick?: string; g?: boolean; plain: string }>>();
	// a Wizard has no `when`: the key does not type-check instead of being ignored
	// @ts-expect-error `when` is not a Wizard field key
	const wizardWhen: WizardField = { name: 'a', type: 'text', label: 'A', when: () => true };
	void wizardWhen;
	const wizardPlain: WizardField = { name: 'a', type: 'text', label: (all) => String(all.b) };
	void wizardPlain;
	// `formText` and `FormText` are public, for code that reads a (now possibly function) label or placeholder
	const lbl: FormText = (all) => `Owner of ${all.asset}`;
	takeString(formText(lbl, { asset: 'x' }));
	const read = formText(lbl, {});
	assert<Equal<typeof read, string>>();
	// a FormCustomContext built by hand (a test, a wrapper) without `label` still compiles
	const handCtx: FormCustomContext = { field: { name: 'c', type: 'custom', label: 'C' }, value: 1, all: {}, set: () => {}, error: undefined, id: 'c', attrs: { 'data-testid': 'c' }, disabled: false };
	void handCtx;
	// every field definition written before #419 is still a FormField; FormItem takes them too
	const legacy: FormField[] = [{ name: 'x', type: 'text', label: 'X', placeholder: 'x' }];
	const items: readonly FormItem[] = legacy;
	void items;
	// #428: a tags field takes `separators` (also a readonly tuple), SchemaFieldset / SchemaForm take `listSeparators`, and `options` does not repeat it
	const enterOnly = ['Enter'] as const;
	const tagsSep: FormField = { name: 't', type: 'tags', label: 'T', separators: enterOnly };
	void tagsSep;
	// @ts-expect-error separators are strings
	const badSep: FormField = { name: 't', type: 'tags', label: 'T', separators: [1] };
	void badSep;
	const schemaOpts: SchemaFieldsOptions = { listSeparators: enterOnly };
	void schemaOpts;
	// @ts-expect-error `listSeparators` is a prop of SchemaFieldset, not one of its `options`
	const fieldsetOpts: ComponentProps<typeof SchemaFieldset>['options'] = { listSeparators: ['Enter'] };
	void fieldsetOpts;
	assert<Equal<ComponentProps<typeof SchemaFieldset>['listSeparators'], readonly string[] | undefined>>();
	assert<Equal<ComponentProps<typeof SchemaForm>['listSeparators'], readonly string[] | undefined>>();
	assert<Equal<ComponentProps<typeof TagInput>['separators'], readonly string[] | undefined>>();
</script>

<FormDialog
	bind:open
	title="Invite"
	size="xl"
	testid="invite"
	load={async () => ({ role: 'admin' as const, email: 'a@b.c' })}
	submitAttrs={{ 'data-testid': 'send', 'aria-label': 'Send' }}
	cancelAttrs={{ class: 'x' }}
	fields={[
		{ name: 'email', type: 'text', label: 'Email', inputType: 'email', required: true },
		{ name: 'role', type: 'select', label: 'Role', options: [{ value: 'viewer', label: 'Viewer' }, { value: 'admin', label: 'Admin' }] },
		{ name: 'must', type: 'select', label: 'Must', required: true, default: undefined, options: [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }] },
		{ name: 'notify', type: 'switch', label: 'Notify', visible: (all) => all.email !== '' }
	]}
	onsubmit={(v) => {
		takeString(v.email);
		takeBool(v.notify);
		assert<Equal<typeof v.role, 'viewer' | 'admin' | undefined>>();
		assert<Equal<typeof v.must, 'a' | 'b'>>();
	}}
	onclose={(v) => { if (v) takeString(v.email); }}
/>
