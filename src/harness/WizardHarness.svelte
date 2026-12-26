<script lang="ts">
	import { Wizard, type FormCustomContext, type WizardField, type WizardLabels } from '#lib';
	import { fn } from './kit';

	let {
		fields = undefined,
		steps = undefined,
		initial = undefined,
		current = $bindable(0),
		orientation = 'horizontal',
		cancel = false,
		withCustom = true,
		nextLabel = undefined,
		backLabel = undefined,
		submitLabel = undefined,
		cancelLabel = undefined,
		labels = undefined,
		intent = undefined,
		testid = undefined,
		noSubmit = false,
		onsubmit = undefined
	}: {
		fields?: WizardField[];
		steps?: { title: string; description?: string; fields: string[] }[];
		initial?: Record<string, unknown>;
		current?: number;
		orientation?: 'horizontal' | 'vertical';
		cancel?: boolean;
		withCustom?: boolean;
		nextLabel?: string;
		backLabel?: string;
		submitLabel?: string;
		cancelLabel?: string;
		labels?: WizardLabels;
		intent?: 'primary' | 'success' | 'danger' | 'neutral';
		testid?: string;
		noSubmit?: boolean;
		onsubmit?: (v: any) => unknown;
	} = $props();

	const opts = [{ value: 'viewer', label: 'Viewer' }, { value: 'editor', label: 'Editor' }];
	// every kind a wizard renders, over three steps
	const all: WizardField[] = [
		{ name: 'name', type: 'text', label: 'Name', required: true, hint: 'Your full name' },
		{ name: 'email', type: 'text', label: 'Email', inputType: 'email', validate: (v) => (v && !String(v).includes('@') ? 'Not an email' : undefined) },
		{ name: 'bio', type: 'textarea', label: 'Bio', hint: 'Short', placeholder: 'About you' },
		{ name: 'age', type: 'number', label: 'Age', min: 0, max: 120, hint: 'Years' },
		{ name: 'role', type: 'select', label: 'Role', options: opts, required: true, hint: 'What you do' },
		{ name: 'team', type: 'combobox', label: 'Team', options: opts, allowCustom: true },
		{ name: 'perms', type: 'multiselect', label: 'Permissions', options: opts },
		{ name: 'agree', type: 'checkbox', label: 'I agree', required: true, hint: 'Terms' },
		{ name: 'news', type: 'switch', label: 'Newsletter', default: true },
		{ name: 'code', type: 'text', label: 'Code', visible: (a) => a.news === true, disabled: (a) => a.agree === true },
		{ name: 'start', type: 'date', label: 'Start date' },
		{ name: 'when', type: 'datetime', label: 'Kickoff' },
		{ name: 'span', type: 'duration', label: 'Span' },
		{ name: 'tags', type: 'tags', label: 'Tags', required: true },
		{ name: 'color', type: 'custom', label: 'Color', required: true, hint: 'Pick one', default: '' }
	];
	const stepsAll = [
		{ title: 'Profile', description: 'Who you are', fields: ['name', 'email', 'bio', 'age'] },
		{ title: 'Access', fields: ['role', 'team', 'perms', 'agree', 'news', 'code'] },
		{ title: 'Schedule', fields: ['start', 'when', 'span', 'tags', 'color'] }
	];
	const done = fn('submit');
	const cancelled = fn('cancel');
</script>

{#snippet pick(c: FormCustomContext)}
	<!-- under hideLabel the dialog's label is left out: the control is named by the context's label -->
	<select id={c.id} aria-label={c.field.hideLabel ? c.label : undefined} {...c.attrs} value={String(c.value ?? '')} onchange={(e) => c.set(e.currentTarget.value)}>
		<option value="">-</option><option value="red">Red</option><option value="blue">Blue</option>
	</select>
{/snippet}

<Wizard
	bind:current
	fields={fields ?? all}
	steps={steps ?? stepsAll}
	{initial}
	{orientation}
	{nextLabel} {backLabel} {submitLabel} {cancelLabel} {labels} {intent} {testid}
	oncancel={cancel ? () => cancelled() : undefined}
	custom={withCustom ? pick : undefined}
	onsubmit={noSubmit ? undefined : (onsubmit ?? ((v) => done(v)))}
/>
