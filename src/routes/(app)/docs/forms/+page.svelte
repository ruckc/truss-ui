<script lang="ts">
	const remote = `// src/routes/tasks/data.remote.ts
import { form } from '$app/server';
import * as v from 'valibot';

export const createTask = form(
	v.object({
		title: v.pipe(v.string(), v.minLength(3, 'Use at least 3 characters')),
		notes: v.optional(v.string()),
		priority: v.picklist(['low', 'high']),
		labels: v.optional(v.array(v.string())),
		due: v.optional(v.string()),
		points: v.optional(v.number()),
		urgent: v.optional(v.boolean())
	}),
	async (data) => {
		// save the task
	}
);`;
	const page = `<script lang="ts">
  import { Input, Textarea, Select, MultiSelect, DatePicker, NumberInput, Switch, Button } from '@ruckc/truss-ui';
  import { createTask } from './data.remote';
  const f = createTask.fields;
<\/script>

<form {...createTask}>
  <Input label="Title" {...f.title.as('text')} issues={f.title.issues()} />
  <Textarea label="Notes" {...f.notes.as('text')} issues={f.notes.issues()} />
  <Select label="Priority" options={priorities} {...f.priority.as('select')} issues={f.priority.issues()} />
  <MultiSelect label="Labels" options={labels} {...f.labels.as('select multiple')} issues={f.labels.issues()} />
  <DatePicker label="Due" {...f.due.as('date')} issues={f.due.issues()} />
  <NumberInput label="Points" {...f.points.as('number')} issues={f.points.issues()} />
  <Switch label="Urgent" {...f.urgent.as('checkbox')} issues={f.urgent.issues()} />
  <Button type="submit">Create</Button>
</form>`;
	const radios = `<RadioGroup label="Plan" options={plans} {...f.plan.as('select')} issues={f.plan.issues()} />
<CheckboxGroup label="Tags" options={tags} {...f.tags.as('select multiple')} issues={f.tags.issues()} />
<Checkbox label="Agree" {...f.agree.as('checkbox')} issues={f.agree.issues()} />`;
</script>

<svelte:head><title>Forms · Truss UI</title></svelte:head>

<h1>Forms with SvelteKit remote functions</h1>
<p class="doc-lede">
	Truss controls accept the object that a remote <code>form()</code> field's <code>.as()</code> returns, so a form posts and validates without <code>bind:</code>, and the
	field's validation <code>issues()</code> render as the control's error text.
</p>

<h2>Define the form</h2>
<pre><code>{remote}</code></pre>

<h2>Spread the fields</h2>
<pre><code>{page}</code></pre>

<p>
	What <code>.as()</code> provides (<code>name</code>, <code>type</code>, <code>value</code> or <code>checked</code> as getters and setters, <code>aria-invalid</code>, <code>multiple</code>)
	reaches the native element. The value is read from the field, not copied, so it updates when the form resets or repopulates after a failed submit, and what the user types is written back to it.
	<code>defaultValue</code> and <code>defaultChecked</code> from the spread are ignored; the current value already carries them.
</p>

<h2>The <code>issues</code> prop</h2>
<p>
	<code>issues</code> takes <code>&#123; message: string &#125;[]</code> (what <code>field.issues()</code> returns). The messages show as the control's error text,
	the control is marked <code>aria-invalid</code>, and the text is linked with <code>aria-describedby</code>. The <code>error</code> prop wins when both are set,
	and an <code>aria-invalid</code> from the spread marks the control invalid on its own.
</p>

<h2>Controls that are not a native input</h2>
<p>
	<code>Select</code>, <code>MultiSelect</code>, <code>Combobox</code>, <code>NumberInput</code> and the date and time pickers are built from a button, a popover or formatted text, so a native post would send nothing or the display text.
	Each takes <code>name</code> and renders a hidden <code>&lt;input&gt;</code> that carries it with the committed value: the option value for <code>Select</code> and <code>Combobox</code>
	(an empty string while nothing is chosen), one entry per selected value for <code>MultiSelect</code>, the plain number for <code>NumberInput</code>, and the ISO date, time or date-time string for the pickers.
	A disabled control posts nothing, like a native one.
</p>

<h2>Groups</h2>
<p>
	<code>RadioGroup</code> and <code>CheckboxGroup</code> take the field's <code>name</code> too (use <code>.as('select')</code> for one choice and <code>.as('select multiple')</code> for several),
	and pass it to every native radio or checkbox, so the post has one entry per checked box. <code>Checkbox</code> and <code>Switch</code> use <code>.as('checkbox')</code>.
	They also take <code>error</code> and <code>issues</code>.
</p>
<pre><code>{radios}</code></pre>

<style>
	pre { overflow-x: auto; }
</style>
