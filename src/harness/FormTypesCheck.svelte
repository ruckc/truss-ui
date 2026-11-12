<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when the value shape inferred from `fields` regresses.
	import { FormDialog, dialogs, type FormValues } from '#lib';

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
