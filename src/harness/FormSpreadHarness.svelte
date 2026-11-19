<script lang="ts">
	// A real <form> around one Truss control fed a hand-built object shaped like SvelteKit's `field.as(...)` (getter/setter value
	// or checked, name, aria-invalid, defaultValue) plus `issues`. Buttons repopulate/reset the backing state like a remote form does.
	import { Input, Textarea, Select, MultiSelect, Combobox, Checkbox, CheckboxGroup, RadioGroup, Switch, NumberInput, DatePicker, TimePicker, DateTimePicker, PhoneInput, CurrencyInput, CardInput, TreeSelect, TransferList } from '#lib';
	import { places } from './components';

	let { kind, onsubmit }: { kind: string; onsubmit?: (entries: [string, string][]) => void } = $props();

	const INIT = { title: 'Hello', bio: 'Long text', role: 'b', scopes: ['a'], branch: 'x', agree: false, on: true, plan: 'pro', tags: ['t1'], qty: 3, due: '2026-03-04', at: '2026-03-04T05:06', time: '07:08', phone: '+15551234567', price: 1234.5, card: '4242424242424242', place: 'fr', where: ['paris'], roles: ['b'] };
	const ALT = { title: 'Changed', bio: 'Other text', role: 'c', scopes: ['b', 'c'], branch: 'y', agree: true, on: false, plan: 'free', tags: ['t2', 't3'], qty: 9, due: '2027-01-02', at: '2027-01-02T03:04', time: '15:30', phone: '+442071838750', price: 99, card: '378282246310005', place: 'tokyo', where: ['berlin', 'tokyo'], roles: ['a', 'd'] };
	const fresh = (o: typeof INIT) => ({ ...o, scopes: [...o.scopes], tags: [...o.tags], where: [...o.where], roles: [...o.roles] });
	let s = $state<Record<string, any>>(fresh(INIT));
	let bad = $state(false);
	let aria = $state(false);
	const issues = $derived(bad ? [{ message: 'First problem.' }, { message: 'Second problem.' }] : undefined);
	const inv = $derived(bad || aria ? ('true' as const) : undefined);

	// .as()-shaped: value getter/setter bound to the state, aria-invalid, defaultValue
	const valueAs = (key: string, extra: Record<string, unknown> = {}) => ({
		name: key,
		get value() { return s[key]; },
		set value(v: any) { s[key] = v; },
		get 'aria-invalid'() { return inv; },
		defaultValue: INIT[key as keyof typeof INIT] as any,
		...extra
	});
	const checkedAs = (key: string) => ({
		name: key,
		type: 'checkbox' as const,
		get checked() { return !!s[key]; },
		set checked(v: boolean) { s[key] = v; },
		get 'aria-invalid'() { return inv; },
		defaultChecked: !!INIT[key as keyof typeof INIT]
	});
	const options = [{ value: 'a', label: 'Alpha' }, { value: 'b', label: 'Beta' }, { value: 'c', label: 'Gamma' }];
	const plans = [{ value: 'free', label: 'Free' }, { value: 'pro', label: 'Pro' }];
	const tagOpts = [{ value: 't1', label: 'Tag one' }, { value: 't2', label: 'Tag two' }, { value: 't3', label: 'Tag three' }];

	function submit(e: SubmitEvent) {
		e.preventDefault();
		onsubmit?.([...new FormData(e.currentTarget as HTMLFormElement)].map(([k, v]) => [k, String(v)]));
	}
</script>

<form onsubmit={submit} style="display:grid;gap:12px;max-width:360px">
	{#if kind === 'input'}<Input label="Title" {...valueAs('title', { type: 'text' })} {issues} />
	{:else if kind === 'input-number'}<Input label="Quantity" {...valueAs('qty', { type: 'number' })} {issues} />
	{:else if kind === 'textarea'}<Textarea label="Bio" {...valueAs('bio')} {issues} />
	{:else if kind === 'select'}<Select label="Role" {options} {...valueAs('role')} {issues} />
	{:else if kind === 'multiselect'}<MultiSelect label="Scopes" {options} {...valueAs('scopes', { multiple: true })} {issues} />
	{:else if kind === 'combobox'}<Combobox label="Branch" options={[{ value: 'x', label: 'Ex' }, { value: 'y', label: 'Why' }]} {...valueAs('branch')} {issues} />
	{:else if kind === 'checkbox'}<Checkbox label="Agree" {...checkedAs('agree')} {issues} />
	{:else if kind === 'checkboxgroup'}<CheckboxGroup label="Tags" options={tagOpts} {...valueAs('tags', { multiple: true })} {issues} />
	{:else if kind === 'radio'}<RadioGroup label="Plan" options={plans} {...valueAs('plan')} {issues} />
	{:else if kind === 'switch'}<Switch label="Enabled" {...checkedAs('on')} {issues} />
	{:else if kind === 'number'}<NumberInput label="Quantity" {...valueAs('qty', { type: 'number' })} {issues} />
	{:else if kind === 'date'}<DatePicker label="Due" {...valueAs('due', { type: 'date' })} {issues} />
	{:else if kind === 'time'}<TimePicker label="Time" {...valueAs('time', { type: 'time' })} {issues} />
	{:else if kind === 'datetime'}<DateTimePicker label="At" {...valueAs('at', { type: 'datetime-local' })} {issues} />
	{:else if kind === 'phone'}<PhoneInput label="Phone" {...valueAs('phone', { type: 'tel' })} {issues} />
	{:else if kind === 'currency'}<CurrencyInput label="Price" {...valueAs('price', { type: 'number' })} {issues} />
	{:else if kind === 'card'}<CardInput label="Card" {...valueAs('card', { type: 'text' })} {issues} />
	{:else if kind === 'treeselect'}<TreeSelect label="Place" nodes={places} {...valueAs('place')} {issues} />
	{:else if kind === 'treeselect-multi'}<TreeSelect label="Where" nodes={places} {...valueAs('where', { multiple: true })} {issues} />
	{:else if kind === 'transfer'}<TransferList label="Roles" options={[{ value: 'a', label: 'Admin' }, { value: 'b', label: 'Billing' }, { value: 'c', label: 'Custom' }, { value: 'd', label: 'Dev' }]} {...valueAs('roles', { multiple: true })} {issues} />
	{/if}
	<div style="display:flex;gap:8px">
		<button type="submit">Send</button>
		<button type="button" data-testid="repopulate" onclick={() => { s = fresh(ALT); }}>Repopulate</button>
		<button type="button" data-testid="reset" onclick={() => { s = fresh(INIT); }}>Reset</button>
		<button type="button" data-testid="bad" onclick={() => (bad = !bad)}>Issues</button>
		<button type="button" data-testid="aria" onclick={() => (aria = !aria)}>Aria</button>
	</div>
</form>
