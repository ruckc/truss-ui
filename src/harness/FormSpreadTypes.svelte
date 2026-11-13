<script lang="ts">
	// Type-level check only (never mounted): `npm run check` fails here when a control stops accepting what SvelteKit's
	// `field.as(...)` returns (value `string | number`, getter/setter checked, `aria-invalid`, `defaultValue`, `multiple`).
	import type { RemoteFormField } from '$app/server';
	import { Input, Textarea, Select, MultiSelect, Combobox, Checkbox, CheckboxGroup, RadioGroup, Switch, NumberInput, DatePicker, TimePicker, DateTimePicker } from '#lib';

	const str = null as unknown as RemoteFormField<string>;
	const num = null as unknown as RemoteFormField<number>;
	const bool = null as unknown as RemoteFormField<boolean>;
	const many = null as unknown as RemoteFormField<string[]>;
	const options = [{ value: 'a', label: 'A' }];
	const issues = str.issues();
</script>

<Input label="T" {...str.as('text')} {issues} />
<Input label="N" {...num.as('number')} {issues} />
<Input label="E" {...str.as('email')} {issues} />
<Textarea label="B" {...str.as('text')} {issues} />
<Select {options} {...str.as('select')} {issues} />
<MultiSelect {options} {...many.as('select multiple')} {issues} />
<Combobox {options} {...str.as('text')} {issues} />
<Checkbox label="C" {...bool.as('checkbox')} {issues} />
<Checkbox label="C" {...many.as('checkbox', 'a')} {issues} />
<Switch label="S" {...bool.as('checkbox')} {issues} />
<CheckboxGroup {options} {...many.as('select multiple')} {issues} />
<RadioGroup {options} {...str.as('select')} {issues} />
<NumberInput {...num.as('number')} {issues} />
<DatePicker {...str.as('date')} {issues} />
<TimePicker {...str.as('time')} {issues} />
<DateTimePicker {...str.as('datetime-local')} {issues} />
